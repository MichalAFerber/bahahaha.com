// Draws every raster brand file from public/favicon.svg and the site's own font:
// favicon.ico, the touch and app icons, the 1200x630 og.png, and the same card with
// no words on it, which the Pages Function draws each reply link's line onto
// (src/og/card.js). Run it with `npm run brand` after changing the mark, then look
// at the results.
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const PUBLIC = new URL('../public/', import.meta.url);
const read = (name) => readFileSync(new URL(name, PUBLIC));
const write = (name, data, folder = PUBLIC) => {
  writeFileSync(new URL(name, folder), data);
  console.log(`${name}  ${data.length} bytes`);
};

const mark = read('favicon.svg').toString();
const font = read('fonts/JetBrainsMono-ExtraBold.latin.woff2').toString('base64');

const browser = await chromium.launch({ channel: 'chromium' });
const page = await browser.newPage();

async function draw(width, height, html) {
  await page.setViewportSize({ width, height });
  await page.setContent(
    `<style>
      @font-face { font-family: JBM; font-weight: 800; src: url(data:font/woff2;base64,${font}); }
      * { box-sizing: border-box; margin: 0; }
      svg { display: block; }
    </style>${html}`,
  );
  await page.evaluate(() => document.fonts.ready);
  return page.screenshot({ omitBackground: true });
}

// The bare mark, as small as a tab shows it.
const bare = (size) => draw(size, size, mark);

// The mark on the poster's yellow. `share` is how much of the width it fills.
const onPaper = (size, share, frame = '') =>
  draw(
    size,
    size,
    `<div style="width:${size}px;height:${size}px;display:grid;place-items:center;background:#ffe14a;${frame}">
      <div style="width:${size * share}px">${mark}</div>
    </div>`,
  );

/** An .ico is a directory of images, and every current browser reads PNGs in one. */
function ico(images) {
  const header = Buffer.alloc(6 + 16 * images.length);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  images.forEach(({ size, png }, i) => {
    const entry = 6 + 16 * i;
    header.writeUInt8(size, entry);
    header.writeUInt8(size, entry + 1);
    header.writeUInt16LE(1, entry + 4);
    header.writeUInt16LE(32, entry + 6);
    header.writeUInt32LE(png.length, entry + 8);
    header.writeUInt32LE(offset, entry + 12);
    offset += png.length;
  });
  return Buffer.concat([header, ...images.map(({ png }) => png)]);
}

const frames = [];
for (const size of [16, 32, 48]) frames.push({ size, png: await bare(size) });
write('favicon.ico', ico(frames));

// iOS rounds the corners itself and paints transparency black.
write('apple-touch-icon.png', await onPaper(180, 0.76));
for (const size of [192, 512]) {
  const frame = `border:${size * 0.035}px solid #111;border-radius:${size * 0.2}px`;
  write(`icon-${size}.png`, await onPaper(size, 0.7, frame));
}
// Android may crop to a centered circle 80% of the width; the mark stays inside it.
write('icon-512-maskable.png', await onPaper(512, 0.7));

// The preview card. src/og/card.js measures its line from these numbers, so change
// both together.
const card = (line) =>
  draw(
    1200,
    630,
    `<div style="width:1200px;height:630px;position:relative;overflow:hidden;color:#111;
        font:800 120px/0.95 JBM;letter-spacing:-0.05em;border:14px solid #111;
        background:radial-gradient(circle at 12% 8%,rgb(255 255 255/.45),transparent 28%),linear-gradient(#ffe14a,#ffd21a)">
      <div style="position:absolute;left:46px;top:68px">${line}</div>
      <div style="position:absolute;right:40px;top:40px;width:380px;height:380px;border:16px solid #111;
        border-radius:50%;background:#e10600;box-shadow:0 26px 0 #111;color:#fff8e7;
        display:grid;place-items:center;font-size:160px">HA</div>
      <div style="position:absolute;left:0;right:0;bottom:0;height:122px;padding-left:46px;background:#111;
        color:#ffe14a;font-size:72px;line-height:112px">bahahaha.com</div>
    </div>`,
  );

// Every page but a reply link uses this one, so "this" has to suit any page.
write('og.png', await card('Someone is<br>laughing<br>at this.'));
// A reply link's picture: the Function writes the line on this. Wrangler imports a
// .bin file as bytes, and no other extension.
write('backdrop.png.bin', await card(''), new URL('../src/og/', import.meta.url));

await browser.close();
