// Reads which characters the picture's font can draw, from the font file itself. A
// headline with any other character, such as an emoji, keeps the plain og.png: the
// picture would show an empty box where the page shows the character.
//
// The font is the site's own JetBrains Mono ExtraBold: the two woff2 files in
// public/fonts, unpacked and merged into one TrueType file (README, Credits).

/** One table of a TrueType file, by its four-letter tag. */
export function table(font, tag) {
  const file = new DataView(font.buffer, font.byteOffset, font.byteLength);
  for (let i = 0; i < file.getUint16(4); i += 1) {
    const record = 12 + 16 * i;
    if (String.fromCharCode(...font.subarray(record, record + 4)) === tag) {
      return new DataView(font.buffer, font.byteOffset + file.getUint32(record + 8), file.getUint32(record + 12));
    }
  }
  throw new Error(`The font has no ${tag} table.`);
}

/** Every code point the font's Windows Unicode cmap (format 4) gives a glyph. */
export function codePoints(font) {
  const cmap = table(font, 'cmap');
  for (let i = 0; i < cmap.getUint16(2); i += 1) {
    const at = cmap.getUint32(8 + 8 * i);
    const windowsUnicode = cmap.getUint16(4 + 8 * i) === 3 && cmap.getUint16(6 + 8 * i) === 1;
    if (windowsUnicode && cmap.getUint16(at) === 4) return format4(cmap, at);
  }
  throw new Error('The font has no format 4 Unicode cmap.');
}

function format4(cmap, at) {
  const segments = cmap.getUint16(at + 6) / 2;
  const ends = at + 14;
  const starts = ends + 2 * segments + 2;
  const deltas = starts + 2 * segments;
  const offsets = deltas + 2 * segments;
  const found = new Set();
  for (let s = 0; s < segments; s += 1) {
    const end = cmap.getUint16(ends + 2 * s);
    const start = cmap.getUint16(starts + 2 * s);
    const delta = cmap.getUint16(deltas + 2 * s);
    const offsetAt = offsets + 2 * s;
    const offset = cmap.getUint16(offsetAt);
    for (let code = start; code <= end && code !== 0xffff; code += 1) {
      const index = offset === 0 ? code : cmap.getUint16(offsetAt + offset + 2 * (code - start));
      if (offset !== 0 && index === 0) continue;
      if ((index + delta) & 0xffff) found.add(code);
    }
  }
  return found;
}
