// เทสต์จดอาหารฝั่ง GAS: หอยจ๊อ · เพดานสารอาหารตามกรัม · กินหลายคน/ชื่อแถวรวม
// รัน: node tests/food-ai.spec.mjs · ตัวเลขสารอาหารเป็นค่าสมมติ (ห้ามใส่ค่าจริงของ Thai FCD ใน repo สาธารณะ)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const gas = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'gas');
const read = f => fs.readFileSync(path.join(gas, f), 'utf8');
let id = 0;
const ctx = vm.createContext({
  console,
  Utilities: { getUuid: () => 'uuid-' + (++id), formatDate: () => '2026-12-20 12:00:00' },
  Session: { getScriptTimeZone: () => 'Asia/Bangkok' }
});
['Code.gs', 'FoodRef.gs', 'Coach.gs'].forEach(f => vm.runInContext(read(f), ctx, { filename: f }));
const plain = x => JSON.parse(JSON.stringify(x));

const row = (code, group, th, kcal, protein, fat, carb) => ({ code, group, th, kcal, protein, fat, carb, alias: '' });
ctx.testList = [
  row('X1', 'G', 'หอยแมลงภู่, ดิบ', 60, 10, 1, 3), row('X2', 'G', 'หอยแครง, ดิบ', 60, 10, 1, 3),
  row('X3', 'G', 'ปูม้า, ดอง', 80, 15, 1, 3), row('X4', 'G', 'ปูม้า', 70, 15, 1, 1), row('X5', 'G', 'ปูทะเล, เนื้อ', 90, 17, 2, 0),
  row('X6', 'F', 'หมู, สับ, ดิบ', 230, 18, 17, 0), row('X7', 'C', 'ฟองเต้าหู้, แช่น้ำ', 120, 12, 8, 0),
  row('X8', 'A', 'แป้งสาลี', 350, 12, 1, 72), row('X9', 'G', 'กุ้งกุลาดำ, เนื้อ, สด', 90, 20, 1, 0),
  row('X10', 'K', 'ซอสหอยนางรม', 100, 3, 0, 22), row('X11', 'D', 'คะน้า, ดิบ', 30, 3, 0, 4), row('X12', 'G', 'กระเพาะปลา, แห้ง', 280, 64, 1, 4),
  row('K34', 'K', 'น้ำมันปาล์มโอเลอิน', 900, 0, 100, 0), row('T900', 'T', 'หอยจ้อ, ทอด ไก่หรือปู', 290, 16, 20, 11)
];
vm.runInContext('refCache__ = { list: testList, byCode: Object.fromEntries(testList.map(r => [r.code, r])) };', ctx);

let passed = 0;
const test = (name, fn) => { fn(); passed++; process.stdout.write('✓ ' + name + '\n'); };
const ing = (name, list) => { const e = { name, ingredients: list.map(([ref, grams]) => ({ ref, grams })) }; return { res: ctx.applyIngredients_(e), why: e._ingWhy }; };
const names = text => plain(ctx.ingredientCandidates_(text, 50)).map(r => r.th);
const total = (ps, k) => Math.round(ps.reduce((a, x) => a + x[k], 0) * 10) / 10;

// ---------- 1) หอยจ๊อ ----------
test('หอยจ๊อ/ฮ่อยจ๊อ/หอยจ้อ ไส้ปู-หมู ใช้ได้ ไม่บังคับให้มีหอย', () => {
  ['หอยจ๊อ', 'ฮ่อยจ๊อทอด', 'หอยจ้อ'].forEach(n => assert.ok(ing(n, [['X4', 40], ['X6', 40], ['X7', 20]]).res, n));
});
test('หอยจ๊อที่คิดจากเนื้อหอย ถูกปฏิเสธ (ไม่ถูกจำเป็นเมนูบ้าน)', () => {
  const r = ing('หอยจ๊อ', [['X1', 80], ['X7', 20]]);
  assert.equal(r.res, null); assert.match(r.why, /หอยจ๊อไม่ใช่หอย/);
});
test('ซอสหอยนางรม/น้ำมันหอย/ปูอัด/กระเพาะปลา ไม่บังคับเนื้อสัตว์ตามคำ', () => {
  ['คะน้าน้ำมันหอย', 'ผัดผักซอสหอยนางรม', 'สลัดปูอัด', 'กระเพาะปลาน้ำแดง'].forEach(n => assert.ok(ing(n, [['X11', 100], ['X10', 10]]).res, n));
});
test('กันวัตถุดิบหลักหายยังทำงานกับเมนูจริง', () => {
  assert.match(ing('หอยแมลงภู่ผัดน้ำมันหอย', [['X11', 100], ['X10', 10]]).why, /หอย/);   // ซอสหอยไม่นับเป็นหอย
  assert.match(ing('ผัดปู', [['X11', 100]]).why, /ปู/);
  assert.match(ing('คะน้าหมูกรอบน้ำมันหอย', [['X11', 100], ['X10', 10]]).why, /หมู/);
  assert.ok(ing('หอยแมลงภู่อบ', [['X1', 100]]).res);
});
test('วัตถุดิบให้เลือกของหอยจ๊อ = ปู หมู ฟองเต้าหู้ แป้ง ไม่มีหอย', () => {
  const n = names('หอยจ๊อ 4 ลูก');
  ['ปูม้า', 'ปูทะเล, เนื้อ', 'หมู, สับ, ดิบ', 'ฟองเต้าหู้, แช่น้ำ', 'แป้งสาลี'].forEach(x => assert.ok(n.includes(x), x));
  assert.ok(!n.some(x => /^หอย|ดอง/.test(x)), n.join(' / '));
});
test('กินหอยจ๊อกับหอยแครง ยังเลือกหอยแครงได้ · ขนมจีบได้หมู กุ้ง แป้ง', () => {
  assert.ok(names('หอยจ๊อ กับ หอยแครงลวก').includes('หอยแครง, ดิบ'));
  const n = names('ขนมจีบ 4 ลูก');
  ['หมู, สับ, ดิบ', 'กุ้งกุลาดำ, เนื้อ, สด', 'แป้งสาลี'].forEach(x => assert.ok(n.includes(x), x));
});
test('พิมพ์ หอยจ๊อ เจอเมนูในตารางที่สะกด หอยจ้อ', () => {
  ['หอยจ๊อ 4 ลูก', 'ฮ่อยจ๊อ'].forEach(t => assert.ok(ctx.refCandidates_(t, 60).some(r => r.code === 'T900'), t));
  assert.ok(!ctx.refCandidates_('หอยแครงลวก', 60).some(r => r.code === 'T900'));
});

// ---------- 2) เพดานตามกรัม ----------
test('อ่านกรัมจากปริมาณ', () => {
  [['15 ก.', 15], ['1 ช้อนโต๊ะ (15 ก.)', 15], ['1/4 จาน (75 กรัม)', 75], ['1,200 ก.', 1200], ['30g', 30],
    ['1 กก.', 0], ['2 ก้อน', 0], ['2 ชิ้น (ชิ้นละ 30 ก.)', 0], ['2 x 30 ก.', 0], ['30 ก./ชิ้น', 0], ['1 ช้อนโต๊ะ', 0], ['', 0]]
    .forEach(([q, g]) => assert.equal(ctx.partGrams_(q), g, q));
});
test('น้ำมัน 15 ก. ไขมันไม่เกิน 15 ก. · ส่วนเกินไปหมู · ยอดรวมคงเดิม', () => {
  const o = { kcal: 420, protein: 21, carb: 10.5, fat: 31, parts: [
    { n: 'หมู', q: '100 ก.', k: 265, p: 20, c: 10, f: 15 }, { n: 'น้ำมันผัด', q: '15 ก.', k: 135, p: 0, c: 0, f: 15 }] };
  ctx.reconcileParts_(o, true);
  const oil = o.parts[1];
  assert.equal(oil.f, 15); assert.equal(oil.k, 135);
  assert.deepEqual([o.kcal, o.protein, o.carb, o.fat], [420, 21, 10.5, 31]);
  assert.deepEqual(['k', 'p', 'c', 'f'].map(k => total(o.parts, k)), [420, 21, 10.5, 31]);
});
test('ผลรวม p+c+f ของแต่ละส่วนไม่เกินกรัม แม้ต้องเกลี่ยหลายสารพร้อมกัน', () => {
  const o = { kcal: 600, protein: 30, carb: 60, fat: 30, parts: [
    { n: 'แป้งทอด', q: '20 ก.', k: 150, p: 5, c: 12, f: 8 }, { n: 'ไก่', q: '80 ก.', k: 150, p: 15, c: 1, f: 7 }, { n: 'ข้าว', q: '150 ก.', k: 180, p: 3, c: 40, f: 0 }] };
  ctx.reconcileParts_(o, true);
  o.parts.forEach((x, i) => { const g = [20, 80, 150][i]; assert.ok(x.p + x.c + x.f <= g + 1e-6, x.n); assert.ok(x.k <= g * 9, x.n); });
  [['p', 'protein'], ['c', 'carb'], ['f', 'fat'], ['k', 'kcal']].forEach(([k, K]) => assert.ok(Math.abs(total(o.parts, k) - { protein: 30, carb: 60, fat: 30, kcal: 600 }[K]) <= (k === 'k' ? 2 : 0.2), K));
});
test('ไม่เกินเพดาน หรืออ่านกรัมไม่ได้ = สเกลแบบเดิม · ไม่มีที่ว่างเลย = ตัด ไม่ติดลบ', () => {
  const a = { kcal: 200, protein: 10, carb: 20, fat: 8, parts: [{ n: 'ก', q: '1 ชิ้น', k: 50, p: 2.5, c: 5, f: 2 }, { n: 'ข', q: '1 ชิ้น', k: 50, p: 2.5, c: 5, f: 2 }] };
  ctx.reconcileParts_(a, true);
  assert.deepEqual(plain(a.parts.map(x => [x.k, x.p, x.c, x.f])), [[100, 5, 10, 4], [100, 5, 10, 4]]);
  const b = { kcal: 400, protein: 0, carb: 0, fat: 40, parts: [{ n: 'น้ำมัน', q: '10 ก.', k: 90, p: 0, c: 0, f: 10 }, { n: 'เนย', q: '10 ก.', k: 90, p: 0, c: 0, f: 10 }] };
  ctx.reconcileParts_(b, true);
  assert.deepEqual([b.fat, b.kcal], [20, 180]);
});

// ---------- 3) กินหลายคน + ชื่อแถวรวม ----------
test('พรอมต์: กฎกินหลายคนอยู่ต้นกติกา ครอบคลุมจานเส้น และไม่เหลือกฎเดิมซ้ำ', () => {
  const src = read('Coach.gs'), rules = src.slice(src.indexOf('กติกาการจด:'));
  const rule = rules.split(/\r?\n/).find(l => l.includes('กฎหลัก กินหลายคน'));
  assert.ok(rules.indexOf(rule) < rules.indexOf('- อาหาร: แยก'));
  ['กินกัน N คน', 'แบ่งกันกิน', 'จานกลาง', 'ผัดไทย', 'ก๋วยเตี๋ยว', 'ข้าวผัด', 'grams', '1/4 จาน'].forEach(w => assert.ok(rule.includes(w), w));
  assert.ok(!src.includes('ตักจากจานกลางหลายคนกิน'));
});
const food = (name, kcal, extra) => Object.assign({ kind: 'food', log_id: 'L' + (++id), date: '2026-12-20', time: '12:00', meal: 'lunch', name, qty: '1/4 จาน', kcal, protein: 1, carb: 2, fat: 3, note: '' }, extra);
test('รวมจาน: ชื่อ "ข้าว + กับ N อย่าง" ยอดรวมและรายการย่อยครบ', () => {
  const out = ctx.mergePlate_([food('ข้าวสวย', 100), food('ผัดไทย', 130), food('หอยจ๊อ', 80), food('คะน้าน้ำมันหอย', 40)]);
  assert.equal(out.length, 1); assert.equal(out[0].name, 'ข้าว + กับ 3 อย่าง'); assert.equal(out[0].kcal, 350);
  assert.equal(JSON.parse(out[0].parts).length, 4);
});
test('แถวรวมทั้งชื่อเดิมและชื่อใหม่ ไม่ถูกรวมซ้ำ', () => {
  ['ข้าวราดแกง', 'ข้าว + กับ 2 อย่าง'].forEach(n => {
    const out = ctx.mergePlate_([food(n, 500), food('ข้าวสวย', 100), food('ไข่เจียว', 130)]);
    assert.deepEqual(plain(out.map(e => e.name)), [n, 'ข้าวสวย', 'ไข่เจียว']);
  });
});

process.stdout.write(`\nAll ${passed} food-ai tests passed.\n`);
