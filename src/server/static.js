import { createReadStream } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import path from 'node:path';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
};

/** Map a raw URL path to a file strictly inside `root`, or null. */
export async function resolveStatic(root, rawPath) {
  let decoded;
  try {
    decoded = decodeURIComponent(rawPath);
  } catch {
    return null;
  }
  // No control characters, backslashes, drive or stream colons, dot files or parent segments.
  if (/[\\:]/.test(decoded) || [...decoded].some((c) => c < ' ')) return null;
  const segments = decoded.split('/').filter(Boolean);
  if (segments.some((s) => s.startsWith('.'))) return null;
  if (!segments.length) segments.push('index.html');
  else if (!path.extname(segments.at(-1))) segments[segments.length - 1] += '.html';

  const type = TYPES[path.extname(segments.at(-1)).toLowerCase()];
  if (!type) return null;
  try {
    const base = await realpath(root);
    const file = await realpath(path.join(base, ...segments));
    if (!file.startsWith(base + path.sep)) return null;
    const info = await stat(file);
    return info.isFile() ? { file, type, size: info.size } : null;
  } catch {
    return null;
  }
}

export function sendFile(req, res, found, status = 200) {
  res.writeHead(status, { 'Content-Type': found.type, 'Content-Length': found.size, 'Cache-Control': 'no-cache' });
  if (req.method === 'HEAD') return res.end();
  createReadStream(found.file).on('error', () => res.destroy()).pipe(res);
}
