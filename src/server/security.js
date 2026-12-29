import { randomBytes, timingSafeEqual } from 'node:crypto';

export const randomToken = () => randomBytes(32).toString('base64url');

/** Constant time string comparison. Empty or non-string values never match. */
export function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || !a) return false;
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function securityHeaders(https) {
  return {
    'Content-Security-Policy': "default-src 'self'; img-src 'self' https://pump-app.s3.eu-west-2.amazonaws.com; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; object-src 'none'",
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'same-origin',
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Cross-Origin-Resource-Policy': 'same-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    ...(https ? { 'Strict-Transport-Security': 'max-age=31536000' } : {}),
  };
}

/** Fixed window limiter. `take(key)` returns false once the window is used up. */
export function createLimiter({ max, windowMs }, now) {
  const buckets = new Map();
  return {
    take(key) {
      const t = now();
      let bucket = buckets.get(key);
      if (!bucket || t >= bucket.reset) {
        if (buckets.size >= 10_000) {
          for (const [k, b] of buckets) if (t >= b.reset) buckets.delete(k);
          if (buckets.size >= 10_000) buckets.delete(buckets.keys().next().value);
        }
        bucket = { count: 0, reset: t + windowMs };
        buckets.set(key, bucket);
      }
      return ++bucket.count <= max;
    },
  };
}

export function clientIp(req, trustProxy) {
  if (trustProxy) {
    // Cloudflare, in front of the host, overwrites this header; the last forwarded hop may be its own proxy.
    const edge = String(req.headers['cf-connecting-ip'] || '').trim();
    if (edge) return edge;
    const forwarded = String(req.headers['x-forwarded-for'] || '').split(',').pop().trim();
    if (forwarded) return forwarded;
  }
  return req.socket.remoteAddress || 'unknown';
}

export const isLoopbackName = (host) => ['localhost', '127.0.0.1', '[::1]'].includes(host);

/** True only for a direct request from this machine addressed to a loopback name (blocks DNS rebinding and proxies). */
export function isLocalRequest(req) {
  const address = req.socket.remoteAddress || '';
  if (!['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(address)) return false;
  if (req.headers['x-forwarded-for'] || req.headers.forwarded) return false;
  return isLoopbackName(String(req.headers.host || '').replace(/:\d+$/, ''));
}

export function readCookie(req, name) {
  for (const part of String(req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return null;
}

export function cookieHeader(name, value, { secure, maxAge }) {
  return `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? '; Secure' : ''}`;
}
