// ลดพุง: แกนกลาง (API/คิว sync · state · ตัวช่วย · ตัวคำนวณ · Router · UI กลาง · โหลด/อัปเดต) · แยกจาก index.html · ต้องโหลดเป็นไฟล์แรก
// ===== เชื่อมกับ Apps Script =====
const API_URL = 'https://script.google.com/macros/s/AKfycbzh7rtLdGZsLiAxsb4vaAZrMLoRUB5jLt27X9tYF2GRJSmtFwJe61v-JlTqsIXpMc6y/exec';
const KEY_STORE = 'lp_key', DATA_STORE = 'lp_data', UI_STORE = 'lp_ui', PROF_STORE = 'lp_profile', PT_STORE = 'lp_pt_';
const KEY_MIN = 12;   // ตรงกับ KEY_MIN_ ใน gas/Api.gs
const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const FOOD_CAT_STORE = 'lp_food_cat', FOOD_CAT_TTL = 7 * 864e5, FOOD_CAT_MAX = 300000;   // แคชฐานอาหาร: อายุ 7 วัน · เกิน 300,000 ตัวอักษรเก็บในหน่วยความจำอย่างเดียว
// พื้นที่เต็ม: ทิ้งแคชฐานอาหาร (สร้างใหม่ได้) แล้วเขียนซ้ำ 1 ครั้ง กันคิว lp_q / ข้อมูลหลักหาย
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {
  if (k === FOOD_CAT_STORE) return;
  try { localStorage.removeItem(FOOD_CAT_STORE); localStorage.setItem(k, v); } catch (e2) {}
} };
const curProfile = () => lsGet(PROF_STORE) || 'p1';
const dataKey = () => curProfile() === 'p1' ? DATA_STORE : (DATA_STORE + '_' + curProfile());
const queueKey = () => curProfile() === 'p1' ? QUEUE_STORE : (QUEUE_STORE + '_' + curProfile());
const isKbMode = () => !!(S().modes && S().modes.kb) || !!(((D && D.profiles || []).find(p => p.id === curProfile()) || {}).modes || {}).kb;
const isBpMode = () => !!(S().modes && S().modes.bp) || !!(((D && D.profiles || []).find(p => p.id === curProfile()) || {}).modes || {}).bp;
const isPcosMode = () => !!(S().modes && S().modes.pcos) || !!(((D && D.profiles || []).find(p => p.id === curProfile()) || {}).modes || {}).pcos;
const isTtcMode = () => !!(S().modes && S().modes.ttc) || !!(((D && D.profiles || []).find(p => p.id === curProfile()) || {}).modes || {}).ttc;
const isCycMode = () => isPcosMode() || isTtcMode();
const profSex = () => ((((D && D.profiles) || []).find(p => p.id === curProfile()) || {}).sex) || S().sex || '';
const SUP_MAX = 6;
const supItems = () => (Array.isArray(S().sup_list) ? S().sup_list : []).filter(i => i && i.id && i.name && /^\d{2}:\d{2}$/.test(String(i.at)));
// ความคืบหน้าสู่เป้า: 0–100 (ตั้งต้น w0 → เป้า goal) · ค่าไม่ถูกต้อง = null
function wpProgress(w0, goal, avg7) {
  w0 = Number(w0); goal = Number(goal); avg7 = Number(avg7);
  if (!(w0 > goal) || !(goal > 0) || !isFinite(avg7)) return null;
  return Math.max(0, Math.min(100, (w0 - avg7) / (w0 - goal) * 100));
}
const hm2 = t => { const m = String(t == null ? '' : t).trim().match(/^(\d{1,2}):(\d{2})/); return m ? ('0' + m[1]).slice(-2) + ':' + m[2] : ''; };
function bpLevel(sys, dia, sysMax, diaMax, hasSym) {
  if (hasSym || Math.max(sys, sysMax || 0) >= 180 || Math.max(dia, diaMax || 0) >= 110) return 'red';
  if (sys >= 135 || dia >= 85) return 'orange';
  return 'green';
}
const isWatchDev = () => (S().device === 'watch') || (((D && D.profiles || []).find(p => p.id === curProfile()) || {}).device === 'watch');
(function () {
  const m = location.search.match(/[?&]k=([^&]+)/);
  if (m) { lsSet(KEY_STORE, decodeURIComponent(m[1])); history.replaceState(null, '', location.pathname + location.hash); }
})();

// คำขอที่ส่งซ้ำได้ไม่เกิดข้อมูลเบิ้ล → เน็ตหลุดแล้วลองใหม่เองหนึ่งครั้ง
const API_SAFE = ['getAll', 'getTip', 'aiPlan', 'estimateFood', 'getPhoto', 'getFoodCatalog'];
// ฐานอาหารย่อ (refs/prods/units) สำหรับค้นในหน้า pick · โหลดเมื่อเปิดหน้า pick เท่านั้น · โหลดไม่ได้ = คืน null ไม่โยน error
let FOOD_CAT = null, FOOD_CAT_BUSY = null, FOOD_CAT_ERR = false;
function foodCatValid(c) {
  return !!(c && c.p === curProfile() && c.d && Array.isArray(c.d.refs) && Array.isArray(c.d.prods) && Array.isArray(c.d.units) && Date.now() - c.at < FOOD_CAT_TTL);
}
function loadFoodCatalog(force) {
  if (!force && foodCatValid(FOOD_CAT)) return Promise.resolve(FOOD_CAT);
  if (!force) {
    try { const c = JSON.parse(lsGet(FOOD_CAT_STORE) || 'null'); if (foodCatValid(c)) { FOOD_CAT = c; return Promise.resolve(c); } } catch (e) {}
  }
  if (FOOD_CAT_BUSY) return FOOD_CAT_BUSY;
  FOOD_CAT_ERR = false;
  const p0 = curProfile();
  FOOD_CAT_BUSY = api('getFoodCatalog', []).then(d => {
    const c = { p: p0, at: Date.now(), d: { refs: (d && d.refs) || [], prods: (d && d.prods) || [], units: (d && d.units) || [] } };
    FOOD_CAT = c;
    const js = JSON.stringify(c);
    if (js.length <= FOOD_CAT_MAX) lsSet(FOOD_CAT_STORE, js); else { try { localStorage.removeItem(FOOD_CAT_STORE); } catch (e) {} }
    return c;
  }).catch(() => { FOOD_CAT_ERR = true; return null; }).finally(() => { FOOD_CAT_BUSY = null; });
  return FOOD_CAT_BUSY;
}
let apiLive = 0;
function api(fn, args, again, opts) {
  apiLive++;
  return api1(fn, args, opts && opts.ctrl).finally(() => { apiLive--;  })
    .catch(e => { if (e.net && !again && !(opts && opts.ctrl && opts.ctrl.signal.aborted) && API_SAFE.indexOf(fn) >= 0) return new Promise(r => setTimeout(r, 1500)).then(() => api(fn, args, true, opts)); throw e; });
}
function api1(fn, args, extCtrl) {
  const ctrl = extCtrl || new AbortController();
  const timer = setTimeout(() => ctrl.abort(), fn === 'coachSend' || fn === 'getTip' || fn === 'comparePhotos' ? 150000 : 60000);
  return fetch(API_URL, {
    method: 'POST', redirect: 'follow', signal: ctrl.signal,
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ fn: fn, args: args || [], k: lsGet(KEY_STORE) || '', p: curProfile(), pt: lsGet(PT_STORE + curProfile()) || '' })
  })
    .catch(e => { const x = new Error(e.name === 'AbortError' ? 'หมดเวลาเชื่อมต่อ สัญญาณอาจอ่อน ลองใหม่' : 'เชื่อมต่อไม่ได้ ตรวจสอบเน็ต'); x.net = true; x.aborted = e.name === 'AbortError'; throw x; })
    .then(r => r.json().catch(() => { throw new Error('เซิร์ฟเวอร์ตอบผิดรูปแบบ (สคริปต์อาจยังไม่ได้อนุญาตสิทธิ์)'); }))
    .then(j => {
      if (!j.ok) { const e = new Error(j.error || 'เกิดข้อผิดพลาด'); e.auth = /^AUTH/.test(j.error || ''); e.pinAuth = /^PIN_AUTH/.test(j.error || ''); e.setup = /^SETUP/.test(j.error || ''); e.lock = /^LOCK/.test(j.error || ''); throw e; }
      return j.result;
    })
    .finally(() => clearTimeout(timer));
}
function run(fn, args, msg, after) {
  busy(msg || 'กำลังบันทึก…');
  return api(fn, args).then(d => { busy(false); if (d && d.log) setData(d); if (after) after(d); return d; })
    .catch(e => { busy(false); handleErr(e); throw e; });
}
// ===== บันทึกแบบไม่ต้องรอ: เปลี่ยนจอทันที แล้วส่งเข้าชีตเบื้องหลังทีละคำสั่ง =====
// คิวเก็บใน localStorage ด้วย (lp_q): iOS พักแอปตอนล็อกจอ/สลับแอป ถ้าคิวอยู่แค่ในหน่วยความจำ รายการที่ยังส่งไม่ทันจะหาย
// ลบออกจากคิวเมื่อส่งสำเร็จหรือถูกปฏิเสธเท่านั้น · เน็ตหลุดนาน/ถูกล็อก = เก็บไว้ ส่งต่อเมื่อเปิดแอป/เน็ตกลับ
const QUEUE_STORE = 'lp_q';
const loadQ = () => { try { const q = JSON.parse(lsGet(queueKey()) || '[]'); return Array.isArray(q) ? q : []; } catch (e) { return []; } };
let syncQ = loadQ();
let syncing = false, syncWait = null;
const saveQ = () => { if (syncQ.length) lsSet(queueKey(), JSON.stringify(syncQ)); else { try { localStorage.removeItem(queueKey()); } catch (e) {} } };
// เมนูซ้ำที่รอรอกดยืนยัน: เก็บแยกตามโปรไฟล์ ไม่หายเมื่อรีโหลด
const dupKey = p => (p || curProfile()) === 'p1' ? 'lp_dup' : 'lp_dup_' + (p || curProfile());
const loadDups = p => { try { const q = JSON.parse(lsGet(dupKey(p)) || '[]'); return Array.isArray(q) ? q : []; } catch (e) { return []; } };
function saveDups(list, p) { if (list.length) lsSet(dupKey(p), JSON.stringify(list)); else { try { localStorage.removeItem(dupKey(p)); } catch (e) {} } }
function addDups(items, p) {
  const ids = {}; items.forEach(o => ids[o.log_id] = 1);
  saveDups(loadDups(p).filter(o => !ids[o.log_id]).concat(items), p);
}
function dropDup(id, p) { const l = loadDups(p), rest = l.filter(o => o.log_id !== id); if (rest.length !== l.length) saveDups(rest, p); }
function dupSave(id) {
  const o = loadDups().find(x => x.log_id === id);
  if (!o) return;
  dropDup(id);
  sync('saveLog', [Object.assign({}, o, { force_dup: true })], () => { D.log = D.log.filter(l => l.log_id !== id).concat([o]); });
}
function dupDrop(id) { dropDup(id); render(); }
function dupBar() {
  const list = loadDups();
  if (!list.length) return '';
  return `<div class="alert warn dupbar" style="margin:8px 12px">⚠️ เมนูซ้ำกับที่จดไว้ ยังไม่บันทึก${list.map(o => `<div class="duprow" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:6px"><span style="flex:1;min-width:140px">${esc(o.name)} · ${fmt(o.kcal)} แคล · ${thDate(o.date)} ${esc(o.time || '')}</span>
    <button class="btn sm pri" onclick="dupSave('${esc(o.log_id)}')">บันทึกซ้ำ</button><button class="btn sm" onclick="dupDrop('${esc(o.log_id)}')">ไม่บันทึก</button></div>`).join('')}</div>`;
}
function sync(fn, args, local) {
  // เก็บ D ที่แก้แล้วด้วย: iOS ปิดแอปแล้วเปิดใหม่ตอนออฟไลน์ รายการที่รอส่งต้องยังเห็นบนจอ
  if (local) { local(); render(); if (D) lsSet(dataKey(), JSON.stringify(D)); }
  syncQ.push([fn, args]); saveQ(); pumpSync();
}
function syncLater(ms, msg) {
  const dot = document.getElementById('syncdot');
  dot.style.display = 'block'; dot.textContent = msg;
  clearTimeout(syncWait); syncWait = ms ? setTimeout(() => { syncWait = null; pumpSync(); }, ms) : null;
}
function pumpSync() {
  const dot = document.getElementById('syncdot');
  if (syncing) return;
  if (!syncQ.length) { dot.style.display = 'none'; return; }
  clearTimeout(syncWait); syncWait = null;
  syncing = true; dot.style.display = 'block'; dot.textContent = 'กำลังบันทึก…';
  const p0 = curProfile();
  const job = syncQ[0], [fn, args] = job;
  const done = () => {
    if (curProfile() === p0) { if (syncQ[0] === job) syncQ.shift(); saveQ(); }
    else {
      try {
        const k = p0 === 'p1' ? QUEUE_STORE : (QUEUE_STORE + '_' + p0);
        const q = JSON.parse(lsGet(k) || '[]');
        if (Array.isArray(q) && q.length) { q.shift(); if (q.length) lsSet(k, JSON.stringify(q)); else localStorage.removeItem(k); }
      } catch (e) {}
    }
  };
  api(fn, args).then(d => {
    syncing = false; pumpSync.tries = 0; done();
    if (fn === 'saveLog') { if (d && d.dup) addDups([args[0]], p0); else dropDup(args[0].log_id, p0); }
    if (fn === 'deleteLog') dropDup(args[0], p0);
    if (curProfile() !== p0) { pumpSync(); return; }
    if (d && d.dup && fn === 'saveLog') {
      if (D && D.log) { D.log = D.log.filter(l => l.log_id !== d.log_id); lsSet(dataKey(), JSON.stringify(D)); if (tab !== 'add' && tab !== 'set') render(); }
      toast('ยังไม่บันทึก: ' + (d.name || 'เมนูนี้') + ' ซ้ำกับที่จดไว้ · กดยืนยันได้ด้านบน');
      pumpSync(); return;
    }
    // ใช้ข้อมูลจากชีตเมื่อไม่มีอะไรค้างส่ง (กันจอกระพริบย้อนกลับ)
    if (!syncQ.length && d && d.log && !pending) { const sc = document.getElementById('app').scrollTop; D = Object.assign(d, { tip: d.tip || (D && D.tip) }); lsSet(dataKey(), JSON.stringify(D)); if (tab !== 'add' && tab !== 'set') { render(); document.getElementById('app').scrollTop = sc; } }
    pumpSync();
  }).catch(e => {
    syncing = false;
    if (curProfile() !== p0) { pumpSync(); return; }
    // เน็ตหลุด: ลองซ้ำเอง 4 ครั้ง (ทุกคำสั่งส่งซ้ำได้ไม่เบิ้ล — ใช้ id จากฝั่งเว็บ) แล้วเก็บไว้รอเน็ตกลับ ไม่ทิ้ง
    if (e.net) {
      pumpSync.tries = (pumpSync.tries || 0) + 1;
      if (pumpSync.tries <= 4) return syncLater([2000, 4000, 8000, 15000][pumpSync.tries - 1], 'สัญญาณหลุด กำลังลองใหม่…');
      pumpSync.tries = 0;
      return syncLater(60000, `ยังไม่ได้ส่ง ${syncQ.length} รายการ · จะส่งเองเมื่อเน็ตกลับ`);
    }
    pumpSync.tries = 0;
    // LOCK = เซิร์ฟเวอร์ปิดรับชั่วคราว → เก็บคิวไว้ ส่งใหม่หลัง 10 นาที (ไม่เด้งหน้าใส่รหัส)
    if (e.lock) { pumpSync.lockUntil = Date.now() + 600000; alert(e.message + '\nรายการที่จดไว้ยังอยู่ จะส่งเองเมื่อครบเวลา'); return syncLater(600000, `รอส่ง ${syncQ.length} รายการ (ระบบปิดรับชั่วคราว)`); }
    // รหัสผิด/ยังไม่ตั้งค่า: เก็บคิวไว้ ใส่รหัสใหม่แล้ว load() จะส่งต่อเอง
    if (e.auth || e.setup) { syncLater(0, `รอส่ง ${syncQ.length} รายการ`); return handleErr(e); }
    // รายการนี้รายการเดียวถูกปฏิเสธ (เช่นค่าผิดช่วง) → ทิ้งเฉพาะตัวนี้ ส่งที่เหลือในคิวต่อ
    done();
    alert('บันทึกไม่สำเร็จ 1 รายการ: ' + e.message + (syncQ.length ? '\nรายการอื่นกำลังส่งต่อ' : '\nโหลดข้อมูลล่าสุดจากชีตใหม่'));
    if (syncQ.length) pumpSync(); else { dot.style.display = 'none'; load(true); }
  });
}
// กลับเข้าแอป / เน็ตกลับ → ส่งที่ค้าง
const syncResume = () => { if (syncQ.length && !syncing && !(Date.now() < (pumpSync.lockUntil || 0))) { pumpSync.tries = 0; pumpSync(); } };
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') syncResume(); });
window.addEventListener('online', syncResume);
// เวลา + ลำดับ + สุ่ม 4 หลัก (เดิมสุ่ม 0–1295 → กดเลือกอาหารหลายอย่างรัวๆ มีโอกาสได้ id ซ้ำ แถวทับกัน)
let logSeq = 0;
function newLogId() {
  logSeq = (logSeq + 1) % 1296;
  return 'L' + Date.now().toString(36).toUpperCase() + logSeq.toString(36).toUpperCase().padStart(2, '0') +
    Math.floor(Math.random() * 1679616).toString(36).toUpperCase().padStart(4, '0');
}
function handleErr(e) {
  if (e.pinAuth) { try { localStorage.removeItem(PT_STORE + curProfile()); } catch (x) {} return showPinBox(curProfile()); }
  if (e.auth) return showKeyBox();
  if (e.setup) return showSetup();
  alert(e.message);
}

// ===== สถานะ / ตัวช่วย =====
let D = null, tab = 'today', dDate = '', openRow = '', sumRange = 90, netErr = '';
const TH_M = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const TH_D = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];
const MEALS = [['breakfast', 'เช้า', '🌅'], ['lunch', 'กลางวัน', '☀️'], ['dinner', 'เย็น', '🌙'], ['snack', 'ของว่าง', '🍪']];
const FORM_KINDS = ['food', 'exercise', 'water', 'weight'];
const KIND = { food: ['อาหาร', '🍚'], exercise: ['ออกกำลัง', '🏃'], water: ['น้ำ', '💧'], weight: ['น้ำหนัก', '⚖️'], fast: ['อดอาหาร', '⏱️'], waist: ['รอบเอว', '📏'], caff: ['งดคาเฟอีน', '☕'] };
// สัดส่วนแมโคร: โปรตีนคงที่ 2 ก./กก. มวลไม่รวมไขมัน · เปลี่ยนแค่ % ไขมัน ที่เหลือเป็นคาร์บ (ตรงกับ SPLIT_ ใน GAS)
const SPLIT = [['bal', 'สมดุล', 0.30], ['low', 'คาร์บต่ำ', 0.40], ['high', 'คาร์บสูง', 0.20]];
const splitOf = s => SPLIT.find(x => x[0] === s.macro_split) || SPLIT[0];
const ACT = [[1.2, 'นั่งทำงาน', 'แทบไม่ได้เดิน'], [1.375, 'เดินบ้าง', 'งานยืน/เดินบางช่วง'], [1.55, 'เดินทั้งวัน', 'งานใช้แรงปานกลาง'], [1.725, 'ใช้แรงหนัก', 'งานไร่/ยกของทั้งวัน']];
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// เลขไทย ๐–๙ ได้ · "75,5" (คอมมา + 1–2 หลัก) = ทศนิยม · "1,500" = หลักพัน (ตรงกับ numStr_ ใน GAS)
const num = x => {
  let s = String(x == null ? '' : x).trim().replace(/[๐-๙]/g, d => String(d.charCodeAt(0) - 0x0E50));
  s = /^-?\d+,\d{1,2}$/.test(s) ? s.replace(',', '.') : s.replace(/,/g, '');
  const n = Number(s); return isFinite(n) ? n : 0;
};
const r1 = n => Math.round(n * 10) / 10;
const fmt = n => Math.round(n).toLocaleString('en-US');
const isTrue = x => x === true || String(x).toUpperCase() === 'TRUE';
// วันนี้ (เวลาไทย) — ใช้ค่าที่ใหม่กว่าระหว่างนาฬิกาเครื่องกับ D.today จากชีต
// (เดิมใช้ D.today ที่แคชไว้ เปิดแอปหลังเที่ยงคืนตอนเน็ตช้า/ออฟไลน์จะค้างเป็นเมื่อวาน และจดลงวันผิด)
function bkkToday() { return new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10); }
function todayIso() { const dev = bkkToday(); return D && D.today && D.today > dev ? D.today : dev; }
function isoOf(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function addDays(iso, k) { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + k); return isoOf(d); }
function dayDiff(a, b) { return Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 864e5); }
function planWeek(td) {
  const st = S().plan_start;
  if (!st || !/^\d{4}-\d{2}-\d{2}$/.test(String(st))) return null;
  return Math.max(1, Math.min(50, Math.floor(dayDiff(st, td || todayIso()) / 7) + 1));
}
let planStartEdit = false;
function setPlanStart(iso) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(iso || '')) || isNaN(new Date(iso + 'T12:00:00')) || iso > todayIso()) { toast('วันที่ไม่ถูกต้อง'); return; }
  sync('saveSettings', [{ plan_start: iso }], () => { D.settings.plan_start = iso; });
  D.settings.plan_start = iso; planStartEdit = false;
  toast('ตั้งวันเริ่มแผนแล้ว (สัปดาห์ที่ ' + planWeek() + '/50)'); keepScroll();
}
function savePlanStartEdit() { const el = document.getElementById('psDate'); setPlanStart(el && el.value); }
function thDate(iso, withDay) {
  if (!iso) return '';
  const d = new Date(iso + 'T12:00:00');
  return (withDay ? TH_D[d.getDay()] + ' ' : '') + d.getDate() + ' ' + TH_M[d.getMonth()] + ' ' + String(d.getFullYear() + 543).slice(2);
}
function dayLabel(iso) {
  const t = todayIso();
  if (iso === t) return 'วันนี้';
  if (iso === addDays(t, -1)) return 'เมื่อวาน';
  return thDate(iso, true);
}
function nowHM() { const d = new Date(); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }
function mealOf(hm) {
  const [h, m] = String(hm || nowHM()).split(':').map(Number); const x = h + (m || 0) / 60;
  return x >= 4 && x < 10.5 ? 'breakfast' : x < 14.5 && x >= 10.5 ? 'lunch' : x >= 17 && x < 21 ? 'dinner' : 'snack';
}

// โหลดข้อมูลเสร็จ (เปิดแอป/กลับเข้าแอป/กดจากแจ้งเตือน): วาดจอใหม่เฉพาะเมื่อข้อมูลเปลี่ยน
// เดิมวาดใหม่ทุกครั้ง ~2–5 วิหลังเปิด → ปุ่มที่กำลังแตะหายใต้นิ้ว ฟอร์มที่เพิ่งเปิดถูกล้าง = รู้สึกว่าแอปค้าง (1 ธ.ค. 69)
let touchAt = 0, touchOn = false, renderWait = null;
document.addEventListener('touchstart', () => { touchOn = true; touchAt = Date.now(); }, { passive: true, capture: true });
// touchcancel: iPhone ยิงแทน touchend เมื่อปัดขอบจอ/ดึงศูนย์ควบคุม — ไม่ปล่อยค่า = รอวาดไม่จบ
const touchOff = e => { if (!e.touches || !e.touches.length) touchOn = false; touchAt = Date.now(); };
document.addEventListener('touchend', touchOff, { passive: true, capture: true });
document.addEventListener('touchcancel', touchOff, { passive: true, capture: true });
function renderSoon() {
  clearTimeout(renderWait);
  // touchOn ค้างได้ถ้า iOS ไม่ยิง touchend (ปัดขอบจอ/สลับแอป) → รอไม่เกิน 4 วิ
  if ((touchOn && Date.now() - touchAt < 4000) || Date.now() - touchAt < 500) { renderWait = setTimeout(renderSoon, 300); return; }   // รอนิ้วปล่อยก่อน
  // ฟอร์มจดเปิดอยู่ หรือกำลังพิมพ์ในจอ (ค้นหา/ตั้งค่า): ไม่วาดทับ (ข้อมูลใหม่อยู่ใน D แล้ว เห็นตอนแตะครั้งถัดไป)
  const app = document.getElementById('app'), ae = document.activeElement;
  if ((tab === 'add' && F) || (ae && app.contains(ae) && /INPUT|TEXTAREA|SELECT/.test(ae.tagName))) { renderWait = null; return; }
  renderWait = null; const sc = app.scrollTop; render(); app.scrollTop = sc;
}
// soft = โหลดเบื้องหลัง (load) · ที่เหลือ (บันทึก/โค้ชตอบ/รูป) วาดทันทีแบบเดิม เพราะโค้ดต่อจากนั้นต้องใช้จอใหม่
function setData(d, soft) {
  if (d.needsSetup) { D = d; render(); return showSetup(); }
  // getAll ส่ง now (เวลาเครื่องเซิร์ฟเวอร์) เปลี่ยนทุกนาที → ตัดออกก่อนเทียบ ไม่งั้นนับว่า "เปลี่ยน" ทุกครั้ง
  const noNow = s => String(s || '').replace(/"now":"[^"]*"/, '');
  const js = JSON.stringify(d), same = D && !D.needsSetup && noNow(js) === noNow(lsGet(dataKey()));
  D = d;
  lsSet(dataKey(), js);
  if (!dDate) dDate = d.today;
  if (!soft) { clearTimeout(renderWait); renderWait = null; render(); }
  else if (!same) renderSoon();
}
const S = () => D.settings || {};
const logs = () => D.log || [];
const dayLogs = iso => logs().filter(l => l.date === iso).sort((a, b) => String(a.time) < String(b.time) ? -1 : 1);
// วันที่จดอาหารไม่ครบ (มื้อเดียว หรือต่ำกว่าครึ่งเป้า) — ไม่นับว่ากินน้อย
function partialDay(d, tg) { const f = dayLogs(d).filter(l => l.kind === 'food'), m = {}; f.forEach(l => m[l.meal || l.time] = 1); return f.length > 0 && (Object.keys(m).length < 2 || totals(f).kcal < tg.kcal * 0.5); }
function totals(list) {
  const t = { kcal: 0, protein: 0, carb: 0, fat: 0, ex: 0, exMin: 0, water: 0, n: 0 };
  list.forEach(l => {
    if (l.kind === 'food') { t.kcal += num(l.kcal); t.protein += num(l.protein); t.carb += num(l.carb); t.fat += num(l.fat); t.n++; }
    if (l.kind === 'exercise') { t.ex += num(l.kcal); t.exMin += num(l.minutes); }
    if (l.kind === 'water') t.water += num(l.ml);
  });
  return t;
}
function weights() {
  return logs().filter(l => l.kind === 'weight' && num(l.weight) > 0).sort((a, b) => (a.date + a.time) < (b.date + b.time) ? -1 : 1);
}
// วันละค่า (ค่าล่าสุดของวัน)
function dailyWeights() {
  const m = {};
  weights().forEach(w => { m[w.date] = { date: w.date, w: num(w.weight), f: num(w.fat_pct) || 0 }; });
  return Object.values(m).sort((a, b) => a.date < b.date ? -1 : 1);
}
// น้ำหนักใหม่ไม่มี % ไขมัน → ถือว่ามวลไม่รวมไขมันเท่าครั้งล่าสุดที่วัด (ลดแต่ไขมัน — เวท + โปรตีนพอ) แล้วคิด % ใหม่ (ตรงกับ fatCarry_ ใน GAS)
function fatCarry(w, fw, ff) {
  if (!(ff > 0)) return 0;
  if (!(fw > 0) || fw === w) return ff;
  const lbm = fw * (1 - ff / 100), f = (1 - lbm / w) * 100;
  return f > 5 && f < 60 ? Math.round(f * 10) / 10 : ff;
}
// ค่าเฉลี่ยน้ำหนัก/% ไขมัน 14 วันล่าสุด (นับจากวันที่ชั่งล่าสุด) ใช้คิดเป้าแคล · เป้าจึงไม่เหวี่ยงตามตาชั่งรายวัน (ตรงกับ bodyAvg_ ใน GAS)
const BODY_AVG_DAYS = 14;
function bodyAvg(ws) {
  ws = (ws || []).filter(x => num(x.weight) > 0); if (!ws.length) return null;
  const last = ws[ws.length - 1];
  const from = new Date(new Date(last.date + 'T12:00:00Z').getTime() - (BODY_AVG_DAYS - 1) * 864e5).toISOString().slice(0, 10);
  let lfw = 0, lff = 0, sw = 0, nw = 0, sf = 0, nf = 0;
  ws.forEach(x => {
    const w = num(x.weight), f0 = num(x.fat_pct);
    if (f0 > 0) { lfw = w; lff = f0; }
    if (x.date < from) return;
    sw += w; nw++;
    const f = fatCarry(w, lfw, lff); if (f > 0) { sf += f; nf++; }
  });
  return { date: last.date, weight: Math.round(sw / nw * 10) / 10, fat_pct: nf ? Math.round(sf / nf * 10) / 10 : 0, n: nw, avg: true };
}
function latestW() {
  const ws = weights(); if (!ws.length) return null;
  const last = ws[ws.length - 1], lf = ws.filter(w => num(w.fat_pct) > 0).pop();
  return { date: last.date, weight: num(last.weight), fat_pct: fatCarry(num(last.weight), lf && num(lf.weight), lf && num(lf.fat_pct)), muscle: num(last.muscle) };
}

// ===== ก้าวเดิน / การนอน (ทางลัด Apple Health ← Garmin) =====
const STEP_BASE = 5000, STEP_KCAL_KG = 0.0005;   // ตรงกับ Health.gs
const dailyOf = d => (D.daily || []).find(x => x.date === d) || null;
const hasSteps = x => x && x.steps !== '' && x.steps != null;
function stepInfo(d) {
  const x = dailyOf(d); if (!hasSteps(x)) return null;
  let used = 0;
  dayLogs(d).forEach(l => { if (l.kind !== 'exercise') return; if (/วิ่ง|run/i.test(l.name)) used += num(l.minutes) * 150; else if (/เดิน|walk|hik/i.test(l.name)) used += num(l.minutes) * 110; });
  const steps = num(x.steps), extra = Math.max(0, steps - STEP_BASE - used), w = (latestW() || { weight: 100 }).weight;
  return { steps, used, extra, kcal: Math.round(extra * STEP_KCAL_KG * w / 5) * 5, at: x.steps_at || '' };
}
function stepKcal(d) { const i = stepInfo(d); return i ? i.kcal : 0; }
// ยอดรวมของวัน + แคลจากก้าว (t.step) — โควต้า = เป้า + (ออกกำลัง + ก้าว) ÷ 2
function dayT(d) { const t = totals(dayLogs(d)); t.step = stepKcal(d); return t; }
const exAll = t => t.ex + (t.step || 0);
// สัดส่วนคืนแคลออกกำลัง+ก้าวเกินฐาน (ค่าเริ่มต้น 0 = ไม่คืน เข้ากับ IF · เลือกได้ 0.5 / 0.25 / 0)
function exEatback(s) {
  const v = (s || S()).ex_eatback;
  if (v === '' || v == null) return 0;
  const n = Number(v);
  return isFinite(n) && n >= 0 && n <= 1 ? n : 0;
}
const exBack = (k, s) => k * exEatback(s);
function exBackLbl(s) {
  const p = Math.round(exEatback(s) * 100);
  return p === 50 ? 'คืนครึ่งหนึ่ง' : p === 0 ? 'ไม่คืนแคล' : 'คืน ' + p + '%';
}
function sleepTxt(min) { min = Math.round(num(min)); return Math.floor(min / 60) + ' ชม.' + (min % 60 ? ' ' + (min % 60) + ' นาที' : ''); }
function sleepRange(x) {
  const f = String((x && x.sleep_from) || '').trim(), t = String((x && x.sleep_to) || '').trim();
  return f && t ? f + '–' + t : f ? 'เข้านอน ' + f : t ? 'ตื่น ' + t : '';
}
function hmToMin(t) {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(t || '').trim());
  if (!m) return null;
  const h = Number(m[1]), mn = Number(m[2]);
  return h >= 0 && h < 24 && mn >= 0 && mn < 60 ? h * 60 + mn : null;
}
function minToHm(m) {
  const x = ((Math.round(m) % 1440) + 1440) % 1440;
  return String(Math.floor(x / 60)).padStart(2, '0') + ':' + String(x % 60).padStart(2, '0');
}
// สถิติการนอน 5–14 คืน: อดนอนสะสม + หนี้การนอน 7 คืน + ความสม่ำเสมอเวลาเข้านอน (กันข้ามเที่ยงคืน) + เวลาเข้านอนแนะนำคืนนี้
function sleepStats(td) {
  let short5 = 0, n5 = 0, short7 = 0, n7 = 0, debtMin = 0, sum3 = 0, n3 = 0;
  const beds = [], wakes = [];
  for (let i = 0; i < 14; i++) {
    const x = dailyOf(addDays(td, -i));
    if (!x) continue;
    const sl = gv(x, 'sleep_min');
    if (!(sl > 0)) continue;
    if (i < 3) { n3++; sum3 += sl; }
    if (i < 5) { n5++; if (sl < 360) short5++; }
    if (i < 7) { n7++; if (sl < 360) short7++; debtMin += Math.max(0, 420 - sl); }
    const bf = hmToMin(x.sleep_from), bt = hmToMin(x.sleep_to);
    if (bf != null) beds.push((bf - 1080 + 1440) % 1440);          // เลื่อนแกนเป็นนาทีหลัง 18:00
    if (bt != null) wakes.push(bt >= 1080 ? bt - 1440 : bt);       // เลื่อนแกนเป็นนาทีหลัง 00:00
  }
  let bedAvg = '', bedSd = 0, wakeAvg = '', wakeAvgMin = null, recBed = '';
  if (beds.length >= 3) {
    const avg = beds.reduce((a, b) => a + b, 0) / beds.length;
    const sd = Math.sqrt(beds.reduce((a, b) => a + (b - avg) * (b - avg), 0) / beds.length);
    bedAvg = minToHm(avg + 1080);
    bedSd = Math.round(sd);
  }
  if (wakes.length >= 3) {
    wakeAvgMin = wakes.reduce((a, b) => a + b, 0) / wakes.length;
    wakeAvg = minToHm(wakeAvgMin);
    const trainedToday = (D.sets || []).some(x => x.date === td) || dayLogs(td).some(l => l.kind === 'exercise' && /เวท|weight|strength/i.test(l.name));
    let need = 420 + Math.min(90, Math.round(debtMin * 0.25)) + (trainedToday ? 30 : 0);
    need = Math.max(420, Math.min(540, Math.round(need / 10) * 10));
    recBed = minToHm(wakeAvgMin - need);
  }
  const avg3Min = n3 >= 3 ? sum3 / n3 : null;
  const avg3Hr = avg3Min != null ? Math.round(avg3Min / 6) / 10 : null;
  return { short5, n5, short7, n7, debtMin: Math.round(debtMin), debtHr: Math.round(debtMin / 6) / 10,
    avg3Min: avg3Min != null ? Math.round(avg3Min) : null, avg3Hr,
    debt5h: debtMin >= 300, low3n: avg3Min != null && avg3Min < 372,
    bedAvg, bedSd, wakeAvg, recBed, isDebt: short5 >= 3 };
}
const CAFF_RE = /กาแฟ|อเมริกาโน|ลาเต้|คาปู|เอสเปรสโซ|มอคค่า|เอสเย็น|ชาเย็น|ชาเขียว|ชาไทย|ชานม|มัทฉะ|matcha|coffee|latte|espresso|\btea\b|ชูกำลัง|M-?150|กระทิงแดง|เรดบูล|red\s*bull|ลิโพ|โค้ก|เป๊ปซี่|โคล่า|cola/i;
const NO_CAFF_RE = /ไม่มีคาเฟอีน|decaf|ชาสมุนไพร|คาโมมาย/i;
// จุดตัดคาเฟอีน: ถอยจาก recBed 8.5 ชม. (510 นาที) ปัดทีละ 15 นาที คุมช่วง 12:00–15:00 · ไม่มี recBed ใช้ 14:00 (ตรงกับ caffCut_ ใน GAS)
function caffCut(recBed) {
  const m = hmToMin(recBed);
  if (m == null) return '14:00';
  const raw = (m - 510 + 1440) % 1440;
  const rounded = Math.round(raw / 15) * 15;
  return minToHm(Math.max(720, Math.min(900, rounded)));
}
const pushFlag = (s, k) => s && s[k] !== undefined && s[k] !== '' ? isTrue(s[k]) : true;
function setPushOpt(k, v) {
  if (SS) SS[k] = v;
  const o = {}; o[k] = v;
  sync('saveSettings', [o], () => { D.settings[k] = v; });
  render();
}

// ===== ข้อมูลจาก Garmin Connect (garmin/sync.py ทุกเช้า → ชีต Daily) =====
const gv = (x, k) => x && x[k] !== '' && x[k] != null && isFinite(Number(x[k])) ? Number(x[k]) : null;
const hasGarmin = () => (D.daily || []).some(x => x.garmin_at);
const hmClock = m => Math.floor(m / 60) + ':' + String(Math.round(m % 60)).padStart(2, '0');
// Body Battery ตอนตื่น (Instinct 1 บางวันไม่มี → ใช้ค่าสูงสุดของวันนี้ ณ ตอนดึงเช้า ซึ่งใกล้ค่าตอนตื่น)
// Body Battery ล่าสุดของวันนี้ (ซิงก์รอบ 12:17 / 16:47) · วันอื่นหรือยังไม่มี = null
function bbNow(d) { if (d !== todayIso()) return null; const x = dailyOf(d), v = gv(x, 'bb_now'); return v == null ? null : { v: v, at: String((x && x.bb_now_at) || '').slice(0, 5) }; }
function bbWake(d) { const x = dailyOf(d); return gv(x, 'bb_wake') ?? (d === todayIso() ? gv(x, 'bb_high') : null); }
// ค่าปกติชีพจรขณะพัก — ใช้มัธยฐาน 2 สัปดาห์ (rhrMedian) ให้ทุกการ์ดเลขเดียวกัน · ข้อมูลน้อยใช้เฉลี่ย 7 วันก่อนหน้า
function rhrBase(d) { const m = rhrMedian(d); return m != null ? m : rhrBase7(d); }
// ค่าปกตินับเฉพาะวันที่ใส่นาฬิกานอน (มีข้อมูลนอน) — วันที่ไม่ได้ใส่นอน Garmin คิดชีพจรพักสูงกว่าจริง ทำให้ค่าปกติเพี้ยน
// (4 พ.ย.: ค่าปกติ 73 มาจากช่วงไม่ใส่นอน ทั้งที่ล่าสุด 60–68)
const rhrSl = d => { const x = dailyOf(d); return gv(x, 'sleep_min') > 0 ? gv(x, 'rhr') : null; };
// จำนวนวันที่ใช้คิดค่าปกติได้ในช่วงวัน −3 ถึง −16 (ต้องครบ 4 วันถึงจะแสดงค่าปกติ)
function rhrCount(td) { let n = 0; for (let i = 3; i <= 16; i++) if (rhrSl(addDays(td, -i))) n++; return n; }
function rhrBase7(d) {
  const v = []; for (let i = 1; i <= 7; i++) { const r = rhrSl(addDays(d, -i)); if (r) v.push(r); }
  return v.length >= 3 ? v.reduce((s, x) => s + x, 0) / v.length : null;
}
// สัญญาณ NEAT ตก: ก้าวเฉลี่ย 3 วันล่าสุด (ไม่นับวันนี้) ต่ำกว่ามัธยฐาน 14 วันก่อนหน้า ≥25% (ต้องมีฐาน ≥7 วัน)
function neatDrop(td) {
  const rec = [], base = [];
  for (let i = 1; i <= 3; i++) { const x = dailyOf(addDays(td, -i)), v = hasSteps(x) ? gv(x, 'steps') : null; if (v != null && v > 0) rec.push(v); }
  if (rec.length < 3) return null;
  for (let i = 4; i <= 17; i++) { const x = dailyOf(addDays(td, -i)), v = hasSteps(x) ? gv(x, 'steps') : null; if (v != null && v > 0) base.push(v); }
  if (base.length < 7) return null;
  base.sort((a, b) => a - b);
  const mid = base.length >> 1, med = base.length % 2 ? base[mid] : (base[mid - 1] + base[mid]) / 2;
  if (!(med > 0)) return null;
  const avg = rec.reduce((a, b) => a + b, 0) / rec.length;
  if ((med - avg) / med < 0.25) return null;
  return { avg: Math.round(avg), base: Math.round(med), pct: Math.round((1 - avg / med) * 100), bb: bbWake(td) };
}
// ความพร้อมฝึก: Instinct 1 ไม่มี Training Readiness → ใช้ BB ตอนตื่น + ชีพจรพักเทียบปกติ + ชั่วโมงนอน
// ตามแผน: BB ≥ 60 และชีพจรพักไม่สูง · เบาลง: BB 30–59 / ชีพจรพัก +5 / นอน < 6 ชม. · พัก: BB < 30 / ชีพจรพัก +8
function readiness(d) {
  const x = dailyOf(d); if (!x || !x.garmin_at) return null;
  const bb = bbWake(d), rhr = gv(x, 'rhr'), base = rhrBase(d), sl = gv(x, 'sleep_min');
  const diff = rhr && base ? Math.round(rhr - base) : null;
  const ss = sleepStats(d), slDebt = ss.isDebt, slShort = !!(sl && sl < 360), slDebt7 = !!ss.debt5h, slAvg3 = !!ss.low3n;
  if (bb == null && diff == null && !slShort && !slDebt && !slDebt7 && !slAvg3) return null;
  if (rhrAlert(d)) return { lv: 'rest', head: 'วันนี้พักดีกว่า', tip: 'ชีพจรพักสูงกว่าปกติ 3 วันติด ร่างกายอาจล้าสะสมหรือกำลังจะป่วย เดินเบา ๆ พอ', why: ['ชีพจรพัก ' + rhr + ' (ปกติ ' + rhrAlert(d).base + ')'], bb, rhr, base, diff, sl };
  const why = [], nw = bbNow(d), now = nw ? nw.v : null;
  if (bb != null) why.push('Body Battery ตอนตื่น ' + bb);
  if (now != null) why.push('Body Battery ตอนนี้ ' + now + (nw.at ? ' (' + nw.at + ')' : ''));
  if (rhr) why.push('ชีพจรพัก ' + rhr + (diff != null ? (diff >= 5 ? ' (สูงกว่าปกติ +' + diff + ')' : ' (ปกติ)') : ''));
  if (sl) why.push('นอน ' + sleepTxt(sl));
  if (slDebt) why.push('อดนอนสะสม ' + ss.short5 + ' ใน 5 คืน');
  if (slDebt7) why.push('หนี้การนอน 7 วัน ' + ss.debtHr + ' ชม.');
  if (slAvg3) why.push('นอนเฉลี่ย 3 คืน ' + ss.avg3Hr + ' ชม.');
  // แบตระหว่างวัน (เกณฑ์ Garmin: 0–25 ต่ำมาก ควรพัก · 26–50 ต่ำ–ปานกลาง) — ตอนตื่นดีแต่ร่วงหนักระหว่างวัน = ลดระดับตาม
  const nowLow = now != null && now <= 25, nowMid = now != null && now <= 50;
  let lv = 'ok';
  if ((bb != null && bb < 30) || (diff != null && diff >= 8) || nowLow) lv = 'rest';
  else if ((bb != null && bb < 60) || (diff != null && diff >= 5) || slShort || slDebt || slDebt7 || slAvg3 || nowMid) lv = 'light';
  const head = { ok: 'พร้อมฝึกตามแผน', light: 'วันนี้ฝึกเบาลง', rest: 'วันนี้พักดีกว่า' }[lv];
  // สาเหตุที่ดึงระดับลง — บอกตรง ๆ ทั้งสองฝั่ง ไม่ให้วง BB บอกดีแต่กล่องล่างบอกไม่ดี (ผู้ใช้: การ์ดเดียวห้ามพูดขัดกัน)
  const rhrHi = diff != null && diff >= 5;
  const low = [];
  if (nowMid) low.push('แบตตอนนี้เหลือ ' + now);
  if (bb != null && bb < 60) low.push('แบตตอนตื่นแค่ ' + bb);
  if (slDebt) low.push('อดนอนสะสม ' + ss.short5 + ' ใน 5 คืน');
  else if (slShort) low.push('นอนแค่ ' + sleepTxt(sl));
  if (slDebt7) low.push('หนี้การนอน 7 วัน ' + ss.debtHr + ' ชม.');
  if (slAvg3) low.push('นอนเฉลี่ย 3 คืน ' + ss.avg3Hr + ' ชม.');
  if (rhrHi) low.push('ชีพจรพักสูงกว่าปกติ +' + diff);
  const cause = lv === 'ok' ? '' : (bb != null && bb >= 60 ? 'แบตตอนตื่นดี (' + bb + ') แต่' + low.join(' และ ') : low.join(' · '));
  const act = {
    ok: sl && sl >= 420 ? 'นอนพอ ฟื้นตัวดี วันนี้ฝึกตามแผนได้เลย' : 'ร่างกายฟื้นตัวดี วันนี้ฝึกตามแผนได้เลย',
    light: slDebt ? 'ลดลงท่าละ 1 เซ็ต แต่ยังฝึกเวทต่อเพื่อรักษากล้ามเนื้อ · อย่าตัดแคลเพิ่ม' : 'ลดลงท่าละ 1 เซ็ต น้ำหนักเท่าเดิม' + (slShort ? ' · ระวังหิวง่ายวันนี้' : ''),
    rest: 'เดินเบา ๆ 20–30 นาทีพอ ถ้ารู้สึกไหวจะฝึกแบบเบาก็ได้'
  }[lv];
  return { lv, head, cause, act, tip: cause ? cause + ' · ' + act : act, why, bb, rhr, base, diff, sl };
}
// ----- รอบ 2: เตือนจากข้อมูลร่างกาย (ไม่ใช้ AI) -----
// วันพักที่ผู้ใช้กดเอง (จากการ์ดชีพจรสูง) — แท็บฝึกขึ้นวันพัก แผนไม่เลื่อน
const restToday = d => lsGet('lp_rest') === d;
// ค่าปกติ = มัธยฐานชีพจรพักวัน −3 ถึง −16 เฉพาะวันที่มีข้อมูลนอน (ไม่รวม 3 วันล่าสุด · มัธยฐานไม่โดนดึงขึ้นถ้าสูงต่อเนื่องเกิน 3 วัน)
function rhrMedian(td) {
  const b = []; for (let i = 3; i <= 16; i++) { const r = rhrSl(addDays(td, -i)); if (r) b.push(r); }
  if (b.length < 4) return null;
  b.sort((x, y) => x - y); const m = b.length >> 1;
  return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2;
}
// ชีพจรพักสูงกว่าปกติ +5 ติดกัน 3 วัน (ปกติ = เฉลี่ย 7 วันก่อนช่วง 3 วันนี้) · Radin 2020, Mishra 2020
function rhrAlert(td) {
  const days = [addDays(td, -2), addDays(td, -1), td], v = days.map(d => gv(dailyOf(d), 'rhr'));
  if (v.some(x => !x)) return null;
  const base = rhrMedian(td); if (base == null) return null;
  if (!v.every(x => x - base >= 5)) return null;
  const st = gv(dailyOf(addDays(td, -1)), 'stress');
  return { days, v, base: Math.round(base), stress: st };
}
// อายุ: มีวันเกิด (Settings.birth YYYY-MM-DD) คิดจากวันนี้ ไม่งั้นใช้ age เดิม (ตรงกับ ageOf_ ใน GAS)
function ageOf(s) {
  const b = String(s.birth || ''); if (!/^\d{4}-\d{2}-\d{2}$/.test(b)) return num(s.age);
  const t = todayIso(); return Number(t.slice(0, 4)) - Number(b.slice(0, 4)) - (t.slice(5) < b.slice(5) ? 1 : 0);
}
// Calorie Cycling: ไม่มีเลขตายตัว · เป้า = ฐาน (สูตรปกติจากน้ำหนัก/%ไขมันล่าสุด + tdee_adj ไม่ต่ำกว่า floor) + add · โปรตีน = lbm×2 (ตรงกับ calcTarget_ ใน GAS)
const CYCLING_LEVELS = {
  light: { key: 'light', label: 'เบา', add: 0 },
  mod:   { key: 'mod',   label: 'กลาง', add: 200 },
  heavy: { key: 'heavy', label: 'หนัก', add: 400 }
};
function cyclingLevelFromSteps(steps) {
  if (steps == null || steps === '' || !isFinite(Number(steps)) || Number(steps) < 0) return 'light';
  const n = Number(steps);
  if (n > 12000) return 'heavy';
  if (n >= 7000) return 'mod';
  return 'light';
}
function cyclingInfo(s, td) {
  if (curProfile() !== 'p1' || !isTrue(s && s.cal_cycling)) return null;
  td = td || todayIso();
  const yest = addDays(td, -1);
  const ySteps = gv(dailyOf(yest), 'steps');
  const autoLv = cyclingLevelFromSteps(ySteps);
  const ovr = s && s.cyc_ovr && s.cyc_ovr.date === td && CYCLING_LEVELS[s.cyc_ovr.level] ? s.cyc_ovr.level : '';
  const lv = ovr || autoLv;
  return Object.assign({ auto: autoLv, manual: !!ovr, ySteps }, CYCLING_LEVELS[lv]);
}
function setCyclingLevel(lv, td) {
  if (!CYCLING_LEVELS[lv]) return;
  td = td || todayIso();
  const o = Object.assign({}, S(), { cyc_ovr: { date: td, level: lv } });
  sync('saveSettings', [o], () => { D.settings = Object.assign({}, D.settings, { cyc_ovr: o.cyc_ovr }); });
  toast(`ปรับเป้าวันนี้เป็น "${CYCLING_LEVELS[lv].label} ${fmt(calcTarget(S()).auto.kcal + CYCLING_LEVELS[lv].add + (longRunDay(S(), todayIso()) ? LONG_ADD : 0))} แคล"`);
}
function recoveryTraffic(rhr, stress, base) {
  const r = Number(rhr);
  if (!(r > 0)) return null;
  const b = base != null && isFinite(Number(base)) && Number(base) > 0 ? Math.round(Number(base)) : 63;
  let lv = r >= b + 8 ? 2 : r >= b + 4 ? 1 : 0;
  const st = stress != null && stress !== '' && isFinite(Number(stress)) ? Number(stress) : null;
  const bumped = st != null && st > 50;
  if (bumped && lv < 2) lv++;
  const meta = [
    { level: 'green', icon: '🟢', title: 'ฟื้นตัวดี', advice: 'ฝึกตามแผนได้ปกติ' },
    { level: 'yellow', icon: '🟡', title: 'ฟื้นตัวปานกลาง', advice: 'ลดเซต 30–50%' },
    { level: 'red', icon: '🔴', title: 'ล้าสะสม', advice: 'วันนี้พัก เดินเบา' }
  ][lv];
  return Object.assign({ rhr: Math.round(r), base: b, stress: st != null ? Math.round(st) : null, bumped }, meta);
}
// HRV 7 วันของ Garmin: ใช้เป็นเกณฑ์เมื่อมีสถานะใช้ได้ ≥ 21 คืนใน 28 วันล่าสุด — ตรงกับ hrvStatus_ ใน GAS
function hrvStatus(td) {
  const of = i => { const x = dailyOf(addDays(td, -i)) || {}; const v = String(x.hrv_7d_status || x.hrv_status || '').toUpperCase(); return /^(BALANCED|UNBALANCED|LOW|POOR)$/.test(v) ? v : ''; };
  let n = 0;
  for (let i = 0; i < 28; i++) if (of(i)) n++;
  return n >= 21 ? of(0) : '';
}
function recoveryToday(td) {
  if (curProfile() !== 'p1') return null;
  td = td || todayIso();
  const x = dailyOf(td);
  if (!x) return null;
  let t = recoveryTraffic(gv(x, 'rhr'), gv(x, 'stress'), rhrMedian(td));
  const ss = sleepStats(td);
  if (t && t.level === 'green' && (ss.debt5h || ss.low3n)) {
    const why = [];
    if (ss.debt5h) why.push('หนี้การนอน 7 วัน ' + ss.debtHr + ' ชม.');
    if (ss.low3n) why.push('นอนเฉลี่ย 3 คืน ' + ss.avg3Hr + ' ชม.');
    t = Object.assign({}, t, { level: 'yellow', icon: '🟡', title: 'ฟื้นตัวปานกลาง', advice: why.join(' · ') + ' — ลดเซต 30–50%' });
  }
  const hv = hrvStatus(td);
  if (t && hv === 'POOR' && t.level !== 'red') t = Object.assign({}, t, { level: 'red', icon: '🔴', title: 'ล้าสะสม', advice: 'HRV 7 วันอยู่ระดับแย่ (POOR) — วันนี้พัก เดินเบา' });
  else if (t && (hv === 'LOW' || hv === 'UNBALANCED') && t.level === 'green') t = Object.assign({}, t, { level: 'yellow', icon: '🟡', title: 'ฟื้นตัวปานกลาง', advice: 'HRV 7 วัน ' + (hv === 'LOW' ? 'ต่ำ' : 'ไม่สมดุล') + ' — ลดเซต 30–50%' });
  const r = typeof readiness === 'function' ? readiness(td) : null;
  if (!t || !r) return t;
  // ยึดระดับที่เข้มกว่าระหว่างชีพจรพัก/เครียด กับความพร้อมฝึก (BB + นอน) · rest→red, light→yellow, ok→green
  const rank = { green: 0, yellow: 1, red: 2 }, rl = { ok: 'green', light: 'yellow', rest: 'red' }[r.lv] || 'green';
  if (rank[rl] <= rank[t.level]) return t;
  const meta = { yellow: { icon: '🟡', title: 'ฟื้นตัวปานกลาง' }, red: { icon: '🔴', title: 'ล้าสะสม' } }[rl];
  return Object.assign({}, t, meta, { level: rl, title: r.head || meta.title, advice: r.cause || r.act || t.advice });
}
// ===== เฟสการฝึก (Settings.train_phase 1–4 · ค่าเริ่ม 1) · บทความใน gas/Coach.gs trainRule_ ต้องตรงกัน =====
const TRAIN_PHASES = [
  ['', ''],
  ['ฐานราก & ลดน้ำหนัก', 'เวท A/B จ/พ/ศ · อ/พฤ/ส เดินเร็ว 40–45 นาที หรือปั่น Zone 2 40–55 นาที · ไม่วิ่งกระแทกเข่า · เลื่อนเฟสเมื่อ ≤100 กก. + ผ่านด่านร่างกาย 7 ข้อ'],
  ['Run-Walk สู่ 5K', 'เวท จ/พ/ศ · อ/พฤ/ส วิ่งสลับเดิน 30–40 นาที · ปั่น Zone 2 แทนวันวิ่งสั้นได้ 1 วัน (ห้ามแทนวันเสาร์) · เลื่อนเฟสเมื่อจบ 5K ไม่เจ็บ + ≤95 กก.'],
  ['สะสมระยะ 10K', 'เวท 2 วัน (จ/พ) · วิ่ง 3 วัน (อ/พฤ Zone 2 · ส Long Run) · ศ ปั่นฟื้นตัว · ปลดล็อกปั่นสลับจังหวะ'],
  ['ซ้อมฮาล์ฟมาราธอน', 'เวท 2 วัน (จ/พ) · วิ่ง 3 วัน (อ ง่าย · พฤ จังหวะ · ส Long Run) · ศ พัก/ปั่นฟื้นตัว']
];
function trainPhase() { const p = Math.round(num(S().train_phase)); return p >= 1 && p <= 4 ? p : 1; }
// HR Zone 2 = Karvonen 40–59% HRR · HRmax = ปัด(208 − 0.7×อายุ) ไม่มีอายุ = 184 · RHR = rhrMedian ไม่ครบ 4 วัน = 63
// ปั่น = วิ่ง − 6 · ฟื้นตัว = ต่ำกว่า lo (สูตรต้องตรงกับ trainZone2_ ใน GAS)
function trainZone2(td) {
  const a = ageOf(S()), hrmax = a > 0 ? Math.round(208 - 0.7 * a) : 184;
  const m = rhrMedian(td || todayIso()), rhr = m != null ? m : 63;
  const lo = Math.round(rhr + 0.40 * (hrmax - rhr)), hi = Math.round(rhr + 0.59 * (hrmax - rhr));
  return { lo, hi, bikeLo: lo - 6, bikeHi: hi - 6, rhr, hrmax, dyn: a > 0 };
}
function p1PhaseDay(ph, dow) {
  const z = trainZone2(), zt = `โซน HR ${z.lo}–${z.hi} bpm`, bz = `ปั่น ${z.bikeLo}–${z.bikeHi} bpm`;
  if (dow === 0) return { title: 'วัดรอบเอว + พักฟื้นตัว', sub: 'วัดรอบเอวตอนเช้าตรงสะดือ · พักกล้ามเนื้อ', short: 'เอว' };
  if (ph >= 3 ? (dow === 1 || dow === 3) : (dow === 1 || dow === 3 || dow === 5)) return { lift: true, short: 'เวท' };
  if (ph === 1) return { title: 'เดินเร็ว 40–45 นาที / ปั่น Zone 2 40–55 นาที', sub: `เดิน ${zt} · ${bz} (พูดเป็นประโยคสั้น ๆ ได้) · เซฟเข่า ไม่วิ่งกระแทก`, short: 'เดิน/ปั่น' };
  if (ph === 2) return { title: 'วิ่งสลับเดิน 30–40 นาที', sub: `${zt} · เดิน 3 นาที สลับวิ่งเบา 1 นาที · เข่าเจ็บให้กลับไปเดิน · แทนด้วยปั่น ${bz} ได้ 1 วัน (ไม่ใช่วันเสาร์)`, short: 'วิ่ง/เดิน' };
  if (ph === 3) return dow === 5
    ? { title: 'ปั่นฟื้นตัว 30 นาที', sub: `HR ปั่นต่ำกว่า ${z.bikeLo} bpm · พูดคล่อง · ให้ขาฟื้นตัว`, short: 'ปั่นเบา' }
    : dow === 6 ? { title: 'Long Run Zone 2', sub: `${zt} · ไม่เกิน 110% ของระยะไกลสุดใน 30 วัน`, short: 'Long Run' }
    : { title: 'วิ่ง Zone 2 ต่อเนื่อง 30–40 นาที', sub: `${zt} · วอร์มเดิน 5 นาที · พูดเป็นประโยคได้`, short: 'วิ่ง Z2' };
  return dow === 2 ? { title: 'วิ่งง่าย Zone 2 40 นาที', sub: `${zt} · วอร์ม 5 นาที`, short: 'วิ่งง่าย' }
    : dow === 4 ? { title: 'วิ่งจังหวะ 30–40 นาที', sub: 'วอร์ม 10 · เทมโปสลับเบา · คูลดาวน์ 5–10', short: 'วิ่งจังหวะ' }
    : dow === 6 ? { title: 'Long Run', sub: `${zt} · ไม่เกิน 110% ของระยะไกลสุดใน 30 วัน`, short: 'Long Run' }
    : { title: 'พัก / ปั่นฟื้นตัว 20–30 นาที', sub: 'วันพักก่อน Long Run · ปั่นเบา ๆ หรือยืดเหยียด', short: 'พัก/ปั่น' };
}
// เสนอเลื่อนเฟสเมื่อน้ำหนักเฉลี่ย 7 วัน ≤100 (→เฟส 2) / ≤95 (→เฟส 3) · ผู้ใช้กดยืนยันเอง ไม่เปลี่ยนให้อัตโนมัติ
const RUN_GATE_IDS = ['gate_walk', 'gate_calf', 'gate_bent_calf', 'gate_achilles', 'gate_box', 'gate_stair', 'gate_24h'];
function phaseSuggest() {
  const a = bodyAvg(weights());
  if (!a) return null;
  const avg = a.weight, ph = trainPhase(), c = S().guide_chk || {};
  const to = ph === 1 && avg <= 100 ? 2 : ph === 2 && avg <= 95 ? 3 : 0;
  return to ? { to, avg: r1(avg), gateDone: RUN_GATE_IDS.filter(id => c[id]).length, gateTotal: RUN_GATE_IDS.length } : null;
}
function setPhase(n) {
  if (!(n >= 1 && n <= 4)) return;
  if (!confirm(`ตั้งเป็นเฟส ${n}: ${TRAIN_PHASES[n][0]}? (เปลี่ยนกลับได้ทุกเมื่อ)`)) return;
  sync('saveSettings', [{ train_phase: n }], () => { D.settings.train_phase = n; });
  toast('ตั้งเป็นเฟส ' + n + ' แล้ว'); render();
}
function trainPhaseCard() {
  const ph = trainPhase(), z = trainZone2(), sg = phaseSuggest(), pw = planWeek();
  const ba = bodyAvg(weights()), gc = S().guide_chk || {}, gd = RUN_GATE_IDS.filter(id => gc[id]).length;
  const gateLine = ph === 1 ? `<p class="note" style="margin:0 0 6px">🚦 ก่อนวิ่ง: น้ำหนักเฉลี่ย 14 วัน ${ba ? '<b>' + r1(ba.weight) + ' กก.</b>' : '—'} (เกณฑ์ ≤100 กก.) · ด่านร่างกาย <b>${gd}/${RUN_GATE_IDS.length}</b> ข้อ</p>` : '';
  return `<div class="tcard" style="margin-bottom:10px"><div class="tch">🏃 เฟส ${ph}/4${pw ? ' · สัปดาห์ที่ ' + pw + '/50' : ''} · ${esc(TRAIN_PHASES[ph][0])}</div>
    <p class="note" style="margin:4px 0 6px">${esc(TRAIN_PHASES[ph][1])}</p>
    <p class="note" style="margin:0 0 6px">❤️ HR Zone 2: <b>${z.lo}–${z.hi} bpm</b>${` (Karvonen 40–59% HRR · RHR ${z.rhr})`}${z.dyn ? '' : ' · ใส่วันเกิดในตั้งค่าเพื่อคำนวณจากอายุ'}<br>🚴 ปั่น: <b>${z.bikeLo}–${z.bikeHi} bpm</b></p>
    ${pw ? `<p class="note" style="margin:0 0 6px">🗓️ เริ่มแผน: <b>${esc(thDate(S().plan_start))}</b> · <a href="#" style="display:inline-block;min-height:44px;line-height:44px" onclick="planStartEdit=!planStartEdit;keepScroll();return false">แก้</a></p>${planStartEdit ? `<div class="note2" style="margin:6px 0"><input type="date" id="psDate" value="${esc(S().plan_start)}" max="${todayIso()}" style="min-height:44px"><div style="display:flex;gap:8px;margin-top:8px"><button class="btn pri full" style="flex:1;min-height:44px" onclick="savePlanStartEdit()">บันทึก</button><button class="btn full" style="flex:1;min-height:44px" onclick="planStartEdit=false;keepScroll()">ยกเลิก</button></div></div>` : ''}` : ''}
    ${gateLine}
    ${sg ? `<div class="note2" style="margin:6px 0">🎉 น้ำหนักเฉลี่ย 14 วัน ${sg.avg} กก. ถึงเกณฑ์เฟส ${sg.to} แล้ว · ให้เข่าพร้อมก่อนค่อยเลื่อน</div>${ph === 1 && sg.gateDone < sg.gateTotal ? `<div class="note2" style="margin:6px 0">⚠️ ด่านร่างกายยังไม่ครบ (${sg.gateDone}/${sg.gateTotal} ข้อ) · เช็กในคู่มือก่อนเริ่มวิ่ง</div>` : ''}<button class="btn pri full" onclick="setPhase(${sg.to})">เลื่อนเป็นเฟส ${sg.to}: ${esc(TRAIN_PHASES[sg.to][0])}</button>` : ''}
    ${pw ? '' : `<button class="btn full" style="min-height:44px;margin-top:8px" onclick="setPlanStart(todayIso())">🗓️ เริ่มนับสัปดาห์ที่ 1/50 วันนี้</button>`}
    <button class="btn full" style="min-height:44px;margin-top:8px" onclick="openGuide('run')">${ph === 1 && sg && sg.gateDone < sg.gateTotal ? `📘 เช็กด่านร่างกายในคู่มือ (${sg.gateDone}/${sg.gateTotal}) ›` : '📘 คู่มือ 50 สัปดาห์ ›'}</button>
    <div style="display:flex;gap:8px;margin-top:8px">${ph === 3 ? `<button class="btn full" style="flex:1" onclick="setPhase(4)">🏁 ปลดเฟส 4 ซ้อมฮาล์ฟมาราธอน</button>` : ''}${ph > 1 ? `<button class="btn full" style="flex:1" onclick="setPhase(${ph - 1})">↩ ย้อนไปเฟส ${ph - 1}</button>` : ''}</div></div>`;
}
function p1WeekPlan(td, rec) {
  const dow = new Date(td + 'T12:00:00').getDay(); // 0=อา..6=ส
  if (rec && rec.level === 'red') return { title: 'พัก', sub: 'วันนี้พัก · เดินเบา 15–20 นาที (ไฟแดงฟื้นตัว)', isRest: true };
  const ph = trainPhase(), pd = p1PhaseDay(ph, dow);
  if (!pd.lift) return { title: pd.title, sub: pd.sub, isRest: false };
  if (typeof plan === 'function' && plan() && typeof nextDayIdx === 'function') {
    const pl = plan(), day = pl.days[nextDayIdx()] || pl.days[0];
    if (day) return { title: 'เวท: ' + day.name, sub: (day.items || []).map(exName).join(', '), isRest: false };
  }
  // จ(1)/พ(3)/ศ(5) สลับเวท A/B 25 นาที
  const ms = new Date(td + 'T12:00:00').getTime() - new Date('2026-01-05T12:00:00').getTime();
  const days = Math.floor(ms / 86400000);
  const wk = Math.floor(days / 7);
  const mwfIdx = dow === 1 ? 0 : dow === 3 ? 1 : 2;
  const isA = ((wk * 3 + mwfIdx) % 2 + 2) % 2 === 0;
  return isA
    ? { title: 'เวท A · Hip-Biased 25 นาที (เซฟเข่า)', sub: 'Sandbag Box Squat, DB Bench/Floor Press, DB RDL, One-Arm Row, Calf Raise + Dead Hang, Wall Sit Isometric', isRest: false }
    : { title: 'เวท B · Hip-Biased 25 นาที (เซฟเข่า)', sub: 'Reverse Lunge, Seated DB Shoulder Press, Sandbag Hip Thrust, Pull-Up Progression, Suitcase Carry, Seated/Bent-Knee Calf Raise', isRest: false };
}

// วันวิ่งยาว (Settings.long_runs · p1 เฟส 3–4): +250 แคล เติมที่คาร์บอย่างเดียว · ตรงกับ longRunDay_/tgOn_ ใน GAS
const LONG_ADD = 250, LONG_CARB = 63;
function longRunDay(s, date) {
  const ph = Math.round(Number(s && s.train_phase));
  return curProfile() === 'p1' && (ph === 3 || ph === 4) && Array.isArray(s.long_runs) && s.long_runs.indexOf(date) >= 0;
}
// เป้าของวัน d จากเป้าที่คิดไว้ (สลับเฉพาะโบนัสวิ่งยาว)
function tgOn(tg, d) {
  const k = (longRunDay(S(), d) ? 1 : 0) - (tg.long_run ? 1 : 0);
  return k ? Object.assign({}, tg, { kcal: tg.kcal + k * LONG_ADD, carb: tg.carb + k * LONG_CARB, long_run: k > 0 }) : tg;
}
function longRunBar() {
  if (curProfile() !== 'p1' || trainPhase() < 3) return '';
  const on = longRunDay(S(), todayIso());
  return `<div class="card fcard" id="c_longrun"><label class="frow chk"><span>วันนี้วิ่งยาว ≥ 10 กม.<small>เป้าวันนี้ +${LONG_ADD} แคล (คาร์บ +${LONG_CARB} ก.)</small></span><input type="checkbox" ${on ? 'checked' : ''} onchange="setLongRun(this.checked)"></label></div>`;
}
function setLongRun(on) {
  const td = todayIso(), from = addDays(td, -59), cur = Array.isArray(S().long_runs) ? S().long_runs : [];
  const list = cur.filter(d => d !== td && d >= from).concat(on ? [td] : []).sort();
  sync('saveSettings', [{ long_runs: list }], () => { D.settings.long_runs = list; });
}
// ===== คำนวณเป้า (ตรงกับ calcTarget_ ใน GAS) =====
function calcTarget(s, lw, date) {
  lw = lw || bodyAvg(weights()) || { weight: 100, fat_pct: 0 };
  const w = lw.weight, f = lw.fat_pct;
  // มี % ไขมัน = เฉลี่ย Mifflin-St Jeor กับ Katch-McArdle · ไม่มี = Mifflin
  const mif = 10 * w + 6.25 * num(s.height || 170) - 5 * (ageOf(s) || 40) + (s.sex === 'female' ? -161 : 5);
  const bmr = f > 0 ? (mif + 370 + 21.6 * w * (1 - f / 100)) / 2 : mif;
  // tdee_adj = ค่าปรับจาก "เช็กแผน" (การเผาผลาญจริงจากน้ำหนัก + ที่จด) ตรงกับ calcTarget_ ใน GAS
  const tdee = bmr * (num(s.activity) || 1.375) + num(s.tdee_adj);
  const rate = num(s.rate) || 2;
  let kcal = tdee - rate * 7700 / 30;
  // ขั้นต่ำ: ขาดไม่เกิน 25% ของ TDEE และไม่ต่ำกว่า 1,500 (ชาย) / 1,200 (หญิง)
  // อิง Jensen et al. 2013 AHA/ACC/TOS Guideline (ขาดวันละ 500–750 · ชาย 1,500–1,800) — เดิมใช้ BMR เป็นขั้นต่ำ ซึ่งไม่มีหลักฐานรองรับ
  const floor = Math.round(Math.max(s.sex === 'female' ? 1200 : 1500, tdee * 0.75) / 10) * 10;
  const low = kcal < floor;
  if (low) kcal = floor;
  kcal = Math.round(kcal / 10) * 10;
  const lbm = f > 0 ? w * (1 - f / 100) : num(s.goal_weight || w) * 0.75;
  let protein = Math.round(lbm * 2), fat = Math.round(kcal * splitOf(s)[2] / 9);
  let carb = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
  const auto = { kcal, protein, carb, fat };
  const cyc = cyclingInfo(s, todayIso());
  if (cyc) {
    kcal = auto.kcal + cyc.add;  // โปรตีนคงที่ = lbm×2 จากสูตรปกติ
    fat = Math.round(kcal * splitOf(s)[2] / 9);
    carb = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
  } else if (!isTrue(s.macro_auto)) { kcal = num(s.kcal) || kcal; protein = num(s.protein) || protein; carb = num(s.carb) || carb; fat = num(s.fat) || fat; }
  // ถึงเป้าเมื่อไร (คิดจากที่ขาดจริงต่อวัน · ไม่รวมโบนัสวันวิ่งยาว)
  const deficit = tdee - kcal, toLose = w - num(s.goal_weight);
  const days = deficit > 0 && toLose > 0 ? Math.round(toLose * 7700 / deficit) : 0;
  const long = longRunDay(s, date || todayIso());
  if (long) { kcal += LONG_ADD; carb += LONG_CARB; }
  return { long_run: long, kcal, protein, carb, fat, auto, floor, bmr: Math.round(bmr), tdee: Math.round(tdee), low, weight: w, fat_pct: f, deficit: Math.round(deficit), days, toLose: r1(toLose), base: auto.kcal, cycling: cyc ? Object.assign({}, cyc, { kcal, protein }) : null };
}

// ===== หน้าจอ =====
const PARENT = { add: 'diary', set: 'today', pick: 'diary', body: 'today', ifh: 'today', quotes: 'sum', guide: 'sum', bprep: 'today', cyc: 'today' };
const parentOf = t => t === 'quotes' ? (curProfile() === 'p2' ? 'today' : 'sum') : (PARENT[t] || t);
function go(t) { tab = t; openRow = ''; lsSet(UI_STORE, JSON.stringify({ tab: parentOf(t), at: Date.now() })); render(); document.getElementById('app').scrollTop = 0; if (t === 'coach') scrollChat(); }
// คู่มือ 50 สัปดาห์: โหลด js/guides.js ครั้งแรกตอนเปิดหน้า (ไม่ถ่วงหน้าแรก)
let guideBack = 'sum', guidePendSec = '';
function openGuide(sec) {
  guideBack = (tab && tab !== 'guide') ? tab : 'sum';
  if (sec) { if (typeof GUIDE !== 'undefined') guideSec = sec; else guidePendSec = sec; }
  if (!document.getElementById('guidejs')) {
    const s = document.createElement('script'); s.id = 'guidejs'; s.src = 'js/guides.js?v=' + encodeURIComponent(APP_BUILD);
    s.onerror = () => { s.remove(); toast('โหลดคู่มือไม่สำเร็จ ลองใหม่'); if (tab === 'guide') go('sum'); };
    document.body.appendChild(s);
  }
  go('guide');
}
const guideWait = () => '<div class="hd"><div class="hd-in"><div class="hd-top"><button class="hd-btn" onclick="go(guideBack || \'sum\')">‹</button><div class="hd-title">📘 คู่มือ 50 สัปดาห์</div></div></div></div><div class="wrap"><div class="empty">กำลังโหลด…</div></div>';
function render() {
  const app = document.getElementById('app');
  document.querySelectorAll('.bnav button').forEach(b => b.classList.toggle('on', b.dataset.t === parentOf(tab)));
  document.getElementById('compose').style.display = tab === 'coach' && D && !D.needsSetup ? 'block' : 'none';
  app.classList.toggle('chat', tab === 'coach');
  app.classList.toggle('addfood', tab === 'add' && !!(F && F.kind === 'food'));
  // ยังไม่มีข้อมูลในเครื่อง: เน็ตหลุด/ไม่มีรหัส/รหัสผิด ต้องมีปุ่มไปต่อ (เดิมค้าง "กำลังโหลด…" ตลอด · Tester-UX 1 ธ.ค.)
  if (!D) {
    const noKey = !lsGet(KEY_STORE), btn = noKey ? ['showKeyBox()', 'ใส่รหัสเข้าแอป'] : netErr ? ['load(true)', 'ลองใหม่'] : null;
    app.innerHTML = '<div class="hd"><div class="hd-in"><div class="hd-top"><div class="hd-title">ลดพุง</div></div></div></div><div class="wrap"><div class="empty">'
      + (noKey ? 'ยังไม่ได้ใส่รหัสเข้าแอป' : netErr ? '⚠️ ' + esc(netErr) : 'กำลังโหลด…') + '</div>'
      + (btn ? `<button class="btn pri full" onclick="${btn[0]}">${btn[1]}</button>` : '') + '</div>';
    return;
  }
  if (D.needsSetup) { app.innerHTML = '<div class="hd"><div class="hd-in"><div class="hd-top"><div class="hd-title">ลดพุง</div></div></div></div><div class="wrap"><div class="empty">ตั้งค่าครั้งแรกก่อนใช้</div><button class="btn pri full" onclick="showSetup()">เริ่มตั้งค่า</button></div>'; return; }
  const net = netErr ? `<div class="netbar"><span>⚠️ ${esc(netErr)} (ข้อมูลล่าสุดที่จำไว้)</span><button class="lnk" onclick="load(true)">ลองใหม่</button></div>` : '';
  const f = { ifh: ifhHtml, quotes: qHtml, body: bodyHtml, pick: pickHtml, today: todayHtml, diary: diaryHtml, coach: coachHtml, train: trainHtml, sum: sumHtml, add: addHtml, set: setHtml, bprep: bprepHtml, cyc: cycHtml, guide: typeof guideHtml === 'function' ? guideHtml : guideWait }[tab] || todayHtml;
  try { app.innerHTML = net + (tab === 'today' || tab === 'diary' || tab === 'coach' ? dupBar() : '') + f(); }
  catch (e) { app.innerHTML = `<div class="wrap"><div class="empty">แสดงหน้านี้ไม่สำเร็จ (${esc(e.message)})</div><button class="btn pri full" onclick="location.reload()">โหลดใหม่</button></div>`; return; }
  if (tab === 'today' || tab === 'coach') maybeTip();
  if (D && D.settings && D.settings.if_on && !syncQ.length) setTimeout(ifAutoEnd, 0);
  if (D && D.settings && D.settings.caff_on && !syncQ.length) setTimeout(caffAutoEnd, 0);
}

function keepScroll() { const a = document.getElementById('app'), sc = a.scrollTop; render(); a.scrollTop = sc; }
// ---------- ตั้งค่าครั้งแรก / รหัส ----------
function openSheet(title, body, foot) {
  document.getElementById('shTitle').textContent = title;
  document.getElementById('shBody').innerHTML = body;
  const f = document.getElementById('shFoot'); f.innerHTML = foot || ''; f.style.display = foot ? 'flex' : 'none';
  document.getElementById('sheet').classList.add('on');
  document.getElementById('shBody').scrollTop = 0;
}
function closeSheet() { document.getElementById('sheet').classList.remove('on'); }
function busy(msg) { const b = document.getElementById('busy'); if (msg) { document.getElementById('busyMsg').textContent = msg; b.style.display = 'grid'; } else b.style.display = 'none'; }
let toastT = 0;
function toast(m) { const t = document.getElementById('toast'); t.textContent = m; t.style.display = 'block'; clearTimeout(toastT); toastT = setTimeout(() => t.style.display = 'none', 2600); }
function showKeyBox() {
  openSheet('ใส่รหัสเข้าแอป', `<div class="fld"><label>รหัสเข้าแอป</label><input class="inp" id="keyIn" type="password" autocomplete="current-password"></div>`,
    `<button class="btn pri" onclick="lsSet(KEY_STORE,document.getElementById('keyIn').value.trim());closeSheet();load(true)">เข้าใช้</button>`);
}
function showSetup() {
  openSheet('เริ่มใช้ลดพุง', `<div class="alert info" style="margin-top:0">ตั้งครั้งเดียว ข้อมูลเก็บใน Google Sheets "ลดพุง" ของบัญชี bee.prettyboy</div>
    <div class="fld"><label>ตั้งรหัสเข้าแอป อย่างน้อย ${KEY_MIN} ตัว (จำไว้ ใช้ตอนเปิดในเครื่องใหม่)</label><input class="inp" id="suKey" autocomplete="new-password"></div>
    <div class="fld"><label>รหัส Gemini (โค้ช AI) — ใส่ทีหลังได้</label><input class="inp" id="suGem" placeholder="AQ.… หรือ AIza…"></div>
    <p class="note">ใช้ตัวเดียวกับแอปเก็บตังค์: Apps Script เก็บตังค์ → ⚙️ ตั้งค่าโปรเจกต์ → คุณสมบัติของสคริปต์ → GEMINI_KEY</p>`,
    `<button class="btn pri" onclick="doSetup()">เริ่มใช้</button>`);
}
function doSetup() {
  const k = document.getElementById('suKey').value.trim(), g = document.getElementById('suGem').value.trim();
  if (k.length < KEY_MIN) return alert('รหัสอย่างน้อย ' + KEY_MIN + ' ตัว');
  lsSet(KEY_STORE, k);
  run('initSetup', [k, g], 'กำลังสร้างชีต…', () => { closeSheet(); toast('พร้อมใช้แล้ว'); });
}
function openGemini() {
  openSheet('รหัส Gemini', `<div class="fld"><label>วางรหัส (ขึ้นต้น AQ. หรือ AIza)</label><input class="inp" id="gIn"></div>
    <p class="note">ตัวเดียวกับแอปเก็บตังค์/ไร่ได้ หรือสร้างใหม่ที่ aistudio.google.com/apikey</p>`,
    `<button class="btn pri" onclick="saveGemini()">บันทึก</button>`);
}
function saveGemini() {
  const k = document.getElementById('gIn').value.trim();
  busy('กำลังเช็กรหัส…');
  api('setGeminiKey', [k]).then(r => { busy(false); if (r && r.ok) { D.gemini = true; closeSheet(); toast('✅ รหัสใช้ได้'); render(); } else alert('รหัสใช้ไม่ได้ (' + (r && r.code) + ')'); })
    .catch(e => { busy(false); handleErr(e); });
}
function openChangeKey() {
  openSheet('เปลี่ยนรหัสเข้าแอป', `${D && D.weakKey ? `<div class="alert info" style="margin-top:0">รหัสตอนนี้สั้นกว่า ${KEY_MIN} ตัว คนอื่นสุ่มเดาได้ ควรเปลี่ยน</div>` : ''}
    <div class="fld"><label>รหัสเดิม</label><input class="inp" id="okIn" type="password" autocomplete="current-password"></div>
    <div class="fld"><label>รหัสใหม่ (อย่างน้อย ${KEY_MIN} ตัว)</label><input class="inp" id="nkIn" type="password" autocomplete="new-password"></div>
    <div class="alert info"><b>เปลี่ยนแล้วต้องแก้รหัสอีก 3 ที่ ไม่งั้นหยุดทำงานเงียบ ๆ:</b><br>
    1) Cloudflare › Worker lod-poong-push › Settings › Variables and Secrets › <b>LP_KEY</b> (แจ้งเตือนให้จด)<br>
    2) GitHub › beethayu/lod-poong › Settings › Secrets and variables › Actions › <b>LP_KEY</b> (ข้อมูล Garmin)<br>
    3) ทางลัด iOS (Xiaomi / Apple Health) ช่อง <b>k</b></div>`, `<button class="btn pri" onclick="changeKey()">เปลี่ยน</button>`);
}
function changeKey() {
  const o = document.getElementById('okIn').value.trim(), k = document.getElementById('nkIn').value.trim();
  if (k.length < KEY_MIN) return alert('รหัสใหม่อย่างน้อย ' + KEY_MIN + ' ตัว');
  busy('กำลังเปลี่ยน…');
  api('changeApiKey', [k, o]).then(() => { busy(false); lsSet(KEY_STORE, k); if (D) D.weakKey = false; closeSheet(); alert('เปลี่ยนรหัสแล้ว อย่าลืมแก้ LP_KEY ใน Cloudflare, GitHub และทางลัด iOS'); render(); }).catch(e => { busy(false); handleErr(e); });
}

// ===== เริ่ม =====
function showWatchNote() {
  alert('⌚ ทำไม Apple Watch ไม่ซิงก์อัตโนมัติ:\nคำสั่งลัด iOS (Apple Health) มักรวนเมื่อรันอัตโนมัติ\n\nแนะนำ: ดูก้าวและการนอนบน Apple Watch โดยตรง ส่วนในแอปนี้เน้นจดอาหาร น้ำหนัก และสุขภาพแทนครับ');
}
function openProfiles() {
  const renderList = list => {
    const cur = curProfile();
    openSheet('เลือกโปรไฟล์', `<div class="card">${list.map(p => `<button class="row" onclick="selectProfile('${p.id}',${!!p.hasPin})">
      <div class="ico">${p.sex === 'female' ? '👩' : '👨'}</div>
      <div class="grow"><div class="t1">${esc(p.name)}${p.id === cur ? ' ✓' : ''}</div><div class="t2">${p.device === 'watch' ? 'Apple Watch' : p.device === 'garmin' ? 'Garmin' : 'iPhone'}${p.hasPin ? ' · 🔒 มี PIN' : ''}</div></div><span>›</span></button>`).join('')}</div>`,
      `<button class="btn pri" onclick="openNewProfile()">＋ เพิ่มโปรไฟล์ใหม่</button>`);
  };
  if (D && D.profiles) renderList(D.profiles);
  else api('listProfiles').then(renderList).catch(e => handleErr(e));
}
function selectProfile(pid, hasPin) {
  if (hasPin && !lsGet(PT_STORE + pid)) return showPinBox(pid);
  lsSet(PROF_STORE, pid);
  syncQ = loadQ();
  PU = { st: '', chk: false };
  D = null;
  try { const c = JSON.parse(lsGet(dataKey()) || 'null'); if (c && c.log) D = c; } catch (e) {}
  closeSheet();
  load(true);
}
function showPinBox(pid) {
  openSheet('ใส่ PIN โปรไฟล์', `<div class="fld"><label>PIN 4–6 หลัก</label><input class="inp" id="pinIn" type="password" inputmode="numeric" maxlength="6" autocomplete="off"></div>`,
    `<button class="btn" onclick="selectProfile('p1',false)">กลับโปรไฟล์หลัก</button><button class="btn pri" onclick="doVerifyPin('${pid}')">ยืนยัน</button>`);
}
function doVerifyPin(pid) {
  const pin = document.getElementById('pinIn').value.trim();
  busy('กำลังตรวจ PIN…');
  api('verifyPin', [pid, pin]).then(r => {
    busy(false);
    lsSet(PT_STORE + pid, r.pt);
    lsSet(PROF_STORE, pid);
    syncQ = loadQ();
    PU = { st: '', chk: false };
    D = null;
    closeSheet();
    load(true);
  }).catch(e => { busy(false); alert(e.message); });
}
function openNewProfile() {
  openSheet('เพิ่มโปรไฟล์ใหม่', `<div class="fld"><label>ชื่อ</label><input class="inp" id="npName" placeholder="เช่น แฟน"></div>
    <div class="fld"><label>เพศ</label><select class="inp" id="npSex"><option value="female">หญิง</option><option value="male">ชาย</option></select></div>
    <div class="fld"><label>วันเกิด</label><input class="inp" id="npBirth" type="date"></div>
    <div class="fld"><label>อุปกรณ์ที่ใช้</label><select class="inp" id="npDev" onchange="if(this.value==='watch')showWatchNote()"><option value="iphone">iPhone อย่างเดียว</option><option value="watch">Apple Watch</option><option value="other">อื่น ๆ</option></select></div>
    <div class="fld"><label><input type="checkbox" id="npKb" checked> โหมดออกกำลังตามคลิป Kettlebell 15 นาที</label></div>
    <div class="fld"><label>ตั้ง PIN 4–6 หลัก</label><input class="inp" id="npPin" type="password" inputmode="numeric" maxlength="6" placeholder="เช่น 1234"></div>`,
    `<button class="btn pri" onclick="saveNewProfile()">สร้างโปรไฟล์</button>`);
}
function saveNewProfile() {
  const name = document.getElementById('npName').value.trim();
  const sex = document.getElementById('npSex').value;
  const birth = document.getElementById('npBirth').value;
  const device = document.getElementById('npDev').value;
  const kb = document.getElementById('npKb').checked;
  const pin = document.getElementById('npPin').value.trim();
  if (!name) return alert('ใส่ชื่อโปรไฟล์');
  if (!/^\d{4,6}$/.test(pin)) return alert('ตั้ง PIN เป็นตัวเลข 4–6 หลัก');
  busy('กำลังสร้างโปรไฟล์…');
  api('saveProfile', [{ name, sex, birth, device, pin, modes: { bp: false, pcos: false, kb } }]).then(r => {
    busy(false);
    lsSet(PT_STORE + r.profile.id, r.pt);
    lsSet(PROF_STORE, r.profile.id);
    syncQ = loadQ();
    PU = { st: '', chk: false };
    D = null;
    closeSheet();
    toast('สร้างโปรไฟล์แล้ว');
    load(true);
  }).catch(e => { busy(false); alert(e.message); });
}
function load(force) {
  loadQuotes();
  const hadErr = !!netErr; netErr = '';   // เคยขึ้นแถบเน็ตหลุด → ต้องวาดใหม่ให้แถบหาย
  // force = ต้องวาดใหม่ (คิวถูกปฏิเสธ/ลองใหม่)
  // (1 ธ.ค.: คอมเมนต์นี้เคยอยู่กลางบรรทัด กลืน syncResume() กับ .catch ทิ้ง → โหลดพลาดแล้วแอปเงียบค้าง · คิวบันทึกไม่เดินต่อ)
  return api('getAll').then(d => { setData(d, !force && !hadErr && !!D && !D.needsSetup); syncResume(); }).catch(e => {
    if (e.pinAuth) { try { localStorage.removeItem(PT_STORE + curProfile()); } catch (x) {} return showPinBox(curProfile()); }
    if (e.auth) { if (!D) netErr = 'รหัสเข้าแอปไม่ถูกต้อง'; render(); return showKeyBox(); }
    if (e.setup) { D = { needsSetup: true }; render(); return showSetup(); }
    netErr = e.message; render();
    if (syncQ.length) syncLater(60000, 'ยังไม่ได้ส่ง ' + syncQ.length + ' รายการ · จะส่งเองเมื่อเน็ตกลับ');
  });
}
let updNew = '', updLast = 0, updRetry = null;
const buildTxt = b => { const m = /^(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})/.exec(b || ''); return m ? +m[3] + ' ' + TH_M[+m[2] - 1] + ' ' + m[4] + ':' + m[5] : (b === '__BUILD__' ? 'ทดสอบในเครื่อง' : '-'); };
// ห้ามโหลดใหม่ระหว่าง: บันทึก/รอ AI · โค้ชกำลังตอบ · พิมพ์อยู่ · รูปรอส่ง · กำลังฝึก · ฟอร์มเพิ่ม
function updBusy() {
  return !!(pending || syncing || syncQ.length || apiLive || aiBusy || W || tab === 'add' || (typeof photos !== 'undefined' && photos.length) || /INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || ''));
}
function updBar(show) {
  let b = document.getElementById('updbar');
  if (!show) { if (b) b.remove(); return; }
  if (!b) { b = document.createElement('button'); b.id = 'updbar'; b.onclick = () => updGo(true); document.body.appendChild(b); }
  b.textContent = '✨ มีเวอร์ชันใหม่ (' + buildTxt(updNew) + ') · แตะเพื่อโหลด';
}
function updGo(force) {
  if (!updNew) return;
  if (!force && updBusy()) { updBar(true); clearTimeout(updRetry); updRetry = setTimeout(() => updGo(), 15000); return; }
  try { sessionStorage.setItem('lp_upd_from', APP_BUILD); } catch (e) {}
  location.replace(location.pathname + '?v=' + encodeURIComponent(updNew) + location.hash);
}
function checkUpdate(manual) {
  if (APP_BUILD === '__BUILD__' || location.protocol === 'file:') { if (manual) toast('โหมดทดสอบ ไม่มีเวอร์ชันให้เช็ก'); return; }
  if (!manual && Date.now() - updLast < 20000) return;
  updLast = Date.now();
  if (manual) toast('กำลังเช็กอัปเดต…');
  fetch(location.pathname + '?t=' + Date.now(), { cache: 'no-store' }).then(r => r.ok ? r.text() : '').then(t => {
    const m = /const APP_BUILD = '([^']+)'/.exec(t || '');
    if (!m || m[1] === '__BUILD__') { if (manual) toast('เช็กไม่สำเร็จ ลองใหม่'); return; }
    if (m[1] === APP_BUILD) { if (manual) toast('✅ เป็นเวอร์ชันล่าสุดแล้ว · ' + buildTxt(APP_BUILD)); return; }
    // ไม่โหลดหน้าใหม่เองระหว่างใช้ (เดิมโหลดเอง 3 วิหลังเปิด → จอขาวหลายวิ แตะอะไรไม่ได้ · ผู้ใช้ 1 ธ.ค.) → ขึ้นแถบให้แตะเอง
    updNew = m[1]; if (manual === true) updGo(true); else updBar(true);
  }).catch(() => { if (manual) toast('เชื่อมต่อไม่ได้ ตรวจสอบเน็ต'); });
}
// หลังโหลดเวอร์ชันใหม่: แจ้ง + ลบ ?v= ออกจากลิงก์
(function () {
  let from = null; try { from = sessionStorage.getItem('lp_upd_from'); sessionStorage.removeItem('lp_upd_from'); } catch (e) {}
  if (/[?&]v=/.test(location.search)) { const q = new URLSearchParams(location.search); q.delete('v'); history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash); }
  if (from && from !== APP_BUILD) setTimeout(() => toast('✅ อัปเดตแล้ว · ' + buildTxt(APP_BUILD)), 600);
})();
// ลิงก์จากการแจ้งเตือน · live = แอปเปิดอยู่แล้ว (ส่งมาจาก SW) ต้องวาดจอเอง
function openLink(search, live) {
  if (live && /[?&](if|caff|add|chat)=/.test(String(search))) closeSheet();   // หน้าต่างค้างอยู่ จะบังฟอร์ม
  // ?if=start / ?if=end → เปิดการ์ด IF พร้อมตัวเลือกเวลา
  const ifq = (String(search).match(/[?&]if=(start|end)/) || [])[1];
  if (ifq) { tab = 'today'; ifMode = ifq; ifSel = selNow(); history.replaceState(null, '', location.pathname); if (live) render(); setTimeout(() => { const el = document.getElementById('ifcard'); if (el) el.scrollIntoView({ block: 'center' }); }, 400); }
  // ?caff=start → เปิดการ์ดงดคาเฟอีนพร้อมตัวเลือกเวลาเริ่มงด
  const caffq = (String(search).match(/[?&]caff=(start)/) || [])[1];
  if (caffq) { tab = 'today'; caffMode = caffq; caffSel = caffNowSel(); history.replaceState(null, '', location.pathname); if (live) render(); setTimeout(() => { const el = document.getElementById('caffcard'); if (el) el.scrollIntoView({ block: 'center' }); }, 400); }
  // ?add=food[&meal=lunch] / ?add=weight / ?add=exercise → เปิดฟอร์มจดทันที (ไม่มีข้อมูลในเครื่อง = รอโหลด สูงสุด ~6 วิ)
  const qs = new URLSearchParams(search), addK = qs.get('add'), addM = qs.get('meal');
  const lkTarget = qs.get('med') === '1' ? 'medbar' : qs.get('sup') === '1' ? 'supcard' : qs.get('bp') === '1' ? 'bpcard' : '';
  if (lkTarget) {
    const pTarget = qs.get('p');
    history.replaceState(null, '', location.pathname);
    if (pTarget && /^[a-z0-9_]{1,12}$/i.test(pTarget) && pTarget !== curProfile()) {
      const pr = ((D && D.profiles) || []).find(x => x.id === pTarget);
      selectProfile(pTarget, pr ? !!pr.hasPin : false);
    }
    tab = 'today';
    if (live) render();
    let mn = 0; const scrollMed = () => { const el = document.getElementById(lkTarget); if (el) el.scrollIntoView({ block: 'center' }); else if (mn++ < 20) setTimeout(scrollMed, 300); };
    setTimeout(scrollMed, 300);
    return;
  }
  if (qs.get('chat') === '1') {
    history.replaceState(null, '', location.pathname);
    if (live && (tab === 'add' || tab === 'coach')) return;   // กำลังกรอกฟอร์ม / อยู่หน้าโค้ชแล้ว = ไม่ทับข้อความที่พิมพ์ค้าง
    if (live) go('coach'); else tab = 'coach';
    return;
  }
  if (addK === 'food' || addK === 'weight' || addK === 'exercise') {
    history.replaceState(null, '', location.pathname);
    const meal = ['breakfast', 'lunch', 'dinner', 'snack'].indexOf(addM) >= 0 ? addM : undefined;
    if (!(live && tab === 'add')) tab = 'today';   // กำลังกรอกฟอร์มอยู่ = ไม่ทับของที่พิมพ์ค้าง
    else return;
    let n = 0; const openAdd = () => { if (!D && n++ < 20) return setTimeout(openAdd, 300); if (!D || D.needsSetup) return; try { openForm(addK, meal); } catch (e) {} };
    if (D && !D.needsSetup) openAdd(); else setTimeout(openAdd, 300);
  }
}
