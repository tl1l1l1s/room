/** true when the picture holds anything but blank white paper (RGBA bytes, four per pixel; a see-through pixel counts as ink too) */
export function hasInk(data: ArrayLike<number>): boolean {
  for (let i = 0; i + 3 < data.length; i += 4) if (data[i] !== 255 || data[i + 1] !== 255 || data[i + 2] !== 255 || data[i + 3] !== 255) return true;
  return false;
}

/** 맞닿은 네 방향만 따라가며 큐에 넣을 때 칠해 같은 픽셀을 두 번 넣지 않는다. */
export function floodFill(image: ImageData, x: number, y: number, color: string): boolean {
  const { width, height, data } = image;
  if (x < 0 || y < 0 || x >= width || y >= height) return false;
  const pixels = new Uint32Array(data.buffer, data.byteOffset, width * height);
  const start = Math.floor(y) * width + Math.floor(x), from = pixels[start];
  const rgb = parseInt(color.slice(1), 16);
  const to = new Uint32Array(new Uint8Array([rgb >> 16, rgb >> 8, rgb, 255]).buffer)[0];
  if (from === to) return false;
  const queue = new Uint32Array(pixels.length);
  let end = 0;
  const paint = (i: number): void => {
    if (pixels[i] !== from) return;
    pixels[i] = to;
    queue[end++] = i;
  };
  paint(start);
  for (let head = 0; head < end; head++) {
    const i = queue[head], col = i % width;
    if (col > 0) paint(i - 1);
    if (col + 1 < width) paint(i + 1);
    if (i >= width) paint(i - width);
    if (i + width < pixels.length) paint(i + width);
  }
  return true;
}
