import * as THREE from 'three';

/* three r169의 AgXToneMapping과 같은 식과 그 역. 설정의 HEX가 화면에 그 색으로 보이도록 장면 값을 거꾸로 구한다 (노출 1 기준). */
type V3 = [number, number, number];
type M3 = [V3, V3, V3];
const inv = (m: M3): M3 => {
  const [[a, b, c], [d, e, f], [g, h, i]] = m, A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g, det = a * A + b * B + c * C;
  return [[A / det, -(b * i - c * h) / det, (b * f - c * e) / det], [B / det, (a * i - c * g) / det, -(a * f - c * d) / det], [C / det, -(a * h - b * g) / det, (a * e - b * d) / det]];
};
/* GLSL의 mat3는 열 우선이라 행으로 옮겨 적었다 */
const SRGB_TO_2020: M3 = [[0.6274, 0.3293, 0.0433], [0.0691, 0.9195, 0.0113], [0.0164, 0.0880, 0.8956]];
const R2020_TO_SRGB: M3 = [[1.6605, -0.5876, -0.0728], [-0.1246, 1.1329, -0.0083], [-0.0182, -0.1006, 1.1187]];
const INSET: M3 = [[0.856627153315983, 0.0951212405381588, 0.0482516061458583], [0.137318972929847, 0.761241990602591, 0.101439036467562], [0.11189821299995, 0.0767994186031903, 0.811302368396859]];
const OUTSET: M3 = [[1.1271005818144368, -0.11060664309660323, -0.016493938717834573], [-0.1413297634984383, 1.157823702216272, -0.016493938717834257], [-0.14132976349843826, -0.11060664309660294, 1.2519364065950405]];
const SRGB_TO_2020_I = inv(SRGB_TO_2020), R2020_TO_SRGB_I = inv(R2020_TO_SRGB), INSET_I = inv(INSET), OUTSET_I = inv(OUTSET);
const MIN_EV = -12.47393, MAX_EV = 4.026069;
const sig = (x: number): number => { const x2 = x * x, x4 = x2 * x2; return 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232; };
const sigInv = (y: number): number => { let lo = 0, hi = 1; for (let i = 0; i < 26; i++) { const m = (lo + hi) / 2; if (sig(m) < y) lo = m; else hi = m; } return (lo + hi) / 2; };

const dot3 = (m: V3, x: number, y: number, z: number): number => m[0] * x + m[1] * y + m[2] * z;
const unGamma = (x: number): number => Math.pow(Math.max(0, x), 1 / 2.2);
const unSig = (x: number): number => Math.pow(2, sigInv(Math.min(0.999, Math.max(0.0005, x))) * (MAX_EV - MIN_EV) + MIN_EV);
/* 매 프레임 여러 번 불리므로 배열을 만들지 않고 결과를 _o에 담는다 */
const _o: V3 = [0, 0, 0];
function invTo(r: number, g: number, b: number): void {
  const a0 = unGamma(dot3(R2020_TO_SRGB_I[0], r, g, b)), a1 = unGamma(dot3(R2020_TO_SRGB_I[1], r, g, b)), a2 = unGamma(dot3(R2020_TO_SRGB_I[2], r, g, b));
  const b0 = unSig(dot3(OUTSET_I[0], a0, a1, a2)), b1 = unSig(dot3(OUTSET_I[1], a0, a1, a2)), b2 = unSig(dot3(OUTSET_I[2], a0, a1, a2));
  const c0 = dot3(INSET_I[0], b0, b1, b2), c1 = dot3(INSET_I[1], b0, b1, b2), c2 = dot3(INSET_I[2], b0, b1, b2);
  _o[0] = Math.max(0, dot3(SRGB_TO_2020_I[0], c0, c1, c2)); _o[1] = Math.max(0, dot3(SRGB_TO_2020_I[1], c0, c1, c2)); _o[2] = Math.max(0, dot3(SRGB_TO_2020_I[2], c0, c1, c2));
}
export function agxInv(d: V3): V3 { invTo(d[0], d[1], d[2]); return [_o[0], _o[1], _o[2]]; }
const _c = new THREE.Color();
export function sceneOf(display: string | THREE.Color, out: THREE.Color): THREE.Color {
  const c = typeof display === 'string' ? _c.set(display) : display; invTo(c.r, c.g, c.b);
  return out.setRGB(_o[0], _o[1], _o[2]);
}

/** AgX의 역을 채널별로 어림한 식 */
export const TONE_GLSL = `vec3 toScene(vec3 c) { c = clamp(c, 0.0, 0.965); return 0.65 * c / pow(1.0 - c, vec3(1.08)); }`;
