#!/usr/bin/env node
// choyxona — a pixel-art Uzbek teahouse in your terminal.
// Each Claude Code session (from ~/.claude/projects) is a guest on a tapchan.
// No dependencies. Run: node choyxona.js   [--demo] [--hd] [--ppm=out.ppm --size=124x37]
'use strict';
const fs = require('fs'), os = require('os'), path = require('path');

const args = Object.fromEntries(process.argv.slice(2).map(a => {
  const [k, v] = a.replace(/^--/, '').split('='); return [k, v ?? true];
}));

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

// ---------- framebuffer ----------
let W, H, fb, txt;
function resize() {
  if (args.size) { const [c, r] = String(args.size).split('x').map(Number); W = c; H = (r - 1) * 2; }
  else { W = process.stdout.columns || 100; H = ((process.stdout.rows || 30) - 1) * 2; }
  fb = new Array(W * H).fill(P.sky0); txt = new Map();
}
const px = (x, y, c) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < W && y < H) fb[y * W + x] = c; };
const rect = (x, y, w, h, c) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) px(x + i, y + j, typeof c === 'function' ? c(x + i, y + j) : c); };
const spr = (x, y, rows, pal) => rows.forEach((r, j) => [...r].forEach((ch, i) => { if (pal[ch]) px(x + i, y + j, pal[ch]); }));
const text = (x, cy, s, fg) => { if (BIT8) { s = s.toUpperCase(); fg = quant(fg); } for (let i = 0; i < s.length; i++) if (x + i >= 0 && x + i < W) txt.set(cy * W + x + i, [s[i], fg]); };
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
function guest(x, y, robe, walking, t) {
  const [a, b] = robe;
  spr(x, y, [' KWK ', 'KKKKK', ' SSS ', ' EBE ', ' SSS ', 'abab', 'babab', 'ababa'],
    { K: P.black, W: P.white, S: P.skin, E: P.eye, B: P.skin, a, b });
  px(x, y + 5, a);
  if (walking) { const f = Math.floor(t * 6) % 2; spr(x, y + 8, f ? [' a b ', ' K K '] : [' ab  ', ' KK  '], { a, b, K: P.woodD }); }
}
function tapchan(x, y, w, sess, t, i) {
  const ink = (xx, yy) => ikat(xx, yy, i);
  rect(x, y - 5, 1, 13, P.wood); rect(x + w - 1, y - 5, 1, 13, P.wood);    // posts
  rect(x, y - 6, w, 1, (xx) => xx % 4 === 0 ? P.gold : P.woodL);            // carved rail
  rect(x + 1, y + 3, w - 2, 2, ink);                                         // kurpacha
  rect(x, y + 5, w, 3, (xx, yy) => yy === y + 5 ? P.woodL : (xx % 5 ? P.wood : P.woodD));
  rect(x + 1, y + 8, 2, 2, P.woodD); rect(x + w - 3, y + 8, 2, 2, P.woodD);
  const mid = x + Math.floor(w / 2);
  if (sess && !sess.away) guest(mid - 2, y - 7, ROBES[i % ROBES.length], false, t);
  rect(mid - 7, y + 2, 14, 2, P.woodD); rect(mid - 7, y + 2, 14, 1, P.wood); // xontaxta
  rect(mid - 6, y + 1, 12, 1, P.red);                                        // dasturxon
  spr(mid - 6, y - 2, [' cc', 'cWcc', 'ccc'], { c: P.cobalt, W: P.white });  // choynak
  spr(mid - 2, y, ['wcw'], { w: P.white, c: P.cobalt });                      // piyola
  spr(mid + 2, y - 2, [' bbb ', 'bBbBb', ' bbb '], { b: P.bread, B: P.breadL }); // non
  px(mid + 5, y, P.red); px(mid + 5, y - 1, P.green);                        // anor
  if (sess && sess.state === 'busy') for (let k = 0; k < 3; k++)
    if (hash(k + i * 7 + Math.floor(t * 5)) > 0.35) px(mid - 4 + Math.round(Math.sin(t * 4 + k)), y - 3 - k, P.steam);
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
  txt = new Map();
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
  samovar(3, fy + 4, t);
  kazan(W - 13, fy + 5, t);

  const cols = 3, rows = 2, side = 16, cw = (W - side * 2) / cols, rh = (H - 6 - fy - 3) / rows;
  const tw = Math.min(28, Math.floor(cw) - 4);
  for (let s = 0; s < cols * rows; s++) {
    const c = s % cols, r = Math.floor(s / cols);
    const x = Math.round(side + c * cw + (cw - tw) / 2), y = Math.round(fy + 9 + r * rh);
    const sess = sessions[s];
    tapchan(x, y, tw, sess, t, s);
    if (sess) {
      const label = '● ' + sess.name.slice(0, tw - 2);
      text(x, Math.floor((y - 9) / 2), label, STATE_FG[sess.state]);
    }
  }
  // guests on a stroll walk between the samovar and the plov
  sessions.forEach((s, i) => {
    if (!s.away) return;
    const k = (Math.sin(t * 0.25 + i * 1.7) + 1) / 2;
    guest(10 + k * (W - 28), H - 16, ROBES[i % ROBES.length], true, t);
  });

  // header card
  const busy = sessions.filter(s => s.state === 'busy').length;
  const lines = ['choyxona              ★ Xush kelibsiz', `○ ${sessions.length} mehmon · ${busy} ishlayapti`,
    sessions[0] ? `↑ ${sessions[0].name} — ${STATE_UZ[sessions[0].state]}` : '○ hech kim yo‘q, choy sovumoqda'];
  const bw = 40;
  rect(1, 1, bw + 2, lines.length * 2 + 2, P.goldD); rect(2, 2, bw, lines.length * 2, C('#1d1a14'));
  lines.forEach((l, j) => text(3, 1 + j, l.slice(0, bw - 2), j === 0 ? P.yellow : P.white));
  if (BIT8) for (let i = 0; i < fb.length; i++) fb[i] = quant(fb[i]);
}

function flush() {
  let o = '\x1b[H';
  for (let cy = 0; cy < H / 2; cy++) {
    for (let x = 0; x < W; x++) {
      const top = fb[cy * 2 * W + x], bot = fb[(cy * 2 + 1) * W + x], tx = txt.get(cy * W + x);
      o += tx ? `\x1b[48;2;${mix(top, bot, 0.5)}m\x1b[38;2;${tx[1]}m${tx[0]}` : `\x1b[38;2;${top}m\x1b[48;2;${bot}m▀`;
    }
    o += '\x1b[0m\n';
  }
  const foot = ' ● ishlayapti  ● choy ichyapti  ● sayr qilyapti';
  o += `\x1b[38;2;${P.yellow}m${foot}${' '.repeat(Math.max(0, W - foot.length - 9))}\x1b[38;2;${P.grey}m[q]uit\x1b[0m\x1b[K`;
  process.stdout.write(o);
}

// ---------- main ----------
resize(); scan();
if (args.ppm) { // headless snapshot for previews
  draw(1.3);
  const img = Buffer.alloc(W * H * 3); fb.forEach((c, i) => c.split(';').forEach((v, k) => img[i * 3 + k] = +v));
  fs.writeFileSync(args.ppm, Buffer.concat([Buffer.from(`P6 ${W} ${H} 255\n`), img]));
  process.exit(0);
}
const t0 = Date.now();
process.stdout.write('\x1b[?1049h\x1b[?25l\x1b[2J');
const quit = () => { process.stdout.write('\x1b[0m\x1b[?25h\x1b[?1049l'); process.exit(0); };
if (process.stdin.isTTY) { process.stdin.setRawMode(true); process.stdin.resume();
  process.stdin.on('data', d => { const k = d.toString(); if (k === 'q' || k === '\x03') quit(); }); }
process.on('SIGINT', quit);
process.stdout.on('resize', () => { resize(); process.stdout.write('\x1b[2J'); });
setInterval(scan, 5000);
setInterval(() => { draw((Date.now() - t0) / 1000); flush(); }, 1000 / 12);
