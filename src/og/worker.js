// The renderer, the font, and the blank card, as the Workers runtime loads them:
// Wrangler bundles a .wasm import as a compiled module and a .bin import as bytes.
// Only the Pages Functions import this file. Node cannot, so the tests build the
// same painter from the same files themselves.
import { initWasm, Resvg } from '@resvg/resvg-wasm';
import wasm from '@resvg/resvg-wasm/index_bg.wasm';
import font from './JetBrainsMono-ExtraBold.ttf.bin';
import backdrop from './backdrop.png.bin';
import { painter } from './picture.js';

export const { canDraw, draw } = painter({
  Resvg,
  initWasm,
  wasm,
  font: new Uint8Array(font),
  backdrop: new Uint8Array(backdrop),
});
