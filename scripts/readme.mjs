// Draws the picture at the top of the README: the whole thing is the back label of a
// sauce bottle, with the project's numbers set out like nutrition facts. Run with `npm run readme`.
// The numbers are counted from the code and the git history each time.
// It draws a wide version and a narrow one that GitHub swaps in on phones.
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { join } from 'node:path';

const OUT = 'readme';
mkdirSync(OUT, { recursive: true });

// Same colours as the site (src/style.css)
const C = { red: '#c5180f', ember: '#1f0705', yellow: '#ffc21f', cream: '#fff3dc' };

// Holtwood One SC, the site's headline font, packed into the picture so it shows everywhere
const FONT = readFileSync('scripts/readme/holtwood-one-sc.woff2').toString('base64');
const SITE = 'hot-sauce-3d.vercel.app';
// Weights stop at 700: on Windows anything heavier swaps in a much wider font
const SANS = "'Helvetica Neue', Helvetica, Arial, sans-serif";

const STYLE = `
@font-face{font-family:'Holtwood';src:url(data:font/woff2;base64,${FONT}) format('woff2')}
.big{font-family:'Holtwood',Rockwell,Georgia,serif}
.plain{font-family:${SANS}}
@keyframes shake{0%,58%,100%{transform:rotate(0)}62%{transform:rotate(-9deg)}68%{transform:rotate(8deg)}74%{transform:rotate(-7deg)}80%{transform:rotate(6deg)}86%{transform:rotate(-3deg)}92%{transform:rotate(1deg)}}
@keyframes pulse{0%,100%{transform:scale(1)}50%{transform:scale(1.03)}}
@keyframes drip{from{transform:scaleY(.45)}to{transform:scaleY(1)}}
@keyframes slide{0%{transform:translateX(0)}100%{transform:translateX(var(--to))}}
@keyframes rise{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:translateY(0)}}
.row{opacity:0;animation:rise .5s ease-out forwards}
@media (prefers-reduced-motion:reduce){*{animation:none!important;opacity:1!important}}
`;

// ─── Small helpers ────────────────────────────────────────────────────────────
const n = v => String(Math.round(v * 100) / 100);
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const rect = (x, y, w, h, fill, extra = '') => `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${fill}" ${extra}/>`;
const plain = (x, y, words, size, weight = 400, anchor = 'start', fill = C.ember) =>
  `<text class="plain" x="${n(x)}" y="${n(y)}" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}" fill="${fill}">${esc(words)}</text>`;

// Breaks a sentence into lines that fit a number of letters
function wrap(words, limit) {
  const lines = [];
  let line = '';
  for (const word of words.split(' ')) {
    if (line && line.length + 1 + word.length > limit) { lines.push(line); line = word; }
    else line = line ? `${line} ${word}` : word;
  }
  if (line) lines.push(line);
  return lines;
}

// ─── Numbers, counted from the project itself ─────────────────────────────────
function countStats() {
  const read = file => readFileSync(file, 'utf8');
  const files = dir => readdirSync(dir, { recursive: true }).map(f => join(dir, String(f)));
  const source = files('src').filter(f => /\.ts$/.test(f));
  const scenes = read('src/config.ts').match(/export const SCENES[\s\S]*?= \[([\s\S]*?)\n\]/);
  const toys = read('README.md').match(/Things you can play with:\n\n((?:- .*\n)+)/);

  return {
    lines: source.reduce((sum, f) => sum + read(f).split('\n').length, 0),
    scenes: scenes ? (scenes[1].match(/\{ name:/g) || []).length : 0,
    toys: toys ? toys[1].trim().split('\n').length : 0,
    tests: files('tests').reduce((sum, f) => sum + (read(f).match(/\btest\(/g) || []).length, 0),
    browsers: (read('.github/workflows/checks.yml').match(/\{ browser:/g) || []).length,
    commits: Number(execSync('git rev-list --count HEAD').toString().trim()),
    models: execSync('git ls-files').toString().split('\n').filter(f => /\.(glb|gltf|obj|fbx)$/i.test(f)).length,
  };
}

// ─── The facts table ──────────────────────────────────────────────────────────
// Returns what it drew and how tall it came out, so the label can size itself round it
function facts(x, y, w, stats, phone, roomy = 0) {
  const right = x + w;
  const size = phone ? 13 : 15;
  const rowH = (phone ? 27 : 30) + roomy;      // roomy spreads the rows out to match the other column
  const out = [];
  let at = y;
  let step = 0;
  const rule = (thick, gap = 0) => { out.push(rect(x, at + gap, w, thick, C.ember)); at += gap + thick; };
  const reveal = inside => { out.push(`<g class="row" style="animation-delay:${n(0.25 + step * 0.12)}s">${inside}</g>`); step += 1; };

  // Heading, stretched to the full width the way the real ones are
  at += phone ? 34 : 44;
  out.push(`<text class="big" x="${n(x)}" y="${n(at)}" font-size="${phone ? 30 : 42}" fill="${C.ember}" textLength="${n(w)}" lengthAdjust="spacingAndGlyphs">Sauce Facts</text>`);
  at += 10;
  rule(2, 6);
  at += size + 8;
  out.push(plain(x, at, `${stats.scenes} scenes per scroll`, size));
  at += size + 6;
  out.push(plain(x, at, 'Serving size', size, 700), plain(right, at, '1 full scroll', size, 700, 'end'));
  rule(10, 10);

  at += 16;
  out.push(plain(x, at, 'Amount per site', phone ? 10 : 11, 700));
  at += phone ? 30 : 36;
  // kept small enough that the words and the number can't touch, whichever font a computer uses
  // the words are pinned to just over half the column, so the number always has clear space
  out.push(`<text class="plain" x="${n(x)}" y="${n(at)}" font-size="${phone ? 15 : 18}" font-weight="700" fill="${C.ember}" textLength="${n(w * 0.52)}" lengthAdjust="spacingAndGlyphs">Lines of TypeScript</text>`);
  out.push(`<text class="big" x="${n(right)}" y="${n(at + 2)}" font-size="${phone ? 24 : 30}" text-anchor="end" fill="${C.red}">${stats.lines.toLocaleString('en-NZ')}</text>`);
  rule(5, 10);

  // One fact per row, with a thin line under each
  const rows = [
    ['Things you can play with', stats.toys, true],
    ['Tests', stats.tests, true],
    ['Browsers tested', stats.browsers, false],
    ['Commits', stats.commits, true],
    ['3D model files', stats.models, false],
  ];
  rows.forEach(([name, value, bold]) => {
    at += rowH - 8;
    reveal(plain(bold ? x : x + 16, at, name, size, bold ? 700 : 400) + plain(right, at, value, size, 700, 'end'));
    rule(1, 8);
  });

  // Heat: a green to red ramp, with a drop that slides to "medium" like the slider on the site
  at += rowH - 6;
  const barX = x + (phone ? 54 : 64);
  const barW = right - barX - (phone ? 64 : 76);
  out.push(plain(x, at, 'Heat', size, 700), plain(right, at, 'Medium', size, 700, 'end'));
  out.push(`<rect x="${n(barX)}" y="${n(at - 10)}" width="${n(barW)}" height="10" rx="5" fill="url(#ramp)" stroke="${C.ember}" stroke-width="1.5"/>`);
  out.push(`<g style="--to:${n(barW * 0.42)}px;animation:slide 1.8s cubic-bezier(.2,.7,.2,1) 1.2s forwards">`
    + `<path transform="translate(${n(barX - 9)} ${n(at - 25)})" d="M9 2c5 6 7 10 7 15a7 7 0 0 1-14 0c0-5 2-9 7-15z" fill="${C.cream}" stroke="${C.ember}" stroke-width="2"/></g>`);
  rule(10, 12);

  return { height: at - y, body: out.join('') };
}

// ─── The rest of the label: ingredients, small print, barcode and stamp ───────
function smallPrint(x, y, w, stats, phone) {
  const size = phone ? 11.5 : 13;
  const letters = Math.floor(w / (size * 0.53));
  const out = [];
  let at = y;

  const notes = [
    ['INGREDIENTS', 'TypeScript, Vite, Three.js, Lenis and Playwright. The peppers, garlic, sauce and lighting are all made in code.'],
    ['CONTAINS', `${stats.models === 0 ? 'No 3D model files' : `${stats.models} 3D model files`}. May contain traces of smooth scrolling.`],
    ['BEST SERVED', 'On a fast graphics card. Still works on a slow one.'],
    ['STORAGE', 'Scroll back up and it all plays in reverse.'],
  ];
  notes.forEach(([name, words], i) => {
    at += size + 6;
    out.push(`<g class="row" style="animation-delay:${n(0.5 + i * 0.15)}s">` + plain(x, at, name, size - 2, 700, 'start', C.red)
      + wrap(words, letters).map((line, j) => plain(x, at + (j + 1) * (size + 5), line, size)).join('') + '</g>');
    at += wrap(words, letters).length * (size + 5) + 8;
  });

  // Barcode: the bar widths come from the stats, so it changes as the project does
  at += 14;
  const digits = `${stats.commits}`.padStart(3, '0') + `${stats.lines}`.padStart(5, '0') + `${stats.tests}`.padStart(3, '0');
  const codeW = phone ? w - 96 : w - 120;
  const codeH = 58;
  let bx = x;
  const bars = [];
  const unit = codeW / (digits.length * 7 + 3);
  [...`9${digits}9`].forEach((d, i) => {
    const wide = [1, 2, 1, 3][(Number(d) + i) % 4] * unit;
    bars.push(rect(bx, at, wide, i === 0 || i === digits.length + 1 ? codeH + 8 : codeH, C.ember));
    bx += wide + [2, 1, 3, 1][Number(d) % 4] * unit;
    bars.push(rect(bx, at, unit, codeH, C.ember));
    bx += unit * 2;
  });
  const codeEnd = bx;
  out.push(bars.join(''));
  // a red line that sweeps over it, like a checkout scanner
  out.push(`<rect x="${n(x - 4)}" y="${n(at - 4)}" width="3" height="${codeH + 12}" fill="${C.red}" opacity=".8" style="--to:${n(codeEnd - x + 6)}px;animation:slide 2.6s ease-in-out infinite alternate"/>`);
  out.push(plain(x, at + codeH + 22, `${digits.slice(0, 3)} ${digits.slice(3, 8)} ${digits.slice(8)}`, 11, 700));
  out.push(plain(x, at + codeH + 36, 'commits  /  lines  /  tests', 9.5, 400));

  // A round stamp that rocks a little
  const r = phone ? 36 : 44;
  const cx = x + w - r - 2;
  const cy = at + codeH / 2 + 8;
  out.push(`<g style="transform-origin:${n(cx)}px ${n(cy)}px;animation:shake 6s ease-in-out infinite">`
    + `<circle cx="${n(cx)}" cy="${n(cy)}" r="${r}" fill="${C.yellow}" stroke="${C.ember}" stroke-width="3"/>`
    + `<circle cx="${n(cx)}" cy="${n(cy)}" r="${r - 7}" fill="none" stroke="${C.ember}" stroke-width="1.5" stroke-dasharray="3 4"/>`
    + `<text class="big" x="${n(cx)}" y="${n(cy - 4)}" font-size="${phone ? 10 : 12}" text-anchor="middle" fill="${C.ember}">100%</text>`
    + `<text class="big" x="${n(cx)}" y="${n(cy + 11)}" font-size="${phone ? 7.5 : 9}" text-anchor="middle" fill="${C.ember}">made in</text>`
    + `<text class="big" x="${n(cx)}" y="${n(cy + 23)}" font-size="${phone ? 7.5 : 9}" text-anchor="middle" fill="${C.ember}">code</text></g>`);
  at += codeH + 40;

  return { height: at - y, body: out.join('') };
}

// A yellow button showing where to try the site. The whole picture is the link in the README
function tryIt(x, y, w, h) {
  return `<g style="transform-origin:${n(x + w / 2)}px ${n(y + h / 2)}px;animation:pulse 2.4s ease-in-out infinite">`
    + rect(x, y, w, h, C.yellow, `rx="${n(h / 2)}" stroke="${C.ember}" stroke-width="2.5"`)
    + `<text class="plain" x="${n(x + w / 2)}" y="${n(y + h / 2 + 5)}" font-size="14" font-weight="700" text-anchor="middle" fill="${C.ember}">Try it: ${SITE}</text></g>`;
}

// ─── Put it together ──────────────────────────────────────────────────────────
function picture(w, phone, stats) {
  const edge = 5;                       // the label's border
  const pad = phone ? 18 : 30;
  const band = phone ? 78 : 96;         // red strip across the top
  const top = band + (phone ? 24 : 14);
  const colW = phone ? w - pad * 2 : (w - pad * 2 - 44) / 2;

  const print = phone ? null : smallPrint(pad + colW + 44, top + 6, colW, stats, phone);
  // on the wide label, spread the table's rows so both columns finish level
  const first = facts(pad, top, colW, stats, phone);
  const spare = phone ? 0 : Math.max(print.height + 6 - first.height, 0);
  const table = spare ? facts(pad, top, colW, stats, phone, Math.min(spare / 7, 12)) : first;
  const printed = phone
    ? smallPrint(pad, top + table.height + 6, colW, stats, phone)
    : print;
  const button = phone ? 56 : 0;        // on a phone the try it button goes at the bottom
  // The disclaimer runs along the bottom, under both the heat bar and the barcode
  const size = phone ? 10.5 : 12;
  const warning = wrap('Unofficial design concept. Not associated with, made by or endorsed by Cholula or McCormick. Nothing is for sale.', Math.floor((w - pad * 2) / (size * 0.54)));
  const foot = 22 + warning.length * (size + 5);
  const h = (phone ? top + table.height + 6 + printed.height : top + Math.max(table.height, printed.height + 6)) + foot + button + pad;
  const out = [];

  out.push(`<defs><linearGradient id="ramp"><stop offset="0" stop-color="#7fa33a"/><stop offset=".3" stop-color="${C.yellow}"/><stop offset=".65" stop-color="#ff7a1a"/><stop offset="1" stop-color="${C.red}"/></linearGradient>`
    + `<clipPath id="paper"><rect x="${edge / 2}" y="${edge / 2}" width="${w - edge}" height="${n(h - edge)}" rx="14"/></clipPath></defs>`);
  out.push(`<rect x="${edge / 2}" y="${edge / 2}" width="${w - edge}" height="${n(h - edge)}" rx="14" fill="${C.cream}"/>`);

  // Red strip with the headline, and sauce dripping off its bottom edge
  const drips = (phone ? [48, 150, 262, 318] : [70, 190, 330, 468, 612, 716]).map((dx, i) => {
    const long = [26, 14, 34, 18, 28, 12][i];
    return `<rect x="${dx}" y="${band - 6}" width="${i % 2 ? 12 : 16}" height="${long + 6}" rx="${i % 2 ? 6 : 8}" fill="${C.red}" `
      + `style="transform-origin:${dx}px ${band - 6}px;animation:drip ${n(3.5 + i * 0.6)}s ease-in-out ${n(-i * 0.9)}s infinite alternate"/>`;
  }).join('');
  out.push(`<g clip-path="url(#paper)">${rect(0, 0, w, band, C.red)}${drips}`
    + `<text class="big" x="${pad}" y="${phone ? 50 : 64}" font-size="${phone ? 25 : 44}" fill="${C.cream}">Shake it on.</text>`
    + (phone ? '' : `<text class="plain" x="${w - pad}" y="30" font-size="11" font-weight="700" text-anchor="end" fill="${C.yellow}" letter-spacing="1.2">HOT SAUCE 3D, A SCROLL-THROUGH 3D WEBSITE</text>` + tryIt(w - pad - 290, 42, 290, 38))
    + '</g>');
  if (phone) out.push(`<text class="plain" x="${pad}" y="68" font-size="10.5" font-weight="700" fill="${C.yellow}" letter-spacing="1.2">HOT SAUCE 3D, A SCROLL-THROUGH 3D WEBSITE</text>`);

  out.push(table.body, printed.body);
  const footY = h - pad - button - foot + 12;
  out.push(rect(pad, footY, w - pad * 2, 2, C.ember));
  warning.forEach((line, i) => out.push(plain(w / 2, footY + 22 + i * (size + 5), line, size, 700, 'middle')));
  if (phone) out.push(tryIt(pad, h - pad - 42, colW, 42));
  if (!phone) out.push(rect(pad + colW + 21, top + 14, 2, h - top - pad - foot - 14, C.ember, 'opacity=".25"'));
  out.push(`<rect x="${edge / 2}" y="${edge / 2}" width="${w - edge}" height="${n(h - edge)}" rx="14" fill="none" stroke="${C.ember}" stroke-width="${edge}"/>`);

  const title = `Sauce Facts for Hot Sauce 3D: ${stats.scenes} scenes per scroll, ${stats.lines} lines of TypeScript, ${stats.toys} things you can play with, ${stats.tests} tests, ${stats.browsers} browsers tested, ${stats.commits} commits, ${stats.models} 3D model files. Made with TypeScript, Vite, Three.js, Lenis and Playwright.`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${n(h)}" viewBox="0 0 ${w} ${n(h)}" role="img">\n<title>${esc(title)}</title>\n<style>${STYLE}</style>\n${out.join('')}\n</svg>\n`;
}

const stats = countStats();
writeFileSync(join(OUT, 'label.svg'), picture(800, false, stats));
writeFileSync(join(OUT, 'm-label.svg'), picture(360, true, stats));
console.log('Drew the README label with', stats);
