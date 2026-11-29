/** Prosta, lokalna klasyfikacja: zbliżenie tekstu (jasny, mało barwny kadr) czy fotografia książki. */
import sharp from 'sharp';

export interface Look {
  textLike: boolean;
  score: number;
}

export async function lookAt(image: Buffer): Promise<Look> {
  const { data, info } = await sharp(image)
    .rotate()
    .resize(160, 160, { fit: 'inside' })
    .removeAlpha()
    .toColourspace('srgb')
    .raw()
    .toBuffer({ resolveWithObject: true });
  let paper = 0;
  const total = info.width * info.height;
  for (let i = 0; i < data.length; i += info.channels) {
    const r = data[i]!;
    const g = data[i + 1]!;
    const b = data[i + 2]!;
    const max = Math.max(r, g, b);
    const saturation = max ? (max - Math.min(r, g, b)) / max : 0;
    if (max > 115 && saturation < 0.24) paper++;
  }
  const score = paper / total;
  return { textLike: score > 0.6, score };
}
