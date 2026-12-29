// Fake Hevy (authorize, token and read API) for integration and e2e tests. No real network.
import http from 'node:http';
import { demoData } from '../src/core/demo-data.js';

/**
 * Mutate `state` to inject failures:
 *  state.deny            authorize redirects with error=access_denied
 *  state.tokenStatus     token endpoint answers with this status
 *  state.tokenDelay      ms before the token endpoint answers
 *  state.apiDelay        ms before API endpoints answer
 *  state.fail            { workouts|count|templates: status | 'malformed' }
 *  state.expiresIn       lifetime reported for issued access tokens
 * state.expireAccessTokens() makes every issued access token invalid.
 */
export async function startMockHevy(opts = {}) {
  const demo = demoData('regular');
  let serial = 0;
  const codes = new Set();
  const refreshTokens = new Set();
  const accessTokens = new Set();
  const state = {
    workouts: opts.workouts ?? demo.workouts,
    templates: opts.templates ?? demo.templates,
    apiKey: opts.apiKey ?? 'mock-api-key',
    clientId: opts.clientId,
    clientSecret: opts.clientSecret,
    username: opts.username ?? 'mock-gorilla',
    expiresIn: opts.expiresIn ?? 3600,
    deny: Boolean(opts.deny),
    tokenStatus: null,
    tokenDelay: 0,
    apiDelay: 0,
    fail: {},
    log: [],
    refreshes: 0,
    expireAccessTokens: () => accessTokens.clear(),
  };

  const send = (res, status, body) => {
    res.writeHead(status, body === undefined ? {} : { 'content-type': 'application/json' });
    res.end(body === undefined ? '' : typeof body === 'string' ? body : JSON.stringify(body));
  };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://mock');
    const q = url.searchParams;
    state.log.push({ method: req.method, path: url.pathname, query: Object.fromEntries(q), headers: req.headers });

    if (req.method === 'GET' && url.pathname === '/oauth/authorize') {
      const back = new URL(q.get('redirect_uri'));
      back.searchParams.set('state', q.get('state') ?? '');
      if (state.deny) back.searchParams.set('error', 'access_denied');
      else {
        const code = `code-${++serial}`;
        codes.add(code);
        back.searchParams.set('code', code);
      }
      res.writeHead(302, { location: back.href });
      return res.end();
    }

    if (req.method === 'POST' && url.pathname === '/api/token') {
      let raw = '';
      for await (const chunk of req) raw += chunk;
      const form = new URLSearchParams(raw);
      state.log.at(-1).form = Object.fromEntries(form);
      if (state.tokenDelay) await wait(state.tokenDelay);
      if (state.tokenStatus) return send(res, state.tokenStatus, { error: 'mock' });
      if ((state.clientId && form.get('client_id') !== state.clientId)
        || (state.clientSecret && form.get('client_secret') !== state.clientSecret)) {
        return send(res, 401, { error: 'invalid_client' });
      }
      const grant = form.get('grant_type');
      // Codes and refresh tokens are single use: delete() is false on replay.
      const accepted = grant === 'authorization_code' ? codes.delete(form.get('code'))
        : grant === 'refresh_token' && refreshTokens.delete(form.get('refresh_token'));
      if (!accepted) return send(res, 400, { error: 'invalid_grant' });
      if (grant === 'refresh_token') state.refreshes++;
      const n = ++serial;
      accessTokens.add(`access-${n}`);
      refreshTokens.add(`refresh-${n}`);
      return send(res, 200, {
        access_token: `access-${n}`, refresh_token: `refresh-${n}`, token_type: 'Bearer', expires_in: state.expiresIn,
        ...(grant === 'authorization_code' ? { user_id: 'mock-user', username: state.username, profile_pic: null } : {}),
      });
    }

    if (req.method !== 'GET' || !url.pathname.startsWith('/v1/')) return send(res, 405);
    if (state.apiDelay) await wait(state.apiDelay);
    const bearer = String(req.headers.authorization || '').replace(/^Bearer /, '');
    if (!accessTokens.has(bearer) && req.headers['api-key'] !== state.apiKey) return send(res, 401, { error: 'unauthorized' });

    const name = { '/v1/workouts': 'workouts', '/v1/workouts/count': 'count', '/v1/exercise_templates': 'templates' }[url.pathname];
    if (!name) return send(res, 404);
    const failure = state.fail[name];
    if (failure === 'malformed') return send(res, 200, '{"page":1,');
    if (failure) return send(res, failure);
    if (name === 'count') return send(res, 200, { workout_count: state.workouts.length });

    const page = Number(q.get('page') || 1);
    const max = name === 'workouts' ? 10 : 100;
    const size = Number(q.get('pageSize') || max);
    if (page < 1 || size < 1 || size > max) return send(res, 400, { error: 'bad page' });
    const items = name === 'workouts' ? state.workouts : state.templates;
    return send(res, 200, {
      page,
      page_count: Math.ceil(items.length / size),
      [name === 'workouts' ? 'workouts' : 'exercise_templates']: items.slice((page - 1) * size, page * size),
    });
  });

  await new Promise((resolve) => server.listen(opts.port ?? 0, '127.0.0.1', () => resolve(undefined)));
  const address = /** @type {import('node:net').AddressInfo} */ (server.address());
  return {
    url: `http://127.0.0.1:${address.port}`,
    state,
    close: () => new Promise((resolve) => {
      server.closeAllConnections();
      server.close(() => resolve(undefined));
    }),
  };
}
