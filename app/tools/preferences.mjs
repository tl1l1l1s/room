import { readFileSync } from 'node:fs';

export function inlinePreferences(html) {
  return html.replace('/* ROOM_PREFERENCES */', () =>
    readFileSync(new URL('../public/preferences.js', import.meta.url), 'utf8'));
}
