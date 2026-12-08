// ===== แจ้งเตือนผ่าน Telegram Bot (รันจาก Google Apps Script ทุก 30 นาที ไม่ต้องพึ่ง Cloudflare Worker) =====
// เก็บคีย์ลับใน Script Properties (TG_BOT_TOKEN, TG_CHAT_ID) เท่านั้น — ห้ามเก็บในชีต ห้ามคืน token กลับหน้าเว็บ ห้าม log token

const TG_APP_URL_ = 'https://beethayu.github.io/lod-poong/';

function tgEsc_(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function tgFmt_(n) {
  return Math.round(Number(n) || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

function tgMaskChat_(id) {
  const s = String(id || '').trim();
  if (!s) return '';
  if (s.length <= 4) return '***';
  return s.slice(0, 2) + '***' + s.slice(-2);
}

function tgHasTrigger_() {
  try {
    return ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'tgTick');
  } catch (e) {
    return false;
  }
}

function tgClearTriggers_() {
  try {
    ScriptApp.getProjectTriggers().forEach(t => {
      if (t.getHandlerFunction() === 'tgTick') ScriptApp.deleteTrigger(t);
    });
  } catch (e) {}
}

function tgEnsureTrigger_() {
  tgClearTriggers_();
  ScriptApp.newTrigger('tgTick').timeBased().everyMinutes(30).create();
}

// หน้าเว็บ: ตรวจสถานะ Telegram (ห้ามคืน token กลับไปหน้าเว็บ)
function tgInfo() {
  const p = PropertiesService.getScriptProperties();
  const tok = p.getProperty(propKey_('TG_BOT_TOKEN')) || '';
  const cid = p.getProperty(propKey_('TG_CHAT_ID')) || '';
  return { on: !!(tok && cid), triggerOn: tgHasTrigger_(), chatMask: cid ? tgMaskChat_(cid) : '' };
}

// หน้าเว็บ: บันทึกหรือตัดการเชื่อมต่อ Telegram (token === null = ลบการเชื่อมต่อ + ลบ trigger)
function saveTgConfig(token, chatId) {
  return withLock_(() => {
    const p = PropertiesService.getScriptProperties();
    if (token === null) {
      p.deleteProperty(propKey_('TG_BOT_TOKEN'));
      p.deleteProperty(propKey_('TG_CHAT_ID'));
      p.deleteProperty(propKey_('TG_LAST_SLOT'));
      const anyTg = profilesRaw_().some(pr => {
        const k = pr.id === 'p1' ? 'TG_BOT_TOKEN' : ('TG_BOT_TOKEN_' + pr.id);
        return !!p.getProperty(k);
      });
      if (!anyTg) tgClearTriggers_();
      return { on: false, triggerOn: anyTg ? tgHasTrigger_() : false, chatMask: '' };
    }
    const tok = String(token || '').trim();
    const cid = String(chatId || '').trim();
    if (!/^\d+:[A-Za-z0-9_-]{20,}$/.test(tok)) throw new Error('รูปแบบ Bot Token ไม่ถูกต้อง (ต้องเป็นตัวเลข:ข้อความยาวจาก @BotFather)');
    if (!/^-?\d+$/.test(cid)) throw new Error('รูปแบบ Chat ID ไม่ถูกต้อง (ต้องเป็นตัวเลขเท่านั้น)');
    p.setProperty(propKey_('TG_BOT_TOKEN'), tok);
    p.setProperty(propKey_('TG_CHAT_ID'), cid);
    try {
      tgEnsureTrigger_();
    } catch (e) {
      throw new Error('บันทึกค่าแล้ว แต่สร้างรอบเตือนอัตโนมัติไม่สำเร็จ (ต้องอนุญาตสิทธิ์ Trigger ใน Apps Script ก่อน)');
    }
    return tgInfo();
  });
}

// ส่งข้อความเข้า Telegram Bot API (parse_mode = HTML · ห้ามให้ token หลุดใน error message)
function tgSend_(token, chatId, html, buttons) {
  const payload = {
    chat_id: String(chatId),
    text: String(html || ''),
    parse_mode: 'HTML',
    disable_web_page_preview: true
  };
  if (Array.isArray(buttons) && buttons.length) {
    payload.reply_markup = {
      inline_keyboard: [buttons.slice(0, 2).map(b => ({ text: String(b.text), url: String(b.url) }))]
    };
  }
  let res;
  try {
    res = UrlFetchApp.fetch('https://api.telegram.org/bot' + token + '/sendMessage', {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify(payload),
      muteHttpExceptions: true
    });
  } catch (e) {
    throw new Error('เชื่อมต่อ Telegram API ไม่สำเร็จ');
  }
  const code = res.getResponseCode();
  let j = null;
  try { j = JSON.parse(res.getContentText() || '{}'); } catch (e) {}
  if (code < 200 || code >= 300 || !j || !j.ok) {
    const desc = j && j.description ? String(j.description).replace(/bot\d+:[A-Za-z0-9_-]+/g, 'bot***') : ('HTTP ' + code);
    throw new Error('Telegram ส่งไม่สำเร็จ: ' + desc);
  }
  return { ok: true };
}

// หน้าเว็บ: ส่งข้อความทดสอบทันที
function tgTest() {
  const p = PropertiesService.getScriptProperties();
  const tok = p.getProperty(propKey_('TG_BOT_TOKEN')) || '';
  const cid = p.getProperty(propKey_('TG_CHAT_ID')) || '';
  if (!tok || !cid) throw new Error('ยังไม่ได้เชื่อมต่อ Telegram');
  const msg = '✈️ <b>ทดสอบแจ้งเตือนแอปลดพุงสำเร็จ!</b>\nระบบจะตรวจและส่งแจ้งเตือนอัตโนมัติทุก 30 นาที (07:00–23:30 เวลาไทย)';
  return tgSend_(tok, cid, msg, [{ text: '📱 เปิดแอปลดพุง', url: TG_APP_URL_ }]);
}

// คำนวณเวลาไทย (+07:00) ปัดลงรอบ 30 นาที (บวกเผื่อ 1 นาทีกัน trigger มาช้าไม่กี่วินาที)
function tgThaiSlot_(ms) {
  const d = new Date(ms + 7 * 3600e3 + 60e3);
  const mins = Math.floor((d.getUTCHours() * 60 + d.getUTCMinutes()) / 30) * 30;
  const hh = ('0' + Math.floor(mins / 60)).slice(-2);
  const mm = ('0' + (mins % 60)).slice(-2);
  return { at: hh + ':' + mm, mins: mins, dow: d.getUTCDay(), date: d.toISOString().slice(0, 10) };
}

function tgItem_(pri, title, body, q, btnLabel) {
  return {
    pri: pri,
    title: title,
    body: body,
    url: TG_APP_URL_ + (q ? '?' + q : ''),
    btn: btnLabel || ''
  };
}

function tgFeedback_(st, food) {
  if (!st.target || !food) return '';
  const k = st.left >= 0
    ? 'เหลือกินได้ ~' + tgFmt_(st.left) + ' แคล'
    : 'เกินเป้ามา ~' + tgFmt_(-st.left) + ' แคล ไม่เป็นไร มื้อหน้าเบาๆ';
  const p = st.pLeft > 0 ? 'โปรตีนขาดอีก ' + tgFmt_(st.pLeft) + ' ก.' : 'โปรตีนถึงเป้าแล้ว 👍';
  return k + ' · ' + p;
}

function tgInTarget_(st) {
  return !!(st.target && st.eaten && st.eaten.kcal > 0 && st.left >= -100 && st.pLeft <= st.target.protein * 0.1);
}

function tgStrict_(st) {
  const over = -st.left, pShort = st.pLeft > st.target.protein * 0.1;
  const lines = ['วันนี้ ' + tgFmt_(st.eaten.kcal) + '/' + tgFmt_(st.target.kcal) + ' แคล · โปรตีน ' + tgFmt_(st.eaten.protein) + '/' + tgFmt_(st.target.protein) + ' ก.'];
  if (over > 100) lines.push('เกินไป ' + tgFmt_(over) + ' แคล พรุ่งนี้ต้องคุมกลับมา ไม่มีข้ออ้าง');
  if (pShort) lines.push('โปรตีนขาดอีก ' + tgFmt_(st.pLeft) + ' ก. ขาดแบบนี้กล้ามหายก่อนไขมัน ยังกินได้ก็เติมไข่ นม หรืออกไก่');
  const title = over > 100 ? '🚨 เกินเป้า ' + tgFmt_(over) + ' แคล' : '💪 โปรตีนไม่ถึงเป้า';
  return tgItem_(1, title, lines.join(' · '), '', '📱 เปิดแอป');
}

function tgWeekly_(st) {
  const w = st.week || {}, t = st.target || {};
  const parts = ['จด ' + (w.days || 0) + '/7 วัน'];
  if (w.days) parts.push('เฉลี่ย ' + tgFmt_(w.kcal) + ' แคล/วัน' + (t.kcal ? ' (เป้า ' + tgFmt_(t.kcal) + ')' : ''), 'โปรตีน ' + tgFmt_(w.protein) + ' ก./วัน');
  if (w.wn >= 2) { const d = Math.round((w.w1 - w.w0) * 10) / 10; parts.push('น้ำหนัก ' + w.w0 + '→' + w.w1 + ' (' + (d > 0 ? '+' : '') + d + ' กก.)'); }
  else if (w.wn === 1) parts.push('ชั่ง 1 ครั้ง ' + w.w1 + ' กก.');
  if (w.days >= 6) parts.push('👏 จดเกือบทุกวัน');
  else if (w.days < 5) parts.push('😤 จดแค่ ' + (w.days || 0) + ' วัน ไม่พอ สัปดาห์หน้าต้องจดทุกวัน');
  if (w.days && t.kcal && w.kcal > t.kcal * 1.05) parts.push('เฉลี่ยเกินเป้า ' + tgFmt_(w.kcal - t.kcal) + ' แคล/วัน ต้องคุมให้ได้');
  return parts.join(' · ');
}

// กติกา Smart Reminder สำหรับ Telegram (รวมหลายเรื่องในรอบเดียวกันเป็นข้อความเดียว)
function tgDecide_(at, dow, st) {
  const out = [];
  const atMin = hmToMin_(at);
  const m = st.meals || {}, times = st.foodTimes || [], food = st.foodCount != null ? st.foodCount : times.length;
  const after = hm => times.some(t => t >= hm);
  const fb = tgFeedback_(st, food);
  const sl = st.sleep || {};
  const wantMeals = st.pushMeals !== false;
  const wantWater = st.pushWater !== false;
  const wantMove = st.pushMove !== false;

  // 1. IF (ครบเป้า / ลืมจบเกิน 22 ชม. / ก่อนเริ่ม 30 น.)
  if (wantMeals) {
    const ifs = st.ifs || {};
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(ifs.on || '')) {
      const startMs = Date.parse(ifs.on.slice(0, 16) + ':00+07:00');
      const goal = ifs.goal || 16;
      const endMs = startMs + goal * 3600e3;
      const slotMs = Date.parse((st.today || '') + 'T' + at + ':00+07:00');
      const win = at === '07:00' ? 450 : 30;   // รอบ 07:00 เก็บตกที่ครบตอนดึกตั้งแต่ 23:30 เมื่อคืน
      const elapsedMin = (slotMs - startMs) / 60000;
      if (endMs <= slotMs && endMs > slotMs - win * 60e3) {
        out.push(tgItem_(0, '⏱️ ครบ IF ' + goal + ' ชม. แล้ว', 'เปิดหน้าต่างกินได้ กดจบ IF แล้วมื้อแรกจดไว้ด้วยนะ', 'if=end', '✅ จบ IF'));
      } else if (elapsedMin >= 22 * 60 && ['09:00', '13:00', '19:00'].indexOf(at) >= 0) {
        out.push(tgItem_(0, '⏰ อด IF ลากมา ' + Math.floor(elapsedMin / 60) + ' ชม. แล้ว ลืมกดจบหรือเปล่า?', 'ถ้ากินไปแล้ว กดจบ IF แล้วหมุนย้อนเวลาตามมื้อแรกได้เลย', 'if=end', '✅ จบ IF'));
      }
    } else if (ifs.at && hmToMin_(ifs.at) != null) {
      const ifMin = hmToMin_(ifs.at);
      const pre = Math.floor((((ifMin - 30) + 1440) % 1440) / 30) * 30;
      if (atMin === pre) {
        const diff = ((ifMin - pre) + 1440) % 1440;
        out.push(tgItem_(0, '⏱️ อีก ' + diff + ' นาทีเริ่มอด (' + ifs.at + ')', 'มื้อสุดท้ายจดหรือยัง กินเสร็จแล้วกดเริ่ม IF ได้เลย', 'if=start', '▶ เริ่ม IF'));
      }
    }
  }

  // 2. คาเฟอีน (ก่อนเวลาตัด 30 น. · ยังไม่เริ่มงดวันนี้ และยังไม่หลุด)
  const caffStartedToday = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(sl.caffOn || '') && sl.caffOn.slice(0, 10) === st.today;
  if (sl.pushCaff && sl.caffCut && !sl.caffLate && !caffStartedToday && hmToMin_(sl.caffCut) != null) {
    const pre = Math.floor((((hmToMin_(sl.caffCut) - 30) + 1440) % 1440) / 30) * 30;
    if (atMin === pre) {
      out.push(tgItem_(1, '☕ ใกล้จุดตัดคาเฟอีน (' + sl.caffCut + ')', 'หลังเวลานี้ควรงดกาแฟ ชา และเครื่องดื่มชูกำลัง แตะเพื่อเริ่มนับงดคาเฟอีน', 'caff=start', '☕ เริ่มงดคาเฟอีน'));
    }
  }

  // 3. เข้านอน (ก่อน recBed 1 ชม. · รองรับถึงรอบ 23:30)
  if (sl.pushSleep && sl.recBed && hmToMin_(sl.recBed) != null) {
    const pre = Math.floor((((hmToMin_(sl.recBed) - 60) + 1440) % 1440) / 30) * 30;
    if (atMin === pre) {
      const msg = sl.isDebt
        ? 'มีหนี้การนอนสะสม ' + (sl.debtHr || 0) + ' ชม. เริ่มปิดจอหรี่ไฟเตรียมพักผ่อนเพื่อให้หลับได้เต็มอิ่ม'
        : 'เริ่มปิดจอ หรี่ไฟ เตรียมพักผ่อน เพื่อให้หลับง่ายและตื่นสดชื่นพรุ่งนี้';
      out.push(tgItem_(1, '🛌 อีก ~1 ชม. ถึงเวลาเข้านอน (' + sl.recBed + ')', msg, '', ''));
    }
  }

  // 4. อาหาร / น้ำหนัก / สรุป (ยึดตรรกะเดียวกับ push-worker/worker.js)
  if (wantMeals) {
    if (at === '08:00' && !st.weight && !st.trip) {
      out.push(tgItem_(1, '⚖️ ชั่งน้ำหนักเช้านี้หรือยัง', 'ชั่งก่อนกินแล้วจดไว้ มื้อแรกกินแล้วจดด้วยนะ', 'add=weight', '⚖️ จดน้ำหนัก'));
    }
    if (at === '12:30' && !m.breakfast && !m.lunch) {
      out.push(tgItem_(1, '🍱 ยังไม่ได้จดมื้อเช้า/กลางวัน', 'กินอะไรไปแล้วบ้าง จดตอนนี้ยังจำได้', 'add=food&meal=lunch', '🍱 จดมื้อกลางวัน'));
    }
    if (at === '17:00' && !m.dinner && !after('13:30')) {
      out.push(tgItem_(1, '🍽️ มื้อบ่าย/เย็นจดหรือยัง', 'ยังไม่มีรายการหลังบ่ายโมงครึ่ง' + (fb ? ' · ' + fb : ''), 'add=food&meal=dinner', '🍽️ จดมื้อเย็น'));
    }
    if (at === '21:00') {
      const main = ['breakfast', 'lunch', 'dinner'].filter(k => m[k]).length;
      if (dow === 0) out.push(tgItem_(1, '📊 สรุปสัปดาห์', tgWeekly_(st) + (!food ? ' · วันนี้ยังไม่ได้จด' : ''), food ? '' : 'add=food', food ? '📱 เปิดแอป' : '🍽️ จดอาหาร'));
      else if (!food) out.push(tgItem_(1, '😤 ทั้งวันไม่จดอะไรเลย', 'ไม่จดก็ไม่รู้ว่ากินไปเท่าไร แล้วจะลดได้ยังไง เปิดแอปจดเดี๋ยวนี้ คร่าวๆ ก็ได้ ห้ามข้าม', 'add=food', '🍽️ จดอาหาร'));
      else if (main < 2) out.push(tgItem_(1, '😤 จดมื้อหลักแค่ ' + main + ' มื้อ', 'มื้อที่เหลือหายไปไหน จดให้ครบก่อนนอน ไม่งั้นตัวเลขทั้งวันใช้ไม่ได้' + (fb ? ' · ' + fb : ''), 'add=food', '🍽️ จดอาหาร'));
      else if (tgInTarget_(st)) out.push(tgItem_(2, '👏 วันนี้อยู่ในเป้า', tgFmt_(st.eaten.kcal) + '/' + tgFmt_(st.target.kcal) + ' แคล · โปรตีน ' + tgFmt_(st.eaten.protein) + ' ก.' + (st.streak >= 3 ? ' · จดต่อเนื่อง ' + st.streak + ' วัน' : ''), '', '📱 เปิดแอป'));
      else if (st.target && st.eaten) out.push(tgStrict_(st));
    }
  }

  // 5. ดื่มน้ำ (15:00 < 50%, 18:30 < 75%)
  if (wantWater) {
    const wGoal = st.waterGoal || 2500, wMl = st.waterMl || 0;
    if ((at === '15:00' && wMl < wGoal * 0.5) || (at === '18:30' && wMl < wGoal * 0.75)) {
      out.push(tgItem_(2, '💧 อย่าลืมดื่มน้ำนะ', 'วันนี้ดื่มไป ' + tgFmt_(wMl) + '/' + tgFmt_(wGoal) + ' มล. เติมน้ำอีกสักแก้วช่วยให้สดชื่นและอิ่มนานขึ้น', '', '💧 เปิดแอป'));
    }
  }

  // 6. ออกกำลัง / ขยับ (17:30 · exMin === 0 · ก้าว < 60% · ไม่ติดโหมดฟื้นตัว)
  if (wantMove && at === '17:30') {
    const sGoal = st.stepGoal || 8000, steps = st.steps || 0, exMin = st.exMin || 0;
    if (exMin === 0 && steps < sGoal * 0.6 && !sl.isDebt) {
      out.push(tgItem_(2, '🚴 เย็นนี้ขยับร่างกายกันไหม', 'วันนี้ยังไม่มีรายการออกกำลัง (ก้าว ' + tgFmt_(steps) + '/' + tgFmt_(sGoal) + ') ลองปั่นเบาหรือเดิน 15–20 นาที', 'add=exercise', '🚴 จดออกกำลัง'));
    }
  }

  return out;
}

// รวมรายการในรอบเดียวกันเป็นข้อความ HTML เดียว + ปุ่มไม่เกิน 2 ปุ่ม
function tgBuildMessage_(items) {
  const sorted = items.slice().sort((a, b) => a.pri - b.pri);
  const lines = sorted.map(it => '<b>' + tgEsc_(it.title) + '</b>\n' + tgEsc_(it.body));
  const btns = [], seen = {};
  sorted.forEach(it => {
    if (btns.length >= 2 || !it.btn || seen[it.url]) return;
    seen[it.url] = true;
    btns.push({ text: it.btn, url: it.url });
  });
  if (!btns.length) btns.push({ text: '📱 เปิดแอปลดพุง', url: TG_APP_URL_ });
  return { html: lines.join('\n\n'), buttons: btns };
}

// Time-driven Trigger ทุก 30 นาที
function tgTick() {
  const p = PropertiesService.getScriptProperties();
  const tok = p.getProperty(propKey_('TG_BOT_TOKEN')) || '';
  const cid = p.getProperty(propKey_('TG_CHAT_ID')) || '';
  if (!tok || !cid) return;

  const slot = tgThaiSlot_(Date.now());
  if (slot.mins < 420 || slot.mins > 1410) return;   // ทำงานเฉพาะ 07:00–23:30 เวลาไทย

  const slotKey = slot.date + ' ' + slot.at;
  const claimed = withLock_(() => {
    if (p.getProperty(propKey_('TG_LAST_SLOT')) === slotKey) return false;
    p.setProperty(propKey_('TG_LAST_SLOT'), slotKey);
    return true;
  });
  if (!claimed) return;

  const st = pushStatus({ week: slot.dow === 0 && slot.at === '21:00', allowNoSub: true });
  const items = tgDecide_(slot.at, slot.dow, st);
  if (!items.length) return;

  const msg = tgBuildMessage_(items);
  tgSend_(tok, cid, msg.html, msg.buttons);
}
