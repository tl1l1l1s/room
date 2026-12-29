import { cameForProject } from './plain';
import { FAIL, QS } from './env';

function context(antialias: boolean) {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', {
    alpha: true, depth: true, stencil: false, antialias,
    premultipliedAlpha: true, preserveDrawingBuffer: false, powerPreference: 'default'
  });
  return gl && { canvas, context: gl, antialias, alpha: true };
}

function prepare() {
  if (FAIL === 'gl') return null;
  // The effects pass already uses a multisampled buffer.
  if (QS.get('fx') !== '0') {
    try {
      const target = context(false);
      const gl = target?.context;
      if (gl && (gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))) return target;
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
    } catch { /* Try the standard canvas. */ }
  }
  try { return context(true); } catch { return null; }
}

// Reuse the actual context so the capability check doesn't consume an extra GPU slot.
const graphics = cameForProject() ? null : prepare();
export const canRender = graphics !== null;
export function requireGraphics() {
  if (!graphics) throw new Error('3D entry requires WebGL2');
  return graphics;
}
