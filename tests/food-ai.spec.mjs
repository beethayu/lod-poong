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
  Utilities: { getUuid: () => 'uuid-' + (++id), formatDate: (d, tz, f) => {
    const x = new Date(d.getTime() + 7 * 3600000).toISOString();
    return f === 'yyyy-MM-dd' ? x.slice(0, 10) : f === 'HH:mm' ? x.slice(11, 16) : x.slice(0, 10) + ' ' + x.slice(11, 19);
  } },
  Session: { getScriptTimeZone: () => 'Asia/Bangkok' }
});
fs.readdirSync(gas).filter(f => f.endsWith('.gs')).sort().forEach(f => vm.runInContext(read(f), ctx, { filename: f }));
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
  assert.equal(out.length, 1); assert.equal(out[0].name, 'ข้าว + ผัดไทย, หอยจ๊อ, คะน้าน้ำมันหอย'); assert.equal(out[0].qty, '1 จาน'); assert.equal(out[0].kcal, 350);
  assert.equal(JSON.parse(out[0].parts).length, 4);
});
test('แถวรวมทั้งชื่อเดิมและชื่อใหม่ ไม่ถูกรวมซ้ำ', () => {
  ['ข้าวราดแกง', 'ข้าว + กับ 2 อย่าง', 'ข้าว + ไข่พะโล้, พะแนงหมู'].forEach(n => {
    const out = ctx.mergePlate_([food(n, 500), food('ข้าวสวย', 100), food('ไข่เจียว', 130)]);
    assert.deepEqual(plain(out.map(e => e.name)), [n, 'ข้าวสวย', 'ไข่เจียว']);
  });
});

test('รวมจาน: หมูปิ้ง 5 ไม้ แยกแถว · ไข่พะโล้กับพะแนงรวมกับข้าว', () => {
  const out = ctx.mergePlate_([food('หมูปิ้ง', 300, { qty: '5 ไม้' }), food('ข้าวสวย', 100, { qty: '1 จาน' }), food('ไข่พะโล้', 80, { qty: '1 ฟอง' }), food('พะแนงหมู', 200, { qty: '2 ทัพพี' })]);
  assert.deepEqual(plain(out.map(e => [e.name, e.qty, e.kcal])), [['หมูปิ้ง', '5 ไม้', 300], ['ข้าว + ไข่พะโล้, พะแนงหมู', '1 จาน', 380]]);
});
test('รวมจาน: ของแยกชิ้น/ภาชนะ ผลไม้ ขนม เครื่องดื่ม ไม่ถูกดูด · กับข้าวเหลืออย่างเดียว = ไม่รวม', () => {
  const apart = [['หมูปิ้ง', '1'], ['ไก่เสียบไม้', '1'], ['แกงถุง', '1 ถุง'], ['ซุป', '1 กล่อง'], ['กล้วยน้ำว้า', '1 ลูก'], ['ส้ม', '1 ลูก'], ['ขนมชั้น', '1 ชิ้น'], ['บัวลอย', '1 ถ้วย'], ['ลาเต้', '1'], ['ชาเย็น', '1']];
  apart.forEach(([n, qty]) => {
    const out = ctx.mergePlate_([food('ข้าวสวย', 100), food('ไข่เจียว', 130), food(n, 90, { qty })]);
    assert.equal(out.length, 3, n);
  });
  ['ส้มตำ', 'ขนมจีน', 'ฟักทองผัดไข่', 'มะม่วงยำ'].forEach(n => assert.equal(ctx.mergePlate_([food('ข้าวสวย', 100), food('ไข่เจียว', 130), food(n, 90, { qty: '1 ช้อน' })]).length, 1, n));
});
test('ชื่อแถวรวม: เกิน 3 อย่าง = 3 ชื่อ + อีก N · ชื่อยาวไม่ถูกตัดกลางคำ', () => {
  assert.equal(ctx.plateName_(['ก', 'ข', 'ค', 'ง', 'จ']), 'ข้าว + ก, ข, ค และอีก 2 อย่าง');
  const long = ['แกง'.repeat(18), 'ผัด'.repeat(18), 'ต้ม'.repeat(18)];
  assert.equal(ctx.plateName_(long), 'ข้าว + ' + long[0] + ' และอีก 2 อย่าง');
  assert.equal(ctx.plateName_(['ก'.repeat(130), 'ข']), 'ข้าว + กับ 2 อย่าง');
});

// ---------- 4) ทางลัดไม่ถาม AI ----------
// ค่าทั้งหมดเป็นค่าสมมติ
const home = Object.assign(row('BAN1', 'HOME', 'ต้มจืดสมมติ', 40, 4, 2, 2), { recipe: 'X6:100 X11:50 (รวม 300 ก.)' });
const extra = [home,
  Object.assign(row('Y1', 'H', 'ไข่ต้มสมมติ', 150, 12, 10, 1), { alias: 'ไข่ต้ม' }),
  Object.assign(row('Y2', 'A', 'ข้าวเจ้า, หุงสุก', 130, 2, 0, 28), { alias: 'ข้าวสวย' }),
  Object.assign(row('Y3', 'T', 'ก๋วยจั๊บหนึ่ง', 90, 5, 3, 9), { alias: 'ก๋วยจั๊บ' }),
  Object.assign(row('Y4', 'T', 'ก๋วยจั๊บสอง', 95, 5, 3, 9), { alias: 'ก๋วยจั๊บ' }),
  Object.assign(row('Y5', 'G', 'ปลาสมมติ, สด', 90, 18, 2, 0), { alias: 'ปลาสมมติ' }),
  row('Y6', 'T', 'โจ๊กสมมติ', 60, 3, 2, 8)];
const prd = (code, name, o) => Object.assign({ code, name, brand: '', barcode: '', serving_g: '', kcal: 10, protein: 1, fat: 0, carb: 1, per: 'serving' }, o);
ctx.testExtra = extra;
ctx.testProds = [prd('PRD1', 'กาแฟดำ'), prd('PRD2', 'นมสมมติ', { per: '100g', serving_g: 200, kcal: 50 }), prd('PRD3', 'โจ๊กสมมติ', { kcal: 120 }), prd('PRD4', 'บาร์สมมติ', { brand: 'ยี่ห้อเอ', serving_g: 40, kcal: 160 })];
vm.runInContext(`testList = testList.concat(testExtra);
  refCache__ = { list: testList, byCode: Object.fromEntries(testList.map(r => [r.code, r])) };
  prodCache__ = { list: testProds, byCode: Object.fromEntries(testProds.map(p => [p.code, p])), byBar: {} };`, ctx);
ctx.foodUnits_ = () => [{ unit: 'ฟอง', grams: 50, applies: 'ไข่' }, { unit: 'ทัพพี', grams: 60, applies: 'ข้าวสวย ข้าวกล้อง' }];
const fast = (t, chat) => { const e = ctx.fastFood_(t, chat || []); return e && plain(e); };
const pick = (t, keys) => { const e = fast(t); assert.ok(e, t); return keys.map(k => e[k]); };

test('ทางลัด: ของประจำ > เมนูบ้าน > ตาราง · กรัมรู้แน่', () => {
  assert.deepEqual(pick('กาแฟดำ 1 แก้ว', ['product', 'servings', 'qty']), ['PRD1', 1, '1 แก้ว']);
  assert.deepEqual(pick('ดื่มกาแฟดำ มื้อเช้า', ['product', 'meal']), ['PRD1', 'breakfast']);
  assert.deepEqual(pick('นมสมมติ 1 กล่อง', ['product', 'grams']), ['PRD2', 200]);
  assert.deepEqual(pick('นมสมมติ 150 กรัม', ['product', 'grams']), ['PRD2', 150]);
  assert.deepEqual(pick('ยี่ห้อเอ บาร์สมมติ 2 ซอง', ['product', 'servings']), ['PRD4', 2]);
  assert.deepEqual(pick('โจ๊กสมมติ', ['product', 'ref']), ['PRD3', undefined]);
  assert.deepEqual(pick('ต้มจืดสมมติ', ['ref', 'grams', 'qty']), ['BAN1', 300, '1 จาน (300 ก.)']);
  assert.deepEqual(pick('กินต้มจืดสมมติ 2 ชาม มื้อเย็น', ['ref', 'grams', 'meal']), ['BAN1', 600, 'dinner']);
  assert.deepEqual(pick('ไข่ต้ม ๒ ฟอง', ['ref', 'grams', 'qty']), ['Y1', 100, '2 ฟอง (100 ก.)']);
  assert.deepEqual(pick('ข้าวสวย 1.5 ทัพพี มื้อเที่ยง', ['ref', 'grams', 'meal']), ['Y2', 90, 'lunch']);
  assert.deepEqual(pick('ข้าวสวย 120 ก.', ['ref', 'grams', 'qty']), ['Y2', 120, '120 ก.']);
});
test('ทางลัด: ไม่ตรงทั้งชื่อ กำกวม ของดิบ ไม่รู้กรัม หรือมีคำเหลือ = null', () => {
  ['ไข่ต้มยางมะตูม 1 ฟอง', 'ไข่ 2 ฟอง', 'ก๋วยจั๊บ 100 ก.', 'ปลาสมมติ 100 ก.', 'หมู, สับ, ดิบ 100 ก.',
    'ไข่ต้ม', 'ไข่ต้ม 1 จาน', 'ข้าวสวย 1 ฟอง', 'ต้มจืดสมมติ 1 ทัพพี', 'กาแฟดำ 1 ชิ้น', 'กาแฟดำ 200 ก.', 'บาร์สมมติ 50 ก.',
    'กาแฟดำ 1 แก้ว ครับ', 'กาแฟดำ ตอนเช้า', 'กาแฟดำ 0 แก้ว', 'กาแฟดำ 30 แก้ว', 'ข้าวสวย 4000 ก.'].forEach(t => assert.equal(fast(t), null, t));
});
test('ทางลัด: คำถาม แก้/ลบ หลายเมนู แบ่งกิน วันเวลา น้ำเปล่า ออกกำลัง = null', () => {
  ['กาแฟดำกี่แคล', 'กาแฟดำได้ไหม', 'กาแฟดำ?', 'แก้ กาแฟดำ 2 แก้ว', 'ลบกาแฟดำ', 'ผิด กาแฟดำ', 'ไม่ใช่ กาแฟดำ',
    'กาแฟดำ + ไข่ต้ม 1 ฟอง', 'กาแฟดำ, โจ๊กสมมติ', 'กาแฟดำและโจ๊กสมมติ', 'โจ๊กสมมติกับกาแฟดำ', 'กาแฟดำ\nโจ๊กสมมติ',
    'กินกัน 4 คน โจ๊กสมมติ', 'แบ่งโจ๊กสมมติ', 'ข้าวสวยครึ่งทัพพี', 'เมื่อวาน กาแฟดำ', 'กาแฟดำ 08:30', 'กาแฟดำ 8 โมง', 'กาแฟดำ วันที่ 3',
    'น้ำเปล่า 1 แก้ว', 'น้ำ 500', 'วิ่ง 30 นาที', 'น้ำหนัก 90'].forEach(t => assert.equal(fast(t), null, t));
});
test('ทางลัด: โค้ชเพิ่งถามกลับ (❓) = null · ถ้า undone แล้วใช้ได้', () => {
  const q = undone => [{ role: 'model', text: 'จดแล้ว\n\n❓ กี่ชิ้น', undone }];
  assert.equal(fast('กาแฟดำ', q('')), null);
  assert.ok(fast('กาแฟดำ', q(true)));
});

// ---------- 5) coachSend จริง (ชีตจำลอง) ----------
const db = { Log: [], Chat: [], Daily: [], Sets: [] };
const sheetOf = def => db[def.name] || (db[def.name] = []);
let gemini = 0, off = 0, prompt = '';
ctx.rows_ = def => sheetOf(def).map(r => Object.assign({}, r));
ctx.appendMany_ = (def, list) => { sheetOf(def).push(...plain(list)); };
ctx.hasSheet_ = () => true;
ctx.settings_ = () => Object.assign(plain(vm.runInContext('DEFAULT_SET_', ctx)), { plan: { days: [{ name: 'บนสมมติ', items: [{ name: 'ท่าสมมติ', sets: 3, lo: 8, hi: 12 }] }] }, equip: ['db'] });
ctx.LockService = { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) };
ctx.geminiCall_ = parts => { gemini++; prompt = parts[0].text; return JSON.stringify({ reply: 'จดแล้ว', entries: [] }); };
ctx.prefetchOff_ = () => { off++; };

test('coachSend ทางลัด: ไม่เรียก Gemini/เน็ต บันทึก 1 แถว ส่งซ้ำไม่เบิ้ล', () => {
  const r = ctx.coachSend('กาแฟดำ 1 แก้ว', []);
  assert.deepEqual([gemini, off, r.sent.model, r.sent.ms.ai, r.sent.entries], [0, 0, 'fast', 0, 1]);
  assert.equal(db.Log.length, 1); assert.equal(db.Log[0].kcal, 10); assert.match(db.Log[0].note, /ของประจำ PRD1/);
  assert.equal(db.Chat.length, 2); assert.match(db.Chat[1].text, /ของประจำ PRD1/); assert.match(db.Chat[1].text, /วันนี้กินแล้ว 10 แคล/);
  const again = ctx.coachSend('กาแฟดำ 1 แก้ว', []);
  assert.deepEqual([again.sent.dup, db.Log.length, gemini], [true, 1, 0]);
});
test('coachSend ทางลัดจากตาราง: แคลคิดตามกรัม', () => {
  const r = ctx.coachSend('ไข่ต้ม 2 ฟอง', []);
  assert.deepEqual(plain([r.sent.model, r.logAdd[0].kcal, r.logAdd[0].qty, gemini]), ['fast', 150, '2 ฟอง (100 ก.)', 0]);
});
test('coachSend: ไม่เข้าทางลัด หรือ fastFood_ พัง = ไป Gemini', () => {
  ctx.coachSend('กินข้าวมันไก่สมมติ 1 จาน', []);
  assert.equal(gemini, 1);
  const keep = ctx.fastFood_;
  ctx.fastFood_ = () => { throw new Error('boom'); };
  const r = ctx.coachSend('โจ๊กสมมติ', []);
  ctx.fastFood_ = keep;
  assert.equal(gemini, 2); assert.notEqual(r.sent.model, 'fast');
});

// ---------- 6) บริบทย่อตอนจดอาหาร ----------
test('foodOnly: เฉพาะข้อความจดอาหารล้วน', () => {
  ['กินข้าวมันไก่ 1 จาน', 'หมูปิ้ง 5 ไม้', 'มื้อเช้า โจ๊ก'].forEach(t => assert.ok(ctx.foodOnly_(t), t));
  ['', 'สวัสดี', 'กินอะไรดี', 'กินแล้วเวทได้ไหม', 'กินข้าว 1 จาน แล้วปวดท้อง', 'นอน 5 ชม. กิน กาแฟ', 'น้ำหนัก 90 กก.', 'ชั่งได้ 90 โล กินข้าว'].forEach(t => assert.ok(!ctx.foodOnly_(t), t));
});
test('foodOnly: ค่าที่คืนเท่าเดิมทุกตัว ตัดแค่บรรทัดฝึก/นอน', () => {
  const today = ctx.today_(), s = ctx.settings_();
  db.Daily.push({ date: today, steps: 3000, sleep_min: 300, sleep_from: '01:00', sleep_to: '06:00' });
  db.Sets.push({ date: today, session_id: 'S1', ex_name: 'ท่าสมมติ', reps: 10, kg: 5, feel: '' });
  const q = { th: 'คำคมสมมติ' };
  const full = plain(ctx.coachContext_(s, db.Log, today, q, { compact: true }));
  const slim = plain(ctx.coachContext_(s, db.Log, today, q, { compact: true, foodOnly: true }));
  const { text: a, ...va } = full, { text: b, ...vb } = slim;
  assert.deepEqual(vb, va);
  [/อุปกรณ์:/, /แผนวัน/, /ฝึก \d{4}/, /การนอน/, /คำคม/, /ชวนเดิน/].forEach(re => { assert.match(a, re); assert.doesNotMatch(b, re); });
  [/โปรไฟล์:/, /เป้าต่อวัน:/, /วันนี้กินแล้ว/, /รายการวันนี้:/].forEach(re => assert.match(b, re));
});

// ---------- 7) กันแคลเพี้ยน ----------
// รหัสและค่าทั้งหมดเป็นค่าสมมติ
const guardRows = [
  row('Z1', 'A', 'วุ้นเส้น, แห้ง', 350, 1, 0, 86), row('Z2', 'A', 'บะหมี่สมมติ, แห้ง', 360, 10, 2, 72),
  row('Z3', 'N', 'ซุปผงสมมติ', 320, 10, 8, 50), row('Z4', 'N', 'ผงปรุงสมมติ', 310, 8, 6, 55),
  row('Z5', 'B', 'ถั่วสมมติ, คั่ว', 560, 25, 45, 20), row('Z6', 'J', 'ขนมสมมติ, อบกรอบ', 450, 6, 20, 62),
  row('Z7', 'T', 'บะหมี่น้ำสมมติ', 140, 7, 5, 17), row('Z8', 'F', 'เนื้อสมมติ, สุก', 100, 20, 2, 0),
  row('Z9', 'T', 'เมนูตารางสมมติ', 120, 6, 4, 14)];
ctx.guardRows = guardRows;
vm.runInContext('guardRows.forEach(r => { testList.push(r); refCache__.byCode[r.code] = r; });', ctx);
const guard = (name, list, extra) => { const e = Object.assign({ name, ingredients: list.map(([ref, grams]) => ({ ref, grams })) }, extra); return { res: ctx.applyIngredients_(e), why: e._ingWhy, e }; };

test('ของแห้ง: เส้นแห้ง 120 ก. ถูกปฏิเสธ · น้ำหนักแห้งปกติผ่าน · พิเศษ/2 ซอง ได้ถึง 140', () => {
  ['Z1', 'Z2'].forEach(c => {
    const bad = guard('เมนูเส้นสมมติ', [[c, 120]]);
    assert.equal(bad.res, null); assert.match(bad.why, /อาจใส่น้ำหนักสุก/);
    assert.ok(guard('เมนูเส้นสมมติ', [[c, 55]]).res);
    assert.ok(guard('เมนูเส้นสมมติ', [[c, 95]]).res); assert.equal(guard('เมนูเส้นสมมติ', [[c, 96]]).res, null);
  });
  assert.ok(guard('เส้นสมมติพิเศษ', [['Z2', 140]]).res);
  assert.ok(guard('เส้นสมมติ', [['Z2', 120]], { qty: '2 ซอง' }).res);
  assert.equal(guard('เส้นสมมติ', [['Z2', 141]], { qty: '2 ซอง' }).res, null);
  ['1/2 ซอง', '12 ห่อ'].forEach(q => assert.equal(guard('เส้นสมมติ', [['Z2', 120]], { qty: q }).res, null, q));
});
test('ซุปผง/ผงปรุงเกิน 25 ก. ถูกข้าม · ไม่เกิน 25 ก. นับตามปกติ', () => {
  ['Z3', 'Z4'].forEach(c => {
    const big = guard('ต้มสมมติ', [['Z8', 100], [c, 50]]);
    assert.equal(big.res.kcal, 100); assert.ok(!big.res.recipe.includes(c));
    assert.ok(guard('ต้มสมมติ', [['Z8', 100], [c, 5]]).res.recipe.includes(c + ':5'));
  });
});
test('ถั่ว/ขนม 120 ก. ไม่โดนเพดาน 95 · เกิน 150 ก. ยังไม่ผ่าน', () => {
  ['Z5', 'Z6'].forEach(c => { assert.ok(guard('ของว่างสมมติ', [[c, 120]]).res, c); assert.equal(guard('ของว่างสมมติ', [[c, 151]]).res, null, c); });
});
test('สูตรวัตถุดิบ: สูงกว่า AI เกิน 1.45 เท่าและ ≥ 120 ไม่ใช้ · ต่างน้อยหรือ AI สูงกว่ายังใช้', () => {
  const run = (grams, kcal) => guard('เนื้อสมมติ', [['Z8', grams]], { kcal }).res;
  assert.equal(run(450, 300), null);      // 450 vs 300 = 1.5 เท่า ต่าง 150
  assert.ok(run(400, 300));               // 1.33 เท่า
  assert.ok(run(200, 100) && run(150, 90));   // ต่าง < 120 (ไม่เกิน 2 เท่า)
  assert.equal(run(110, 50), null);       // เกิน 2 เท่าแบบเดิม
  assert.ok(run(420, 693));               // AI สูงกว่า 1.65 เท่า ใช้สูตร
  assert.equal(run(300, 700), null);
});
test('ตาราง: น้ำหนักรวมน้ำซุปทำให้สูงกว่า AI เกิน 1.5 เท่า ไม่ใช้ · AI สูงกว่าใช้ตาราง', () => {
  const run = (ref, grams, kcal) => { const e = { name: 'บะหมี่สมมติ', ref, grams, kcal }; return { src: ctx.applyRef_(e), e }; };
  const bad = run('Z7', 450, 400);   // 630 vs 400
  assert.match(bad.src, /^AI ประมาณ/); assert.equal(bad.e.kcal, 400);
  assert.equal(run('Z7', 300, 400).e.kcal, 420);
  assert.equal(run('Z7', 300, 693).e.kcal, 420);   // AI เดาสูง 693 ตารางได้ 420
  assert.equal(run('Z7', 250, 220).e.kcal, 350);   // ต่าง 130 ยังไม่ถึง 150
  assert.match(run('Z7', 250, 150).src, /^AI ประมาณ/);   // เกิน 2 เท่าแบบเดิม
});
test('เมนูประจำบ้านเดิมที่มีเส้นแห้ง 120 ก. หรือซุปผง ยังแตกส่วนประกอบได้', () => {
  ctx.oldHome = Object.assign(row('BAN9', 'HOME', 'เมนูเก่าสมมติ', 150, 5, 2, 25), { recipe: 'Z2:120 Z3:40 Z8:80 (รวม 400 ก.)' });
  vm.runInContext('refCache__.byCode.BAN9 = oldHome;', ctx);
  assert.deepEqual(plain(ctx.houseParts_('BAN9', 400).map(p => p.q)), ['120 ก.', '40 ก.', '80 ก.']);
});
const ps = (a, b) => [{ n: 'ก', q: '1 ส่วน', k: a, p: 10, c: 20, f: 10 }, { n: 'ข', q: '1 ส่วน', k: b, p: 10, c: 20, f: 10 }];
test('ค่า AI: parts รวมต่างเกิน 15% สเกลเข้าหายอดรายการ ทั้งบวมและขาด', () => {
  [[400, 300, 200], [600, 200, 200]].forEach(([kcal, a, b]) => {
    const o = { kcal, protein: 20, carb: 40, fat: 20, parts: ps(a, b) };
    ctx.reconcileParts_(o, false);
    assert.equal(o.kcal, kcal); assert.equal(total(o.parts, 'k'), kcal); assert.equal(total(o.parts, 'c'), 40);
  });
});
test('ค่า AI: ต่างไม่เกิน 15% ใช้ผลรวม parts เหมือนเดิม', () => {
  const o = { kcal: 400, protein: 30, carb: 50, fat: 25, parts: ps(220, 220) };
  ctx.reconcileParts_(o, false);
  assert.deepEqual([o.kcal, o.protein, o.carb, o.fat], [440, 20, 40, 20]);
});
test('ข้าวหาย: เตือนเมนูจานข้าวคาร์บ < 25 · ไม่เตือนมั่ว', () => {
  const miss = (name, carb, grams, extra, text) => ctx.riceMissing_(Object.assign({ name, carb, grams }, extra), text || name);
  ['ข้าวราดพริกแกงหมู', 'ข้าวผัดสมมติ', 'ข้าวมันไก่', 'ข้าวหมูแดง', 'กะเพราหมูราดข้าว'].forEach(n => assert.ok(miss(n, 14, 250), n));
  assert.ok(miss('ข้าวราดแกง', 14, 0));
  assert.ok(!miss('ข้าวราดแกง', 60, 350));
  ['ข้าวสวย', 'ข้าวโพดผัดเนย', 'ข้าวเกรียบกุ้ง', 'ข้าวต้มปลา', 'ผัดกะเพราหมู'].forEach(n => assert.ok(!miss(n, 10, 200), n));
  assert.ok(!miss('ข้าวมันไก่', 5, 200, {}, 'ข้าวมันไก่ ไม่เอาข้าว'));
  assert.ok(!miss('ข้าวหมูแดง (ไม่กินข้าว)', 8, 150));
  assert.ok(!miss('ข้าวผัดสมมติ', 18, 75));   // กินน้อยจริง
  assert.ok(miss('ข้าวผัดสมมติ', 8, 120));    // กรัมน้อยแต่แทบไม่มีคาร์บ
});
const say = (text, entries) => { ctx.geminiCall_ = parts => { prompt = parts[0].text; return JSON.stringify({ reply: 'จดแล้ว', entries }); }; return ctx.coachSend(text, []); };
const meal = (name, extra) => Object.assign({ kind: 'food', date: ctx.today_(), meal: 'lunch', name, qty: '1 จาน', grams: 300, ref: '', kcal: 500, protein: 20, carb: 14, fat: 30, conf: 'high' }, extra);
test('coachSend ข้าวหาย: ขึ้นทั้งหมายเหตุและคำตอบ conf low ตัวเลขเดิม · มีข้าวสวยแยก = ไม่เตือน', () => {
  const r = say('กินข้าวราดพริกสมมติ 1 จาน', [meal('ข้าวราดพริกสมมติ', { note: 'ก'.repeat(400) })]);
  assert.match(r.logAdd[0].note, /^⚠️ อาจไม่ได้นับข้าว/); assert.equal(r.logAdd[0].note.length, 300);
  assert.deepEqual([r.logAdd[0].kcal, r.logAdd[0].carb], [500, 14]);
  assert.match(r.chat[1].text, /ข้าวราดพริกสมมติ.*⚠️ อาจไม่ได้นับข้าว/);
  const low = say('กินข้าวหมูแดงสมมติ 1 จาน', [meal('ข้าวหมูแดงสมมติ')]);
  assert.match(low.logAdd[0].note, /ปริมาณไม่แน่ใจ/);
  const ok = say('กินข้าวผัดสมมติกับข้าวสวย', [meal('ข้าวผัดสมมติ', { meal: 'dinner' }), meal('ข้าวสวย', { meal: 'dinner', carb: 56, kcal: 260, fat: 0 })]);
  ok.logAdd.forEach(e => assert.doesNotMatch(e.note, /ไม่ได้นับข้าว/));
});
test('coachSend: บอกที่มาแม้มี parts · ไม่จำเมนูบ้านเอง · เมนูเดิมไม่ถูกแตะ', () => {
  db.HouseMenu = [{ code: 'BAN1', th: 'เมนูเดิมสมมติ', kcal: 100 }];
  const keep = plain(db.HouseMenu);
  const r = say('กินเมนูใหม่สมมติ และเมนูตารางสมมติ', [
    meal('เมนูใหม่สมมติ', { kcal: 300, carb: 0, grams: 300, ingredients: [{ ref: 'Z8', grams: 200 }, { ref: 'Z9', grams: 100 }] }),
    meal('เมนูตารางสมมติ', { meal: 'dinner', ref: 'Z9', grams: 300, kcal: 360, carb: 42, parts: ps(180, 180) })]);
  assert.equal(r.logAdd.length, 2); assert.deepEqual(plain(db.HouseMenu), keep);
  r.logAdd.forEach(e => assert.doesNotMatch(e.note, /บันทึกเป็นเมนูประจำบ้าน/));
  assert.match(r.chat[1].text, /\(บวกจากวัตถุดิบ · แตะดูรายละเอียด\)/); assert.match(r.chat[1].text, /\(ตาราง Z9 · แตะดูรายละเอียด\)/);
});
test('estimateFood: คำเตือนข้าวหายไม่โดนตัด · ชื่อ "พิเศษ" ใช้กับเพดานของแห้ง', () => {
  const est = (name, d) => { ctx.geminiCall_ = parts => { prompt = parts[0].text; return JSON.stringify(d); }; return ctx.estimateFood(name, ''); };
  const r = est('ข้าวราดพริกสมมติ', { qty: '1 จาน', grams: 300, kcal: 500, carb: 14, note: 'ก'.repeat(200) });
  assert.match(r.note, /^⚠️ อาจไม่ได้นับข้าว/); assert.ok(r.note.length <= 120);
  assert.deepEqual([r.conf, r.kcal, r.carb, r.qty], ['low', 500, 14, '1 จาน']);
  assert.ok(prompt.includes('น้ำซุปแยก') && prompt.includes('ห้ามใส่น้ำหนักตอนต้มสุก') && prompt.includes('(ของแห้ง)'));
  assert.equal(est('เส้นสมมติพิเศษ', { grams: 140, ingredients: [{ ref: 'Z2', grams: 130 }] }).kcal, 468);
});

process.stdout.write(`\nAll ${passed} food-ai tests passed.\n`);
