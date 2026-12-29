import { flashLoad } from '../core/env';

/* plucked strings synthesized in the browser (Karplus-Strong) */
let actx: AudioContext | null = null;
/** 브라우저가 사용자 동작 안에서만 소리를 허락하므로 누르는 동작 안에서 부른다 */
export function audio(): AudioContext {
  const AC: typeof AudioContext = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ac = actx = actx || new AC();
  /* iOS는 전화나 잠금 뒤에 'suspended'가 아니라 'interrupted'로 둔다 */
  wake(ac);
  return ac;
}
function wake(ac: AudioContext): void {
  if ((ac.state as string) === 'running' || ac.state === 'closed') return;
  try { const p = ac.resume() as Promise<void> | undefined; if (p && typeof p.catch === 'function') p.catch(() => {}); } catch {}
}
export const audioIfAny = (): AudioContext | null => actx;
/* 전화나 잠금으로 끊긴 소리를 사용자 동작 안에서만 되살릴 수 있는 브라우저가 있다 */
addEventListener('pointerdown', () => { if (actx && !document.hidden) wake(actx); }, { passive: true, capture: true });
export function clink(): void {
  try {
    const ac = audio(), t0 = ac.currentTime + 0.01, out = ac.createGain(); out.gain.value = 0.2; out.connect(ac.destination);
    const n = 3 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) {
      const t = t0 + (i ? 0.05 + Math.random() * 0.42 : 0), base = 2300 + Math.random() * 2300, len = 0.09 + Math.random() * 0.16, v = (i ? 0.35 + Math.random() * 0.5 : 1);
      [1, 2.76, 5.4].forEach((m, k) => {
        const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sine'; o.frequency.value = base * m;
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v / (1 + k * 1.6), t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + len / (1 + k * 0.5));
        o.connect(g); g.connect(out); o.start(t); o.stop(t + len + 0.05);
      });
    }
    const o = ac.createOscillator(), g = ac.createGain(); o.type = 'triangle'; o.frequency.value = 620;
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.5, t0 + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.07);
    o.connect(g); g.connect(out); o.start(t0); o.stop(t0 + 0.1);
  } catch { }
}
export function blindSound(dur: number, down: boolean): void {
  try {
    const ac = audio(), t0 = ac.currentTime + 0.01, sr = ac.sampleRate, n = Math.floor(sr * (dur + 0.05)), buf = ac.createBuffer(1, n, sr), d = buf.getChannelData(0);
    const ticks = 24;
    for (let k = 0; k < ticks; k++) {
      const x = (k + 0.5) / ticks, at = Math.floor((down ? Math.sqrt(x) : 1 - Math.cbrt(1 - x)) * dur * sr), v = 0.45 + Math.random() * 0.55, len = Math.floor(sr * 0.012);
      for (let i = 0; i < len && at + i < n; i++) d[at + i] += (Math.random() * 2 - 1) * v * Math.exp(-i / (sr * 0.0025));
    }
    for (let i = 0; i < n; i++) { const x = i / (dur * sr); if (x < 1) d[i] += (Math.random() * 2 - 1) * 0.1 * Math.sin(Math.PI * x) ** 2; }
    const src = ac.createBufferSource(); src.buffer = buf;
    const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2400; bp.Q.value = 0.7;
    const g = ac.createGain(); g.gain.value = 0.3; src.connect(bp); bp.connect(g); g.connect(ac.destination); src.start(t0);
    if (down) {
      const o = ac.createOscillator(), og = ac.createGain(), t1 = t0 + dur; o.type = 'triangle'; o.frequency.setValueAtTime(210, t1); o.frequency.exponentialRampToValueAtTime(110, t1 + 0.08);
      og.gain.setValueAtTime(0.0001, t1); og.gain.exponentialRampToValueAtTime(0.3, t1 + 0.006); og.gain.exponentialRampToValueAtTime(0.0001, t1 + 0.11);
      o.connect(og); og.connect(ac.destination); o.start(t1); o.stop(t1 + 0.14);
    }
  } catch { }
}
export function click(): void {
  try {
    const ac = audio(), t = ac.currentTime + 0.005, sr = ac.sampleRate, buf = ac.createBuffer(1, Math.floor(sr * 0.03), sr), d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (sr * 0.004));
    const src = ac.createBufferSource(); src.buffer = buf;
    const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2600; bp.Q.value = 1.2;
    const g = ac.createGain(); g.gain.value = 0.35; src.connect(bp); bp.connect(g); g.connect(ac.destination); src.start(t);
  } catch {}
}
let drive: WaveShaperNode['curve'] = null;
function driveCurve(): WaveShaperNode['curve'] {
  if (drive) return drive;
  const curve = new Float32Array(1024);
  for (let i = 0; i < 1024; i++) { const x = i / 511.5 - 1; curve[i] = Math.tanh(x * 2.2) / Math.tanh(2.2); }
  return drive = curve;
}
/** 스트럼마다 되먹임 고리를 만들면 서로 물려 있어 해제되지 않고 계속 계산되므로 하나를 함께 쓴다 */
let echo: DelayNode | null = null;
function echoOf(ac: AudioContext): DelayNode {
  if (echo) return echo;
  const dl = ac.createDelay(1), fb = ac.createGain(), wet = ac.createGain();
  dl.delayTime.value = 0.27; fb.gain.value = 0.3; wet.gain.value = 0.22;
  dl.connect(fb); fb.connect(dl); dl.connect(wet); wet.connect(ac.destination);
  return echo = dl;
}
export function strum(): void {
  try {
    const ac = audio();
    const sr = ac.sampleRate, buf = ac.createBuffer(1, Math.floor(sr * 2.8), sr), d = buf.getChannelData(0);
    [164.81, 246.94, 329.63, 415.30, 493.88].forEach((f, ni) => {
      const N = Math.round(sr / f), ring = new Float32Array(N);
      for (let i = 0; i < N; i++) ring[i] = Math.random() * 2 - 1;
      let idx = 0;
      for (let i = Math.floor(ni * 0.02 * sr); i < d.length; i++) {
        const j = idx + 1 === N ? 0 : idx + 1, v = ring[idx];
        ring[idx] = 0.4986 * (v + ring[j]); d[i] += v * 0.2; idx = j;
      }
    });
    const src = ac.createBufferSource(); src.buffer = buf;
    const sh = ac.createWaveShaper();
    sh.curve = driveCurve();
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 4200;
    const out = ac.createGain(); out.gain.value = 0.45;
    src.connect(sh); sh.connect(lp); lp.connect(out); out.connect(ac.destination);
    out.connect(echoOf(ac));
    src.onended = () => { try { out.disconnect(); } catch {} };
    src.start();
  } catch { flashLoad('This browser cannot play sound.'); }
}
