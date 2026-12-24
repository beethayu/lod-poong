// ===== ตารางอาหารอ้างอิง (Thai FCD + หน่วยตวงไทย) =====
// ข้อมูลเก็บในชีตส่วนตัว "FoodRef" ไม่เก็บใน GitHub (repo สาธารณะ · Thai FCD ใช้ได้ฟรีแบบไม่ใช่เชิงพาณิชย์ แต่ห้ามเผยแพร่ซ้ำ)
// แหล่ง: Institute of Nutrition, Mahidol University (2025). Thai Food Composition Database, Online version 3, August 2025.
// หลักการ: AI บอก "เมนูอะไร (ref) + กี่กรัม" → ระบบคิดแคล/สารอาหารจากตาราง (ค่าต่อ 100 ก.) เอง · ไม่มีในตาราง = ใช้ค่าที่ AI ประมาณ
// โหลดข้อมูลเข้าชีตด้วย saveFoodRef (Lead-Claude เรียกผ่าน API ด้วยรหัสแอป)

const REF_ = { name: 'FoodRef', head: ['code', 'group', 'th', 'en', 'kcal', 'protein', 'fat', 'carb', 'fibre', 'sugar', 'sodium', 'alias', 'source'] };
const UNIT_ = { name: 'FoodUnits', head: ['unit', 'grams', 'applies', 'source'] };
// เมนูประจำบ้าน: ค่าต่อ 100 ก. ที่คิดจากวัตถุดิบ Thai FCD (recipe = สูตรที่ใช้คิด แก้ในชีตได้) · รหัส BAN1, BAN2, …
const HOME_ = { name: 'HouseMenu', head: ['code', 'group', 'th', 'en', 'kcal', 'protein', 'fat', 'carb', 'fibre', 'sugar', 'sodium', 'alias', 'source', 'recipe', 'updated'] };
const OIL_REF_ = ['K34', 'K41'];
const STAPLE_RE_ = [/^แป้งมันสำปะหลัง/, /^แป้งข้าวโพด/, /^น้ำตาลทราย/, /^ซีอิ๊วขาว/, /^ซีอิ๊วดำ/, /^ซอสหอยนางรม|^น้ำมันหอย/, /^น้ำปลา/, /^คะน้า/, /^ผักกาดขาว/, /^กะหล่ำปลี/];   // น้ำมันปาล์มโอเลอิน / น้ำมันถั่วเหลือง (ค่าต่อ 100 ก.) — น้ำมันผัด/ทอดใช้รหัสนี้

// หอยจ๊อ = ไส้ปู/หมูห่อฟองเต้าหู้ ไม่ใช่หอย (สะกดได้หลายแบบ · ตาราง Thai FCD เขียน "หอยจ้อ")
const HOYJO_RE_ = /[หฮ][่้]?อยจ[๊้]?อ/;
// คำที่มีชื่อสัตว์แต่ไม่ใช่เนื้อสัตว์ชนิดนั้น → ตัดออกก่อนเช็กวัตถุดิบหลัก
const FAKE_MEAT_RE_ = new RegExp(HOYJO_RE_.source + '|ซอสหอยนางรม|น้ำมันหอย|ปูอัด|กระเพาะปลา', 'g');
// เมนูที่ชื่อไม่บอกไส้ → วัตถุดิบที่ต้องมีให้ AI เลือกเสมอ (เทียบกับชื่อเต็มในตาราง)
const FILLING_HINTS_ = [
  { menu: HOYJO_RE_, need: [/^ปูม้า/, /^ปูทะเล/, /^หมู,\s*สับ/, /^หมู,\s*เนื้อ/, /^ฟองเต้าหู้/, /^แป้งสาลี/] },
  { menu: /ขนมจีบ/, need: [/^หมู,\s*สับ/, /^หมู,\s*เนื้อ/, /^กุ้ง(กุลาดำ|แชบ๊วย)/, /^แป้งสาลี/] }
];

// ของแห้ง (≥ 300 แคล/100 ก. ไม่ใช่น้ำมัน และชื่อเต็มในตารางเข้าคำนี้) → กัน AI ใส่น้ำหนักตอนต้มสุก
const DRY_RE_ = /เส้น|บะหมี่|วุ้นเส้น|มาม่า|กึ่งสำเร็จรูป|แป้ง|ผง|แห้ง/;
const BIG_QTY_RE_ = /พิเศษ|(^|[^\d.\/])2\s*(ซอง|ก้อน|ห่อ)/;
function dryRef_(r) { return num_(r.kcal) >= 300 && r.group !== 'K' && DRY_RE_.test(String(r.th || '')); }
// ปิดการจำเมนูบ้านอัตโนมัติ (สูตรที่ AI แตกผิดครั้งเดียวจะถูกใช้ต่อทุกครั้ง) · โหลดสูตรที่ตรวจแล้วด้วย saveHouseMenu
const AUTO_SAVE_HOUSE_ = false;

// เมนูจานข้าวที่คาร์บต่ำผิดปกติ = อาจไม่ได้นับข้าว (เตือนอย่างเดียว ไม่แก้ตัวเลข)
const RICE_WARN_ = '⚠️ อาจไม่ได้นับข้าว';
const RICE_DISH_RE_ = /ข้าว(ราด|ผัด|มัน(?!ฝรั่ง|สำปะหลัง|เทศ|แกว)|หมู|หน้า|คลุก|กะเพรา|กระเพรา|ขาหมู|แกง|ไข่|อบ|ไก่|เป็ด|เนื้อ|กุ้ง|ปลา|หมก)|ราดข้าว/;
const NO_RICE_RE_ = /(ไม่(ได้)?(เอา|ใส่|กิน|ทาน|รับ|มี)?|งด|เว้น)\s*ข้าว(?!โพด|เกรียบ)/;
function riceMissing_(e, text) {
  const name = String(e.name || '').trim();
  if (!RICE_DISH_RE_.test(name) || NO_RICE_RE_.test([name, e.qty, e.note, text].join(' '))) return false;
  const c = num_(e.carb), g = num_(e.grams);
  if (c >= 25) return false;
  return !(g > 0 && c >= g * 0.15);   // กินน้อยจริง: กรัมน้อยและสัดส่วนคาร์บยังเป็นจานมีข้าว
}

var refCache__ = null;
function foodRef_() {
  if (refCache__) return refCache__;
  // kcal ต้องเป็นตัวเลขจริง ("-" / "ND" / ว่าง = ตัดทิ้ง ไม่ให้กลายเป็น 0 แคล)
  const ok = r => r.code && String(r.kcal).trim() !== '' && isFinite(numStr_(r.kcal)) && num_(r.kcal) >= 0;
  const list = (ss_().getSheetByName(REF_.name) ? rows_(REF_).filter(ok) : [])
    .concat(ss_().getSheetByName(HOME_.name) ? rows_(HOME_).filter(ok).map(r => Object.assign(r, { group: 'HOME' })) : []);
  const byCode = {}; list.forEach(r => byCode[String(r.code).toUpperCase()] = r);
  return (refCache__ = { list: list, byCode: byCode });
}
function foodUnits_() {
  return ss_().getSheetByName(UNIT_.name) ? rows_(UNIT_).filter(u => u.unit && num_(u.grams) > 0) : [];
}

// เขียนทับทั้งตาราง (ref = [{code, group, th, en, kcal, protein, fat, carb, fibre, sugar, sodium, alias, source}], units = [{unit, grams, applies, source}])
function saveFoodRef(ref, units) {
  return withLock_(() => {
    const put = (def, list) => {
      if (!Array.isArray(list)) return 0;
      const sh = sheet_(def);
      // ล้างค่า ไม่ลบแถว (ลบทุกแถวที่ไม่ตรึงจะ error "Cannot delete all non-frozen rows" ตอนอัปเดตรอบสอง)
      if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, Math.max(1, sh.getLastColumn())).clearContent();
      const clean = list.filter(o => o && (o.code || o.unit)).map(o => {
        const x = {}; def.head.forEach(h => x[h] = o[h] == null ? '' : String(o[h]).slice(0, 200)); return x;
      });
      appendMany_(def, clean);
      return clean.length;
    };
    const n = put(REF_, ref), u = put(UNIT_, units);
    refCache__ = null;
    return { ref: n, units: u };
  });
}

// ตัดคำแบบหยาบ: ชุดตัวอักษร 3 ตัวติดกัน (ภาษาไทยไม่มีเว้นวรรค) ใช้หาเมนูที่น่าจะตรงกับข้อความ
function tri_(s) {
  s = String(s || '').toLowerCase().replace(/[\s,()\/\-.]+/g, '');
  const o = {}; for (let i = 0; i + 3 <= s.length; i++) o[s.substr(i, 3)] = 1; return o;
}
function refName_(r) { return String(r.th || '').split(',')[0].trim(); }

// เลือกเมนูในตารางที่น่าจะเกี่ยวกับข้อความ (สูงสุด n) · ไม่มีข้อความ (ส่งรูปอย่างเดียว) = อาหารปรุงสำเร็จ (หมวด T) ทั้งหมดแบบชื่อสั้น
function refCandidates_(text, n) {
  const ref = foodRef_().list;
  if (!ref.length) return [];
  const t = tri_(text);
  const keys = Object.keys(t);
  if (!keys.length) return ref.filter(r => r.group === 'T' || r.group === 'HOME' || riceRef_(r));
  const scored = ref.map(r => {
    const names = [r.th].concat(String(r.alias || '').split('|'));
    let best = 0;
    names.forEach(nm => {
      const a = tri_(nm), ak = Object.keys(a); if (!ak.length) return;
      let hit = 0; ak.forEach(k => { if (t[k]) hit++; });
      best = Math.max(best, hit / ak.length);
    });
    return [best, r];
  }).filter(x => x[0] >= 0.34).sort((a, b) => b[0] - a[0]);
  const out = scored.slice(0, n || 60).map(x => x[1]);
  // ข้าวสุก/ข้าวเหนียวนึ่งใส่เสมอเมื่อพูดถึงข้าว (ชื่อในตารางยาว เช่น "ข้าวเจ้า, หุงสุก" คะแนนตัวอักษรต่ำ)
  if (/ข้าว/.test(text)) ref.filter(riceRef_).forEach(r => { if (out.indexOf(r) < 0) out.push(r); });
  // หอยจ๊อ/ฮ่อยจ๊อ สะกดไม่ตรงกับตาราง (หอยจ้อ) คะแนนตัวอักษรต่ำ → ใส่เมนูนั้นให้เสมอ
  if (HOYJO_RE_.test(text)) ref.filter(r => HOYJO_RE_.test(String(r.th || ''))).forEach(r => { if (out.indexOf(r) < 0) out.push(r); });
  return out;
}
function riceRef_(r) { return r.group === 'A' && /ข้าว/.test(r.th) && /สุก|นึ่ง|หุง/.test(r.th);
}

// ข้อความสำหรับใส่ใน prompt: รหัส | ชื่อ | แคล P F C ต่อ 100 ก.
function refPromptLines_(list) {
  // ย่อเหลือแคล/100ก. (สารอาหารระบบคิดเองใน applyRef_) → prompt สั้นลง ตอบเร็วขึ้น
  return list.map(r => `${r.code} | ${r.th} | ${Math.round(num_(r.kcal))} แคล/100ก.` + (dryRef_(r) ? ' (ของแห้ง)' : ''));
}
const DEFAULT_UNITS_ = [
  { unit: '1 ลูก (ขนมจีบ/หอยจ๊อ)', grams: 25, applies: 'ขนมจีบ 4 ลูก ≈ 100 ก. · หอยจ๊อ 4 ลูก ≈ 100–120 ก.' },
  { unit: '1 ลูก (ลูกชิ้น)', grams: 15, applies: 'ลูกชิ้นหมู/เนื้อ/ปลา ทั่วไป' },
  { unit: '1 ถ้วยเล็ก (กับข้าว/ผัด)', grams: 130, applies: 'กับข้าว/ผัด/ต้ม 1 ถ้วยเล็ก (ข้าว 1 ถ้วยเล็ก ≈ 100 ก.)' }
];
// หน่วยตวงไทยที่ปรับค่าแล้ว (ใช้ร่วมกันทั้ง prompt และแคชหน้าเว็บ)
function foodUnitsResolved_() {
  const rows = foodUnits_().map(u => {
    const nm = String(u.unit || '');
    let g = num_(u.grams);
    if (/ขนมจีบ|หอยจ๊อ/.test(nm) && g < 25) g = 25;
    else if (/ลูกชิ้น/.test(nm) && g < 12) g = 15;
    else if (/ถ้วยเล็ก/.test(nm) && !/ข้าว/.test(nm) && g < 120) g = 130;
    return { unit: nm, grams: g, applies: u.applies };
  });
  const text = rows.map(u => u.unit + ' ' + (u.applies || '')).join(' ');
  DEFAULT_UNITS_.forEach(d => {
    const m = d.unit.match(/\(([^)]+)\)/);
    const re = m ? new RegExp(m[1].split('/')[0]) : new RegExp(d.unit);
    if (!re.test(text)) rows.push(d);
  });
  return rows;
}
function unitPromptLines_() {
  return foodUnitsResolved_().map(u => `${u.unit} ≈ ${u.grams} ก.` + (u.applies ? ` (${u.applies})` : ''));
}

// คิดสารอาหารจากตาราง: e.ref + e.grams → เขียนทับ kcal/protein/carb/fat · คืนข้อความบอกที่มา
function applyRef_(e) {
  const code = String(e.ref || '').toUpperCase().trim(), g = num_(e.grams);
  const r = code ? foodRef_().byCode[code] : null;
  if (r && g > 0 && g <= 3000) {
    const kcal = Math.round(num_(r.kcal) * g / 100), ai = num_(e.kcal);
    // กันจับคู่ผิดชนิด (เช่น "กะเพราไก่ 1 จาน" มีข้าว แต่เลือกรหัสกับข้าวล้วน): ต่างจากที่ AI ประมาณเกิน 2 เท่า = ไม่ใช้ตาราง
    // ฝั่งตารางสูงกว่าเข้มกว่า (เกิน 1.5 เท่าและ ≥ 150 แคล) เช่น เอาน้ำหนักรวมน้ำซุปไปคูณรหัสแห้ง
    const tc = num_(r.carb) * g / 100, tp = num_(r.protein) * g / 100, ac = num_(e.carb), ap = num_(e.protein);
    const odd = (ai > 0 && kcal > 0 && (kcal / ai > 2 || ai / kcal > 2 || (kcal / ai > 1.5 && kcal - ai >= 150))) ||
      (ac >= 20 && tc * 4 < ac) ||          // AI ว่ามีแป้งเยอะ (มีข้าว/เส้น) แต่รหัสเป็นกับข้าวล้วน
      (ap > 0 && tp >= 20 && tp > ap * 3) ||   // โปรตีนจากตารางเกินจริงหลายเท่า
      (/^ข้าว/.test(refName_(r)) && r.group === 'T' && !/ข้าว/.test(String(e.name || '')));   // กับข้าว (เช่น หมูทอด) ห้ามใช้รหัสข้าวราด (ข้าวหมูทอด)
    if (odd) return `AI ประมาณ · ~${Math.round(g)} ก. (ไม่ใช้ตาราง ${r.code} เพราะสัดส่วนต่างกันมาก)`;
    // ต่างกัน 1.5–4 เท่า (เช่น ราดหน้ามาม่าชามใหญ่ จับคู่ T13 ราดหน้าเส้นใหญ่ 350 ก. ได้ 389 แต่ส่วนประกอบรวม ~700): ใช้ตารางตามเดิม แต่บอกให้ตรวจ
    const ps = Array.isArray(e.parts) ? e.parts.reduce((a, x) => a + Math.max(0, num_(x && x.k)), 0) : 0;
    const aiAll = Math.max(ai, ps);
    const warn = aiAll > 0 && kcal > 0 && (aiAll / kcal >= 1.5 || kcal / aiAll >= 1.5)
      ? ` · ⚠️ ส่วนประกอบในรูปรวม ~${Math.round(aiAll)} แคล ต่างจากตารางมาก ตรวจชนิดเส้น/ปริมาณ` : '';
    if (warn) e.conf = 'low';
    const f = k => Math.round(num_(r[k]) * g / 100 * 10) / 10;
    e.kcal = kcal;
    e.protein = f('protein'); e.fat = f('fat'); e.carb = f('carb');
    return (r.group === 'HOME' ? `เมนูประจำบ้าน ${r.code} ` : `Thai FCD ${r.code} `) + `${refName_(r)} · ${Math.round(g)} ก.` + warn;
  }
  return g > 0 ? `AI ประมาณ · ~${Math.round(g)} ก.` : 'AI ประมาณ';
}

// ===== บวกจากวัตถุดิบ (เมนูที่ไม่มีในตาราง) =====
// e.ingredients = [{ref, grams}] (กรัมของแต่ละวัตถุดิบในส่วนที่กินจริง) → รวมแคล/สารอาหารจาก Thai FCD
// คืน { note, per100, recipe } ถ้าคิดได้ · null ถ้าคิดไม่ได้ (รหัสผิด/ไม่ครบ) → ใช้ค่า AI ประมาณตามเดิม
// house = แตกส่วนประกอบจากสูตรเมนูประจำบ้านที่บันทึกแล้ว → ใช้เพดาน 150 ก. ไม่ใช้เพดานสำหรับสูตรที่ AI เพิ่งแตก
function applyIngredients_(e, house) {
  const list = Array.isArray(e.ingredients) ? e.ingredients.slice(0, 12) : [];
  if (!list.length) return null;
  const by = foodRef_().byCode, used = [], parts = [], skip = [];
  let g = 0, kcal = 0, p = 0, f = 0, c = 0;
  for (const it of list) {
    const r = by[String(it && it.ref || '').toUpperCase().trim()], w = num_(it && it.grams);
    if (!r || r.group === 'HOME' || !(w > 0) || w > 2000) { e._ingWhy = 'รหัส/กรัมผิด ' + (it && it.ref); return null; }   // รหัสไหนผิด = ไม่ใช้ทั้งชุด (กันบวกครึ่งๆ กลางๆ)
    // ของแห้ง/ผง (≥ 300 แคล/100 ก. เช่น ซุปผง แป้ง น้ำตาล เส้นแห้ง) เกิน 150 ก. ในจานเดียว = AI ใช้แทนน้ำราด/น้ำซุป (3 ธ.ค. ซุปกึ่งสำเร็จรูป 250 ก. → 1,480 แคล)
    // เส้น/แป้ง/ผงแห้ง เกิน 95 ก. (พิเศษ/2 ซอง 140 ก.) = อาจใส่น้ำหนักตอนต้มสุก
    const powder = !house && num_(r.kcal) >= 300 && /^ซุป|^ผงปรุง/.test(refName_(r));
    if (powder && w > 25) { skip.push(it); continue; }   // ซุปผง/ผงปรุงเกินช้อน = AI หมายถึงน้ำซุป/น้ำราด (น้ำ) → ข้าม ไม่นับแคล
    const dry = !house && dryRef_(r);
    const cap = dry ? (BIG_QTY_RE_.test(`${e.name || ''} ${e.qty || ''}`) ? 140 : 95) : 150;
    if (num_(r.kcal) >= 300 && r.group !== 'K' && w > cap) {
      if (/^ซุป/.test(refName_(r))) { skip.push(it); continue; }
      e._ingWhy = 'ของแห้งเยอะ ' + (dry ? '(อาจใส่น้ำหนักสุก) ' : '') + r.code; return null;
    }
    g += w; kcal += num_(r.kcal) * w / 100; p += num_(r.protein) * w / 100; f += num_(r.fat) * w / 100; c += num_(r.carb) * w / 100;
    used.push(`${refName_(r)} ${Math.round(w)} ก.`);
    const x = k => Math.round(num_(r[k]) * w / 100 * 10) / 10;
    parts.push({ n: refName_(r), q: `${Math.round(w)} ก.`, k: Math.round(num_(r.kcal) * w / 100), p: x('protein'), c: x('carb'), f: x('fat'), s: `Thai FCD ${r.code}` });
  }
  // กันวัตถุดิบหลักหาย (5 ธ.ค. 69 "ไก่ทอด" = ไข่ไก่ 120 ก. + น้ำมัน 30 ก. ไม่มีเนื้อไก่เลย แล้วถูกจำเป็นเมนูบ้าน BAN39)
  // ชื่อเมนูมีเนื้อสัตว์ แต่ไม่มีวัตถุดิบชนิดนั้น (ไข่ไก่/ไข่เป็ด ไม่นับเป็นไก่/เป็ด) = สูตรผิด ไม่ใช้
  const noFake = s => String(s || '').replace(/ไข่(ไก่|เป็ด)/g, '').replace(FAKE_MEAT_RE_, '');
  const nm = noFake(e.name), pn = parts.map(x => noFake(x.n)).join('|');
  // หอยจ๊อที่ใส่เนื้อหอยจริง = AI จับคู่ผิดจากชื่อ (20 ธ.ค. 69 ได้หอยแมลงภู่)
  if (HOYJO_RE_.test(String(e.name || '')) && !/หอย/.test(nm) && /หอย/.test(pn)) { e._ingWhy = 'หอยจ๊อไม่ใช่หอย'; return null; }
  const meat = ['ไก่', 'หมู', 'เนื้อ', 'กุ้ง', 'ปลา', 'หมึก', 'เป็ด', 'ปู', 'หอย'].find(w => nm.indexOf(w) >= 0 && pn.indexOf(w) < 0 &&
    !(w === 'เนื้อ' && /เนื้อ(ไก่|หมู|ปลา|ปู|กุ้ง)/.test(nm)) && !(w === 'ปลา' && /น้ำปลา|ปลาร้า/.test(nm)));
  if (meat) { e._ingWhy = 'ไม่มีวัตถุดิบหลัก ' + meat; return null; }
  if (!(g > 0) || kcal / g * 100 > 700) { e._ingWhy = 'แคล/100ก. สูงเกิน'; return null; }   // เกิน 700 แคล/100 ก. = สูตรผิดแน่ (เช่น น้ำมันเยอะเกินจริง)
  // กันสูตรแหว่ง/เพี้ยน: กรัมรวมวัตถุดิบต่างจากส่วนที่กินเกิน 2 เท่า หรือแคลต่างจากที่ AI ประมาณเกิน 2 เท่า = ไม่ใช้
  const eg = num_(e.grams), ai = num_(e.kcal);
  // ขั้นต่ำ 0.3 (เดิม 0.5): น้ำราด/น้ำแกงส่วนใหญ่เป็นน้ำซึ่งไม่ใส่รหัส → AI เคยยัดวัตถุดิบอื่นให้กรัมครบ
  if (eg > 0 && (g < eg * 0.3 || g > eg * 2)) { e._ingWhy = `กรัมรวม ${Math.round(g)} vs ${eg}`; return null; }
  if (ai > 0 && kcal > 0 && (kcal / ai > 2 || ai / kcal > 2 || (kcal / ai > 1.45 && kcal - ai >= 120))) { e._ingWhy = `ต่างจาก AI ${Math.round(kcal)} vs ${ai}`; return null; }
  const r1 = x => Math.round(x * 10) / 10;
  // ต่อ 100 ก. คิดจากน้ำหนักทั้งจาน (รวมน้ำซุป/น้ำราดที่ไม่มีรหัส) ไม่ใช่แค่ผลรวมวัตถุดิบ — ไม่งั้นเมนูบ้านครั้งหน้า (ต่อ 100 ก. × ทั้งจาน) เกินจริง
  const den = Math.max(g, eg > 0 ? eg : 0);
  e.kcal = Math.round(kcal); e.protein = r1(p); e.fat = r1(f); e.carb = r1(c);
  if (!(num_(e.grams) > 0)) e.grams = g;
  const recipe = list.filter(it => skip.indexOf(it) < 0).map(it => `${String(it.ref).toUpperCase()}:${Math.round(num_(it.grams))}`).join(' ');
  return {
    note: `คิดจากวัตถุดิบ Thai FCD: ${used.join(' + ')}`,
    kcal: Math.round(kcal),
    parts: parts,   // ส่วนประกอบรายวัตถุดิบ (ใช้เมื่อ AI ไม่ได้แตก parts มา → ผู้ใช้ปรับทีละส่วนในหน้าแก้อาหารได้)
    per100: { kcal: r1(kcal / den * 100), protein: r1(p / den * 100), fat: r1(f / den * 100), carb: r1(c / den * 100) },
    recipe: recipe + ` (รวม ${Math.round(den)} ก.)`
  };
}

// เมนูประจำบ้านที่มีสูตร (recipe "A1:60 B1:200 (รวม 275 ก.)") → ส่วนประกอบตามสัดส่วนของกรัมที่กิน · คิดไม่ได้ = []
function houseParts_(code, grams) {
  const by = foodRef_().byCode, h = by[String(code || '').toUpperCase().trim()];
  if (!h || h.group !== 'HOME' || !(num_(grams) > 0)) return [];
  const items = String(h.recipe || '').match(/[A-Z]+\d+:\d+(\.\d+)?/g) || [];
  const list = items.map(t => { const [c, w] = t.split(':'); return { ref: c, grams: Number(w) }; });
  const m = String(h.recipe || '').match(/รวม\s*(\d+(\.\d+)?)\s*ก/);   // น้ำหนักทั้งจานของสูตร (รวมน้ำ) · ไม่มี = ผลรวมวัตถุดิบ
  const tot = Math.max(list.reduce((a, x) => a + x.grams, 0), m ? Number(m[1]) : 0);
  if (list.length < 2 || !(tot > 0)) return [];
  const sc = num_(grams) / tot;
  const res = applyIngredients_({ ingredients: list.map(x => ({ ref: x.ref, grams: x.grams * sc })) }, true);
  return res ? res.parts : [];
}

// วัตถุดิบที่น่าจะเกี่ยว (ไม่รวมอาหารปรุงสำเร็จ T) + น้ำมันผัด/ทอด + ไข่ไก่ เสมอ
function ingredientCandidates_(text, n) {
  // ซุปผง/ผงปรุง: AI ชอบใช้แทน "น้ำราด/น้ำซุป" เป็นร้อยกรัม (ผงแห้ง ~400 แคล/100 ก.) → ไม่ให้เลือก เว้นแต่ผู้ใช้พิมพ์ถึงเอง
  const powderOk = /ซุปผง|ซุปก้อน|ผงปรุง/.test(String(text || ''));
  const all = foodRef_().list.filter(r => r.group !== 'T' && r.group !== 'HOME' && r.group !== 'S' &&
    (powderOk || !(/^ซุป|^ผงปรุง/.test(refName_(r)) && num_(r.kcal) >= 300)));
  if (!all.length) return [];
  // ให้คะแนนตามต้นชื่อวัตถุดิบที่อยู่ในข้อความ: "บวบเหลี่ยม" → ต้นชื่อ "บวบ" เจอใน "บวบผัดไข่" (อย่างน้อย 3 ตัวอักษร)
  const txt = String(text || '').replace(/\s+/g, '').replace(new RegExp(HOYJO_RE_.source, 'g'), '|');   // ตัด "หอยจ๊อ" ออก ไม่ให้คำว่า "หอย" ดึงหอยทุกชนิดมา
  const scored = all.map(r => {
    const head = refName_(r).replace(/\s+/g, '');
    let k = head.length; while (k >= 3 && txt.indexOf(head.slice(0, k)) < 0) k--;
    return [k >= 3 ? k : 0, r];
  }).filter(x => x[0] > 0).sort((a, b) => b[0] - a[0]);
  const out = scored.slice(0, n || 50).map(x => x[1]);
  FILLING_HINTS_.filter(h => h.menu.test(String(text || ''))).forEach(h => h.need.forEach(re => {
    const hit = all.filter(r => re.test(String(r.th || ''))), r = hit.find(x => !/ดอง|เค็ม|แห้ง|ทอด|ผัด/.test(x.th)) || hit[0];
    if (r && out.indexOf(r) < 0) out.push(r);
  }));
  const by = foodRef_().byCode;
  OIL_REF_.concat(['H19']).forEach(c => { const r = by[c]; if (r && out.indexOf(r) < 0) out.push(r); });
  // ของที่อยู่ในแทบทุกจานแต่ผู้ใช้ไม่พิมพ์ (น้ำราด/ผัด: แป้ง น้ำตาล ซอส · ผักใบ) — ไม่มีให้เลือก AI จะยัดวัตถุดิบอื่นแทน (3 ธ.ค. ใช้ "เส้นใหญ่ 310 ก." แทนน้ำราด)
  STAPLE_RE_.forEach(re => { const r = all.find(x => re.test(refName_(x))); if (r && out.indexOf(r) < 0) out.push(r); });
  return out;
}

// จำเป็นเมนูประจำบ้าน (ครั้งหน้าได้ค่าเดิม) · มีชื่อนี้แล้ว = ไม่ทับ (ให้แก้สูตรเองในชีต HouseMenu) · คืนรหัสเฉพาะตอนสร้างใหม่
function saveHouse_(name, res, aiKcal) {
  name = String(name || '').trim().slice(0, 80);
  if (!name || !res || !res.per100) return '';
  const p100 = num_(res.per100.kcal);
  if (p100 < 40 || p100 > 500) return '';
  const ak = num_(aiKcal), ik = num_(res.kcal);
  if (ak > 0 && ik > 0 && (ik / ak > 1.5 || ak / ik > 1.5)) return '';
  const rows = rows_(HOME_);
  const norm = s => String(s || '').replace(/\s+/g, '');
  const have = rows.find(r => norm(r.th) === norm(name) || String(r.alias || '').split('|').some(a => norm(a) === norm(name)));
  if (have) return '';
  const n = rows.reduce((m, r) => Math.max(m, Number(String(r.code).replace(/\D/g, '')) || 0), 0) + 1;
  const code = 'BAN' + n;
  appendMany_(HOME_, [{ code: code, group: 'HOME', th: name, en: '', kcal: res.per100.kcal, protein: res.per100.protein, fat: res.per100.fat,
    carb: res.per100.carb, fibre: '', sugar: '', sodium: '', alias: '', source: 'คิดจากวัตถุดิบ Thai FCD (INMU 2025)', recipe: res.recipe, updated: nowStr_() }]);
  refCache__ = null;
  return code;
}

// โหลดเมนูประจำบ้านหลายรายการ (เช่น สูตรมาตรฐานที่ทีมคำนวณ) · ชื่อซ้ำ = เขียนทับค่า
// rows = [{th, kcal, protein, fat, carb, alias, source, recipe}] ค่าต่อ 100 ก.
function saveHouseMenu(rows) {
  return withLock_(() => {
    if (!Array.isArray(rows)) return { saved: 0 };
    const cur = rows_(HOME_);   // อ่านครั้งเดียว แล้วอัปเดตในหน่วยความจำ
    let n = cur.reduce((m, r) => Math.max(m, Number(String(r.code).replace(/\D/g, '')) || 0), 0), saved = 0;
    const norm = s => String(s || '').replace(/\s+/g, '');
    rows.forEach(o => {
      if (!o || !o.th || !isFinite(numStr_(o.kcal))) return;
      const have = cur.find(r => norm(r.th) === norm(o.th));
      const x = { code: have ? have.code : 'BAN' + (++n), group: 'HOME', th: String(o.th).slice(0, 80), en: '', kcal: num_(o.kcal), protein: num_(o.protein),
        fat: num_(o.fat), carb: num_(o.carb), fibre: '', sugar: '', sodium: '', alias: String(o.alias || '').slice(0, 200),
        source: String(o.source || '').slice(0, 200), recipe: String(o.recipe || '').slice(0, 300), updated: nowStr_() };
      upsert_(HOME_, x); saved++;
      if (!have) cur.push(x); else Object.assign(have, x);
    });
    refCache__ = null;
    return { saved: saved };
  });
}

// ป้ายที่มาสั้นๆ สำหรับคำตอบแชต (อ่านจาก note)
function srcLabel_(note) {
  note = String(note || '');
  if (/^ฉลากโภชนาการ|· ฉลากโภชนาการ/.test(note)) return 'ฉลากโภชนาการ';
  if (/Open Food Facts \(ค้นชื่อ/.test(note)) return 'Open Food Facts (ใกล้เคียง)';
  if (/Open Food Facts/.test(note)) return 'Open Food Facts';
  let p = note.match(/ของประจำ (PRD\d+)/); if (p && !/จำเป็นของประจำ/.test(note)) return 'ของประจำ ' + p[1];
  if (/คิดจากวัตถุดิบ/.test(note)) return 'บวกจากวัตถุดิบ';
  let m = note.match(/เมนูประจำบ้าน (\S+)/); if (m) return 'เมนูประจำบ้าน ' + m[1];
  m = note.match(/Thai FCD (\S+)/); if (m) return 'ตาราง ' + m[1];
  return 'AI ประมาณ';
}

// น้ำหนักทั้งจานของสูตรเมนูประจำบ้าน (รวม N ก. หรือผลรวมวัตถุดิบ) · 0 = ไม่รู้
function houseGrams_(h) {
  const items = String(h.recipe || '').match(/[A-Z]+\d+:\d+(\.\d+)?/g) || [];
  const sum = items.reduce((a, t) => a + Number(t.split(':')[1]), 0);
  const m = String(h.recipe || '').match(/รวม\s*(\d+(\.\d+)?)\s*ก/);
  const tot = Math.max(sum, m ? Number(m[1]) : 0);
  return tot > 0 ? Math.round(tot * 10) / 10 : 0;
}

// แคชฐานอาหารย่อสำหรับหน้า pick (ไม่พ่วงใน getAll) · อ่านอย่างเดียว · ตัด en/fibre/sugar/sodium/source
function getFoodCatalog() {
  const n = v => num_(v);
  const refs = foodRef_().list.map(r => [String(r.code), String(r.group || ''), String(r.th || ''), String(r.alias || ''),
    n(r.kcal), n(r.protein), n(r.carb), n(r.fat), r.group === 'HOME' ? houseGrams_(r) : 0]);
  const prods = products_().list.map(p => [String(p.code), String(p.name || ''), String(p.brand || ''), String(p.barcode || ''),
    p.per === '100g' ? '100g' : 'serving', n(p.serving_g), n(p.kcal), n(p.protein), n(p.carb), n(p.fat)]);
  const units = foodUnitsResolved_().map(u => [String(u.unit), n(u.grams), String(u.applies || '')]);
  return { refs: refs, prods: prods, units: units, at: nowStr_() };
}
