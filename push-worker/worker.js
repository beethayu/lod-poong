// ===== ลดพุง: ตัวส่งแจ้งเตือนให้จด (Cloudflare Worker + Cron Trigger) =====
// ต้นฉบับอยู่ใน repo beethayu/lod-poong โฟลเดอร์ push-worker/ · deploy โดยวางโค้ดนี้ในหน้า Cloudflare (Workers > Edit code)
// ทำงาน: ถึงเวลา → ถาม Apps Script (pushStatus) ว่าวันนี้จดอะไรแล้ว → ส่ง Web Push เฉพาะเมื่อยังไม่จด
// ไม่มีไลบรารีภายนอก ใช้ Web Crypto ล้วน (VAPID = RFC 8292, เข้ารหัส aes128gcm = RFC 8291)
//
// ตั้งค่าใน Cloudflare (Settings > Variables and Secrets):
//   GAS_URL        (ข้อความ) URL /exec ของ Apps Script ลดพุง
//   VAPID_PUBLIC   (ข้อความ) คีย์สาธารณะ base64url 65 ไบต์ (สร้างตอนตั้งค่า)
//   VAPID_SUBJECT  (ข้อความ) https://beethayu.github.io/lod-poong/
//   VAPID_PRIVATE  (Secret) คีย์ลับ base64url 32 ไบต์ (สร้างตอนตั้งค่า)
//   LP_KEY         (Secret) รหัสแอปลดพุง (ตัวเดียวกับที่ใช้เข้าแอป)
// Cron (UTC) ตัวเดียว: */30 0-15 * * * = ทุก 30 นาที 07:00–22:30 เวลาไทย → Worker ดูเวลาไทยเองว่ารอบนี้ต้องเตือนอะไร
//   รอบประจำ 08:00 · 12:30 · 17:00 · 21:00 (อาทิตย์ 21:00 = สรุปสัปดาห์) + IF ตามเวลาในตั้งค่าแอป
//   รอบเดียวกันมีหลายเรื่อง → รวมเป็นแจ้งเตือนเดียว (กันเด้งซ้อน)

const SLOTS = { '08:00': 'morning', '12:30': 'noon', '17:00': 'evening', '21:00': 'night' };
const FIRST = '07:00';   // รอบแรกของวันตาม cron
const MED_REPEAT = 3;   // เตือนซ้ำหลังเวลาตั้งไว้ได้สูงสุดกี่ครั้ง (ทุก 30 นาที)
const APP = 'https://beethayu.github.io/lod-poong/';
const toMin = t => { const m = /^(\d{1,2}):(\d{2})/.exec(t || ''); return m ? +m[1] * 60 + +m[2] : null; };
const ceil30 = m => Math.ceil(m / 30) * 30;
const hmOf = n => String(Math.floor(((n % 1440) + 1440) % 1440 / 60)).padStart(2, '0') + ':' + String(((n % 60) + 60) % 60).padStart(2, '0');
const fmt = n => Math.round(n).toLocaleString('en-US');
// เวลาไทยของรอบ (ปัดลงทีละ 30 นาที) + วันในสัปดาห์ (0 = อาทิตย์)
function thaiSlot(ms) {
  const d = new Date(ms + 7 * 3600e3 + 60e3);   // +1 นาที กันรอบที่มาช้าไม่กี่วินาที
  const mins = Math.floor((d.getUTCHours() * 60 + d.getUTCMinutes()) / 30) * 30;
  return { at: hmOf(mins), dow: d.getUTCDay(), date: d.toISOString().slice(0, 10) };
}

// ---------- กติกาว่าจะเตือนอะไร (แก้ตรงนี้ที่เดียว) ----------
// st มาจาก pushStatus ใน Apps Script: meals, foodCount, foodTimes, weight, trip, target, eaten, left, pLeft, streak, ifs {on, at, goal}, week
// at = เวลาไทยของรอบ 'HH:MM' · dow = 0 อาทิตย์ … 6 เสาร์ · คืน array ของเรื่องที่ต้องเตือน (ว่าง = ไม่ส่ง)
function decide(at, dow, st) {
  const out = [], slot = SLOTS[at];
  const m = st.meals || {}, times = st.foodTimes || [], food = st.foodCount != null ? st.foodCount : times.length;
  const after = hm => times.some(t => t >= hm);
  const fb = feedback(st, food);

  // เตือนกินยา (เฉพาะโปรไฟล์ที่เปิดโหมด bp และยังไม่ได้กดกินแล้ววันนี้)
  const med = st.med;
  if (med && med.on && !med.taken && toMin(med.at) != null && toMin(at) != null) {
    const base = ceil30(toMin(med.at));
    const k = (toMin(at) - base) / 30;
    if (k >= 0 && Number.isInteger(k) && k <= MED_REPEAT) {
      out.push(item(
        0,
        k ? `💊 ยังไม่ได้กด กินยาแล้ว (เตือนครั้งที่ ${k + 1})` : `💊 ถึงเวลากิน ${med.name || 'ยา'}`,
        'แตะเพื่อเปิดแอป แล้วกด "กินแล้ว ✓"',
        'med=1&p=' + (st.p || 'p1'),
        'med'
      ));
    }
  }

  // IF: กำลังอด → เตือนรอบแรกที่ครบเป้า · ไม่ได้อด → เตือนก่อนเวลาเริ่มอดตามแผน 30 นาที
  const ifs = st.ifs || {};
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(ifs.on || '')) {
    const end = Date.parse(ifs.on.slice(0, 16) + ':00+07:00') + (ifs.goal || 16) * 3600e3;
    const slotMs = Date.parse((st.today || '') + 'T' + at + ':00+07:00');
    const win = at === FIRST ? 510 : 30;   // รอบแรกของวัน (07:00) เก็บตกที่ครบตอนกลางคืนตั้งแต่ 22:30 เมื่อคืน
    if (end <= slotMs && end > slotMs - win * 60e3) out.push(item(0, `⏱️ ครบ IF ${ifs.goal || 16} ชม. แล้ว`, 'เปิดหน้าต่างกินได้ กดจบ IF แล้วมื้อแรกจดไว้ด้วยนะ', 'if=end', 'if'));
  } else if (ifs.at && toMin(ifs.at) != null) {
    const pre = Math.floor((((toMin(ifs.at) - 30) + 1440) % 1440) / 30) * 30;   // ปัดลงให้ตรงรอบครึ่งชั่วโมง (16:15 → 15:30)
    if (toMin(at) === pre) out.push(item(0, `⏱️ อีก ${toMin(ifs.at) - pre} นาทีเริ่มอด (${ifs.at})`, 'มื้อสุดท้ายจดหรือยัง กินเสร็จแล้วกดเริ่ม IF ได้เลย', 'if=start', 'if'));
  }

  // เตือนก่อนเข้านอน 1 ชม. และเตือนใกล้จุดตัดคาเฟอีน 30 นาที (เปิด-ปิดได้ในหน้าตั้งค่า)
  const sl = st.sleep || {};
  if (sl.pushSleep && sl.recBed && toMin(sl.recBed) != null) {
    const pre = Math.floor((((toMin(sl.recBed) - 60) + 1440) % 1440) / 30) * 30;
    if (toMin(at) === pre) {
      const msg = sl.isDebt
        ? `มีหนี้การนอนสะสม ${sl.debtHr || 0} ชม. เริ่มปิดจอหรี่ไฟเตรียมพักผ่อนเพื่อให้หลับได้เต็มอิ่ม`
        : 'เริ่มปิดจอ หรี่ไฟ เตรียมพักผ่อน เพื่อให้หลับง่ายและตื่นสดชื่นพรุ่งนี้';
      out.push(item(1, `🛌 อีก ~1 ชม. ถึงเวลาเข้านอน (${sl.recBed})`, msg, '', 'sleep'));
    }
  }
  const caffStartedToday = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(sl.caffOn || '') && sl.caffOn.slice(0, 10) === st.today;
  if (sl.pushCaff && sl.caffCut && !sl.caffLate && !caffStartedToday && toMin(sl.caffCut) != null) {
    const pre = Math.floor((((toMin(sl.caffCut) - 30) + 1440) % 1440) / 30) * 30;
    if (toMin(at) === pre) {
      out.push(item(1, `☕ ใกล้จุดตัดคาเฟอีน (${sl.caffCut})`, 'หลังเวลานี้ควรงดกาแฟ ชา และเครื่องดื่มชูกำลัง แตะเพื่อเริ่มนับงดคาเฟอีน', 'caff=start', 'caff'));
    }
  }

  if (slot === 'morning' && !st.weight && !st.trip) out.push(item(1, '⚖️ ชั่งน้ำหนักเช้านี้หรือยัง', 'ชั่งก่อนกินแล้วจดไว้ มื้อแรกกินแล้วจดด้วยนะ', 'add=weight', 'morning'));
  if (slot === 'noon' && !m.breakfast && !m.lunch) out.push(item(1, '🍱 ยังไม่ได้จดมื้อเช้า/กลางวัน', 'กินอะไรไปแล้วบ้าง จดตอนนี้ยังจำได้', 'add=food&meal=lunch', 'noon'));
  if (slot === 'evening' && !m.dinner && !after('13:30')) out.push(item(1, '🍽️ มื้อบ่าย/เย็นจดหรือยัง', 'ยังไม่มีรายการหลังบ่ายโมงครึ่ง' + (fb ? ' · ' + fb : ''), 'add=food&meal=dinner', 'evening'));
  if (slot === 'night') {
    const main = ['breakfast', 'lunch', 'dinner'].filter(k => m[k]).length;
    if (dow === 0) out.push(item(1, '📊 สรุปสัปดาห์', weekly(st) + (!food ? ' · วันนี้ยังไม่ได้จด' : ''), food ? '' : 'add=food', 'week'));
    else if (!food) out.push(item(1, '😤 ทั้งวันไม่จดอะไรเลย', 'ไม่จดก็ไม่รู้ว่ากินไปเท่าไร แล้วจะลดได้ยังไง เปิดแอปจดเดี๋ยวนี้ คร่าวๆ ก็ได้ ห้ามข้าม', 'add=food', 'night'));
    else if (main < 2) out.push(item(1, `😤 จดมื้อหลักแค่ ${main} มื้อ`, 'มื้อที่เหลือหายไปไหน จดให้ครบก่อนนอน ไม่งั้นตัวเลขทั้งวันใช้ไม่ได้' + (fb ? ' · ' + fb : ''), 'add=food', 'night'));
    else if (inTarget(st)) out.push(item(2, '👏 วันนี้อยู่ในเป้า', `${fmt(st.eaten.kcal)}/${fmt(st.target.kcal)} แคล · โปรตีน ${fmt(st.eaten.protein)} ก.` + (st.streak >= 3 ? ` · จดต่อเนื่อง ${st.streak} วัน` : ''), '', 'night'));
    else if (st.target && st.eaten) out.push(strict(st));
  }
  return out;
}
// โค้ชดุ (ผู้ใช้ขอเอง): จดครบแต่หลุดเป้า → บอกตัวเลขตรงๆ + สั่งสิ่งที่ต้องทำ (ดุแต่ไม่ด่า ไม่ประจาน)
function strict(st) {
  const over = -st.left, pShort = st.pLeft > st.target.protein * 0.1;
  const lines = [`วันนี้ ${fmt(st.eaten.kcal)}/${fmt(st.target.kcal)} แคล · โปรตีน ${fmt(st.eaten.protein)}/${fmt(st.target.protein)} ก.`];
  if (over > 100) lines.push(`เกินไป ${fmt(over)} แคล พรุ่งนี้ต้องคุมกลับมา ไม่มีข้ออ้าง`);
  if (pShort) lines.push(`โปรตีนขาดอีก ${fmt(st.pLeft)} ก. ขาดแบบนี้กล้ามหายก่อนไขมัน ยังกินได้ก็เติมไข่ นม หรืออกไก่`);
  const title = over > 100 ? `🚨 เกินเป้า ${fmt(over)} แคล` : `💪 โปรตีนไม่ถึงเป้า`;
  return item(1, title, lines.join(' · '), '', 'night');
}
function item(pri, title, body, q, tag) { return { pri, title, body, url: APP + (q ? '?' + q : ''), tag: 'lp-' + tag }; }
// รวมหลายเรื่องเป็นแจ้งเตือนเดียว: หัวข้อ + ลิงก์ของเรื่องสำคัญสุด เรื่องอื่นต่อท้ายในเนื้อความ
function merge(list) {
  if (!list.length) return null;
  const s = list.slice().sort((a, b) => a.pri - b.pri), top = s[0];
  return { title: top.title, body: [top.body].concat(s.slice(1).map(x => x.title + ' ' + x.body)).join('\n'), url: top.url, tag: top.tag };
}
// ตัวเลขจริงวันนี้ (ระหว่างวันยังไม่ดุ ดุตอน 21:00) · ยังไม่จดอาหารเลย = ไม่ใส่ตัวเลข
function feedback(st, food) {
  if (!st.target || !food) return '';
  const k = st.left >= 0 ? `เหลือกินได้ ~${fmt(st.left)} แคล` : `เกินเป้ามา ~${fmt(-st.left)} แคล ไม่เป็นไร มื้อหน้าเบาๆ`;
  const p = st.pLeft > 0 ? `โปรตีนขาดอีก ${fmt(st.pLeft)} ก.` : 'โปรตีนถึงเป้าแล้ว 👍';
  return k + ' · ' + p;
}
const inTarget = st => !!(st.target && st.eaten && st.eaten.kcal > 0 && st.left >= -100 && st.pLeft <= st.target.protein * 0.1);
function weekly(st) {
  const w = st.week || {}, t = st.target || {};
  const parts = [`จด ${w.days || 0}/7 วัน`];
  if (w.days) parts.push(`เฉลี่ย ${fmt(w.kcal)} แคล/วัน${t.kcal ? ' (เป้า ' + fmt(t.kcal) + ')' : ''}`, `โปรตีน ${fmt(w.protein)} ก./วัน`);
  if (w.wn >= 2) { const d = Math.round((w.w1 - w.w0) * 10) / 10; parts.push(`น้ำหนัก ${w.w0}→${w.w1} (${d > 0 ? '+' : ''}${d} กก.)`); }
  else if (w.wn === 1) parts.push(`ชั่ง 1 ครั้ง ${w.w1} กก.`);
  if (w.days >= 6) parts.push('👏 จดเกือบทุกวัน');
  else if (w.days < 5) parts.push(`😤 จดแค่ ${w.days || 0} วัน ไม่พอ สัปดาห์หน้าต้องจดทุกวัน`);
  if (w.days && t.kcal && w.kcal > t.kcal * 1.05) parts.push(`เฉลี่ยเกินเป้า ${fmt(w.kcal - t.kcal)} แคล/วัน ต้องคุมให้ได้`);
  return parts.join(' · ');
}

// ---------- ทางเข้า ----------
export default {
  async scheduled(event, env, ctx) {
    const t = thaiSlot(event.scheduledTime);
    ctx.waitUntil(runSlot(t.at, t.dow, env, false).then(r => console.log(t.at, JSON.stringify(r)), e => console.log(t.at, 'error', String(e.message || e))));
  },
  async fetch(req, env) {
    const url = new URL(req.url);
    // /health: เช็กว่าคุยกับ Apps Script ได้ ไม่ต้องใช้รหัส · เรียกแค่ pushInfo (อ่าน Script Properties เบาๆ ไม่อ่านชีต) ไม่ส่งรายละเอียด error
    if (url.pathname === '/health') {
      try { const i = await gasCall(env, 'pushInfo'); return json({ ok: true, gas: 'ok', subscribed: !!i.on, keys: !!(env.VAPID_PUBLIC && env.VAPID_PRIVATE) }); }
      catch (e) { return json({ ok: false, gas: e.auth ? 'auth' : 'error' }, 502); }
    }
    // /test /run: ใส่รหัสใน header X-Key (หรือ ?k= สำหรับเปิดจากเบราว์เซอร์)
    const k = req.headers.get('X-Key') || url.searchParams.get('k');
    if (!env.LP_KEY || k !== env.LP_KEY) return json({ ok: false, error: 'AUTH' }, 403);
    // /test?k=รหัส → ส่งแจ้งเตือนทดสอบทันที
    if (url.pathname === '/test') {
      const st = await gasStatus(env);
      if (!st.sub) return json({ ok: false, error: 'ยังไม่ได้กดเปิดแจ้งเตือนในแอป' });
      return json(await sendTo(st.sub, { title: '🔔 ทดสอบแจ้งเตือนลดพุง', body: 'ถ้าเห็นข้อความนี้ แปลว่าใช้ได้แล้ว', url: APP, tag: 'lp-test' }, env));
    }
    // /run?k=รหัส[&at=21:00][&dow=0][&dry=1] → ลองรอบเตือนเหมือนตามเวลา (ไม่ใส่ at = เวลาไทยตอนนี้ · dry=1 ดูผลอย่างเดียว ไม่ส่ง)
    if (url.pathname === '/run') {
      const now = thaiSlot(Date.now()), at = url.searchParams.get('at') || now.at, dw = url.searchParams.get('dow');
      if (!/^\d\d:(00|30)$/.test(at)) return json({ ok: false, error: 'at = HH:00 หรือ HH:30' }, 400);
      return json(await runSlot(at, dw == null ? now.dow : +dw, env, url.searchParams.get('dry') === '1'));
    }
    return json({ ok: true, app: 'lod-poong-push' });
  }
};

async function runSlot(at, dow, env, dry) {
  const week = dow === 0 && SLOTS[at] === 'night';
  let list;
  try {
    list = await gasCall(env, 'pushStatusAll', [{ week }]);
  } catch (e) {
    const st = await gasCall(env, 'pushStatus', [{ week }]);
    list = st && st.sub ? [Object.assign({ p: 'p1' }, st)] : [];
  }
  if (!Array.isArray(list) || !list.length) return { ok: true, at, sent: false, why: 'no-subscription' };
  const results = [];
  for (const st of list) {
    if (!st || !st.sub) continue;
    const p = st.p || 'p1';
    const n = merge(decide(at, dow, st));
    if (!n) { results.push({ p, sent: false, why: 'nothing-due' }); continue; }
    if (dry) { results.push({ p, sent: false, dry: true, would: n }); continue; }
    if (!(await gasCall(env, 'pushMark', [st.today + ' ' + at, { p }]))) { results.push({ p, sent: false, why: 'duplicate-run' }); continue; }
    const r = await sendTo(st.sub, n, env);
    if (r.gone) await gasCall(env, 'pushGone', [st.sub.endpoint, { p }]);
    results.push(Object.assign({ p, at, title: n.title, tag: n.tag }, r));
  }
  return results.length === 1 ? results[0] : { ok: true, at, results };
}

// ---------- คุยกับ Apps Script ----------
// POST JSON {fn, args, k} (รหัสไม่ติด URL) · timeout 15 วิ · GAS ตอบ HTML (429/500) ก็แจ้งเป็นข้อความอ่านออก
async function gasCall(env, fn, args) {
  const r = await fetch(env.GAS_URL, {
    method: 'POST', redirect: 'follow', signal: AbortSignal.timeout(15000),
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ fn, args: args || [], k: env.LP_KEY })
  });
  const t = await r.text();
  let j; try { j = JSON.parse(t); } catch (e) { throw new Error('GAS ' + fn + ': HTTP ' + r.status + ' ตอบไม่ใช่ JSON'); }
  if (!j.ok) throw Object.assign(new Error('GAS ' + fn + ': ' + j.error), { auth: /^AUTH/.test(j.error || '') });
  return j.result;
}
const gasStatus = env => gasCall(env, 'pushStatus');

// ---------- ส่ง Web Push ----------
async function sendTo(sub, payload, env) {
  const body = await encryptPayload(sub, new TextEncoder().encode(JSON.stringify(payload)));
  const aud = new URL(sub.endpoint).origin;
  const jwt = await vapidJwt(aud, env.VAPID_SUBJECT, env.VAPID_PUBLIC, env.VAPID_PRIVATE);
  const r = await fetch(sub.endpoint, {
    method: 'POST',
    headers: {
      Authorization: `vapid t=${jwt}, k=${env.VAPID_PUBLIC}`,
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: '3600',
      Urgency: 'normal'
    },
    body
  });
  const text = r.ok ? '' : (await r.text()).slice(0, 300);
  return { ok: r.ok, sent: r.ok, status: r.status, gone: r.status === 404 || r.status === 410, error: text || undefined };
}

// ---------- VAPID (RFC 8292) ----------
// คีย์สร้างครั้งเดียวตอนตั้งค่า (ไม่มี /keygen แล้ว) · เปลี่ยนคีย์ = สร้างคู่ใหม่ด้วย Web Crypto ECDSA P-256
// แล้วแก้ VAPID_PUBLIC ทั้งใน Cloudflare และ index.html พร้อมกัน ผู้ใช้ต้องกดเปิดแจ้งเตือนใหม่
async function vapidJwt(aud, subject, pubB64, privB64) {
  const pub = unb64u(pubB64);
  const key = await crypto.subtle.importKey('jwk', {
    kty: 'EC', crv: 'P-256', d: privB64, x: b64u(pub.slice(1, 33)), y: b64u(pub.slice(33, 65)), ext: true
  }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const enc = o => b64u(new TextEncoder().encode(JSON.stringify(o)));
  const data = enc({ typ: 'JWT', alg: 'ES256' }) + '.' + enc({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: subject });
  const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(data)));
  return data + '.' + b64u(sig); // Web Crypto ให้ลายเซ็นแบบ r||s 64 ไบต์ ตรงกับ JWS อยู่แล้ว
}

// ---------- เข้ารหัสข้อความ aes128gcm (RFC 8291) ----------
// test = { asPrivJwk, salt } ใช้เฉพาะตอนทดสอบกับตัวอย่างใน RFC 8291 ภาคผนวก A
async function encryptPayload(sub, plain, test) {
  const uaPub = unb64u(sub.keys.p256dh), auth = unb64u(sub.keys.auth);
  let asKeys;
  if (test) {
    const priv = await crypto.subtle.importKey('jwk', test.asPrivJwk, { name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
    asKeys = { privateKey: priv, pub: unb64u(test.asPub) };
  } else {
    const kp = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
    asKeys = { privateKey: kp.privateKey, pub: new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey)) };
  }
  const uaKey = await crypto.subtle.importKey('raw', uaPub, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, asKeys.privateKey, 256));
  const te = s => new TextEncoder().encode(s);
  const prkKey = await hmac(auth, ecdh);
  const ikm = await hmac(prkKey, cat(te('WebPush: info'), [0], uaPub, asKeys.pub, [1]));
  const salt = test ? unb64u(test.salt) : crypto.getRandomValues(new Uint8Array(16));
  const prk = await hmac(salt, ikm);
  const cek = (await hmac(prk, cat(te('Content-Encoding: aes128gcm'), [0], [1]))).slice(0, 16);
  const nonce = (await hmac(prk, cat(te('Content-Encoding: nonce'), [0], [1]))).slice(0, 12);
  const aes = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aes, cat(plain, [2])));
  const rs = 4096;
  return cat(salt, [(rs >>> 24) & 255, (rs >>> 16) & 255, (rs >>> 8) & 255, rs & 255], [asKeys.pub.length], asKeys.pub, ct);
}

// ---------- ตัวช่วย ----------
async function hmac(keyBytes, data) {
  const k = await crypto.subtle.importKey('raw', keyBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, data));
}
function cat(...parts) {
  const arrs = parts.map(p => p instanceof Uint8Array ? p : new Uint8Array(p));
  const out = new Uint8Array(arrs.reduce((n, a) => n + a.length, 0));
  let o = 0; arrs.forEach(a => { out.set(a, o); o += a.length; });
  return out;
}
function b64u(bytes) {
  let s = ''; bytes.forEach(b => s += String.fromCharCode(b));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function unb64u(str) {
  const s = atob(String(str).replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((String(str).length + 3) % 4));
  return Uint8Array.from(s, c => c.charCodeAt(0));
}
function json(o, status) { return new Response(JSON.stringify(o, null, 2), { status: status || 200, headers: { 'Content-Type': 'application/json; charset=utf-8' } }); }

export { decide };
