// ===== API สำหรับหน้าเว็บบน GitHub Pages (มีรหัสผ่าน) =====
// ต้นฉบับอยู่ที่ GitHub beethayu/lod-poong โฟลเดอร์ gas/ — ห้ามแก้ในหน้า Apps Script ตรง ๆ (deploy อัตโนมัติจาก GitHub)
// รหัสผ่านเก็บใน Script Properties: API_KEY (ตั้งครั้งแรกจากหน้าเว็บด้วย initSetup)
const APP_VERSION = '1.0';
// เรียกจากภายนอกได้เฉพาะฟังก์ชันในรายการนี้ (เดิมใช้ globalThis[fn] → เรียก eval/ฟังก์ชันอะไรก็ได้)
// ผู้เรียก: หน้าเว็บ · Cloudflare Worker (push*) · Garmin sync.py (garmin*/importGarmin) · ทางลัด iOS (importHealth)
// เพิ่มฟังก์ชันใหม่ที่หน้าเว็บเรียก → ต้องเพิ่มชื่อที่นี่ด้วย
// (เก็บเป็นชื่อ ไม่อ้างฟังก์ชันตรง ๆ เพราะ Apps Script โหลดไฟล์ทีละไฟล์ ฟังก์ชันในไฟล์อื่นอาจยังไม่ถูกนิยามตอนนี้)
const API_ALLOW_ = [
  'initSetup', 'getAll', 'saveSettings', 'saveLog', 'deleteLog', 'saveBp', 'deleteBp', 'saveMed', 'saveSup', 'saveCycle', 'deleteCycle', 'saveSym', 'saveWorkout', 'setGeminiKey', 'changeApiKey',
  'coachSend', 'coachUndo', 'clearChat', 'getTip', 'getPhoto', 'estimateFood', 'savePhoto', 'deletePhoto', 'aiPlan', 'comparePhotos',
  'savePushSub', 'pushInfo', 'pushStatus', 'pushStatusAll', 'pushMark', 'pushGone', 'tgInfo', 'saveTgConfig', 'tgTest', 'garminSyncNow', 'setGhToken',
  'garminTokens', 'importGarmin', 'importHealth',
  'listProfiles', 'verifyPin', 'saveProfile',
  'saveFoodRef',   // โหลดตารางอาหารอ้างอิง (Thai FCD) เข้าชีตส่วนตัว — Lead-Claude เรียกผ่าน API
  'saveHouseMenu', // โหลดสูตรเมนูประจำบ้าน (คำนวณจากวัตถุดิบ Thai FCD)
  'lookupBarcode', // หน้าเว็บ/ทดสอบ: ดูข้อมูลสินค้าจากบาร์โค้ด (ของประจำ หรือ Open Food Facts) ไม่บันทึก
  'getFoodCatalog', // แคชฐานอาหารย่อลงเครื่อง (ค้นหน้า pick ทันที) อ่านอย่างเดียว
  'backupInfo', 'backupSetup' // สำรองชีตอัตโนมัติรายสัปดาห์ (เฉพาะโปรไฟล์หลัก p1)
];
const KEY_MIN_ = 12;            // รหัสใหม่ต้องยาวอย่างน้อยเท่านี้ (รหัสเดิมที่สั้นกว่ายังใช้ได้ แต่แอปจะเตือนให้เปลี่ยน)
const AUTH_MAX_FAIL_ = 20;      // ใส่รหัสผิดเกินนี้ภายใน AUTH_WINDOW_ วินาที → ปิดรับชั่วคราว
const AUTH_WINDOW_ = 600;

function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.fn) {
    let args = [];
    try { args = p.args ? JSON.parse(p.args) : []; } catch (err) {}
    return apiRun_(p.fn, args, p.k, p.p, p.pt);
  }
  return apiOut_({ ok: true, app: 'lod-poong', version: APP_VERSION, setup: !apiKey_() });
}

function doPost(e) {
  let req = {};
  try {
    req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (err) {
    return apiOut_({ ok: false, error: 'ข้อมูลที่ส่งมาไม่ใช่ JSON' });
  }
  return apiRun_(req.fn, req.args === undefined ? [] : req.args, req.k, req.p, req.pt);
}

function apiKey_() {
  return PropertiesService.getScriptProperties().getProperty('API_KEY') || '';
}

// นับครั้งที่ใส่รหัสผิด (CacheService ทั้งสคริปต์) — กันสุ่มเดารหัสผ่าน URL สาธารณะ
// หน้าต่างเวลาคงที่: เริ่มนับจากครั้งแรกที่ผิด ครบ AUTH_WINDOW_ แล้วรีเซ็ต (เดิมต่ออายุทุกครั้งที่ผิด ล็อกยาวเกินข้อความที่แจ้ง)
function authState_() {
  try { const s = JSON.parse(CacheService.getScriptCache().get('auth_fail') || 'null'); if (s && Date.now() < s.exp) return s; } catch (e) {}
  return { n: 0, exp: Date.now() + AUTH_WINDOW_ * 1000 };
}
function authFails_() { return authState_().n; }
function authFail_() {
  const s = authState_();
  s.n++;
  const ttl = Math.max(1, Math.ceil((s.exp - Date.now()) / 1000));
  CacheService.getScriptCache().put('auth_fail', JSON.stringify(s), ttl);
}

function apiRun_(fn, args, k, p, pt) {
  try {
    const key = apiKey_();
    // ยังไม่ตั้งรหัส: เรียกได้แค่ initSetup / getAll (เพื่อให้หน้าเว็บรู้ว่าต้องตั้งค่า)
    if (!key) {
      if (fn !== 'initSetup' && fn !== 'getAll') throw new Error('SETUP: ยังไม่ได้ตั้งรหัส');
    } else {
      // ผิดเกินกำหนด → ปฏิเสธทุกคำขอจนหมดช่วงเวลา (ไม่เช็กรหัส ผู้สุ่มจะไม่รู้ว่าเดาถูกหรือไม่)
      if (authFails_() >= AUTH_MAX_FAIL_) return apiOut_({ ok: false, error: 'LOCK: ใส่รหัสผิดหลายครั้ง ปิดรับชั่วคราว ลองใหม่ใน 10 นาที' });
      if (String(k || '') !== key) {
        authFail_();
        Utilities.sleep(800);
        return apiOut_({ ok: false, error: 'AUTH: รหัสผ่านไม่ถูกต้อง' });
      }
    }
    const pid = (p && /^[a-z0-9_]{1,12}$/i.test(String(p))) ? String(p) : 'p1';
    const noPtFns = ['listProfiles', 'verifyPin'];
    const isNewProf = fn === 'saveProfile' && Array.isArray(args) && args[0] && !args[0].id;
    const prof = profileOf_(pid);
    if (noPtFns.indexOf(fn) < 0 && !isNewProf && (!prof || prof.pin_hash)) {
      if (!prof || !verifyProfileToken_(pid, pt)) {
        authFail_();
        return apiOut_({ ok: false, error: 'PIN_AUTH: ต้องใส่ PIN ของโปรไฟล์' });
      }
    }
    PROFILE_ = pid;
    try {
      const f = typeof fn === 'string' && API_ALLOW_.indexOf(fn) >= 0 ? globalThis[fn] : null;
      if (typeof f !== 'function') throw new Error('ไม่อนุญาตให้เรียก: ' + String(fn).slice(0, 40));
      const result = f.apply(null, Array.isArray(args) ? args : [args]);
      return apiOut_({ ok: true, result: result === undefined ? null : result });
    } finally {
      PROFILE_ = 'p1';
      sheets__ = {};
    }
  } catch (err) {
    return apiOut_({ ok: false, error: String((err && err.message) || err) });
  }
}

function apiOut_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

// ตั้งค่าครั้งแรกจากหน้าเว็บ (ใช้ได้ครั้งเดียว ตอนยังไม่มี API_KEY)
function initSetup(apiKey, geminiKey) {
  if (apiKey_()) throw new Error('ตั้งรหัสไปแล้ว');
  apiKey = String(apiKey || '').trim();
  if (apiKey.length < KEY_MIN_) throw new Error('รหัสสั้นเกินไป (อย่างน้อย ' + KEY_MIN_ + ' ตัว)');
  const props = PropertiesService.getScriptProperties();
  if (geminiKey) props.setProperty('GEMINI_KEY', String(geminiKey).trim());
  props.setProperty('API_KEY', apiKey);
  setupSheets_();
  return getAll();
}

// รันครั้งเดียวในหน้า Apps Script (เลือก authorizeAll แล้วกด ▶ เรียกใช้) เพื่อกดอนุญาตสิทธิ์
function authorizeAll() {
  SpreadsheetApp.getActiveSpreadsheet().getName();
  const f = photoFolder_();
  UrlFetchApp.fetch('https://www.google.com');
  setupSheets_();
  Logger.log('✅ อนุญาตครบแล้ว โฟลเดอร์รูป: ' + f.getUrl());
}
