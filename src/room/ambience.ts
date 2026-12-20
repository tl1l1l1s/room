import { $, reduce } from '../core/env';
import { fetchBytes } from '../core/net';
import type { WantState } from './seoul';
import { audio } from './sound';

type Layer = 'rain' | 'wind' | 'crickets' | 'birds';
const FILES: Record<Layer, [string, number]> = { rain: ['snd/rain.mp3', 24], wind: ['snd/wind.mp3', 28], crickets: ['snd/crickets.mp3', 16], birds: ['snd/birds.mp3', 32] };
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
  const f = Math.floor(sr * 0.25); for (let i = 0; i < f; i++) { const w = i / f; d[i] = d[i] * w + d[n - f + i] * (1 - w); }
  return buf;
}
const SYNTH: Record<Layer, (ac: AudioContext) => AudioBuffer> = {
  rain: ac => noiseBuf(ac, 4, (_i, _n, _sr, w, st) => { st.a += (w - st.a) * 0.35; st.b += (st.a - st.b) * 0.02; return (st.a - st.b) * 0.5 + (Math.random() < 0.0006 ? w * 0.6 : 0); }),
  wind: ac => noiseBuf(ac, 8, (i, n, _sr, w, st) => { st.a += (w - st.a) * 0.012; st.b += (st.a - st.b) * 0.02; return st.b * 9 * (0.55 + 0.45 * Math.sin(i / n * Math.PI * 2 * 3) * Math.sin(i / n * Math.PI * 2)); }),
  crickets: ac => noiseBuf(ac, 3, (i, _n, sr) => { const t = i / sr, p = (t * 2.1) % 1, on = p < 0.55 ? Math.pow(Math.abs(Math.sin(p / 0.55 * Math.PI * 7)), 3) : 0; return Math.sin(t * 2 * Math.PI * 4300) * on * 0.16; }),
  birds: ac => noiseBuf(ac, 6, (i, _n, sr) => { const t = i / sr; let v = 0; for (const [at, f0, df] of [[0.4, 3200, 900], [0.62, 3600, -700], [2.1, 2800, 1300], [2.3, 3300, 600], [2.5, 3000, -500], [4.4, 3900, -900]]) { const x = t - at; if (x > 0 && x < 0.14) v += Math.sin(2 * Math.PI * (f0 * x + df * x * x * 3)) * Math.sin(x / 0.14 * Math.PI) * 0.2; } return v; })
};
function synthClap(ac: AudioContext): AudioBuffer {
  const sr = ac.sampleRate, n = Math.floor(sr * 6), buf = ac.createBuffer(1, n, sr), d = buf.getChannelData(0); let a = 0, b = 0;
  for (let i = 0; i < n; i++) { const t = i / sr; a += ((Math.random() * 2 - 1) - a) * 0.02; b += (a - b) * 0.03; d[i] = b * 14 * Math.exp(-t * 0.8) * (0.6 + 0.4 * Math.sin(t * 9) * Math.sin(t * 2.3)) * Math.min(1, t * 30); }
  return buf;
}
async function startLayer(k: Layer): Promise<void> {
  if (started[k] || !out) return; started[k] = true;
  const ac = audio(); let buf: AudioBuffer, loop: [number, number] | null = null;
  try { buf = await fetchBuffer(ac, FILES[k][0]); loop = [0.5, 0.5 + FILES[k][1]]; amb.made[k] = 'file'; }
  catch { buf = SYNTH[k](ac); amb.made[k] = 'synth'; }
  const src = ac.createBufferSource(); src.buffer = buf; src.loop = true;
  if (loop && buf.duration > loop[1]) { src.loopStart = loop[0]; src.loopEnd = loop[1]; }
  src.connect(gains[k]!); src.start(0, loop ? loop[0] : 0);
}
function playClap(vol: number): void {
  if (!out) return; const ac = audio(), i = Math.floor(Math.random() * CLAPS.length);
  const go = (buf: AudioBuffer): void => { const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = buf; s.playbackRate.value = 0.92 + Math.random() * 0.16; g.gain.value = vol; s.connect(g); g.connect(out!); s.start(); };
  const have = claps[i]; if (have) { go(have); return; }
  if (have === null) return;
  claps[i] = null;
  fetchBuffer(ac, CLAPS[i]).then(b => { amb.made.thunder = 'file'; return b; }, () => { amb.made.thunder = 'synth'; return synthClap(ac); }).then(b => { claps[i] = b; go(b); });
}

const btn = $<HTMLButtonElement>('#snd');
function paint(): void {
  if (!btn) return;
  btn.setAttribute('aria-pressed', amb.on ? 'true' : 'false'); btn.setAttribute('aria-label', amb.on ? 'Turn weather sounds off' : 'Turn weather sounds on'); btn.title = amb.on ? 'Turn weather sounds off' : 'Turn weather sounds on';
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
if (btn) { btn.addEventListener('click', toggleAmbience); paint(); }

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
  if (reduce) amb.flash = since < 1.4 ? Math.sin(since / 1.4 * Math.PI) * 0.25 : 0;
  else amb.flash = since < 0.07 ? 1 : since < 0.13 ? 0.12 : since < 0.22 ? 0.8 : since < 1.2 ? 0.8 * Math.exp(-(since - 0.22) * 6) : 0;
  if (clapIn >= 0) { clapIn -= dt; if (clapIn < 0 && amb.on) playClap(clapVol); }
  seen -= dt;
  if (seen <= 0 && btn) { seen = 0.5; const l = levels(w), any = !!w.thunder || LAYERS.some(k => l[k] > 0.03); if (btn.hidden === any) btn.hidden = !any; }
  if (!amb.on || !out) return;
  tick -= dt; if (tick > 0) return; tick = 0.4;
  const lv = levels(w), now = audio().currentTime;
  for (const k of LAYERS) { if (lv[k] > 0.001) void startLayer(k); gains[k]!.gain.setTargetAtTime(lv[k], now, 0.9); }
}
