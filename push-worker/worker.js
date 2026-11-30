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
// Cron (UTC): 0 1 * * * = 08:00 · 30 5 * * * = 12:30 · 0 10 * * * = 17:00 · 0 14 * * * = 21:00 (เวลาไทย)

const SLOT_BY_CRON = { '0 1 * * *': 'morning', '30 5 * * *': 'noon', '0 10 * * *': 'evening', '0 14 * * *': 'night' };
const APP = 'https://beethayu.github.io/lod-poong/';

// ---------- กติกาว่าจะเตือนอะไร (แก้ตรงนี้ที่เดียว) ----------
// st มาจาก pushStatus ใน Apps Script: { meals: {breakfast, lunch, dinner, snack}, foodTimes: ['08:10', ...], weight, trip, now }
function decide(slot, st) {
  const m = st.meals || {}, times = st.foodTimes || [], food = st.foodCount != null ? st.foodCount : Object.values(m).reduce((a, b) => a + b, 0);
  const after = hm => times.some(t => t >= hm);
  if (slot === 'morning') {
    if (!st.weight && !st.trip) return msg('⚖️ ชั่งน้ำหนักเช้านี้หรือยัง', 'ชั่งก่อนกินแล้วจดไว้ เดี๋ยวกินมื้อแรกแล้วจดด้วยนะ', 'add=weight', 'morning');
    return null;
  }
  if (slot === 'noon') {
    if (!m.breakfast && !m.lunch) return msg('🍱 ยังไม่ได้จดมื้อเช้า/กลางวัน', 'กินอะไรไปแล้วบ้าง จดตอนนี้ยังจำได้', 'add=food&meal=lunch', 'noon');
    return null;
  }
  if (slot === 'evening') {
    if (!m.dinner && !after('13:30')) return msg('🍽️ มื้อบ่าย/เย็นจดหรือยัง', 'ยังไม่มีรายการหลังบ่ายโมงครึ่ง กินแล้วจดไว้ก่อนลืม', 'add=food&meal=dinner', 'evening');
    return null;
  }
  if (slot === 'night') {
    if (!food) return msg('📝 วันนี้ยังไม่ได้จดอะไรเลย', 'เก็บตกก่อนนอน จดคร่าวๆ ก็ยังดีกว่าไม่จด', 'add=food', 'night');
    const main = ['breakfast', 'lunch', 'dinner'].filter(k => m[k]).length;
    if (main < 2) return msg('📝 เก็บตกก่อนนอน', `วันนี้จดมื้อหลักไป ${main} มื้อ มีมื้อไหนลืมไหม`, 'add=food', 'night');
    return null;
  }
  return null;
}
function msg(title, body, q, tag) { return { title, body, url: APP + '?' + q, tag: 'lp-' + tag }; }

// ---------- ทางเข้า ----------
export default {
  async scheduled(event, env, ctx) {
    const slot = SLOT_BY_CRON[event.cron];
    if (slot) ctx.waitUntil(runSlot(slot, env, false).then(r => console.log(slot, JSON.stringify(r))));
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
    // /run?k=รหัส&slot=noon[&dry=1] → ลองรอบเตือนเหมือนตามเวลา (dry=1 ดูผลอย่างเดียว ไม่ส่ง)
    if (url.pathname === '/run') {
      const slot = url.searchParams.get('slot');
      if (!['morning', 'noon', 'evening', 'night'].includes(slot)) return json({ ok: false, error: 'slot = morning|noon|evening|night' }, 400);
      return json(await runSlot(slot, env, url.searchParams.get('dry') === '1'));
    }
    return json({ ok: true, app: 'lod-poong-push' });
  }
};

async function runSlot(slot, env, dry) {
  const st = await gasStatus(env);
  if (!st.sub) return { ok: true, slot, sent: false, why: 'no-subscription' };
  const n = decide(slot, st);
  if (!n) return { ok: true, slot, sent: false, why: 'already-logged' };
  if (dry) return { ok: true, slot, sent: false, dry: true, would: n };
  const r = await sendTo(st.sub, n, env);
  if (r.gone) await gasCall(env, 'pushGone', [st.sub.endpoint]);
  return Object.assign({ slot }, r);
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
