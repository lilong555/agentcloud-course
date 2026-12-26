import sharp from 'sharp';

// The cannlab text endpoint receives measurements, never encoded image data.
export async function measureImage(bytes: Buffer) {
  const source = sharp(bytes, { limitInputPixels: 16_777_216 });
  const { width, height } = await source.metadata();
  const pixels = await source.resize(96, 64, { fit: 'fill' }).flatten().toColourspace('srgb').raw().toBuffer();
  let darkest = 255;
  let brightest = 0;
  const palette = new Map<string, number>();
  for (let offset = 0; offset < pixels.length; offset += 3) {
    const r = pixels[offset], g = pixels[offset + 1], b = pixels[offset + 2];
    const luminance = Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b);
    darkest = Math.min(darkest, luminance);
    brightest = Math.max(brightest, luminance);
    const color = '#' + [r, g, b].map(channel => (channel & 0xf0).toString(16).padStart(2, '0')).join('');
    palette.set(color, (palette.get(color) ?? 0) + 1);
  }
  const mainColors = [...palette].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([color]) => color);
  return { pixels, summary: { width, height, darkest, brightest, colorBuckets: palette.size, mainColors } };
}

export async function compareFrames(first: string, after: string) {
  const [start, end] = await Promise.all([first, after].map(data => measureImage(Buffer.from(data, 'base64'))));
  let changedPixels = 0;
  for (let i = 0; i < start.pixels.length; i += 3) {
    if (Math.abs(start.pixels[i] - end.pixels[i]) + Math.abs(start.pixels[i + 1] - end.pixels[i + 1])
        + Math.abs(start.pixels[i + 2] - end.pixels[i + 2]) > 24) changedPixels++;
  }
  return { first: start.summary, after: end.summary, changedPixels, sampledPixels: start.pixels.length / 3 };
}
