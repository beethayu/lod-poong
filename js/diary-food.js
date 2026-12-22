// ลดพุง: ไดอารี่ · ฟอร์มเพิ่ม/แก้ · เลือกอาหาร · สูตรออกกำลัง (แยกจาก index.html)
// ---------- ไดอารี่ ----------
function logRow(l, compact) {
  const k = KIND[l.kind] || KIND.food;
  let title = esc(l.name), right = '', sub = '';
  if (l.kind === 'food') { sub = [esc(l.qty || ''), macroShort(l)].filter(Boolean).join(' · '); right = `${fmt(num(l.kcal))} <small>แคล</small>`; }
  if (l.kind === 'exercise') { title += l.minutes ? ` <small>${num(l.minutes)} นาที</small>` : ''; right = `${fmt(num(l.kcal))} <small>แคล</small>`; }
  if (l.kind === 'water') { title = 'น้ำ'; right = `${fmt(num(l.ml))} <small>มล.</small>`; }
  if (l.kind === 'waist') { title = `รอบเอว ${num(l.waist)} ซม.`; }
  if (l.kind === 'weight') { title = `${num(l.weight)} กก.${num(l.fat_pct) ? ` <small>ไขมัน ${num(l.fat_pct)}%</small>` : ''}`; }
  const on = openRow === l.log_id, ps = partsOf(l);
  const titleHtml = ps.length ? `<div class="t1 t1-p"><span>${title}</span><small>${on ? '▴' : '▾'}</small></div>` : `<div class="t1">${title}</div>`;
  // แถวรวม (ข้าวราดแกง): แตะแล้วเห็นว่าคิดจากอะไรบ้าง ทีละอย่าง
  const psHtml = on && ps.length ? `<div style="padding:0 12px 6px 56px">${ps.map(p => `<div class="t2" style="display:flex;gap:8px;white-space:normal;padding:3px 0"><span style="flex:1">${esc(p.n)}${p.q ? ' · ' + esc(p.q) : ''}${p.s ? `<br><small>${esc(p.s)}</small>` : ''}</span><b style="color:var(--ink);white-space:nowrap;font-variant-numeric:tabular-nums">${fmt(num(p.k))} <small style="font-weight:400;color:var(--muted)">แคล</small></b></div>`).join('')}
    ${Math.abs(ps.reduce((a, p) => a + num(p.k), 0) - num(l.kcal)) > 1 ? '<div class="t2">ยอดรวมถูกแก้เองหลังจด (รายการย่อยเป็นค่าเดิม)</div>' : ''}</div>` : '';
  return `<button class="row" onclick="toggleRow('${l.log_id}')"><div class="ico">${l.kind === 'food' ? (MEALS.find(m => m[0] === l.meal) || MEALS[3])[2] : k[1]}</div>
    <div class="grow">${titleHtml}${sub ? `<div class="t2">${sub}</div>` : ''}</div><div class="amt">${right}</div></button>
    ${psHtml}${on ? `<div class="t2" style="padding:0 12px 6px 56px;white-space:normal">${esc(l.time || '')}${l.source === 'chat' ? ' · จดจากแชต' : l.source === 'shortcut' ? ' · Apple Health' : l.source === 'health' ? ' · จากนาฬิกา' : ''}${l.photo_id ? ` · <a class="lnk" onclick="showPhoto('${l.photo_id}')">ดูรูป</a>` : ''}${l.note ? ' · ' + esc(l.note) : ''}</div>
      <div class="acts" style="padding-left:56px"><button class="btn sm" onclick="editLog('${l.log_id}')">แก้</button><button class="btn sm red" onclick="delLog('${l.log_id}')">ลบ</button></div>` : ''}`;
}
function partsOf(l) { if (!l || !l.parts) return []; try { const a = typeof l.parts === 'string' ? JSON.parse(l.parts) : l.parts; return Array.isArray(a) ? a : []; } catch (e) { return []; } }
function macroTxt(l) { return `โปรตีน ${fmt(num(l.protein))} · คาร์บ ${fmt(num(l.carb))} · ไขมัน ${fmt(num(l.fat))} ก.`; }
function macroShort(l) { return `P${Math.round(num(l.protein))} C${Math.round(num(l.carb))} F${Math.round(num(l.fat))}`; }
function toggleRow(id) { openRow = openRow === id ? '' : id; const sc = document.getElementById('app').scrollTop; render(); document.getElementById('app').scrollTop = sc; }
function shiftDay(k) { const n = addDays(dDate, k); if (n > todayIso()) return; dDate = n; openRow = ''; render(); }

// ---------- ฟอร์มเพิ่ม/แก้ (แท็บจริง ไม่ใช่หน้าต่างเด้ง) ----------
let F = null;
function openForm(kind, meal) {
  const date = tab === 'diary' ? dDate : todayIso(), hm = nowHM();
  F = { kind: kind || 'food', date, time: date === todayIso() ? hm : '', meal: meal || mealOf(hm), name: '', qty: '', kcal: '', protein: '', carb: '', fat: '',
    minutes: '', ml: 250, weight: '', fat_pct: '', muscle: '', note: '', back: tab };
  if (F.kind === 'weight') { const lw = latestW(); F.time = F.time || '07:00'; F.placeholder = lw ? lw.weight : ''; }
  go('add');
}
function editLog(id) {
  const l = logs().find(x => x.log_id === id); if (!l) return;
  F = Object.assign({}, l, { back: tab === 'coach' ? 'coach' : tab });
  initParts();
  go('add');
}
// ---------- หน่วยนับจริง: แกะ "2 ฟอง" / "1.5 ทัพพี" / "150 ก." จาก qty แล้วปรับด้วย - / + (คำนวณจากค่าฐานเสมอ) ----------
const UNITS_COUNT = ['ฟอง', 'ชิ้น', 'น่อง', 'ซอง', 'ขวด', 'กระป๋อง', 'ลูก', 'ใบ', 'ตัว', 'ผล', 'อัน', 'แผ่น', 'ห่อ', 'กล่อง', 'ถุง', 'ไม้', 'คำ', 'แท่ง', 'เม็ด', 'หัว', 'ก้อน', 'ปีก'];
const UNITS_MEASURE = ['ทัพพี', 'ช้อนโต๊ะ', 'ช้อนชา', 'ช้อน', 'จาน', 'ถ้วย', 'ชาม', 'แก้ว', 'ที่', 'ชุด', 'ถาด', 'มล.'];
const QTY_NUM = '(\\d+\\s*/\\s*\\d+|\\d+(?:\\.\\d+)?|ครึ่ง|½)';
const QTY_GRAM_RE = new RegExp('^\\s*' + QTY_NUM + '\\s*(?:ก\\.|กรัม|[gG](?![A-Za-z]))');
const QTY_UNIT_RE = new RegExp('^\\s*' + QTY_NUM + '\\s*(' + UNITS_COUNT.concat(UNITS_MEASURE).sort((a, b) => b.length - a.length).join('|').replace(/\./g, '\\.') + ')');
function qtyNum(s) {
  s = String(s).replace(/\s+/g, '');
  if (s === 'ครึ่ง' || s === '½') return 0.5;
  const m = s.match(/^(\d+)\/(\d+)$/);
  return m ? (Number(m[2]) > 0 ? Number(m[1]) / Number(m[2]) : 0) : Number(s);
}
const roundAmt = a => Math.round(a * 100) / 100;
const fmtAmt = a => String(roundAmt(a));
function parseQty(qty) {
  const q = String(qty || ''), g = q.match(QTY_GRAM_RE);
  if (g && qtyNum(g[1]) > 0) return { amt: qtyNum(g[1]), unit: 'ก.', rest: q.slice(g[0].length), known: true, gram: true, count: false };
  const m = q.match(QTY_UNIT_RE);
  if (m && qtyNum(m[1]) > 0) return { amt: qtyNum(m[1]), unit: m[2], rest: q.slice(m[0].length), known: true, gram: false, count: UNITS_COUNT.indexOf(m[2]) >= 0 };
  return { amt: 1, unit: 'ที่', rest: '', known: false, gram: false, count: false };
}
function uDefaultStep(u) { return u.gm ? (u.baseG >= 100 ? 25 : u.baseG > 30 ? 10 : 5) : (u.count ? 1 : 0.5); }
// u = สถานะหน่วยของรายการเดียว: baseAmt/baseG = จำนวน/กรัมตอนเริ่ม (ฐาน) · amt = จำนวนตอนนี้ · gm = โหมดกรัม
function mkU(qty, noteG) {
  const q = parseQty(qty), ng = noteG > 0 ? noteG : 0;
  const u = { unit: q.unit, rest: q.rest, known: q.known, count: q.count, gramBase: q.gram, gm: q.gram, baseAmt: q.amt, amt: q.amt,
    baseG: q.gram ? q.amt : ng, noteG: ng, touched: false };
  u.step = uDefaultStep(u);
  return u;
}
const uRatio = u => u.gm ? u.amt / u.baseG : u.amt / u.baseAmt;
function uQty(u) { return u.gm && !u.gramBase ? `${fmtAmt(u.amt)} ก.` : `${fmtAmt(u.amt)} ${u.unit}${u.rest}`; }
function uStep(u, dir) { u.touched = true; u.amt = Math.max(u.gm ? 5 : 0.5, roundAmt(u.amt + dir * u.step)); }
function uToggleUnit(u) {
  if (!(u.baseG > 0) || u.gramBase) return;
  const r = uRatio(u); u.touched = true; u.gm = !u.gm;
  u.amt = u.gm ? r1(u.baseG * r) : roundAmt(u.baseAmt * r);
  u.step = uDefaultStep(u);
}
function uFromRatio(u, r) { u.amt = u.gm ? r1(u.baseG * r) : roundAmt(u.baseAmt * r); }
function scaleGrams(text, r) { return String(text || '').replace(/(\d+(?:\.\d+)?)\s*ก\./g, (m, n) => r1(Math.max(0, Number(n) * r)) + ' ก.'); }
function scaleQtyStr(q, r) {
  const p = parseQty(q); if (!p.known) return q;
  return `${fmtAmt(p.amt * r)} ${p.unit}${p.rest}`;
}
const U_RATIOS = [[0.5, '½'], [0.75, '¾'], [1, '1×'], [1.5, '1.5×']];
function uStepperHtml(u, dec, inc, unitFn, ratioCall) {
  const g = !u.gm && u.baseG > 0 ? ` <small>≈ ${fmt(Math.round(u.baseG * uRatio(u)))} ก.</small>` : '';
  const toggle = u.baseG > 0 && !u.gramBase ? `<button type="button" class="us-chip" onclick="${unitFn}">${u.gm ? 'ดูเป็น ' + esc(u.unit) : 'ดูเป็น ก.'}</button>` : '';
  const cur = uRatio(u);
  const ratios = u.gm && u.gramBase && u.baseG > 0
    ? U_RATIOS.map(x => `<button type="button" class="us-chip${Math.abs(cur - x[0]) < 0.01 ? ' on' : ''}" onclick="${ratioCall}${x[0]})">${x[1]}</button>`).join('') : '';
  return `<div class="us-row"><button type="button" class="us-b" onclick="${dec}" aria-label="ลดจำนวน">−</button>
    <div class="us-v"><b>${fmtAmt(u.amt)}</b> ${esc(u.gm ? 'ก.' : u.unit)}${g}</div>
    <button type="button" class="us-b" onclick="${inc}" aria-label="เพิ่มจำนวน">+</button></div>
    ${toggle || ratios ? `<div class="us-opts">${toggle}${ratios}</div>` : ''}`;
}
const RICE_PART_RE = /^ข้าว(\s*(สวย|เหนียว|กล้อง|ไรซ์เบอ(ร์)?รี่|หอมมะลิ|ขาว|เจ้า))?(\s*(หุง)?สุก|\s*นึ่ง)?$/;
function partGrams(s) {
  const m = String(s || '').match(/(\d+(?:\.\d+)?)\s*ก\./);
  return m ? Number(m[1]) : null;
}
function setPartGrams(s, g) {
  return String(s || '').replace(/(\d+(?:\.\d+)?)\s*ก\./, r1(Math.max(0, g)) + ' ก.');
}
function initSingleBase() {
  if (!F || F.kind !== 'food' || (F._parts && F._parts.length >= 2)) { if (F) { delete F._sbase; delete F._su; } return; }
  F._sbase = { k: Math.max(0, Math.round(num(F.kcal))), p: Math.max(0, r1(num(F.protein))),
    c: Math.max(0, r1(num(F.carb))), f: Math.max(0, r1(num(F.fat))), note: String(F.note || '') };
  F._su = mkU(F.qty, partGrams(F.note));
}
function renderFoodStep() {
  const el = document.getElementById('fScaleBar');
  if (el && F && F._su) el.innerHTML = uStepperHtml(F._su, 'stepFood(-1)', 'stepFood(1)', 'unitFood()', 'ratioFood(');
}
function initParts() {
  if (!F) return;
  delete F._mbase;
  const ps = F.kind === 'food' ? partsOf(F) : [];
  if (ps.length >= 2) {
    F._parts = ps.map(p => ({ n: String(p.n || '').trim(), q: String(p.q || '').trim(),
      k: Math.max(0, Math.round(num(p.k))), p: Math.max(0, r1(num(p.p))), c: Math.max(0, r1(num(p.c))), f: Math.max(0, r1(num(p.f))), s: String(p.s || '').trim() }));
    F._pbase = F._parts.map(p => { const g = partGrams(p.s); return { k: p.k, p: p.p, c: p.c, f: p.f, g: g > 0 ? g : null, s: p.s }; });
    F._pu = F._parts.map((p, i) => mkU(p.q, F._pbase[i].g));
    delete F._sbase; delete F._su;
  } else {
    delete F._parts; delete F._pbase; delete F._pu;
    initSingleBase();
  }
}
// รายการใหม่ที่มีชื่อ + แคลแล้ว = กดบันทึกได้เลย (ปุ่มเดียวกับบันทึกปกติ)
function saveLabel() {
  const tk = Math.max(0, Math.round(num(F.kcal)));
  if (!(tk > 0)) return 'บันทึก';
  return `${!F.log_id && String(F.name || '').trim() ? 'บันทึกด่วน' : 'บันทึก'} (${fmt(tk)} แคล)`;
}
function updateSaveBtn() {
  const sb = document.getElementById('saveBtn');
  if (!sb || !F || F.kind !== 'food') return;
  sb.textContent = saveLabel();
}
// ---------- แก้แคลเอง → ปรับ P/C/F ตามสัดส่วนจากค่าก่อนแก้ (กดปุ่มเท่านั้น) ----------
function keepMacroBase() {
  if (F._mbase) return;
  const k = num(F.kcal), p = num(F.protein), c = num(F.carb), f = num(F.fat);
  if (k > 0 && (p > 0 || c > 0 || f > 0)) F._mbase = { k, p, c, f, parts: F._parts && F._parts.length >= 2 ? F._parts.map(x => Object.assign({}, x)) : null };
}
function macroFixNeeded() {
  const b = F && F._mbase, k = Math.round(num(F && F.kcal));
  if (!b || !(k > 0)) return false;
  if (b.parts) return k !== Math.round(F._parts.reduce((a, p) => a + num(p.k), 0));
  return ['protein', 'carb', 'fat'].some((n, i) => Math.abs(num(F[n]) - r1([b.p, b.c, b.f][i] * k / b.k)) > 0.05);
}
function updateMacroFix() {
  const el = document.getElementById('macroFix');
  if (el) el.style.display = macroFixNeeded() ? 'flex' : 'none';
}
function applyMacroFix() {
  if (!macroFixNeeded()) return;
  readForm();
  const b = F._mbase, k = Math.round(num(F.kcal));
  if (!b.parts) {
    const r = k / b.k;
    setField('protein', r1(b.p * r)); setField('carb', r1(b.c * r)); setField('fat', r1(b.f * r));
    initSingleBase(); renderFoodStep(); updateMacroFix();
    return;
  }
  const r = k / b.parts.reduce((a, p) => a + num(p.k), 0);
  if (!(r > 0) || !isFinite(r)) return;
  const ps = b.parts.map(p => Object.assign({}, p, { k: Math.round(num(p.k) * r), p: r1(num(p.p) * r), c: r1(num(p.c) * r), f: r1(num(p.f) * r) }));
  // เศษจากการปัดไปลงรายการที่แคลมากสุด ให้ผลรวมส่วนย่อย = แคลรวม
  const big = ps.reduce((m, p) => p.k > m.k ? p : m, ps[0]);
  big.k = Math.max(0, big.k + k - ps.reduce((a, p) => a + p.k, 0));
  F._parts = ps;
  F._pbase = ps.map(p => { const g = partGrams(p.s); return { k: p.k, p: p.p, c: p.c, f: p.f, g: g > 0 ? g : null, s: p.s }; });
  F._pu = ps.map((p, i) => mkU(p.q, F._pbase[i].g));
  F.kcal = k;
  ['p', 'c', 'f'].forEach((x, i) => { F[['protein', 'carb', 'fat'][i]] = r1(ps.reduce((a, p) => a + num(p[x]), 0)); });
  F.parts = JSON.stringify(ps);
  const sc = document.getElementById('app').scrollTop;
  render(); document.getElementById('app').scrollTop = sc;
}
function onFoodNumEdit(field, val) {
  if (!F || F.kind !== 'food') return;
  if (field === 'kcal') keepMacroBase(); else delete F._mbase;
  F[field] = val;
  if (!F._parts || F._parts.length < 2) {
    initSingleBase();
    renderFoodStep();
  }
  updateSaveBtn();
  updateMacroFix();
}
function onQtyEdit(val) {
  if (!F || F.kind !== 'food') return;
  F.qty = val;
  if (!F._parts || F._parts.length < 2) { initSingleBase(); renderFoodStep(); }
}
function applyFoodU() {
  const u = F._su, b = F._sbase, r = uRatio(u);
  delete F._mbase;
  setField('kcal', Math.max(0, Math.round(b.k * r)));
  setField('protein', Math.max(0, r1(b.p * r)));
  setField('carb', Math.max(0, r1(b.c * r)));
  setField('fat', Math.max(0, r1(b.f * r)));
  setField('qty', uQty(u));
  if (u.noteG > 0) setField('note', scaleGrams(b.note, r));
  renderFoodStep();
  updateSaveBtn();
  updateMacroFix();
}
function foodStepReady() {
  if (!F || F.kind !== 'food' || (F._parts && F._parts.length >= 2)) return false;
  if (!F._sbase) initSingleBase();
  const b = F._sbase;
  if (!(b.k > 0 || b.p > 0 || b.c > 0 || b.f > 0)) { toast('ใส่แคลอรี่ก่อนปรับจำนวน'); return false; }
  return true;
}
function stepFood(dir) { if (foodStepReady()) { uStep(F._su, dir); applyFoodU(); } }
function unitFood() { if (foodStepReady()) { uToggleUnit(F._su); applyFoodU(); } }
function ratioFood(r) { if (foodStepReady()) { uFromRatio(F._su, r); F._su.touched = true; applyFoodU(); } }
function openAddPart() {
  if (!F || F.kind !== 'food') return;
  readForm();
  const sc = document.getElementById('app').scrollTop;
  F._addPart = { n: '', q: '', k: '', p: '', c: '', f: '', s: '' };
  render(); document.getElementById('app').scrollTop = sc;
  setTimeout(() => { const el = document.getElementById('ap_n'); if (el) el.focus(); }, 30);
}
function closeAddPart() {
  if (!F) return;
  readForm();
  const sc = document.getElementById('app').scrollTop;
  delete F._addPart;
  render(); document.getElementById('app').scrollTop = sc;
}
function readAddPart() {
  if (!F || !F._addPart) return;
  ['n', 'q', 'k', 'p', 'c', 'f'].forEach(k => { const el = document.getElementById('ap_' + k); if (el) F._addPart[k] = el.value.trim(); });
}
function addPartFormHtml(solo) {
  if (!F || !F._addPart) return '';
  const ap = F._addPart;
  return `<div class="paddf${solo ? ' solo' : ''}" id="addPartBox">
    <div class="ft">＋ เพิ่มส่วนประกอบ${solo ? ' (จะแยกรายการเดิมเป็นส่วนประกอบที่ 1)' : ''}</div>
    <div class="row2">
      <input id="ap_n" class="inp" type="text" placeholder="ชื่อ เช่น ไข่ดาว, น้ำจิ้ม" value="${esc(ap.n)}" oninput="F._addPart.n=this.value" autocomplete="off">
      <input id="ap_q" class="inp" type="text" placeholder="ปริมาณ เช่น 1 ฟอง" value="${esc(ap.q)}" oninput="F._addPart.q=this.value" autocomplete="off">
    </div>
    <button type="button" class="btn sm full" id="apAiBtn" style="min-height:44px;height:44px" onclick="aiEstimatePart()">✨ ให้ AI ประมาณส่วนประกอบนี้</button>
    <div class="note" id="apAiNote" style="margin-top:4px">${ap.s ? esc(ap.s) : ''}</div>
    <div class="row4">
      <label class="pinp"><span>แคล</span><input id="ap_k" type="text" inputmode="decimal" value="${esc(ap.k)}" oninput="F._addPart.k=this.value"><span>แคล</span></label>
      <label class="pinp"><span>โปรตีน</span><input id="ap_p" type="text" inputmode="decimal" value="${esc(ap.p)}" oninput="F._addPart.p=this.value"><span>ก.</span></label>
      <label class="pinp"><span>คาร์บ</span><input id="ap_c" type="text" inputmode="decimal" value="${esc(ap.c)}" oninput="F._addPart.c=this.value"><span>ก.</span></label>
      <label class="pinp"><span>ไขมัน</span><input id="ap_f" type="text" inputmode="decimal" value="${esc(ap.f)}" oninput="F._addPart.f=this.value"><span>ก.</span></label>
    </div>
    <div style="display:flex;gap:8px;margin-top:8px">
      <button type="button" class="btn sm" style="flex:1;height:44px" onclick="closeAddPart()">ยกเลิก</button>
      <button type="button" class="btn pri sm" style="flex:1.6;height:44px" onclick="confirmAddPart()">เพิ่มลงจาน</button>
    </div>
  </div>`;
}
function aiEstimatePart() {
  if (!F || !F._addPart) return;
  readAddPart();
  if (!F._addPart.n) return alert('ใส่ชื่อส่วนประกอบก่อน');
  if (!D.gemini) return alert('ยังไม่ได้ใส่รหัส Gemini — วันนี้ → ⚙️ ตั้งค่า');
  const btn = document.getElementById('apAiBtn'), note = document.getElementById('apAiNote');
  if (btn) { btn.disabled = true; btn.innerHTML = '<span class="spin sm"></span> กำลังประมาณ…'; }
  if (note) note.textContent = '';
  document.querySelectorAll('#addPartBox input').forEach(el => el.blur());
  api('estimateFood', [F._addPart.n, F._addPart.q]).then(r => {
    if (tab !== 'add' || !F || !F._addPart) return;
    F._addPart.q = r.qty || F._addPart.q;
    F._addPart.k = r.kcal; F._addPart.p = r.protein; F._addPart.c = r.carb; F._addPart.f = r.fat;
    F._addPart.s = r.note || '';
    [['q', F._addPart.q], ['k', r.kcal], ['p', r.protein], ['c', r.carb], ['f', r.fat]].forEach(([k, v]) => {
      const el = document.getElementById('ap_' + k); if (el) el.value = v;
    });
    if (btn) { btn.disabled = false; btn.textContent = '✨ ประมาณใหม่'; }
    if (note) note.textContent = '≈ ค่าประมาณ' + (r.note ? ' · ' + r.note : '');
  }).catch(e => {
    if (tab !== 'add' || !F || !F._addPart) return;
    if (btn) { btn.disabled = false; btn.textContent = '✨ ให้ AI ประมาณส่วนประกอบนี้'; }
    if (e.auth || e.setup) return handleErr(e);
    alert(e.message);
  });
}
function confirmAddPart() {
  if (!F || !F._addPart) return;
  readAddPart();
  const ap = F._addPart;
  if (!ap.n) return alert('ใส่ชื่อส่วนประกอบ');
  readForm();
  const sc = document.getElementById('app').scrollTop;
  const np = { n: ap.n.slice(0, 80), q: String(ap.q || '').slice(0, 40),
    k: Math.max(0, Math.round(num(ap.k))), p: Math.max(0, r1(num(ap.p))), c: Math.max(0, r1(num(ap.c))), f: Math.max(0, r1(num(ap.f))),
    s: String(ap.s || '').slice(0, 200) };
  if (!F._parts || F._parts.length < 2) {
    const p1 = { n: String(F.name || 'รายการเดิม').trim().slice(0, 80), q: String(F.qty || '').trim().slice(0, 40),
      k: Math.max(0, Math.round(num(F.kcal))), p: Math.max(0, r1(num(F.protein))), c: Math.max(0, r1(num(F.carb))), f: Math.max(0, r1(num(F.fat))),
      s: String(F.note || '').trim().slice(0, 200) };
    F._parts = [p1, np];
    F._pbase = F._parts.map(x => { const g = partGrams(x.s); return { k: x.k, p: x.p, c: x.c, f: x.f, g: g > 0 ? g : null, s: x.s }; });
    F._pu = F._parts.map((x, i) => mkU(x.q, F._pbase[i].g));
    delete F._sbase; delete F._su;
  } else {
    F._parts.push(np);
    const g = partGrams(np.s);
    F._pbase.push({ k: np.k, p: np.p, c: np.c, f: np.f, g: g > 0 ? g : null, s: np.s });
    F._pu.push(mkU(np.q, g));
  }
  delete F._addPart;
  syncPartsTotals();
  render(); document.getElementById('app').scrollTop = sc;
  toast('เพิ่ม "' + np.n + '" ลงจานแล้ว');
}
function partMacroTxt(p) { return `โปรตีน ${r1(num(p.p))} · คาร์บ ${r1(num(p.c))} · ไขมัน ${r1(num(p.f))} ก.`; }
function partStepHtml(i) { return uStepperHtml(F._pu[i], `stepPart(${i},-1)`, `stepPart(${i},1)`, `unitPart(${i})`, `ratioPart(${i},`); }
function partsEditHtml() {
  if (!F || F.kind !== 'food' || !F._parts || F._parts.length < 2) return '';
  const totK = Math.round(F._parts.reduce((a, p) => a + num(p.k), 0));
  return `<div id="partsBox"><div class="flbl" id="partsSum">ส่วนประกอบในจาน (${F._parts.length} อย่าง · รวม ${fmt(totK)} แคล)</div><div class="card">${F._parts.map((p, i) => {
    const b = F._pbase[i] || {}, curG = partGrams(p.s), hasG = b.g != null;
    return `<div class="pitem"><div class="phead"><div class="grow"><div class="t1" style="white-space:normal">${esc(p.n)}<span id="pqh_${i}">${p.q ? ' <small>· ' + esc(p.q) + '</small>' : ''}</span></div>
        ${p.s ? `<div class="psrc" id="ps_${i}">${esc(p.s)}</div>` : ''}
        <div class="pmac" id="pm_${i}">${partMacroTxt(p)}</div></div>
      <div class="pkval" id="pkv_${i}">${fmt(num(p.k))} <small>แคล</small></div>
      <button type="button" class="pdel" onclick="delPart(${i})" aria-label="ลบ ${esc(p.n)}">✕</button></div>
      <div class="ustep" id="pq_${i}">${partStepHtml(i)}</div>
      <div class="pinps${hasG ? '' : ' one'}">${hasG ? `<label class="pinp"><span>กรัม</span><input id="pg_${i}" type="text" inputmode="decimal" value="${curG != null ? curG : ''}" oninput="editPartGram(${i},this.value)"><span>ก.</span></label>` : ''}
        <label class="pinp"><span>แคล</span><input id="pk_${i}" type="text" inputmode="decimal" value="${p.k}" oninput="editPartKcal(${i},this.value)"><span>แคล</span></label></div></div>`;
  }).join('')}${F._addPart ? addPartFormHtml(false) : `<button type="button" class="paddbtn" onclick="openAddPart()">＋ เพิ่มส่วนประกอบ</button>`}</div></div>`;
}
function updatePartUi(i, setGramInp, setKcalInp) {
  const p = F._parts[i]; if (!p) return;
  const pqh = document.getElementById('pqh_' + i); if (pqh) pqh.innerHTML = p.q ? ' <small>· ' + esc(p.q) + '</small>' : '';
  const ps = document.getElementById('ps_' + i); if (ps) ps.textContent = p.s;
  const pm = document.getElementById('pm_' + i); if (pm) pm.textContent = partMacroTxt(p);
  const pkv = document.getElementById('pkv_' + i); if (pkv) pkv.innerHTML = `${fmt(num(p.k))} <small>แคล</small>`;
  if (setGramInp) { const ge = document.getElementById('pg_' + i); if (ge) { const g = partGrams(p.s); ge.value = g != null ? g : ''; } }
  if (setKcalInp) { const ke = document.getElementById('pk_' + i); if (ke) ke.value = p.k; }
  const pq = document.getElementById('pq_' + i);
  if (pq && F._pu && F._pu[i]) pq.innerHTML = partStepHtml(i);
}
function partOk(i) { return !!(F && F._parts && F._parts[i] && F._pbase && F._pbase[i] && F._pu && F._pu[i]); }
function applyPartU(i) {
  const p = F._parts[i], b = F._pbase[i], u = F._pu[i], r = uRatio(u);
  p.k = Math.max(0, Math.round(b.k * r));
  p.p = Math.max(0, r1(b.p * r));
  p.c = Math.max(0, r1(b.c * r));
  p.f = Math.max(0, r1(b.f * r));
  if (b.g != null) p.s = scaleGrams(b.s, r);
  if (u.known || u.touched) p.q = uQty(u);
  updatePartUi(i, true, true);
  syncPartsTotals();
}
function stepPart(i, dir) { if (partOk(i)) { uStep(F._pu[i], dir); applyPartU(i); } }
function unitPart(i) { if (partOk(i)) { uToggleUnit(F._pu[i]); applyPartU(i); } }
function ratioPart(i, r) { if (partOk(i)) { uFromRatio(F._pu[i], r); F._pu[i].touched = true; applyPartU(i); } }
function partSyncQty(i, r) {
  const u = F._pu && F._pu[i]; if (!u || !(r > 0)) return;
  uFromRatio(u, r);
  if (u.known || u.touched) F._parts[i].q = uQty(u);
}
function editPartGram(i, val) {
  if (!F || !F._parts || !F._parts[i] || !F._pbase || !F._pbase[i]) return;
  const p = F._parts[i], b = F._pbase[i];
  if (!(b.g > 0)) return;
  const ng = Math.max(0, num(val)), ratio = ng / b.g;
  p.k = Math.max(0, Math.round(b.k * ratio));
  p.p = Math.max(0, r1(b.p * ratio));
  p.c = Math.max(0, r1(b.c * ratio));
  p.f = Math.max(0, r1(b.f * ratio));
  p.s = setPartGrams(b.s, ng);
  partSyncQty(i, ratio);
  updatePartUi(i, false, true);
  syncPartsTotals();
}
function editPartKcal(i, val) {
  if (!F || !F._parts || !F._parts[i] || !F._pbase || !F._pbase[i]) return;
  const p = F._parts[i], b = F._pbase[i];
  const nk = Math.max(0, Math.round(num(val)));
  p.k = nk;
  if (b.k > 0) {
    const ratio = nk / b.k;
    p.p = Math.max(0, r1(b.p * ratio));
    p.c = Math.max(0, r1(b.c * ratio));
    p.f = Math.max(0, r1(b.f * ratio));
    if (b.g != null) p.s = setPartGrams(b.s, b.g * ratio);
    partSyncQty(i, ratio);
  }
  updatePartUi(i, b.k > 0 && b.g != null, false);
  syncPartsTotals();
}
function syncPartsTotals() {
  if (!F || !F._parts || !F._parts.length) return;
  delete F._mbase; updateMacroFix();
  const totK = Math.round(F._parts.reduce((a, p) => a + num(p.k), 0));
  setField('kcal', totK);
  setField('protein', r1(F._parts.reduce((a, p) => a + num(p.p), 0)));
  setField('carb', r1(F._parts.reduce((a, p) => a + num(p.c), 0)));
  setField('fat', r1(F._parts.reduce((a, p) => a + num(p.f), 0)));
  const psum = document.getElementById('partsSum');
  if (psum) psum.textContent = `ส่วนประกอบในจาน (${F._parts.length} อย่าง · รวม ${fmt(totK)} แคล)`;
  updateSaveBtn();
  const qEl = document.getElementById('f_qty'), curQ = qEl ? qEl.value : String(F.qty || '');
  if (/กับ\s*\d+\s*อย่าง/.test(curQ)) {
    const nonRice = F._parts.filter(p => !RICE_PART_RE.test(String(p.n || '').trim())).length;
    let nq = curQ.replace(/กับ\s*\d+\s*อย่าง/, 'กับ ' + (nonRice || F._parts.length) + ' อย่าง');
    if (nonRice === F._parts.length) nq = nq.replace(/^ข้าว\s*[^·]+·\s*/, '');
    setField('qty', nq);
  }
  const nEl = document.getElementById('f_note'), curN = nEl ? nEl.value : String(F.note || '');
  if (/รวม\s*\d+\s*รายการ/.test(curN)) setField('note', curN.replace(/รวม\s*\d+\s*รายการ/, 'รวม ' + F._parts.length + ' รายการ'));
  F.parts = F._parts.length >= 2 ? JSON.stringify(F._parts) : '';
}
function delPart(i) {
  if (!F || !F._parts || !F._parts[i]) return;
  if (!confirm('ลบ "' + (F._parts[i].n || 'รายการนี้') + '" ออกจากจานนี้?')) return;
  readForm();
  const sc = document.getElementById('app').scrollTop;
  F._parts.splice(i, 1); F._pbase.splice(i, 1); F._pu.splice(i, 1);
  if (F._parts.length === 1) {
    const last = F._parts[0];
    F.name = last.n || F.name;
    F.qty = last.q || '';
    F.kcal = Math.max(0, Math.round(num(last.k)));
    F.protein = Math.max(0, r1(num(last.p)));
    F.carb = Math.max(0, r1(num(last.c)));
    F.fat = Math.max(0, r1(num(last.f)));
    F.parts = '';
    const cleanedNote = String(F.note || '').replace(/รวม\s*\d+\s*รายการ\s*(?:·\s*)?/, '').trim();
    F.note = cleanedNote || last.s || '';
    delete F._parts; delete F._pbase; delete F._pu; delete F._addPart;
    initSingleBase();
    render(); document.getElementById('app').scrollTop = sc;
    toast('เหลือ 1 รายการ — เปลี่ยนเป็นอาหารเดี่ยวแล้ว');
    return;
  }
  syncPartsTotals();
  render(); document.getElementById('app').scrollTop = sc;
}
function addHtml() {
  const k = F.kind, isNew = !F.log_id;
  // ปุ่มสลับชนิดตอนเพิ่มใหม่: 4 ชนิดหลัก (อดอาหาร/รอบเอว มีหน้ากรอกของตัวเอง แต่แก้จากไดอารี่ได้ที่ฟอร์มนี้)
  const seg = isNew ? `<div class="seg-dk">${FORM_KINDS.map(x => `<button class="${k === x ? 'on' : ''}" onclick="readForm();F.kind='${x}';render()">${KIND[x][0]}</button>`).join('')}</div>` : '';
  const big = { food: ['kcal', 'แคล', '0'], exercise: ['minutes', 'นาที', '0'], water: ['ml', 'มล.', '250'], weight: ['weight', 'กก.', F.placeholder || '0.0'],
    fast: ['minutes', 'นาที', '0'], waist: ['waist', 'ซม.', '0.0'] }[k] || ['kcal', 'แคล', '0'];
  const v = n => esc(F[n] === 0 ? 0 : F[n] || '');
  const row = (label, name, type, sfx, extra) => `<label class="frow"><span>${label}</span><input id="f_${name}" ${type === 'num' ? 'type="text" inputmode="decimal"' : `type="${type}"`} value="${v(name)}" ${extra || ''}>${sfx ? `<span class="sfx">${sfx}</span>` : ''}</label>`;
  let rows = '', hasP = false, foot = '';
  if (k === 'food') {
    if (!F._parts && partsOf(F).length >= 2) initParts();
    hasP = !!(F._parts && F._parts.length >= 2);
    if (!hasP && !F._sbase) initSingleBase();
    const totK = Math.max(0, Math.round(num(F.kcal)));
    const sumCard = `<div class="card fsum">
      <label class="fsum-k"><span class="lbl">🔥 แคลอรี่รวม</span>
        <span class="val"><input id="f_kcal" type="text" inputmode="decimal" placeholder="0" value="${v('kcal')}" oninput="onFoodNumEdit('kcal',this.value)"><span class="unit">แคล</span></span></label>
      <div class="fsum-m">
        <label class="fm pro"><span>โปรตีน</span><div class="fmi"><input id="f_protein" type="text" inputmode="decimal" placeholder="0" value="${v('protein')}" oninput="onFoodNumEdit('protein',this.value)"><small>ก.</small></div></label>
        <label class="fm carb"><span>คาร์บ</span><div class="fmi"><input id="f_carb" type="text" inputmode="decimal" placeholder="0" value="${v('carb')}" oninput="onFoodNumEdit('carb',this.value)"><small>ก.</small></div></label>
        <label class="fm fat"><span>ไขมัน</span><div class="fmi"><input id="f_fat" type="text" inputmode="decimal" placeholder="0" value="${v('fat')}" oninput="onFoodNumEdit('fat',this.value)"><small>ก.</small></div></label>
      </div>
      <button type="button" class="btn full" id="macroFix" style="display:${macroFixNeeded() ? 'flex' : 'none'};margin-top:10px" onclick="applyMacroFix()">ปรับ P/C/F ตามแคลใหม่</button>
      ${hasP ? '' : `<div class="ustep" id="fScaleBar" style="margin-top:10px">${uStepperHtml(F._su, 'stepFood(-1)', 'stepFood(1)', 'unitFood()', 'ratioFood(')}</div>`}
    </div><div class="note" id="aiNote" style="margin:6px 2px 0"></div>`;
    rows = `${isNew ? quickProteinHtml('add') : ''}${sumCard}
      <div class="flbl">มื้อ</div><div class="hscroll">${MEALS.map(([m, n, ic]) => `<button class="chip ${F.meal === m ? 'on' : ''}" onclick="readForm();F.meal='${m}';render()">${ic} ${n}</button>`).join('')}</div>
      <div class="flbl">รายละเอียด</div><div class="card fcard">${row('ชื่ออาหาร', 'name', 'text', '', 'placeholder="เช่น ข้าวกะเพราไก่ไข่ดาว" oninput="F.name=this.value;updateSaveBtn();suggest()" autocomplete="off"')}${row('ปริมาณ', 'qty', 'text', '', 'placeholder="1 จาน" oninput="onQtyEdit(this.value)"')}</div>
      ${hasP ? partsEditHtml() : (F._addPart ? addPartFormHtml(true) : `<button type="button" class="paddbtn solo" onclick="openAddPart()">＋ เพิ่มส่วนประกอบ</button>`)}
      <div class="flbl">เคยกิน (แตะเพื่อใช้ค่าเดิม)</div><div class="sugg" id="sugg">${suggHtml(F.name)}</div>`;
    foot = `<div class="fstick"><div class="in">${hasP ? '' : `<button type="button" class="btn" id="aiBtn" style="flex:1" onclick="aiEstimate()">✨ ประมาณ</button>`}<button type="button" class="btn pri" id="saveBtn" style="flex:1.6" onclick="saveForm()">${saveLabel()}</button></div></div>`;
  } else if (k === 'exercise') {
    const isBike = /ปั่น/.test(F.name || '');
    rows = `<div class="flbl">ทำอะไร (แตะเลือก หรือพิมพ์เอง)</div><div class="sugg">${EX_MET.filter(([n]) => n !== 'ปั่นจักรยาน' && !/^ปั่นอยู่กับที่ \(/.test(n)).map(([n]) => `<button class="chip ${F.name === n ? 'on' : ''}" onclick="readForm();F.name='${n}';render()">${n}</button>`).join('')}</div>
      <div class="flbl">นานเท่าไร (หรือพิมพ์บนหัว)</div><div class="hscroll">${[10, 15, 20, 30, 45, 60, 90].map(m => `<button class="chip ${num(F.minutes) === m ? 'on' : ''}" onclick="readForm();F.minutes=${m};render()">${m} นาที</button>`).join('')}</div>
      <div class="flbl">รายละเอียด</div><div class="card fcard">${row('ชื่อ', 'name', 'text', '', 'placeholder="เช่น เดินเร็ว" oninput="exPrev()"')}${row('แคลอรี่', 'kcal', 'num', 'แคล', 'placeholder="ว่าง = คิดให้" oninput="exPrev()"')}
        <div class="exprev" id="exPrev">${exPrevTxt()}</div></div>
      <div id="bikeExtra" style="display:${isBike ? '' : 'none'}">
        <div class="flbl">รายละเอียดปั่น (ไม่บังคับ · ต่อท้ายโน้ตให้อัตโนมัติ)</div>
        <div class="card fcard">${row('ระยะทาง', 'bike_km', 'num', 'กม.', 'placeholder="เช่น 12.5" oninput="exPrev()"')}${row('ความหนืด/เกียร์', 'bike_gear', 'text', '', 'placeholder="เช่น เกียร์ 4" oninput="exPrev()"')}${row('HR เฉลี่ย', 'bike_hr', 'num', 'bpm', 'placeholder="เช่น 124 (คิด MET อัตโนมัติ)" oninput="exPrev()"')}</div>
        <p class="note" style="margin:6px 2px 0">🗣️ Talk Test: เบา (<60% HRmax) = พูดคล่อง · กลาง (60–75%) = พูดเป็นประโยคสั้น ๆ ได้ · หนัก (>75%) = พูดได้แค่คำสั้น ๆ</p>
      </div>
      <p class="note" style="margin:8px 2px">จำนาทีไม่ได้? ใส่ประมาณก็พอ หรือบอกโค้ช เช่น "เดินไปตลาดกลับ 2 กม." ให้ AI คิดให้</p>${hasGarmin() ? `<p class="note" style="margin:0 2px 8px">⌚ ใส่ "เวลา" ด้านล่างเป็นตอน<b>เริ่ม</b> — นาฬิกาซิงก์ทีหลังจะไม่ลงซ้ำ (ถ้าห่างกันไม่เกิน 90 นาที)</p>` : ''}`;
  } else if (k === 'water') {
    rows = `<div class="flbl">ปริมาณ</div><div class="hscroll">${[[250, '1 แก้ว'], [500, '2 แก้ว'], [600, 'ขวดเล็ก'], [1500, 'ขวดใหญ่']].map(([m, n]) => `<button class="chip ${num(F.ml) === m ? 'on' : ''}" onclick="readForm();F.ml=${m};render()">${n} ${m}</button>`).join('')}</div>`;
  } else if (k === 'weight') {
    rows = `<div class="flbl">จากเครื่องชั่ง (ไม่ใส่ก็ได้)</div><div class="card fcard">${row('ไขมัน', 'fat_pct', 'num', '%')}${row('มวลกล้ามเนื้อ', 'muscle', 'num', 'กก.')}</div>`;
  }
  rows += `<div class="flbl">เมื่อไร</div><div class="card fcard">${row('วันที่', 'date', 'date', '', `max="${todayIso()}"`)}${row('เวลา', 'time', 'time')}
    <label class="frow tall"><span>โน้ต</span><textarea id="f_note" placeholder="ไม่ใส่ก็ได้">${v('note')}</textarea></label></div>`;
  return `<div class="hd"><div class="hd-in"><div class="hd-top"><button class="hd-btn" onclick="cancelForm()" aria-label="ย้อนกลับ">‹</button>
      <div class="hd-title">${isNew ? 'เพิ่ม' + KIND[k][0] : 'แก้' + KIND[k][0]}</div>${!isNew ? `<button class="hd-btn" onclick="delLog('${F.log_id}')" aria-label="ลบ">🗑️</button>` : ''}</div>
      ${seg}${k === 'food' ? '' : `<label class="amtbox"><input id="f_${big[0]}" type="text" inputmode="decimal" placeholder="${big[2]}" value="${v(big[0])}" ${k === 'exercise' ? 'oninput="exPrev()"' : ''}><span>${big[1]}</span></label>`}
    </div></div>
    <div class="wrap">${rows}
      ${k === 'food' ? '' : `<div style="display:flex;gap:8px;margin-top:16px"><button class="btn" style="flex:1" onclick="cancelForm()">ยกเลิก</button><button class="btn pri" id="saveBtn" style="flex:2" onclick="saveForm()">บันทึก</button></div>`}
    </div>${foot}`;
}
// ---------- ปุ่มลัด 1-Tap Quick Protein ----------
const QUICK_PROTEINS = [
  { id: 'qp_egg2', ic: '🥚', label: 'ไข่ต้ม 2 ฟอง', name: 'ไข่ต้ม', qty: '2 ฟอง', kcal: 150, protein: 13, carb: 1, fat: 10 },
  { id: 'qp_milk', ic: '🥛', label: 'นมโปรตีน', name: 'นมโปรตีนสูง', qty: '1 ขวด (350 มล.)', kcal: 170, protein: 28, carb: 8, fat: 2.5 },
  { id: 'qp_chick', ic: '🍗', label: 'อกไก่ 100 ก.', name: 'อกไก่สุก', qty: '100 ก.', kcal: 165, protein: 30, carb: 0, fat: 3.5 },
  { id: 'qp_fish', ic: '🐟', label: 'ปลาทูนึ่ง 1 ตัว', name: 'ปลาทูนึ่ง', qty: '1 ตัว (~100 ก.)', kcal: 130, protein: 22, carb: 0, fat: 4 }
];
function quickProteinHtml(ctx) {
  return `<div class="qpro" id="qpro"><div class="qpro-hd">⚡ กดเพิ่มโปรตีนทันที (1-Tap)</div><div class="qpro-grid">${QUICK_PROTEINS.map(q =>
    `<button type="button" class="qpro-btn" onclick="quickProteinAdd('${q.id}','${ctx}')"><span class="qpro-t">${q.ic} ${esc(q.label)}</span><small>โปรตีน ${q.protein} ก. · ${q.kcal} แคล</small></button>`).join('')}</div></div>`;
}
function quickProteinAdd(id, ctx) {
  const q = QUICK_PROTEINS.find(x => x.id === id); if (!q) return;
  const date = ctx === 'pick' && P ? P.date : (F && F.date) || (tab === 'diary' ? dDate : todayIso());
  const meal = ctx === 'pick' && P ? P.meal : (F && F.meal) || (date === todayIso() ? mealOf(nowHM()) : 'lunch');
  const time = date === todayIso() ? nowHM() : ({ breakfast: '08:00', lunch: '12:00', dinner: '18:30', snack: '15:00' }[meal] || '12:00');
  const o = { log_id: newLogId(), date, time, kind: 'food', meal, name: q.name, qty: q.qty, kcal: q.kcal, protein: q.protein, carb: q.carb, fat: q.fat, source: 'tap', parts: '' };
  sync('saveLog', [Object.assign({}, o)], () => D.log.push(o));
  toast(`⚡ เพิ่ม ${q.label} (+${q.protein} ก. โปรตีน)`);
  if (ctx === 'add') { dDate = date; F = null; go('diary'); }
}
// ---------- หน้าเลือกอาหาร (ประวัติ / โปรด) ----------
let P = null;
function openPick(meal) {
  const date = tab === 'diary' ? dDate : todayIso();
  P = { meal: meal || (date === todayIso() ? mealOf(nowHM()) : 'lunch'), date, q: '', seg: favs().length ? 'fav' : 'hist', added: {}, items: {} };
  go('pick');
  loadFoodCatalog().then(() => { if (P) { pickCatStatus(); pickList(); } });
}
const favs = () => (S().favs || []).map(x => String(x).toLowerCase());
const foodKey = n => String(n || '').trim().toLowerCase();
function pickHtml() {
  const mealName = (MEALS.find(m => m[0] === P.meal) || MEALS[3])[1];
  return `<div class="hd"><div class="hd-in">
      <div class="hd-top"><button class="hd-btn" onclick="P=null;go('diary')">‹</button><div class="hd-title">เพิ่ม${mealName} <span class="hd-sub" style="font-weight:400">${dayLabel(P.date)}</span></div>
        <button class="btn sm" style="background:#fff;color:var(--brand);border:0" onclick="dDate=P.date;P=null;go('diary')">เสร็จ</button></div>
      <div class="seg-dk">${MEALS.map(([m, n]) => `<button class="${P.meal === m ? 'on' : ''}" onclick="P.meal='${m}';render()">${n}</button>`).join('')}</div>
      <div class="seg-dk">${[['hist', 'ประวัติ'], ['fav', '⭐ รายการโปรด']].map(([v, n]) => `<button class="${P.seg === v ? 'on' : ''}" onclick="P.seg='${v}';render()">${n}</button>`).join('')}</div>
    </div></div>
    <div class="wrap">
      <label class="srch">🔍<input id="pq" placeholder="ค้นหาอาหาร / ยี่ห้อ" value="${esc(P.q)}" oninput="P.q=this.value;pickList()" autocomplete="off"></label>
      ${quickProteinHtml('pick')}
      <div class="pcat" id="pcat">${pickCatStatusHtml()}</div>
      <div id="plist">${pickListHtml()}</div>
    </div>`;
}
function pickList() { const el = document.getElementById('plist'); if (el && P) el.innerHTML = pickListHtml(); }
function pickCatStatusHtml() {
  const n = FOOD_CAT ? FOOD_CAT.d.refs.length + FOOD_CAT.d.prods.length : 0;
  const t = FOOD_CAT_BUSY ? 'กำลังโหลดฐานอาหาร…' : FOOD_CAT ? `ฐานอาหาร ${fmt(n)} รายการ` : FOOD_CAT_ERR ? 'โหลดฐานอาหารไม่ได้ (ยังค้นจากประวัติได้)' : 'ฐานอาหาร: ยังไม่โหลด';
  return `<span>${t}</span><button type="button" class="pcat-b" onclick="refreshCat()" aria-label="รีเฟรชฐานอาหาร">↻</button>`;
}
function pickCatStatus() { const el = document.getElementById('pcat'); if (el) el.innerHTML = pickCatStatusHtml(); }
function refreshCat() {
  const pr = loadFoodCatalog(true);
  pickCatStatus();
  pr.then(() => { pickCatStatus(); pickList(); });
}
function pickListHtml() {
  const q = foodKey(P.q), fv = favs();
  let list = pastFoods();
  if (P.seg === 'fav' && !q) list = list.filter(o => fv.indexOf(foodKey(o.l.name)) >= 0);
  if (q) list = list.filter(o => foodKey(o.l.name).indexOf(q) >= 0);
  else list = list.slice(0, 60);
  const rows = list.map(o => {
    const l = o.l, k = foodKey(l.name), on = fv.indexOf(k) >= 0, n = P.added[k] || 0, it = P.items[pickKey(l)];
    const act = it ? `<div class="pstep"><button type="button" class="ps-b" onclick="pickStep('${l.log_id}',-1)" aria-label="ลดจำนวน">−</button><span class="ps-v">${fmtAmt(it.u.amt)}</span><button type="button" class="ps-b" onclick="pickStep('${l.log_id}',1)" aria-label="เพิ่มจำนวน">+</button></div>`
      : `<button class="plus ${n ? 'done' : ''}" onclick="quickAdd('${l.log_id}')" aria-label="เพิ่ม"><span>${n ? (n > 1 ? n : '✓') : '+'}</span></button>`;
    return `<div class="prow"><button class="pb" onclick="pickEdit('${l.log_id}')"><div class="t1">${esc(l.name)}</div>
        <div class="t2"><b style="color:var(--ink)">${fmt(num(l.kcal))} แคล</b>${l.qty ? ' · ' + esc(l.qty) : ''}${o.n > 1 ? ' · กิน ' + o.n + ' ครั้ง' : ''}</div><div class="mac">${macroTxt(l)}</div></button>
      <button class="star ${on ? 'on' : ''}" onclick="toggleFav('${l.log_id}')" aria-label="รายการโปรด">${on ? '★' : '☆'}</button>${act}</div>`;
  }).join('');
  const empty = !list.length ? `<div class="empty">${q ? 'ยังไม่เคยจด "' + esc(P.q) + '"' : P.seg === 'fav' ? 'ยังไม่มีรายการโปรด — ไปที่ ประวัติ แล้วแตะ ☆ อาหารที่กินประจำ' : 'ยังไม่มีประวัติ จดไปเรื่อย ๆ แล้วจะขึ้นตรงนี้'}</div>` : '';
  // ไม่เจอทั้งประวัติและฐานอาหาร (ฐานยังโหลดอยู่ = ยังไม่สรุป)
  const none = q && !list.length && !FOOD_CAT_BUSY && !catSearch(P.q, list).length;
  const ask = none ? `<button type="button" class="askai" onclick="askCoach()">💬 ถามโค้ช AI: “${esc(P.q.trim())}”</button>` : '';
  return `${ask}${list.length ? `<div class="card">${rows}</div><p class="note" style="margin:6px 2px">แตะ ＋ = จดเลย (ค่าเดิม) · แตะชื่อ = แก้ปริมาณก่อนจด · ☆ = รายการโปรด</p>` : empty}
    ${catSectionsHtml(P.q, list)}
    <div class="sec"><h3>${q ? 'ไม่ใช่อันนี้?' : 'เมนูใหม่'}</h3></div>
    <div class="card"><button class="row" onclick="pickNew(true)"><div class="ico">✨</div><div class="grow"><div class="t1">ให้ AI ประมาณ${q ? ' "' + esc(P.q) + '"' : ''}</div><div class="t2">พิมพ์ชื่อ + ปริมาณ แล้ว AI เติมแคลให้</div></div><span>›</span></button>
      <button class="row" onclick="pickNew(false)"><div class="ico">✏️</div><div class="grow"><div class="t1">กรอกเอง</div><div class="t2">รู้ค่าจากฉลาก/แอปอื่น</div></div><span>›</span></button>
      <button class="row" onclick="go('coach')"><div class="ico">📷</div><div class="grow"><div class="t1">ถ่ายรูปอาหาร/ฉลากส่งโค้ช</div><div class="t2">AI ดูรูปแล้วจดให้</div></div><span>›</span></button></div>`;
}
// ไปแท็บโค้ชพร้อมเติมคำค้น ไม่ส่งเอง · มีข้อความร่างอยู่ = ต่อบรรทัดใหม่
function askCoach() {
  const q = String(P && P.q || '').trim(); if (!q) return;
  P = null; go('coach');
  const ta = document.getElementById('cmsg'); if (!ta) return;
  const draft = ta.value.replace(/\s+$/, '');
  if (!draft) ta.value = q;
  else if (draft.split('\n').indexOf(q) < 0) ta.value = draft + '\n' + q;
  growTa(ta);
}
function pickTime() { return P.date === todayIso() ? nowHM() : { breakfast: '08:00', lunch: '12:00', dinner: '18:30', snack: '15:00' }[P.meal]; }
function quickAdd(id) {
  const l = logs().find(x => x.log_id === id); if (!l) return;
  pickAddBase(l, false);
}
// เพิ่มรายการทันที: l = ค่าฐาน (จากประวัติ หรือจากฐานอาหารย่อ) · กด - / + ต่อจากนี้แก้ log_id เดิมโดยคำนวณจากฐานนี้
function pickAddBase(l, withNote) {
  const key = pickKey(l);
  if (P.items[key]) return;
  const o = { log_id: newLogId(), date: P.date, time: pickTime(), kind: 'food', meal: P.meal, name: l.name, qty: l.qty,
    kcal: num(l.kcal), protein: num(l.protein), carb: num(l.carb), fat: num(l.fat), source: 'manual', parts: l.parts || '' };
  if (withNote && l.note) o.note = l.note;
  P.items[key] = { id: o.log_id, base: Object.assign({}, l), u: mkU(l.qty, withNote ? partGrams(l.note) : 0), o };
  sync('saveLog', [Object.assign({}, o)], () => D.log.push(o));
  toast(`เพิ่ม ${l.name} ${fmt(o.kcal)} แคล`);
}
const pickKey = l => P.meal + '|' + foodKey(l.name);
function pickStep(id, dir) {
  const l = /^cat:/.test(id) ? catBase(Number(id.slice(4))) : logs().find(x => x.log_id === id); if (!l) return;
  const key = pickKey(l), it = P.items[key]; if (!it) return;
  const u = it.u;
  if (u.amt + dir * u.step <= 0.0001) {
    delete P.items[key];
    sync('deleteLog', [it.id], () => { D.log = D.log.filter(x => x.log_id !== it.id); });
    toast('ลบ ' + l.name + ' ออกแล้ว');
    return;
  }
  uStep(u, dir);
  const r = uRatio(u), b = it.base;
  const upd = Object.assign({}, it.o, { qty: u.touched ? uQty(u) : b.qty, kcal: Math.max(0, Math.round(num(b.kcal) * r)),
    protein: Math.max(0, r1(num(b.protein) * r)), carb: Math.max(0, r1(num(b.carb) * r)), fat: Math.max(0, r1(num(b.fat) * r)),
    parts: pickScaleParts(b, r) });
  if (it.o.note && b.note) upd.note = scaleGrams(b.note, r);
  it.o = upd;
  sync('saveLog', [Object.assign({}, upd)], () => {
    const i = D.log.findIndex(x => x.log_id === it.id);
    if (i >= 0) D.log[i] = upd; else D.log.push(upd);
  });
}
// ---------- ฐานอาหารย่อ (getFoodCatalog): ค้นทันที 4 ชั้น ประวัติ/โปรด → ของซอง → เมนูประจำบ้าน → ตารางอ้างอิง ----------
// คำนวณสูตรเดียวกับ GAS applyRef_ / applyProduct_ (ปัดเศษเหมือนกันทุกจุด)
function calcRefNutr(r, g) {
  const f = k => Math.round(num(r[k]) * g / 100 * 10) / 10;
  return { kcal: Math.round(num(r.kcal) * g / 100), protein: f('protein'), carb: f('carb'), fat: f('fat') };
}
function calcProdNutr(p, servings, grams) {
  const sv = servings == null || servings === '' ? 1 : num(servings);
  if (!(sv > 0) || sv > 20) return null;
  let f;
  if (p.per === '100g') {
    const g = num(grams) || (num(p.sg) * sv);
    if (!(g > 0) || g > 3000) return null;
    f = g / 100;
  } else f = sv;
  const q = x => Math.round(x * 10) / 10;
  return { kcal: Math.round(num(p.kcal) * f), protein: q(num(p.protein) * f), carb: q(num(p.carb) * f), fat: q(num(p.fat) * f) };
}
let FOOD_IDX = null;
function catIdx() {
  if (!FOOD_CAT) return null;
  if (FOOD_IDX && FOOD_IDX.src === FOOD_CAT) return FOOD_IDX;
  const d = FOOD_CAT.d, items = [];
  d.prods.forEach(a => items.push({ t: 'prod', code: a[0], name: String(a[1] || ''), brand: String(a[2] || ''), per: a[4] === '100g' ? '100g' : 'serving',
    sg: num(a[5]), kcal: num(a[6]), protein: num(a[7]), carb: num(a[8]), fat: num(a[9]),
    key: [a[1], a[2], a[3], a[0]].join(' ').toLowerCase() }));
  d.refs.forEach(a => items.push({ t: a[1] === 'HOME' ? 'home' : 'ref', code: a[0], group: a[1], name: String(a[2] || ''), brand: '',
    kcal: num(a[4]), protein: num(a[5]), carb: num(a[6]), fat: num(a[7]), g: num(a[8]),
    key: [a[2], a[3], a[0]].join(' ').toLowerCase() }));
  const units = d.units.map(u => ({ unit: String(u[0] || ''), g: num(u[1]), applies: String(u[2] || '') }));
  FOOD_IDX = { src: FOOD_CAT, items, units };
  return FOOD_IDX;
}
function catFoodName(it) { return it.brand ? it.name + ' (' + it.brand + ')' : it.name; }
// หน่วยที่ตรงชัดเจนเพียงอันเดียว (applies มีชื่ออาหาร) → ใช้หน่วยนั้น ไม่งั้นใช้ 100 ก.
function catUnitFor(it, ix) {
  const nm = it.name.toLowerCase(), hit = ix.units.filter(u => {
    if (!(u.g > 0) || !u.applies) return false;
    const pq = parseQty('1 ' + u.unit);
    return pq.known && !pq.gram && u.applies.toLowerCase().split(/[,;/|\s]+/).some(a => a && nm.indexOf(a) >= 0);
  });
  return hit.length === 1 ? hit[0] : null;
}
// ค่าฐานของรายการ → รูปเดียวกับ log ในประวัติ (ใช้ได้ทั้งเพิ่มทันทีและเปิดฟอร์ม)
function catBase(i) {
  const ix = catIdx(), it = ix && ix.items[i]; if (!it) return null;
  const name = catFoodName(it);
  if (it.t === 'prod') {
    if (it.per === 'serving') {
      const n = calcProdNutr(it, 1, 0);
      return Object.assign({ log_id: 'cat:' + i, name, qty: '1 ที่', note: it.sg > 0 ? it.sg + ' ก.' : '' }, n);
    }
    const u = catUnitFor(it, ix), g = u ? u.g : 100, n = calcProdNutr(it, 1, g);
    return Object.assign({ log_id: 'cat:' + i, name, qty: u ? '1 ' + u.unit : '100 ก.', note: u ? g + ' ก.' : '' }, n);
  }
  if (it.t === 'home' && it.g > 0) return Object.assign({ log_id: 'cat:' + i, name, qty: '1 ที่', note: it.g + ' ก.' }, calcRefNutr(it, it.g));
  const u = catUnitFor(it, ix), g = u ? u.g : 100;
  return Object.assign({ log_id: 'cat:' + i, name, qty: u ? '1 ' + u.unit : '100 ก.', note: u ? g + ' ก.' : '' }, calcRefNutr(it, g));
}
function catAdd(i) { const l = catBase(i); if (l) pickAddBase(l, true); }
function catOpen(i) {
  const l = catBase(i); if (!l) return;
  openForm('food', P.meal);
  Object.assign(F, { name: l.name, qty: l.qty, kcal: l.kcal, protein: l.protein, carb: l.carb, fat: l.fat, note: l.note || '', date: P.date, time: pickTime(), back: 'pick' });
  initParts();
  render();
}
function catSearch(q, hist) {
  const ix = catIdx(), qs = foodKey(q).split(/\s+/).filter(Boolean);
  if (!ix || !qs.length) return [];
  const seen = {}; hist.forEach(o => { seen[foodKey(o.l.name)] = 1; });
  const out = { prod: [], home: [], ref: [] };
  ix.items.forEach((it, i) => {
    if (out[it.t].length >= 8 || seen[foodKey(catFoodName(it))]) return;
    if (qs.every(w => it.key.indexOf(w) >= 0)) out[it.t].push(i);
  });
  return [['ของซอง / แบรนด์', out.prod], ['เมนูประจำบ้าน', out.home], ['ตารางอ้างอิง', out.ref]].filter(x => x[1].length);
}
function catSectionsHtml(q, hist) {
  const ix = catIdx(); if (!ix) return '';
  return catSearch(q, hist).map(([title, ids]) => {
    const rows = ids.map(i => {
      const it = ix.items[i], l = catBase(i), key = pickKey(l), on = P.items[key];
      const act = on ? `<div class="pstep"><button type="button" class="ps-b" onclick="pickStep('cat:${i}',-1)" aria-label="ลดจำนวน">−</button><span class="ps-v">${fmtAmt(on.u.amt)}</span><button type="button" class="ps-b" onclick="pickStep('cat:${i}',1)" aria-label="เพิ่มจำนวน">+</button></div>`
        : `<button class="plus" onclick="catAdd(${i})" aria-label="เพิ่ม"><span>+</span></button>`;
      return `<div class="prow"><button class="pb" onclick="catOpen(${i})"><div class="t1">${esc(l.name)}</div>
        <div class="t2"><b style="color:var(--ink)">${fmt(l.kcal)} แคล</b> · ${esc(l.qty)}${it.t === 'ref' || it.t === 'home' && !(it.g > 0) ? ' · แตะชื่อเพื่อแก้ปริมาณ' : ''}</div><div class="mac">${macroTxt(l)}</div></button>${act}</div>`;
    }).join('');
    return `<div class="sec"><h3>${title}</h3></div><div class="card">${rows}</div>`;
  }).join('');
}
function pickScaleParts(b, r) {
  const ps = partsOf(b); if (ps.length < 2) return b.parts || '';
  return JSON.stringify(ps.map(p => ({ n: p.n, q: scaleQtyStr(p.q, r), k: Math.max(0, Math.round(num(p.k) * r)),
    p: Math.max(0, r1(num(p.p) * r)), c: Math.max(0, r1(num(p.c) * r)), f: Math.max(0, r1(num(p.f) * r)), s: scaleGrams(p.s, r) })));
}
function toggleFav(id) {
  const l = logs().find(x => x.log_id === id); if (!l) return;
  const k = foodKey(l.name); let f = favs();
  f = f.indexOf(k) >= 0 ? f.filter(x => x !== k) : f.concat([k]);
  sync('saveSettings', [{ favs: f }], () => { D.settings.favs = f; });
}
function pickEdit(id) {
  const l = logs().find(x => x.log_id === id); if (!l) return;
  openForm('food', P.meal);
  Object.assign(F, { name: l.name, qty: l.qty, kcal: l.kcal, protein: l.protein, carb: l.carb, fat: l.fat, parts: l.parts || '', date: P.date, time: pickTime(), back: 'pick' });
  initParts();
  render();
}
function pickNew(ai) {
  openForm('food', P.meal);
  Object.assign(F, { name: P.q.trim(), date: P.date, time: pickTime(), back: 'pick' });
  render();
  if (ai && F.name) aiEstimate();
}
// อาหารที่เคยกิน: ชื่อเดียวกันใช้ค่าล่าสุด เรียงตามที่กินบ่อย
function pastFoods() {
  const m = {};
  logs().filter(l => l.kind === 'food' && l.name).forEach(l => {
    const k = String(l.name).trim().toLowerCase();
    const o = m[k] || (m[k] = { n: 0, last: '' });
    o.n++; if ((l.date + l.time) >= o.last) { o.last = l.date + l.time; o.l = l; }
  });
  return Object.values(m).sort((a, b) => b.n - a.n || (a.last < b.last ? 1 : -1));
}
function suggHtml(q) {
  q = String(q || '').trim().toLowerCase();
  let list = pastFoods();
  if (q) list = list.filter(o => String(o.l.name).toLowerCase().indexOf(q) >= 0);
  list = list.slice(0, 8);
  if (!list.length) return `<div class="note">${q ? 'ยังไม่เคยจดอาหารชื่อนี้ — กดปุ่ม ✨ ประมาณด้านล่าง' : 'ยังไม่มี จดไปเรื่อย ๆ แล้วจะขึ้นตรงนี้'}</div>`;
  return list.map(o => `<button class="chip" onclick="useFood('${o.l.log_id}')">${esc(o.l.name)}<small>${esc(o.l.qty || '')} · ${fmt(num(o.l.kcal))} แคล</small></button>`).join('');
}
function suggest() { const el = document.getElementById('f_name'), box = document.getElementById('sugg'); if (el && box) box.innerHTML = suggHtml(el.value); }
function setField(n, v) { const el = document.getElementById('f_' + n); if (el) el.value = v; F[n] = v; }
function useFood(id) {
  const l = logs().find(x => x.log_id === id); if (!l) return;
  readForm();
  ['name', 'qty', 'kcal', 'protein', 'carb', 'fat'].forEach(n => setField(n, l[n] === '' || l[n] == null ? '' : l[n]));
  if (F) { F.parts = l.parts || ''; delete F._addPart; initParts(); }   // ใช้จานรวมเดิม = รายการย่อยตามไปด้วย · เมนูอื่น = ล้างของเก่า
  render(); toast('ใช้ค่าเดิมแล้ว แก้ปริมาณ/ตัวเลขได้');
}
function aiEstimate() {
  readForm();
  if (!F.name) return alert('ใส่ชื่ออาหารก่อน');
  F.parts = ''; initParts();   // AI ประมาณใหม่ทั้งจาน → รายการย่อยเดิมใช้ไม่ได้แล้ว
  const pb = document.getElementById('partsBox'); if (pb) pb.remove();
  if (!D.gemini) return alert('ยังไม่ได้ใส่รหัส Gemini — วันนี้ → ⚙️ ตั้งค่า');
  const btn = document.getElementById('aiBtn'), note = document.getElementById('aiNote');
  if (btn) { btn.disabled = true; btn.innerHTML = '<span class="spin sm"></span> กำลังประมาณ…'; }
  if (note) note.textContent = '';
  document.querySelectorAll('#app input').forEach(el => el.blur());
  api('estimateFood', [F.name, F.qty]).then(r => {
    if (tab !== 'add') return;
    ['qty', 'kcal', 'protein', 'carb', 'fat'].forEach(n => setField(n, r[n]));
    delete F._mbase;
    initSingleBase();
    renderFoodStep();
    updateSaveBtn();
    updateMacroFix();
    if (btn) { btn.disabled = false; btn.textContent = '✨ ประมาณใหม่'; }
    if (note) note.textContent = '≈ ค่าประมาณ' + (r.note ? ' · ' + r.note : '') + ' — แก้ตัวเลขได้ก่อนบันทึก';
  }).catch(e => {
    if (tab !== 'add') return;
    if (btn) { btn.disabled = false; btn.textContent = '✨ ประมาณ'; }
    if (e.auth || e.setup) return handleErr(e);
    alert(e.message);
  });
}
const EX_MET = [['เดินเร็ว', 4.8], ['เดินชิล', 3], ['เดินขึ้นบันได', 6.8], ['ปั่นอยู่กับที่ (เบา)', 4], ['ปั่นอยู่กับที่ (กลาง)', 6], ['ปั่นอยู่กับที่ (หนัก)', 8.5], ['ปั่นอยู่กับที่', 6], ['ปั่นจักรยาน (เบา)', 4], ['ปั่นจักรยาน (กลาง)', 6], ['ปั่นจักรยาน (หนัก)', 8.5], ['ปั่นจักรยาน', 6], ['วิ่ง', 8], ['ว่ายน้ำ', 6], ['เวทเทรนนิ่ง', 5], ['บอดี้เวท/วิดพื้น', 3.0],
  ['แอโรบิก', 6.5], ['แบดมินตัน', 5.5], ['ฟุตบอล', 7], ['งานไร่/งานสวน', 5], ['งานบ้าน', 3], ['โยคะ/ยืดเหยียด', 2.5]];
function bikeHrMet(name, avgHr) {
  if (!/ปั่น/.test(name || '') || !(num(avgHr) > 0)) return null;
  const age = ageOf(S());
  if (!(age > 0)) return null;
  const hrMax = 208 - 0.7 * age, pct = num(avgHr) / hrMax;
  if (pct < 0.60) return { met: 4.0, zone: 'Zone 1 เบา' };
  if (pct <= 0.75) return { met: 6.0, zone: 'Zone 2–3 กลาง' };
  return { met: 8.5, zone: 'Zone 4–5 หนัก' };
}
function exMet(name, avgHr) {
  const hr = bikeHrMet(name, avgHr);
  if (hr) return hr.met;
  if (!name) return 4;
  const e = EX_MET.find(x => x[0] === name) || EX_MET.find(x => name.indexOf(x[0]) >= 0) || EX_MET.find(x => x[0].indexOf(name) >= 0);
  return e ? e[1] : 4;
}
function exKcal(name, min, avgHr) { return Math.round(exMet(name, avgHr) * (latestW() || { weight: 100 }).weight * num(min) / 60); }
function exPrevTxt() {
  const name = F.name, min = num(F.minutes), k = num(F.kcal), eb = exEatback(), pct = Math.round(eb * 100);
  const hr = bikeHrMet(name, F.bike_hr);
  const backStr = v => eb === 0 ? 'ไม่คืนโควต้า (ตั้งค่า 0%)' : (eb === 0.5 ? 'บวกคืนโควต้าครึ่งเดียว' : 'บวกคืนโควต้า ' + pct + '%') + ' = +' + fmt(v * eb);
  if (k) return `ใช้ ${fmt(k)} แคล ตามที่กรอก · ${backStr(k)}${hr ? ` · ${hr.zone}` : ''}`;
  if (!min) return hr ? `HR ${num(F.bike_hr)} bpm = ${hr.zone} (${hr.met} MET) · ใส่จำนวนนาทีบนหัว แล้วแอปคิดแคลให้` : 'ใส่จำนวนนาทีบนหัว แล้วแอปคิดแคลให้';
  const w = (latestW() || { weight: 100 }).weight, kc = exKcal(name, min, F.bike_hr);
  return `≈ <b>${fmt(kc)} แคล</b> (${esc(name || 'ทั่วไป')} ${exMet(name, F.bike_hr)} MET${hr ? ' · ' + hr.zone : ''} × ${w} กก. × ${min} นาที) · ${backStr(kc)}`;
}
function exPrev() {
  readForm();
  const bx = document.getElementById('bikeExtra');
  if (bx) bx.style.display = /ปั่น/.test(F.name || '') ? '' : 'none';
  const el = document.getElementById('exPrev');
  if (el) el.innerHTML = exPrevTxt();
}
function readForm() {
  ['name', 'qty', 'kcal', 'protein', 'carb', 'fat', 'minutes', 'ml', 'weight', 'fat_pct', 'muscle', 'waist', 'date', 'time', 'note', 'bike_km', 'bike_gear', 'bike_hr'].forEach(n => {
    const el = document.getElementById('f_' + n); if (el) F[n] = el.value.trim();
  });
}
function saveForm() {
  if (!F) return;   // กดรัว: ฟอร์มถูกบันทึกและปิดไปแล้ว
  readForm();
  const o = Object.assign({}, F); delete o.back; delete o.placeholder;
  if (o.kind === 'food' && F._parts) {
    let ps = F._parts.map(p => ({ n: p.n, q: p.q, k: Math.max(0, Math.round(num(p.k))),
      p: Math.max(0, r1(num(p.p))), c: Math.max(0, r1(num(p.c))), f: Math.max(0, r1(num(p.f))), s: p.s }));
    const targetK = Math.max(0, Math.round(num(o.kcal)));
    const sumK = ps.reduce((a, p) => a + p.k, 0);
    if (ps.length >= 2 && targetK > 0 && sumK > 0 && targetK !== sumK) {
      const rk = targetK / sumK;
      const sumP = ps.reduce((a, p) => a + p.p, 0), sumC = ps.reduce((a, p) => a + p.c, 0), sumF = ps.reduce((a, p) => a + p.f, 0);
      const rp = sumP > 0 && num(o.protein) > 0 ? num(o.protein) / sumP : rk;
      const rc = sumC > 0 && num(o.carb) > 0 ? num(o.carb) / sumC : rk;
      const rf = sumF > 0 && num(o.fat) > 0 ? num(o.fat) / sumF : rk;
      ps = ps.map(p => ({ n: p.n, q: p.q, k: Math.max(0, Math.round(p.k * rk)),
        p: Math.max(0, r1(p.p * rp)), c: Math.max(0, r1(p.c * rc)), f: Math.max(0, r1(p.f * rf)), s: p.s }));
    }
    o.parts = ps.length >= 2 ? JSON.stringify(ps) : '';
  }
  Object.keys(o).forEach(k => { if (k.charAt(0) === '_') delete o[k]; });
  if (o.kind === 'food' && !o.name) return alert('ใส่ชื่ออาหาร');
  if (o.kind === 'weight' && !num(o.weight)) return alert('ใส่น้ำหนัก');
  if (o.kind === 'waist' && !num(o.waist)) return alert('ใส่รอบเอว');
  if (o.kind === 'exercise') {
    if (!o.name) return alert('ใส่ชื่อการออกกำลัง');
    if (!num(o.kcal) && num(o.minutes)) {
      o.kcal = exKcal(o.name, o.minutes, o.bike_hr);
    }
    if (/ปั่น/.test(o.name)) {
      const bits = [];
      if (num(o.bike_km) > 0) bits.push(`${o.bike_km} กม.`);
      if (o.bike_gear) bits.push(/เกียร์/.test(o.bike_gear) ? o.bike_gear : `เกียร์ ${o.bike_gear}`);
      if (num(o.bike_hr) > 0) bits.push(`HR เฉลี่ย ${Math.round(num(o.bike_hr))}`);
      if (bits.length) o.note = (o.note ? o.note + ' · ' : '') + bits.join(' · ');
    }
  }
  delete o.bike_km; delete o.bike_gear; delete o.bike_hr;
  if (!o.time) o.time = { breakfast: '08:00', lunch: '12:00', dinner: '18:30', snack: '15:00' }[o.meal] || '12:00';
  const back = F.back;
  delete o.back;
  if (!o.log_id) o.log_id = newLogId();
  if (o.kind === 'food' && !o.meal) o.meal = mealOf(o.time);
  ['kcal', 'protein', 'carb', 'fat', 'minutes', 'ml', 'weight', 'waist'].forEach(k => { if (o[k] !== '' && o[k] != null) o[k] = num(o[k]); });
  sync('saveLog', [o], () => {
    const i = D.log.findIndex(l => l.log_id === o.log_id);
    if (i >= 0) D.log[i] = Object.assign({}, D.log[i], o); else D.log.push(o);
    if (back === 'pick' && P) { const k = foodKey(o.name); P.added[k] = (P.added[k] || 0) + 1; } else dDate = o.date;
    F = null; tab = back === 'add' ? 'diary' : back || 'diary'; openRow = '';
  });
  document.getElementById('app').scrollTop = 0;
  toast('บันทึกแล้ว');
}
function cancelForm() { const b = F && F.back; F = null; go(b && b !== 'add' ? b : 'diary'); }
function delLog(id) {
  if (!confirm('ลบรายการนี้?')) return;
  sync('deleteLog', [id], () => {
    D.log = D.log.filter(l => l.log_id !== id); openRow = '';
    if (tab === 'add') { const b = F && F.back; F = null; tab = b && b !== 'add' ? b : 'diary'; }
  });
  toast('ลบแล้ว');
}

const MEAL_CLS = { breakfast: 'm-breakfast', lunch: 'm-lunch', dinner: 'm-dinner', snack: 'm-snack' };
function miniRing(p, today, fut) {
  const r = 14, c = 2 * Math.PI * r, q = Math.max(0, Math.min(1, p));
  const col = p > 1.05 ? '#ffb4a8' : '#9fe0c4';
  return `<svg viewBox="0 0 34 34" style="transform:rotate(-90deg)"><circle cx="17" cy="17" r="${r}" fill="none" stroke="rgba(255,255,255,.18)" stroke-width="4"/>
    ${fut ? '' : `<circle cx="17" cy="17" r="${r}" fill="none" stroke="${col}" stroke-width="4" stroke-linecap="round" stroke-dasharray="${(c * q).toFixed(1)} ${c.toFixed(1)}"/>`}</svg>`;
}
function weekStrip(sel, tg) {
  const d0 = new Date(sel + 'T12:00:00'), mon = addDays(sel, -((d0.getDay() + 6) % 7)), td = todayIso();
  const L = ['จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส', 'อา'];
  return `<div class="week">${L.map((n, i) => { const d = addDays(mon, i), t = totals(dayLogs(d)), fut = d > td;
    return `<button class="wd ${d === sel ? 'on' : ''} ${fut ? 'fut' : ''}" ${fut ? '' : `onclick="dDate='${d}';openRow='';render()"`}>${n}${miniRing(t.kcal / tgOn(tg, d).kcal, d === td, fut || !t.n)}<b>${new Date(d + 'T12:00:00').getDate()}</b></button>`; }).join('')}</div>`;
}
function statFloat(t, tg, extra) {
  const exK = exAll(t), eb = exEatback(), budget = tg.kcal + exK * eb, left = Math.round(budget - t.kcal), over = left < 0;
  const pe = Math.min(100, t.kcal / Math.max(budget, 1) * 100);
  return `<div class="float"><div class="stat3c"><div class="sc eat"><small>🍽️ กิน</small><b>${fmt(t.kcal)}</b></div><div class="sc ex"><small>🏃 ${t.step ? 'ออกกำลัง+ก้าว' : 'ออกกำลัง'}</small><b>${fmt(exK)}</b>${exK > 0 ? `<span class="sub">${exBackLbl()}</span>` : ''}</div>
      <div class="sc ${over ? 'over' : 'left'}"><small>${over ? '⚠️ เกิน' : '✅ เหลือ'}</small><b>${fmt(Math.abs(left))}</b><span class="sub">เป้า ${fmt(tg.kcal)}</span></div></div>
    <div class="kbar"><i style="width:${pe}%;background:${over ? 'linear-gradient(90deg,#f6a07a,#e2553a)' : 'linear-gradient(90deg,#9fe0c4,#2f9e78)'}"></i></div>${extra || ''}</div>`;
}

// ---------- ไดอารี่ ----------
function diaryHtml() {
  const tg = calcTarget(S(), undefined, dDate), list = dayLogs(dDate), t = dayT(dDate), si = stepInfo(dDate), dx = dailyOf(dDate);
  const meals = MEALS.map(([m, name, ic]) => {
    const it = list.filter(l => l.kind === 'food' && l.meal === m), k = it.reduce((s, l) => s + num(l.kcal), 0);
    return `<div class="meal ${MEAL_CLS[m]}"><div class="mh"><div class="mi">${ic}</div><b>${name}</b><span>${it.length ? fmt(k) + ' <small>แคล</small>' : ''}</span></div>
      ${it.map(l => logRow(l)).join('')}<button class="addr" onclick="openPick('${m}')">＋ เพิ่ม${name}</button></div>`;
  }).join('');
  const ex = list.filter(l => l.kind === 'exercise'), wt = list.filter(l => l.kind === 'weight');
  const wg = num(S().water_goal) || 2500;
  return `<div class="hd tall"><div class="hd-in">
      <div class="hd-top"><button class="hd-btn" style="width:40px;height:40px" onclick="shiftDay(-1)" aria-label="วันก่อนหน้า">‹</button><label class="dnav" style="position:relative;justify-content:flex-start;min-width:0"><b style="text-align:left;font-size:18px;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">📒 ${dayLabel(dDate)} ▾</b>
          <input type="date" value="${dDate}" max="${todayIso()}" onchange="if(this.value){dDate=this.value;openRow='';render()}" style="position:absolute;inset:0;opacity:0;width:100%"></label>
        <button class="hd-btn" style="width:40px;height:40px${dDate >= todayIso() ? ';opacity:.35' : ''}" onclick="shiftDay(1)" ${dDate >= todayIso() ? 'disabled' : ''} aria-label="วันถัดไป">›</button>
        <button class="hd-btn" onclick="openPick()" aria-label="เพิ่ม">＋</button></div>
      ${weekStrip(dDate, tg)}
    </div></div>
    <div class="wrap">${statFloat(t, tg)}
      ${meals}
      <div class="meal m-ex"><div class="mh"><div class="mi">🏃</div><b>ออกกำลัง</b><span>${ex.length ? fmt(t.ex) + ' <small>แคล</small>' : ''}</span></div>
        ${ex.map(l => logRow(l)).join('')}<button class="addr" onclick="openForm('exercise')">＋ เพิ่มการออกกำลัง</button></div>
      ${si || (dx && num(dx.sleep_min) > 0) || gmRow(dDate) ? `<div class="meal m-step"><div class="mh"><div class="mi">👣</div><b>ก้าว · การนอน</b><span>${si && si.kcal && exEatback() > 0 ? '+' + fmt(si.kcal * exEatback()) + ' <small>แคล</small>' : ''}</span></div>
        ${si ? `<div class="row"><div class="ico">👣</div><div class="grow"><div class="t1">เดิน ${fmt(si.steps)} ก้าว</div><div class="t2">เกินปกติ ${fmt(si.extra)} ก้าว · ${exBackLbl()}</div></div><div class="amt">${exEatback() > 0 ? '+' + fmt(si.kcal * exEatback()) : '0'} <small>แคล</small></div></div>` : ''}
        ${dx && num(dx.sleep_min) > 0 ? `<div class="row"><div class="ico">😴</div><div class="grow"><div class="t1">นอน ${sleepTxt(dx.sleep_min)}</div>${sleepRange(dx) ? `<div class="t2">คืนก่อน ${esc(sleepRange(dx))}</div>` : ''}</div></div>` : ''}${gmRow(dDate)}</div>` : ''}
      <div class="meal m-water"><div class="mh"><div class="mi">💧</div><b>น้ำ</b><span>${fmt(t.water)} <small>/ ${fmt(wg)} มล.</small></span></div>
        <div class="wmini"><div class="bar"><i style="width:${Math.min(100, t.water / wg * 100)}%"></i></div>${t.water ? `<button class="wsm" onclick="water(-1)">−</button>` : ''}<button class="wsm" onclick="water(250)">+250</button></div></div>
      <div class="meal m-weight"><div class="mh"><div class="mi">⚖️</div><b>น้ำหนัก</b><span>${wt.length ? num(wt[wt.length - 1].weight) + ' <small>กก.</small>' : ''}</span></div>
        ${wt.map(l => logRow(l)).join('')}${wt.length ? '' : `<button class="addr" onclick="openForm('weight')">＋ บันทึกน้ำหนัก</button>`}</div>
    </div>`;
}
