// ===== ตารางอาหารอ้างอิง (Thai FCD + หน่วยตวงไทย) =====
// ข้อมูลเก็บในชีตส่วนตัว "FoodRef" ไม่เก็บใน GitHub (repo สาธารณะ · Thai FCD ใช้ได้ฟรีแบบไม่ใช่เชิงพาณิชย์ แต่ห้ามเผยแพร่ซ้ำ)
// แหล่ง: Institute of Nutrition, Mahidol University (2025). Thai Food Composition Database, Online version 3, August 2025.
// หลักการ: AI บอก "เมนูอะไร (ref) + กี่กรัม" → ระบบคิดแคล/สารอาหารจากตาราง (ค่าต่อ 100 ก.) เอง · ไม่มีในตาราง = ใช้ค่าที่ AI ประมาณ
// โหลดข้อมูลเข้าชีตด้วย saveFoodRef (Lead-Claude เรียกผ่าน API ด้วยรหัสแอป)

const REF_ = { name: 'FoodRef', head: ['code', 'group', 'th', 'en', 'kcal', 'protein', 'fat', 'carb', 'fibre', 'sugar', 'sodium', 'alias', 'source'] };
const UNIT_ = { name: 'FoodUnits', head: ['unit', 'grams', 'applies', 'source'] };

var refCache__ = null;
function foodRef_() {
  if (refCache__) return refCache__;
  if (!ss_().getSheetByName(REF_.name)) return (refCache__ = { list: [], byCode: {} });
  // kcal ต้องเป็นตัวเลขจริง ("-" / "ND" / ว่าง = ตัดทิ้ง ไม่ให้กลายเป็น 0 แคล)
  const list = rows_(REF_).filter(r => r.code && String(r.kcal).trim() !== '' && isFinite(numStr_(r.kcal)) && num_(r.kcal) >= 0);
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
  if (!keys.length) return ref.filter(r => r.group === 'T' || riceRef_(r));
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
  return out;
}
function riceRef_(r) { return r.group === 'A' && /ข้าว/.test(r.th) && /สุก|นึ่ง|หุง/.test(r.th);
}

// ข้อความสำหรับใส่ใน prompt: รหัส | ชื่อ | แคล P F C ต่อ 100 ก.
function refPromptLines_(list) {
  // ย่อเหลือแคล/100ก. (สารอาหารระบบคิดเองใน applyRef_) → prompt สั้นลง ตอบเร็วขึ้น
  return list.map(r => `${r.code} | ${r.th} | ${Math.round(num_(r.kcal))} แคล/100ก.`);
}
function unitPromptLines_() {
  return foodUnits_().map(u => `${u.unit} ≈ ${num_(u.grams)} ก.` + (u.applies ? ` (${u.applies})` : ''));
}

// คิดสารอาหารจากตาราง: e.ref + e.grams → เขียนทับ kcal/protein/carb/fat · คืนข้อความบอกที่มา
function applyRef_(e) {
  const code = String(e.ref || '').toUpperCase().trim(), g = num_(e.grams);
  const r = code ? foodRef_().byCode[code] : null;
  if (r && g > 0 && g <= 3000) {
    const kcal = Math.round(num_(r.kcal) * g / 100), ai = num_(e.kcal);
    // กันจับคู่ผิดชนิด (เช่น "กะเพราไก่ 1 จาน" มีข้าว แต่เลือกรหัสกับข้าวล้วน): ต่างจากที่ AI ประมาณเกิน 4 เท่า = ไม่ใช้ตาราง
    const tc = num_(r.carb) * g / 100, tp = num_(r.protein) * g / 100, ac = num_(e.carb), ap = num_(e.protein);
    const odd = (ai > 0 && kcal > 0 && (kcal / ai > 4 || ai / kcal > 4)) ||
      (ac >= 20 && tc * 4 < ac) ||          // AI ว่ามีแป้งเยอะ (มีข้าว/เส้น) แต่รหัสเป็นกับข้าวล้วน
      (ap > 0 && tp >= 20 && tp > ap * 3) ||   // โปรตีนจากตารางเกินจริงหลายเท่า
      (/^ข้าว/.test(refName_(r)) && r.group === 'T' && !/ข้าว/.test(String(e.name || '')));   // กับข้าว (เช่น หมูทอด) ห้ามใช้รหัสข้าวราด (ข้าวหมูทอด)
    if (odd) return `AI ประมาณ · ~${Math.round(g)} ก. (ไม่ใช้ตาราง ${r.code} เพราะสัดส่วนต่างกันมาก)`;
    const f = k => Math.round(num_(r[k]) * g / 100 * 10) / 10;
    e.kcal = kcal;
    e.protein = f('protein'); e.fat = f('fat'); e.carb = f('carb');
    return `Thai FCD ${r.code} ${refName_(r)} · ${Math.round(g)} ก.`;
  }
  return g > 0 ? `AI ประมาณ · ~${Math.round(g)} ก.` : 'AI ประมาณ';
}
