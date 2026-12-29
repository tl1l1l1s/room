import { rest } from '../core/rest';

type G = CanvasRenderingContext2D;

function ribbon(g: G, w: number, h: number, y0: number, y1: number, bend: number, thick: number, c0: string, c1: string, alpha: number): void {
  const gr = g.createLinearGradient(0, h * y0, w, h * y1); gr.addColorStop(0, c0); gr.addColorStop(1, c1);
  g.save(); g.globalAlpha = alpha; g.fillStyle = gr; g.shadowColor = 'rgba(20,16,40,.35)'; g.shadowBlur = h * 0.06; g.shadowOffsetY = -h * 0.012;
  g.beginPath();
  g.moveTo(-w * 0.1, h * y0);
  g.bezierCurveTo(w * 0.3, h * (y0 - bend * 1.6), w * 0.55, h * (y1 + bend * 2.1), w * 1.1, h * y1);
  g.lineTo(w * 1.1, h * (y1 + thick));
  g.bezierCurveTo(w * 0.6, h * (y1 + thick + bend * 2.3), w * 0.32, h * (y0 + thick - bend * 1.5), -w * 0.1, h * (y0 + thick * 1.25));
  g.closePath(); g.fill(); g.restore();
}
function* paint(g: G, w: number, h: number): Generator<void> {
  const base = g.createLinearGradient(0, 0, w * 0.9, h);
  base.addColorStop(0, '#262b52'); base.addColorStop(0.45, '#5a3f78'); base.addColorStop(1, '#c4566a');
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  const glow = g.createRadialGradient(w * 0.82, h * 0.1, 0, w * 0.82, h * 0.1, w * 0.7);
  glow.addColorStop(0, 'rgba(255,196,128,.55)'); glow.addColorStop(1, 'rgba(255,196,128,0)');
  g.fillStyle = glow; g.fillRect(0, 0, w, h); yield;
  ribbon(g, w, h, 0.42, -0.05, 0.22, 0.34, '#3a4390', '#f0a070', 0.9); yield;
  ribbon(g, w, h, 0.62, 0.12, 0.2, 0.3, '#7a3f8c', '#f4b36a', 0.92); yield;
  ribbon(g, w, h, 0.8, 0.34, 0.18, 0.3, '#c2476f', '#f6c777', 0.94); yield;
  ribbon(g, w, h, 0.98, 0.58, 0.16, 0.36, '#e0714f', '#f9dc9a', 0.96); yield;
  ribbon(g, w, h, 1.14, 0.84, 0.12, 0.4, '#f2a35e', '#fdeecb', 1);
}
export function paintWallpaper(g: G, w: number, h: number): void { for (const _ of paint(g, w, h)); }
let url = '';
export function wallpaperURL(): string {
  if (url) return url;
  try {
    const c = document.createElement('canvas'); c.width = 1320; c.height = 792;
    const g = c.getContext('2d'); if (!g) return '';
    paintWallpaper(g, c.width, c.height); url = c.toDataURL('image/jpeg', 0.9);
  } catch { url = ''; }
  return url;
}
/** 배경 그림을 나누어 미리 그려 둔다. 실패하면 wallpaperURL이 한 번에 그린다 */
export async function prepWallpaper(): Promise<void> {
  if (url) return;
  try {
    const c = document.createElement('canvas'); c.width = 1320; c.height = 792;
    const g = c.getContext('2d'); if (!g) return;
    for (const _ of paint(g, c.width, c.height)) await rest();
    const b = await new Promise<Blob | null>(ok => { c.toBlob(ok, 'image/jpeg', 0.9); }); if (!b) return;
    const s = await new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => { ok(r.result as string); }; r.onerror = () => { no(r.error); }; r.readAsDataURL(b); });
    if (!url) url = s;
  } catch { }
}
