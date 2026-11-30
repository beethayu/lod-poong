// ===== แจ้งเตือนให้จด (Web Push) — Cloudflare Worker "lod-poong-push" เรียกผ่าน API เดิม (ต้องมีรหัส) =====
// เก็บ subscription ไว้ใน Script Properties (PUSH_SUB) ไม่ใช่ชีต Settings
// เหตุผล: หน้าตั้งค่าบันทึก Settings ทั้งก้อน ถ้าเก็บในชีตจะโดนค่าเก่าทับได้

function pushSub_() {
  const raw = PropertiesService.getScriptProperties().getProperty('PUSH_SUB');
  if (!raw) return null;
  try { return JSON.parse(raw); } catch (e) { return null; }
}

// หน้าเว็บ: กดเปิด/ปิดแจ้งเตือน (sub = PushSubscription.toJSON() หรือ null = ปิด)
function savePushSub(sub) {
  return withLock_(() => {
    const p = PropertiesService.getScriptProperties();
    if (!sub) { p.deleteProperty('PUSH_SUB'); return { on: false }; }
    const k = sub.keys || {};
    if (!/^https:\/\//.test(String(sub.endpoint || '')) || !k.p256dh || !k.auth) throw new Error('ข้อมูลการแจ้งเตือนไม่ครบ ลองกดเปิดใหม่');
    p.setProperty('PUSH_SUB', JSON.stringify({ endpoint: sub.endpoint, keys: { p256dh: k.p256dh, auth: k.auth }, at: nowStr_() }));
    return { on: true };
  });
}

// หน้าเว็บ + Worker /health: เปิดอยู่ไหม (อ่าน Script Properties อย่างเดียว เบา)
function pushInfo() {
  const s = pushSub_();
  return { on: !!s, at: s ? s.at : '' };
}

// เวลาในชีตอาจเป็นข้อความ '8:30' → '08:30' ให้เทียบแบบข้อความได้ถูก
function hm2_(t) {
  const m = String(t == null ? '' : t).trim().match(/^(\d{1,2}):(\d{2})/);
  return m ? ('0' + m[1]).slice(-2) + ':' + m[2] : '';
}

// Worker: วันนี้จดอะไรไปแล้วบ้าง + subscription สำหรับส่ง
function pushStatus() {
  const today = today_();
  const logs = rows_(SH_.LOG).filter(l => String(l.date) === today);
  const food = logs.filter(l => l.kind === 'food');
  const meals = {};
  MEALS_.forEach(m => { meals[m] = food.filter(l => l.meal === m).length; });
  const trip = settings_().trip;
  return {
    sub: pushSub_(),
    today: today,
    now: nowTime_(),
    meals: meals,
    foodCount: food.length,
    foodTimes: food.map(l => hm2_(l.time)).filter(Boolean).sort(),
    weight: logs.some(l => l.kind === 'weight'),
    trip: !!(trip && trip.from && trip.to && trip.from <= today && today <= trip.to)
  };
}

// Worker: Apple ตอบว่า subscription หมดอายุ (404/410) → ลบเฉพาะเมื่อยังเป็นตัวเดิม (กันลบตัวใหม่ที่ผู้ใช้เพิ่งกดเปิด)
function pushGone(endpoint) {
  return withLock_(() => {
    const s = pushSub_();
    if (!s || (endpoint && s.endpoint !== endpoint)) return false;
    PropertiesService.getScriptProperties().deleteProperty('PUSH_SUB');
    return true;
  });
}
