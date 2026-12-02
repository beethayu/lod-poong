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

// Worker: วันนี้จดอะไรไปแล้วบ้าง + ตัวเลขสำหรับฟีดแบ็ก + IF + สรุป 7 วัน + subscription สำหรับส่ง
// opt.week = true เฉพาะรอบสรุปสัปดาห์ · ปิดแจ้งเตือนอยู่ = ไม่อ่านชีตเลย
function pushStatus(opt) {
  const today = today_(), sub = pushSub_();
  if (!sub) return { sub: null, today: today };
  const s = settings_();
  const all = rows_(SH_.LOG);
  const logs = all.filter(l => String(l.date) === today);
  const food = logs.filter(l => l.kind === 'food');
  const meals = {};
  MEALS_.forEach(m => { meals[m] = food.filter(l => l.meal === m).length; });
  const trip = s.trip;

  // ฟีดแบ็กวันนี้ (สูตรเดียวกับโค้ช: ออกกำลัง + ก้าวเกินฐาน บวกคืนครึ่งเดียว)
  const tg = calcTarget_(s, all);
  const sum = (list, k) => list.reduce((a, l) => a + num_(l[k]), 0);
  let ex = sum(logs.filter(l => l.kind === 'exercise'), 'kcal');
  try {
    if (ss_().getSheetByName(SH_.DAILY.name)) {
      const d = rows_(SH_.DAILY).find(r => String(r.date) === today);
      if (d && d.steps !== '') ex += stepKcal_(d.steps, tg.weight, logs);
    }
  } catch (e) {}
  const kcal = Math.round(sum(food, 'kcal')), protein = Math.round(sum(food, 'protein'));

  // จดต่อเนื่องกี่วัน (นับถึงวันนี้ถ้าวันนี้จดแล้ว ไม่งั้นนับถึงเมื่อวาน)
  const foodDays = {};
  all.forEach(l => { if (l.kind === 'food') foodDays[String(l.date)] = (foodDays[String(l.date)] || 0) + 1; });
  let streak = 0, d0 = foodDays[today] ? today : addDays_(today, -1);
  while (foodDays[d0]) { streak++; d0 = addDays_(d0, -1); }

  // สรุป 7 วันล่าสุด (รวมวันนี้) — คำนวณเฉพาะรอบสรุปสัปดาห์
  let week = null;
  if (opt && opt.week) {
    const from = addDays_(today, -6);
    const wk = all.filter(l => String(l.date) >= from && String(l.date) <= today);
    const wkFood = wk.filter(l => l.kind === 'food');
    const days = Object.keys(wkFood.reduce((o, l) => (o[String(l.date)] = 1, o), {}));
    const key = l => String(l.date) + ' ' + hm2_(l.time);
    const ws = wk.filter(l => l.kind === 'weight' && num_(l.weight) > 0).sort((a, b) => key(a).localeCompare(key(b)));
    week = {
      from: from, to: today, days: days.length,
      kcal: days.length ? Math.round(sum(wkFood, 'kcal') / days.length) : 0,
      protein: days.length ? Math.round(sum(wkFood, 'protein') / days.length) : 0,
      w0: ws.length ? num_(ws[0].weight) : null, w1: ws.length ? num_(ws[ws.length - 1].weight) : null, wn: ws.length
    };
  }

  return {
    sub: sub,
    today: today,
    now: nowTime_(),
    meals: meals,
    foodCount: food.length,
    foodTimes: food.map(l => hm2_(l.time)).filter(Boolean).sort(),
    weight: logs.some(l => l.kind === 'weight'),
    trip: !!(trip && trip.from && trip.to && trip.from <= today && today <= trip.to),
    target: { kcal: tg.kcal, protein: tg.protein },
    eaten: { kcal: kcal, protein: protein, ex: Math.round(ex) },
    left: Math.round(tg.kcal - kcal + ex * exEatback_(s)),
    pLeft: Math.max(0, Math.round(tg.protein - protein)),
    streak: streak,
    ifs: { on: String(s.if_on || ''), at: hm2_(s.if_at) || '16:00', goal: num_(s.if_goal) || 16 },
    week: week
  };
}

// Worker: จองรอบก่อนส่ง (Cron ยิงซ้ำได้) · คืน true = รอบใหม่ ส่งได้ · false = รอบนี้ส่งไปแล้ว
function pushMark(key) {
  return withLock_(() => {
    const p = PropertiesService.getScriptProperties();
    if (p.getProperty('PUSH_LAST') === String(key)) return false;
    p.setProperty('PUSH_LAST', String(key));
    return true;
  });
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
