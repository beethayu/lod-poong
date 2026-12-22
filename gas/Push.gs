// ===== แจ้งเตือนให้จด (Web Push) — Cloudflare Worker "lod-poong-push" เรียกผ่าน API เดิม (ต้องมีรหัส) =====
// เก็บ subscription ไว้ใน Script Properties (PUSH_SUB) ไม่ใช่ชีต Settings
// เหตุผล: หน้าตั้งค่าบันทึก Settings ทั้งก้อน ถ้าเก็บในชีตจะโดนค่าเก่าทับได้

function pushSub_() {
  const raw = PropertiesService.getScriptProperties().getProperty(propKey_('PUSH_SUB'));
  if (!raw) return null;
  try { return JSON.parse(raw); } catch (e) { return null; }
}

// หน้าเว็บ: กดเปิด/ปิดแจ้งเตือน (sub = PushSubscription.toJSON() หรือ null = ปิด)
function savePushSub(sub) {
  return withLock_(() => {
    const p = PropertiesService.getScriptProperties(), kSub = propKey_('PUSH_SUB');
    if (!sub) { p.deleteProperty(kSub); return { on: false }; }
    const k = sub.keys || {};
    if (!/^https:\/\//.test(String(sub.endpoint || '')) || !k.p256dh || !k.auth) throw new Error('ข้อมูลการแจ้งเตือนไม่ครบ ลองกดเปิดใหม่');
    p.setProperty(kSub, JSON.stringify({ endpoint: sub.endpoint, keys: { p256dh: k.p256dh, auth: k.auth }, at: nowStr_() }));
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
  const prevP = PROFILE_;
  if (opt && opt.p && String(opt.p) !== PROFILE_) {
    if (PROFILE_ !== 'p1') throw new Error('PIN_AUTH: ไม่มีสิทธิ์เข้าถึงโปรไฟล์อื่น');
    PROFILE_ = String(opt.p);
  }
  try {
  const today = today_(), sub = pushSub_();
  if (!sub && !(opt && opt.allowNoSub)) return { sub: null, today: today };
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
  const dailyMap = {};
  try {
    if (hasSheet_(SH_.DAILY)) {
      rows_(SH_.DAILY).forEach(r => dailyMap[String(r.date)] = r);
      const d = dailyMap[today];
      if (d && d.steps !== '') ex += stepKcal_(d.steps, tg.weight, logs);
    }
  } catch (e) {}
  // การนอน + จุดตัดคาเฟอีนสำหรับ Push เตือนก่อนเข้านอน / จุดตัดคาเฟอีน
  let trainedToday = logs.some(l => l.kind === 'exercise' && /เวท|weight|strength/i.test(String(l.name || '')));
  if (!trainedToday) {
    try { if (hasSheet_(SH_.SETS)) trainedToday = rows_(SH_.SETS).some(x => String(x.date) === today); } catch (e) {}
  }
  const ss = sleepStats_(dailyMap, today, trainedToday);
  const cCut = (s.caff_cut_custom && /^\d{1,2}:\d{2}$/.test(String(s.caff_cut_custom))) ? hm2_(s.caff_cut_custom) : caffCut_(ss.recBed), cCutMin = hmToMin_(cCut) || 840;
  const caffLate = food.some(l => (hmToMin_(hm2_(l.time)) || 0) >= cCutMin && CAFF_RE_.test(String(l.name || '')) && !NO_CAFF_RE_.test(String(l.name || '')));
  const sleep = {
    recBed: ss.recBed,
    caffCut: cCut,
    caffOn: String(s.caff_on || ''),
    debtHr: ss.debtHr,
    isDebt: ss.isDebt,
    pushSleep: s.push_sleep === undefined || s.push_sleep === '' ? true : isTrue_(s.push_sleep),
    pushCaff: s.push_caff === undefined || s.push_caff === '' ? true : isTrue_(s.push_caff),
    caffLate: caffLate
  };
  const kcal = Math.round(sum(food, 'kcal')), protein = Math.round(sum(food, 'protein'));
  const waterMl = Math.round(sum(logs.filter(l => l.kind === 'water'), 'ml'));
  const exMin = Math.round(sum(logs.filter(l => l.kind === 'exercise'), 'minutes'));
  const stepsToday = dailyMap[today] && dailyMap[today].steps !== '' ? Math.round(num_(dailyMap[today].steps)) : 0;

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

  const res = {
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
    ifs: { on: String(s.if_on || ''), at: hm2_(s.if_at) || '20:00', goal: num_(s.if_goal) || 14 },
    sleep: sleep,
    waterMl: waterMl,
    waterGoal: num_(s.water_goal) || 2500,
    exMin: exMin,
    steps: stepsToday,
    stepGoal: num_(s.step_goal) || 8000,
    pushMeals: s.push_meals === undefined || s.push_meals === '' ? true : isTrue_(s.push_meals),
    pushWater: s.push_water === undefined || s.push_water === '' ? true : isTrue_(s.push_water),
    pushMove: s.push_move === undefined || s.push_move === '' ? true : isTrue_(s.push_move),
    med: (s.modes && s.modes.bp && s.med_on !== false && String(s.med_on) !== 'false') ? {
      on: true,
      name: String(s.med_name || 'Cardiplot 10').trim() || 'Cardiplot 10',
      at: hm2_(s.med_at) || '08:00',
      taken: hasSheet_(SH_.MED) && rows_(SH_.MED).some(r => String(r.date) === today)
    } : null,
    week: week
  };
  // ช่องเสริม: ส่งเฉพาะจำนวนที่ค้างตามเวลา ไม่ส่งชื่อรายการ ค่าความดัน น้ำหนัก หรือเป้า
  const supOut = supPending_(s, today);
  if (supOut) res.sup = supOut;
  if (s.modes && s.modes.ttc) {
    res.ttc = true;
    if (s.modes.bp) res.bpToday = hasSheet_(SH_.BP) && rows_(SH_.BP).some(r => String(r.date) === today);
  }
  return res;
  } finally { PROFILE_ = prevP; }
}

// อาหารเสริมที่ค้างวันนี้ รวมตามเวลา: [{at, left}] · ไม่มีรายการ = null (worker ทำงานเหมือนเดิม)
function supPending_(s, today) {
  const list = Array.isArray(s.sup_list) ? s.sup_list.filter(x => x && x.on !== false && supAtOk_(x.at)) : [];
  if (!Array.isArray(s.sup_list) || !s.sup_list.length) return null;
  const taken = {};
  if (hasSheet_(SH_.SUP)) rows_(SH_.SUP).forEach(r => { if (String(r.date) === today) taken[String(r.item_id)] = 1; });
  const by = {};
  list.forEach(x => { by[x.at] = (by[x.at] || 0) + (taken[String(x.id)] ? 0 : 1); });
  return Object.keys(by).sort().map(at => ({ at: at, left: by[at] }));
}

function pushStatusAll(opt) {
  if (PROFILE_ !== 'p1') throw new Error('PIN_AUTH: ไม่มีสิทธิ์เข้าถึงโปรไฟล์อื่น');
  const prevP = PROFILE_, out = [];
  try {
    const subOpt = opt && opt.p ? Object.assign({}, opt, { p: '' }) : opt;
    profilesRaw_().forEach(pr => {
      PROFILE_ = pr.id;
      if (!pushSub_()) return;
      const st = pushStatus(subOpt);
      if (st && st.sub) out.push(Object.assign({ p: pr.id }, st));
    });
    return out;
  } finally { PROFILE_ = prevP; }
}

// Worker: จองรอบก่อนส่ง (Cron ยิงซ้ำได้) · คืน true = รอบใหม่ ส่งได้ · false = รอบนี้ส่งไปแล้ว
function pushMark(key, opt) {
  return withLock_(() => {
    const prevP = PROFILE_;
    if (opt && opt.p && String(opt.p) !== PROFILE_) {
      if (PROFILE_ !== 'p1') throw new Error('PIN_AUTH: ไม่มีสิทธิ์เข้าถึงโปรไฟล์อื่น');
      PROFILE_ = String(opt.p);
    }
    try {
      const p = PropertiesService.getScriptProperties(), kLast = propKey_('PUSH_LAST');
      if (p.getProperty(kLast) === String(key)) return false;
      p.setProperty(kLast, String(key));
      return true;
    } finally { PROFILE_ = prevP; }
  });
}

// Worker: Apple ตอบว่า subscription หมดอายุ (404/410) → ลบเฉพาะเมื่อยังเป็นตัวเดิม (กันลบตัวใหม่ที่ผู้ใช้เพิ่งกดเปิด)
function pushGone(endpoint, opt) {
  return withLock_(() => {
    const prevP = PROFILE_;
    if (opt && opt.p && String(opt.p) !== PROFILE_) {
      if (PROFILE_ !== 'p1') throw new Error('PIN_AUTH: ไม่มีสิทธิ์เข้าถึงโปรไฟล์อื่น');
      PROFILE_ = String(opt.p);
    }
    try {
      const s = pushSub_();
      if (!s || (endpoint && s.endpoint !== endpoint)) return false;
      PropertiesService.getScriptProperties().deleteProperty(propKey_('PUSH_SUB'));
      return true;
    } finally { PROFILE_ = prevP; }
  });
}
