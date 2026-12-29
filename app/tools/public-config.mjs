import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

/* public/config.js is sent to every visitor, so the build stops when it seems to hold a server secret:
   a setting named like one, or a Turnstile secret key (35 characters; a site key has 24). The value is never printed. */
const NAME = /secret|salt|passw|private|credential|service_?role|api_?token|access_?token/i;
export function configProblems(text) {
  const out = [], code = text.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const [, key, , value] of code.matchAll(/["']?([A-Za-z_]\w*)["']?\s*:\s*(["'`])(.*?)\2/g)) {
    if (value && NAME.test(key)) out.push(key + ' looks like a server secret');
    else if (/^[0-9]x[A-Za-z0-9_-]{31,}$/.test(value.trim())) out.push(key + ' holds a Turnstile secret key, not a site key');
  }
  return out;
}
export function publicConfig() {
  let file = '';
  return {
    name: 'room-public-config', apply: 'build',
    configResolved(c) { file = c.publicDir ? resolve(c.publicDir, 'config.js') : ''; },
    buildStart() {
      const bad = file && existsSync(file) ? configProblems(readFileSync(file, 'utf8')) : [];
      if (bad.length) throw new Error('public/config.js: ' + bad.join('; ') + '. Everyone can read this file. Server secrets go in with "wrangler secret put".');
    }
  };
}
