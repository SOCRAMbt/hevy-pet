import { fileURLToPath } from 'node:url';

export const HEVY_URLS = {
  authorizeUrl: 'https://hevy.com/oauth/authorize',
  tokenUrl: 'https://hevy.com/api/token',
  apiUrl: 'https://api.hevyapp.com',
};

const DEFAULTS = {
  port: 3000,
  appOrigin: 'http://localhost:3000',
  nodeEnv: 'development',
  clientId: '',
  clientSecret: '',
  apiKey: '',
  trustProxy: false,
  publicDir: fileURLToPath(new URL('../../public', import.meta.url)),
  now: () => Date.now(),
  log: (/** @type {string} */ line) => console.log(line),
  timeoutMs: 10_000,
  fetchDeadlineMs: 45_000,
  cacheTtlMs: 5 * 60_000,
  errorBackoffMs: 15_000,
  sweepMs: 30_000,
  idleTtlMs: 2 * 3600_000,
  maxAgeMs: 24 * 3600_000,
  maxSessions: 5000,
  maxWorkoutPages: 30,
  maxTemplatePages: 20,
  requestBudget: 60,
  // Per client IP. Generous for a person, tight enough to stop a loop.
  rateLimit: { max: 300, windowMs: 60_000 },
  // Hevy allows 1000 requests per 5 minutes for this server's IP, shared by all visitors.
  upstreamLimit: { max: 900, windowMs: 5 * 60_000 },
};

/** Fill defaults and enforce that upstream URLs cannot be overridden in production. */
export function resolveConfig(input = {}) {
  const config = { ...DEFAULTS, ...HEVY_URLS };
  for (const [key, value] of Object.entries(input)) if (value !== undefined && value !== '') config[key] = value;
  const origin = new URL(config.appOrigin);
  config.appOrigin = origin.origin;
  if (config.nodeEnv === 'production') Object.assign(config, HEVY_URLS);
  return config;
}

/** Deployment mistakes worth a line at startup. @param {NodeJS.ProcessEnv} env */
export function startupWarnings(config, env) {
  const warnings = [];
  if (config.nodeEnv !== 'production') return warnings;
  if (!config.appOrigin.startsWith('https:')) {
    warnings.push('APP_ORIGIN is not https: session cookies will not be marked Secure.');
  }
  if (!env.TRUST_PROXY) {
    warnings.push('TRUST_PROXY is unset: behind a reverse proxy all visitors share one rate limit. Set TRUST_PROXY=1 there.');
  }
  return warnings;
}

/** @param {NodeJS.ProcessEnv} env */
export function loadConfig(env) {
  const port = Number(env.PORT) || 3000;
  return resolveConfig({
    port,
    appOrigin: env.APP_ORIGIN || `http://localhost:${port}`,
    nodeEnv: env.NODE_ENV,
    clientId: env.HEVY_CLIENT_ID,
    clientSecret: env.HEVY_CLIENT_SECRET,
    apiKey: env.HEVY_API_KEY,
    authorizeUrl: env.HEVY_AUTHORIZE_URL,
    tokenUrl: env.HEVY_TOKEN_URL,
    apiUrl: env.HEVY_API_URL,
    trustProxy: env.TRUST_PROXY === '1',
  });
}
