// ===== ของสำเร็จรูป / ของเซเว่น (ฉลากโภชนาการ + Open Food Facts + ของประจำ) =====
// ลำดับความแม่น: ฉลากจากรูป > บาร์โค้ดใน Open Food Facts > ค้นชื่อใน Open Food Facts (ใกล้เคียง) > ตาราง/AI ตามเดิม
// ของที่ได้จากฉลากหรือบาร์โค้ด จำในชีตส่วนตัว "Products" (PRDn) ครั้งหน้าพิมพ์ชื่อก็ได้ค่าเดิม
// Open Food Facts: ข้อมูลเปิด ODbL (https://openfoodfacts.org) ต้องอ้างอิงแหล่งที่มา · จำกัดการค้นด้วยชื่อ 10 ครั้ง/นาที

const PROD_ = { name: 'Products', head: ['code', 'name', 'brand', 'barcode', 'serving_g', 'kcal', 'protein', 'fat', 'carb', 'per', 'source', 'updated'] };
const OFF_UA_ = 'lod-poong/1.0 (personal diet log; Google Apps Script)';

var prodCache__ = null;
function products_() {
  if (prodCache__) return prodCache__;
  const list = ss_().getSheetByName(PROD_.name) ? rows_(PROD_).filter(p => p.code && isFinite(numStr_(p.kcal))) : [];
  const byCode = {}, byBar = {};
  list.forEach(p => { byCode[String(p.code).toUpperCase()] = p; if (p.barcode) byBar[String(p.barcode)] = p; });
  return (prodCache__ = { list: list, byCode: byCode, byBar: byBar });
}

// ของประจำที่ชื่อ/ยี่ห้อตรงกับข้อความ (ใส่ใน prompt ให้ AI เลือกรหัส PRDn)
function productCandidates_(text, n) {
  const t = tri_(text), keys = Object.keys(t);
  const all = products_().list;
  if (!keys.length) return all.slice(-(n || 30));
  return all.map(p => {
    const a = tri_(p.name + ' ' + (p.brand || '')), ak = Object.keys(a); if (!ak.length) return [0, p];
    let hit = 0; ak.forEach(k => { if (t[k]) hit++; }); return [hit / ak.length, p];
  }).filter(x => x[0] >= 0.3).sort((a, b) => b[0] - a[0]).slice(0, n || 30).map(x => x[1]);
}
function productPromptLines_(list) {
  return list.map(p => `${p.code} | ${p.name}${p.brand ? ' (' + p.brand + ')' : ''} | ${num_(p.kcal)} แคล ต่อ ${p.per === '100g' ? '100 ก.' : 'หน่วยบริโภค' + (num_(p.serving_g) ? ' ' + num_(p.serving_g) + ' ก.' : '')}`);
}

// บันทึกของประจำ (บาร์โค้ดเดิม/ชื่อเดิม = อัปเดตค่า) · คืนรหัส
function saveProduct_(o) {
  const cur = products_();
  const norm = s => String(s || '').replace(/\s+/g, '').toLowerCase();
  const have = (o.barcode && cur.byBar[o.barcode]) || cur.list.find(p => norm(p.name) === norm(o.name) && norm(p.brand) === norm(o.brand));
  const n = cur.list.reduce((m, p) => Math.max(m, Number(String(p.code).replace(/\D/g, '')) || 0), 0) + 1;
  const x = { code: have ? have.code : 'PRD' + n, name: String(o.name || '').slice(0, 100), brand: String(o.brand || '').slice(0, 60), barcode: String(o.barcode || ''),
    serving_g: num_(o.serving_g) || '', kcal: num_(o.kcal), protein: num_(o.protein), fat: num_(o.fat), carb: num_(o.carb), per: o.per === '100g' ? '100g' : 'serving',
    source: String(o.source || '').slice(0, 120), updated: nowStr_() };
  upsert_(PROD_, x);
  prodCache__ = null;
  return x.code;
}

// ดึงสินค้าจาก Open Food Facts ด้วยบาร์โค้ด → { name, brand, barcode, serving_g, kcal, protein, fat, carb, per } หรือ null
function offByBarcode_(code) {
  code = String(code || '').replace(/\D/g, '');
  if (code.length < 8 || code.length > 14) return null;
  try {
    const res = UrlFetchApp.fetch('https://world.openfoodfacts.org/api/v2/product/' + code + '.json?fields=code,product_name,product_name_th,brands,serving_size,serving_quantity,nutriments',
      { muteHttpExceptions: true, headers: { 'User-Agent': OFF_UA_ } });
    if (res.getResponseCode() !== 200) return null;
    const j = JSON.parse(res.getContentText());
    return j && j.status === 1 && j.product ? offPick_(j.product, code) : null;
  } catch (e) { return null; }
}
// กรองสินค้า Open Food Facts: ต้องขายในไทย และไม่ใช่ชื่อภาษาญี่ปุ่น/เกาหลี/จีนล้วน (กันจับคู่อาหารทั่วไปผิด)
function isThaiOffProduct_(h) {
  if (!h) return false;
  const countries = [h.countries, Array.isArray(h.countries_tags) ? h.countries_tags.join(',') : h.countries_tags].filter(Boolean).join(',');
  if (!/thailand/i.test(countries)) return false;
  const nm = String(h.product_name_th || h.product_name || '').trim();
  if (!nm) return false;
  if (/[\u3040-\u30FF\uAC00-\uD7AF\u4E00-\u9FFF]/.test(nm) && !/[\u0E00-\u0E7F]/.test(nm)) return false;
  return true;
}
// ค้นด้วยชื่อ (ไม่เสถียร: จำกัด 10 ครั้ง/นาที) เอาเฉพาะสินค้าที่ขายในไทยและมีค่าแคล · ใช้เป็นค่า "ใกล้เคียง" ไม่จำเป็นของประจำ
function offByName_(q) {
  q = String(q || '').trim().slice(0, 80);
  if (!q) return null;
  try {
    const res = UrlFetchApp.fetch('https://search.openfoodfacts.org/search?q=' + encodeURIComponent(q) + '&countries_tags=en:thailand&page_size=20&langs=th,en',
      { muteHttpExceptions: true, headers: { 'User-Agent': OFF_UA_ } });
    if (res.getResponseCode() !== 200) return null;
    const hits = (JSON.parse(res.getContentText()).hits || []).filter(h => isThaiOffProduct_(h) && h.nutriments && h.nutriments['energy-kcal_100g'] != null);
    for (const h of hits) { const p = offPick_(h, h.code); if (p) return p; }
    return null;
  } catch (e) { return null; }
}
function offPick_(p, code) {
  const nu = p.nutriments || {}, sg = num_(p.serving_quantity);
  // ค่าว่าง/0 ใน OFF ไม่นับ (บางตัวมี energy-kcal_serving: "" แต่มีค่าต่อ 100 ก. จริง)
  const has = k => nu[k] != null && String(nu[k]).trim() !== '' && isFinite(numStr_(nu[k])) && num_(nu[k]) > 0;
  const per = has('energy-kcal_serving') ? 'serving' : (has('energy-kcal_100g') ? '100g' : '');
  if (!per) return null;
  const v = k => num_(nu[k + '_' + per]);
  return { name: String(p.product_name_th || p.product_name || '').trim(), brand: [].concat(p.brands || []).join(', ').split(',')[0].trim(),
    barcode: String(code || ''), serving_g: sg, per: per, kcal: v('energy-kcal'), protein: v('proteins'), fat: v('fat'), carb: v('carbohydrates') };
}

// ดูสินค้าจากบาร์โค้ด (ไม่บันทึก): ของประจำก่อน แล้วค่อย Open Food Facts
function lookupBarcode(code) {
  code = String(code || '').replace(/\D/g, '');
  if (code.length < 8 || code.length > 14) return null;
  const mine = products_().byBar[code];
  if (mine) return Object.assign({ from: 'ของประจำ' }, mine);
  const off = offByBarcode_(code);
  return off ? Object.assign({ from: 'Open Food Facts' }, off) : null;
}

// คิดแคลของสำเร็จรูปจากข้อมูลสินค้า p (ต่อหน่วยบริโภค หรือต่อ 100 ก.) · servings = กี่หน่วยบริโภค · grams = ถ้ารู้น้ำหนัก
function applyProduct_(e, p) {
  let f;
  const sv = e.servings == null || e.servings === '' ? 1 : num_(e.servings);
  if (!(sv > 0) || sv > 20) return false;   // กันค่าลบ/เกินจริง
  if (p.per === '100g') {
    const g = num_(e.grams) || (num_(p.serving_g) * sv);
    if (!(g > 0) || g > 3000) return false;
    f = g / 100;
  } else f = sv;
  const r1 = x => Math.round(x * 10) / 10;
  e.kcal = Math.round(num_(p.kcal) * f); e.protein = r1(num_(p.protein) * f); e.fat = r1(num_(p.fat) * f); e.carb = r1(num_(p.carb) * f);
  return true;
}

// ดึง Open Food Facts ล่วงหน้า (เรียกนอกล็อก — กันคำขออื่นรอ) · เก็บผลไว้ใน e._off
function prefetchOff_(entries) {
  (entries || []).forEach(e => {
    if (!e || e.kind !== 'food') return;
    if (String(e.product || '').trim() || (e.label && num_(e.label.kcal) > 0)) return;
    const bc = String(e.barcode || '').replace(/\D/g, '');
    if (bc) { if (!products_().byBar[bc]) e._off = { by: 'barcode', p: offByBarcode_(bc) }; return; }
    if (e.packaged && String(e.brand || '').trim()) e._off = { by: 'name', p: offByName_([e.brand, e.name].filter(Boolean).join(' ')) };
  });
}

// ทางของสำเร็จรูป: คืน { src, save } · src = ข้อความที่มา ('' = ไม่ใช่/หาไม่เจอ ให้ไปทางตาราง/วัตถุดิบ/AI ต่อ)
// save = ข้อมูลสินค้าที่ควรจำเป็นของประจำ (ผู้เรียกบันทึกเองหลังรายการผ่านการตรวจ · ปุ่มประมาณไม่บันทึก)
// ไม่เรียกเว็บเอง ใช้ผลจาก prefetchOff_ (e._off)
function packagedSource_(e) {
  const servTxt = p => p.per === '100g' ? '' : ` × ${num_(e.servings) || 1} หน่วยบริโภค`;
  const none = { src: '', save: null };
  // 1) ของประจำที่จำไว้
  const pc = String(e.product || '').toUpperCase().trim(), mine = pc && products_().byCode[pc];
  if (mine && applyProduct_(e, mine)) return { src: `ของประจำ ${mine.code} ${mine.name}${servTxt(mine)}`, save: null };
  // 2) ฉลากจากรูป (AI อ่านตัวเลขบนฉลาก) · ค่าผิดธรรมชาติ (อ่านหน่วย kJ เป็น kcal) = ไม่ใช้
  const lb = e.label || {}, lk = num_(lb.kcal), lper = lb.per === '100g' ? '100g' : 'serving';
  if (lk > 0 && !(lper === '100g' && lk > 950) && !(lper === 'serving' && lk > 1500)) {
    const p = { name: e.name, brand: e.brand || '', barcode: String(e.barcode || '').replace(/\D/g, ''), serving_g: num_(lb.serving_g), per: lper,
      kcal: lk, protein: num_(lb.protein), fat: num_(lb.fat), carb: num_(lb.carb), source: 'ฉลากโภชนาการ (อ่านจากรูป)' };
    if (applyProduct_(e, p)) return { src: `ฉลากโภชนาการ${servTxt(p)}`, save: String(e.conf || '').toLowerCase() === 'low' ? null : p };
  }
  // 3) บาร์โค้ด → ของประจำ หรือ Open Food Facts
  const bc = String(e.barcode || '').replace(/\D/g, '');
  if (bc) {
    const known = products_().byBar[bc];
    if (known && applyProduct_(e, known)) return { src: `ของประจำ ${known.code} ${known.name}${servTxt(known)}`, save: null };
    const off = e._off && e._off.by === 'barcode' ? e._off.p : null;
    if (off && applyProduct_(e, off)) { off.source = 'Open Food Facts ' + bc; return { src: `Open Food Facts ${bc} ${off.name}${servTxt(off)}`, save: off }; }
  }
  // 4) ของบรรจุห่อที่ไม่มีฉลาก/บาร์โค้ด → ค้นชื่อใน Open Food Facts เฉพาะเมื่อมียี่ห้อชัดเจน (ไม่จับคู่อาหารทั่วไป)
  const offn = e._off && e._off.by === 'name' ? e._off.p : null;
  if (e.packaged && String(e.brand || '').trim() && offn) {
    const ai = num_(e.kcal), keep = { kcal: e.kcal, protein: e.protein, fat: e.fat, carb: e.carb };
    if (applyProduct_(e, offn)) {
      // ค้นชื่ออาจได้คนละสินค้า: ต่างจากที่ AI ประมาณเกิน 3 เท่า = ไม่ใช้
      if (ai > 0 && e.kcal > 0 && (e.kcal / ai > 3 || ai / e.kcal > 3)) { Object.assign(e, keep); return none; }
      return { src: `Open Food Facts (ค้นชื่อ ใกล้เคียง) ${offn.name}${offn.brand ? ' ' + offn.brand : ''}${servTxt(offn)}`, save: null };
    }
  }
  return none;
}
