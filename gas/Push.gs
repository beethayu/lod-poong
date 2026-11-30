// ===== แจ้งเตือนให้จด (Web Push) — Cloudflare Worker "lod-poong-push" เรียกผ่าน API เดิม (ต้องมีรหัส) =====
// เก็บ subscription ไว้ใน Script Properties (PUSH_SUB) ไม่ใช่ชีต Settings
// เหตุผล: หน้าตั้งค่าบันทึก Settings ทั้งก้อน ถ้าเก็บในชีตจะโดนค่าเก่าทับได้

// หน้าเว็บ: กดเปิด/ปิดแจ้งเตือน (sub = PushSubscription.toJSON() หรือ null = ปิด)
function savePushSub(sub) {
  const p = PropertiesService.getScriptProperties();
  if (!sub) { p.deleteProperty('PUSH_SUB'); return { on: false }; }
  const k = sub.keys || {};
  if (!/^https:\/\//.test(String(sub.endpoint || '')) || !k.p256dh || !k.auth) throw new Error('ข้อมูลการแจ้งเตือนไม่ครบ ลองกดเปิดใหม่');
  p.setProperty('PUSH_SUB', JSON.stringify({ endpoint: sub.endpoint, keys: { p256dh: k.p256dh, auth: k.auth }, at: nowStr_() }));
  return { on: true };
}

// หน้าเว็บ: สถานะสำหรับการ์ดในหน้าตั้งค่า
function pushInfo() {
  const raw = PropertiesService.getScriptProperties().getProperty('PUSH_SUB');
  const s = raw ? JSON.parse(raw) : null;
  return { on: !!s, at: s ? s.at : '' };
}

// Worker: วันนี้จดอะไรไปแล้วบ้าง + subscription สำหรับส่ง
function pushStatus() {
  const raw = PropertiesService.getScriptProperties().getProperty('PUSH_SUB');
  const today = today_();
  const logs = rows_(SH_.LOG).filter(l => String(l.date) === today);
  const food = logs.filter(l => l.kind === 'food');
  const meals = {};
  MEALS_.forEach(m => { meals[m] = food.filter(l => l.meal === m).length; });
  const trip = settings_().trip;
  return {
    sub: raw ? JSON.parse(raw) : null,
    today: today,
    now: nowTime_(),
    meals: meals,
    foodTimes: food.map(l => String(l.time || '')).filter(Boolean).sort(),
    weight: logs.some(l => l.kind === 'weight'),
    trip: !!(trip && trip.from && trip.to && trip.from <= today && today <= trip.to)
  };
}

// Worker: Apple/Google ตอบว่า subscription หมดอายุ (404/410) → ลบทิ้ง ให้ผู้ใช้กดเปิดใหม่
function pushGone() {
  PropertiesService.getScriptProperties().deleteProperty('PUSH_SUB');
  return true;
}
