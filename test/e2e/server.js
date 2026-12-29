// Starts the mock Hevy upstream and the real app pointed at it.
import { startMockHevy } from '../mock-hevy.js';

const mock = await startMockHevy({ port: 3180 });
Object.assign(process.env, {
  PORT: '3179',
  APP_ORIGIN: 'http://localhost:3179',
  NODE_ENV: 'test',
  HEVY_CLIENT_ID: 'test-client',
  HEVY_CLIENT_SECRET: 'test-secret',
  HEVY_API_KEY: '',
  HEVY_AUTHORIZE_URL: `${mock.url}/oauth/authorize`,
  HEVY_TOKEN_URL: `${mock.url}/api/token`,
  HEVY_API_URL: mock.url,
});
await import('../../src/server/main.js');
