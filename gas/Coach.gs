// ===== โค้ช AI (Gemini) — ทางบันทึกหลัก =====
// รหัสอยู่ใน Script Properties: GEMINI_KEY (ห้ามใส่ในโค้ด/GitHub)  รุ่นเปลี่ยนได้ที่ GEMINI_MODEL
const MEAL_TH_ = { breakfast: 'เช้า', lunch: 'กลางวัน', dinner: 'เย็น', snack: 'ของว่าง' };
const DOW_TH_ = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];

function geminiKey_() {
  const k = PropertiesService.getScriptProperties().getProperty('GEMINI_KEY');
  if (!k) throw new Error('ยังไม่ได้ใส่รหัส Gemini (ตั้งค่า → รหัส Gemini)');
  return k.trim();
}

function photoFolder_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('PHOTO_FOLDER_ID');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) {} }
  const f = DriveApp.createFolder('รูปอาหาร ลดพุง');
  props.setProperty('PHOTO_FOLDER_ID', f.getId());
  return f;
}

function geminiCheck() {
  const res = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=5', {
    headers: { 'x-goog-api-key': geminiKey_() }, muteHttpExceptions: true
  });
  return { ok: res.getResponseCode() === 200, code: res.getResponseCode() };
}

// แปลงคำตอบ AI เป็น JSON: ตัด ```json / ``` / ช่องว่างหัวท้าย · พังเป็นข้อความไทย (เดิมผู้ใช้เห็น "Unexpected token…")
function aiJson_(txt) {
  try { return JSON.parse(String(txt || '').replace(/^\s*```(?:json)?\s*|\s*```\s*$/gi, '')); }
  catch (e) { throw new Error('โค้ชตอบผิดรูปแบบ ลองใหม่อีกครั้ง'); }
}

var geminiUsed_ = '';
var geminiTries_ = 0;   // จำนวนครั้งที่ยิงโมเดลในคำขอนี้ (รวมลองซ้ำ/สลับโมเดล)
// json = true → บังคับตอบ JSON
function geminiCall_(parts, json) {
  const props = PropertiesService.getScriptProperties();
  const models = [props.getProperty('GEMINI_MODEL') || 'gemini-3.5-flash', 'gemini-3.5-flash-lite']
    .filter((m, i, a) => m && a.indexOf(m) === i);
  const think = m => /2\.5/.test(m) ? { thinkingBudget: 0 } : { thinkingLevel: 'minimal' };
  let last = '';
  const tries = [];
  models.forEach((m, k) => { tries.push(m); if (k === 0) tries.push(m); });
  for (let i = 0; i < tries.length; i++) {
    if (i === 1) Utilities.sleep(1500);
    geminiTries_++;
    const cfg = { temperature: 0.3, thinkingConfig: think(tries[i]) };
    if (json) cfg.responseMimeType = 'application/json';
    const res = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models/' + tries[i] + ':generateContent', {
      method: 'post', contentType: 'application/json', muteHttpExceptions: true,
      headers: { 'x-goog-api-key': geminiKey_() },
      payload: JSON.stringify({ contents: [{ role: 'user', parts: parts }], generationConfig: cfg })
    });
    const code = res.getResponseCode(), txt = res.getContentText();
    if (code === 200) {
      geminiUsed_ = tries[i];
      const j = JSON.parse(txt);
      const out = (((j.candidates || [])[0] || {}).content || {}).parts || [];
      return out.map(p => p.text || '').join('');
    }
      last = code + ' ' + txt.slice(0, 200);
      if (i === 0 && code !== 429 && code < 500) i++;
  }
  const lastCode = String(last).split(' ')[0];
  if (lastCode === '503' || lastCode === '429') throw new Error('โค้ชคนใช้เยอะชั่วคราว ลองส่งใหม่ (Gemini ' + lastCode + ')');
  throw new Error('โค้ชตอบไม่ได้ตอนนี้ (Gemini ' + lastCode + ')');
}

// คำคมที่ผู้ใช้เห็นในการ์ดโค้ชวันนี้ (หน้าเว็บเลือกจากคลัง quotes.json แล้วส่งมา) → บรรทัดบริบท
// ข้อมูลล้วน: ตัดความยาว ไม่ใช้เป็นคำสั่ง · ห้าม AI แต่งคำคม/ที่มาเพิ่มเอง (ชื่อคนพูดผิดบ่อย)
function quoteLines_(q) {
  if (!q || typeof q !== 'object' || !q.th) return [];
  const c = (k, n) => String(q[k] == null ? '' : q[k]).replace(/\s+/g, ' ').trim().slice(0, n);
  const who = [c('who', 80), c('src', 100)].filter(Boolean).join(' · ') + (c('year', 8) ? ' (' + c('year', 8) + ')' : '');
  const out = [`คำคมวันนี้ที่ผู้ใช้เห็นในการ์ดโค้ช: “${c('th', 300)}”${c('en', 300) ? ' / “' + c('en', 300) + '”' : ''} — ${who || 'ไม่ระบุที่มา'}`];
  if (c('easy', 300)) out.push('  พูดง่าย ๆ: ' + c('easy', 300));
  if (c('act', 200)) out.push('  วันนี้ (ที่การ์ดแนะ): ' + c('act', 200) + (c('why', 120) ? ' · เหตุผลที่เลือกคำคมนี้: ' + c('why', 120) : ''));
  out.push('  กติกา: ถ้าผู้ใช้พูดถึง/ถามเรื่องคำคมนี้ ให้คุยต่อจากข้อความข้างบนได้เลย อธิบายให้เข้าใจง่าย แล้วโยงกับตัวเลขจริงของเขา · ใช้ชื่อคน/ที่มา/ปีตามที่ให้ไว้เท่านั้น ห้ามแต่งคำคมหรือเพิ่มที่มาเอง ถ้าถูกถามที่มาลึกกว่านี้ให้บอกว่าการ์ดมีแค่นี้ · ถ้าผู้ใช้ไม่ได้พูดถึง ไม่ต้องยกคำคมมาเอง');
  return out;
}

// แปลง HH:mm ↔ นาที + สถิติการนอน 5–14 คืน (กันบั๊กข้ามเที่ยงคืน — ตรงกับ sleepStats ในหน้าเว็บ)
function hmToMin_(t) {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(t || '').trim());
  if (!m) return null;
  const h = Number(m[1]), mn = Number(m[2]);
  return h >= 0 && h < 24 && mn >= 0 && mn < 60 ? h * 60 + mn : null;
}
function minToHm_(m) {
  const x = ((Math.round(m) % 1440) + 1440) % 1440;
  return String(Math.floor(x / 60)).padStart(2, '0') + ':' + String(x % 60).padStart(2, '0');
}
function sleepStats_(daily, today, trainedToday) {
  let short5 = 0, n5 = 0, short7 = 0, n7 = 0, debtMin = 0, sum3 = 0, n3 = 0;
  const beds = [], wakes = [];
  for (let i = 0; i < 14; i++) {
    const x = daily[addDays_(today, -i)];
    if (!x) continue;
    const sl = num_(x.sleep_min);
    if (!(sl > 0)) continue;
    if (i < 3) { n3++; sum3 += sl; }
    if (i < 5) { n5++; if (sl < 360) short5++; }
    if (i < 7) { n7++; if (sl < 360) short7++; debtMin += Math.max(0, 420 - sl); }
    const bf = hmToMin_(x.sleep_from), bt = hmToMin_(x.sleep_to);
    if (bf != null) beds.push((bf - 1080 + 1440) % 1440);          // เลื่อนแกนเป็นนาทีหลัง 18:00 (22:00=240, 00:30=390)
    if (bt != null) wakes.push(bt >= 1080 ? bt - 1440 : bt);       // เลื่อนแกนเป็นนาทีหลัง 00:00 (กันข้ามวันเพี้ยนช่วง >18:00/<02:00)
  }
  let bedAvg = '', bedSd = 0, wakeAvg = '', wakeAvgMin = null, recBed = '';
  if (beds.length >= 3) {
    const avg = beds.reduce((a, b) => a + b, 0) / beds.length;
    const sd = Math.sqrt(beds.reduce((a, b) => a + (b - avg) * (b - avg), 0) / beds.length);
    bedAvg = minToHm_(avg + 1080);
    bedSd = Math.round(sd);
  }
  if (wakes.length >= 3) {
    wakeAvgMin = wakes.reduce((a, b) => a + b, 0) / wakes.length;
    wakeAvg = minToHm_(wakeAvgMin);
    let need = 420 + Math.min(90, Math.round(debtMin * 0.25)) + (trainedToday ? 30 : 0);
    need = Math.max(420, Math.min(540, Math.round(need / 10) * 10));
    recBed = minToHm_(wakeAvgMin - need);
  }
  return { short5: short5, n5: n5, short7: short7, n7: n7, debtMin: Math.round(debtMin), debtHr: Math.round(debtMin / 6) / 10,
    debt5h: debtMin >= 300, low3n: n3 >= 3 && sum3 / n3 < 372, avg3Hr: n3 >= 3 ? Math.round(sum3 / n3 / 6) / 10 : null,
    bedAvg: bedAvg, bedSd: bedSd, wakeAvg: wakeAvg, recBed: recBed, isDebt: short5 >= 3 };
}

const CAFF_RE_ = /กาแฟ|อเมริกาโน|ลาเต้|คาปู|เอสเปรสโซ|มอคค่า|เอสเย็น|ชาเย็น|ชาเขียว|ชาไทย|ชานม|มัทฉะ|matcha|coffee|latte|espresso|\btea\b|ชูกำลัง|M-?150|กระทิงแดง|เรดบูล|red\s*bull|ลิโพ|โค้ก|เป๊ปซี่|โคล่า|cola/i;
const NO_CAFF_RE_ = /ไม่มีคาเฟอีน|decaf|ชาสมุนไพร|คาโมมาย/i;
// จุดตัดคาเฟอีน: ถอยจาก recBed 8.5 ชม. (510 นาที) ปัดทีละ 15 นาที คุมช่วง 12:00–15:00 · ไม่มี recBed ใช้ 14:00 (ตรงกับ caffCut ในหน้าเว็บ)
function caffCut_(recBed) {
  const m = hmToMin_(recBed);
  if (m == null) return '14:00';
  const raw = (m - 510 + 1440) % 1440;
  const rounded = Math.round(raw / 15) * 15;
  return minToHm_(Math.max(720, Math.min(900, rounded)));
}

// สรุปข้อมูลจริงให้ AI เห็น (quote = คำคมวันนี้จากการ์ด ไม่ส่งก็ได้)
function coachContext_(s, log, today, quote, opt) {
  const compact = !!(opt && opt.compact);
  const foodOnly = !!(opt && opt.foodOnly);   // จดอาหารล้วน: ไม่ใส่บรรทัดฝึก/นอน/คำคม/NEAT/ชวนเดิน (ค่าที่คืนเท่าเดิม)
  const daily = {};
  if (hasSheet_(SH_.DAILY)) rows_(SH_.DAILY).forEach(r => daily[r.date] = r);
  const cyc = cyclingInfo_(s, daily, today);
  const tg = calcTarget_(s, log, cyc, today);
  const eb = exEatback_(s);
  const day = d => log.filter(l => l.date === d);
  const tot = list => {
    const t = { kcal: 0, protein: 0, carb: 0, fat: 0, ex: 0, water: 0 };
    list.forEach(l => {
      if (l.kind === 'food') { t.kcal += num_(l.kcal); t.protein += num_(l.protein); t.carb += num_(l.carb); t.fat += num_(l.fat); }
      if (l.kind === 'exercise') t.ex += num_(l.kcal);
      if (l.kind === 'water') t.water += num_(l.ml);
    });
    return t;
  };
  const td = day(today), tt = tot(td);
  const sets = rows_(SH_.SETS).filter(x => String(x.date) >= addDays_(today, -14));
  const stepK = d => daily[d] && daily[d].steps !== '' ? stepKcal_(daily[d].steps, tg.weight, day(d)) : 0;
  tt.ex += stepK(today);
  const left = Math.round(tg.kcal - tt.kcal + tt.ex * eb);
  const ebTxt = eb === 0.5 ? 'บวกคืนครึ่งเดียว (50%)' : eb === 0 ? 'ไม่บวกคืน (0%)' : 'บวกคืน ' + Math.round(eb * 100) + '%';
  const lines = [];
  lines.push(`โปรไฟล์: ${s.sex === 'female' ? 'หญิง' : 'ชาย'} สูง ${s.height || '?'} ซม.${ageOf_(s) ? ' อายุ ' + ageOf_(s) : ''} · น้ำหนักล่าสุด ${tg.weight} กก.${tg.fat_pct ? ' ไขมัน ' + tg.fat_pct + '%' : ''} · เป้า ${s.goal_weight} กก. ลด ${s.rate} กก./เดือน`);
  lines.push(`เป้าต่อวัน: ${tg.kcal} แคล · โปรตีน ${tg.protein} ก. คาร์บ ${tg.carb} ก. ไขมัน ${tg.fat} ก. · BMR ${tg.bmr} TDEE ${tg.tdee} · น้ำ ${s.water_goal} มล.`);
  lines.push(`กติกา: แคลอรี่ออกกำลัง${ebTxt} · ก้าวเดินนับเฉพาะส่วนที่เกิน ${STEP_BASE_} ก้าว (ก้าวปกติรวมในเป้าแล้ว) แล้ว${ebTxt}เหมือนกัน · ตัวเลข "ออกกำลัง" ด้านล่างรวมแคลจากก้าวแล้ว · เป้าก้าว ${s.step_goal || 8000}/วัน`);
  lines.push(`วันนี้กินแล้ว ${Math.round(tt.kcal)} แคล (โปรตีน ${Math.round(tt.protein)} คาร์บ ${Math.round(tt.carb)} ไขมัน ${Math.round(tt.fat)}) · ออกกำลัง ${Math.round(tt.ex)} แคล · น้ำ ${tt.water} มล. · เหลือกินได้ ${left} แคล โปรตีนขาดอีก ${Math.max(0, Math.round(tg.protein - tt.protein))} ก.`);
  lines.push('รายการวันนี้:');
  td.forEach(l => {
    if (l.kind === 'food') lines.push(`- [${MEAL_TH_[l.meal] || l.meal} ${l.time}] ${l.name}${partsOf_(l).length ? ' (' + partsOf_(l).map(p => p.n + (p.q ? ' ' + p.q : '')).join(', ') + ')' : ''} ${l.qty || ''} ${l.kcal} แคล P${l.protein} C${l.carb} F${l.fat}`);
    else if (l.kind === 'exercise') lines.push(`- [ออกกำลัง ${l.time}] ${l.name} ${l.minutes} นาที ${l.kcal} แคล${l.note && /HR เฉลี่ย|กม\./.test(String(l.note)) ? ' (' + l.note + ')' : ''}`);
    else if (l.kind === 'weight') lines.push(`- [น้ำหนัก] ${l.weight} กก.${l.fat_pct ? ' ไขมัน ' + l.fat_pct + '%' : ''}`);
  });
  if (!td.length) lines.push('- (ยังไม่มี)');
  const dl = [];
  for (let i = compact ? 1 : 7; i >= 0; i--) {
    const d = addDays_(today, -i), x = daily[d]; if (!x) continue;
    const p = [];
    if (x.steps !== '') p.push(`ก้าว ${x.steps}${i === 0 && x.steps_at ? ' (ถึง ' + x.steps_at + ' ยังไม่จบวัน)' : ''}`);
    if (x.sleep_min !== '' && num_(x.sleep_min) > 0) {
      const sr = x.sleep_from && x.sleep_to ? ` (${x.sleep_from}–${x.sleep_to})` : x.sleep_from ? ` (เข้านอน ${x.sleep_from})` : x.sleep_to ? ` (ตื่น ${x.sleep_to})` : '';
      p.push(`นอน ${(num_(x.sleep_min) / 60).toFixed(1)} ชม.${sr}${x.sleep_score ? ' คะแนน ' + x.sleep_score : ''}`);
    }
    const g = [];
    if (x.rhr) g.push('ชีพจรพัก ' + x.rhr);
    if (x.hrv) g.push('HRV ' + x.hrv + (x.hrv_week ? ' (เฉลี่ย 7 วัน ' + x.hrv_week + ')' : '') + (x.hrv_status ? ' ' + x.hrv_status : ''));
    if (x.bb_wake || x.bb_high) g.push('Body Battery ' + (x.bb_wake ? 'ตื่น ' + x.bb_wake : '') + (x.bb_high ? ' สูงสุด ' + x.bb_high : '') + (x.bb_low !== '' && x.bb_low != null ? ' ต่ำสุด ' + x.bb_low : '') +
      (i === 0 && x.bb_now !== '' && x.bb_now != null ? ' · ตอนนี้ ' + x.bb_now + (x.bb_now_at ? ' (' + x.bb_now_at + ')' : '') : ''));
    if (x.stress) g.push('ความเครียดเฉลี่ย ' + x.stress);
    if (x.readiness) g.push('Training Readiness ' + x.readiness);
    if (g.length) p.push(g.join(', '));
    if (p.length) dl.push(`- ${d}: ${p.join(' · ')}`);
  }
  if (dl.length && !foodOnly) { lines.push('ก้าวเดิน / การนอน / ร่างกาย (จากนาฬิกา Garmin, นอนและ HRV = คืนก่อนวันนั้น · Body Battery 0–100 · ความเครียด 0–100 ยิ่งต่ำยิ่งดี):'); dl.forEach(x => lines.push(x)); }
  // หนี้การนอน 7 วัน + ความสม่ำเสมอเวลาเข้านอน + เวลาเข้านอนแนะนำคืนนี้ + พฤติกรรมรบกวนการนอน
  const trainedToday = sets.some(x => String(x.date) === today) || td.some(l => l.kind === 'exercise' && /เวท|weight|strength/i.test(l.name));
  const ss = sleepStats_(daily, today, trainedToday);
  const cCut = caffCut_(ss.recBed), cCutMin = hmToMin_(cCut) || 840;
  if (!foodOnly && (ss.n7 > 0 || ss.bedAvg)) {
    lines.push(`สรุปการนอน 7 คืนล่าสุด: นอนไม่ถึง 6 ชม. ${ss.short7}/${ss.n7} คืน (5 คืนล่าสุด ${ss.short5}/${ss.n5}) · หนี้การนอนสะสม ${ss.debtHr} ชม.` +
      (ss.bedAvg ? ` · เข้านอนเฉลี่ย ${ss.bedAvg} (±${ss.bedSd} น.)${ss.bedSd > 60 ? ' [เวลาเข้านอนแกว่ง >60 น.]' : ''}` : '') +
      (ss.recBed ? ` · แนะนำเข้านอนคืนนี้ ${ss.recBed}` : '') + ` · จุดตัดคาเฟอีน ${cCut}`);
  }
  if (ss.isDebt) {
    lines.push(`⚠️ โหมดฟื้นตัว (อดนอนสะสม ${ss.short5} ใน 5 คืน · หนี้ ${ss.debtHr} ชม.): ห้ามแนะนำตัดแคลเพิ่ม ให้กินถึงเป้าและดันโปรตีนให้ถึงเพื่อรักษากล้ามเนื้อ · แนะฝึกเวทเบาลง (−1 เซ็ต) และชมเมื่อเข้านอนเร็วขึ้น`);
  }
  // วิเคราะห์พฤติกรรมจาก Log 7 วันล่าสุดที่อาจรบกวนการนอน: มื้อดึก <3 ชม. ก่อนเข้านอน / คาเฟอีนหลังเวลาตัด / ออกกำลังหนัก ≥20:00
  const slBeh = [];
  for (let i = 0; i < (compact ? 2 : 7); i++) {
    const d = addDays_(today, -i), prev = addDays_(d, -1), x = daily[d] || {};
    const sl = num_(x.sleep_min), shortTag = sl > 0 && sl < 360 ? ' [คืนนี้นอนสั้น ' + (sl / 60).toFixed(1) + ' ชม.]' : '';
    const bf = hmToMin_(x.sleep_from);
    const hits = [];
    if (bf != null) {
      const bedAx = (bf - 1080 + 1440) % 1440;
      let latestAx = -1, latestTxt = '';
      day(prev).filter(l => l.kind === 'food').forEach(l => {
        const tm = hmToMin_(l.time); if (tm == null || tm < 1080) return;
        const ax = (tm - 1080 + 1440) % 1440;
        if (ax > latestAx) { latestAx = ax; latestTxt = l.time + ' ' + l.name; }
      });
      day(d).filter(l => l.kind === 'food').forEach(l => {
        const tm = hmToMin_(l.time); if (tm == null || tm >= 300) return;
        const ax = (tm - 1080 + 1440) % 1440;
        if (ax > latestAx) { latestAx = ax; latestTxt = l.time + ' ' + l.name; }
      });
      if (latestAx >= 0 && bedAx - latestAx >= 0 && bedAx - latestAx < 180) {
        hits.push(`มื้อสุดท้ายห่างเข้านอน <3 ชม. (${latestTxt} → นอน ${x.sleep_from})`);
      }
    }
    const caff = day(prev).filter(l => l.kind === 'food' && (hmToMin_(l.time) || 0) >= cCutMin && CAFF_RE_.test(String(l.name || '')) && !NO_CAFF_RE_.test(String(l.name || '')));
    if (caff.length) hits.push('คาเฟอีนหลัง ' + cCut + ' (' + caff.map(l => l.time + ' ' + l.name).slice(0, 2).join(', ') + ')');
    const lateEx = day(prev).filter(l => l.kind === 'exercise' && (hmToMin_(l.time) || 0) >= 1200 && (num_(l.minutes) >= 20 || num_(l.kcal) >= 150 || /วิ่ง|HIIT|เวท|weight|strength|ปั่น|ว่าย|ฟุตบอล|แบด/i.test(String(l.name || ''))));
    if (lateEx.length) hits.push('ออกกำลังหนักช่วงค่ำ (' + lateEx.map(l => l.time + ' ' + l.name).slice(0, 2).join(', ') + ')');
    if (hits.length) slBeh.push(`- ก่อนคืน ${d}${shortTag}: ${hits.join(' · ')}`);
  }
  if (slBeh.length && !foodOnly) {
    lines.push('พฤติกรรมที่อาจรบกวนการนอน (7 วันล่าสุด — ใช้เชื่อมโยงกับคืนที่นอนสั้นได้):');
    slBeh.forEach(b => lines.push(b));
  }
  // เตือนจากข้อมูลร่างกาย (ตรงกับ hungerCard / rhrAlert ในหน้าเว็บ)
  const tx = daily[today] || {};
  if (!foodOnly && num_(tx.sleep_min) > 0 && num_(tx.sleep_min) < 360) lines.push('⚠️ เมื่อคืนนอนไม่ถึง 6 ชม. → วันนี้มักหิวง่าย (Al Khatib 2017: นอนน้อยกินเพิ่ม ~385 แคล/วัน) ถ้าถามเรื่องกิน แนะนำแบบอิ่มนาน โปรตีนสูง ไม่ดุ');
  const yx = daily[addDays_(today, -1)] || {};
  if (!foodOnly && num_(yx.sleep_min) > 0 && num_(yx.sleep_min) < 360) {
    const yt = tot(day(addDays_(today, -1)));
    if (day(addDays_(today, -1)).filter(l => l.kind === 'food').length >= 2 && yt.kcal > tg.kcal * 0.5 && yt.kcal <= tgOn_(s, tg, addDays_(today, -1)).kcal + (yt.ex + stepK(addDays_(today, -1))) * eb + 100)
      lines.push('⭐ เมื่อวานนอนไม่ถึง 6 ชม. แต่ยังคุมอาหารอยู่ในเป้า (วันที่ยาก) → ชมเรื่องนี้สั้น ๆ ได้');
  }
  const rr = [2, 1, 0].map(i => num_((daily[addDays_(today, -i)] || {}).rhr));
  // ค่าปกตินับเฉพาะวันที่มีข้อมูลนอน (ตรงกับ rhrSl ในหน้าเว็บ) — วันไม่ใส่นอน Garmin คิดชีพจรพักสูงเพี้ยน
  const rb = []; for (let i = 3; i <= 16; i++) { const dx = daily[addDays_(today, -i)] || {}, v = num_(dx.rhr); if (v && num_(dx.sleep_min) > 0) rb.push(v); }
  if (rb.length < 4 && num_(tx.rhr) > 0) lines.push(`ℹ️ ค่าปกติชีพจรพักยังเก็บไม่ครบ (มีวันที่ใส่นอน ${rb.length}/4 วัน) → ห้ามเทียบชีพจรพักกับ "ปกติ" หรือสรุปว่าสูง/ต่ำกว่าปกติ · ชีพจรพักช่วงที่ไม่ได้ใส่นาฬิกานอนมักสูงกว่าจริง ตัวเลขที่ลดลงหลังเริ่มใส่นอนไม่ได้แปลว่าร่างกายดีขึ้น`);
  let rhr3Up = false;
  if (rb.length >= 4 && rr.every(v => v > 0)) {
    rb.sort((a, b) => a - b);   // มัธยฐาน (ตรงกับ rhrMedian ในหน้าเว็บ)
    const base = rb.length % 2 ? rb[rb.length >> 1] : (rb[(rb.length >> 1) - 1] + rb[rb.length >> 1]) / 2;
    if (rr.every(v => v - base >= 5)) {
      rhr3Up = true;
      lines.push(`⚠️ ชีพจรพักสูงกว่าปกติ 3 วันติด (${rr.join(', ')} · ปกติ ${Math.round(base)}) อาจล้าสะสมหรือกำลังจะป่วย → แนะนำพัก/เดินเบา ไม่ฝึกหนัก ถ้ามีไข้ เจ็บคอ ให้พบแพทย์`);
    }
  }
  if (!compact) {
    lines.push('14 วันก่อนหน้า (วันที่: กิน/โปรตีน/ออกกำลัง แคล):');
    // วันที่จดอาหารน้อยมาก (มื้อเดียว หรือต่ำกว่าครึ่งเป้า) = จดไม่ครบ ไม่ใช่กินน้อย
    const partial = d => { const f = day(d).filter(l => l.kind === 'food'), meals = {}; f.forEach(l => meals[l.meal || l.time] = 1); return f.length > 0 && (Object.keys(meals).length < 2 || tot(f).kcal < tg.kcal * 0.5); };
    for (let i = 14; i >= 1; i--) {
      const d = addDays_(today, -i), t = tot(day(d));
      t.ex += stepK(d);
      if (t.kcal || t.ex) lines.push(`- ${d}: ${Math.round(t.kcal)}/${Math.round(t.protein)}ก./${Math.round(t.ex)}` + (partial(d) ? ' ⚠️ จดไม่ครบ (จดแค่บางมื้อ) — ตัวเลขนี้ไม่ใช่ที่กินจริง' : ''));
    }
    lines.push('หมายเหตุ: วันที่ระบุ "จดไม่ครบ" ห้ามสรุปว่ากินน้อยหรือกินเกิน ให้ชวนจดทุกมื้อแทน · วันนี้ยังไม่จบวัน ตัวเลขวันนี้ยังไม่ครบ');
  } else {
    const yest = addDays_(today, -1), yt = tot(day(yest)); yt.ex += stepK(yest);
    if (yt.kcal || yt.ex) lines.push(`เมื่อวาน (${yest}): กิน ${Math.round(yt.kcal)} แคล โปรตีน ${Math.round(yt.protein)} ก. ออกกำลัง ${Math.round(yt.ex)} แคล`);
  }
  const partial = d => { const f = day(d).filter(l => l.kind === 'food'), meals = {}; f.forEach(l => meals[l.meal || l.time] = 1); return f.length > 0 && (Object.keys(meals).length < 2 || tot(f).kcal < tg.kcal * 0.5); };
  // กินต่ำกว่าขั้นต่ำปลอดภัยต่อเนื่อง (ไม่นับวันนี้ ไม่นับวันจดไม่ครบ)
  const floor = Math.round(Math.max(s.sex === 'female' ? 1200 : 1500, tg.tdee * 0.75) / 10) * 10;
  let low7 = 0, run = 0, maxRun = 0;
  for (let i = 1; i <= 7; i++) {
    const d = addDays_(today, -i), f = day(d).filter(l => l.kind === 'food');
    if (f.length && !partial(d) && tot(f).kcal < floor) { low7++; run++; if (run > maxRun) maxRun = run; }
    else run = 0;
  }
  const lowEat = maxRun >= 3 || low7 >= 4;
  if (lowEat) lines.push(`⚠️ ช่วง 7 วันล่าสุดกินต่ำกว่าขั้นต่ำปลอดภัย (${floor} แคล) ${maxRun >= 3 ? maxRun + ' วันติดกัน' : low7 + ' ใน 7 วัน'} (เฉพาะวันที่จดครบ) → ห้ามชมว่ากินน้อย เสี่ยงร่างกายประหยัดพลังงาน/ล้า แนะนำกินให้ถึงเป้า โดยเฉพาะโปรตีน`);
  // สัญญาณ NEAT ตก: ก้าวเฉลี่ย 3 วันล่าสุด (ไม่นับวันนี้) ต่ำกว่ามัธยฐาน 14 วันก่อนหน้า ≥25% (ฐาน ≥7 วัน) ร่วมกับกินน้อยต่อเนื่อง หรือ BB ตอนตื่นต่ำ/ความเครียดสูง/อดนอนสะสม
  const bbW = num_(tx.bb_wake) || num_(tx.bb_high), bbLow = bbW > 0 && bbW < 50;
  const stepOf = d => { const x = daily[d]; return x && x.steps !== '' && x.steps != null && num_(x.steps) > 0 ? num_(x.steps) : 0; };
  const recSteps = [], baseSteps = [];
  for (let i = 1; i <= 3; i++) { const v = stepOf(addDays_(today, -i)); if (v > 0) recSteps.push(v); }
  for (let i = 4; i <= 17; i++) { const v = stepOf(addDays_(today, -i)); if (v > 0) baseSteps.push(v); }
  if (recSteps.length === 3 && baseSteps.length >= 7) {
    baseSteps.sort((a, b) => a - b);
    const mid = baseSteps.length >> 1, medSteps = baseSteps.length % 2 ? baseSteps[mid] : (baseSteps[mid - 1] + baseSteps[mid]) / 2;
    const avgSteps = recSteps.reduce((a, b) => a + b, 0) / recSteps.length;
    if (medSteps > 0 && (medSteps - avgSteps) / medSteps >= 0.25) {
      const stHi = num_(tx.stress) > 50 || num_(yx.stress) > 50;
      if (lowEat || bbLow || stHi || ss.isDebt) {
        const sigs = [];
        if (lowEat) sigs.push('กินต่ำกว่าขั้นต่ำต่อเนื่อง');
        if (ss.isDebt) sigs.push('อดนอนสะสม (' + ss.short5 + ' ใน 5 คืน)');
        if (bbLow) sigs.push('Body Battery ตอนตื่นต่ำ (' + bbW + ')');
        if (stHi) sigs.push('ความเครียดสูง (' + (num_(tx.stress) > 50 ? num_(tx.stress) : num_(yx.stress)) + ')');
        if (!foodOnly) lines.push(`⚠️ สัญญาณ NEAT ตก: ก้าว 3 วันล่าสุดเฉลี่ย ${Math.round(avgSteps)} · ปกติ ${Math.round(medSteps)} (−${Math.round((1 - avgSteps / medSteps) * 100)}%) ร่วมกับ${sigs.join(' และ ')} → ร่างกายอาจกำลังลดการขยับตัวเพื่อประหยัดพลังงาน${ss.isDebt ? ' (อธิบายให้ผู้ใช้เข้าใจว่าก้าวตกมาจากอดนอนสะสม ไม่ใช่ขี้เกียจ)' : ''} แนะนำกินให้ถึงเป้า พักฟื้น ไม่ตัดแคลเพิ่ม`);
      }
    }
  }
  // นาทีขยับสัปดาห์นี้ (จ.–วันนี้, ตรงกับ moveWeek ในหน้าเว็บ) + จำนวนวันฝึกเวทสัปดาห์นี้
  {
    const dow = new Date(today + 'T12:00:00+07:00').getDay();
    const mon = addDays_(today, -((dow + 6) % 7));
    let wkMin = 0, wkStr = 0, fut = 0;
    for (let i = 0; i < 7; i++) {
      const d = addDays_(mon, i);
      if (d > today) { fut++; continue; }
      const dLogs = day(d);
      const exMin = dLogs.filter(l => l.kind === 'exercise').reduce((a, l) => a + num_(l.minutes), 0);
      wkMin += Math.max(num_((daily[d] || {}).int_min), exMin);
      if (sets.some(x => String(x.date) === d) || dLogs.some(l => l.kind === 'exercise' && /เวท|weight|strength|บอดี้เวท/i.test(String(l.name || '')))) wkStr++;
    }
    const mvGoal = num_(s.move_goal) || 250;
    lines.push(`ขยับสัปดาห์นี้ (จ.–วันนี้): ${Math.round(wkMin)} / ${mvGoal} นาที (เหลือ ${fut + 1} วัน รวมวันนี้) · ฝึกเวทสัปดาห์นี้ ${wkStr} วัน`);
  }
  // ชวนเดินหลังมื้ออาหาร 10–15 นาที วันที่ก้าวยังเหลือเยอะหรือเพิ่งกินมื้อใหญ่/คาร์บสูง
  {
    const stGoal = num_(s.step_goal) || 8000, stNow = num_(tx.steps), stLeft = stGoal - stNow;
    const mealMap = {};
    td.filter(l => l.kind === 'food').forEach(l => {
      const k = l.meal || l.time || 'm';
      if (!mealMap[k]) mealMap[k] = { kcal: 0, carb: 0 };
      mealMap[k].kcal += num_(l.kcal); mealMap[k].carb += num_(l.carb);
    });
    const bigMeal = Object.keys(mealMap).some(k => mealMap[k].kcal >= 600 || mealMap[k].carb >= 60);
    if (!foodOnly && (stLeft >= 2000 || bigMeal)) {
      const why = [];
      if (stLeft >= 2000) why.push('ยังเหลือก้าวอีก ' + Math.round(stLeft) + ' ก้าว');
      if (bigMeal) why.push('วันนี้มีมื้อใหญ่/คาร์บสูง');
      lines.push(`💡 ชวนเดินหลังมื้ออาหาร: ${why.join(' และ ')} → แนะนำเดิน 10–15 นาทีหลังมื้ออาหาร (ช่วยลดน้ำตาลหลังมื้อและเก็บก้าว/นาทีขยับได้คุ้มสุด)`);
    }
  }
  // IF อดอาหาร
  const fasts = log.filter(l => l.kind === 'fast' && String(l.date) >= addDays_(today, -10)).sort((a, b) => a.date < b.date ? -1 : 1);
  if (s.if_goal || s.if_on || fasts.length) {
    let cur = '';
    if (s.if_on) { const h = (new Date() - new Date(s.if_on + ':00+07:00')) / 3600000; cur = ` · ตอนนี้กำลังอดอยู่ ${h.toFixed(1)} ชม. (เริ่ม ${String(s.if_on).replace('T', ' ')}) เป้า ${s.if_goal || 14} ชม.`; }
    lines.push(`IF อดอาหาร: เป้า ${s.if_goal || 14}:${24 - (s.if_goal || 14)} ยืดหยุ่น ปิดครัว ≤20:00${cur}` + (fasts.length ? ' · ที่ผ่านมา: ' + fasts.map(f => `${f.date} ${(num_(f.minutes) / 60).toFixed(1)}ชม.`).join(', ') : ''));
  }
  if (!foodOnly) {
    const sl = stallLine_(s, stallCheck_(log, tg, today), tg, today);
    if (sl) lines.push(sl);
    const gmAt = Object.keys(daily).map(d => String(daily[d].garmin_at || '')).filter(Boolean).sort().pop();
    if (gmAt && parseAtMs_(today + ' ' + nowTime_()) - parseAtMs_(gmAt) > 48 * 3600000) lines.push(`⌚ Garmin ไม่ได้ซิงก์เกิน 48 ชม. (ล่าสุด ${gmAt}) ข้อมูลนอน/ก้าว/ชีพจรอาจไม่เป็นปัจจุบัน ชวนผู้ใช้เปิดแอป Garmin แล้วกดซิงก์`);
  }
  const ws = log.filter(l => l.kind === 'weight').sort((a, b) => a.date < b.date ? -1 : 1).slice(compact ? -4 : -12);
  lines.push('น้ำหนักล่าสุด: ' + (ws.map(w => `${w.date} ${w.weight}${w.fat_pct ? '/' + w.fat_pct + '%' : ''}`).join(', ') || '-'));
  // รอบเอว
  const wa = log.filter(l => l.kind === 'waist').sort((a, b) => a.date < b.date ? -1 : 1);
  if (wa.length) lines.push('รอบเอว (ซม. วัดตรงสะดือ): ' + wa.slice(-6).map(w => w.date + ' ' + w.waist).join(', '));
  // โหมดเดินทาง
  const trip = s.trip && s.trip.to ? s.trip : null;
  if (trip && today >= trip.from && today <= trip.to) lines.push(`🧳 ผู้ใช้กำลังเดินทางต่างจังหวัด (${trip.from} ถึง ${trip.to}) ไม่มีเครื่องชั่ง: ห้ามพูดเรื่องชั่งน้ำหนัก/น้ำหนักไม่อัปเดต · แนะนำเมนูร้านข้างทาง ร้านตามสั่ง 7-11 ที่หาได้จริงตอนเดินทาง · เป้าหลักช่วงนี้ = จดทุกมื้อ + โปรตีนถึงเป้า`);
  else if (trip && today > trip.to && today <= addDays_(trip.to, 3)) lines.push(`ผู้ใช้เพิ่งกลับจากเดินทาง (${trip.to}) น้ำหนักอาจขึ้น 1–2 กก. จากน้ำ/เกลือ/แป้ง จะลงเองใน 3–5 วัน อย่าตกใจ`);
  // เป้าสัปดาห์ที่ผู้ใช้เลือก
  if (s.wk_goal && s.wk_goal.ids && s.wk_goal.ids.length) lines.push('เป้าสัปดาห์นี้ที่ผู้ใช้เลือกเอง (เริ่ม ' + s.wk_goal.week + ', ทำให้ได้ ' + (s.wk_goal.n || 5) + ' วัน): ' + s.wk_goal.ids.map(k => WK_NAMES_[k] || k).join(' · ') + ' — ชมเมื่อทำได้ ชวนทำต่อ ไม่ต้องตั้งเป้าใหม่ทับ');
  if (!foodOnly) quoteLines_(quote).forEach(l => lines.push(l));
  // การฝึก
  const eq = { none: 'ตัวเปล่า', db: 'ดัมเบล', band: 'ยางยืด', bar: 'บาร์โหนประตู', bench: 'ม้านั่ง/เก้าอี้', ez: 'EZ bar', sand: 'แซนด์แบ็ก (ชอบแบกเดิน/ลันจ์)', gym: 'ยิม' };
  const plan = s.plan && s.plan.days ? s.plan : null;
  if (!foodOnly) lines.push('อุปกรณ์: ' + ((s.equip || []).map(k => eq[k] || k).join(', ') || 'ยังไม่ได้ตั้ง') + (s.db_kg && s.db_kg.length ? ' · ดัมเบล' + (s.db_adj && s.db_adj.mode === 'adj' ? 'ปรับน้ำหนัก ' + s.db_adj.min + '–' + s.db_adj.max + ' กก. ปรับทีละ ' + s.db_adj.step + ' กก. · ' : ' ') + s.db_kg.join('/') + ' กก.' : '') + (s.sand_kg ? ' · แซนด์แบ็ก ' + s.sand_kg + ' กก.' : ''));
  if (plan && !foodOnly) plan.days.forEach((d, i) => lines.push(`แผนวัน ${i + 1} "${d.name}": ` + (d.items || []).map(x => `${x.name} ${x.sets}×${x.lo}-${x.hi}${x.kg ? ' @' + x.kg + 'กก.' : ''}`).join(', ')));
  const ses = {};
  sets.forEach(x => {
    const o = ses[x.session_id] = ses[x.session_id] || { date: x.date, ex: {}, hard: {} };
    o.ex[x.ex_name] = (o.ex[x.ex_name] || []).concat([x.reps + (num_(x.kg) ? '@' + x.kg : '')]);
    if (x.feel === 'hard') o.hard[x.ex_name] = 1;
  });
  let hardSes = 0, hardEx = 0;
  const sesKeys = Object.keys(ses);
  const showSes = compact ? sesKeys.slice(-3) : sesKeys;
  sesKeys.forEach(k => {
    const hNames = Object.keys(ses[k].hard);
    if (hNames.length) { hardSes++; hardEx += hNames.length; }
    if (!foodOnly && showSes.indexOf(k) >= 0) lines.push(`ฝึก ${ses[k].date}: ` + Object.keys(ses[k].ex).map(n => n + ' ' + ses[k].ex[n].join('/')).join(', ') + (hNames.length ? ' [รู้สึกยาก: ' + hNames.join(', ') + ']' : ''));
  });
  // สัญญาณ Reactive Deload: กด "ยาก" ติดกันหลายท่า/หลายวัน ร่วมกับอดนอนสะสมหรือ Body Battery ต่ำ/ชีพจรพักสูง
  if ((hardSes >= 2 || hardEx >= 3) && (ss.isDebt || bbLow || rhr3Up)) {
    const dlWhy = [];
    if (ss.isDebt) dlWhy.push('อดนอนสะสม ' + ss.short5 + ' ใน 5 คืน');
    if (bbLow) dlWhy.push('Body Battery ตอนตื่นต่ำ (' + bbW + ')');
    if (rhr3Up) dlWhy.push('ชีพจรพักสูง 3 วันติด');
    lines.push(`⚠️ สัญญาณ Reactive Deload: กด "ยาก" ในการฝึกเวท ${hardEx} ท่า (${hardSes} ครั้งใน 14 วัน) ร่วมกับ${dlWhy.join(' และ ')} → เสนอสัปดาห์ฝึกเบาลง (คงจำนวนวันฝึกเดิม แต่ลดจำนวนเซ็ตลง 30–40% เพื่อให้ฟื้นตัว)`);
  }
  const zone = trainZone2_(s, daily, today);
  if (PROFILE_ === 'p1') {
    const rec = recoveryToday_(daily, today, zone.rhr, ss);
    const p1Bits = [];
    if (cyc) p1Bits.push(`Calorie Cycling: ระดับ${cyc.label} ${tg.kcal} แคล (ฐาน ${tg.base} + ${cyc.add}${tg.long_run ? ' + วิ่งยาว ' + LONG_ADD_ : ''}) / โปรตีน ${tg.protein} ก.${cyc.manual ? ' (ปรับเอง)' : ''}`);
    if (rec) p1Bits.push(`ไฟฟื้นตัว: ${rec.label} (RHR ${rec.rhr} ค่าปกติ ${rec.base}${rec.stress != null ? ', Stress ' + rec.stress : ''}) → ${rec.advice}`);
    if (p1Bits.length) lines.push(p1Bits.join(' · '));
    if (num_(tx.steps) >= 10000) lines.push(`👟 วันนี้เดิน ${num_(tx.steps)} ก้าว (≥10,000) → แนะนำเติมคาร์บ +30–50 ก. วันนี้ (ไม่เปลี่ยนเป้าแคล)`);
    lines.push(trainRule_(s, zone));
  }
  return { text: lines.join('\n'), target: tg, left: left, eaten: Math.round(tt.kcal), pLeft: Math.max(0, Math.round(tg.protein - tt.protein)), todaySteps: tx.steps, zone: zone, planNames: plan ? [].concat.apply([], plan.days.map(d => (d.items || []).map(x => x.name))) : [] };
}

// เฟสการฝึก (Settings.train_phase 1–4) + HR Zone 2 = Karvonen 40–59% HRR (ตรงกับ trainZone2() ในหน้าเว็บ)
function trainPhase_(s) {
  const p = Math.round(Number(s && s.train_phase));
  return p >= 1 && p <= 4 ? p : 1;
}
// HRmax = ปัด(208 − 0.7×อายุ) ไม่มีอายุ = 184 · RHR = มัธยฐานวัน −3 ถึง −16 เฉพาะวันที่มีข้อมูลนอน ไม่ครบ 4 วัน = 63 · ปั่น = วิ่ง − 6
function trainZone2_(s, daily, today) {
  const a = ageOf_(s || {}), hrmax = a > 0 ? Math.round(208 - 0.7 * a) : 184, b = [];
  for (let i = 3; i <= 16; i++) { const x = (daily || {})[addDays_(today || today_(), -i)] || {}, v = num_(x.rhr); if (v && num_(x.sleep_min) > 0) b.push(v); }
  b.sort((x, y) => x - y);
  const m = b.length >> 1, rhr = b.length < 4 ? 63 : b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2;
  const lo = Math.round(rhr + 0.40 * (hrmax - rhr)), hi = Math.round(rhr + 0.59 * (hrmax - rhr));
  return { lo: lo, hi: hi, bikeLo: lo - 6, bikeHi: hi - 6, rhr: rhr, hrmax: hrmax, dyn: a > 0 };
}
function trainRule_(s, z) {
  const ph = trainPhase_(s);
  const head = `เฟสฝึกปัจจุบัน p1: เฟส ${ph} · HR Zone 2 เดินเร็ว/วิ่ง ${z.lo}–${z.hi} bpm · ปั่น ${z.bikeLo}–${z.bikeHi} bpm (Karvonen 40–59% HRR · RHR ${z.rhr}) · `;
  const rules = {
    1: 'ฐานราก (สัปดาห์ 1–14): เวท A/B Hip-Biased 3 วัน (ท่าละ 6 · วัน A มี Wall Sit · วัน B มี Seated/Bent-Knee Calf Raise) + ปั่น Zone 2 40–55 นาที 1–2 วัน + เดินเร็ว 40–45 นาที 1–2 วัน · ห้ามแนะนำวิ่งกระแทกเข่า · ห้ามแนะนำปั่นสลับจังหวะหนัก · ผ่านเฟสเมื่อน้ำหนัก ≤100 กก. และผ่านด่านร่างกาย 7 ข้อ (เดินเร็ว 45 นาทีไม่ปวด, เขย่งขาเดียว 15 ครั้ง/ข้าง, เขย่งงอเข่าขาเดียว ≥15 ครั้ง/ข้าง LSI ≥90%, เอ็นร้อยหวายตึงตอนเช้า ≤15 นาที, Box Squat 15 ครั้งเข่าไม่บิดเข้า, ขึ้นบันได 3 ชั้นไม่เจ็บสะบ้า, ไม่เจ็บค้างเกิน 24 ชม.)',
    2: 'Run-Walk สู่ 5K (สัปดาห์ 15–26): เวท 2–3 วัน + วิ่งสลับเดิน 2–3 วัน · ปั่น Zone 2 แทนวันวิ่งสั้นได้ 1 วัน (ห้ามแทนวันเสาร์) · ห้ามแนะนำปั่นสลับจังหวะหนัก · ผ่านเฟสเมื่อจบ 5K ไม่เจ็บและน้ำหนัก ≤95 กก.',
    3: 'สะสมระยะ 10K (สัปดาห์ 27–38): เวท 2 วัน + วิ่ง 3 วัน + ปั่นฟื้นตัว/Cross-train 1 วัน · ปั่นสลับจังหวะได้แล้ว',
    4: 'เตรียมแข่ง 21.1K (สัปดาห์ 39–50): เวทประคอง 1–2 วัน + วิ่ง 3–4 วัน + ปั่นฟื้นตัวเบา 20–30 นาทีหลัง Long Run · Long Run ไต่สู่ 16–18 กม. แล้ว Taper 2 สัปดาห์ (งดปั่นหนัก)'
  };
  const common = ' · กฎ Long Run: ห้ามเกิน 110% ของระยะวิ่งไกลสุดใน 30 วันล่าสุด (แอปไม่มีข้อมูลระยะ ถ้าไม่รู้ให้ถาม ห้ามเดา)'
    + ' · ปั่นแทนวิ่งใช้เวลา 1.3–1.5 เท่า (เฟส 1–2 เพดาน 60–75 นาที) · เกียร์เบา-กลาง 80–90 RPM'
    + ' · IF 14:10 ยืดหยุ่น ปิดครัว ≤20:00 ห่างเวลานอน ≥ 3 ชม. · โปรตีนดูยอดรวมต่อวัน'
    + (ph >= 3 ? ' · ผู้ใช้บอกว่าวิ่ง ≥10 กม. ให้ชวนเปิดสวิตช์ "วันนี้วิ่งยาว" ในแท็บฝึก (เป้า +250 แคลจากคาร์บ)' : ' · สวิตช์วันวิ่งยาวเปิดใช้ในเฟส 3–4')
    + ' · อย่าเลื่อนเฟสให้ผู้ใช้ (ผู้ใช้กดยืนยันเองในแท็บฝึก)';
  return head + rules[ph] + common;
}
function whoTh_(s) {
  const a = ageOf_(s);
  return (s && s.sex === 'female' ? 'ผู้หญิงไทย' : 'ผู้ชายไทย') + (a ? ' อายุ ' + a + ' ปี' : '');
}
function kbRule_(s) {
  return (s && s.modes && s.modes.kb) ? '\nโหมดฝึกของผู้ใช้: ออกกำลังตามคลิป Kettlebell 15 นาที (ห้ามแนะนำท่าดัมเบลหรือวิดพื้น)' : '';
}
// บริบทตามโหมดที่เปิด (ไม่อ้างชื่อโปรไฟล์)
function p2Rule_(s) {
  const m = (s && s.modes) || {};
  const parts = [];
  if (m.bp) parts.push('ความดันสูง');
  if (m.pcos) parts.push('PCOS');
  if (m.ttc) parts.push('เตรียมมีบุตร');
  if (!parts.length) return '';
  return '\nบริบทผู้ใช้: ' + parts.join(' + ') + ' · ห้ามลดแคลจัด (ไม่ต่ำกว่า ~1,500 แคล/วัน) เน้นลดเค็ม โปรตีนพอ ไฟเบอร์สูง · ห้ามแนะนำปรับขนาดยาหรือหยุดยาความดัน/ยาประจำ ให้ปรึกษาแพทย์เสมอ';
}
function ttcRule_(s) {
  if (!(s && s.modes && s.modes.ttc)) return '';
  return '\nโหมดเตรียมมีบุตร: ไม่เร่งลดแคลและไม่ชวนอดอาหาร · ห้ามแนะนำขนาดยาหรือให้หยุดยา · ห้ามวินิจฉัย · ห้ามทำนายหรือระบุวันไข่ตก · ห้ามแปลผลที่ผู้ใช้ตรวจเอง · ให้กำลังใจแบบไม่ตำหนิ';
}
function pcosRule_(s) {
  if (!(s && s.modes && s.modes.pcos)) return '';
  const cyc = hasSheet_(SH_.CYC) ? rows_(SH_.CYC) : [];
  const sym = hasSheet_(SH_.SYM) ? rows_(SH_.SYM) : [];
  const st = cycleStatus_(cyc, sym, today_());
  const stTxt = st.open ? ('มีประจำเดือนวันที่ ' + st.day) : 'ไม่อยู่ในช่วงมีประจำเดือน';
  const symTxt = st.tags.length ? st.tags.join(', ') : 'ไม่มี';
  const tips = [];
  if (st.tags.indexOf('อยากหวาน') >= 0) tips.push('อยากหวาน→เสนอทางเลือกหวานน้อย/ผลไม้/โยเกิร์ตไม่หวาน');
  if (st.tags.indexOf('บวมน้ำ') >= 0) tips.push('บวมน้ำ→ลดเค็มและดื่มน้ำให้พอ');
  if (st.tags.indexOf('เพลีย') >= 0) tips.push('เพลีย→ไม่เร่งออกกำลังหนัก เน้นพักและขยับเบา ๆ');
  return `\nโหมด PCOS: เน้นโปรตีนทุกมื้อ + ไฟเบอร์ (ผัก ถั่ว ธัญพืชไม่ขัดสี) เลือกคาร์บที่ไม่ขัดสี · สถานะวันนี้: ${stTxt} · อาการวันนี้: ${symTxt}${tips.length ? ' · ' + tips.join(' · ') : ''} · ห้ามวินิจฉัยโรค ห้ามทักว่ารอบเดือนยาวหรือผิดปกติ`;
}

// ส่งข้อความ (+รูป) ให้โค้ช → AI แยกสิ่งที่ต้องจด → จดทันที → คืนคำตอบ
function coachSend(text, images, mime, quote) {
  const tStart = Date.now();
  geminiTries_ = 0;
  text = String(text || '').trim().slice(0, 2000);
  const pages = (Array.isArray(images) ? images : [images]).filter(Boolean).slice(0, 4);
  if (!text && !pages.length) throw new Error('พิมพ์ข้อความหรือแนบรูป');
  mime = mime || 'image/jpeg';
  const s = settings_();
  const today = today_(), now = nowTime_();
  const log = rows_(SH_.LOG);
  const chat = rows_(SH_.CHAT);
  // ส่งข้อความเดิมซ้ำภายใน 15 นาที (เน็ตหลุดแต่เซิร์ฟเวอร์จดไปแล้ว) → ไม่จดเบิ้ล
  const prevU = chat.filter(c => c.role === 'user' && !isTrue_(c.undone)).pop();
  if (prevU && !pages.length && String(prevU.text).trim() === text &&
      Date.now() - new Date(String(prevU.at).replace(' ', 'T') + '+07:00').getTime() < 15 * 60000) {
    return { delta: true, sent: { msg_id: prevU.msg_id, entries: 0, dup: true }, chat: [], logAdd: [], logDel: [] };
  }
  // ทางลัด: จดได้เลยจากของประจำ/เมนูบ้าน/ตาราง (พลาด = ถาม AI ตามปกติ)
  let fast = null;
  if (!pages.length) { try { fast = fastFood_(text, chat); } catch (e) { fast = null; } }
  const ctx = coachContext_(s, log, today, quote, { compact: true, foodOnly: foodOnly_(text) });
  const msgId = newId_('M');

  // รูปเก็บ Drive
  let photoIds = '';
  if (pages.length) {
    const folder = photoFolder_();
    photoIds = pages.map((p, i) => folder.createFile(Utilities.newBlob(Utilities.base64Decode(p), mime,
      'อาหาร_' + today + '_' + now.replace(':', '') + '_' + (i + 1) + '.jpg')).getId()).join(',');
  }

  // ข้อความก่อนหน้า (บริบท) + รายการที่จดจากข้อความล่าสุด (เผื่อผู้ใช้แก้)
  const hist = chat.filter(c => !isTrue_(c.undone)).slice(-6)
    .map(c => { const t = String(c.text), q = c.role === 'model' ? (t.match(/\n❓ [^\n]*$/) || [''])[0] : '';   // คำถามกลับอยู่ท้ายสุด ตัดแล้วต้องยังเห็น
      return (c.role === 'user' ? 'ผู้ใช้' : 'โค้ช') + ` (${String(c.at).slice(5, 16)}): ` + (t.length > 250 && q ? t.slice(0, 250) + ' …' + q : t.slice(0, 250)) + (c.photo_id && c.role === 'user' ? ' [แนบรูป]' : ''); });
  const lastUser = chat.filter(c => c.role === 'user' && !isTrue_(c.undone)).pop();
  const lastEntries = lastUser ? log.filter(l => l.msg_id === lastUser.msg_id) : [];
  let data = fast ? { reply: 'จดแล้ว', ask: '', replace_last: false, entries: [fast] } : null;
  let tAi0 = Date.now();
  if (!data) {
  const d = new Date(today + 'T12:00:00+07:00');
  // ตารางอ้างอิงเฉพาะเมนูที่น่าจะเกี่ยว (กัน prompt ยาวเกิน) · มีรูป = เพิ่มอาหารปรุงสำเร็จทั้งหมวด + ข้าวสุก
  // รวมชื่ออาหารที่เพิ่งจดด้วย: พิมพ์แก้สั้นๆ ("ไม่ใช่ 3 ช้อน 1 ทัพพี") จะยังเห็นรหัสของเมนูเดิม
  const qRef = [text].concat(lastEntries.filter(l => l.kind === 'food').reduce((a, l) => {   // แถวรวม: ใช้ชื่อกับข้าวข้างใน (ได้รหัสตารางเดิม)
    const ps = partsOf_(l); return a.concat(ps.length ? ps.map(p => p.n) : [l.name]); }, [])).join(' ');
  let refList = refCandidates_(qRef, 60);
  if (pages.length) { const seen = {}; refList.forEach(r => seen[r.code] = 1); refCandidates_('', 0).forEach(r => { if (!seen[r.code]) { seen[r.code] = 1; refList.push(r); } }); }
  const refLines = refPromptLines_(refList), unitLines = unitPromptLines_();
  const ingLines = refPromptLines_(ingredientCandidates_(qRef, 50));   // วัตถุดิบดิบสำหรับเมนูที่ไม่มีในตาราง
  const prodLines = productPromptLines_(productCandidates_(qRef, 30));   // ของสำเร็จรูปที่เคยจำไว้

  const prompt = `คุณคือ "โค้ชลดพุง" ผู้ช่วยลดน้ำหนักส่วนตัวของ${whoTh_(s)} (คุยภาษาไทย) ตอนนี้ วัน${DOW_TH_[d.getDay()]} ${today} เวลา ${now}
หน้าที่: (1) จดสิ่งที่ผู้ใช้บอก/ส่งรูป ลงบันทึก (2) ตอบคำถามโดยดูข้อมูลจริงด้านล่าง
เน้นของผู้ใช้: ${s.focus || '-'}${kbRule_(s)}${pcosRule_(s)}${p2Rule_(s)}${ttcRule_(s)}
สไตล์: ตรง สั้น มีเหตุผล ไม่ดุ ไม่อวยเกิน ไม่ใช้อีโมจิเยอะ · ไม่วินิจฉัยโรค ถ้าเจ็บ/ปวดผิดปกติ → แนะหยุดท่านั้นและไปหาหมอ
หลักโภชนาการ: ห้ามชมเมื่อผู้ใช้กินต่ำกว่าขั้นต่ำปลอดภัยหรือกินน้อยผิดปกติ ให้ย้ำหลักขาดดุลพอดีที่ทำได้ยาว + เวทเทรนนิ่งรักษากล้ามเนื้อ · ไม่แนะนำสูตรคาร์บสูงตายตัว (จัดตามเป้าโปรตีนและแคลของแต่ละคน)
หลักการนอน (Garmin Instinct 1): ห้ามตีความหลับลึก (Deep) หรือ REM รายคืนของ Instinct 1 เกินจริง (เซนเซอร์รุ่นนี้แยกช่วงหลับไม่แม่น) ให้ดูแนวโน้มชั่วโมงนอนรวม หนี้การนอนสะสม และความสม่ำเสมอของเวลาเข้านอน-ตื่นเป็นหลัก

== ข้อมูลจริง ==
${ctx.text}

== บทสนทนาก่อนหน้า ==
${hist.join('\n') || '-'}

== รายการที่จดจากข้อความล่าสุดของผู้ใช้ ==
${lastEntries.reduce((a, l) => { const ps = partsOf_(l);   // แถวรวม ข้าวราดแกง → แสดงรายการย่อย ให้ AI แก้/ส่งกลับเป็นรายการแยกได้
  return a.concat(ps.length ? ps.map(p => `- food ${l.date} ${l.meal || ''} ${p.n} ${p.q || ''} ${p.k}`) : [`- ${l.kind} ${l.date} ${l.kind === 'food' ? (l.meal || '') + ' ' : ''}${l.name || ''} ${l.qty || ''} ${l.kcal || l.ml || l.weight || ''}`]); }, []).join('\n') || '-'}

== ข้อความใหม่ของผู้ใช้ ==
${text || '(ส่งรูปอย่างเดียว)'}${pages.length ? `\n[แนบรูป ${pages.length} รูป]` : ''}

== ตารางอาหารอ้างอิง (Thai FCD ต่อ 100 ก. — ใช้รหัสในช่อง ref) ==
${refLines.join('\n') || '(ยังไม่มีตาราง — ref ใส่ "")'}

== หน่วยตวง (กรัม) ==
${unitLines.join('\n') || '(ยังไม่มี — ประมาณเอง)'}

== ของประจำ (ของสำเร็จรูปที่เคยจด — ใช้รหัสในช่อง product) ==
${prodLines.join('\n') || '-'}

== วัตถุดิบ (Thai FCD ต่อ 100 ก. — ใช้ในช่อง ingredients เมื่อเมนูไม่มีในตาราง) ==
${ingLines.join('\n') || '-'}

ตอบเป็น JSON อย่างเดียว:
{"reply":"ข้อความตอบ","ask":"คำถามกลับ 1 ข้อ หรือ \"\"","replace_last":false,"entries":[
 {"kind":"food","date":"yyyy-mm-dd","time":"HH:MM","meal":"breakfast|lunch|dinner|snack","name":"ชื่ออาหาร","qty":"ปริมาณ เช่น 2 ทัพพี","grams":0,"ref":"รหัสจากตารางอ้างอิง หรือ \"\"","ingredients":[{"ref":"รหัสวัตถุดิบ","grams":0}],"parts":[{"n":"ชื่อส่วนประกอบ","q":"ปริมาณ","k":0,"p":0,"c":0,"f":0,"s":""}],"packaged":false,"brand":"","product":"","barcode":"","servings":1,"label":{"kcal":0,"protein":0,"fat":0,"carb":0,"serving_g":0,"per":"serving|100g"},"conf":"high|mid|low","kcal":0,"protein":0,"carb":0,"fat":0},
 {"kind":"weight","date":"yyyy-mm-dd","weight":0,"fat_pct":null},
 {"kind":"water","date":"yyyy-mm-dd","ml":0},
 {"kind":"exercise","date":"yyyy-mm-dd","time":"HH:MM","name":"ชื่อ","minutes":0,"kcal":0},
 {"kind":"workout","date":"yyyy-mm-dd","name":"ชื่อท่า","sets":[{"reps":10,"kg":0}]}
]}
กติกาการจด:
- จดเฉพาะสิ่งที่ผู้ใช้กิน/ดื่ม/ชั่ง/ออกกำลังแล้ว (หรือบอกว่ากำลังกิน) · ถ้าแค่ถาม/ปรึกษา/วางแผน entries = []
- กฎหลัก กินหลายคน: ผู้ใช้บอก "กินกัน N คน / แบ่งกันกิน / จานกลาง" → จดเฉพาะส่วนที่ผู้ใช้กินจริง ห้ามจดทั้งจาน · ไม่บอกว่าตักเท่าไร = หาร N เท่า ๆ กัน · ใช้กับทุกจานที่วางกลางโต๊ะ ทั้งกับข้าว และเมนูจานเดียว/จานเส้น (ผัดไทย ก๋วยเตี๋ยว ข้าวผัด) รวมถึงของทอด ขนม เครื่องดื่มขวดใหญ่ · grams, kcal/protein/carb/fat, ingredients, parts และ servings ต้องเป็นส่วนที่หารแล้วทั้งหมด (หารครั้งเดียว ห้ามหารซ้ำ) · qty เขียนเป็นส่วนของจาน เช่น กิน 4 คน ผัดไทย 1 จาน 300 ก. → qty "1/4 จาน" grams 75 · ไม่หาร: ของที่เป็นของผู้ใช้คนเดียว (เช่น ข้าวสวยจานตัวเอง) หรือที่ผู้ใช้บอกปริมาณที่ตัวเองกินแล้ว · บอกว่าแบ่งกันแต่ไม่รู้กี่คน → ประมาณส่วนเดียว conf "low" แล้วถามจำนวนคนใน ask
- ข้อความเดียวหลายเรื่องได้ แยกเป็นหลาย entries · อาหารหลายอย่าง = หลาย entries
- อาหาร: แยก "ข้าว/เส้น" กับ "กับข้าวแต่ละอย่าง" เป็นคนละ entry เสมอ (ข้าวราดกับข้าว 2 อย่าง = 3 entries) ยกเว้นเมนูจานเดียวที่ตารางมีทั้งจาน (เช่น ข้าวมันไก่ ก๋วยเตี๋ยว)
- parts (แตกส่วนประกอบเมนูจานเดียว): สำหรับเมนูจานเดียวที่มีหลายองค์ประกอบชัดเจน (เช่น ข้าวราดกะเพราหมูไข่ดาว → ข้าวสวย / ผัดกะเพราหมู / น้ำมันผัด / ไข่ดาว, ข้าวมันไก่ → ข้าวมัน / เนื้อไก่ / น้ำจิ้ม, ก๋วยเตี๋ยว → เส้น / เนื้อสัตว์-ลูกชิ้น / น้ำซุป, ข้าวหมูแดง, ปีกไก่ทอดที่มีแป้ง/น้ำมัน) ให้ใส่ parts แยกส่วนประกอบหลัก 2–6 รายการ เพื่อให้ผู้ใช้ปรับลดแค่บางส่วนได้ในหน้าแก้อาหาร (ส่วนของเดี่ยวชิ้นเดียวชัดเจน เช่น กล้วย 1 ลูก, ไข่ต้ม 2 ฟอง, นมโปรตีน 1 ขวด, กาแฟดำ ไม่ต้องแตก ใส่ []) · ผลรวม k/p/c/f ของทุกตัวใน parts ต้องใกล้เคียงกับทั้งจาน
- ref: เลือกรหัสจาก "ตารางอาหารอ้างอิง" ด้านล่างที่เป็นอาหารชนิดเดียวกันและวิธีปรุงใกล้กัน (แกงกะทิ↔แกงกะทิ ผัด↔ผัด ทอด↔ทอด) · ไม่มีที่ใกล้พอ ใส่ "" · ห้ามแต่งรหัสเอง · รหัสกับข้าวล้วน (ไม่มีคำว่า ข้าว/ข้าวราด) ใช้กับ entry กับข้าวเท่านั้น grams ไม่รวมข้าว · entry กับข้าว (หมูทอด ไข่เจียว ฯลฯ) ห้ามใช้รหัสที่ชื่อขึ้นต้นด้วย "ข้าว" (เช่น ข้าวหมูทอด = มีข้าวรวม) ให้ใช้รหัสเนื้อสัตว์/ไข่ปรุงสุกของชนิดนั้นแทน · ปลา/ไข่/เนื้อที่นับเป็นตัว/ฟอง/ชิ้น ให้ประมาณกรัมต่อชิ้นตามชนิดและขนาด แล้วบอกใน qty
- กฎจับคู่ตาราง (ก) ห้ามจับคู่ ref ถ้าชนิดเนื้อสัตว์หรือวิธีปรุงไม่ตรง (เช่น ไม่ใช่ไก่ห้ามใช้รหัสไก่) → ให้ ref "" แล้วคิดจาก ingredients แทน
- ค่าเริ่มต้น (ข) ถ้าผู้ใช้ไม่ระบุชนิดเนื้อ/ส่วน ให้คิดเป็นสูตรปกติไทย (หมู/ติดหนัง/สูตรปกติ) ไม่ใช้ตัวแคลต่ำสุดในตาราง
- น้ำมันผัด/ทอด (ค) ห้ามบวกน้ำมันซ้ำบนยอดของเมนูปรุงสุก (ref หมวด T หรือส่วนประกอบที่คิดแคลแบบผัด/ทอดมาแล้ว) · แยกน้ำมันเป็น part เฉพาะตอนแตกจากวัตถุดิบดิบ หรือแบ่งสัดส่วนจากยอดรวมทั้งจาน (ผลรวม parts ต้องเท่ายอดทั้งจาน)
${DRY_RULES_}
- qty กับข้าวที่ตักเป็นช้อน: เขียนหน่วย "ช้อนโต๊ะ" เสมอ (ผู้ใช้พูด ช้อน/ช้อนกินข้าว = ช้อนโต๊ะ ≈ 15 ก.) เช่น "2 ช้อนโต๊ะ" · ข้าวกับกับข้าวยังแยก entry ตามเดิม (ระบบรวมเป็นจานเดียวเอง)
- ref ต้องตรงทั้งชนิดเส้น/ข้าวด้วย ไม่ใช่แค่ชื่อเมนู: ในรูป เส้นหยิกเป็นลอนสีเหลืองอ่อน = บะหมี่กึ่งสำเร็จรูป (มาม่า ทอดมาแล้ว 1 ซอง ≈ 55–60 ก. แห้ง ≈ 250–300 แคล) ไม่ใช่เส้นใหญ่/เส้นหมี่/บะหมี่สด → ราดหน้ามาม่า ผัดมาม่า ต้มยำมาม่า ห้ามใช้รหัสราดหน้าเส้นใหญ่/ก๋วยเตี๋ยว ให้ ref "" แล้วแตก ingredients/parts (มาม่าคิดจากน้ำหนักแห้งตามจำนวนซอง) และบอกใน name เช่น "ราดหน้ามาม่าหมู"
- ชามใหญ่/ชามก๋วยเตี๋ยวพิเศษ ราดหน้าที่น้ำราดเต็มชาม ≈ 500–700 ก. (ไม่ใช่ "1 จาน" 350 ก.) · เนื้อสัตว์ในรูปให้นับชิ้นคร่าว ๆ × 15–20 ก./ชิ้น · น้ำราดข้นมีแป้ง น้ำมัน น้ำตาล คิดแคลด้วย ไม่ใช่แค่ผัก
- grams: น้ำหนักส่วนที่กินจริง (กรัม) ใช้ "หน่วยตวง" ด้านล่างแปลง ทัพพี/ช้อน/ถ้วย/จาน · มีรูป: ประมาณจากรูปโดยเทียบขนาดจาน ช้อน มือ หรือของในรูป · conf = ความมั่นใจเรื่องปริมาณ (low ถ้าเดาจากรูปที่มองไม่ชัด/ไม่มีของเทียบ)
- ของสำเร็จรูป/บรรจุห่อ/ของเซเว่น (ข้าวกล่อง แซนด์วิช นม โยเกิร์ต ขนมซอง เครื่องดื่ม ฯลฯ): packaged = true · brand = ยี่ห้อ · servings = กี่หน่วยบริโภคที่กิน (ทั้งซอง/กล่องตามฉลาก) · ตรงกับ "ของประจำ" ด้านบน ใส่รหัสในช่อง product · มีรูปฉลากโภชนาการ: อ่านตัวเลขจริงจากฉลากใส่ label (kcal/โปรตีน/ไขมัน/คาร์บ ต่อหน่วยบริโภค per="serving" หรือต่อ 100 ก. per="100g", serving_g = น้ำหนักหน่วยบริโภค) และ servings = จำนวนหน่วยบริโภคต่อซองที่กิน · ห้ามเดาตัวเลขฉลาก อ่านไม่ชัดใส่ label ว่าง · มีบาร์โค้ด (ในรูปหรือพิมพ์เลข 8–14 หลัก): ใส่ตัวเลขใน barcode · ระบบจะค้น Open Food Facts และจำเป็นของประจำเอง · ไม่ใช่ของสำเร็จรูป: packaged=false ช่องอื่นของสำเร็จรูปว่าง
- ingredients: ใส่เฉพาะเมื่อ ref ว่าง (ไม่มีเมนูนี้หรือเมนูใกล้เคียงในตารางอ้างอิง) → แตกเมนูเป็นวัตถุดิบจากรายการ "วัตถุดิบ" (ใช้รหัสวัตถุดิบดิบ) พร้อมกรัมของแต่ละอย่างในส่วนที่กินจริง (ผลรวมกรัม ≈ grams) · ผัด/ทอด/เจียว ต้องใส่น้ำมัน (${OIL_REF_.join(' หรือ ')}) ตามที่ซึมในส่วนที่กิน (ผัดผักทั่วไปราว 1 ช้อนชา = 5 ก. ต่อ 100 ก.) · มีรหัสวัตถุดิบไม่ครบ ใส่ [] · ห้ามใช้วัตถุดิบอื่นแทนของที่หารหัสไม่เจอ (เช่น ใช้เส้นใหญ่หรือซุปผงแทนน้ำราด = ผิด) · ของแห้ง/ผงใช้แค่ไม่กี่กรัม: ผงปรุงมาม่า 1 ซอง ~5 ก. แป้งมันในน้ำราด 1 ชาม ~15–20 ก. น้ำตาล ~5–10 ก. · เส้นกึ่งสำเร็จรูปคิดน้ำหนักแห้ง (1 ซอง 55–60 ก.) · น้ำราด/น้ำข้น = น้ำ + แป้งมัน/แป้งข้าวโพด + ซอส + น้ำตาล + น้ำมัน (น้ำไม่มีแคล ไม่ต้องใส่รหัส ผลรวมกรัม ingredients จึงน้อยกว่า grams ได้) · ระบบบวกแคลจากวัตถุดิบเอง
- kcal/protein/carb/fat: ยังต้องประมาณเองเสมอ (ใช้เมื่อ ref ว่าง) ตามขนาดจานไทยทั่วไป / สินค้า 7-Eleven ใช้ค่าตามฉลากที่รู้ · ห้ามปัดเป็น 0 ถ้ากินจริง · ระบบจะคิดใหม่จากตารางเองถ้ามี ref + grams
- meal: ดูคำว่า เช้า/เที่ยง/กลางวัน/บ่าย/เย็น/ดึก ไม่บอกให้เดาจากเวลา (ก่อน 10:30 เช้า, 10:30–14:30 กลางวัน, 17–21 เย็น, อื่น ๆ ของว่าง) · กาแฟ/ขนมระหว่างมื้อ = snack
- วันที่: "เมื่อวาน" = ${addDays_(today, -1)} · "เมื่อวานซืน" = ${addDays_(today, -2)} · ไม่บอก = ${today} · time ไม่รู้ใส่ ""
- น้ำ: 1 แก้ว = 250 มล. · ขวดเล็ก 600 · ขวดใหญ่ 1500 · กาแฟ/ชา/นม ให้จดเป็นอาหาร ไม่ใช่น้ำ
- ออกกำลัง: kcal = MET × น้ำหนัก ${ctx.target.weight} กก. × ชั่วโมง (เดินเร็ว 4.8, เดินชิล 3, ปั่นจักรยานเบา 4, ปั่นจักรยานกลาง 6, ปั่นจักรยานหนัก 8.5, ว่ายน้ำ 6, เวท 5, วิ่ง 8, งานไร่หนัก 5) · ถ้ามีกิจกรรมปั่นจักรยานพร้อม HR เฉลี่ย ให้ช่วยแปลเป็นโซน Karvonen HRR ของปั่น (Zone 2 = ${ctx.zone.bikeLo}–${ctx.zone.bikeHi} bpm เผาไขมันและถนอมเข่าดี) และดูสมดุลกับวันฝึกเวท
- น้ำหนัก: fat_pct ใส่ถ้าบอก ไม่งั้น null
- ท่าเวท/บอดี้เวทที่บอกเซ็ต/ครั้ง (เช่น "วิดพื้นครบ 4 เซ็ต", "สควอท 3x12 ดัมเบล 8") → kind "workout" 1 entry ต่อท่า, sets ตามจำนวนเซ็ต (ไม่บอกครั้ง ใช้ช่วงในแผน) · ชื่อท่าใช้ชื่อในแผนถ้าตรง: ${(ctx.planNames || []).join(', ') || '-'}
- คำถามเรื่องฝึก: ตอบจากอุปกรณ์/แผน/ประวัติฝึกด้านบน · เน้นท่าไม่กระแทกเข่า · เจ็บ/ปวดผิดปกติ → หยุดท่านั้น หาหมอ
- ask (ถามกลับ): ถ้าชนิดหรือขนาดของอาหารไม่ชัด และทำให้แคลต่างกันได้เกิน ~100 แคล (ผลไม้ ผัก ลูกชิ้น ของแคลน้อย ไม่ต้องถาม) (เช่น "ปลาทอด 4 ตัว" ไม่บอกชนิด/ขนาด, "หมูทอด" ไม่รู้ว่าติดมัน/แดดเดียว, "ขนม 1 ชิ้น", ชิ้น/ตัว/ลูกที่ไม่รู้ขนาด) → ยังจดตามที่น่าจะเป็นที่สุด conf "low" แล้วถาม 1 คำถามสั้น ๆ ในช่อง ask พร้อมตัวเลือก (เช่น "ปลาอะไรครับ ทู/สลิด/นิล · ตัวเล็กหรือใหญ่") · ถามเฉพาะรายการที่สำคัญที่สุดรายการเดียว · ชัดพอแล้ว/แค่ถาม/รูปเห็นชัด ask = "" · ห้ามถามซ้ำเรื่องที่ผู้ใช้เคยตอบในบทสนทนาก่อนหน้า
· ห้ามพิมพ์คำถามซ้ำใน reply (ใส่ในช่อง ask อย่างเดียว)
- ผู้ใช้ตอบคำถามกลับ (เช่น "ปลาสลิดตัวเล็ก") → replace_last = true และใส่ entries ครบทุกรายการของข้อความก่อน (รายการที่ไม่ได้แก้ คงชื่อ/ปริมาณ/มื้อ/วันที่เดิม) · รอบนี้ ask = ""
- replace_last = true ใช้เฉพาะเมื่อผู้ใช้แก้ของข้อความก่อนหน้าชัด ๆ · มื้อใหม่/อาหารคนละมื้อ/ส่งข้อความเดิมซ้ำ = false เสมอ (ข้อความเดิมซ้ำ entries = [])
- ผู้ใช้ทักว่าแคล/ส่วนประกอบของรายการที่จดแล้วผิด (เช่น "ไก่ทอดไม่มีไก่เลย") → ห้ามแก้ตัวหรือแต่งเหตุผลให้ตัวเลขเดิม · ดูส่วนประกอบจริงในบริบท ถ้าผิดให้ยอมรับตรง ๆ หนึ่งประโยค แล้วแก้: ถ้าเป็นรายการของข้อความล่าสุดที่มีรายการ ใช้ replace_last ใส่ entries ที่ถูก · ไม่ใช่ = บอกให้แตะรายการในไดอารี่แล้วแก้
- ถ้าผู้ใช้แก้รายการที่เพิ่งจด (เช่น "ไม่ใช่ 2 จาน 1 จาน", "ผิด ลบ") → replace_last = true แล้วใส่ entries ชุดใหม่ที่ถูกต้องทั้งหมดของข้อความนั้น (ลบทิ้งอย่างเดียว entries = [])
reply:
- ถ้าจด: ยืนยันสั้น ๆ ว่าจดอะไร + คำแนะนำ 1 ประโยคถ้ามีประโยชน์ · ห้ามบอกแคลของอาหารที่เพิ่งจด และห้ามบอกยอดกินรวมวันนี้/เหลือกินได้/โปรตีนขาด เป็นตัวเลข (ระบบต่อท้ายรายการพร้อมแคลที่คิดจากตาราง และยอดวันนี้ให้เอง)
- ตัวเลขยอดวันนี้ (กินแล้ว เหลือ โปรตีน) ใช้ตามข้อมูลด้านบนเท่านั้น ห้ามบวกลบเอง ห้ามเดา
- ถ้าถาม: ตอบตรงประเด็นจากข้อมูลจริง 2–6 บรรทัด แนะเมนูไทย/เซเว่นที่หาง่าย พร้อมแคลประมาณ
- ห้ามใช้ markdown ตาราง ใช้ขึ้นบรรทัดใหม่และ • ได้`;

  const parts = [{ text: prompt }].concat(pages.map(p => ({ inline_data: { mime_type: mime, data: p } })));
  tAi0 = Date.now();
  try {
    const txt = geminiCall_(parts, true);
    data = aiJson_(txt);
    if (Array.isArray(data)) data = data[0] || {};
  } catch (e) {
    if (photoIds) discardPhotos_(photoIds);
    throw e;
  }
  // ดึง Open Food Facts ก่อนเข้าล็อก (เว็บนอกช้า/503 ได้ ไม่ให้คำขออื่นต้องรอ)
  try { prefetchOff_(data.entries); } catch (e) {}
  }
  const tWrite0 = Date.now();

  return withLock_(() => {
    let replaced = 0;
    let logDel = [], setsDelMsg = '';
    // อ่านแชตใหม่ในล็อก: ระหว่างรอ Gemini อาจมีคำขอเดียวกันส่งซ้ำ (เน็ตสะดุด) และจดไปแล้ว → ไม่จดเบิ้ล
    const chatNow = rows_(SH_.CHAT).filter(c => c.role === 'user' && !isTrue_(c.undone));
    const latestU = chatNow[chatNow.length - 1];
    if (latestU && (!lastUser || latestU.msg_id !== lastUser.msg_id)) {
      if (String(latestU.text).trim() === text && !pages.length) {
        return { delta: true, sent: { msg_id: latestU.msg_id, entries: 0, dup: true }, chat: [], logAdd: [], logDel: [] };
      }
      // มีข้อความใหม่แทรกเข้ามา → "ข้อความล่าสุด" ที่ AI เห็นไม่ใช่ตัวล่าสุดแล้ว ห้ามแทนที่
      data.replace_last = false;
    }
    // กัน AI สั่งลบของข้อความก่อนผิด ๆ (3 พ.ย.: จดมื้อเย็น แล้วข้าวกลางวันหายไป) — ยอมแทนที่เฉพาะเมื่อ
    // ของใหม่เป็นชนิด/มื้อ/วันเดียวกับของเดิม หรือผู้ใช้สั่งลบชัด ๆ
    if (data.replace_last && lastUser) {
      const sig = e => [e.kind === 'workout' ? 'exercise' : e.kind, e.kind === 'food' ? (e.meal || '') : '', /^\d{4}-\d{2}-\d{2}$/.test(e.date || '') ? e.date : today].join('|');
      const oldSig = lastEntries.map(l => [l.kind, l.kind === 'food' ? l.meal : '', l.date].join('|'));
      const ne = data.entries || [];
      const ok = ne.length ? ne.some(e => oldSig.indexOf(sig(e)) >= 0) : /ลบ|ผิด|ยกเลิก|ไม่ได้กิน|ไม่ได้ทำ/.test(text);
      if (!ok) data.replace_last = false;
    }
    // สร้าง+ตรวจรายการใหม่ให้ครบก่อน แล้วค่อยลบของเดิม (เดิมลบก่อน ถ้าของใหม่ไม่ผ่านการตรวจ ข้อมูลหายทั้งก้อน)
    let entries = [];
    let dropped = 0;
    const plan = (settings_().plan || {}).days || [];
    const planEx = [].concat.apply([], plan.map(d => d.items || []));
    const wSets = [];
    (data.entries || []).filter(e => e.kind === 'workout').forEach(e => {
      const date = /^\d{4}-\d{2}-\d{2}$/.test(e.date || '') ? e.date : today;
      const pe = planEx.find(x => x.name === e.name);
      (e.sets || []).forEach((st, i) => wSets.push({ set_id: newId_('S'), date: date, session_id: msgId, day_idx: '', ex_id: pe ? pe.id : '',
        ex_name: String(e.name || '').slice(0, 80), set_no: i + 1, reps: num_(st.reps), kg: num_(st.kg), feel: '', msg_id: msgId, created_at: nowStr_() }));
      const min = Math.max(3, (e.sets || []).length * 3);
      entries.push(cleanLog_({ kind: 'exercise', date: date, time: date === today ? now : '18:00', name: 'เวท: ' + e.name, minutes: min,
        kcal: Math.round(5 * ctx.target.weight * min / 60), source: 'chat', msg_id: msgId, note: (e.sets || []).length + ' เซ็ต' }));
    });
    (data.entries || []).filter(e => e.kind !== 'workout').forEach(e => {
      try {
        const o = Object.assign({}, e, { source: 'chat', msg_id: msgId, photo_id: e.kind === 'food' ? photoIds : '' });
        o.time = entryTime_(o, text, today, now, data.replace_last ? lastEntries : null);
        if (o.kind === 'food') {
          // มี ref ในตาราง + grams → คิดสารอาหารจาก Thai FCD แทนตัวเลขที่ AI เดา · หมายเหตุบอกที่มาให้ผู้ใช้เห็น
          // ของสำเร็จรูป: ของประจำ > ฉลากจากรูป > บาร์โค้ด Open Food Facts > ค้นชื่อ Open Food Facts · ไม่เจอ = ไปทางตาราง/วัตถุดิบ/AI ต่อ
          let src = '', prod = null;
          if (o.packaged || o.product || o.barcode || (o.label && num_(o.label.kcal) > 0)) { try { const ps = packagedSource_(o); src = ps.src; prod = ps.save; } catch (err) { src = ''; } }
          if (!src) src = applyRef_(o);
          // ไม่มีในตาราง → บวกจากวัตถุดิบ Thai FCD
          let ing = null;
          const aiKcal = num_(o.kcal);
          if (/^AI ประมาณ/.test(src)) { ing = applyIngredients_(o); if (ing) src = ing.note; }
          // AI ไม่ได้แตก parts มา (เช่น ราดหน้ามาม่า 3 ธ.ค. แก้ส่วนประกอบไม่ได้) → ใช้วัตถุดิบแต่ละตัวเป็นส่วนประกอบ
          const aiParts = Array.isArray(o.parts) ? o.parts.filter(x => x && String(x.n || '').trim() && num_(x.k) > 0) : [];
          if (ing && aiParts.length < 2 && ing.parts.length >= 2) o.parts = ing.parts;
          else if (!ing && aiParts.length < 2 && /^เมนูประจำบ้าน/.test(src)) { try { const hp = houseParts_(o.ref, o.grams); if (hp.length >= 2) o.parts = hp; } catch (err) {} }
          // แตกส่วนประกอบเมนูจานเดียว (parts) ให้ยอดรวม kcal/protein/carb/fat ตรงกับผลรวมของ parts เสมอ
          reconcileParts_(o, !/^AI ประมาณ/.test(src));
          // มีรายการข้าวเปล่าแยกในมื้อเดียวกัน = นับข้าวแล้ว
          const riceApart = data.entries.some(x => x !== e && x.kind === 'food' && (x.meal || '') === (e.meal || '') && (x.date || today) === (e.date || today) && RICE_RE_.test(String(x.name || '').trim()));
          const noRice = !riceApart && riceMissing_(o, text);
          if (noRice) o.conf = 'low';
          const conf = { low: 'ปริมาณไม่แน่ใจ', mid: '', high: '' }[String(o.conf || '').toLowerCase()] || '';
          o.note = [noRice ? RICE_WARN_ : '', o.note, src, conf].filter(Boolean).join(' · ');   // คำเตือนอยู่หน้าสุด ไม่โดนตัดท้าย
          const clean = cleanLog_(o);   // ผ่านการตรวจก่อน แล้วค่อยจำเมนูบ้าน (กันเขียนชีตค้างถ้ารายการไม่ลง Log)
          // จำเป็นเมนูบ้านเฉพาะเมื่อเปิด AUTO_SAVE_HOUSE_ มั่นใจพอ (ไม่ใช่ low) และมีวัตถุดิบ ≥ 2 อย่าง
          if (AUTO_SAVE_HOUSE_ && ing && String(o.conf || '').toLowerCase() !== 'low' && o.ingredients.length >= 2) {
            let code = ''; try { code = saveHouse_(o.name, ing, aiKcal); } catch (err) {}   // จำเมนูบ้านไม่ได้ ไม่ทำให้รายการหลุด
            if (code) clean.note = String(clean.note + ` · บันทึกเป็นเมนูประจำบ้าน ${code}`).slice(0, 300);
          }
          // จำของสำเร็จรูปเป็นของประจำ หลังรายการผ่านการตรวจแล้วเท่านั้น
          if (prod) { let code = ''; try { code = saveProduct_(prod); } catch (err) {} if (code) clean.note = String(clean.note + ` · จำเป็นของประจำ ${code}`).slice(0, 300); }
          entries.push(clean);
          return;
        }
        entries.push(cleanLog_(o));
      } catch (err) { dropped++; }
    });
    // AI สั่งแทนที่ แต่ของใหม่ไม่ผ่านการตรวจเลยสักรายการ → เก็บของเดิมไว้ (ลบทิ้งอย่างเดียว = entries ว่างตั้งแต่ต้น ยังลบได้)
    let keptOld = false;
    if (data.replace_last && (data.entries || []).length && !entries.length) { data.replace_last = false; keptOld = true; }
    if (data.replace_last && lastUser) {
      // ตอบคำถามกลับแล้ว AI ส่งมาไม่ครบ (เช่น ส่งแค่ปลา) → แทนที่เฉพาะรายการชื่อใกล้กัน ที่เหลือเก็บไว้ (กันกับข้าวอื่นหาย)
      // ไม่ใช้ "ผิด" ตัดสิน: คนตอบคำถามกลับมักพิมพ์ "ผิด เป็นปลาสลิด" (ถ้าลบทั้งชุด กับข้าวอื่นหาย) · คำที่บอกว่าเหลือน้อยลงจริง = ลบทั้งชุดแบบเดิม
      // แถวรวม (ข้าวราดแกง) แตกเป็นรายการย่อยก่อนเทียบ: ตอบเรื่องปลา = แก้เฉพาะปลาในจานนั้น
      const olds = [];
      lastEntries.filter(l => l.kind === 'food').forEach(l => { const ps = partsOf_(l);
        if (ps.length) ps.forEach((p, i) => olds.push({ key: l.log_id + '#' + i, parent: l, part: p, name: p.n, note: p.s }));
        else olds.push({ key: l.log_id, name: l.name, note: l.note, log_id: l.log_id }); });
      const partial = entries.length && entries.length < olds.length + lastEntries.filter(l => l.kind !== 'food').length && entries.every(e => e.kind === 'food') &&
        !/ลบ|ยกเลิก|ไม่ได้กิน|ไม่ได้ทำ|แค่|อย่างเดียว|ไม่มี|ไม่เอา/.test(text);
      if (partial) {
        // จับคู่ 1 ต่อ 1 (รายการใหม่ 1 ตัวแทนของเดิมได้ตัวเดียว ตัวที่ชื่อใกล้สุด) · ชื่อสั้น < 3 ตัว ใช้ "มีคำอยู่ในกัน"
        const norm = s => String(s || '').toLowerCase().replace(/\s+/g, '');
        const sim1 = (a, b) => { const x = Object.keys(tri_(a)), y = tri_(b); return x.length ? x.filter(k => y[k]).length / x.length : 0; };
        const sim = (a, b) => { a = norm(a); b = norm(b); if (!a || !b) return 0;
          if (a.length < 3 || b.length < 3) return (a.indexOf(b) >= 0 || b.indexOf(a) >= 0) ? 1 : 0;
          return Math.max(sim1(a, b), sim1(b, a)); };
        const used = {}, hit = [], miss = [];
        entries.forEach(e => {
          let best = null, bestS = 0.34;
          olds.forEach(l => { if (used[l.key]) return; const s = sim(l.name, e.name); if (s >= bestS) { bestS = s; best = l; } });
          if (best) { used[best.key] = 1; hit.push(best); } else miss.push(e);
        });
        // ชื่อเปลี่ยนจนจับคู่ไม่ได้ (หมูทอด → หมูแดดเดียว) → แทนรายการ "ปริมาณไม่แน่ใจ" ที่เหลืออยู่ตัวเดียว (ตัวที่โค้ชถามกลับ)
        if (miss.length === 1) {
          const low = olds.filter(l => !used[l.key] && /ปริมาณไม่แน่ใจ/.test(l.note || ''));
          if (low.length === 1) { used[low[0].key] = 1; hit.push(low[0]); }
        }
        // ลบแถวเดิมที่โดนแทน · แถวรวมที่โดนแก้บางส่วน: ลบทั้งแถวแล้วใส่รายการย่อยที่ไม่ได้แก้กลับเข้าไป (รวมจานใหม่ด้านล่าง)
        const ids = {};
        hit.forEach(h => { if (h.parent) {
          if (ids[h.parent.log_id]) return; ids[h.parent.log_id] = 1; const P = h.parent;
          olds.filter(o => o.parent === P && !used[o.key]).forEach(o => entries.push(cleanLog_({ kind: 'food', date: P.date, time: P.time, meal: P.meal,
            name: o.part.n, qty: o.part.q, kcal: o.part.k, protein: o.part.p, carb: o.part.c, fat: o.part.f, note: o.part.s,
            source: 'chat', msg_id: msgId, photo_id: P.photo_id || '' })));
        } else ids[h.log_id] = 1; });
        replaced = Object.keys(ids).length ? deleteWhere_(SH_.LOG, l => !!ids[l.log_id]) : 0;
        if (replaced) logDel = Object.keys(ids);
      } else {
        logDel = lastEntries.map(l => l.log_id);
        replaced = deleteWhere_(SH_.LOG, l => l.msg_id === lastUser.msg_id);
        deleteWhere_(SH_.SETS, x => x.msg_id === lastUser.msg_id);
        setsDelMsg = lastUser.msg_id;
      }
    }
    // กันจดซ้ำ: เช็กก่อนและหลังรวมจาน (ชื่อเปลี่ยนหลังรวม) · รายการซ้ำส่งกลับให้หน้าเว็บขอยืนยัน · แถวที่กำลังถูกแทนไม่นับ
    const dupItems = [], gone = {};
    if (data.replace_last) logDel.forEach(id => gone[id] = 1);
    const dupBase = log.filter(l => !gone[l.log_id]), dupNow = Date.now();
    const notDup = e => { if (!isDupFood_(dupBase, e, dupNow)) return true; dupItems.push(e); return false; };
    entries = mergePlate_(entries.filter(notDup)).filter(notDup);   // ข้าว + กับข้าว ≥ 2 อย่างในมื้อเดียว → แถวเดียว "ข้าว + ชื่อกับข้าว"
    appendMany_(SH_.SETS, wSets.filter(x => x.reps > 0));
    appendMany_(SH_.LOG, entries);
    // ตัวเลขยอดวันนี้ ระบบคิดเอง (AI เคยบวกผิด: บอกเหลือ 153 ทั้งที่จริงเหลือ 703) — สูตรเดียวกับหัวแชตในแอป
    let reply = String(data.reply || 'จดแล้ว').trim();
    if (dupItems.length) reply += `\n\n⚠️ ยังไม่บันทึก (ซ้ำกับที่จดไว้): ${dupItems.map(e => e.name).join(', ')} · ถ้ากินจริงกด "บันทึกซ้ำ" ในแอป`;
    // รายการอาหารที่จด + แคลที่ระบบคิด + ที่มา (ตาราง/AI) — ตัวเลขชุดเดียวกับในไดอารี่
    const foods = entries.filter(e => e.kind === 'food');
    if (foods.length) reply += '\n\n' + foods.map(e => `• ${e.name}${e.qty ? ' ' + e.qty : ''} — ${Number(e.kcal).toLocaleString('en-US')} แคล (${!e.parts ? srcLabel_(e.note) : /^รวม \d+ รายการ/.test(e.note) ? 'แตะในไดอารี่ดูว่าคิดจากอะไร' : srcLabel_(e.note) + ' · แตะดูรายละเอียด'})` + (e.note.indexOf(RICE_WARN_) === 0 ? ' ' + RICE_WARN_ : '')).join('\n') +
      (foods.length > 1 ? `\nรวม ${foods.reduce((a, e) => a + Number(e.kcal || 0), 0).toLocaleString('en-US')} แคล` : '');
    // รายการที่ AI ส่งมาแต่ข้อมูลไม่ครบ/ผิดช่วง → บอกผู้ใช้ตรง ๆ ไม่ให้เข้าใจว่าจดแล้ว
    if (dropped) reply += `\n\n⚠️ มี ${dropped} รายการที่จดไม่ได้ (ข้อมูลไม่ครบหรือค่าผิดช่วง) ลองพิมพ์ใหม่ให้ชัดขึ้น หรือเพิ่มเองที่ปุ่ม +` + (keptOld ? ' (ยังเก็บรายการเดิมไว้ ไม่ได้แก้)' : '');
    if (entries.some(e => e.date === today && (e.kind === 'food' || e.kind === 'exercise')) || replaced) {
      const delSet = {}; logDel.forEach(id => delSet[id] = 1);
      const td2 = log.filter(l => l.date === today && !delSet[l.log_id]).concat(entries.filter(e => e.date === today));
      let kcal2 = 0, pro2 = 0, ex2 = 0;
      td2.forEach(l => {
        if (l.kind === 'food') { kcal2 += num_(l.kcal); pro2 += num_(l.protein); }
        else if (l.kind === 'exercise') ex2 += num_(l.kcal);
      });
      if (ctx.todaySteps !== '' && ctx.todaySteps != null) ex2 += stepKcal_(ctx.todaySteps, ctx.target.weight, td2);
      const eaten2 = Math.round(kcal2);
      const left2 = Math.round(ctx.target.kcal - kcal2 + ex2 * exEatback_(s));
      const pLeft2 = Math.max(0, Math.round(ctx.target.protein - pro2));
      reply += '\n\n📊 วันนี้กินแล้ว ' + eaten2.toLocaleString('en-US') + ' แคล · ' +
        (left2 >= 0 ? 'เหลือกินได้ ' + left2.toLocaleString('en-US') : 'เกินแล้ว ' + (-left2).toLocaleString('en-US')) + ' แคล · ' +
        (pLeft2 > 0 ? 'โปรตีนขาดอีก ' + pLeft2 + ' ก.' : 'โปรตีนครบแล้ว');
    }
    // ถามกลับเมื่อชนิด/ขนาดไม่ชัด (ต่อท้ายสุดให้เห็นชัด · ตอบมาแล้วระบบแก้รายการเดิมให้)
    const ask = String(data.ask || '').replace(/\s+/g, ' ').trim().slice(0, 200);
    // ถามเฉพาะเมื่อมีรายการที่ไม่แน่ใจจริง และไม่ใช่รอบที่ผู้ใช้กำลังตอบ/แก้ (กันถามต่อเป็นทอด ๆ)
    if (ask && foods.length && !data.replace_last && foods.some(e => /ปริมาณไม่แน่ใจ/.test(e.note || ''))) reply += '\n\n❓ ' + ask;
    const at = nowStr_();
    const chatRows = [
      { msg_id: msgId, at: at, role: 'user', text: text, photo_id: photoIds, log_ids: '', undone: '' },
      { msg_id: msgId + 'R', at: at, role: 'model', text: reply,
        photo_id: '', log_ids: entries.map(e => e.log_id).join(','), undone: replaced ? 'replaced:' + lastUser.msg_id : '' }
    ];
    appendMany_(SH_.CHAT, chatRows);
    return {
      delta: true,
      sent: { msg_id: msgId, entries: entries.length, model: fast ? 'fast' : geminiUsed_,
        ms: { prep: tAi0 - tStart, ai: fast ? 0 : tWrite0 - tAi0, write: Date.now() - tWrite0, total: Date.now() - tStart, tries: geminiTries_ } },
      chat: chatRows,
      logAdd: entries,
      logDel: logDel,
      pending: dupItems,
      setsAdd: wSets.filter(x => x.reps > 0),
      setsDelMsg: setsDelMsg
    };
  });
}

// ===== เช็กแผน 28 วัน — สูตรเดียวกับ stallCheck() ในหน้าเว็บ =====
function stallCheck_(log, tg, today) {
  const a0 = addDays_(today, -28), days = [];
  for (let i = 0; i < 28; i++) days.push(addDays_(a0, i));
  const need = { w: [0, 0, 0, 0], k: [0, 0, 0, 0] }, kc = [], pts = [], byW = {};
  log.filter(l => l.kind === 'weight' && numStr_(l.weight) > 0).sort((a, b) => (a.date + a.time) < (b.date + b.time) ? -1 : 1)
    .forEach(l => byW[l.date] = numStr_(l.weight));
  days.forEach((d, i) => {
    const n = Math.floor(i / 7);
    if (byW[d]) { need.w[n]++; pts.push({ x: i, y: byW[d] }); }
    const f = log.filter(l => l.date === d && l.kind === 'food'), meals = {};
    f.forEach(l => meals[l.meal || l.time] = 1);
    const kcal = f.reduce((a, l) => a + (numStr_(l.kcal) || 0), 0);
    if (f.length && Object.keys(meals).length >= 2 && kcal >= tg.kcal * 0.5) { kc.push(kcal); need.k[n]++; }
  });
  if (need.w.some(n => n < 4) || need.k.some(n => n < 5)) return { ok: false, need: need };
  const avg = a => a.reduce((x, y) => x + y, 0) / a.length;
  const mx = avg(pts.map(p => p.x)), my = avg(pts.map(p => p.y));
  const slope = pts.reduce((s, p) => s + (p.x - mx) * (p.y - my), 0) / pts.reduce((s, p) => s + (p.x - mx) * (p.x - mx), 0);
  const week = n => avg(pts.filter(p => Math.floor(p.x / 7) === n).map(p => p.y));
  const intake = avg(kc), real = Math.round(intake - slope * 7700), e = week(0), l = week(3), perWk = -slope * 7;
  return { ok: true, need: need, e: e, l: l, span: 28, intake: Math.round(intake), loss: e - l, real: real, diff: real - tg.tdee, perWk: perWk, stall: perWk < 0.15, cover: kc.length };
}
function stallLine_(s, c, tg, today) {
  if (!c.ok) return '';
  const head = `เช็กแผน 28 วัน: กินเฉลี่ย ${c.intake} แคล · ร่างกายใช้จริงราว ${c.real} (แอปคิด ${tg.tdee})`;
  if (Math.abs(c.diff) <= 150) return head + ' → ตรงตามแผน ไม่ต้องปรับเป้า';
  if (c.diff < 0 && c.intake < tg.floor) return head + ` → กินต่ำกว่าขั้นต่ำปลอดภัย ${tg.floor} แคล ห้ามเสนอลดเป้า ให้กินถึงขั้นต่ำ`;
  const at = String(s.tdee_adj_at || ''), cool = /^\d{4}-\d{2}-\d{2}$/.test(at) && today < addDays_(at, 28);
  return head + (cool ? ` → เพิ่งปรับเป้า ${at} รอครบ 28 วันก่อนปรับใหม่` : ` → ในแท็บสรุปมีปุ่มปรับ ${c.diff < 0 ? '−' : '+'}100 (ให้ผู้ใช้กดเอง ห้ามเสนอเลขเป้าอื่น)`);
}

// ===== เวลากิน: ข้อความไม่ได้ระบุเวลา = ไม่เชื่อเวลาที่ AI เติมเอง =====
const MEAL_TIME_ = { breakfast: '08:00', lunch: '12:00', dinner: '18:30', snack: '15:00' };
const NUM_TH_ = '(\\d{1,2}|หนึ่ง|สอง|สาม|สี่|ห้า|หก|เจ็ด|แปด|เก้า|สิบ|สิบเอ็ด|สิบสอง)';
const TIME_SAID_RE_ = new RegExp([
  '\\d{1,2}:\\d{2}', '\\d{1,2}\\.\\d{2}\\s*(น\\.|นาฬิกา)', 'ตอน\\s*\\d{1,2}\\.\\d{2}', '\\d\\s*น\\.',
  NUM_TH_ + '\\s*(โมง|ทุ่ม|นาฬิกา)', 'ตี\\s*' + NUM_TH_, 'บ่าย\\s*(โมง|' + NUM_TH_ + ')', 'ทุ่ม\\s*(ครึ่ง|นึง)',
  'เที่ยง\\s*(ตรง|คืน|ครึ่ง)', '(ชั่วโมง|ชม\\.?|นาที)\\s*(ก่อน|ที่แล้ว|ที่ผ่านมา)'
].join('|'));
// วันอื่น → เวลาตามมื้อ · วันนี้แต่คนละมื้อกับตอนนี้และเวลาตามมื้อผ่านไปแล้ว → เวลาตามมื้อ · นอกนั้นเวลาตอนนี้ (ไม่เป็นอนาคต)
// ข้อความแก้รายการเดิมของวันเดียวกัน → คงเวลาเดิม
function entryTime_(o, text, today, now, olds) {
  const date = o.date || today, byMeal = MEAL_TIME_[o.meal];
  if (o.time && TIME_SAID_RE_.test(String(text || ''))) return o.time;
  const same = (olds || []).filter(l => l.date === date && l.kind === o.kind && l.time);
  const old = same.filter(l => l.meal === o.meal)[0] || same[0];
  if (old) return old.time;
  if (date !== today) return byMeal || '12:00';
  if (byMeal && o.meal !== mealOf_(now) && byMeal < now) return byMeal;
  return now;
}

// ===== รวมจาน: ข้าว 1 อย่าง + กับข้าว ≥ 2 อย่าง ในมื้อ/วันเดียวกัน → แถวเดียว "ข้าว + ชื่อกับข้าว" =====
// ค่าแต่ละอย่างเก็บใน parts (แตะแถวในไดอารี่ดูว่าคิดจากอะไร) · ไม่รวม: เครื่องดื่ม ของสำเร็จรูป/ฉลาก ของแยกชิ้น/ไม้ ผลไม้ ขนม แถวที่รวมอยู่แล้ว
const RICE_RE_ = /^ข้าว(\s*(สวย|เหนียว|กล้อง|ไรซ์เบอ(ร์)?รี่|หอมมะลิ|ขาว|เจ้า))?(\s*(หุง)?สุก|\s*นึ่ง)?$/;   // ข้าวเปล่าเท่านั้น (ข้าวเหนียวมะม่วง ≠)
const PLATE_RE_ = /^(ข้าวราดแกง$|ข้าว \+ )/;   // ชื่อแถวรวม (ข้าวราดแกง และ "ข้าว + กับ N อย่าง" = ชื่อเดิม)
// ของที่กินแยกจากจานข้าว: หน่วยเป็นไม้/ภาชนะ · ปิ้งเสียบไม้ · ขนม/ของหวาน · ผลไม้ (ที่ไม่ได้เอาไปทำกับข้าว) · เครื่องดื่ม
const APART_QTY_RE_ = /ไม้|ซอง|ห่อ|ถุง|กล่อง|แก้ว|ขวด|กระป๋อง/;
const APART_NAME_RE_ = /ปิ้ง|เสียบไม้|สะเต๊ะ|^(ขนม(?!จีน)|เค้ก|คุกกี้|ไอศกรีม|ไอติม|ช็อกโกแลต|โดนัท|บัวลอย|ลอดช่อง|พุดดิ้ง|วุ้น(?!เส้น)|ทองหยิบ|ทองหยอด|ฝอยทอง|ของหวาน|เฉาก๊วย|น้ำแข็งไส|เต้าส่วน|สังขยา|ลูกอม|ป๊อปคอร์น|มันฝรั่งทอดกรอบ|กล้วยบวชชี|ข้าวเหนียวมะม่วง|ผลไม้|อเมริกาโน|ลาเต้|คาปู|เอสเปรสโซ|มอคค่า|โค้ก|เป๊ปซี่|สมูทตี้)/;
const FRUIT_RE_ = /^(กล้วย|ส้ม(?!ตำ)|มะม่วง|แตงโม|สับปะรด|ฝรั่ง|แอปเปิ้?ล|องุ่น|มะละกอสุก|ลำไย|เงาะ|มังคุด|ทุเรียน|ลิ้นจี่|แก้วมังกร|สตรอว์?เบอร์รี|แคนตาลูป|ชมพู่|ลองกอง)(?!.*(ผัด|แกง|ต้ม|ยำ|ตำ|ทอด))/;
const DRINK_RE_ = /^(กาแฟ|ชา|นม|น้ำ(?!พริก|ตก|จิ้ม)|โกโก้|โอวัลติน|ไมโล|โยเกิร์ต|เบียร์|โซดา|เครื่องดื่ม)/;
function partsOf_(l) {
  if (!l || !l.parts) return [];
  try { const a = JSON.parse(l.parts); return Array.isArray(a) ? a : []; } catch (e) { return []; }
}
// กรัมจากปริมาณ ("15 ก." / "1 ช้อนโต๊ะ (15 ก.)") · ไม่มีกรัม หรือเป็นกรัมต่อชิ้น/คูณจำนวน = 0 (ไม่รู้)
function partGrams_(q) {
  q = String(q || '').replace(/(\d),(?=\d{3})/g, '$1');
  if (/ละ|ต่อ|[x×*]\s*\d|\d\s*[x×*]|(ก\.|กรัม|g)\s*\//i.test(q)) return 0;
  const m = q.match(/(\d+(?:\.\d+)?)\s*(?:ก\.|กรัม|g(?![a-z]))/i);
  return m ? Number(m[1]) : 0;
}
// เพดานตามน้ำหนัก: p+c+f ของแต่ละส่วนไม่เกินกรัมของส่วนนั้น และแคลไม่เกิน 9 ต่อกรัม (น้ำมัน 15 ก. ห้ามมีไขมัน 15.8 ก.)
// ส่วนเกินย้ายไปส่วนอื่นที่ยังมีที่ว่าง (ตัวที่มีสารนั้นมากสุดก่อน) ยอดรวมจึงคงเดิม · ไม่มีที่ว่างเลย = ตัดทิ้ง
function capParts_(ps) {
  const r1 = v => Math.round(v * 10) / 10, dn = v => Math.floor(v * 10 + 1e-6) / 10;
  const gs = ps.map(x => partGrams_(x.q)), M = ['p', 'c', 'f'], spill = { p: 0, c: 0, f: 0 };
  const macro = x => x.p + x.c + x.f;
  const give = (key, left, room, round) => {
    ps.map((x, i) => i).sort((a, b) => ps[b][key] - ps[a][key]).forEach(i => {
      const d = Math.min(left, round(Math.max(0, room(i))));
      if (d > 0) { ps[i][key] = r1(ps[i][key] + d); left = r1(left - d); }
    });
  };
  ps.forEach((x, i) => {
    const t = macro(x); if (!gs[i] || t <= gs[i] + 1e-6) return;
    M.forEach(m => { const v = dn(x[m] * gs[i] / t); spill[m] = r1(spill[m] + x[m] - v); x[m] = v; });
  });
  M.forEach(m => give(m, spill[m], i => gs[i] ? gs[i] - macro(ps[i]) : Infinity, dn));
  let over = 0;
  ps.forEach((x, i) => { const mx = Math.floor(gs[i] * 9); if (gs[i] && x.k > mx) { over += x.k - mx; x.k = mx; } });
  give('k', over, i => gs[i] ? gs[i] * 9 - ps[i].k : Infinity, Math.floor);
}
// ปรับส่วนประกอบ (parts) ของเมนูจานเดียวให้ยอดรวม kcal/protein/carb/fat ของรายการหลักเท่ากับผลรวมของ parts เสมอ
function reconcileParts_(o, authoritative) {
  if (!o || !Array.isArray(o.parts)) { if (o) o.parts = ''; return; }
  const r1 = v => Math.max(0, Math.round(num_(v) * 10) / 10);
  const ps = o.parts.filter(p => p && String(p.n || '').trim()).slice(0, 15).map(p => ({
    n: String(p.n).trim().slice(0, 80), q: String(p.q || '').trim().slice(0, 40),
    k: Math.max(0, Math.round(num_(p.k))), p: r1(p.p), c: r1(p.c), f: r1(p.f),
    s: String(p.s || '').trim().slice(0, 200)
  }));
  const sum = key => ps.reduce((a, x) => a + num_(x[key]), 0);
  const sk = sum('k');
  if (ps.length < 2 || !(sk > 0)) { o.parts = ''; return; }
  const ref = num_(o.kcal);
  if (ref > 0 && (authoritative || sk / ref > 1.15 || ref / sk > 1.15)) {
    // ยอดจากตาราง Thai FCD / ฉลาก / เมนูบ้าน หรือค่า AI ที่ parts รวมต่างเกิน 15% (เช่น บวกน้ำมันซ้ำ) → สเกลแต่ละส่วนเข้าหายอดรายการ
    const rk = num_(o.kcal) / sk;
    const sp = sum('p'), sc = sum('c'), sf = sum('f');
    const rp = sp > 0 && num_(o.protein) > 0 ? num_(o.protein) / sp : rk;
    const rc = sc > 0 && num_(o.carb) > 0 ? num_(o.carb) / sc : rk;
    const rf = sf > 0 && num_(o.fat) > 0 ? num_(o.fat) / sf : rk;
    ps.forEach(x => {
      x.k = Math.max(0, Math.round(x.k * rk));
      x.p = r1(x.p * rp); x.c = r1(x.c * rc); x.f = r1(x.f * rf);
    });
    capParts_(ps);
  }
  o.kcal = Math.round(sum('k'));
  o.protein = r1(sum('p'));
  o.carb = r1(sum('c'));
  o.fat = r1(sum('f'));
  o.parts = ps;
}
// ชื่อแถวรวม: กับข้าว 3 ชื่อแรก · ยาวเกินช่องชื่อ (120) = ลดจำนวนชื่อลง ไม่ตัดกลางคำ
function plateName_(names) {
  for (let n = Math.min(3, names.length); n > 0; n--) {
    const s = 'ข้าว + ' + names.slice(0, n).join(', ') + (names.length > n ? ' และอีก ' + (names.length - n) + ' อย่าง' : '');
    if (s.length <= 120) return s;
  }
  return 'ข้าว + กับ ' + names.length + ' อย่าง';
}
function mergePlate_(entries) {
  const groups = {};
  entries.forEach(e => {
    if (e.kind !== 'food' || PLATE_RE_.test(String(e.name || '').trim()) || /^รวม \d+ รายการ/.test(e.note || '') || DRINK_RE_.test(String(e.name || '')) || /ฉลากโภชนาการ|Open Food Facts|ของประจำ/.test(e.note || '')) return;
    const nm = String(e.name || '').trim();
    if (!RICE_RE_.test(nm) && (APART_QTY_RE_.test(String(e.qty || '')) || APART_NAME_RE_.test(nm) || FRUIT_RE_.test(nm))) return;
    const g = e.date + '|' + e.meal; (groups[g] = groups[g] || []).push(e);
  });
  const merged = {};
  Object.keys(groups).forEach(g => {
    const list = groups[g], rice = list.filter(e => RICE_RE_.test(String(e.name || '').trim()));
    if (rice.length !== 1 || list.length < 3) return;
    const r = rice[0], items = [r].concat(list.filter(e => e !== r));
    const sum = k => Math.round(items.reduce((a, e) => a + num_(e[k]), 0) * 10) / 10;
    const low = items.some(e => /ปริมาณไม่แน่ใจ/.test(e.note || ''));
    const m = cleanLog_(Object.assign({}, r, { name: plateName_(items.slice(1).map(e => String(e.name || '').trim())), qty: '1 จาน',
      kcal: Math.round(sum('kcal')), protein: sum('protein'), carb: sum('carb'), fat: sum('fat'),
      note: ['รวม ' + items.length + ' รายการ', low ? 'ปริมาณไม่แน่ใจ' : ''].filter(Boolean).join(' · '),
      parts: items.map(e => ({ n: e.name, q: e.qty, k: e.kcal, p: e.protein, c: e.carb, f: e.fat, s: e.note })) }));
    items.forEach(e => merged[e.log_id] = m);
  });
  const out = [], seen = {};
  entries.forEach(e => { const m = merged[e.log_id]; if (!m) out.push(e); else if (!seen[m.log_id]) { seen[m.log_id] = 1; out.push(m); } });
  return out;
}

// ===== ทางลัดจดอาหาร: ชื่อตรงทั้งชื่อ + รู้ปริมาณแน่ → ไม่ต้องถาม AI (ไม่แน่ใจ = null) =====
// หลายเมนู · แบ่งกันกิน · คำถาม · แก้/ลบ · ระบุวันเวลา · น้ำเปล่า · ออกกำลัง/น้ำหนัก
const FAST_NO_RE_ = /[\n+,，&?？]|และ|กับ|กินกัน|แบ่ง|ครึ่ง|แก้(?!ว)|ลบ|ผิด|ไม่ใช่|ไม่ได้|ไม่เอา|ยกเลิก|เปลี่ยน|มั้ย|ไหม|หรือ|อะไร|เท่าไ|กี่|ยังไง|อย่างไร|เมื่อ|พรุ่งนี้|วันก่อน|วันที่|วัน(จันทร์|อังคาร|พุธ|พฤหัส|ศุกร์|เสาร์|อาทิตย์)|โมง|ทุ่ม|ตี\s*\d|บ่าย|เที่ยงคืน|\d{1,2}:\d{2}|\d\s*น\.|น้ำเปล่า|น้ำดื่ม|น้ำแร่|^(ดื่ม)?\s*น้ำ(\s|\d|$)|ออกกำลัง|วิ่ง|เดิน|เวท|ปั่นจักรยาน|ว่ายน้ำ|น้ำหนัก|รอบเอว/;
function fastNorm_(s) { return String(s || '').toLowerCase().replace(/[\s\u200b]+/g, ''); }
// ชั้นการจับคู่: ของประจำ > เมนูบ้าน > ตาราง · ชั้นเดียวกันตรงเกิน 1 รายการ หรือเป็นของดิบ = null
function fastMatch_(name) {
  const n = fastNorm_(name);
  if (!n) return null;
  const refNames = r => [r.th].concat(String(r.alias || '').split('|'));
  const tiers = [
    { type: 'product', list: products_().list, names: p => [p.name].concat(p.brand ? [p.brand + p.name, p.name + p.brand] : []) },
    { type: 'home', list: foodRef_().list.filter(r => r.group === 'HOME'), names: refNames },
    { type: 'ref', list: foodRef_().list.filter(r => r.group !== 'HOME'), names: refNames }
  ];
  for (const t of tiers) {
    const hit = t.list.filter(x => t.names(x).some(v => fastNorm_(v) === n));
    if (!hit.length) continue;
    if (hit.length > 1 || (t.type === 'ref' && /ดิบ|,\s*สด\s*(,|\(|$)/.test(String(hit[0].th)))) return null;
    return { type: t.type, item: hit[0] };
  }
  return null;
}
// กรัมต่อ 1 หน่วยตวงที่ระบุชื่ออาหารนี้ (วงเล็บในชื่อหน่วย หรือช่อง applies) · ต้องตรงอันเดียว ไม่งั้น 0
function fastUnit_(unit, food) {
  const f = fastNorm_(food);
  const hit = foodUnitsResolved_().filter(u => {
    const nm = String(u.unit);
    if (!(u.grams > 0) || fastNorm_(nm.replace(/\(.*?\)/g, '').replace(/^\s*1(?!\d)/, '')) !== fastNorm_(unit)) return false;
    const par = nm.match(/\(([^)]*)\)/);
    return (par ? par[1] : String(u.applies || '')).split(/[,;\/|\s]+/).map(fastNorm_).some(k => k.length > 1 && f.indexOf(k) >= 0);
  });
  return hit.length === 1 ? hit[0].grams : 0;
}
// "[กิน/ดื่ม] ชื่อ [จำนวน หน่วย] [มื้อ…]" ต้องอ่านได้ครบทุกคำ → entry รูปเดียวกับคำตอบ AI หรือ null
function fastFood_(text, chat) {
  const raw = String(text || '').trim().replace(/[๐-๙]/g, d => String(d.charCodeAt(0) - 0x0E50));
  if (!raw || raw.length > 80 || FAST_NO_RE_.test(raw)) return null;
  const last = (chat || []).filter(c => c.role === 'model' && !isTrue_(c.undone)).pop();
  if (last && /(^|\n)❓/.test(String(last.text))) return null;   // ผู้ใช้อาจกำลังตอบคำถามโค้ช
  let s = raw.replace(/^(กิน|ดื่ม)\s*/, ''), meal = '';
  const mm = s.match(/\s*มื้อ(เช้า|เที่ยง|กลางวัน|เย็น)$/);
  if (mm) { meal = { 'เช้า': 'breakfast', 'เที่ยง': 'lunch', 'กลางวัน': 'lunch', 'เย็น': 'dinner' }[mm[1]]; s = s.slice(0, mm.index); }
  let name = s.trim(), n = null, unit = '', hit = fastMatch_(name);
  if (!hit) {
    const m = s.match(/^(.*?)\s*(\d+(?:\.\d+)?)\s*([^\d\s][^\d]*)$/);
    if (!m) return null;
    name = m[1].trim(); n = Number(m[2]); unit = m[3].trim(); hit = fastMatch_(name);
    if (!hit || !(n > 0)) return null;
  }
  const it = hit.item, byGram = /^(ก\.?|กรัม|g\.?)$/i.test(unit), household = n === null || byGram ? 0 : fastUnit_(unit, name) * n;
  const e = { kind: 'food', name: name };
  if (meal) e.meal = meal;
  let grams = byGram ? n : household;
  if (hit.type === 'product') {
    const per100 = it.per === '100g', sg = num_(it.serving_g);
    let sv = null;
    if (n === null || /^(หน่วยบริโภค|หน่วย|แก้ว|ขวด|กระป๋อง|กล่อง|ซอง|ห่อ|ถุง|ถ้วย|กระปุก)$/.test(unit)) { sv = n || 1; grams = per100 ? sg * sv : 0; }
    else if (!grams) return null;
    else if (sg > 0) sv = grams / sg;
    if (per100 ? !(grams > 0) : !(sv > 0)) return null;
    // applyProduct_ อ่านจำนวนหน่วยบริโภคได้ทศนิยมตำแหน่งเดียว
    if (sv !== null && (sv > 20 || (!per100 && Math.abs(sv * 10 - Math.round(sv * 10)) > 1e-6))) return null;
    e.product = it.code;
    if (sv !== null) e.servings = Math.round(sv * 10) / 10;
  } else {
    if (hit.type === 'home' && !grams && (n === null || /^(จาน|ชาม|ที่)$/.test(unit))) grams = houseGrams_(it) * (n || 1);
    if (!(grams > 0)) return null;
    e.ref = it.code;
  }
  if (grams > 3000) return null;
  if (grams > 0) e.grams = Math.round(grams * 10) / 10;
  if (byGram) e.qty = n + ' ก.';
  else e.qty = (n === null ? (hit.type === 'home' ? '1 จาน' : '1 หน่วยบริโภค') : n + ' ' + unit) + (e.grams && (e.ref || it.per === '100g') ? ` (${e.grams} ก.)` : '');
  // ลองคิดกับสำเนาก่อน: คิดจากของประจำ/ตารางไม่ได้ = ให้ AI ทำ
  const probe = Object.assign({}, e);
  if (e.product ? !applyProduct_(probe, it) : /^AI ประมาณ/.test(applyRef_(probe))) return null;
  return e;
}

// ข้อความจดอาหารล้วน (ใช้ตัดบริบทฝึก/นอนออกจากพรอมต์) · ไม่แน่ใจ = false
function foodOnly_(text) {
  const t = String(text || '');
  return /(^|\s)(กิน|ดื่ม)|มื้อ|\d\s*(จาน|ชาม|ถ้วย|แก้ว|ฟอง|ชิ้น|ไม้|ทัพพี|ช้อน|กล่อง|ถุง|ซอง|ห่อ|ขวด|กระป๋อง|ลูก|กรัม|ก\.)/.test(t) &&
    !/[?？]|มั้ย|ไหม|อะไร|เท่าไ|กี่|ยังไง|อย่างไร|หรือ|ดีป่ะ|ควร|แนะนำ|ช่วย|สรุป|คำคม|ฝึก|เวท|เซ็ต|ท่า|แผน|ออกกำลัง|วิ่ง|เดิน|ก้าว|นอน|หลับ|ตื่น|น้ำหนัก|รอบเอว|กก\.|โล|เจ็บ|ปวด|เหนื่อย|เพลีย|ป่วย|ไข้|เวียน|หิว/.test(t);
}

// ปุ่ม "ยกเลิก" ในการ์ดแชต → ลบรายการที่จดจากข้อความนั้น
function coachUndo(msgId) {
  return withLock_(() => {
    msgId = String(msgId || '').replace(/R$/, '');
    const n = deleteWhere_(SH_.LOG, l => l.msg_id === msgId);
    deleteWhere_(SH_.SETS, x => x.msg_id === msgId);
    const sh = sheet_(SH_.CHAT);
    const r = findRow_(sh, msgId + 'R');
    if (r > 0) {
      const head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
      sh.getRange(r, head.indexOf('undone') + 1).setValue('TRUE');
    }
    const all = getAll();
    all.undone = n;
    return all;
  });
}

function clearChat() {
  return withLock_(() => {
    const sh = sheet_(SH_.CHAT);
    if (sh.getLastRow() > 1) sh.deleteRows(2, sh.getLastRow() - 1);
    return getAll();
  });
}

// การ์ดคำแนะนำวันละครั้ง (สร้างครั้งแรกของวัน แคชในชีต Tips)
function getTip(force, quote) {
  const today = today_();
  const have = rows_(SH_.TIP).filter(t => t.date === today).pop();
  if (have && !force) return have.text;
  const s = settings_();
  const ctx = coachContext_(s, rows_(SH_.LOG), today, quote);
  const ate = ctx.eaten > 0, now = Utilities.formatDate(new Date(), 'Asia/Bangkok', 'HH:mm');
  const sunday = new Date(today + 'T12:00:00+07:00').getDay() === 0 && !ate;  // จดวันนี้แล้ว = พูดเรื่องวันนี้ก่อนสรุปสัปดาห์
  const todayRule = !ate ? '' : `
ตอนนี้ ${now} น. ผู้ใช้จดอาหารวันนี้แล้ว → head/body ต้องพูดเรื่องวันนี้ก่อน ใช้ตัวเลขจากบรรทัด "วันนี้กินแล้ว" เท่านั้น บอกมื้อถัดไป (ดูจากเวลาตอนนี้) เป็นเมนูไทยที่สั่งได้จริง:
- แคลเกินแล้ว + โปรตีนยังขาด ≥ 15 ก. → head บอกตรง ๆ ว่าเกินกี่แคล (ไม่ดุ) · body = มื้อถัดไปกินแค่โปรตีนไม่ติดมัน + ผัก ราว 300 แคล ได้โปรตีนกี่กรัม (เช่น อกไก่ย่าง 200 ก. ≈ 45 ก. / ปลานึ่งมะนาว / ไข่ต้ม / ต้มจืดเต้าหู้หมูสับ) งดข้าว ของทอด ของหวาน · ห้ามบอกให้อดมื้อ ห้ามให้ชดเชยด้วยการอดพรุ่งนี้ · หลัง 21:00 = งดกินเพิ่ม ถ้าหิวจริงไข่ต้ม/นมจืด
- แคลเกินแล้ว + โปรตีนครบ → งดกินเพิ่ม ถ้าหิวผักลวก/น้ำเปล่า · บอกว่าเกินเท่านี้ ≈ ไขมันกี่ กก. (แคล ÷ 7,700) วันเดียวไม่พังแผน
- เหลือกินได้ < 200 → มื้อถัดไปเบา ๆ เน้นโปรตีน
- ยังเหลือเยอะ → เติมโปรตีนที่ขาดให้ครบ`;
  const prompt = `คุณคือ "โค้ชลดพุง" เขียนการ์ดโค้ชประจำวันนี้ (${today})${sunday ? ' — วันนี้วันอาทิตย์: ทำเป็น "สรุปสัปดาห์" head = ผลสัปดาห์นี้ (น้ำหนักเฉลี่ยเปลี่ยนเท่าไร/วันที่คุมได้/ฝึกกี่ครั้ง) body = 1–2 เป้าสัปดาห์หน้า' : ''} ให้${whoTh_(s)}ที่กำลังลดน้ำหนัก ภาษาไทย ตอบ JSON อย่างเดียว:${kbRule_(s)}${pcosRule_(s)}${ttcRule_(s)}
{"head":"หัวข้อ 1 ประโยค ไม่เกิน 55 ตัวอักษร","body":"คำแนะนำ 1–2 ประโยค ไม่เกิน 170 ตัวอักษร"}
head = เรื่องที่สำคัญหรือน่าดีใจที่สุดจากข้อมูลจริง (เช่น น้ำหนักลงกี่ กก., จดครบกี่วัน, โปรตีนถึงเป้า) ให้มีกำลังใจ ใส่อีโมจิได้ 1 ตัวท้าย
body = 1 อย่างที่ทำได้วันนี้ เจาะจง (เมนูไทย/เซเว่นที่เหมาะ, เดินหลังมื้อ, เติมโปรตีนกี่กรัม) ถ้าเมื่อวานเกินเป้าบอกตรง ๆ แบบไม่ดุ · ถ้าเมื่อวาน "จดไม่ครบ" ห้ามบอกว่ากินน้อย ให้ชวนจดทุกมื้อแทน
เน้นของผู้ใช้: ${s.focus || '-'} · สไตล์ ตรง มีเหตุผล ไม่อวยเกิน ไม่ใช้ markdown ไม่ขึ้นต้นด้วยคำทักทาย
ถ้ามี "คำคมวันนี้" ในข้อมูล: คำคมแสดงอยู่ในการ์ดเดียวกันแล้ว ห้ามยกคำคมซ้ำใน head/body และ body ต้องไม่ขัดกับบรรทัด "วันนี้" ของคำคม${todayRule}
${ctx.text}`;
  let text;
  try {
    const d = aiJson_(geminiCall_([{ text: prompt }], true));
    text = JSON.stringify({ head: String(d.head || '').replace(/\*\*/g, '').trim(), body: String(d.body || '').replace(/\*\*/g, '').trim() });
  } catch (e) {
    if (/Gemini/.test(String(e.message))) throw e;
    text = JSON.stringify({ head: '', body: 'วันนี้จดทุกมื้อให้ครบ แล้วเติมโปรตีนให้ถึงเป้า' });
  }
  withLock_(() => {
    deleteWhere_(SH_.TIP, t => t.date === today || String(t.date) < addDays_(today, -60));
    appendMany_(SH_.TIP, [{ date: today, text: text, created_at: nowStr_() }]);
  });
  return text;
}

function discardPhotos_(ids) {
  String(ids || '').split(',').map(x => x.trim()).filter(Boolean).forEach(id => {
    try { DriveApp.getFileById(id).setTrashed(true); } catch (e) {}
  });
}

// รูปอาหาร → base64 (ย่อแล้วตอนส่ง)
// เปิดได้เฉพาะไฟล์ที่แอปบันทึกไว้ในชีต (รูปอาหาร Log/Chat.photo_id · รูปหุ่น BodyPhotos.file_id)
// กันใช้รหัสแอปเปิดไฟล์อื่นใน Drive ของเจ้าของ (สคริปต์มีสิทธิ์ Drive ทั้งบัญชี)
function photoIdKnown_(fid) {
  if (!/^[\w-]{10,200}$/.test(fid)) return false;
  const has = list => list.some(v => String(v || '').split(',').map(x => x.trim()).indexOf(fid) >= 0);
  if (has(rows_(SH_.BODY).map(p => p.file_id))) return true;
  if (has(rows_(SH_.LOG).map(l => l.photo_id))) return true;
  return has(rows_(SH_.CHAT).map(c => c.photo_id));
}
function getPhoto(id, page) {
  const fid = String(id || '').split(',')[Number(page) || 0];
  const clean = String(fid || '').trim();
  if (!photoIdKnown_(clean)) throw new Error('ไม่พบรูปนี้ในบันทึก');
  const f = DriveApp.getFileById(clean);
  const b = f.getBlob();
  return { mime: b.getContentType(), b64: Utilities.base64Encode(b.getBytes()) };
}

// กฎน้ำหนักเส้นแห้ง/น้ำซุป/ช่วงแคล ใช้ทั้งพรอมต์โค้ชและปุ่มประมาณ
const DRY_RULES_ = `- เส้นแห้ง: ใช้รหัสที่มี "(ของแห้ง)" ต้องใส่น้ำหนักแห้ง (วุ้นเส้นแห้ง 30–50 ก. · บะหมี่/เส้นหมี่แห้ง 50–60 ก.) ห้ามใส่น้ำหนักตอนต้มสุก
- น้ำซุปแยก: เมนูแห้งที่มีน้ำซุปแยก (เช่น บะหมี่แห้ง+น้ำซุป ข้าวมันไก่+น้ำซุป) ห้ามรวมน้ำหนักน้ำซุปใน grams ของอาหารแห้ง (น้ำซุปใส 1 ถ้วย ≈ 15–30 แคล)
- ช่วงแคลอ้างอิง 1 จาน/ชามปกติ: ก๋วยเตี๋ยว/สุกี้น้ำ 300–450 · บะหมี่แห้ง/ก๋วยเตี๋ยวแห้ง 380–520 · ข้าวราดผัด/ทอด 450–600 (พิเศษ/หมูกรอบ/เพิ่มไข่ บวกตามจริง)`;

// ปุ่ม "ให้ AI ประมาณ" ในฟอร์มเพิ่มอาหาร → คืนแคล + สารอาหาร (ไม่บันทึก)
function estimateFood(name, qty) {
  name = String(name || '').trim().slice(0, 200); qty = String(qty || '').trim().slice(0, 60);
  if (!name) throw new Error('ใส่ชื่ออาหารก่อน');
  const refLines = refPromptLines_(refCandidates_(name, 30)), unitLines = unitPromptLines_(), ingLines = refPromptLines_(ingredientCandidates_(name, 40));
  const prompt = `ประมาณพลังงานและสารอาหารของอาหารนี้ ตามขนาดที่คนไทยกินทั่วไป (ร้านอาหารไทย/ร้านตามสั่ง/7-Eleven ใช้ค่าตามฉลากที่รู้)
อาหาร: ${name}
ปริมาณ: ${qty || '1 ที่ (ขนาดปกติ)'}
ตารางอ้างอิง (Thai FCD ต่อ 100 ก.):
${refLines.join('\n') || '-'}
หน่วยตวง: ${unitLines.join(' · ') || '-'}
วัตถุดิบ (Thai FCD ต่อ 100 ก. — ใช้เมื่อ ref ว่าง):
${ingLines.join('\n') || '-'}
ของประจำ (ของสำเร็จรูปที่เคยจด):
${productPromptLines_(productCandidates_(name, 20)).join('\n') || '-'}
ตอบ JSON อย่างเดียว: {"qty":"ปริมาณที่ใช้คิด เช่น 1 จาน","grams":0,"ref":"รหัสในตารางที่เป็นอาหารชนิดเดียวกัน หรือ \\"\\"","ingredients":[{"ref":"รหัสวัตถุดิบ","grams":0}],"packaged":false,"brand":"","product":"รหัสของประจำ หรือ \\"\\"","barcode":"","servings":1,"kcal":0,"protein":0,"carb":0,"fat":0,"note":"หมายเหตุสั้น ๆ ไม่เกิน 60 ตัวอักษร เช่น ส่วนที่แคลสูง"}
grams = น้ำหนักส่วนที่กิน (ใช้หน่วยตวงแปลง) · protein/carb/fat เป็นกรัม ตัวเลขเต็ม · ห้ามแต่งรหัส ref เอง · ถ้าอาหารนี้มีข้าวรวมอยู่ (เช่น กะเพราไก่ 1 จาน = ข้าวราด) ห้ามใช้รหัสกับข้าวล้วน ใช้รหัสข้าวราดที่ตรง หรือ ref "" · ref ว่าง = แตกเป็น ingredients (รหัสวัตถุดิบดิบ + กรัมในส่วนที่กิน ผัด/ทอดใส่น้ำมัน ${OIL_REF_.join('/')}) · ของสำเร็จรูป/บรรจุห่อ/ของเซเว่น: packaged=true, brand=ยี่ห้อ, servings=กี่หน่วยบริโภค, ตรงของประจำใส่ product · ชื่อเป็นตัวเลขบาร์โค้ด 8–14 หลัก ใส่ใน barcode
${DRY_RULES_}`;
  const d = aiJson_(geminiCall_([{ text: prompt }], true));
  if (/^\d{8,14}$/.test(name.replace(/\s/g, ''))) { d.barcode = name.replace(/\s/g, ''); d.packaged = true; }   // พิมพ์เลขบาร์โค้ดในช่องชื่อ
  const usedQty = String(d.qty || qty || '');
  d.name = name; d.qty = [qty, d.qty].filter(Boolean).join(' ');   // ด่านตรวจใช้ชื่อ/ปริมาณที่ผู้ใช้พิมพ์
  let src = '';
  // ปุ่มประมาณ: ดึง Open Food Facts ได้ (ไม่อยู่ในล็อก) แต่ไม่จำของประจำ (ยังไม่ได้จด)
  if (d.packaged || d.product || d.barcode) { try { d.kind = 'food'; prefetchOff_([d]); src = packagedSource_(d).src; } catch (err) { src = ''; } }
  if (!src) src = applyRef_(d);   // มี ref + grams → แคล/สารอาหารจากตาราง
  if (/^AI ประมาณ/.test(src)) { const ing = applyIngredients_(d); if (ing) src = ing.note; }   // ไม่บันทึกเมนูบ้านจากปุ่มประมาณ (ยังไม่ได้จด)
  const noRice = riceMissing_(d, `${name} ${qty}`);
  return { qty: usedQty, conf: noRice ? 'low' : '', kcal: Math.round(num_(d.kcal)), protein: Math.round(num_(d.protein)),
    carb: Math.round(num_(d.carb)), fat: Math.round(num_(d.fat)), note: [noRice ? RICE_WARN_ : '', String(d.note || '').slice(0, 60), src].filter(Boolean).join(' · ').slice(0, 120),
    detail: { grams: num_(d.grams), ref: String(d.ref || ''), ingredients: Array.isArray(d.ingredients) ? d.ingredients : [], src: src, why: d._ingWhy || '' } };   // ไว้ไล่ปัญหา (หน้าเว็บไม่ใช้)
}

// ===== รูปหุ่น (หน้า / ข้าง / หลัง) =====
// รูปเต็มเก็บ Drive · ในชีตเก็บรูปย่อ (base64 ~240px) ไว้โชว์เร็ว
function savePhoto(date, pose, b64, thumb) {
  if (['front', 'side', 'back'].indexOf(pose) < 0) throw new Error('ท่าไม่ถูกต้อง');
  date = isoDate_(date || today_());
  if (!b64) throw new Error('ไม่มีรูป');
  const f = photoFolder_().createFile(Utilities.newBlob(Utilities.base64Decode(b64), 'image/jpeg',
    'หุ่น_' + date + '_' + pose + '_' + Date.now() + '.jpg'));
  return withLock_(() => {
    // วันเดียวกัน ท่าเดียวกัน = แทนที่ของเดิม
    const old = rows_(SH_.BODY).filter(p => p.date === date && p.pose === pose);
    old.forEach(p => { try { DriveApp.getFileById(p.file_id).setTrashed(true); } catch (e) {} });
    deleteWhere_(SH_.BODY, p => p.date === date && p.pose === pose);
    appendMany_(SH_.BODY, [{ photo_id: newId_('P'), date: date, pose: pose, file_id: f.getId(), thumb: String(thumb || '').slice(0, 45000), created_at: nowStr_() }]);
    return getAll();
  });
}

function deletePhoto(id) {
  return withLock_(() => {
    const p = rows_(SH_.BODY).find(x => x.photo_id === id);
    if (p) { try { DriveApp.getFileById(p.file_id).setTrashed(true); } catch (e) {} }
    deleteWhere_(SH_.BODY, x => x.photo_id === id);
    return getAll();
  });
}

// ส่งให้หน้าเว็บ: ทุกรูป (ไม่มีรูปย่อ) + รูปย่อเฉพาะรูปแรกและล่าสุดของแต่ละท่า
function bodyPhotos_() {
  const all = rows_(SH_.BODY).sort((a, b) => a.date < b.date ? -1 : 1);
  const keep = {};
  ['front', 'side', 'back'].forEach(pose => {
    const l = all.filter(p => p.pose === pose);
    if (l.length) { keep[l[0].photo_id] = 1; keep[l[l.length - 1].photo_id] = 1; }
  });
  return all.map(p => ({ photo_id: p.photo_id, date: p.date, pose: p.pose, file_id: p.file_id, thumb: keep[p.photo_id] ? p.thumb : '' }));
}

// ให้ AI จัดแผนฝึก: lib = [{id, n, g, eq}] (ท่าที่อุปกรณ์รองรับ) · คืน {days:[{name, items:[{id, sets, lo, hi}]}]}
function aiPlan(lib, daysPerWeek, note) {
  const s = settings_();
  const tg = calcTarget_(s, rows_(SH_.LOG));
  const n = Math.max(2, Math.min(5, Math.round(num_(daysPerWeek)) || 3));
  const prompt = `จัดแผนฝึกกล้ามเนื้อสำหรับ${whoTh_(s)} น้ำหนัก ${tg.weight} กก.${tg.fat_pct ? ' ไขมัน ' + tg.fat_pct + '%' : ''} เป้าหมายลดไขมันหน้าท้อง เก็บกล้าม มือใหม่-กลาง
ฝึก ${n} วัน/สัปดาห์ · ต้องไม่กระแทกเข่า (Hip-Biased เน้นสะโพก/ก้น เซฟเข่า) (ไม่กระโดด) · ${s.focus || ''} ${note || ''}
เลือกท่าจากรายการนี้เท่านั้น (ใช้ id ตรงตัว):
${(lib || []).map(x => `${x.id} | ${x.n} | ${x.g}`).join('\n')}
ตอบ JSON อย่างเดียว: {"days":[{"name":"ชื่อวันสั้น ๆ เช่น A · ทั้งตัว","items":[{"id":"...","sets":3,"lo":8,"hi":12}]}]}
${n <= 3
  ? `- จัดเป็นแผน 2 วันสลับ Day A / Day B (ตอบ days 2 วัน) วันละ 5 ท่าหลัก ใช้เวลา 25–30 นาที
- Day A: ดัน + สะโพก + แกนกลาง (เช่น Box Squat/Sandbag Box Squat, Bench/Floor Press, RDL, One-Arm Row, Calf Raise/Dead Hang)
- Day B: ดึง + ก้น + ทรงตัวขาเดียว (เช่น Reverse Lunge, Overhead Press, Hip Thrust/Glute Bridge, Pull-Up Progression, Suitcase Carry/Sandbag Carry)`
  : `- จัดแบบ บน/ล่าง สลับกัน ${n} วัน วันละ 4–5 ท่า ใช้เวลา 30–40 นาที (วันบน: ดัน/ดึง/แกนกลาง · วันล่าง: สะโพก/ก้น/ขาเดียว ไม่กระแทกเข่า)`}
- ท่าจับเวลา (แพลงก์ ห้อยบาร์ นั่งพิงผนัง แบก/ถือเดิน) lo/hi เป็นวินาที · เลือกเฉพาะ id ในรายการที่ให้ · ถ้ามีแซนด์แบ็ก ผู้ใช้ชอบแบกเดิน/ลันจ์ ใส่ท่าแบกเดินในแผนด้วย`;
  const d = aiJson_(geminiCall_([{ text: prompt }], true));
  const ids = (lib || []).map(x => x.id);
  return { days: (d.days || []).slice(0, 5).map((day, i) => ({
    name: String(day.name || ('วัน ' + (i + 1))).slice(0, 40),
    items: (day.items || []).filter(x => ids.indexOf(x.id) >= 0).slice(0, 8).map(x => ({ id: x.id, sets: Math.max(1, Math.min(6, Math.round(num_(x.sets)) || 3)),
      lo: Math.max(1, Math.round(num_(x.lo)) || 8), hi: Math.max(1, Math.round(num_(x.hi)) || 12) }))
  })) };
}

const WK_NAMES_ = { log: 'จดครบทุกมื้อ', protein: 'โปรตีนถึงเป้า', kcal: 'ไม่เกินเป้าแคล', water: 'น้ำถึงเป้า', sleep: 'นอน ≥ 7 ชม.', move: 'ขยับครบเป้าสัปดาห์' };

// ===== AI เทียบรูปหุ่น ก่อน/หลัง =====
// info: { wA, wB, waistA, waistB } (หน้าเว็บส่งน้ำหนัก/รอบเอวของวันนั้น) · เก็บผลล่าสุด Settings.pc_last
function comparePhotos(idA, idB, info) {
  info = info || {};
  const rows = rows_(SH_.BODY), a = rows.find(p => p.photo_id === idA), b = rows.find(p => p.photo_id === idB);
  if (!a || !b) throw new Error('ไม่พบรูป');
  const img = p => { const bl = DriveApp.getFileById(p.file_id).getBlob(); return { inlineData: { mimeType: bl.getContentType() || 'image/jpeg', data: Utilities.base64Encode(bl.getBytes()) } }; };
  const pose = { front: 'ด้านหน้า', side: 'ด้านข้าง', back: 'ด้านหลัง' }[a.pose] || a.pose;
  const days = Math.round((new Date(b.date + 'T12:00:00') - new Date(a.date + 'T12:00:00')) / 864e5);
  const fact = (k, u) => info[k + 'A'] && info[k + 'B'] ? `${info[k + 'A']} → ${info[k + 'B']} ${u}` : 'ไม่มีข้อมูล';
  const prompt = `คุณคือโค้ชลดน้ำหนัก ดูรูปหุ่น${whoTh_(s)}คนเดียวกัน ท่า${pose} 2 รูป: รูปที่ 1 = ก่อน (${a.date}) รูปที่ 2 = ล่าสุด (${b.date}) ห่างกัน ${days} วัน
ข้อมูลจริง: น้ำหนัก ${fact('w', 'กก.')} · รอบเอว ${fact('waist', 'ซม.')}
ตอบ JSON อย่างเดียว: {"comparable":true,"head":"สรุป 1 ประโยค ไม่เกิน 60 ตัวอักษร","changes":["สิ่งที่เห็นเปลี่ยน ทีละจุด เช่น หน้าท้อง เอว หน้า แขน หลัง ไม่เกิน 4 ข้อ ข้อละไม่เกิน 70 ตัวอักษร"],"photo_tip":"คำแนะนำการถ่ายครั้งหน้าให้เทียบง่ายขึ้น ไม่เกิน 80 ตัวอักษร หรือ \"\""}
กฎ: พูดเฉพาะสิ่งที่เห็นในรูปจริง ภาษาไทย ให้กำลังใจแบบไม่อวยเกิน · ห้ามเดา % ไขมัน ห้ามบอกกล้าม/ไขมันกี่กิโล · ถ้ายังไม่เห็นต่างชัดให้บอกตรง ๆ (ห่างกันไม่กี่สัปดาห์เป็นเรื่องปกติ) และชี้ตัวเลขจริงแทน
ถ้าแสง มุม ระยะ ท่า หรือเสื้อผ้าต่างกันมากจนเทียบไม่ได้ → comparable=false, head บอกว่าเทียบไม่ได้เพราะอะไร, changes = []
ห้ามพูดถึงใบหน้า/ตัวตน ไม่ใช้ markdown`;
  const raw = geminiCall_([{ text: prompt }, img(a), img(b)], true);
  const d = aiJson_(raw);
  const res = { a: idA, b: idB, pose: a.pose, dA: a.date, dB: b.date, comparable: d.comparable !== false,
    head: String(d.head || '').replace(/\*\*/g, '').slice(0, 100), changes: (d.changes || []).slice(0, 4).map(x => String(x).replace(/\*\*/g, '').slice(0, 120)),
    tip: String(d.photo_tip || '').slice(0, 120), at: nowStr_() };
  withLock_(() => upsert_(SH_.SET, { key: 'pc_last', value: JSON.stringify(res) }));
  return res;
}
