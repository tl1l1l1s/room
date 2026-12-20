import * as THREE from 'three';

export type Draw2D = (g: CanvasRenderingContext2D, w: number, h: number) => void;

export function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = w; c.height = h; return c;
}

export function ctex(w: number, h: number, draw: Draw2D): THREE.CanvasTexture {
  const c = makeCanvas(w, h);
  draw(c.getContext('2d')!, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  t.userData.canvas = c; return t;
}
export const canvasOf = (t: THREE.Texture): HTMLCanvasElement => t.userData.canvas as HTMLCanvasElement;
