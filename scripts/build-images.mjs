import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const SRC = path.join(ROOT, 'assets/photos');
const OUT = path.join(ROOT, 'src/img');

const CREAM = [250, 245, 212];
const DITHER = { levels: 3, contrast: 1.16, brightness: 93 };

function bayerMatrix(n) {
  if (n === 1) return [[0]];
  const small = bayerMatrix(n / 2);
  const m = n / 2;
  const out = [];
  for (let y = 0; y < n; y++) {
    out[y] = [];
    for (let x = 0; x < n; x++) {
      const qx = Math.floor(x / m);
      const qy = Math.floor(y / m);
      const qoff = qy === 0 && qx === 0 ? 0 : qy === 0 && qx === 1 ? 2 : qy === 1 && qx === 0 ? 3 : 1;
      out[y][x] = small[y % m][x % m] * 4 + qoff;
    }
  }
  return out;
}
const BAYER = bayerMatrix(16).map((row) => row.map((v) => (v + 0.5) / 256));

const roundEven = (v) => {
  const f = Math.floor(v);
  const d = v - f;
  if (d > 0.5) return f + 1;
  if (d < 0.5) return f;
  return f % 2 === 0 ? f : f + 1;
};

function ditherPixels(data, width, height, gradientStart) {
  const L = DITHER.levels - 1;
  const bright = (DITHER.brightness - 100) / 200;
  for (let y = 0; y < height; y++) {
    const t = (y + 0.5) / height;
    const a = gradientStart == null || t <= gradientStart ? 0 : (t - gradientStart) / (1 - gradientStart);
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      let lum = 0;
      const w = [0.2126, 0.7152, 0.0722];
      for (let c = 0; c < 3; c++) {
        let v = (data[i + c] * (1 - a) + CREAM[c] * a) / 255;
        v = (v - 0.5) * DITHER.contrast + 0.5 + bright;
        lum += Math.min(1, Math.max(0, v)) * w[c];
      }
      const th = BAYER[y % 16][x % 16];
      const q = Math.min(1, Math.max(0, roundEven((lum + (th - 0.5) / L) * L) / L));
      data[i] = Math.round(CREAM[0] * q);
      data[i + 1] = Math.round(CREAM[1] * q);
      data[i + 2] = Math.round(CREAM[2] * q);
      data[i + 3] = 255;
    }
  }
  return data;
}

async function frame(file, width, height, crop) {
  const img = sharp(path.join(SRC, file));
  const { width: W, height: H } = await img.metadata();
  if (crop) {
    const [[sx, , tx], [, sy, ty]] = crop;
    const region = {
      left: Math.round(tx * W),
      top: Math.round(ty * H),
      width: Math.round(sx * W),
      height: Math.round(sy * H),
    };
    const regionRatio = region.width / region.height;
    const target = width / height;
    if (regionRatio < target) {
      const nw = Math.min(W, Math.round(region.height * target));
      region.left = Math.max(0, Math.min(W - nw, Math.round(region.left - (nw - region.width) / 2)));
      region.width = nw;
    } else if (regionRatio > target) {
      const nh = Math.min(H, Math.round(region.width / target));
      region.top = Math.max(0, Math.min(H - nh, Math.round(region.top - (nh - region.height) / 2)));
      region.height = nh;
    }
    return sharp(path.join(SRC, file)).extract(region).resize(width, height, { fit: 'cover' });
  }
  return img.resize(width, height, { fit: 'cover', position: 'centre' });
}

async function dithered({ src, out, width, height, crop, gradient = 0.841 }) {
  const { data, info } = await (await frame(src, width, height, crop))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  ditherPixels(data, info.width, info.height, gradient);
  await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } })
    .removeAlpha()
    .webp({ lossless: true, effort: 6 })
    .toFile(path.join(OUT, out));
  return out;
}

async function photo({ src, out, width, height, crop, quality = 78 }) {
  await (await frame(src, width, height, crop)).webp({ quality, effort: 6 }).toFile(path.join(OUT, out));
  return out;
}

const CROPS = {
  sophieD: [[0.8635, 0, 0.0682], [0, 0.8113, 0.1882]],
  sophieM: [[0.8161, 0, 0.092], [0, 0.8113, 0.1882]],
  anastasiaD: [[1, 0, 0], [0, 0.9394, 0.0599]],
  anastasiaM: [[0.9451, 0, 0.0275], [0, 0.9394, 0.0599]],
  toit3Row: [[1, 0, 0], [0, 0.659, 0.0675]],
  toit4Row: [[1, 0, 0], [0, 0.6087, 0.0531]],
  toit4Card: [[1, 0, 0], [0, 0.418, 0.1085]],
  portraitWide: [[1, 0, 0], [0, 0.5021, 0.1212]],
};

const M_W = 362;
const T_W = 580;

const jobs = [
  () => dithered({ src: 'chi-geneve-centenaire.jpg', out: 'une-chi-geneve-d.webp', width: 900, height: 520, gradient: 0.452 }),
  () => dithered({ src: 'chi-geneve-palexpo.jpg', out: 'une-chi-geneve-m.webp', width: 720, height: 480, gradient: 0.452 }),
  () => dithered({ src: 'chi-geneve-palexpo.jpg', out: 'une-chi-geneve-t.webp', width: 1200, height: 480, gradient: 0.452 }),

  () => dithered({ src: 'sophie-hinners.jpg', out: 'card-sophie-hinners-d.webp', width: 399, height: 250, crop: CROPS.sophieD }),
  () => dithered({ src: 'sophie-hinners.jpg', out: 'card-sophie-hinners-m.webp', width: M_W, height: 240, crop: CROPS.sophieM }),
  () => dithered({ src: 'sophie-hinners.jpg', out: 'card-sophie-hinners-t.webp', width: T_W, height: 240, crop: CROPS.sophieM }),
  () => dithered({ src: 'anastasia-bondarieva.jpg', out: 'card-anastasia-bondarieva-d.webp', width: 399, height: 250, crop: CROPS.anastasiaD }),
  () => dithered({ src: 'anastasia-bondarieva.jpg', out: 'card-anastasia-bondarieva-m.webp', width: M_W, height: 240, crop: CROPS.anastasiaM }),
  () => dithered({ src: 'anastasia-bondarieva.jpg', out: 'card-anastasia-bondarieva-t.webp', width: T_W, height: 240, crop: CROPS.anastasiaM }),
  () => dithered({ src: 'grand-demenagement.jpg', out: 'card-grand-demenagement-d.webp', width: 399, height: 250 }),
  () => dithered({ src: 'grand-demenagement.jpg', out: 'card-grand-demenagement-m.webp', width: M_W, height: 240 }),
  () => dithered({ src: 'grand-demenagement.jpg', out: 'card-grand-demenagement-t.webp', width: T_W, height: 240 }),
  () => dithered({ src: 'guerdat-fuchs.jpg', out: 'card-guerdat-fuchs-d.webp', width: 399, height: 250 }),
  () => dithered({ src: 'guerdat-fuchs.jpg', out: 'card-guerdat-fuchs-m.webp', width: M_W, height: 240 }),
  () => dithered({ src: 'guerdat-fuchs.jpg', out: 'card-guerdat-fuchs-t.webp', width: T_W, height: 240 }),
  () => dithered({ src: 'meneurs-attelage.jpg', out: 'card-meneurs-attelage-d.webp', width: 399, height: 250 }),
  () => dithered({ src: 'meneurs-attelage.jpg', out: 'card-meneurs-attelage-m.webp', width: M_W, height: 240 }),
  () => dithered({ src: 'meneurs-attelage.jpg', out: 'card-meneurs-attelage-t.webp', width: T_W, height: 240 }),
  () => dithered({ src: 'outdoor-toit-1.jpg', out: 'card-outdoor-toit-1-d.webp', width: 399, height: 250 }),
  () => dithered({ src: 'outdoor-toit-1.jpg', out: 'card-outdoor-toit-1-m.webp', width: M_W, height: 240 }),
  () => dithered({ src: 'outdoor-toit-1.jpg', out: 'card-outdoor-toit-1-t.webp', width: T_W, height: 240 }),
  () => dithered({ src: 'outdoor-toit-4.jpg', out: 'card-outdoor-toit-4-d.webp', width: 399, height: 250, crop: CROPS.toit4Card }),
  () => dithered({ src: 'outdoor-toit-4.jpg', out: 'card-outdoor-toit-4-m.webp', width: M_W, height: 240, crop: CROPS.toit4Card }),
  () => dithered({ src: 'outdoor-toit-4.jpg', out: 'card-outdoor-toit-4-t.webp', width: T_W, height: 240, crop: CROPS.toit4Card }),

  () => dithered({ src: 'outdoor-toit-2.jpg', out: 'row-outdoor-toit-2.webp', width: 240, height: 219 }),
  () => dithered({ src: 'outdoor-toit-3.jpg', out: 'row-outdoor-toit-3.webp', width: 240, height: 219, crop: CROPS.toit3Row }),
  () => dithered({ src: 'grand-demenagement.jpg', out: 'row-grand-demenagement.webp', width: 240, height: 219 }),
  () => dithered({ src: 'outdoor-toit-4.jpg', out: 'row-outdoor-toit-4.webp', width: 240, height: 219, crop: CROPS.toit4Row }),

  () => dithered({ src: 'thibaut-keller.jpg', out: 'portrait-thibaut-keller-d.webp', width: 399, height: 426 }),
  () => dithered({ src: 'thibaut-keller.jpg', out: 'portrait-thibaut-keller-m.webp', width: M_W, height: 452 }),
  () => dithered({ src: 'thibaut-keller.jpg', out: 'portrait-thibaut-keller-t.webp', width: T_W, height: 452 }),
  () => dithered({ src: 'selection-portrait.jpg', out: 'portrait-outdoor-toit-d.webp', width: 681, height: 426, crop: CROPS.portraitWide }),

  () => dithered({ src: 'thibaut-keller.jpg', out: 'card-thibaut-keller-d.webp', width: 399, height: 250 }),
  () => dithered({ src: 'thibaut-keller.jpg', out: 'card-thibaut-keller-m.webp', width: M_W, height: 240 }),
  () => dithered({ src: 'thibaut-keller.jpg', out: 'card-thibaut-keller-t.webp', width: T_W, height: 240 }),
  () => dithered({ src: 'chi-geneve-palexpo.jpg', out: 'card-chi-geneve-palexpo-d.webp', width: 399, height: 250 }),
  () => dithered({ src: 'chi-geneve-palexpo.jpg', out: 'card-chi-geneve-palexpo-m.webp', width: M_W, height: 240 }),
  () => dithered({ src: 'chi-geneve-palexpo.jpg', out: 'card-chi-geneve-palexpo-t.webp', width: T_W, height: 240 }),
  () => dithered({ src: 'outdoor-toit-3.jpg', out: 'card-outdoor-toit-3-d.webp', width: 399, height: 250 }),
  () => dithered({ src: 'outdoor-toit-3.jpg', out: 'card-outdoor-toit-3-m.webp', width: M_W, height: 240 }),
  () => dithered({ src: 'outdoor-toit-3.jpg', out: 'card-outdoor-toit-3-t.webp', width: T_W, height: 240 }),
  () => dithered({ src: 'sophie-hinners.jpg', out: 'row-sophie-hinners.webp', width: 240, height: 219 }),
  () => dithered({ src: 'meneurs-attelage.jpg', out: 'row-meneurs-attelage.webp', width: 240, height: 219 }),

  () => photo({ src: 'chi-geneve-centenaire.jpg', out: 'article-chi-geneve-900.webp', width: 900, height: 520 }),
  () => photo({ src: 'chi-geneve-centenaire.jpg', out: 'article-chi-geneve-1800.webp', width: 1800, height: 1040, quality: 70 }),
  () => photo({ src: 'chi-geneve-centenaire.jpg', out: 'article-chi-geneve-402.webp', width: 402, height: 232 }),
  () => photo({ src: 'chi-geneve-centenaire.jpg', out: 'article-chi-geneve-804.webp', width: 804, height: 464, quality: 72 }),
];

async function brand() {
  const sheet = path.join(SRC, 'logo-guide-sheet.png');
  const { width: W, height: H } = await sharp(sheet).metadata();
  const region = { left: 0, top: 0, width: Math.round(0.6669 * W), height: Math.round(0.3092 * H) };
  const logo = sharp(sheet).extract(region);
  await logo.clone().resize(588, 270).webp({ lossless: true }).toFile(path.join(OUT, 'logo-trois-cent-60.webp'));
  await logo.clone().resize(588, 270).png({ compressionLevel: 9, palette: true }).toFile(path.join(OUT, 'logo-trois-cent-60.png'));

  const icon = async (size, out) => {
    const pad = Math.round(size * 0.1);
    const inner = await logo.clone().resize(size - pad * 2, null, { fit: 'inside' }).png().toBuffer();
    await sharp({ create: { width: size, height: size, channels: 4, background: '#FAF5D4' } })
      .composite([{ input: inner, gravity: 'centre' }])
      .png()
      .toFile(path.join(ROOT, 'src', out));
  };
  await icon(32, 'favicon-32.png');
  await icon(180, 'apple-touch-icon.png');

  await sharp(path.join(SRC, 'chi-geneve-centenaire.jpg'))
    .resize(1200, 630, { fit: 'cover' })
    .jpeg({ quality: 80, mozjpeg: true })
    .toFile(path.join(ROOT, 'src', 'og-image.jpg'));
}

await mkdir(OUT, { recursive: true });
const done = await Promise.all(jobs.map((job) => job()));
await brand();
console.log(`${done.length} images + logo, favicons et image de partage générés.`);
