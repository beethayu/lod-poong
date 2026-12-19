#!/usr/bin/env node
// ด่านตรวจก่อนส่งงาน · ไม่ต้องติดตั้งอะไรเพิ่ม ใช้แค่ node + git · ไม่แก้ไฟล์ใน repo
//   node tools/check.mjs                                   ตรวจงานที่แก้ค้างอยู่ใน repo (เทียบกับ commit ล่าสุด)
//   node tools/check.mjs --patch ../patches/x.diff         ตรวจไฟล์แพตช์ โดยลองใส่ในสำเนาชั่วคราว
//   --scope js/core.js,gas/                                ไฟล์ที่อนุญาตให้แก้ (ลงท้าย / = ทั้งโฟลเดอร์) นอกนี้ = ไม่ผ่าน
//   --repo ../lod-poong-fix                                ตรวจ repo อื่น (ค่าเริ่มต้น = repo ที่สคริปต์นี้อยู่)
// ผลลัพธ์ (exit code): 0 ผ่าน · 1 ไม่ผ่าน · 2 รันตรวจไม่ได้
// syntax ตรวจทั้งโปรเจกต์ · คอมเมนต์และคำต้องห้ามตรวจเฉพาะบรรทัดที่เพิ่มหรือแก้
// แท็ก DEV_DEBUG_ONLY ตรวจทุกบรรทัดของทุกไฟล์ที่ขึ้นเว็บ ใช้ check-ok ยกเว้นไม่ได้ · บน branch wip/ เป็นแค่คำเตือน
// ตรวจ static.yml ด้วย: หน้าเว็บต้องได้เฉพาะไฟล์ที่แอปใช้ ไฟล์ภายในต้องไม่หลุดขึ้น Pages
// บรรทัดที่จำเป็นต้องมีคำต้องห้ามจริง ใส่ check-ok ในคอมเมนต์ท้ายบรรทัด (จะแสดงให้ผู้ตรวจเห็น)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const CHAT_REF = /(ตาม|ใน|จาก)\s*(แชท|แชต)(?!เพจ)|(ผู้ใช้|เจ้าของ|ลูกพี่|หัวหน้า)\s*(สั่ง(?!ซื้อ)|ขอให้|บอกให้|ยืนยัน|เลือก\s*\d)|(ตาม|จาก)(ที่|คำ)\s*(สั่ง(?!ซื้อ)|คุย|ตกลง|ขอ|แจ้ง)|คำสั่ง(เก่า|เดิม|ก่อนหน้า|ล่าสุด)|ใบงาน|รีวิวข้อ|\b(Claude|Gemini|ChatGPT|Copilot|OpenBot|Lead|Coder|Reviewer|Scout)\b|\b(as (you )?(requested|discussed|instructed)|per (the )?(user|chat|request|instructions?)|previous (chat|instructions?|request)|user (asked|requested|wants|said))\b/i;
const BANNED_CODE = [
  [/\bconsole\s*\.\s*(log|debug|trace|table|dir)\b/, 'console.log ค้าง'],
  [/\bdebugger\b/, 'debugger ค้าง'],
];
const BANNED_COMMENT = [[/\b(TODO|FIXME|XXX|HACK)\b/, 'โน้ตงานค้าง']];
const BANNED_LINE = [
  [/^(<{7}|>{7}|\|{7})( |$)|^={7}$/, 'รอยชนกันของ git'],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----|\bsk-[A-Za-z0-9_-]{20,}|\bgh[pousr]_[A-Za-z0-9]{30,}|\bgithub_pat_\w{20,}/, 'รหัสลับในโค้ด'],
];
const DEBUG_TAG = /\bDEV_DEBUG_ONLY\b/i;
const NOT_SHIPPED = /^(tools|tests|\.github)\/|\.(md|diff)$/i; // นอกนี้ขึ้นระบบจริง (เว็บ, Apps Script, push-worker, garmin)
const SENSITIVE = [
  [/\.gs$|^gas\/|^\.clasp\.json$/, 'หลังบ้าน push แล้ว deploy ทันที'],
  [/^js\/(core|diary-food|train|sum-settings|guides)\.js$|^guides\.json$/, 'มีสูตรคำนวณ/เกณฑ์ ต้องตรงกับ gas และเทสต์'],
  [/^(push-worker|garmin)\//, 'ระบบแจ้งเตือน/ดึงข้อมูลสุขภาพ'],
  [/^\.github\/workflows\//, 'ระบบ deploy'],
];
const LAZY = { 'index.html': ['js/guides.js'] }; // สคริปต์ที่โหลดเพิ่มทีหลังในหน้าเดียวกัน
const PAGES_YML = '.github/workflows/static.yml';
const INTERNAL = /\.(md|gs|mjs|py|ps1|bat|toml|ya?ml|diff|txt)$|^(tools|tests|gas|garmin|push-worker|\.github)(\/|$)|^\.(?!\/)/i;

class Stop extends Error {}
const slash = p => p.trim().replace(/\\/g, '/').replace(/^\.\//, '');

function parseArgs(argv) {
  const o = { repo: path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), patch: null, scope: null };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i], v = argv[i + 1];
    if (!['--repo', '--patch', '--scope'].includes(k)) throw new Stop(`ไม่รู้จักตัวเลือก ${k}`);
    if (!v || v.startsWith('--')) throw new Stop(`${k} ต้องมีค่าต่อท้าย`);
    if (k === '--scope') o.scope = [...(o.scope || []), ...v.split(',').map(slash).filter(Boolean)];
    else o[k.slice(2)] = path.resolve(v);
    i++;
  }
  return o;
}

// แยกโค้ด JS เป็น 2 ชั้นความยาวเท่าเดิม: code (ไม่มีคอมเมนต์/ข้อความในเครื่องหมายคำพูด) และ comment
function splitJs(s) {
  const code = [...s.split('')], comment = s.split('').map(c => (c === '\n' ? c : ' '));
  const blank = (a, b, isComment) => {
    for (let j = a; j < b; j++) if (s[j] !== '\n') { if (isComment) comment[j] = s[j]; code[j] = ' '; }
  };
  const stack = []; // ระดับปีกกาของ ${ } ที่ซ้อนอยู่
  let i = 0, depth = 0, last = '', word = '';
  const template = from => {
    let j = from;
    while (j < s.length) {
      if (s[j] === '\\') { j += 2; continue; }
      if (s[j] === '`') { blank(from, j, false); last = 'x'; word = ''; return j + 1; }
      if (s[j] === '$' && s[j + 1] === '{') { blank(from, j, false); stack.push(depth); last = '{'; word = ''; return j + 2; }
      j++;
    }
    return j;
  };
  while (i < s.length) {
    const c = s[i], n = s[i + 1];
    if (c === '/' && n === '/') { let j = s.indexOf('\n', i); if (j < 0) j = s.length; blank(i, j, true); i = j; continue; }
    if (c === '/' && n === '*') { let j = s.indexOf('*/', i + 2); j = j < 0 ? s.length : j + 2; blank(i, j, true); i = j; continue; }
    if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < s.length && s[j] !== c && s[j] !== '\n') j += s[j] === '\\' ? 2 : 1;
      blank(i + 1, Math.min(j, s.length), false); i = j + 1; last = 'x'; word = ''; continue;
    }
    if (c === '`') { i = template(i + 1); continue; }
    if (c === '/' && (last === '' || /[(,=:[!&|?{};+\-*%<>~^]/.test(last) || /^(return|typeof|case|in|of|delete|void|throw|new|else|do|await|yield)$/.test(word))) {
      let j = i + 1, cls = false;
      while (j < s.length && s[j] !== '\n' && (cls || s[j] !== '/')) {
        if (s[j] === '\\') j++; else if (s[j] === '[') cls = true; else if (s[j] === ']') cls = false;
        j++;
      }
      blank(i + 1, Math.min(j, s.length), false); i = j + 1; last = 'x'; word = ''; continue;
    }
    if (c === '}' && stack.length && depth === stack.at(-1)) { stack.pop(); i = template(i + 1); continue; }
    if (c === '{') depth++;
    if (c === '}') depth--;
    if (/[\w$]/.test(c)) { word = /[\w$]/.test(s[i - 1] || '') ? word + c : c; last = c; }
    else if (!/\s/.test(c)) { last = c; word = ''; }
    i++;
  }
  return { code: code.join(''), comment: comment.join('') };
}

// เก็บเฉพาะส่วนที่ตรงกับ re ไว้ตำแหน่งเดิม ที่เหลือเป็นช่องว่าง
function keep(s, re, pick = m => [m.index, m[0].length]) {
  const out = s.split('').map(c => (c === '\n' ? c : ' '));
  for (const m of s.matchAll(re)) { const [a, len] = pick(m); for (let j = a; j < a + len; j++) out[j] = s[j]; }
  return out.join('');
}
const SCRIPT_RE = /<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi;
const inlineJs = s => keep(s, SCRIPT_RE, m => [m.index + m[0].indexOf('>') + 1, /\bsrc\s*=|type\s*=\s*["']?(application\/|text\/template)/i.test(m[1]) ? 0 : m[2].length]);
const overlay = (a, b) => a.split('').map((c, i) => (c === ' ' ? b[i] : c)).join('');

function layers(file, s) {
  if (/\.(js|mjs|cjs|gs)$/.test(file)) {
    const r = splitJs(s);
    return { code: r.code, comment: overlay(r.comment, keep(s, /<!--[\s\S]*?-->/g)) };
  }
  if (/\.html?$/.test(file)) {
    const r = splitJs(inlineJs(s));
    return { code: r.code, comment: overlay(overlay(r.comment, keep(s, /<!--[\s\S]*?-->/g)), keep(s, /\/\*[\s\S]*?\*\//g)) };
  }
  if (/\.css$/.test(file)) return { code: '', comment: keep(s, /\/\*[\s\S]*?\*\//g) };
  return null;
}

function compile(code, file, fail, lineMap) {
  try { new vm.Script(code, { filename: 'SRC' }); return true; } catch (e) {
    const ln = Number((/^SRC:(\d+)/.exec(e.stack || '') || [])[1]) || 0;
    const [f, l] = lineMap ? lineMap(ln) : [file, ln];
    fail(`${f}:${l}  ${e.message}`); return false;
  }
}

const VOID = new Set('area base br col embed hr img input link meta source track wbr'.split(' '));
const OPTIONAL = new Set('p li dt dd option optgroup tr td th thead tbody tfoot colgroup'.split(' '));
function checkHtml(file, s, root, fail) {
  const lineAt = i => s.slice(0, i).split('\n').length;
  const wipe = m => m.replace(/[^\n]/g, ' ');
  const body = s.replace(/<!--[\s\S]*?-->/g, wipe)
    .replace(/(<(script|style|textarea|title)\b[^>]*>)([\s\S]*?)(<\/\2\s*>)/gi, (m, a, t, b, c) => a + wipe(b) + c);
  const open = [], ids = new Map();
  for (const m of body.matchAll(/<(\/?)([a-zA-Z][\w-]*)((?:"[^"]*"|'[^']*'|[^'">])*)(>|$)/g)) {
    const tag = m[2].toLowerCase(), ln = lineAt(m.index);
    if (!m[4]) { fail(`${file}:${ln}  แท็ก <${tag}> ไม่ปิดวงเล็บ/เครื่องหมายคำพูด`); break; }
    if (m[1]) {
      let k = open.length - 1;
      while (k >= 0 && open[k].tag !== tag && OPTIONAL.has(open[k].tag)) k--;
      if (k < 0 || open[k].tag !== tag) fail(`${file}:${ln}  </${tag}> ไม่มีคู่เปิด${k >= 0 ? ` (ค้าง <${open[k].tag}> บรรทัด ${open[k].ln})` : ''}`);
      else open.length = k;
      continue;
    }
    const id = /\sid\s*=\s*["']?([^"'\s>]+)/i.exec(m[3]);
    if (id) { if (ids.has(id[1])) fail(`${file}:${ln}  id="${id[1]}" ซ้ำกับบรรทัด ${ids.get(id[1])}`); else ids.set(id[1], ln); }
    if (tag === 'script' || tag === 'link' || tag === 'img') {
      const u = /\s(?:src|href)\s*=\s*["']([^"']+)["']/i.exec(m[3]);
      if (u && !/^([a-z][\w+.-]*:|\/\/|#)/i.test(u[1]) && !fs.existsSync(path.join(root, u[1].split(/[?#]/)[0]))) fail(`${file}:${ln}  ไม่พบไฟล์ ${u[1]}`);
    }
    if (!VOID.has(tag) && !/\/\s*$/.test(m[3])) open.push({ tag, ln });
  }
  for (const o of open) if (!OPTIONAL.has(o.tag)) fail(`${file}:${o.ln}  <${o.tag}> ไม่มีแท็กปิด`);
}

// สคริปต์ทุกไฟล์ในหน้าเดียวกันใช้พื้นที่ชื่อร่วมกัน: const/let ชื่อซ้ำข้ามไฟล์ทำให้ไฟล์หลังไม่ทำงาน
function checkPage(file, s, root, fail) {
  const parts = [];
  for (const m of s.replace(/<!--[\s\S]*?-->/g, x => x.replace(/[^\n]/g, ' ')).matchAll(SCRIPT_RE)) {
    if (/type\s*=\s*["']?(module|application\/|text\/template)/i.test(m[1])) continue;
    const src = /\bsrc\s*=\s*["']([^"']+)["']/i.exec(m[1]);
    if (!src) { parts.push([file, m[2], s.slice(0, m.index + m[0].indexOf('>') + 1).split('\n').length - 1]); continue; }
    const p = src[1].split(/[?#]/)[0];
    if (!/^([a-z][\w+.-]*:|\/\/)/i.test(p) && fs.existsSync(path.join(root, p))) parts.push([p, fs.readFileSync(path.join(root, p), 'utf8'), 0]);
  }
  for (const p of LAZY[file] || []) if (fs.existsSync(path.join(root, p))) parts.push([p, fs.readFileSync(path.join(root, p), 'utf8'), 0]);
  compileAll(parts, file, `ชนกับไฟล์อื่นที่โหลดในหน้า ${file}`, fail);
}

// parts = [ไฟล์, โค้ด, เลขบรรทัดที่เลื่อน]
function compileAll(parts, file, why, fail) {
  const starts = []; let n = 1, all = '';
  for (const [f, code, off] of parts) { starts.push([n, f, off]); all += code + '\n;\n'; n += code.split('\n').length + 1; }
  compile(all, file, msg => fail(`${msg} (${why})`), ln => {
    const at = starts.filter(x => x[0] <= ln).at(-1) || [1, file, 0];
    return [at[1], ln - at[0] + 1 + at[2]];
  });
}

// ไฟล์ที่ขึ้น GitHub Pages = รายชื่อในคำสั่ง cp ... _site/ ของ static.yml
function checkPages(files, read, fail) {
  if (!files.includes(PAGES_YML)) return 0;
  const yml = read(PAGES_YML);
  const up = /upload-pages-artifact@[\s\S]*?\n\s+path:\s*['"]?([^'"\s#]+)/.exec(yml);
  if (!up || up[1].replace(/\/$/, '') !== '_site') { fail(`${PAGES_YML}  ต้อง upload เฉพาะ _site (ตอนนี้ ${up ? up[1] : 'ไม่ระบุ path'})`); return 0; }
  const cps = [...yml.matchAll(/^\s*(?:run:\s*)?cp\s+(.+?)\s+_site\/?\s*$/gm)];
  if (!cps.length) { fail(`${PAGES_YML}  ไม่พบคำสั่ง cp ... _site/`); return 0; }
  const src = cps.flatMap(m => m[1].split(/\s+/)).filter(x => !x.startsWith('-')).map(x => x.replace(/\/$/, ''));
  for (const x of src) if (/[*?$]/.test(x) || x === '.') fail(`${PAGES_YML}  ต้องระบุชื่อไฟล์ตรง ๆ ห้ามใช้ ${x}`);
  const pub = files.filter(f => src.some(x => f === x || f.startsWith(x + '/')));
  for (const x of src) if (!files.some(f => f === x || f.startsWith(x + '/'))) fail(`${PAGES_YML}  ไม่พบ ${x} ใน repo`);
  for (const f of pub) if (INTERNAL.test(f)) fail(`${f}  ไฟล์ภายในจะหลุดขึ้นหน้าเว็บ`);
  const need = new Map(); // ไฟล์ที่แอปเรียกใช้ → เรียกจากไหน
  for (const f of files.filter(x => /^(index\.html|manifest\.json|sw\.js|styles\.css|js\/.*\.js)$/.test(x)))
    for (const m of read(f).matchAll(/["'(]((?:\.\/)?[\w-][\w./-]*\.(?:js|css|json|png|jpe?g|svg|webp|woff2?|html))(?:\?[^"')]*)?["')]/g)) {
      const p = m[1].replace(/^\.\//, '');
      if (files.includes(p)) need.set(p, f);
    }
  for (const [p, from] of need) if (!pub.includes(p)) fail(`${p}  ถูกเรียกจาก ${from} แต่ไม่ได้ขึ้นเว็บ ให้เพิ่มใน cp ของ ${PAGES_YML}`);
  return pub.length;
}

function main() {
  const opt = parseArgs(process.argv.slice(2));
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ob-check-'));
  try { return run(opt, tmp); } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

function run(opt, tmp) {
  const plain = a => execFileSync('git', ['-C', opt.repo, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  let top, objects, branch;
  try { top = plain(['rev-parse', '--show-toplevel']); objects = path.resolve(opt.repo, plain(['rev-parse', '--git-path', 'objects'])); branch = plain(['branch', '--show-current']); }
  catch (e) { throw new Stop(`ไม่ใช่ git repo: ${opt.repo} · ${String(e.stderr || e.message).trim()}`); }
  // index และ object ชั่วคราวอยู่นอก repo ทั้งหมด
  const snap = path.join(tmp, 'snap'), obj = path.join(tmp, 'obj');
  fs.mkdirSync(snap); fs.mkdirSync(obj);
  const env = { ...process.env, GIT_INDEX_FILE: path.join(tmp, 'index'), GIT_OBJECT_DIRECTORY: obj, GIT_ALTERNATE_OBJECT_DIRECTORIES: objects };
  const git = (...a) => {
    const r = spawnSync('git', ['-C', top, '-c', 'core.quotepath=false', '-c', 'core.safecrlf=false', ...a], { env, encoding: 'utf8', maxBuffer: 1 << 28 });
    if (r.status !== 0) throw new Stop(`git ${a[0]}: ${(r.stderr || String(r.error || '')).trim()}`);
    return r.stdout;
  };
  git('read-tree', 'HEAD');
  if (opt.patch) {
    if (!fs.existsSync(opt.patch)) throw new Stop(`ไม่พบแพตช์ ${opt.patch}`);
    git('apply', '--cached', opt.patch);
  } else git('add', '-A');
  git('-c', 'core.autocrlf=false', 'checkout-index', '-a', `--prefix=${snap.replace(/\\/g, '/')}/`);

  const raw = git('diff', '--cached', '--no-renames', '--name-status', '-z', 'HEAD').split('\0').filter(Boolean);
  const changed = [];
  for (let i = 0; i < raw.length; i += 2) changed.push({ st: raw[i], file: raw[i + 1] });
  const added = new Map(); // ไฟล์ → เลขบรรทัดที่เพิ่ม/แก้
  for (const { st, file } of changed) {
    if (st === 'D') continue;
    const set = new Set();
    for (const m of git('diff', '--cached', '--no-renames', '--no-ext-diff', '--no-color', '-U0', 'HEAD', '--', `:(literal)${file}`).matchAll(/^@@ -\S+ \+(\d+)(?:,(\d+))? @@/gm))
      for (let k = 0; k < Number(m[2] ?? 1); k++) set.add(Number(m[1]) + k);
    added.set(file, set);
  }

  const sec = { syntax: [], chat: [], banned: [], scope: [], debug: [], pages: [] }, notes = [];
  const wip = /^wip\//i.test(branch);
  const read = f => fs.readFileSync(path.join(snap, f), 'utf8');
  const files = git('ls-files', '-z').split('\0').filter(Boolean);
  const fail = m => sec.syntax.push(m);
  let nCode = 0;
  for (const f of files) {
    const esm = /\.mjs$/.test(f) || (/\.js$/.test(f) && /^(export|import)\s/m.test(splitJs(read(f)).code));
    if (esm) {
      nCode++;
      const tmpFile = path.join(tmp, 'esm.mjs');
      fs.writeFileSync(tmpFile, read(f));
      const r = spawnSync(process.execPath, ['--check', tmpFile], { encoding: 'utf8' });
      if (r.status !== 0) fail(`${f}:${(/esm\.mjs:(\d+)/.exec(r.stderr) || [])[1] || 0}  ${(/^\w*Error: .*/m.exec(r.stderr) || [r.stderr])[0]}`);
    } else if (/\.(js|cjs|gs)$/.test(f)) { nCode++; compile(read(f), f, fail); }
    else if (/\.(json|webmanifest)$/.test(f)) { nCode++; try { JSON.parse(read(f)); } catch (e) { fail(`${f}  ${e.message}`); } }
  }
  const jsOk = !sec.syntax.length;
  // .gs ทุกไฟล์ใช้พื้นที่ชื่อร่วมกันใน Apps Script
  if (jsOk) compileAll(files.filter(x => /\.gs$/.test(x)).map(x => [x, read(x), 0]), 'gas', 'ชนกับไฟล์ .gs อื่น', fail);
  for (const f of files.filter(x => /\.html?$/.test(x))) {
    nCode++;
    const s = read(f), before = sec.syntax.length;
    checkHtml(f, s, snap, fail);
    compile(inlineJs(s), f, fail);
    if (jsOk && sec.syntax.length === before) checkPage(f, s, snap, fail);
  }

  for (const [file, set] of added) {
    const buf = fs.readFileSync(path.join(snap, file));
    if (buf.includes(0)) continue;
    const s = buf.toString('utf8').replace(/\r\n/g, '\n'), src = s.split('\n');
    const L = layers(file, s), code = L && L.code.split('\n'), com = L && L.comment.split('\n');
    for (const n of set) {
      const line = src[n - 1] ?? '', hits = [];
      const c = com ? com[n - 1] ?? '' : '', k = code ? code[n - 1] ?? '' : '';
      const ref = CHAT_REF.exec(c);
      if (ref) hits.push([sec.chat, `อ้างถึงแชท/คำสั่ง "${ref[0].trim()}"`]);
      if (!file.startsWith('tools/')) for (const [re, t] of BANNED_CODE) if (re.test(k)) hits.push([sec.banned, t]);
      for (const [re, t] of BANNED_COMMENT) if (re.test(c)) hits.push([sec.banned, t]);
      const okMark = /\bcheck-ok\b/.test(c);
      for (const [to, t] of hits) (okMark ? notes : to).push(`${file}:${n}  ${t}${okMark ? ' (ยกเว้นด้วย check-ok)' : ''}`);
      for (const [re, t] of BANNED_LINE) if (re.test(line)) sec.banned.push(`${file}:${n}  ${t}`);
    }
  }

  for (const f of files) {
    if (NOT_SHIPPED.test(f)) continue;
    const buf = fs.readFileSync(path.join(snap, f));
    if (buf.includes(0)) continue;
    buf.toString('utf8').split('\n').forEach((line, i) => {
      if (DEBUG_TAG.test(line)) (wip ? notes : sec.debug).push(`${f}:${i + 1}  มี DEV_DEBUG_ONLY ต้องถอดก่อนขึ้นเว็บ`);
    });
  }

  const nPub = checkPages(files, read, m => sec.pages.push(m));

  const inScope = f => !opt.scope || opt.scope.some(p => (p.endsWith('/') ? f.startsWith(p) : f === p));
  for (const { file } of changed) if (!inScope(file)) sec.scope.push(`${file}  อยู่นอกขอบเขต`);
  if (!changed.length) sec.scope.push('ไม่พบไฟล์ที่ถูกแก้เลย (ถ้างานเป็นแพตช์ ให้ใส่ --patch)');

  const show = (title, errs, ok) => {
    console.log(`${errs.length ? '❌' : '✅'} ${title}: ${errs.length ? `${errs.length} จุด` : ok}`);
    errs.slice(0, 30).forEach(e => console.log(`     ${e}`));
    if (errs.length > 30) console.log(`     … อีก ${errs.length - 30} จุด`);
  };
  console.log(`🔎 ${path.basename(top)} · ${opt.patch ? `แพตช์ ${path.basename(opt.patch)}` : 'งานที่แก้ค้างใน repo'}`);
  show('1) syntax JS/HTML', sec.syntax, `ผ่าน ${nCode} ไฟล์`);
  show('2) คอมเมนต์อ้างแชท/คำสั่งเก่า', sec.chat, 'ไม่มี');
  show('3) คำต้องห้าม/console.log', sec.banned, 'ไม่มี');
  show('4) ขอบเขตไฟล์', sec.scope, opt.scope ? 'อยู่ในขอบเขตทุกไฟล์' : 'ไม่ได้ใส่ --scope ต้องเทียบรายชื่อเอง');
  show('5) โค้ด debug ชั่วคราว (DEV_DEBUG_ONLY)', sec.debug, wip ? 'ไม่บล็อกบน branch wip/ (ถ้าพบจะเตือนด้านล่าง)' : 'ไม่มี');
  console.log(`${wip ? '⚠️' : '✅'} 6) branch: ${branch || '(ไม่ได้อยู่บน branch)'}${wip ? ' เป็นงานค้าง ห้าม merge/push เข้า main โดยตรง' : ''}`);
  show('7) ไฟล์ที่ขึ้นหน้าเว็บ', sec.pages, nPub ? `${nPub} ไฟล์ ไม่มีไฟล์ภายใน` : 'ไม่มี static.yml ให้ตรวจ');
  console.log(`📄 ไฟล์ที่ถูกแก้ ${changed.length} ไฟล์ (A เพิ่ม · M แก้ · D ลบ)`);
  const risk = f => (SENSITIVE.find(([re]) => re.test(f)) || [])[1];
  for (const { st, file } of changed) console.log(`     ${st} ${file}${risk(file) ? `  ⚠️ ไฟล์เสี่ยง: ${risk(file)}` : ''}`);
  if (changed.some(x => risk(x.file))) console.log('⚠️ มีไฟล์เสี่ยง: ต้องมีคนตรวจตัวเลข/ตรรกะ และรัน tests/smoke.spec.js ให้ผ่านก่อน push');
  notes.forEach(n => console.log(`⚠️ ${n}`));
  const bad = Object.values(sec).some(a => a.length);
  console.log(bad ? '⛔ ไม่ผ่าน แก้ให้ครบแล้วรันใหม่' : wip ? '🟡 ผ่านด่าน แต่อยู่บน branch wip/ ห้าม merge/push เข้า main' : '🟢 ผ่าน ส่งงานได้');
  return bad ? 1 : 0;
}

try { process.exitCode = main(); } catch (e) {
  console.error(`🛑 รันตรวจไม่ได้: ${e instanceof Stop ? e.message : e.stack}`);
  process.exitCode = 2;
}
