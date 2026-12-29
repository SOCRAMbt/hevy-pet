// Read-only Hevy client: token refresh, bounded pagination and a short per-session cache.
// Only GET requests are ever sent to the API.
import { AppError } from './errors.js';
import { requestToken } from './oauth.js';
import { createLimiter } from './security.js';
import { demoData } from '../core/demo-data.js';

const DAY = 86400000;
// 90 day window plus two days of slack so any time zone is covered.
const CUTOFF_DAYS = 92;
const REFRESH_MARGIN_MS = 60_000;

export function createHevyClient(config, sessions) {
  const upstream = createLimiter(config.upstreamLimit, config.now);
  const goneError = (session) => new AppError(session.needsReauth ? 'reauthorize' : 'not_connected');

  function assertCurrent(session, generation) {
    if (session.destroyed || session.generation !== generation) throw goneError(session);
  }

  function revoke(session) {
    sessions.clear(session);
    session.needsReauth = true;
    return new AppError('reauthorize');
  }

  /** At most one refresh in flight per session, because refresh tokens are single use. */
  function refresh(session, staleAccess) {
    if (!session.tokens) return Promise.reject(goneError(session));
    if (session.tokens.access !== staleAccess) return Promise.resolve(session.tokens.access);
    if (session.refreshPromise) return session.refreshPromise;
    const generation = session.generation;
    const refreshToken = session.tokens.refresh;
    const promise = (async () => {
      let result;
      try {
        result = await requestToken(config, { grant_type: 'refresh_token', refresh_token: refreshToken });
      } catch (err) {
        assertCurrent(session, generation);
        // Only a rejected grant kills the tokens; a transient failure keeps them for a later try.
        if (err.status === 400 || err.status === 401) throw revoke(session);
        throw Object.assign(new AppError(err.status === 429 ? 'rate_limited' : 'hevy_unavailable'), { fromRefresh: true });
      }
      // Disconnected while waiting: discard the new tokens.
      assertCurrent(session, generation);
      session.tokens = result.tokens;
      return result.tokens.access;
    })().finally(() => {
      if (session.refreshPromise === promise) session.refreshPromise = null;
    });
    session.refreshPromise = promise;
    return promise;
  }

  async function authHeaders(session) {
    if (session.mode === 'key') return { headers: { 'api-key': config.apiKey }, access: null };
    if (!session.tokens) throw goneError(session);
    let access = session.tokens.access;
    if (session.refreshPromise || session.tokens.expiresAt - config.now() <= REFRESH_MARGIN_MS) {
      access = await refresh(session, access);
    }
    return { headers: { authorization: `Bearer ${access}` }, access };
  }

  async function apiGet(ctx, path, retried = false) {
    const { session, generation } = ctx;
    assertCurrent(session, generation);
    const { headers, access } = await authHeaders(session);
    assertCurrent(session, generation);
    if (ctx.budget-- <= 0 || !upstream.take('hevy')) throw new AppError('rate_limited');

    let res;
    let body;
    try {
      res = await fetch(config.apiUrl.replace(/\/$/, '') + path, {
        method: 'GET',
        headers: { accept: 'application/json', ...headers },
        redirect: 'error',
        signal: AbortSignal.any([ctx.signal, AbortSignal.timeout(config.timeoutMs)]),
      });
      if (res.ok) body = await res.json();
      else await res.body?.cancel();
    } catch (err) {
      assertCurrent(session, generation);
      throw new AppError(err instanceof SyntaxError ? 'bad_response' : 'hevy_unavailable');
    }
    assertCurrent(session, generation);

    if (res.status === 401) {
      if (session.mode === 'oauth' && !retried) {
        await refresh(session, access);
        return apiGet(ctx, path, true);
      }
      throw revoke(session);
    }
    if (res.status === 403) throw revoke(session);
    if (res.status === 429) throw new AppError('rate_limited');
    if (res.status >= 500) throw new AppError('hevy_unavailable');
    if (!res.ok || body === null || typeof body !== 'object') throw new AppError('bad_response');
    return body;
  }

  async function getPage(ctx, resource, field, page, pageSize) {
    const body = await apiGet(ctx, `/v1/${resource}?page=${page}&pageSize=${pageSize}`);
    if (!Array.isArray(body[field]) || !Number.isInteger(body.page_count) || body.page_count < 0) {
      throw new AppError('bad_response');
    }
    return { items: body[field], pageCount: body.page_count };
  }

  async function countWorkouts(ctx) {
    try {
      const body = await apiGet(ctx, '/v1/workouts/count');
      return Number.isInteger(body.workout_count) && body.workout_count >= 0 ? body.workout_count : null;
    } catch (err) {
      // The total is optional; auth, rate limit and disconnect errors are not.
      if (!err.fromRefresh && (err.code === 'bad_response' || err.code === 'hevy_unavailable')) return null;
      throw err;
    }
  }

  async function readWorkouts(ctx) {
    const cutoff = config.now() - CUTOFF_DAYS * DAY;
    const workouts = [];
    const ids = new Set();
    let newestFirst = true;
    let previous = Infinity;
    for (let page = 1; page <= config.maxWorkoutPages; page++) {
      const { items, pageCount } = await getPage(ctx, 'workouts', 'workouts', page, 10);
      for (const w of items) {
        // Pages can shift while reading, so drop repeats.
        if (typeof w?.id === 'string') {
          if (ids.has(w.id)) continue;
          ids.add(w.id);
        }
        workouts.push(w);
        const start = Date.parse(w?.start_time);
        if (!(start <= previous)) newestFirst = false; // two workouts may start together
        previous = start;
      }
      if (page >= pageCount) return { workouts, complete: true };
      if (!items.length) break;
      // Order is undocumented: stop early only after it held across at least two pages.
      if (page >= 2 && newestFirst && previous < cutoff) return { workouts, complete: true };
    }
    return { workouts, complete: newestFirst && previous < cutoff };
  }

  async function readTemplates(ctx) {
    const templates = [];
    for (let page = 1; page <= config.maxTemplatePages && ctx.budget > 0; page++) {
      const { items, pageCount } = await getPage(ctx, 'exercise_templates', 'exercise_templates', page, 100);
      templates.push(...items);
      if (page >= pageCount || !items.length) break;
    }
    return templates;
  }

  async function load(session) {
    const ctx = {
      session,
      generation: session.generation,
      budget: config.requestBudget,
      signal: AbortSignal.any([session.abort.signal, AbortSignal.timeout(config.fetchDeadlineMs)]),
    };
    const totalOnAccount = await countWorkouts(ctx);
    if (totalOnAccount === 0) return { workouts: [], templates: [], coverage: { complete: true, totalOnAccount } };
    const { workouts, complete } = await readWorkouts(ctx);
    const templates = workouts.length ? await readTemplates(ctx) : [];
    assertCurrent(session, ctx.generation);
    return { workouts, templates, coverage: { complete, totalOnAccount } };
  }

  /** Raw data for a connected session; concurrent callers share one upstream read. */
  async function getData(session, timeZone) {
    if (session.mode === 'demo') return demoData(session.scenario, config.now(), timeZone);
    if (!session.mode) throw goneError(session);
    if (session.cache && config.now() < session.cache.expiresAt) return session.cache.data;
    const generation = session.generation;
    if (session.backoff && config.now() < session.backoff.until) throw new AppError(session.backoff.code);
    if (!session.pending) {
      const pending = load(session)
        .then((data) => {
          assertCurrent(session, generation);
          session.cache = { data, expiresAt: config.now() + config.cacheTtlMs };
          session.backoff = null;
          return data;
        }, (err) => {
          // Do not let retries hammer Hevy right after it failed.
          if (session.generation === generation && ['rate_limited', 'hevy_unavailable', 'bad_response'].includes(err.code)) {
            session.backoff = { code: err.code, until: config.now() + config.errorBackoffMs };
          }
          throw err;
        })
        .finally(() => {
          if (session.pending === pending) session.pending = null;
        });
      session.pending = pending;
    }
    const data = await session.pending;
    assertCurrent(session, generation);
    return data;
  }

  return { getData };
}
