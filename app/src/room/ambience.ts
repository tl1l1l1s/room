import { translate as tr } from '../i18n/desktop';
import { subscribe } from '../core/preferences';
import { $, reduce } from '../core/env';
import { fetchBytes } from '../core/net';
import type { WantState } from './seoul';
import { audio, audioIfAny } from './sound';

/* The recordings are fetched only after the button is first switched on. If one cannot be loaded,
   a synthesized sound stands in (silence for the birds). Lightning shows even with the sound off. */
type Layer = 'rain' | 'wind' | 'crickets' | 'birds';
/** [file, loop length in seconds]. The file repeats half a second of the loop at each end so decoder padding cannot leave a gap */
const FILES: Record<Layer, [string, number]> = { rain: ['snd/rain.mp3', 24], wind: ['snd/wind.mp3', 28], crickets: ['snd/crickets.mp3', 16], birds: ['snd/dawn-birds.mp3', 79.3] };
const CLAPS = ['snd/thunder1.mp3', 'snd/thunder2.mp3', 'snd/thunder3.mp3'];
const LAYERS = Object.keys(FILES) as Layer[];

export const amb = { on: false, flash: 0, made: {} as Record<string, 'file' | 'synth'> };

let out: GainNode | null = null;
const gains: Partial<Record<Layer, GainNode>> = {}, started: Partial<Record<Layer, boolean>> = {};
const claps: (AudioBuffer | null | undefined)[] = [];
const url = (f: string): string => new URL(f, document.baseURI).href;

async function fetchBuffer(ac: AudioContext, f: string): Promise<AudioBuffer> {
  const data = await fetchBytes(url(f));
  return await new Promise<AudioBuffer>((ok, no) => { const p = ac.decodeAudioData(data, ok, no); if (p && typeof p.catch === 'function') p.catch(no); });
}
function noiseBuf(ac: AudioContext, sec: number, shape: (i: number, n: number, sr: number, white: number, st: { a: number; b: number }) => number): AudioBuffer {
  const sr = ac.sampleRate, n = Math.floor(sr * sec), buf = ac.createBuffer(1, n, sr), d = buf.getChannelData(0), st = { a: 0, b: 0 };
  for (let i = 0; i < n; i++) d[i] = shape(i, n, sr, Math.random() * 2 - 1, st);
  const f = Math.floor(sr * SEAM); for (let i = 0; i < f; i++) { const w = i / f; d[i] = d[i] * w + d[n - f + i] * (1 - w); }   // 처음과 끝 SEAM초를 섞어 두었으므로 되풀이는 끝 SEAM초 앞에서 돌아간다 (startLayer의 loopEnd)
  return buf;
}
const SEAM = 0.25;
const SYNTH: Record<Layer, (ac: AudioContext) => AudioBuffer> = {
  rain: ac => noiseBuf(ac, 4, (_i, _n, _sr, w, st) => { st.a += (w - st.a) * 0.35; st.b += (st.a - st.b) * 0.02; return (st.a - st.b) * 0.5 + (Math.random() < 0.0006 ? w * 0.6 : 0); }),
  wind: ac => noiseBuf(ac, 8, (i, n, _sr, w, st) => { st.a += (w - st.a) * 0.012; st.b += (st.a - st.b) * 0.02; return st.b * 9 * (0.55 + 0.45 * Math.sin(i / n * Math.PI * 2 * 3) * Math.sin(i / n * Math.PI * 2)); }),
  crickets: ac => noiseBuf(ac, 3, (i, _n, sr) => { const t = i / sr, p = (t * 2.1) % 1, on = p < 0.55 ? Math.pow(Math.abs(Math.sin(p / 0.55 * Math.PI * 7)), 3) : 0; return Math.sin(t * 2 * Math.PI * 4300) * on * 0.16; }),
  birds: ac => ac.createBuffer(1, ac.sampleRate, ac.sampleRate)
};
function synthClap(ac: AudioContext): AudioBuffer {
  const sr = ac.sampleRate, n = Math.floor(sr * 6), buf = ac.createBuffer(1, n, sr), d = buf.getChannelData(0); let a = 0, b = 0;
  for (let i = 0; i < n; i++) { const t = i / sr; a += ((Math.random() * 2 - 1) - a) * 0.02; b += (a - b) * 0.03; d[i] = b * 14 * Math.exp(-t * 0.8) * (0.6 + 0.4 * Math.sin(t * 9) * Math.sin(t * 2.3)) * Math.min(1, t * 30); }
  return buf;
}
const playing: Partial<Record<Layer, { src: AudioBufferSourceNode; g: GainNode }>> = {};
function play(k: Layer, buf: AudioBuffer, loop: [number, number], at: number): void {
  const ac = audio(), now = ac.currentTime, old = playing[k];
  const src = ac.createBufferSource(), g = ac.createGain(); src.buffer = buf; src.loop = true;
  if (buf.duration > loop[1]) { src.loopStart = loop[0]; src.loopEnd = loop[1]; }
  g.gain.value = old ? 0 : 1; if (old) g.gain.setTargetAtTime(1, now, 0.25);
  src.connect(g); g.connect(gains[k]!); src.start(0, at);
  if (old) { old.g.gain.setTargetAtTime(0, now, 0.25); try { old.src.stop(now + 1.5); } catch { } }
  playing[k] = { src, g };
}
const AGAIN = [20, 60, 180];
async function startLayer(k: Layer, tries = 0): Promise<void> {
  if ((started[k] && !tries) || !out) return; started[k] = true;
  const ac = audio();
  try {
    const buf = await fetchBuffer(ac, FILES[k][0]);
    amb.made[k] = 'file'; play(k, buf, [0.5, 0.5 + FILES[k][1]], 0.5 + (k === 'birds' ? Math.random() * FILES[k][1] : 0));
  } catch {
    if (!tries) { const buf = SYNTH[k](ac); amb.made[k] = 'synth'; play(k, buf, [0, buf.duration - SEAM], 0); }
    if (tries < AGAIN.length) setTimeout(() => { void startLayer(k, tries + 1); }, AGAIN[tries] * 1000);
  }
}
function playClap(vol: number): void {
  if (!out) return; const ac = audio(), i = Math.floor(Math.random() * CLAPS.length);
  const go = (buf: AudioBuffer): void => { const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = buf; s.playbackRate.value = 0.92 + Math.random() * 0.16; g.gain.value = vol; s.connect(g); g.connect(out!); s.start(); };
  const have = claps[i]; if (have) { go(have); return; }
  const fake = (): void => { go(clapSynth[i] ||= synthClap(ac)); };
  if (have === null) { if (clapSynth[i]) fake(); return; }
  if (clapSynth[i] && performance.now() - clapTried[i] < 20000) { fake(); return; }
  claps[i] = null; clapTried[i] = performance.now();
  fetchBuffer(ac, CLAPS[i]).then(b => { amb.made.thunder = 'file'; claps[i] = b; go(b); }, () => { amb.made.thunder = 'synth'; claps[i] = undefined; fake(); });
}
const clapSynth: (AudioBuffer | undefined)[] = [], clapTried: number[] = [];

const btn = $<HTMLButtonElement>('#snd');
function paint(): void {
  if (!btn) return;
  btn.setAttribute('aria-pressed', amb.on ? 'true' : 'false'); btn.title = tr(amb.on ? 'Turn weather sounds off' : 'Turn weather sounds on');
  btn.setAttribute('aria-label', btn.title);
}
export function toggleAmbience(): void {
  amb.on = !amb.on; paint();
  try {
    const ac = audio();
    if (!out) {
      out = ac.createGain(); out.gain.value = 0;
      const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 7500;
      out.connect(lp); lp.connect(ac.destination);
      for (const k of LAYERS) { const g = ac.createGain(); g.gain.value = 0; g.connect(out); gains[k] = g; }
    }
    out.gain.setTargetAtTime(amb.on ? 1 : 0, ac.currentTime, 0.25);
  } catch { amb.on = false; paint(); }
}
subscribe(paint);
if (btn) { btn.addEventListener('click', toggleAmbience); paint(); }
/* 가려진 탭에서는 프레임이 멈춰 날씨를 따라가지 못하므로 소리를 끈다 */
document.addEventListener('visibilitychange', () => {
  const ac = audioIfAny(); if (!ac || !out) return;
  try {
    if (document.hidden) out.gain.setTargetAtTime(0, ac.currentTime, 0.12);
    else { audio(); out.gain.setTargetAtTime(amb.on ? 1 : 0, ac.currentTime, 0.4); }
  } catch { }
});

export function levels(w: WantState): Record<Layer, number> {
  const wet = w.rain || w.snow, warm = w.month >= 5 && w.month <= 10 && (w.temp == null || w.temp >= 12);
  const dawn = Math.min(1, Math.max(0, (w.h - (w.sr - 0.5)) / 0.5)) * Math.min(1, Math.max(0, (w.sr + 2.2 - w.h) / 0.6));
  return { rain: w.rain ? 0.6 : 0, wind: w.wind > 0 ? 0.18 + 0.5 * w.wind : 0, crickets: !wet && warm ? w.night * 0.5 : 0, birds: !wet ? dawn * 0.45 : 0 };
}
let strikeIn = 3 + Math.random() * 3, since = 99, clapIn = -1, clapVol = 0, tick = 0, seen = 0;
export function stepAmbience(dt: number, w: WantState): void {
  since += dt;
  if (w.thunder) {
    strikeIn -= dt;
    if (strikeIn <= 0) { since = 0; strikeIn = 9 + Math.random() * 19; clapIn = 0.5 + Math.random() * 2.2; clapVol = 1.05 - clapIn * 0.25; }
  } else strikeIn = Math.min(strikeIn, 3 + Math.random() * 3);
  if (reduce) amb.flash = since < 1.4 ? Math.sin(since / 1.4 * Math.PI) * 0.25 : 0;            // 깜빡임을 줄이는 설정이면 한 번만 은은하게
  else amb.flash = since < 0.07 ? 1 : since < 0.13 ? 0.12 : since < 0.22 ? 0.8 : since < 1.2 ? 0.8 * Math.exp(-(since - 0.22) * 6) : 0;
  if (clapIn >= 0) { clapIn -= dt; if (clapIn < 0 && amb.on) playClap(clapVol); }
  seen -= dt;
  if (seen <= 0 && btn) { seen = 0.5; const l = levels(w), any = !!w.thunder || LAYERS.some(k => l[k] > 0.03); if (btn.hidden === any) btn.hidden = !any; }
  if (!amb.on || !out) return;
  tick -= dt; if (tick > 0) return; tick = 0.4;
  const lv = levels(w), now = audio().currentTime;
  for (const k of LAYERS) { if (lv[k] > 0.001) void startLayer(k); gains[k]!.gain.setTargetAtTime(lv[k], now, 0.9); }
}
