// ===== ลดพุง: จดแคลอรี่ + ออกกำลัง + น้ำหนัก + โค้ช AI =====
// วันที่เก็บเป็นข้อความ yyyy-mm-dd (ค.ศ.) — หน้าเว็บแสดงเป็น พ.ศ.

const SH_ = {
  LOG: { name: 'Log', head: ['log_id', 'date', 'time', 'kind', 'meal', 'name', 'qty', 'kcal', 'protein', 'carb', 'fat',
    'ml', 'weight', 'fat_pct', 'muscle', 'minutes', 'source', 'msg_id', 'photo_id', 'note', 'created_at', 'waist', 'parts'] },
  CHAT: { name: 'Chat', head: ['msg_id', 'at', 'role', 'text', 'photo_id', 'log_ids', 'undone'] },
  SET: { name: 'Settings', head: ['key', 'value'] },
  TIP: { name: 'Tips', head: ['date', 'text', 'created_at'] },
  BODY: { name: 'BodyPhotos', head: ['photo_id', 'date', 'pose', 'file_id', 'thumb', 'created_at'] },
  SETS: { name: 'Sets', head: ['set_id', 'date', 'session_id', 'day_idx', 'ex_id', 'ex_name', 'set_no', 'reps', 'kg', 'feel', 'msg_id', 'created_at'] },
  DAILY: { name: 'Daily', head: ['date', 'steps', 'steps_at', 'sleep_min', 'sleep_from', 'sleep_to', 'updated_at',
    'sleep_score', 'sleep_deep', 'sleep_rem', 'sleep_light', 'sleep_awake', 'rhr', 'hrv', 'hrv_week', 'hrv_status',
    'bb_high', 'bb_low', 'bb_wake', 'stress', 'stress_max', 'readiness', 'vo2max', 'kcal_active', 'kcal_total',
    'int_min', 'floors', 'spo2', 'resp', 'garmin_at', 'bb_now', 'bb_now_at',
    'bb_chg', 'bb_drn', 'st_rest', 'st_low', 'st_med', 'st_high', 'bb_tl', 'gm_dev_at', 'hrv_7d_status'] },   // bb_tl = ไทม์ไลน์แบต/เครียด 15 นาที (กราฟในแอป)
  BP: { name: 'BP', head: ['bp_id', 'date', 'slot', 'time', 'sys1', 'dia1', 'pul1', 'sys2', 'dia2', 'pul2', 'sys', 'dia', 'pul', 'level', 'symptoms', 'note', 'created_at'] },
  MED: { name: 'Med', head: ['med_id', 'date', 'time', 'name', 'created_at'] },
  CYC: { name: 'Cycle', head: ['cyc_id', 'start', 'end', 'note', 'created_at'] },
  SYM: { name: 'Sym', head: ['date', 'tags', 'updated_at'] },
  SUP: { name: 'Sup', head: ['sup_id', 'date', 'item_id', 'time', 'name', 'created_at'] }
};
const TXT_COLS_ = ['date', 'time', 'at', 'key', 'value', 'qty', 'steps_at', 'sleep_from', 'sleep_to', 'hrv_status', 'hrv_7d_status', 'garmin_at', 'barcode', 'parts', 'bb_now_at', 'bb_tl', 'gm_dev_at', 'symptoms', 'slot', 'start', 'end', 'tags', 'sup_id', 'item_id'];   // barcode เป็นข้อความ (กันชีตตัดเลข 0 นำหน้า)
const KINDS_ = ['food', 'exercise', 'water', 'weight', 'fast', 'waist', 'caff'];
const MEALS_ = ['breakfast', 'lunch', 'dinner', 'snack'];

// ค่าเริ่มต้น (จากเครื่องชั่ง Xiaomi 18 ต.ค. 2569)
const DEFAULT_SET_ = {
  sex: 'male', height: 177, age: '', activity: 1.375, goal_weight: 100, rate: 2, water_goal: 2500,
  step_goal: 8000, ex_eatback: 0, cal_cycling: false, push_sleep: true, push_caff: true, push_meals: true, push_water: true, push_move: true, macro_auto: true, kcal: '', protein: '', carb: '', fat: '',
  focus: 'ลดไขมันหน้าท้อง · อาหารไทย/ร้านสะดวกซื้อ · โปรตีนพอเก็บกล้าม · ท่าไม่กระแทกเข่า'
};
const FIRST_WEIGHT_ = { date: '2026-10-18', weight: 108.0, fat_pct: 32.3, muscle: 69.1 };

// ---------- ชีต ----------
const SHARED_SHEETS_ = ['FoodRef', 'FoodUnits', 'HouseMenu', 'Products'];
var PROFILE_ = 'p1';
var ss__ = null, sheets__ = {};
function ss_() { return ss__ || (ss__ = SpreadsheetApp.getActiveSpreadsheet()); }
function sheetName_(def) {
  return (PROFILE_ !== 'p1' && SHARED_SHEETS_.indexOf(def.name) < 0) ? (PROFILE_ + '_' + def.name) : def.name;
}
function hasSheet_(def) { return !!ss_().getSheetByName(sheetName_(def)); }
function propKey_(base) { return PROFILE_ === 'p1' ? base : (base + '_' + PROFILE_); }

// จำชีตไว้ในรอบเรียกเดียวกัน (ไม่ต้องอ่านหัวตารางซ้ำทุกครั้ง)
function sheet_(def) {
  const name = sheetName_(def);
  if (sheets__[name]) return sheets__[name];
  return (sheets__[name] = sheetInit_(Object.assign({}, def, { name: name })));
}
function sheetInit_(def) {
  const ss = ss_();
  let sh = ss.getSheetByName(def.name);
  if (!sh) {
    // สร้างชีตใหม่ — กันสองคำขอสร้างชื่อเดียวกันพร้อมกัน
    const lock = inLock_ ? null : LockService.getScriptLock();
    if (lock) lock.waitLock(20000);
    try {
      SpreadsheetApp.flush();
      sh = ss.getSheetByName(def.name);
      if (sh) return sh;
      try { sh = ss.insertSheet(def.name); }
      catch (e) { SpreadsheetApp.flush(); sh = ss.getSheetByName(def.name); if (sh) return sh; throw e; }
      sh.getRange(1, 1, 1, def.head.length).setValues([def.head]).setFontWeight('bold');
      sh.setFrozenRows(1);
      def.head.forEach((h, i) => { if (TXT_COLS_.indexOf(h) >= 0) sh.getRange(1, i + 1, sh.getMaxRows(), 1).setNumberFormat('@'); });
      SpreadsheetApp.flush();
      return sh;
    } finally { if (lock) lock.releaseLock(); }
  }
  const cur = sh.getRange(1, 1, 1, Math.max(1, sh.getLastColumn())).getValues()[0];
  def.head.forEach(h => {
    if (cur.indexOf(h) < 0) {
      const c = sh.getLastColumn() + 1;
      sh.getRange(1, c).setValue(h).setFontWeight('bold');
      if (TXT_COLS_.indexOf(h) >= 0) sh.getRange(1, c, sh.getMaxRows(), 1).setNumberFormat('@');
      cur.push(h);
    }
  });
  return sh;
}

// ค่า Date ที่ชีตแปลงเอง → ข้อความ (คอลัมน์เวลาประทับ เช่น created_at เก็บวัน+เวลา ไม่ตัดเหลือแค่วัน)
function dateCell_(h, x) {
  // คอลัมน์ที่เก็บแค่เวลา HH:mm (steps_at ลงท้าย _at แต่ไม่ใช่วัน+เวลา)
  if (h === 'time' || h === 'steps_at' || h === 'bb_now_at' || h === 'gm_dev_at' || h === 'sleep_from' || h === 'sleep_to') return Utilities.formatDate(x, 'Asia/Bangkok', 'HH:mm');
  return Utilities.formatDate(x, 'Asia/Bangkok', /(_at|^at)$/.test(h) ? 'yyyy-MM-dd HH:mm:ss' : 'yyyy-MM-dd');
}

function rows_(def) {
  const sh = sheet_(def);
  const v = sh.getDataRange().getValues();
  const head = v[0];
  return v.slice(1).filter(r => r[0] !== '').map(r => {
    const o = {};
    head.forEach((h, i) => {
      let x = r[i];
      if (x instanceof Date) x = dateCell_(h, x);
      o[h] = x;
    });
    return o;
  });
}

function toRow_(sh, o) {
  const head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
  return head.map(h => (o[h] === undefined || o[h] === null) ? '' : o[h]);
}

function findRow_(sh, id) {
  const last = sh.getLastRow();
  if (last < 2) return -1;
  const ids = sh.getRange(1, 1, last, 1).getValues();
  for (let i = 1; i < ids.length; i++) if (String(ids[i][0]) === String(id)) return i + 1;
  return -1;
}

function upsert_(def, o) {
  const sh = sheet_(def);
  const r = findRow_(sh, o[def.head[0]]);
  const row = toRow_(sh, o);
  if (r > 0) sh.getRange(r, 1, 1, row.length).setValues([row]);
  else sh.getRange(sh.getLastRow() + 1, 1, 1, row.length).setValues([row]);
}

function appendMany_(def, list) {
  if (!list.length) return;
  const sh = sheet_(def);
  const rows = list.map(o => toRow_(sh, o));
  sh.getRange(sh.getLastRow() + 1, 1, rows.length, rows[0].length).setValues(rows);
}

function deleteWhere_(def, pred) {
  const sh = sheet_(def);
  const v = sh.getDataRange().getValues();
  const head = v[0];
  let n = 0;
  for (let i = v.length - 1; i >= 1; i--) {
    // แปลง Date เป็นข้อความแบบเดียวกับ rows_ (ชีตแปลงวันที่เองเมื่อเกินช่วงที่ตั้งฟอร์แมตข้อความไว้ → เทียบ t.date === today พลาด)
    const o = {};
    head.forEach((h, k) => {
      let x = v[i][k];
      if (x instanceof Date) x = dateCell_(h, x);
      o[h] = x;
    });
    if (v[i][0] !== '' && pred(o)) { sh.deleteRow(i + 1); n++; }
  }
  return n;
}

// เวลา + ลำดับในรอบเรียก + สุ่ม 4 หลัก (เดิมสุ่ม 0–1295 ไม่เติม 0 → สร้าง 20 เซ็ตในมิลลิวินาทีเดียวกันมีโอกาสชน)
var idSeq__ = 0;
function newId_(p) {
  idSeq__ = (idSeq__ + 1) % 1296;
  return p + Date.now().toString(36).toUpperCase() + idSeq__.toString(36).toUpperCase().padStart(2, '0') +
    Math.floor(Math.random() * 1679616).toString(36).toUpperCase().padStart(4, '0');
}
function today_() { return Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyyy-MM-dd'); }
function nowTime_() { return Utilities.formatDate(new Date(), 'Asia/Bangkok', 'HH:mm'); }
function nowStr_() { return Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyyy-MM-dd HH:mm:ss'); }
// แปลงข้อความเป็นตัวเลข: เลขไทย ๐–๙ ได้ · "75,5" (คอมมา + 1–2 หลัก) = ทศนิยม · "1,500" = หลักพัน — ตรงกับ num ในหน้าเว็บ
function numStr_(x) {
  let s = String(x == null ? '' : x).trim().replace(/[๐-๙]/g, d => String(d.charCodeAt(0) - 0x0E50));
  s = /^-?\d+,\d{1,2}$/.test(s) ? s.replace(',', '.') : s.replace(/,/g, '');
  return Number(s);
}
function num_(x) { const n = numStr_(x); return isFinite(n) ? Math.round(n * 10) / 10 : 0; }
function addDays_(iso, k) {
  const d = new Date(iso + 'T12:00:00+07:00'); d.setDate(d.getDate() + k);
  return Utilities.formatDate(d, 'Asia/Bangkok', 'yyyy-MM-dd');
}
function isoDate_(s) {
  s = String(s || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  throw new Error('วันที่ไม่ถูกต้อง: ' + s);
}
function isTrue_(x) { return x === true || String(x).toUpperCase() === 'TRUE' || x === 1 || x === '1'; }
// สัดส่วนคืนแคลออกกำลัง+ก้าวเกินฐาน (ค่าเริ่มต้น 0 = ไม่คืน เข้ากับ IF · เลือกได้ 0.5 / 0.25 / 0)
function exEatback_(s) {
  const v = s && s.ex_eatback;
  if (v === '' || v == null) return 0;
  const n = Number(v);
  return isFinite(n) && n >= 0 && n <= 1 ? n : 0;
}
var inLock_ = false;
function withLock_(f) {
  if (inLock_) return f();
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  inLock_ = true;
  try { return f(); } finally { inLock_ = false; lock.releaseLock(); }
}

function setupSheets_() {
  Object.keys(SH_).forEach(k => { if (k !== 'BP' && k !== 'MED' && k !== 'CYC' && k !== 'SYM' && k !== 'SUP') sheet_(SH_[k]); });
  const ss = ss_();
  const s1 = ss.getSheetByName('Sheet1') || ss.getSheetByName('ชีต1');
  if (s1 && ss.getSheets().length > 1 && s1.getLastRow() === 0) ss.deleteSheet(s1);
  if (!rows_(SH_.SET).length) {
    const baseSet = Object.assign({}, DEFAULT_SET_);
    const pr = profileOf_(PROFILE_);
    if (pr && PROFILE_ !== 'p1') {
      if (pr.sex) baseSet.sex = pr.sex;
      if (pr.birth) baseSet.birth = pr.birth;
      if (pr.device) baseSet.device = pr.device;
      if (pr.modes) baseSet.modes = pr.modes;
      if (pr.modes && pr.modes.kb) baseSet.focus = 'ลดไขมัน · อาหารไทย · โปรตีนถึงเป้า · ออกกำลังตามคลิป Kettlebell 15 นาที';
    }
    appendMany_(SH_.SET, Object.keys(baseSet).map(k => ({ key: k, value: JSON.stringify(baseSet[k]) })));
  }
  if (!rows_(SH_.LOG).length && PROFILE_ === 'p1') {
    appendMany_(SH_.LOG, [Object.assign({ log_id: newId_('L'), time: '07:00', kind: 'weight', name: 'น้ำหนัก',
      source: 'manual', note: 'เครื่องชั่ง Xiaomi', created_at: nowStr_() }, FIRST_WEIGHT_)]);
  }
}

// ---------- โปรไฟล์ + PIN ----------
function profilesRaw_() {
  const raw = PropertiesService.getScriptProperties().getProperty('PROFILES');
  if (!raw) return [{ id: 'p1', name: 'โปรไฟล์หลัก', sex: 'male', birth: '', device: 'garmin', pin_hash: '', salt: '', modes: { bp: false, pcos: false, kb: false, ttc: false } }];
  try {
    const arr = JSON.parse(raw);
    return Array.isArray(arr) && arr.length ? arr : [{ id: 'p1', name: 'โปรไฟล์หลัก', sex: 'male', birth: '', device: 'garmin', pin_hash: '', salt: '', modes: { bp: false, pcos: false, kb: false, ttc: false } }];
  } catch (e) {
    return [{ id: 'p1', name: 'โปรไฟล์หลัก', sex: 'male', birth: '', device: 'garmin', pin_hash: '', salt: '', modes: { bp: false, pcos: false, kb: false, ttc: false } }];
  }
}
function profileOf_(pid) {
  return profilesRaw_().find(p => p.id === pid) || null;
}
function profilesPublic_() {
  return profilesRaw_().map(p => ({
    id: p.id, name: p.name || p.id, sex: p.sex || 'male', birth: p.birth || '', device: p.device || 'iphone',
    hasPin: !!p.pin_hash, modes: Object.assign({ ttc: false }, p.modes || {})
  }));
}
function listProfiles() { return profilesPublic_(); }
function hexBytes_(bytes) {
  return bytes.map(b => ('0' + ((b < 0 ? b + 256 : b) & 255).toString(16)).slice(-2)).join('');
}
function pinHash_(pin, salt) {
  return hexBytes_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(salt) + ':' + String(pin), Utilities.Charset.UTF_8));
}
function profileSecret_() {
  const props = PropertiesService.getScriptProperties();
  let sec = props.getProperty('PROFILE_SECRET');
  if (!sec) {
    sec = newId_('SEC') + newId_('K');
    props.setProperty('PROFILE_SECRET', sec);
  }
  return sec;
}
function profileToken_(pid) {
  const p = profileOf_(pid) || {};
  return hexBytes_(Utilities.computeHmacSha256Signature(String(pid) + ':' + (p.salt || ''), profileSecret_()));
}
function verifyProfileToken_(pid, pt) {
  if (!pt) return false;
  return String(pt) === profileToken_(pid);
}
function verifyPin(pid, pin) {
  if (authFails_() >= AUTH_MAX_FAIL_) throw new Error('LOCK: ใส่รหัสผิดหลายครั้ง ปิดรับชั่วคราว ลองใหม่ใน 10 นาที');
  pid = String(pid || 'p1');
  const p = profileOf_(pid);
  if (!p) throw new Error('ไม่พบโปรไฟล์');
  if (!p.pin_hash) return { ok: true, pt: profileToken_(pid) };
  if (pinHash_(String(pin || '').trim(), p.salt || '') !== p.pin_hash) {
    authFail_();
    Utilities.sleep(800);
    throw new Error('PIN: รหัส PIN ไม่ถูกต้อง');
  }
  return { ok: true, pt: profileToken_(pid) };
}
function saveProfile(prof) {
  return withLock_(() => {
    prof = prof || {};
    const list = profilesRaw_();
    const isNew = !prof.id;
    let pid = isNew ? '' : String(prof.id).trim();
    if (!isNew && PROFILE_ !== pid) throw new Error('PIN_AUTH: ไม่มีสิทธิ์แก้โปรไฟล์อื่น');
    if (isNew) {
      let maxN = 1;
      list.forEach(x => { const m = /^p(\d+)$/.exec(x.id); if (m) maxN = Math.max(maxN, Number(m[1])); });
      pid = 'p' + (maxN + 1);
    }
    const idx = list.findIndex(x => x.id === pid);
    const old = idx >= 0 ? list[idx] : {};
    const pin = prof.pin != null ? String(prof.pin).trim() : '';
    if (isNew && pid !== 'p1' && !/^\d{4,6}$/.test(pin)) throw new Error('กรุณาตั้ง PIN 4–6 หลัก');
    if (pin && !/^\d{4,6}$/.test(pin)) throw new Error('PIN ต้องเป็นตัวเลข 4–6 หลัก');
    let salt = old.salt || '', pin_hash = old.pin_hash || '';
    if (pin) { salt = newId_('SLT'); pin_hash = pinHash_(pin, salt); }
    const modesIn = prof.modes || old.modes || {};
    const item = {
      id: pid,
      name: String(prof.name || old.name || pid).trim().slice(0, 40),
      sex: prof.sex === 'female' ? 'female' : (prof.sex === 'male' ? 'male' : (old.sex || 'male')),
      birth: /^\d{4}-\d{2}-\d{2}$/.test(String(prof.birth || '')) ? String(prof.birth) : (old.birth || ''),
      device: ['iphone', 'watch', 'garmin', 'other'].indexOf(prof.device) >= 0 ? prof.device : (old.device || 'iphone'),
      pin_hash: pin_hash,
      salt: salt,
      modes: { bp: !!modesIn.bp, pcos: !!modesIn.pcos, kb: !!modesIn.kb, ttc: modesIn.ttc !== undefined ? !!modesIn.ttc : !!(old.modes && old.modes.ttc) }
    };
    if (idx >= 0) list[idx] = item; else list.push(item);
    PropertiesService.getScriptProperties().setProperty('PROFILES', JSON.stringify(list));
    return { profile: profilesPublic_().find(x => x.id === pid), pt: profileToken_(pid) };
  });
}

// ---------- ตั้งค่า ----------
function settings_() {
  const s = Object.assign({}, DEFAULT_SET_);
  const pr = profileOf_(PROFILE_);
  if (pr) {
    if (pr.sex) s.sex = pr.sex;
    if (pr.birth) s.birth = pr.birth;
    if (pr.device) s.device = pr.device;
    if (pr.modes) s.modes = pr.modes;
    if (PROFILE_ !== 'p1' && pr.modes && pr.modes.kb) s.focus = 'ลดไขมัน · อาหารไทย · โปรตีนถึงเป้า · ออกกำลังตามคลิป Kettlebell 15 นาที';
  }
  rows_(SH_.SET).forEach(r => { try { s[r.key] = JSON.parse(r.value); } catch (e) { s[r.key] = r.value; } });
  // ttc ยึดค่าในโปรไฟล์ (แอปรุ่นเก่าบันทึก modes ทั้งก้อนโดยไม่มี ttc ลงชีต Settings)
  if (pr && pr.modes && pr.modes.ttc !== undefined) s.modes = Object.assign({}, s.modes || {}, { ttc: !!pr.modes.ttc });
  return s;
}

// รายการอาหารเสริม: สูงสุด 6 · ชื่อ 1–40 ตัว · เวลา 07:00–21:00 ทุก 30 นาที · ค่าผิด = โยน error ไม่บันทึกอะไรเลย
const SUP_MAX_ = 6;
function supAtOk_(at) {
  const m = /^(\d{2}):(00|30)$/.exec(String(at || ''));
  if (!m) return false;
  const min = Number(m[1]) * 60 + Number(m[2]);
  return min >= 420 && min <= 1260;
}
function cleanSupList_(raw) {
  let arr = raw;
  if (typeof arr === 'string') { try { arr = JSON.parse(arr); } catch (e) { throw new Error('รายการอาหารเสริมไม่ถูกต้อง'); } }
  if (!Array.isArray(arr)) throw new Error('รายการอาหารเสริมไม่ถูกต้อง');
  if (arr.length > SUP_MAX_) throw new Error('อาหารเสริมได้สูงสุด ' + SUP_MAX_ + ' รายการ');
  const seen = {};
  return arr.map(x => {
    x = x || {};
    const name = String(x.name == null ? '' : x.name).trim();
    if (!name || name.length > 40) throw new Error('ชื่ออาหารเสริมต้องยาว 1–40 ตัวอักษร');
    if (!supAtOk_(x.at)) throw new Error('เวลาเตือนต้องอยู่ช่วง 07:00–21:00 ทุก 30 นาที');
    let id = String(x.id || '');
    if (!/^S[0-9A-Za-z]{3,40}$/.test(id)) id = newId_('S');
    if (seen[id]) throw new Error('รหัสรายการซ้ำ');
    seen[id] = 1;
    return { id: id, name: name, at: String(x.at), on: x.on !== false && String(x.on) !== 'false' };
  });
}

function saveSettings(obj) {
  return withLock_(() => {
    obj = Object.assign({}, obj || {});
    if (obj.sup_list !== undefined) obj.sup_list = cleanSupList_(obj.sup_list);
    if (obj.long_runs !== undefined) {
      const from = addDays_(today_(), -59);
      obj.long_runs = [].concat(obj.long_runs || []).map(String).filter((d, i, a) => /^\d{4}-\d{2}-\d{2}$/.test(d) && d >= from && a.indexOf(d) === i).sort();
    }
    const sh = sheet_(SH_.SET);
    Object.keys(obj || {}).forEach(k => {
      if (!/^[a-z_]+$/.test(k) || k === 'hk_last' || k === 'gm_last') return;
      const o = { key: k, value: JSON.stringify(obj[k]) };
      upsert_(SH_.SET, o);
    });
    return { ok: true };
  });
}

// ---------- ข้อมูลทั้งหมด ----------
function getAll() {
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('API_KEY')) return { needsSetup: true, today: today_() };
  if (!hasSheet_(SH_.LOG)) setupSheets_();
  const t = today_();
  const from = addDays_(t, -400), tlCut = addDays_(t, -7);
  const chat = rows_(SH_.CHAT);
  const tip = rows_(SH_.TIP).filter(x => x.date === t).pop();
  const s = settings_();
  const out = {
    today: t,
    now: nowTime_(),
    profile: PROFILE_,
    profiles: profilesPublic_(),
    gh_sync: !!PropertiesService.getScriptProperties().getProperty('GH_TOKEN'),   // ปุ่ม ↻ ซิงก์ Garmin โชว์เมื่อตั้ง token แล้ว
    version: APP_VERSION,
    settings: s,
    log: rows_(SH_.LOG).filter(l => String(l.date) >= from),
    chat: chat.slice(-80),
    tip: tip ? tip.text : '',
    photos: bodyPhotos_(),
    sets: rows_(SH_.SETS).filter(x => String(x.date) >= addDays_(t, -180)),
    // ไทม์ไลน์กราฟ (bb_tl ~600 ตัวอักษร/วัน) ส่งแค่ 7 วันล่าสุด ไม่ให้ข้อมูลเปิดแอปบวม
    daily: hasSheet_(SH_.DAILY) ? rows_(SH_.DAILY).filter(x => String(x.date) >= addDays_(t, -120))
      .map(x => { if (x.bb_tl && String(x.date) < tlCut) { x = Object.assign({}, x); delete x.bb_tl; } return x; }) : [],
    gemini: !!props.getProperty('GEMINI_KEY'),
    weakKey: String(props.getProperty('API_KEY') || '').length < KEY_MIN_,   // รหัสเดิมสั้น → หน้าตั้งค่าเตือนให้เปลี่ยน
    sheetUrl: ss_().getUrl()
  };
  if (s.modes && s.modes.bp) {
    const bpCut = addDays_(t, -60);
    out.bp = hasSheet_(SH_.BP) ? rows_(SH_.BP).filter(x => String(x.date) >= bpCut) : [];
    out.med = hasSheet_(SH_.MED) ? rows_(SH_.MED).filter(x => String(x.date) >= bpCut) : [];
  }
  if (Array.isArray(s.sup_list) && s.sup_list.length) {
    const supCut = addDays_(t, -60);
    out.sup = hasSheet_(SH_.SUP) ? rows_(SH_.SUP).filter(x => String(x.date) >= supCut) : [];
  }
  if (s.modes && (s.modes.pcos || s.modes.ttc)) {
    const cycCut = addDays_(t, -400), symCut = addDays_(t, -60);
    out.cycle = hasSheet_(SH_.CYC) ? rows_(SH_.CYC).filter(x => String(x.start) >= cycCut) : [];
    out.sym = hasSheet_(SH_.SYM) ? rows_(SH_.SYM).filter(x => String(x.date) >= symCut) : [];
  }
  return out;
}

// ---------- บันทึก ----------
function cleanLog_(o) {
  const kind = KINDS_.indexOf(o.kind) >= 0 ? o.kind : 'food';
  const out = {
    log_id: o.log_id || newId_('L'),
    date: isoDate_(o.date || today_()),
    time: /^\d{1,2}:\d{2}$/.test(String(o.time || '')) ? String(o.time).padStart(5, '0') : nowTime_(),
    kind: kind,
    meal: kind === 'food' ? (MEALS_.indexOf(o.meal) >= 0 ? o.meal : mealOf_(o.time || nowTime_())) : '',
    name: String(o.name || '').trim().slice(0, 120),
    qty: String(o.qty || '').trim().slice(0, 60),
    kcal: '', protein: '', carb: '', fat: '', ml: '', weight: '', fat_pct: '', muscle: '', minutes: '', waist: '',
    source: o.source || 'manual',
    msg_id: o.msg_id || '',
    photo_id: o.photo_id || '',
    note: String(o.note || '').trim().slice(0, 300),
    created_at: o.created_at || nowStr_(),
    parts: kind === 'food' ? cleanParts_(o.parts) : ''
  };
  if (kind === 'food') {
    if (!out.name) throw new Error('ใส่ชื่ออาหาร');
    out.kcal = Math.max(0, Math.round(num_(o.kcal)));
    ['protein', 'carb', 'fat'].forEach(k => out[k] = Math.max(0, num_(o[k])));
  } else if (kind === 'exercise') {
    if (!out.name) throw new Error('ใส่ชื่อการออกกำลัง');
    out.minutes = Math.max(0, Math.round(num_(o.minutes)));
    out.kcal = Math.max(0, Math.round(num_(o.kcal)));
  } else if (kind === 'fast' || kind === 'caff') {
    out.minutes = Math.max(0, Math.round(num_(o.minutes)));
  } else if (kind === 'water') {
    out.ml = Math.round(num_(o.ml));
    if (!out.ml) throw new Error('ใส่ปริมาณน้ำ');
    out.name = out.name || 'น้ำ';
  } else if (kind === 'weight') {
    out.weight = num_(o.weight);
    if (out.weight < 30 || out.weight > 300) throw new Error('น้ำหนักไม่ถูกต้อง');
    out.fat_pct = o.fat_pct === '' || o.fat_pct == null ? '' : num_(o.fat_pct);
    out.muscle = o.muscle === '' || o.muscle == null ? '' : num_(o.muscle);
    out.name = 'น้ำหนัก';
  } else if (kind === 'waist') {
    out.waist = Math.round(num_(o.waist) * 10) / 10;
    if (out.waist < 40 || out.waist > 250) throw new Error('รอบเอวไม่ถูกต้อง (ซม.)');
    out.name = 'รอบเอว';
  }
  return out;
}

// รายการย่อยของแถวรวม (ข้าวราดแกง) → JSON [{n ชื่อ, q ปริมาณ, k แคล, p, c, f, s ที่มา}] · ไม่มี/ผิดรูป = ''
function cleanParts_(x) {
  let a = x;
  if (typeof a === 'string') { if (!a.trim()) return ''; try { a = JSON.parse(a); } catch (e) { return ''; } }
  if (!Array.isArray(a)) return '';
  const r1 = v => Math.max(0, Math.round(num_(v) * 10) / 10);
  const out = a.filter(p => p && String(p.n || '').trim()).slice(0, 15).map(p => ({ n: String(p.n).trim().slice(0, 80), q: String(p.q || '').trim().slice(0, 40),
    k: Math.max(0, Math.round(num_(p.k))), p: r1(p.p), c: r1(p.c), f: r1(p.f), s: String(p.s || '').trim().slice(0, 200) }));
  return out.length >= 2 ? JSON.stringify(out) : '';
}

function mealOf_(hhmm) {
  const h = Number(String(hhmm).split(':')[0]) + Number(String(hhmm).split(':')[1] || 0) / 60;
  if (h >= 4 && h < 10.5) return 'breakfast';
  if (h >= 10.5 && h < 14.5) return 'lunch';
  if (h >= 17 && h < 21) return 'dinner';
  return 'snack';
}

function normFoodName_(s) {
  return String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
}
function parseAtMs_(s) {
  const t = String(s || '').trim();
  if (!t) return NaN;
  return new Date(t.replace(' ', 'T') + (/[Z+]/.test(t) ? '' : '+07:00')).getTime();
}
// ซ้ำ = ชื่อเดียวกันในวันเดียวกัน และ (มื้อ+แคลตรงกัน หรือเพิ่งจดไปภายใน 2 นาที)
function isDupFood_(list, item, nowMs) {
  if (!item || item.kind !== 'food') return false;
  const nm = normFoodName_(item.name);
  if (!nm) return false;
  nowMs = nowMs || Date.now();
  return (list || []).some(l => l && l.kind === 'food' && String(l.log_id) !== String(item.log_id || '') &&
    normFoodName_(l.name) === nm && l.date === item.date &&
    ((l.meal === item.meal && num_(l.kcal) === num_(item.kcal)) || Math.abs(nowMs - parseAtMs_(l.created_at)) < 2 * 60000));
}

function saveLog(o) {
  return withLock_(() => {
    const clean = cleanLog_(o || {});
    const existing = rows_(SH_.LOG);
    const isEdit = existing.some(l => String(l.log_id) === String(clean.log_id));
    // force_dup = ผู้ใช้กดยืนยันแล้ว (cleanLog_ ไม่เก็บ flag ลงชีต)
    if (!isEdit && !(o && o.force_dup === true) && isDupFood_(existing, clean)) {
      return { ok: true, dup: true, confirm: true, log_id: clean.log_id, name: clean.name };
    }
    upsert_(SH_.LOG, clean);
    return { ok: true, saved: clean };
  });
}


// ---------- ความดันโลหิต & กินยา (โหมด bp) ----------
function bpLevel_(sys, dia, sysMax, diaMax, hasSym) {
  if (hasSym || Math.max(sys, sysMax || 0) >= 180 || Math.max(dia, diaMax || 0) >= 110) return 'red';
  if (sys >= 135 || dia >= 85) return 'orange';
  return 'green';
}

function bpRead_(sysRaw, diaRaw, pulRaw, idx) {
  if (sysRaw === '' || sysRaw == null || diaRaw === '' || diaRaw == null) throw new Error('กรอกค่าความดันครั้งที่ ' + idx + ' ให้ครบ');
  const sys = Math.round(numStr_(sysRaw)), dia = Math.round(numStr_(diaRaw));
  if (!isFinite(sys) || sys < 60 || sys > 260) throw new Error('ค่าตัวบนครั้งที่ ' + idx + ' ต้องอยู่ระหว่าง 60–260');
  if (!isFinite(dia) || dia < 30 || dia > 160) throw new Error('ค่าตัวล่างครั้งที่ ' + idx + ' ต้องอยู่ระหว่าง 30–160');
  if (sys <= dia) throw new Error('ค่าตัวบนต้องมากกว่าตัวล่าง (ครั้งที่ ' + idx + ')');
  let pul = '';
  if (pulRaw !== '' && pulRaw != null && String(pulRaw).trim() !== '') {
    pul = Math.round(numStr_(pulRaw));
    if (!isFinite(pul) || pul < 30 || pul > 200) throw new Error('ชีพจรครั้งที่ ' + idx + ' ต้องอยู่ระหว่าง 30–200');
  }
  return { sys: sys, dia: dia, pul: pul };
}

function saveBp(o) {
  return withLock_(() => {
    const s = settings_();
    if (!(s.modes && s.modes.bp)) throw new Error('ยังไม่ได้เปิดโหมดความดัน');
    o = o || {};
    const date = isoDate_(o.date || today_());
    const slot = o.slot === 'pm' ? 'pm' : (o.slot === 'am' ? 'am' : (nowTime_() < '14:00' ? 'am' : 'pm'));
    const time = /^\d{1,2}:\d{2}$/.test(String(o.time || '')) ? String(o.time).padStart(5, '0') : nowTime_();
    const r1 = bpRead_(o.sys1, o.dia1, o.pul1, 1);
    const r2 = bpRead_(o.sys2, o.dia2, o.pul2, 2);
    const sys = Math.round((r1.sys + r2.sys) / 2);
    const dia = Math.round((r1.dia + r2.dia) / 2);
    const pul = (r1.pul !== '' && r2.pul !== '') ? Math.round((r1.pul + r2.pul) / 2) : (r1.pul !== '' ? r1.pul : r2.pul);
    const symList = Array.isArray(o.symptoms) ? o.symptoms.map(x => String(x || '').trim()).filter(Boolean) : String(o.symptoms || '').split(',').map(x => x.trim()).filter(Boolean);
    const symptoms = symList.join(',').slice(0, 200);
    const level = bpLevel_(sys, dia, Math.max(r1.sys, r2.sys), Math.max(r1.dia, r2.dia), symList.length > 0);
    const bySlot = rows_(SH_.BP).find(r => String(r.date) === date && String(r.slot) === slot);
    const bpId = bySlot ? bySlot.bp_id : (o.bp_id || newId_('BP'));
    if (o.bp_id && bySlot && String(bySlot.bp_id) !== String(o.bp_id)) {
      deleteWhere_(SH_.BP, r => String(r.bp_id) === String(o.bp_id));
    }
    const row = {
      bp_id: bpId,
      date: date,
      slot: slot,
      time: time,
      sys1: r1.sys, dia1: r1.dia, pul1: r1.pul,
      sys2: r2.sys, dia2: r2.dia, pul2: r2.pul,
      sys: sys, dia: dia, pul: pul,
      level: level,
      symptoms: symptoms,
      note: String(o.note || '').trim().slice(0, 300),
      created_at: (bySlot && bySlot.created_at) || nowStr_()
    };
    upsert_(SH_.BP, row);
    return { ok: true, saved: row };
  });
}

function deleteBp(id) {
  return withLock_(() => {
    const s = settings_();
    if (!(s.modes && s.modes.bp)) throw new Error('ยังไม่ได้เปิดโหมดความดัน');
    deleteWhere_(SH_.BP, r => String(r.bp_id) === String(id));
    return { ok: true, deleted: String(id) };
  });
}

function saveMed(o) {
  return withLock_(() => {
    const s = settings_();
    if (!(s.modes && s.modes.bp)) throw new Error('ยังไม่ได้เปิดโหมดความดัน');
    o = o || {};
    const date = isoDate_(o.date || today_());
    if (o.taken === false) {
      deleteWhere_(SH_.MED, r => String(r.date) === date);
      return { ok: true, saved: null };
    }
    const time = /^\d{1,2}:\d{2}$/.test(String(o.time || '')) ? String(o.time).padStart(5, '0') : nowTime_();
    const existing = rows_(SH_.MED).find(r => String(r.date) === date);
    if (existing) return { ok: true, dup: true, saved: existing };
    const row = {
      med_id: newId_('M'),
      date: date,
      time: time,
      name: String(s.med_name || 'Cardiplot 10').trim().slice(0, 80) || 'Cardiplot 10',
      created_at: nowStr_()
    };
    upsert_(SH_.MED, row);
    return { ok: true, saved: row };
  });
}

const PCOS_TAGS_ = ['บวมน้ำ', 'เพลีย', 'สิว', 'อยากหวาน'];
function cleanTags_(arr) {
  const list = Array.isArray(arr) ? arr : (arr ? String(arr).split(',') : []);
  const out = [];
  list.forEach(t => {
    const s = String(t || '').trim();
    if (PCOS_TAGS_.indexOf(s) >= 0 && out.indexOf(s) < 0) out.push(s);
  });
  return out;
}
function cycleStatus_(cycRows, symRows, today) {
  const cycs = (cycRows || []).slice().sort((a, b) => String(a.start || '').localeCompare(String(b.start || '')));
  const openRow = cycs.filter(r => !String(r.end || '').trim()).pop();
  const lastRow = cycs.length ? cycs[cycs.length - 1] : null;
  let day = null;
  if (openRow) {
    const d0 = new Date(String(openRow.start).slice(0, 10) + 'T00:00:00Z').getTime();
    const d1 = new Date(String(today).slice(0, 10) + 'T00:00:00Z').getTime();
    day = (isFinite(d0) && isFinite(d1)) ? Math.max(1, Math.floor((d1 - d0) / 86400000) + 1) : 1;
  }
  const symRow = (symRows || []).find(r => String(r.date) === String(today));
  return {
    open: !!openRow,
    day: day,
    lastStart: lastRow ? String(lastRow.start || '') : '',
    tags: cleanTags_(symRow ? symRow.tags : [])
  };
}
function cycModeOn_(s) { return !!(s.modes && (s.modes.pcos || s.modes.ttc)); }
// ตรวจรอบเดือนก่อนบันทึก: ไม่ใช่วันอนาคต · ไม่ทับช่วงกับแถวอื่น · เปิดค้างได้ไม่เกิน 1 รอบ
function cycCheck_(list, row, td) {
  if (row.start > td) throw new Error('วันเริ่มเป็นวันในอนาคตไม่ได้');
  if (row.end && row.end > td) throw new Error('วันจบเป็นวันในอนาคตไม่ได้');
  const others = list.filter(r => String(r.cyc_id) !== String(row.cyc_id));
  if (!row.end && others.some(r => !String(r.end || '').trim())) throw new Error('มีรอบที่ยังไม่จบ');
  const end = row.end || '9999-12-31';
  if (others.some(r => String(r.start) <= end && row.start <= (String(r.end || '').trim() || '9999-12-31'))) throw new Error('รอบนี้ทับช่วงกับรอบอื่น');
}
function saveCycle(o) {
  return withLock_(() => {
    const s = settings_();
    if (!cycModeOn_(s)) throw new Error('ยังไม่ได้เปิดโหมดที่ใช้รอบเดือน');
    o = o || {};
    const td = today_();
    const list = rows_(SH_.CYC);
    // id มาจากหน้าเว็บได้ (ส่งซ้ำตอนเน็ตหลุดไม่เบิ้ล · กด "ยกเลิก" ลบถูกแถว)
    const cid = /^C[0-9A-Za-z]{4,40}$/.test(String(o.cyc_id || '')) ? String(o.cyc_id) : '';
    const same = cid ? list.find(r => String(r.cyc_id) === cid) : null;
    if (o.action === 'start') {
      if (same) return { ok: true, saved: same };
      if (list.some(r => !String(r.end || '').trim())) throw new Error('มีรอบที่ยังไม่จบ');
      const start = isoDate_(o.start || td);
      const row = { cyc_id: cid || newId_('C'), start: start, end: '', note: String(o.note || '').trim().slice(0, 300), created_at: nowStr_() };
      upsert_(SH_.CYC, row);
      return { ok: true, saved: row };
    }
    if (o.action === 'add') {
      if (same) return { ok: true, saved: same };
      const start = isoDate_(o.start), end = isoDate_(o.end);
      if (end < start) throw new Error('วันจบต้องไม่ก่อนวันเริ่ม');
      const row = { cyc_id: cid || newId_('C'), start: start, end: end, note: String(o.note || '').trim().slice(0, 300), created_at: nowStr_() };
      cycCheck_(list, row, td);
      upsert_(SH_.CYC, row);
      return { ok: true, saved: row };
    }
    if (o.action === 'end') {
      if (same && String(same.end || '').trim()) return { ok: true, saved: same };
      const openRow = same || list.filter(r => !String(r.end || '').trim()).sort((a, b) => String(a.start).localeCompare(String(b.start))).pop();
      if (!openRow) throw new Error('ไม่มีรอบที่กำลังเปิดอยู่');
      const end = isoDate_(o.end || td);
      if (end < String(openRow.start)) throw new Error('วันจบต้องไม่ก่อนวันเริ่ม');
      const row = Object.assign({}, openRow, { end: end, note: o.note !== undefined ? String(o.note || '').trim().slice(0, 300) : (openRow.note || '') });
      upsert_(SH_.CYC, row);
      return { ok: true, saved: row };
    }
    const id = String(o.cyc_id || '').trim();
    const ex = id ? list.find(r => String(r.cyc_id) === id) : null;
    if (id && !ex) throw new Error('ไม่พบรอบเดือนที่ต้องการแก้');
    const start = isoDate_(o.start || (ex && ex.start) || td);
    const end = o.end !== undefined ? (String(o.end || '').trim() ? isoDate_(o.end) : '') : (ex ? String(ex.end || '') : '');
    if (end && end < start) throw new Error('วันจบต้องไม่ก่อนวันเริ่ม');
    const row = {
      cyc_id: (ex && ex.cyc_id) || newId_('C'),
      start: start,
      end: end,
      note: o.note !== undefined ? String(o.note || '').trim().slice(0, 300) : ((ex && ex.note) || ''),
      created_at: (ex && ex.created_at) || nowStr_()
    };
    cycCheck_(list, row, td);
    upsert_(SH_.CYC, row);
    return { ok: true, saved: row };
  });
}
function deleteCycle(id) {
  return withLock_(() => {
    const s = settings_();
    if (!cycModeOn_(s)) throw new Error('ยังไม่ได้เปิดโหมดที่ใช้รอบเดือน');
    deleteWhere_(SH_.CYC, r => String(r.cyc_id) === String(id));
    return { ok: true, deleted: String(id) };
  });
}
function saveSym(o) {
  return withLock_(() => {
    const s = settings_();
    if (!cycModeOn_(s)) throw new Error('ยังไม่ได้เปิดโหมดที่ใช้รอบเดือน');
    o = o || {};
    const date = isoDate_(o.date || today_());
    const tags = cleanTags_(o.tags);
    if (!tags.length) {
      deleteWhere_(SH_.SYM, r => String(r.date) === date);
      return { ok: true, deleted: date };
    }
    const row = { date: date, tags: tags.join(','), updated_at: nowStr_() };
    upsert_(SH_.SYM, row);
    return { ok: true, saved: row };
  });
}

// ติ๊กอาหารเสริมทีละรายการ · 1 แถวต่อวันต่อรายการ (ไม่ใช้ชีต Med ซึ่งนับ 1 แถวต่อวันของยาความดัน)
function saveSup(o) {
  return withLock_(() => {
    const s = settings_();
    o = o || {};
    const list = Array.isArray(s.sup_list) ? s.sup_list : [];
    const item = list.find(x => x && String(x.id) === String(o.item_id));
    if (!item) throw new Error('ไม่พบรายการอาหารเสริม');
    const date = isoDate_(o.date || today_());
    if (date > today_()) throw new Error('วันที่เป็นวันในอนาคตไม่ได้');
    const sid = date + '_' + item.id;
    if (o.taken === false) {
      deleteWhere_(SH_.SUP, r => String(r.sup_id) === sid);
      return { ok: true, saved: null };
    }
    const existing = rows_(SH_.SUP).find(r => String(r.sup_id) === sid);
    if (existing) return { ok: true, dup: true, saved: existing };
    const time = /^\d{1,2}:\d{2}$/.test(String(o.time || '')) ? String(o.time).padStart(5, '0') : nowTime_();
    const row = { sup_id: sid, date: date, item_id: String(item.id), time: time, name: String(item.name), created_at: nowStr_() };
    upsert_(SH_.SUP, row);
    return { ok: true, saved: row };
  });
}

function deleteLog(id) {
  return withLock_(() => {
    // ออกกำลังที่มาจากนาฬิกา: จำไว้ ทางลัดรอบหน้าจะได้ไม่ใส่กลับมา
    const h = rows_(SH_.LOG).find(l => String(l.log_id) === String(id) && l.source === 'health' && l.msg_id);
    if (h) { const sk = (settings_().hk_skip || []).concat([h.msg_id]).slice(-200); upsert_(SH_.SET, { key: 'hk_skip', value: JSON.stringify(sk) }); }
    deleteWhere_(SH_.LOG, l => String(l.log_id) === String(id));
    return { ok: true, deleted: String(id) };
  });
}

// แตะทีละแก้ (ml บวก = เพิ่ม, ลบ = เอาออกอันล่าสุดของวันนั้น)
function addWater(date, ml) {
  return withLock_(() => {
    date = isoDate_(date || today_());
    ml = Math.round(num_(ml)) || 250;
    if (ml > 0) {
      upsert_(SH_.LOG, cleanLog_({ kind: 'water', date: date, ml: ml, source: 'tap' }));
    } else {
      const last = rows_(SH_.LOG).filter(l => l.kind === 'water' && l.date === date).pop();
      if (last) deleteWhere_(SH_.LOG, l => l.log_id === last.log_id);
    }
    return getAll();
  });
}

// ---------- นำเข้าน้ำหนักจากทางลัด iOS (Apple Health ← Xiaomi Home) ----------
// รับข้อความหลายบรรทัด แต่ละบรรทัดมีวันที่ (yyyy-mm-dd หรือ ISO 8601) + ตัวเลข
//   w 2026-10-18T07:12:00+07:00 108.0   (น้ำหนัก กก.)
//   f 2026-10-18T07:12:00+07:00 32.3    (% ไขมัน — 0.323 ก็ได้)
// ไม่มีตัวนำหน้า: เลข > 45 = น้ำหนัก, ไม่งั้น = % ไขมัน · หลายค่าในวันเดียวกันใช้ค่าล่าสุด · วันที่มีน้ำหนักแล้วไม่ลงซ้ำ (เติม % ไขมันให้ได้)
function importWeight_(lines) {
  {
    const day = {};
    lines.forEach(line => {
      // ใช้ตัวอ่านวันที่เดียวกับ Health.gs: มีเวลา+เขตเวลา (เช่น ...T23:30:00Z) → แปลงเป็นเวลาไทยก่อน (เดิมตัดข้อความตรงๆ วันชั่งเพี้ยนเป็นเมื่อวาน)
      ISO_RE_.lastIndex = 0;
      const mm = ISO_RE_.exec(line);
      if (!mm) return;
      const ms = mm[2] ? isoMs_(mm) : null;
      const m = [mm[0], ms != null ? bkk_(ms, 'yyyy-MM-dd') : mm[1], ms != null ? bkk_(ms, 'HH') : null, ms != null ? bkk_(ms, 'mm') : null];
      const rest = line.slice(mm.index + mm[0].length);
      const nm = rest.match(/(\d+(?:[.,]\d+)?)/);
      if (!nm) return;
      let v = Number(nm[1].replace(',', '.'));
      let k = (line.match(/^\s*([wf])\b/i) || [])[1];
      k = k ? k.toLowerCase() : (v > 45 ? 'w' : 'f');
      if (k === 'f' && v < 1) v = v * 100;
      const time = m[2] ? String(m[2]).padStart(2, '0') + ':' + m[3] : '07:00';
      const d = (day[m[1]] = day[m[1]] || {});
      if (!d[k] || time >= d[k].time) d[k] = { v: Math.round(v * 10) / 10, time: time };
    });
    const sh = sheet_(SH_.LOG);
    const log = rows_(SH_.LOG).filter(l => l.kind === 'weight');
    let added = 0, updated = 0, skipped = 0;
    const add = [];
    Object.keys(day).sort().forEach(date => {
      const d = day[date];
      const have = log.filter(l => l.date === date);
      if (!d.w) {
        // มีแต่ % ไขมัน → เติมให้แถวน้ำหนักของวันนั้นที่ยังไม่มี
        const h = have.find(l => l.fat_pct === '' || l.fat_pct == null);
        if (h && d.f) { h.fat_pct = d.f.v; upsert_(SH_.LOG, h); updated++; } else skipped++;
        return;
      }
      if (have.length) {
        const h = have.find(l => (l.fat_pct === '' || l.fat_pct == null) && Math.abs(num_(l.weight) - d.w.v) < 0.05);
        if (h && d.f) { h.fat_pct = d.f.v; upsert_(SH_.LOG, h); updated++; } else skipped++;
        return;
      }
      add.push(cleanLog_({ kind: 'weight', date: date, time: d.w.time, weight: d.w.v, fat_pct: d.f ? d.f.v : '',
        source: 'shortcut', note: 'Apple Health' }));
      added++;
    });
    appendMany_(SH_.LOG, add);
    return { added: added, updated: updated, skipped: skipped };
  }
}

// ---------- คำนวณเป้า (ตรงกับ calcTarget ในหน้าเว็บ) ----------
// ค่าเฉลี่ยน้ำหนัก/% ไขมัน 14 วันล่าสุด (นับจากวันที่ชั่งล่าสุด) ใช้คิดเป้าแคล · ไม่เหวี่ยงตามตาชั่งรายวัน (ตรงกับ bodyAvg ในหน้าเว็บ)
const BODY_AVG_DAYS_ = 14;
function bodyAvg_(log) {
  const ws = log.filter(l => l.kind === 'weight' && num_(l.weight) > 0)
    .sort((a, b) => (a.date + a.time) < (b.date + b.time) ? -1 : 1);
  if (!ws.length) return null;
  const last = ws[ws.length - 1];
  const from = new Date(new Date(last.date + 'T12:00:00Z').getTime() - (BODY_AVG_DAYS_ - 1) * 864e5).toISOString().slice(0, 10);
  let lfw = 0, lff = 0, sw = 0, nw = 0, sf = 0, nf = 0;
  ws.forEach(x => {
    const w = num_(x.weight), f0 = x.fat_pct !== '' ? num_(x.fat_pct) : 0;
    if (f0 > 0) { lfw = w; lff = f0; }
    if (x.date < from) return;
    sw += w; nw++;
    const f = fatCarry_(w, lfw, lff); if (f > 0) { sf += f; nf++; }
  });
  return { date: last.date, weight: Math.round(sw / nw * 10) / 10, fat_pct: nf ? Math.round(sf / nf * 10) / 10 : 0, n: nw, avg: true };
}
function latestWeight_(log) {
  const w = log.filter(l => l.kind === 'weight' && num_(l.weight) > 0)
    .sort((a, b) => (a.date + a.time) < (b.date + b.time) ? -1 : 1);
  const last = w[w.length - 1] || null;
  const lastFat = w.filter(l => l.fat_pct !== '' && num_(l.fat_pct) > 0).pop();
  return last ? { date: last.date, weight: num_(last.weight), fat_pct: fatCarry_(num_(last.weight), lastFat && num_(lastFat.weight), lastFat && num_(lastFat.fat_pct)) } : null;
}
// น้ำหนักใหม่ไม่มี % ไขมัน → มวลไม่รวมไขมันเท่าครั้งล่าสุดที่วัด แล้วคิด % ใหม่ (ตรงกับ fatCarry ในหน้าเว็บ)
function fatCarry_(w, fw, ff) {
  if (!(ff > 0)) return 0;
  if (!(fw > 0) || fw === w) return ff;
  const lbm = fw * (1 - ff / 100), f = (1 - lbm / w) * 100;
  return f > 5 && f < 60 ? Math.round(f * 10) / 10 : ff;
}

// สัดส่วนแมโคร (ตรงกับ SPLIT ในหน้าเว็บ): % ไขมัน
const SPLIT_ = [['bal', 0.30], ['low', 0.40], ['high', 0.20]];
// อายุจากวันเกิด (Settings.birth) ไม่งั้นใช้ age — ตรงกับ ageOf ในหน้าเว็บ
function ageOf_(s) {
  const b = String(s.birth || ''); if (!/^\d{4}-\d{2}-\d{2}$/.test(b)) return num_(s.age);
  const t = today_(); return Number(t.slice(0, 4)) - Number(b.slice(0, 4)) - (t.slice(5) < b.slice(5) ? 1 : 0);
}

// Calorie Cycling: ไม่มีเลขตายตัว · เป้า = ฐาน (สูตรปกติจากน้ำหนัก/%ไขมันล่าสุด + tdee_adj ไม่ต่ำกว่า floor) + add · โปรตีน = lbm×2 (ตรงกับ calcTarget ในหน้าเว็บ)
const CYCLING_LEVELS_ = {
  light: { key: 'light', label: 'เบา', add: 0 },
  mod:   { key: 'mod',   label: 'กลาง', add: 200 },
  heavy: { key: 'heavy', label: 'หนัก', add: 400 }
};
function dailyMap_() {
  const m = {};
  if (hasSheet_(SH_.DAILY)) rows_(SH_.DAILY).forEach(r => m[String(r.date)] = r);
  return m;
}
function cyclingLevelFromSteps_(steps) {
  if (steps == null || steps === '' || !isFinite(Number(steps)) || Number(steps) < 0) return 'light';
  const n = Number(steps);
  if (n > 12000) return 'heavy';
  if (n >= 7000) return 'mod';
  return 'light';
}
function cyclingInfo_(s, dailyMap, today) {
  if (PROFILE_ !== 'p1' || !isTrue_(s && s.cal_cycling)) return null;
  const yest = addDays_(today || today_(), -1);
  const ySteps = dailyMap && dailyMap[yest] ? dailyMap[yest].steps : null;
  const autoLv = cyclingLevelFromSteps_(ySteps);
  const ovr = s && s.cyc_ovr && s.cyc_ovr.date === (today || today_()) && CYCLING_LEVELS_[s.cyc_ovr.level] ? s.cyc_ovr.level : '';
  const lv = ovr || autoLv;
  return Object.assign({ auto: autoLv, manual: !!ovr, ySteps: ySteps }, CYCLING_LEVELS_[lv]);
}
// ไฟฟื้นตัว: ชีพจรพักเทียบค่าปกติ (แดง +8 · เหลือง +4) — ตรงกับ recoveryTraffic() ในหน้าเว็บ
function recoveryTraffic_(rhr, stress, base) {
  const r = Number(rhr);
  if (!(r > 0)) return null;
  const b = Number(base) > 0 ? Math.round(Number(base)) : 63;
  let lv = r >= b + 8 ? 2 : r >= b + 4 ? 1 : 0;
  const st = stress != null && stress !== '' && isFinite(Number(stress)) ? Number(stress) : null;
  const bumped = st != null && st > 50;
  if (bumped && lv < 2) lv++;
  const meta = [
    { level: 'green', label: 'เขียว', advice: 'ฝึกตามแผนได้ปกติ' },
    { level: 'yellow', label: 'เหลือง', advice: 'ลดเซต 30–50%' },
    { level: 'red', label: 'แดง', advice: 'วันนี้พัก เดินเบา' }
  ][lv];
  return Object.assign({ rhr: Math.round(r), base: b, stress: st != null ? Math.round(st) : null, bumped: bumped }, meta);
}

// HRV 7 วันของ Garmin: ใช้เป็นเกณฑ์เมื่อมีสถานะใช้ได้ ≥ 21 คืนใน 28 วันล่าสุด — ตรงกับ hrvStatus() ในหน้าเว็บ
const HRV_OK_RE_ = /^(BALANCED|UNBALANCED|LOW|POOR)$/;
function hrvStatus_(daily, today) {
  const of = i => { const x = daily[addDays_(today, -i)] || {}; const v = String(x.hrv_7d_status || x.hrv_status || '').toUpperCase(); return HRV_OK_RE_.test(v) ? v : ''; };
  let n = 0;
  for (let i = 0; i < 28; i++) if (of(i)) n++;
  return n >= 21 ? of(0) : '';
}
// ไฟฟื้นตัวของวันนี้: ชีพจรพัก/เครียด + หนี้การนอน + HRV — ตรงกับ recoveryToday() ในหน้าเว็บ (ยกเว้น readiness)
function recoveryToday_(daily, today, base, ss) {
  const x = daily[today];
  if (!x) return null;
  let t = recoveryTraffic_(x.rhr, x.stress, base);
  if (!t) return t;
  if (t.level === 'green' && (ss.debt5h || ss.low3n)) {
    const why = [];
    if (ss.debt5h) why.push('หนี้การนอน 7 วัน ' + ss.debtHr + ' ชม.');
    if (ss.low3n) why.push('นอนเฉลี่ย 3 คืน ' + ss.avg3Hr + ' ชม.');
    t = Object.assign({}, t, { level: 'yellow', label: 'เหลือง', advice: why.join(' · ') + ' — ลดเซต 30–50%' });
  }
  const hv = hrvStatus_(daily, today);
  if (hv === 'POOR' && t.level !== 'red') t = Object.assign({}, t, { level: 'red', label: 'แดง', advice: 'HRV 7 วันอยู่ระดับแย่ (POOR) — วันนี้พัก เดินเบา' });
  else if ((hv === 'LOW' || hv === 'UNBALANCED') && t.level === 'green') t = Object.assign({}, t, { level: 'yellow', label: 'เหลือง', advice: 'HRV 7 วัน ' + (hv === 'LOW' ? 'ต่ำ' : 'ไม่สมดุล') + ' — ลดเซต 30–50%' });
  return t;
}

// cyc: undefined = คิดเองจากชีต Daily (ทุกจุดที่เรียกได้เลข Cycling เท่ากัน) · null = ปิด · object = ใช้ที่ส่งมา
// วันวิ่งยาว (Settings.long_runs · p1 เฟส 3–4): +250 แคล เติมที่คาร์บอย่างเดียว — ตรงกับหน้าเว็บ
const LONG_ADD_ = 250, LONG_CARB_ = 63;
function longRunDay_(s, date) {
  const ph = Math.round(Number(s && s.train_phase));
  return PROFILE_ === 'p1' && (ph === 3 || ph === 4) && Array.isArray(s.long_runs) && s.long_runs.indexOf(date) >= 0;
}
function tgOn_(s, tg, d) {
  const k = (longRunDay_(s, d) ? 1 : 0) - (tg.long_run ? 1 : 0);
  return k ? Object.assign({}, tg, { kcal: tg.kcal + k * LONG_ADD_, carb: tg.carb + k * LONG_CARB_, long_run: k > 0 }) : tg;
}

function calcTarget_(s, log, cyc, date) {
  if (cyc === undefined) cyc = cyclingInfo_(s, dailyMap_(), today_());
  const lw = bodyAvg_(log) || { weight: 100, fat_pct: 0 };
  const w = lw.weight, f = lw.fat_pct;
  // มี % ไขมัน = เฉลี่ย Mifflin-St Jeor กับ Katch-McArdle · ไม่มี = Mifflin
  const mif = 10 * w + 6.25 * num_(s.height || 170) - 5 * (ageOf_(s) || 40) + (s.sex === 'female' ? -161 : 5);
  const bmr = f > 0 ? (mif + 370 + 21.6 * w * (1 - f / 100)) / 2 : mif;
  // activity ไม่ผ่าน num_ (num_ ปัดทศนิยม 1 ตำแหน่ง: 1.375 → 1.4 ทำให้เป้าเพี้ยนจากหน้าเว็บ ~50–100 แคล)
  const act = Number(s.activity);
  const tdee = bmr * (isFinite(act) && act > 0 ? act : 1.375) + num_(s.tdee_adj);  // ค่าปรับจาก "เช็กแผน" ในแท็บสรุป
  const rate = num_(s.rate) || 2;
  let kcal = tdee - rate * 7700 / 30;
  // ขั้นต่ำ: ขาดไม่เกิน 25% ของ TDEE และไม่ต่ำกว่า 1,500 ชาย / 1,200 หญิง (Jensen 2013 AHA/ACC/TOS) — ตรงกับหน้าเว็บ
  const floor = Math.round(Math.max(s.sex === 'female' ? 1200 : 1500, tdee * 0.75) / 10) * 10;
  const low = kcal < floor;
  if (low) kcal = floor;
  kcal = Math.round(kcal / 10) * 10;
  const base = kcal;
  const lbm = f > 0 ? w * (1 - f / 100) : num_(s.goal_weight || w) * 0.75;
  let protein = Math.round(lbm * 2), fat = Math.round(kcal * ((SPLIT_.find(x => x[0] === s.macro_split) || SPLIT_[0])[1]) / 9);
  let carb = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
  if (cyc && PROFILE_ === 'p1') {
    kcal = base + cyc.add;  // โปรตีนคงที่ = lbm×2 จากสูตรปกติ
    fat = Math.round(kcal * ((SPLIT_.find(x => x[0] === s.macro_split) || SPLIT_[0])[1]) / 9);
    carb = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
  } else if (!isTrue_(s.macro_auto)) {
    kcal = num_(s.kcal) || kcal; protein = num_(s.protein) || protein; carb = num_(s.carb) || carb; fat = num_(s.fat) || fat;
  }
  const long = longRunDay_(s, date || today_());
  if (long) { kcal += LONG_ADD_; carb += LONG_CARB_; }
  return { long_run: long, kcal: kcal, protein: protein, carb: carb, fat: fat, bmr: Math.round(bmr), tdee: Math.round(tdee), low: low, weight: w, fat_pct: f, base: base, floor: floor, cycling: cyc && PROFILE_ === 'p1' ? Object.assign({}, cyc, { kcal: kcal, protein: protein }) : null };
}

function setGeminiKey(k) {
  k = String(k || '').trim();
  if (k.length < 20) throw new Error('รหัส Gemini ดูไม่ถูกต้อง');
  PropertiesService.getScriptProperties().setProperty('GEMINI_KEY', k);
  return geminiCheck();
}

// ต้องใส่รหัสเดิมยืนยัน (กันคนหยิบเครื่องที่ปลดล็อกอยู่ไปเปลี่ยนรหัสล็อกเจ้าของ)
function changeApiKey(newKey, oldKey) {
  if (String(oldKey || '').trim() !== apiKey_()) throw new Error('รหัสเดิมไม่ถูกต้อง');
  newKey = String(newKey || '').trim();
  if (newKey.length < KEY_MIN_) throw new Error('รหัสสั้นเกินไป (อย่างน้อย ' + KEY_MIN_ + ' ตัว)');
  PropertiesService.getScriptProperties().setProperty('API_KEY', newKey);
  return true;
}

// ===== ระบบฝึก =====
// บันทึกการฝึกหนึ่งครั้ง: w = {date, day_idx, name, minutes, items:[{ex_id, ex_name, feel, sets:[{reps, kg}]}]}
function saveWorkout(w) {
  w = w || {};
  const date = isoDate_(w.date || today_());
  const sid = String(w.session_id || newId_('W')).slice(0, 40);
  const rows = [];
  (w.items || []).forEach(it => {
    (it.sets || []).forEach((st, i) => {
      if (!(num_(st.reps) > 0)) return;
      rows.push({ set_id: newId_('S'), date: date, session_id: sid, day_idx: w.day_idx === undefined ? '' : w.day_idx,
        ex_id: String(it.ex_id || ''), ex_name: String(it.ex_name || '').slice(0, 80), set_no: i + 1,
        reps: num_(st.reps), kg: num_(st.kg), feel: i === it.sets.length - 1 ? (it.feel || '') : '', msg_id: '', created_at: nowStr_() });
    });
  });
  if (!rows.length) throw new Error('ยังไม่ได้ทำเซ็ตไหนเลย');
  return withLock_(() => {
    if (w.session_id && rows_(SH_.SETS).some(x => x.session_id === sid)) return getAll(); // ส่งซ้ำ (เน็ตหลุด) ไม่ลงเบิ้ล
    appendMany_(SH_.SETS, rows);
    const lw = latestWeight_(rows_(SH_.LOG)) || { weight: 100 };
    const min = Math.max(5, Math.round(num_(w.minutes)) || rows.length * 3);
    upsert_(SH_.LOG, cleanLog_({ kind: 'exercise', date: date, time: w.time || nowTime_(), name: 'เวท: ' + (w.name || 'ฝึก'),
      minutes: min, kcal: Math.round(5 * lw.weight * min / 60), source: 'workout', msg_id: sid,
      note: rows.length + ' เซ็ต' }));
    return getAll();
  });
}

function deleteWorkout(sessionId) {
  return withLock_(() => {
    deleteWhere_(SH_.SETS, x => x.session_id === sessionId);
    deleteWhere_(SH_.LOG, l => l.msg_id === sessionId);
    return getAll();
  });
}
