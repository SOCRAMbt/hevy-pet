// Production build: copy runtime files to dist/ and verify every referenced asset exists.
import { cp, mkdir, readdir, readFile, rm, access, writeFile } from 'node:fs/promises';
import path from 'node:path';

await rm('dist', { recursive: true, force: true });
await mkdir('dist', { recursive: true });
await cp('src', 'dist/src', { recursive: true });
await cp('public', 'dist/public', { recursive: true });
await writeFile('dist/package.json', JSON.stringify({ name: 'hevy-pet', private: true, type: 'module', scripts: { start: 'node src/server/main.js' } }, null, 2));

for (const name of ['smug', 'proud', 'shocked', 'confused', 'celebrating', 'flex']) await access(`dist/public/mascot/${name}.webp`);
await access('dist/public/og.png');
for (const file of (await readdir('dist/public', { recursive: true })).filter((f) => /\.(html|css)$/.test(f))) {
  const text = await readFile(path.join('dist/public', file), 'utf8');
  for (const [, ref] of text.matchAll(/(?:src|href)="(\/?[^"#:?]+\.[a-z0-9]+)"|url\(["']?(\/?[^"')#:]+\.[a-z0-9]+)/gi)) {
    if (ref) await access(path.join('dist/public', ref.startsWith('/') ? ref : path.join(path.dirname(file), ref)));
  }
}
console.log('build ok -> dist/');
