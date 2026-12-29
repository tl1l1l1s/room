/** true when the picture holds anything but blank white paper (RGBA bytes, four per pixel; a see-through pixel counts as ink too) */
export function hasInk(data: ArrayLike<number>): boolean {
  for (let i = 0; i + 3 < data.length; i += 4) if (data[i] !== 255 || data[i + 1] !== 255 || data[i + 2] !== 255 || data[i + 3] !== 255) return true;
  return false;
}
