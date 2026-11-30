#!/usr/bin/env node
// choyxona — a pixel-art Uzbek teahouse in your terminal.
// Each Claude Code session (from ~/.claude/projects) is a guest on a tapchan.
// No dependencies. Run: node choyxona.js [--demo] [--hd] [--classic] [--mode=blocks|iterm|kitty] [--scale=4]
//                                        [--sprites=dir] [--install-sprites=pack.zip] [--png=out.png --size=124x37]
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), zlib = require('zlib');

const args = Object.fromEntries(process.argv.slice(2).map(a => {
  const [k, ...v] = a.replace(/^--/, '').split('='); return [k, v.length ? v.join('=') : true];
}));

// ---------- output mode ----------
// blocks: half-block characters (any truecolor terminal, 2 pixels per cell)
// iterm / kitty: the frame is sent as a real image, so sprites keep their detail
const TP = process.env.TERM_PROGRAM || '', TERMV = process.env.TERM || '';
const PROTO = ['iterm', 'kitty'].includes(args.mode) ? args.mode : args.mode === 'blocks' ? null
  : /kitty|ghostty/i.test(TERMV + TP) ? 'kitty' : /iTerm|WezTerm/.test(TP) ? 'iterm' : null;
const K = PROTO ? Math.max(1, +args.scale || 6) : 1; // image pixels per scene pixel

// ---------- colours ----------
const C = s => { const n = parseInt(s.slice(1), 16); return `${n >> 16 & 255};${n >> 8 & 255};${n & 255}`; };
const mix = (a, b, t) => { const A = a.split(';').map(Number), B = b.split(';').map(Number);
  return A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(';'); };
const P = {
  sky0: C('#081431'), sky1: C('#22406f'), star: C('#f3e6b8'), moon: C('#f6e7a8'),
  dome: C('#1fa3a8'), domeL: C('#6fd8cc'), domeD: C('#13737a'), cobalt: C('#1c4fa0'),
  cobaltD: C('#12346b'), white: C('#ecebe0'), gold: C('#d9a441'), goldD: C('#9c7128'),
  ochre: C('#c79a5a'), ochreD: C('#8f6a3a'), arch: C('#0e2450'),
  floor: C('#a98257'), floorD: C('#93704a'), wood: C('#7a4a26'), woodL: C('#a0673a'), woodD: C('#4e2e17'),
  red: C('#a82b2e'), redD: C('#6e1a1d'), yellow: C('#e8b83c'), purple: C('#5b2a6e'), green: C('#2f7d4a'),
  skin: C('#d9a77a'), black: C('#151515'), eye: C('#3b2414'), bread: C('#d49a4a'), breadL: C('#f0c37a'),
  steam: C('#e6e6e6'), grey: C('#8a8a8a'), copper: C('#c46a2c'), copperL: C('#e89a5a'), rice: C('#f1dfb0'),
};
const ROBES = [[P.red, P.yellow], [P.cobalt, P.white], [P.green, P.yellow], [P.purple, P.gold], [P.redD, P.white], [P.dome, P.cobaltD]];

// ---------- 8-bit mode (default): NES-style palette, dithering, choppy animation ----------
const BIT8 = !args.hd;
const NES = ('000000 fcfcfc f8f8f8 bcbcbc 7c7c7c a4e4fc 3cbcfc 0078f8 0000fc b8b8f8 6888fc 0058f8 0000bc ' +
  'd8b8f8 9878f8 6844fc 4428bc f8b8f8 f878f8 d800cc 940084 f8a4c0 f85898 e40058 a80020 f0d0b0 f87858 ' +
  'f83800 a81000 fce0a8 fca044 e45c10 881400 f8d878 f8b800 ac7c00 503000 d8f878 b8f818 00b800 007800 ' +
  'b8f8b8 58d854 00a800 006800 b8f8d8 58f898 00a844 005800 00fcfc 00e8d8 008888 004058 f8d8f8 787878')
  .split(' ').map(h => C('#' + h));
if (BIT8) Object.assign(P, { floor: C('#bcbcbc'), floorD: C('#7c7c7c'), sky0: C('#000000'), sky1: C('#0000bc') });
const qcache = new Map();
function quant(c) {
  let q = qcache.get(c); if (q) return q;
  const [r, g, b] = c.split(';').map(Number); let best = 1e9;
  for (const n of NES) { const [R, G, B] = n.split(';').map(Number);
    const d = 2 * (r - R) ** 2 + 4 * (g - G) ** 2 + 3 * (b - B) ** 2; if (d < best) { best = d; q = n; } }
  qcache.set(c, q); return q;
}
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const dither = (x, y, t) => (BAYER[(y % 4) * 4 + (x % 4)] + 0.5) / 16 < t;
const hash = n => { n = Math.sin(n * 127.1) * 43758.5453; return n - Math.floor(n); };

// ---------- PNG read / write (no dependencies) ----------
function readPNG(file) {
  const b = fs.readFileSync(file); let p = 8, w, h, ct, bd, plte, trns; const idat = [];
  while (p < b.length) {
    const len = b.readUInt32BE(p), type = b.toString('ascii', p + 4, p + 8), d = b.subarray(p + 8, p + 8 + len); p += 12 + len;
    if (type === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); bd = d[8]; ct = d[9]; if (d[12]) throw new Error('interlaced png'); }
    else if (type === 'PLTE') plte = d; else if (type === 'tRNS') trns = d; else if (type === 'IDAT') idat.push(d); else if (type === 'IEND') break;
  }
  if (bd !== 8) throw new Error('only 8-bit png supported');
  const ch = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[ct], stride = w * ch, raw = zlib.inflateSync(Buffer.concat(idat));
  const out = Buffer.alloc(w * h * 4); let prev = Buffer.alloc(stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], cur = Buffer.from(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)));
    for (let i = 0; i < stride; i++) {
      const a = i >= ch ? cur[i - ch] : 0, up = prev[i], c = i >= ch ? prev[i - ch] : 0;
      let v = cur[i];
      if (f === 1) v += a; else if (f === 2) v += up; else if (f === 3) v += (a + up) >> 1;
      else if (f === 4) { const q = a + up - c, pa = Math.abs(q - a), pb = Math.abs(q - up), pc = Math.abs(q - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? up : c; }
      cur[i] = v & 255;
    }
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4, s = x * ch;
      if (ct === 6) cur.copy(out, o, s, s + 4);
      else if (ct === 2) { out[o] = cur[s]; out[o + 1] = cur[s + 1]; out[o + 2] = cur[s + 2]; out[o + 3] = 255; }
      else if (ct === 3) { const k = cur[s]; out[o] = plte[k * 3]; out[o + 1] = plte[k * 3 + 1]; out[o + 2] = plte[k * 3 + 2]; out[o + 3] = trns && k < trns.length ? trns[k] : 255; }
      else { out[o] = out[o + 1] = out[o + 2] = cur[s]; out[o + 3] = ct === 4 ? cur[s + 1] : 255; }
    }
    prev = cur;
  }
  return { w, h, data: out };
}
const CRC = new Int32Array(256).map((_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n; });
const crc32 = b => { let c = -1; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
const chunk = (t, d) => { const td = Buffer.concat([Buffer.from(t), d]), l = Buffer.alloc(4), c = Buffer.alloc(4);
  l.writeUInt32BE(d.length); c.writeUInt32BE(crc32(td)); return Buffer.concat([l, td, c]); };
function writePNG(w, h, rgb, level = 1) {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) raw.set(rgb.subarray(y * w * 3, (y + 1) * w * 3), y * (w * 3 + 1) + 1);
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih),
    chunk('IDAT', zlib.deflateSync(raw, { level })), chunk('IEND', Buffer.alloc(0))]);
}

// ---------- character sprites (CraftPix "Shinobi" pack, loaded from disk) ----------
const SPRITE_DIR = args.sprites ? path.resolve(String(args.sprites)) : path.join(os.homedir(), '.choyxona', 'sprites');
const CHARS = ['Samurai', 'Shinobi', 'Fighter'];
const ANIM = { busy: 'Idle', tea: 'Idle', away: 'Walk' };
function loadSprites() {
  if (args.classic) return null;
  try {
    const sheets = {};
    for (const c of CHARS) {
      const anims = {}, bb = [1e9, 1e9, -1, -1];
      for (const a of new Set(Object.values(ANIM))) {
        const img = readPNG(path.join(SPRITE_DIR, c, a + '.png')), fw = img.h;
        anims[a] = { img, fw, n: Math.floor(img.w / fw) };
        for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) if (img.data[(y * img.w + x) * 4 + 3] > 40) {
          const fx = x % fw; bb[0] = Math.min(bb[0], fx); bb[1] = Math.min(bb[1], y); bb[2] = Math.max(bb[2], fx); bb[3] = Math.max(bb[3], y);
        }
      }
      sheets[c] = { anims, bb };
    }
    return sheets;
  } catch { return null; }
}
const SHEETS = loadSprites();
const fcache = new Map();
function spriteFrame(c, a, f, th) { // crop to the character, scale to th pixels tall (area-averaged)
  const key = `${c}/${a}/${f}/${th}`; let r = fcache.get(key); if (r) return r;
  const { anims, bb } = SHEETS[c], { img, fw } = anims[a];
  const bw = bb[2] - bb[0] + 1, bh = bb[3] - bb[1] + 1, s = th / bh, w = Math.max(1, Math.round(bw * s)), h = th;
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const x0 = Math.floor(x / s), x1 = Math.min(bw, Math.max(x0 + 1, Math.floor((x + 1) / s)));
    const y0 = Math.floor(y / s), y1 = Math.min(bh, Math.max(y0 + 1, Math.floor((y + 1) / s)));
    let R = 0, G = 0, B = 0, A = 0, n = 0;
    for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) {
      const o = ((bb[1] + yy) * img.w + f * fw + bb[0] + xx) * 4, al = img.data[o + 3];
      R += img.data[o] * al; G += img.data[o + 1] * al; B += img.data[o + 2] * al; A += al; n++;
    }
    const o = (y * w + x) * 4;
    if (n && A / n > 100) { data[o] = R / A; data[o + 1] = G / A; data[o + 2] = B / A; data[o + 3] = 255; }
  }
  r = { w, h, data }; fcache.set(key, r); return r;
}

// ---------- tiny 3x5 pixel font for image mode ----------
const FONT = {};
(`A .#.#.#####.##.# B ##.#.###.#.###. C .###..#..#...## D ##.#.##.##.###. E ####..##.#..### F ####..##.#..#.. ` +
 `G .###..#.##.#.## H #.##.#####.##.# I ###.#..#..#.### J ..#..#..##.#.#. K #.##.###.#.##.# L #..#..#..#..### ` +
 `M #.########.##.# N ##.#.##.##.##.# O .#.#.##.##.#.#. P ##.#.###.#..#.. Q .#.#.##.###..## R ##.#.###.#.##.# ` +
 `S .###...#...###. T ###.#..#..#..#. U #.##.##.##.#### V #.##.##.##.#.#. W #.##.########.# X #.##.#.#.#.##.# ` +
 `Y #.##.#.#..#..#. Z ###..#.#.#..### 0 ####.##.##.#### 1 .#.##..#..#.### 2 ##...#.#.#..### 3 ##...#.#...###. ` +
 `4 #.##.####..#..# 5 ####..##...###. 6 .###..####.#### 7 ###..#.#..#..#. 8 ####.#####.#### 9 ####.####..###. ` +
 `● ....#####.#.... ○ ....#.##.#.#... ★ .#.###.#.#.#... · .......#....... - ......###...... — ......###...... ` +
 `↑ .#.###.#..#..#. ' .#..#.......... ‘ .#..#.......... . ............#.. [ ##.#..#..#..##. ] .##..#..#..#.## ` +
 `: ....#.....#.... / ..#..#.#.#..#.. , ..........#.#.. _ ............###`)
  .split(' ').reduce((k, v, i, a) => (i % 2 === 0 && (FONT[v] = a[i + 1]), k), 0);
FONT['●'] = '....#.###.#....';

// ---------- canvases ----------
// fb: the scene at "scene resolution" (one cell column = 1 px, one cell row = 2 px), colours as "r;g;b"
// out: final RGB image, K times larger; sprites and (in image mode) text are drawn here
let W, H, fb, txt, OW, OH, out, actors, late;
function resize() {
  if (args.size) { const [c, r] = String(args.size).split('x').map(Number); W = c; H = (r - 1) * 2; }
  else { W = process.stdout.columns || 100; H = ((process.stdout.rows || 30) - 1) * 2; }
  fb = new Array(W * H).fill(P.sky0); txt = new Map();
  OW = W * K; OH = H * K; out = new Uint8Array(OW * OH * 3);
}
const px = (x, y, c) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < W && y < H) fb[y * W + x] = c; };
const rect = (x, y, w, h, c) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) px(x + i, y + j, typeof c === 'function' ? c(x + i, y + j) : c); };
const spr = (x, y, rows, pal) => rows.forEach((r, j) => [...r].forEach((ch, i) => { if (pal[ch]) px(x + i, y + j, pal[ch]); }));
const text = (x, cy, s, fg) => {
  if (BIT8 || PROTO) s = s.toUpperCase(); if (BIT8) fg = quant(fg);
  for (let i = 0; i < s.length; i++) if (x + i >= 0 && x + i < W) txt.set(cy * W + x + i, [s[i], fg]);
};

const lpx = (x, y, c) => late.push([Math.round(x), Math.round(y), c]);
const lrect = (x, y, w, h, c) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) lpx(x + i, y + j, c); };
const lspr = (x, y, rows, pal) => rows.forEach((r, j) => [...r].forEach((ch, i) => { if (pal[ch]) lpx(x + i, y + j, pal[ch]); }));

// ---------- patterns ----------
function girih(x, y) { // 8x8 tile: cobalt field, turquoise diamond, white star, gold grout
  const u = ((x % 8) + 8) % 8, v = ((y % 8) + 8) % 8;
  if (u === 0 || v === 0) return P.gold;
  const d = Math.abs(u - 4) + Math.abs(v - 4);
  return d < 1.5 ? P.white : d < 3 ? P.dome : P.cobalt;
}
function ikat(x, y, seed = 0) { // blurred vertical bands, classic abr-bandi
  const cols = [P.red, P.yellow, P.purple, P.white, P.green];
  const b = Math.floor((x + 2.5 * Math.sin(y / 2.2 + seed) + seed * 3) / 4);
  return cols[((b % cols.length) + cols.length) % cols.length];
}
function suzani(x, y) { // carpet runner: red field with gold medallions
  const u = ((x % 12) + 12) % 12 - 6, v = y % 2;
  const d = Math.abs(u) + v * 2;
  return d < 2 ? P.gold : d < 3 ? P.redD : P.red;
}

// ---------- scenery ----------
function sky(t, skyH) {
  for (let y = 0; y < skyH; y++) rect(0, y, W, 1, BIT8 ? (x => dither(x, y, y / skyH) ? P.sky1 : P.sky0) : mix(P.sky0, P.sky1, y / skyH));
  for (let i = 0; i < W / 3; i++) {
    const sx = hash(i) * W, sy = hash(i + 99) * skyH * 0.8;
    if (Math.sin(t * 2 + i) > -0.6) px(sx, sy, P.star);
  }
  const mx = W - 14, my = 5; // crescent
  for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++)
    if (x * x + y * y <= 16 && (x - 2) ** 2 + (y - 1) ** 2 > 10) px(mx + x, my + y, P.moon);
}
function dome(cx, base, r) {
  for (let dy = 0; dy <= r; dy++) {
    const hw = Math.round(r * Math.sqrt(1 - (dy / r) ** 2) * 1.1);
    for (let x = -hw; x <= hw; x++) px(cx + x, base - dy, x % 3 === 0 ? P.domeL : x < -hw / 2 ? P.domeD : P.dome);
  }
  rect(cx, base - r - 3, 1, 3, P.gold);
  rect(cx - r - 1, base + 1, 2 * r + 3, 4, (x, y) => (x + y) % 3 ? P.cobalt : P.white);
}
function minaret(cx, base, h) {
  for (let y = 0; y < h; y++) {
    const w = 3 + Math.round(2 * y / h);
    rect(cx - Math.floor(w / 2), base - h + y, w, 1, y % 6 < 2 ? P.dome : y % 6 === 3 ? P.white : P.ochre);
  }
  rect(cx - 3, base - h - 2, 7, 2, P.gold); rect(cx - 2, base - h - 4, 5, 2, P.dome);
}
function portal(cx, base, w, h) { // pishtaq with pointed arch
  rect(cx - w / 2, base - h, w, h, (x, y) => (x + y) % 4 === 0 ? P.ochreD : P.ochre);
  rect(cx - w / 2, base - h, w, 2, girih);
  const aw = Math.floor(w / 2) - 2, ah = h - 5;
  for (let y = 0; y < ah; y++) {
    const k = y < ah * 0.45 ? Math.round(aw * Math.sqrt(y / (ah * 0.45))) : aw; // pointed top
    rect(cx - k, base - ah + y, 2 * k, 1, P.arch);
  }
  for (let y = 0; y < ah; y += 3) px(cx - 1, base - ah + y + 2, P.yellow); // hanging lantern glow
}
function samovar(x, y, t) {
  spr(x, y, [
    '  gg  ', ' cCCc ', 'cCCCCc', 'cCwwCc', 'cCCCCc', ' cCCc ', '  cc  ', ' cccc ',
  ], { g: P.gold, c: P.copper, C: P.copperL, w: P.black });
  for (let k = 0; k < 4; k++) if (hash(k + Math.floor(t * 4)) > 0.4) px(x + 2 + Math.round(Math.sin(t * 3 + k)), y - 1 - k, P.steam);
}
function kazan(x, y, t) { // plov pot
  spr(x, y, [
    '  rrrrrr  ', ' rrrorrrr ', 'KKKKKKKKKK', 'KkkkkkkkkK', ' KkkkkkkK ', '  KKKKKK  ', ' f fff f ', 'fFfFFfFf f',
  ], { r: P.rice, o: P.copper, K: P.black, k: C('#2c2c2c'), f: P.yellow, F: P.red });
  for (let k = 0; k < 5; k++) if (Math.sin(t * 5 + k * 2) > 0) px(x + 2 + k * 1.5, y - 1 - (k % 3), P.steam);
}

// ---------- guests ----------
function guest(x, y, robe, walking, t) { // built-in tiny guest, used when no sprite pack is installed
  const [a, b] = robe;
  spr(x, y, [' KWK ', 'KKKKK', ' SSS ', ' EBE ', ' SSS ', 'abab', 'babab', 'ababa'],
    { K: P.black, W: P.white, S: P.skin, E: P.eye, B: P.skin, a, b });
  px(x, y + 5, a);
  if (walking) { const f = Math.floor(t * 6) % 2; spr(x, y + 8, f ? [' a b ', ' K K '] : [' ab  ', ' KK  '], { a, b, K: P.woodD }); }
}
function lantern(x, y, t) { // paper lantern hanging from the wall
  const f = hash(Math.floor(t * 4) + x) > 0.5;
  rect(x, y, 1, 1, P.goldD);
  spr(x - 1, y + 1, [' g ', 'rYr', 'rYr', ' g '], { g: P.gold, r: P.red, Y: f ? P.yellow : P.copperL });
}
function tandir(x, y, t) { // clay oven for non and samsa
  const f = Math.floor(t * 6) % 2;
  spr(x, y, [
    '  .ooo.  ', ' ooooooo ', 'oOooOooOo', 'ooooooooo', 'ooKKKKKoo', 'ooKfFfKoo', 'oOKKKKKOo', 'ooooooooo',
  ], { o: P.ochre, O: P.ochreD, K: P.black, f: f ? P.yellow : P.red, F: f ? P.red : P.yellow });
}
function tapchan(x, y, w, sess, t, i, gh) {
  // raised wooden platform: carved rail and posts, ikat-covered deck, carved front board
  rect(x, y - 6, w, 1, (xx) => xx % 4 === 0 ? P.gold : P.woodL);
  rect(x, y - 5, 1, 14, P.wood); rect(x + w - 1, y - 5, 1, 14, P.wood);
  rect(x + 1, y + 2, w - 2, 4, (xx, yy) => ikat(xx, yy, i));
  rect(x - 1, y + 6, w + 2, 1, P.woodL);
  rect(x - 1, y + 7, w + 2, 2, (xx) => xx % 5 ? P.wood : P.woodD);
  rect(x + 1, y + 9, 2, 2, P.woodD); rect(x + w - 3, y + 9, 2, 2, P.woodD);
  const gx = x + 5, tl = x + 2, tr = x + w - 3;
  // the diner sits on the deck behind the xontaxta (the table is drawn over their lap)
  if (sess && !sess.away) {
    if (SHEETS) actors.push({ x: gx, foot: y + 5, h: gh, c: CHARS[i % 3], a: ANIM[sess.state], i, flip: false, clip: y + 4 });
    else guest(gx - 2, y - 7, ROBES[i % ROBES.length], false, t);
  }
  // xontaxta: low table with a red cloth, laden with plov, tea and non
  lrect(tl, y + 1, tr - tl + 1, 1, P.red);
  lrect(tl, y + 2, tr - tl + 1, 1, P.woodL);
  lrect(tl, y + 3, tr - tl + 1, 1, P.woodD);
  lpx(tl + 1, y + 4, P.woodD); lpx(tr - 1, y + 4, P.woodD);
  lspr(tr - 16, y - 2, ['.yyoyy.', 'yoyyyoy', 'cwwwwwc'], { y: P.rice, o: P.copper, c: P.cobalt, w: P.white }); // plov on a lagan
  lspr(tr - 9, y - 2, ['.cc.', 'cWcc', 'cccc'], { c: P.cobalt, W: P.white });                                // choynak
  lspr(tr - 5, y, ['wc'], { w: P.white, c: P.cobalt });                                                      // piyola
  lspr(tr - 3, y - 1, ['.bb.', 'bBBb'], { b: P.bread, B: P.breadL });                                        // non
  lpx(tr - 2, y - 2, P.red); lpx(tr - 1, y - 2, P.green);                                                    // anor, grapes
  if (sess && sess.state === 'busy') for (let k = 0; k < 4; k++) {
    if (hash(k + i * 7 + Math.floor(t * 5)) > 0.35) lpx(tr - 13 + Math.round(Math.sin(t * 4 + k)), y - 3 - k, P.steam);
    if (hash(k + i * 3 + Math.floor(t * 5)) > 0.5) lpx(tr - 8 + Math.round(Math.sin(t * 3 + k)), y - 3 - k, P.steam);
  }
}

// ---------- sessions ----------
function lastCwd(file) {
  try {
    const fd = fs.openSync(file, 'r'), size = fs.fstatSync(fd).size, len = Math.min(size, 16384);
    const buf = Buffer.alloc(len); fs.readSync(fd, buf, 0, len, size - len); fs.closeSync(fd);
    const m = [...buf.toString('utf8').matchAll(/"cwd":"([^"]+)"/g)].pop();
    return m && m[1];
  } catch { return null; }
}
let sessions = [];
function scan() {
  if (args.demo) {
    sessions = [['3d explainer', 'busy'], ['AusHelp', 'tea'], ['portfolio', 'away'], ['bot', 'busy'], ['notes', 'tea']]
      .map(([name, state]) => ({ name, state, away: state === 'away' }));
    return;
  }
  const base = path.join(os.homedir(), '.claude', 'projects'), now = Date.now(), list = [];
  try {
    for (const d of fs.readdirSync(base)) {
      const dir = path.join(base, d); let best = null;
      for (const f of fs.readdirSync(dir)) if (f.endsWith('.jsonl')) {
        const m = fs.statSync(path.join(dir, f)).mtimeMs; if (!best || m > best.m) best = { m, f: path.join(dir, f) };
      }
      if (!best || now - best.m > 6 * 3600e3) continue;
      const cwd = lastCwd(best.f), age = (now - best.m) / 1000;
      const name = cwd ? path.basename(cwd) : d.split('-').filter(Boolean).pop();
      const state = age < 90 ? 'busy' : age < 900 ? 'tea' : 'away';
      list.push({ name, state, away: state === 'away', m: best.m });
    }
  } catch {}
  sessions = list.sort((a, b) => b.m - a.m).slice(0, 6);
}

// ---------- frame ----------
const STATE_UZ = { busy: 'ishlayapti', tea: 'choy ichyapti', away: 'sayr qilyapti' };
const STATE_FG = { busy: C('#7be38a'), tea: P.yellow, away: P.grey };
function draw(t) {
  if (BIT8) t = Math.floor(t * 6) / 6; // step animation like an old console
  txt = new Map(); actors = []; late = [];
  const skyH = Math.floor(H * 0.32), wallH = 8, fy = skyH + wallH;
  sky(t, skyH);
  minaret(Math.floor(W * 0.22), skyH, Math.floor(skyH * 0.85));
  minaret(Math.floor(W * 0.78), skyH, Math.floor(skyH * 0.85));
  dome(Math.floor(W * 0.36), skyH - 5, Math.min(9, Math.floor(skyH / 3)));
  dome(Math.floor(W * 0.64), skyH - 5, Math.min(9, Math.floor(skyH / 3)));
  portal(Math.floor(W / 2), skyH, Math.min(34, Math.floor(W * 0.24)), Math.floor(skyH * 0.75));
  rect(0, skyH, W, wallH, girih);
  rect(0, fy, W, 1, P.goldD);
  rect(0, fy + 1, W, H - fy - 1, (x, y) => ((Math.floor(x / 6) + Math.floor(y / 3)) % 2 ? P.floor : P.floorD));
  rect(0, H - 6, W, 6, suzani);
  const wide = W >= 110; // side decorations only fit in a wide window
  if (wide) { samovar(3, fy + 4, t); kazan(W - 13, fy + 5, t); tandir(3, fy + 17, t); }
  for (let k = 0; k < 6; k++) lantern(Math.round(W * (k + 0.5) / 6), skyH + 1, t);

  // the tapchan is a fixed-size sprite: fit as many columns/rows as the window allows
  const side = wide ? 16 : 3, avail = H - 6 - fy - 3, gh = 14;
  const cols = Math.max(1, Math.min(3, Math.floor((W - side * 2) / 30)));
  const rows = Math.max(1, Math.min(Math.ceil(6 / cols), Math.floor(avail / 16)));
  const cw = (W - side * 2) / cols, rh = avail / rows, tw = Math.max(26, Math.min(28, Math.floor(cw) - 4));
  for (let s = 0; s < cols * rows; s++) {
    const c = s % cols, r = Math.floor(s / cols);
    const x = Math.round(side + c * cw + (cw - tw) / 2), y = Math.round(fy + 9 + r * rh);
    const sess = sessions[s];
    tapchan(x, y, tw, sess, t, s, gh);
    if (sess) {
      const lx = SHEETS ? x + Math.round(tw * 0.45) : x, room = x + tw - lx;
      text(lx, Math.floor((y - 9) / 2), '● ' + sess.name.slice(0, Math.max(3, room - 2)), STATE_FG[sess.state]);
    }
  }
  // guests on a stroll walk between the samovar and the plov
  sessions.forEach((s, i) => {
    if (!s.away) return;
    const ph = t * 0.25 + i * 1.7, k = (Math.sin(ph) + 1) / 2, x = 10 + k * (W - 28);
    if (SHEETS) actors.push({ x, foot: H - 2, h: gh, c: CHARS[i % 3], a: ANIM.away, i, flip: Math.cos(ph) < 0, front: true });
    else guest(x, H - 16, ROBES[i % ROBES.length], true, t);
  });

  // header card
  const busy = sessions.filter(s => s.state === 'busy').length;
  const lines = ['choyxona              ★ Xush kelibsiz', `○ ${sessions.length} mehmon · ${busy} ishlayapti`,
    sessions[0] ? `↑ ${sessions[0].name} — ${STATE_UZ[sessions[0].state]}` : '○ hech kim yo‘q, choy sovumoqda'];
  const bw = 40;
  rect(1, 1, bw + 2, lines.length * 2 + 2, P.goldD); rect(2, 2, bw, lines.length * 2, C('#1d1a14'));
  lines.forEach((l, j) => text(3, 1 + j, l.slice(0, bw - 2), j === 0 ? P.yellow : P.white));
  if (BIT8) for (let i = 0; i < fb.length; i++) fb[i] = quant(fb[i]);
  compose(t);
}

// upscale the scene into `out`, then draw sprite guests (and text, in image mode) at full resolution
const rgbCache = new Map();
const rgb = c => { let v = rgbCache.get(c); if (!v) rgbCache.set(c, v = c.split(';').map(Number)); return v; };
function put(x, y, r, g, b) { if (x >= 0 && y >= 0 && x < OW && y < OH) { const o = (y * OW + x) * 3; out[o] = r; out[o + 1] = g; out[o + 2] = b; } }
function compose(t) {
  for (let y = 0; y < OH; y++) { const sy = Math.floor(y / K) * W;
    for (let x = 0; x < OW; x++) { const [r, g, b] = rgb(fb[sy + Math.floor(x / K)]), o = (y * OW + x) * 3; out[o] = r; out[o + 1] = g; out[o + 2] = b; } }
  const paint = a => {
    const { n } = SHEETS[a.c].anims[a.a], f = Math.floor(t * (a.a === 'Walk' ? 8 : 5) + a.i * 3) % n;
    const fr = spriteFrame(a.c, a.a, f, Math.round(a.h * K)), x0 = Math.round(a.x * K - fr.w / 2), y0 = Math.round(a.foot * K) - fr.h, cl = a.clip != null ? Math.round(a.clip * K) : 1e9;
    for (let y = 0; y < fr.h; y++) for (let x = 0; x < fr.w; x++) {
      const o = (y * fr.w + (a.flip ? fr.w - 1 - x : x)) * 4;
      if (fr.data[o + 3] && y0 + y < cl) put(x0 + x, y0 + y, fr.data[o], fr.data[o + 1], fr.data[o + 2]);
    }
  }
  actors.sort((p, q) => p.foot - q.foot).filter(a => !a.front).forEach(paint);
  for (const [lx, ly, c] of late) {
    const [r, g, b] = rgb(BIT8 ? quant(c) : c);
    for (let v = 0; v < K; v++) for (let u = 0; u < K; u++) put(lx * K + u, ly * K + v, r, g, b);
  }
  actors.filter(a => a.front).forEach(paint); // strollers walk in front of the tables
  if (PROTO) for (const [k, [ch, fg]] of txt) { // 3x5 bitmap font, one glyph per terminal cell
    const g = FONT[ch]; if (!g) continue;
    const cx = (k % W) * K, cy = Math.floor(k / W) * 2 * K, s = Math.max(1, Math.floor(K / 4));
    const ox = cx + Math.floor((K - 3 * s) / 2), oy = cy + Math.floor((2 * K - 5 * s) / 2), [r, gg, b] = rgb(fg);
    for (let j = 0; j < 15; j++) if (g[j] === '#') for (let v = 0; v < s; v++) for (let u = 0; u < s; u++) {
      const X = ox + (j % 3) * s + u, Y = oy + Math.floor(j / 3) * s + v;
      put(X + s, Y + s, 0, 0, 0); put(X, Y, r, gg, b);
    }
  }
}

const FOOT = ' ● ishlayapti  ● choy ichyapti  ● sayr qilyapti';
const footer = () => `\x1b[38;2;${P.yellow}m${FOOT}${' '.repeat(Math.max(0, W - FOOT.length - 9))}\x1b[38;2;${P.grey}m[q]uit\x1b[0m\x1b[K`;
function flushBlocks() {
  let o = '\x1b[H';
  const col = (x, y) => { const i = (y * OW + x) * 3; return `${out[i]};${out[i + 1]};${out[i + 2]}`; };
  for (let cy = 0; cy < H / 2; cy++) {
    for (let x = 0; x < W; x++) {
      const top = col(x, cy * 2), bot = col(x, cy * 2 + 1), tx = txt.get(cy * W + x);
      o += tx ? `\x1b[48;2;${mix(top, bot, 0.5)}m\x1b[38;2;${tx[1]}m${tx[0]}` : `\x1b[38;2;${top}m\x1b[48;2;${bot}m▀`;
    }
    o += '\x1b[0m\n';
  }
  process.stdout.write(o + footer());
}
function flushImage() {
  const png = writePNG(OW, OH, out), b64 = png.toString('base64'), rows = H / 2;
  let o = '\x1b[H';
  if (PROTO === 'iterm') o += `\x1b]1337;File=inline=1;size=${png.length};width=${W};height=${rows};preserveAspectRatio=0;doNotMoveCursor=1:${b64}\x07`;
  else for (let i = 0; i < b64.length; i += 4096) {
    const m = i + 4096 < b64.length ? 1 : 0, part = b64.slice(i, i + 4096);
    o += i === 0 ? `\x1b_Ga=T,f=100,i=1,p=1,q=2,C=1,c=${W},r=${rows},m=${m};${part}\x1b\\` : `\x1b_Gm=${m};${part}\x1b\\`;
  }
  process.stdout.write(o + `\x1b[${rows + 1};1H` + footer());
}

// ---------- main ----------
if (args['install-sprites']) { // unpack the CraftPix Shinobi pack into ~/.choyxona/sprites
  const zip = path.resolve(String(args['install-sprites']).replace(/^~(?=\/|$)/, os.homedir()));
  if (!fs.existsSync(zip)) { console.error(`choyxona: can't find ${zip}\nDownload the free Shinobi pack from craftpix.net and pass the real path to the .zip.`); process.exit(1); }
  fs.mkdirSync(SPRITE_DIR, { recursive: true });
  try { require('child_process').execFileSync('unzip', ['-qo', zip, 'Samurai/*', 'Shinobi/*', 'Fighter/*', '-d', SPRITE_DIR], { stdio: 'inherit' }); }
  catch { console.error('choyxona: unzip failed. Is this the CraftPix Shinobi pack (with Samurai/, Shinobi/ and Fighter/ folders)?'); process.exit(1); }
  console.log(`Sprites installed in ${SPRITE_DIR}. Run: choyxona`);
  process.exit(0);
}
resize(); scan();
if (args.png || args.ppm) { // headless snapshot for previews
  draw(1.3);
  if (args.png) fs.writeFileSync(String(args.png), writePNG(OW, OH, out, 9));
  else fs.writeFileSync(String(args.ppm), Buffer.concat([Buffer.from(`P6 ${OW} ${OH} 255\n`), Buffer.from(out)]));
  process.exit(0);
}
const t0 = Date.now();
process.stdout.write('\x1b[?1049h\x1b[?25l\x1b[2J');
const quit = () => {
  if (PROTO === 'kitty') process.stdout.write('\x1b_Ga=d,d=A,q=2\x1b\\');
  process.stdout.write('\x1b[0m\x1b[?25h\x1b[?1049l'); process.exit(0);
};
if (process.stdin.isTTY) { process.stdin.setRawMode(true); process.stdin.resume();
  process.stdin.on('data', d => { const k = d.toString(); if (k === 'q' || k === '\x03') quit(); }); }
process.on('SIGINT', quit);
process.stdout.on('resize', () => { resize(); process.stdout.write('\x1b[2J'); });
setInterval(scan, 5000);
setInterval(() => { draw((Date.now() - t0) / 1000); (PROTO ? flushImage : flushBlocks)(); }, 1000 / (PROTO ? 8 : 12));
