import http from 'node:http';
import { analyze } from '../core/analyze.js';
import { buildFeed } from '../core/feed.js';
import { pickRoasts } from '../core/humor.js';
import { buildAllTimeLine, buildCustody, buildMuscles, buildReport, buildWeeks } from '../core/takeover.js';
import { resolveConfig } from './config.js';
import { AppError } from './errors.js';
import { createHevyClient } from './hevy.js';
import { requestToken } from './oauth.js';
import {
  clientIp, cookieHeader, createLimiter, isLocalRequest, isLoopbackName, randomToken, readCookie, safeEqual,
  securityHeaders,
} from './security.js';
import { createSessionStore } from './sessions.js';
import { resolveStatic, sendFile } from './static.js';

const COOKIE = 'hp_sid';
const STATE_TTL_MS = 10 * 60_000;
const SCENARIOS = ['regular', 'new', 'empty'];

function sendJson(res, status, body) {
  const data = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(data),
    'Cache-Control': 'no-store',
  });
  res.end(data);
}

function redirect(res, location) {
  res.writeHead(302, { Location: location, 'Cache-Control': 'no-store', 'Content-Length': 0 });
  res.end();
}

async function readJson(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 4096) throw new AppError('bad_request', 400);
    chunks.push(chunk);
  }
  if (!size) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8')) ?? {};
  } catch {
    throw new AppError('bad_request', 400);
  }
}

/** @returns {http.Server & { sessionStore: ReturnType<typeof createSessionStore> }} */
export function createApp(input = {}) {
  const config = resolveConfig(input);
  const https = config.appOrigin.startsWith('https:');
  const oauthConfigured = Boolean(config.clientId && config.clientSecret);
  const redirectUri = `${config.appOrigin}/oauth/callback`;
  const sessions = createSessionStore(config);
  const hevy = createHevyClient(config, sessions);
  const limiter = createLimiter(config.rateLimit, config.now);
  const headers = securityHeaders(https);

  const originUrl = new URL(config.appOrigin);
  const devLoopback = config.nodeEnv !== 'production' && isLoopbackName(originUrl.hostname);
  const current = (req) => sessions.get(readCookie(req, COOKIE));
  const setCookie = (res, session) => res.setHeader('Set-Cookie',
    cookieHeader(COOKIE, session.id, { secure: https, maxAge: Math.floor(config.maxAgeMs / 1000) }));
  const clearCookie = (res) => res.setHeader('Set-Cookie', cookieHeader(COOKIE, '', { secure: https, maxAge: 0 }));

  const keyModeAvailable = (req) => Boolean(config.apiKey) && config.nodeEnv !== 'production'
    && isLoopbackName(originUrl.hostname) && isLocalRequest(req);

  function ensureSession(req, res) {
    let session = current(req);
    if (!session) {
      session = sessions.create();
      setCookie(res, session);
    }
    return session;
  }

  const wantsJson = (req) => String(req.headers.accept || '').includes('application/json');

  /** OAuth routes are browser navigations: send people back to the app, not to a JSON body. */
  function oauthFailure(req, res, status, error) {
    if (wantsJson(req)) return sendJson(res, status, { error });
    redirect(res, `/?error=${error}`);
  }

  /** New session id for a new connection. The CSRF token carries over so an open page keeps working. */
  function rotate(res, old) {
    const session = sessions.create(old?.csrf);
    if (old) sessions.destroy(old);
    setCookie(res, session);
    return session;
  }

  const routes = {
    'GET /healthz': (req, res) => sendJson(res, 200, { ok: true }),

    'GET /api/status': (req, res) => {
      const session = ensureSession(req, res);
      sendJson(res, 200, {
        connected: Boolean(session.mode),
        mode: session.mode,
        username: session.username,
        oauthConfigured,
        keyModeAvailable: keyModeAvailable(req),
        csrf: session.csrf,
      });
    },

    'GET /oauth/start': (req, res) => {
      if (!oauthConfigured) return oauthFailure(req, res, 503, 'oauth_not_configured');
      const session = ensureSession(req, res);
      session.oauthState = { value: randomToken(), expiresAt: config.now() + STATE_TTL_MS };
      const url = new URL(config.authorizeUrl);
      url.searchParams.set('client_id', config.clientId);
      url.searchParams.set('redirect_uri', redirectUri);
      url.searchParams.set('state', session.oauthState.value);
      redirect(res, url.href);
    },

    'GET /oauth/callback': async (req, res, url) => {
      const session = current(req);
      const state = url.searchParams.get('state');
      const error = url.searchParams.get('error');
      const code = url.searchParams.get('code');
      const stored = session?.oauthState;
      const matches = Boolean(stored) && safeEqual(state, stored.value);
      if (matches) session.oauthState = null; // single use, consumed before any await
      const valid = matches && config.now() < stored.expiresAt;

      if (error === 'access_denied' && (valid || !state)) return redirect(res, '/?error=access_denied');
      if (!valid) return redirect(res, '/?error=invalid_state');
      if (error || !code || !oauthConfigured) return redirect(res, '/?error=exchange_failed');

      let result;
      try {
        result = await requestToken(config, { grant_type: 'authorization_code', code });
      } catch (err) {
        return redirect(res, `/?error=${err.status === 429 ? 'rate_limited' : 'exchange_failed'}`);
      }
      // Disconnected or replaced while the exchange was running: drop the tokens.
      if (session.destroyed) return redirect(res, '/?error=invalid_state');
      const next = sessions.create();
      sessions.destroy(session);
      Object.assign(next, { mode: 'oauth', tokens: result.tokens, username: result.username });
      setCookie(res, next);
      redirect(res, '/?connected=1');
    },

    'POST /api/demo': async (req, res, url, session) => {
      const body = await readJson(req);
      const scenario = body.scenario ?? 'regular';
      if (!SCENARIOS.includes(scenario)) throw new AppError('bad_request', 400);
      if (session.destroyed) throw new AppError('not_connected');
      Object.assign(rotate(res, session), { mode: 'demo', scenario });
      sendJson(res, 200, { ok: true });
    },

    'POST /api/key': (req, res, url, session) => {
      if (!keyModeAvailable(req)) throw new AppError('key_mode_unavailable', 403);
      Object.assign(rotate(res, session), { mode: 'key' });
      sendJson(res, 200, { ok: true });
    },

    'POST /api/disconnect': (req, res, url, session) => {
      sessions.destroy(session);
      clearCookie(res);
      sendJson(res, 200, { ok: true });
    },

    'GET /api/roasts': async (req, res, url) => {
      const session = current(req);
      if (!session?.mode) throw new AppError(session?.needsReauth ? 'reauthorize' : 'not_connected');
      const q = url.searchParams;
      const lang = q.get('lang') === 'es' ? 'es' : 'en';
      const seen = (q.get('seen') || '').split(',').filter((id) => id && id.length <= 64).slice(0, 200);
      const mode = session.mode;
      const timeZone = (q.get('tz') || 'UTC').slice(0, 64);
      const data = await hevy.getData(session, timeZone);
      if (session.destroyed) throw new AppError('not_connected');
      const input = { ...data, now: config.now(), timeZone };
      const metrics = analyze(input);
      sendJson(res, 200, {
        mode,
        metrics,
        roasts: pickRoasts(metrics, { lang, seen }).slice(0, 12),
        // Only the OAuth grant tells us who this is; demo and key mode have no username.
        you: mode === 'oauth' ? session.username : null,
        feed: buildFeed(input),
        report: { cards: buildReport(input, metrics) },
        weeks: buildWeeks(input),
        muscles: buildMuscles(metrics),
        custody: buildCustody(metrics),
        allTimeLine: buildAllTimeLine(metrics),
      });
    },
  };

  async function handle(req, res) {
    if (!req.url?.startsWith('/')) throw new AppError('bad_request', 400);
    const url = new URL(`http://internal${req.url}`);
    const { pathname } = url;
    const method = req.method === 'HEAD' ? 'GET' : req.method;
    const dynamic = pathname.startsWith('/api/') || pathname.startsWith('/oauth/');

    if (dynamic && !limiter.take(clientIp(req, config.trustProxy))) {
      res.setHeader('Retry-After', Math.ceil(config.rateLimit.windowMs / 1000));
      if (pathname.startsWith('/oauth/')) return oauthFailure(req, res, 429, 'too_many_requests');
      throw new AppError('too_many_requests', 429);
    }
    // In local development 127.0.0.1 and localhost are different origins: move pages to the configured one.
    if (devLoopback && req.method === 'GET' && !pathname.startsWith('/api/') && pathname !== '/healthz'
      && isLocalRequest(req) && req.headers.host !== originUrl.host) {
      return redirect(res, config.appOrigin + req.url);
    }
    const key = `${method} ${pathname}`;
    const route = Object.hasOwn(routes, key) && !(req.method === 'HEAD' && dynamic) ? routes[key] : null;
    if (route) {
      let session = null;
      if (method === 'POST') {
        if (req.headers.origin !== config.appOrigin) throw new AppError('bad_origin', 403);
        session = current(req);
        if (!session || !safeEqual(req.headers['x-csrf-token'], session.csrf)) throw new AppError('csrf', 403);
      }
      return route(req, res, url, session);
    }
    if (!dynamic && method === 'GET') {
      // The raw path is used so encoded traversal is judged before any normalisation.
      const found = await resolveStatic(config.publicDir, req.url.split('?')[0]);
      if (found) return sendFile(req, res, found);
      // A person who mistyped an address gets a page; programs keep the JSON.
      const missing = !pathname.startsWith('/api/') && req.headers.accept?.includes('text/html')
        && await resolveStatic(config.publicDir, '/404.html');
      if (missing) return sendFile(req, res, missing, 404);
    }
    sendJson(res, 404, { error: 'not_found' });
  }

  const server = http.createServer(async (req, res) => {
    const started = Date.now();
    let code = '';
    // Never log query strings: they carry OAuth codes and state.
    res.on('close', () => {
      const path = String(req.url).split('?')[0].slice(0, 200);
      config.log(`${req.method} ${path} ${res.statusCode} ${Date.now() - started}ms${code ? ` ${code}` : ''}`);
    });
    for (const [name, value] of Object.entries(headers)) res.setHeader(name, value);
    try {
      await handle(req, res);
    } catch (err) {
      code = err instanceof AppError ? err.code : `internal:${err?.name}`;
      if (res.headersSent) return res.destroy();
      sendJson(res, err instanceof AppError ? err.status : 500, { error: err instanceof AppError ? err.code : 'internal' });
    }
  });
  server.requestTimeout = 60_000;
  server.headersTimeout = 20_000;
  const sweeper = setInterval(() => sessions.sweep(), config.sweepMs);
  sweeper.unref();
  server.on('close', () => {
    clearInterval(sweeper);
    sessions.close();
  });
  return Object.assign(server, { sessionStore: sessions });
}
