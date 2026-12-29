import { createServer } from 'node:net';
import { createApp } from '../../src/server/app.js';
import { startMockHevy } from '../mock-hevy.js';

async function freePort() {
  const probe = createServer();
  await new Promise((r) => probe.listen(0, '127.0.0.1', () => r(undefined)));
  const { port } = /** @type {import('node:net').AddressInfo} */ (probe.address());
  await new Promise((r) => probe.close(r));
  return port;
}

export async function setup(t, { mock: mockOpts = {}, config = {} } = {}) {
  const mock = await startMockHevy({ clientId: 'cid', clientSecret: 'very-secret', ...mockOpts });
  const port = await freePort();
  const origin = `http://127.0.0.1:${port}`;
  const logs = [];
  const clock = { offset: 0 };
  const app = createApp({
    appOrigin: origin,
    nodeEnv: 'test',
    clientId: 'cid',
    clientSecret: 'very-secret',
    authorizeUrl: `${mock.url}/oauth/authorize`,
    tokenUrl: `${mock.url}/api/token`,
    apiUrl: mock.url,
    now: () => Date.now() + clock.offset,
    log: (line) => logs.push(line),
    ...config,
  });
  await new Promise((r) => app.listen(port, '127.0.0.1', () => r(undefined)));
  t.after(async () => {
    app.closeAllConnections();
    await new Promise((r) => app.close(r));
    await mock.close();
  });
  return { mock, app, origin, logs, clock, client: () => createClient(origin) };
}

/** Minimal browser: one cookie jar, no automatic redirects. */
export function createClient(origin) {
  const client = {
    cookie: '',
    csrf: '',
    setCookie: '',
    async request(path, init = {}) {
      const res = await fetch(path.startsWith('http') ? path : origin + path, {
        redirect: 'manual',
        ...init,
        headers: { ...(client.cookie && path.startsWith('/') ? { cookie: client.cookie } : {}), ...init.headers },
      });
      const set = res.headers.get('set-cookie');
      if (set && path.startsWith('/')) {
        client.setCookie = set;
        const pair = set.split(';')[0];
        client.cookie = pair.endsWith('=') ? '' : pair;
      }
      return res;
    },
    async status() {
      const body = await (await client.request('/api/status')).json();
      client.csrf = body.csrf;
      return body;
    },
    post(path, body, headers = {}) {
      return client.request(path, {
        method: 'POST',
        body: body === undefined ? undefined : JSON.stringify(body),
        headers: { origin, 'x-csrf-token': client.csrf, 'content-type': 'application/json', ...headers },
      });
    },
    /** Run /oauth/start and the mock authorize page; returns the callback path. */
    async authorize() {
      const start = await client.request('/oauth/start');
      const authorize = await client.request(start.headers.get('location'));
      const back = new URL(authorize.headers.get('location'));
      return back.pathname + back.search;
    },
    async connect() {
      const res = await client.request(await client.authorize());
      return res.headers.get('location');
    },
    async roasts(query = 'lang=en&tz=UTC') {
      const res = await client.request(`/api/roasts?${query}`);
      return { status: res.status, body: await res.json() };
    },
  };
  return client;
}
