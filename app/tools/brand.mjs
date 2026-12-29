import { readFileSync } from 'node:fs';

// The nonce-protected admin page needs one self-contained module without imports.
export function standaloneCat() {
  const source = name => readFileSync(new URL('../src/' + name + '.js', import.meta.url), 'utf8');
  return [source('core/seoul-clock'), source('branding/cat'), `
    installCat(() => {
      const now = seoulNow();
      return slotWeights(now.h, ...sunTimes(now.doy));
    });
  `].join('\n');
}
