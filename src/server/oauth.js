import { AppError } from './errors.js';

/**
 * One call to the Hevy token endpoint. Resolves with validated tokens or throws; upstream bodies are never surfaced.
 * @param {any} config
 * @param {Record<string,string>} grant
 */
export async function requestToken(config, grant) {
  let body;
  try {
    const res = await fetch(config.tokenUrl, {
      method: 'POST',
      headers: { accept: 'application/json', 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ ...grant, client_id: config.clientId, client_secret: config.clientSecret }),
      redirect: 'error',
      signal: AbortSignal.timeout(config.timeoutMs),
    });
    if (!res.ok) {
      await res.body?.cancel();
      throw new AppError('exchange_failed', res.status);
    }
    body = await res.json();
  } catch (err) {
    throw err instanceof AppError ? err : new AppError('exchange_failed');
  }
  const ok = (v) => typeof v === 'string' && v.length > 0 && v.length < 8192 && !/\s/.test(v);
  if (!ok(body?.access_token) || !ok(body?.refresh_token) || !(Number(body.expires_in) > 0)) {
    throw new AppError('exchange_failed');
  }
  return {
    tokens: {
      access: body.access_token,
      refresh: body.refresh_token,
      expiresAt: config.now() + Number(body.expires_in) * 1000,
    },
    username: typeof body.username === 'string' ? body.username.slice(0, 80) : null,
  };
}
