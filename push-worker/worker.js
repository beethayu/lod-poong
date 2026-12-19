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
const SUP_REPEAT = 1;   // อาหารเสริม: เตือนซ้ำได้กี่ครั้ง (ห่าง 30 นาที)
const APP = 'https://beethayu.github.io/lod-poong/';
// ชุดคำเตือนหลายแบบ (หัวข้อ → [[หัวข้อแจ้งเตือน, เนื้อความ]]) · week_* เป็นประโยคท้ายสรุปสัปดาห์
const WORDS = {
  night_none: [
    ["🌙 วันนี้ยังว่างอยู่เลย", "นึกออกแค่ไหนพิมพ์แค่นั้น เช่น \"เช้ากาแฟ เที่ยงกะเพรา เย็นก๋วยเตี๋ยว\" เดี๋ยวโค้ชแยกให้"],
    ["📝 ขอ 1 นาทีก่อนนอน", "ไล่จากมื้อล่าสุดย้อนกลับไปเช้า จะนึกง่ายกว่า พิมพ์รวดเดียวได้เลย"],
    ["🤔 วันนี้กินอะไรไปบ้าง", "จำปริมาณไม่ได้ไม่เป็นไร บอกแค่ชื่อเมนูก่อน ค่อยแก้ทีหลังได้"],
    ["🕵️ คดีมื้ออาหารหายทั้งวัน", "พยานปากเดียวคือคุณ ให้การกับโค้ชหน่อยว่ากินอะไรไปบ้าง"],
    ["🔄 วันไหนหลุดไม่เป็นไร", "จดคร่าวๆ ปิดวันไว้ แล้วพรุ่งนี้เริ่มใหม่แบบสบายใจ"],
    ["🍚 จดคร่าวๆ ดีกว่าเว้นว่าง", "ตัวเลขไม่ต้องเป๊ะ แค่ให้วันนี้มีข้อมูลก็พอ"],
    ["📸 นึกไม่ออก ลองเปิดรูปในมือถือ", "ดูรูปอาหารหรือสลิปจ่ายเงินวันนี้ แล้วพิมพ์บอกโค้ชตามนั้น"],
    ["👋 โค้ชยังรออยู่นะ", "วันนี้ยุ่งใช่ไหม พิมพ์มาแค่มื้อที่หนักที่สุดมื้อเดียวก่อนก็ได้"],
    ["😤 ทั้งวันยังไม่จดเลยนะ", "ไม่มีตัวเลข โค้ชก็ช่วยคุมไม่ได้ พิมพ์มาเดี๋ยวนี้เลย สั้นๆ ก็ได้"],
    ["⏳ ก่อนนอน 30 วิ", "ไม่ต้องเป๊ะทุกกรัม พิมพ์คร่าวๆ ว่าวันนี้กินอะไรบ้างก็พอ"]
  ],
  night_few: [
    ["🧩 วันนี้จดมื้อหลักแล้ว {main} มื้อ", "มื้อที่เหลือกินอะไร พิมพ์ต่อให้ครบก่อนนอน"],
    ["🍽️ มีมื้อไหนตกหล่นไหม", "ตอนนี้มีมื้อหลัก {main} มื้อ ถ้าข้ามมื้อจริงก็ปล่อยไว้ได้"],
    ["🔎 ยอดวันนี้ยังดูน้อยไป", "มื้อหลักมีแค่ {main} มื้อ ลองนึกอีกทีว่ากินอะไรไปอีก"],
    ["✍️ อีกนิดเดียวก็ครบวัน", "เติมมื้อที่ขาด แล้วตัวเลขวันนี้จะใช้ได้จริง"],
    ["🥤 ของว่างกับน้ำหวานล่ะ", "มื้อหลักมี {main} มื้อ ถ้ามีมื้ออื่นหรือของจุกจิก บอกโค้ชทีเดียวได้เลย"],
    ["😤 มื้อที่เหลือหายไปไหน", "จดมื้อหลักแค่ {main} มื้อ ตัวเลขทั้งวันยังเชื่อไม่ได้ เติมให้ครบก่อนนอน"],
    ["🌙 เช็กยอดก่อนนอน", "กินอะไรเพิ่มจาก {main} มื้อนี้ไหม พิมพ์รวดเดียวให้โค้ชได้เลย"]
  ],
  noon: [
    ["🍱 เที่ยงแล้ว กินอะไรไปบ้าง", "พิมพ์บอกโค้ชตอนที่ยังจำได้ ถ้ายังอดอยู่ก็ข้ามได้"],
    ["☀️ ครึ่งวันแรกเป็นไงบ้าง", "เช้ากับเที่ยงยังว่างอยู่ พิมพ์รวมมาทีเดียวได้เลย"],
    ["🍜 เที่ยงนี้เมนูอะไร", "พิมพ์แค่ชื่อเมนูก็เริ่มได้แล้ว"],
    ["☕ กาแฟเช้าก็นับนะ", "มีกาแฟ นม หรือขนมตอนเช้าไหม บอกโค้ชพร้อมมื้อเที่ยงเลย"],
    ["📷 ก่อนกินคำแรก", "ถ่ายรูปจานไว้ ส่งให้โค้ชดูได้ หรือพิมพ์ชื่อเมนูก็พอ"],
    ["⏱️ จดตอนนี้ ไม่ต้องนึกตอนดึก", "เช้าหรือเที่ยงกินอะไรไปแล้วบ้าง"],
    ["🥢 ผ่านมาครึ่งวันแล้ว", "กินอะไรไปแล้วบ้าง ส่งข้อความสั้นๆ ให้โค้ชได้เลย"]
  ],
  evening: [
    ["🌇 บ่ายนี้มีอะไรเข้าปากบ้าง", "ขนม ชา กาแฟ ผลไม้ บอกโค้ชไว้ก่อนถึงมื้อเย็น"],
    ["🍽️ เย็นนี้กินอะไรดี", "บอกโค้ชว่าจะกินอะไร หรือถามว่ากินอะไรได้บ้างก็ได้"],
    ["🧋 แก้วบ่ายนี้จดหรือยัง", "ถ้ามีเครื่องดื่มหรือของว่าง พิมพ์มาสั้นๆ ได้เลย"],
    ["🥗 วางแผนมื้อเย็นกัน", "ดูยอดที่เหลือก่อนสั่ง จะเลือกง่ายขึ้น"],
    ["📍 เช็กยอดก่อนมื้อเย็น", "หลังบ่ายโมงครึ่งยังไม่มีรายการ ถ้าไม่ได้กินอะไรก็ข้ามได้"],
    ["🍳 ก่อนลงมือทำหรือสั่งอาหาร", "บอกเมนูกับโค้ชก่อน จะได้กะปริมาณถูก"],
    ["🌆 เช็กโควตามื้อเย็น", "บอกโค้ชก่อนเลือกเมนู จะได้กะปริมาณง่ายขึ้น"]
  ],
  weight: [
    ["⚖️ ชั่งน้ำหนักเช้านี้หรือยัง", "ชั่งก่อนกิน แล้วจดตัวเลขไว้"],
    ["🌅 เช้านี้เริ่มที่ตาชั่ง", "ขึ้นชั่งแป๊บเดียว ตัวเลขขึ้นลงรายวันเป็นเรื่องปกติ"],
    ["📈 ขอจุดใหม่บนกราฟ 1 จุด", "ชั่งหลังเข้าห้องน้ำ ก่อนกินมื้อแรก จะเทียบกับวันอื่นได้ดี"],
    ["👣 แวะตาชั่งก่อนไปครัว", "วันนี้ได้เท่าไรก็จดตามจริง เราดูค่าเฉลี่ย ไม่ได้ดูวันเดียว"],
    ["⚖️ ตาชั่งรออยู่", "จดน้ำหนักเสร็จ แล้วค่อยไปหามื้อเช้า"],
    ["☀️ อรุณสวัสดิ์ ขอเลขหนึ่งตัว", "น้ำหนักเช้านี้เท่าไร"]
  ],
  over: [
    ["🚨 เกินเป้า {over} แคล", "พรุ่งนี้กลับมาตามแผนเดิม ไม่ต้องอดชดเชย"],
    ["📊 วันนี้เกินไป {over} แคล", "ดูว่ามื้อไหนหนักสุด แล้วพรุ่งนี้ปรับแค่มื้อนั้น"],
    ["🧭 หลุดเป้าไป {over} แคล", "วันเดียวไม่ทำให้แผนพัง มื้อเช้าพรุ่งนี้เริ่มใหม่"],
    ["✅ จดตามจริง ถึงจะเกิน {over} แคล", "รู้ตัวเลขดีกว่าไม่รู้ พรุ่งนี้คุมให้กลับเข้าเป้า"],
    ["😤 เกินมา {over} แคลนะวันนี้", "รับทราบแล้วไปต่อ พรุ่งนี้คุมให้อยู่ ไม่มีข้ออ้าง"]
  ],
  protein: [
    ["💪 โปรตีนขาดอีก {pLeft} ก.", "ถ้ายังไม่อิ่ม เติมไข่ นม หรืออกไก่ได้"],
    ["🥚 ยังขาดโปรตีน {pLeft} ก.", "ยังไม่ง่วงก็เติมได้อีกนิด ถ้าอิ่มแล้วพรุ่งนี้เริ่มจากมื้อเช้า"],
    ["🐔 อกไก่ถามหา", "โปรตีนยังขาด {pLeft} ก. พรุ่งนี้ใส่โปรตีนให้ครบทุกมื้อ"],
    ["🎯 แคลไม่เกิน ขาดแค่โปรตีน", "ขาดอีก {pLeft} ก. มื้อหน้าเลือกกับข้าวที่มีเนื้อ ไข่ หรือเต้าหู้"],
    ["😤 โปรตีนขาดอีกแล้ว {pLeft} ก.", "อยากเก็บกล้ามไว้ก็ต้องกินให้ถึง พรุ่งนี้เริ่มตั้งแต่มื้อแรก"]
  ],
  ok: [
    ["👏 วันนี้อยู่ในเป้า", "ทำแบบเดิมอีกวันพรุ่งนี้"],
    ["🎯 วันนี้ไม่หลุดเป้า", "ปิดวันสวยๆ ไปพักได้"],
    ["🙌 วันนี้คุมอยู่", "จำไว้ว่าวันนี้กินอะไร ใช้เป็นเมนูประจำได้เลย"],
    ["🏆 ผ่านไปอีกวัน", "ไม่ต้องสมบูรณ์แบบ แค่ทำซ้ำได้"],
    ["😎 ดีมาก ไม่มีอะไรจะบ่น", "โค้ชว่างงานหนึ่งคืน"],
    ["✅ เรียบร้อยทั้งแคลและโปรตีน", "พักผ่อนให้เต็มที่ พรุ่งนี้ไปต่อ"],
    ["✨ ปิดวันได้สวยมาก", "อยู่ในเป้าทั้งแคลและโปรตีน พักผ่อนให้เต็มที่"]
  ],
  if_end: [
    ["⏱️ ครบ IF {goal} ชม. แล้ว", "กดจบ IF แล้วบอกโค้ชด้วยว่ามื้อแรกกินอะไร"],
    ["🎉 อดครบ {goal} ชม.", "กินได้แล้ว เริ่มด้วยมื้อที่มีโปรตีนก็ดี"],
    ["🔔 ครบ {goal} ชม. ตามเป้า", "พร้อมกินเมื่อไรค่อยกดจบ IF"],
    ["🍳 ถึงเวลามื้อแรก", "อดครบ {goal} ชม. แล้ว ค่อยๆ กิน ไม่ต้องรีบ"]
  ],
  if_start: [
    ["⏱️ อีก {diff} นาทีเริ่มอด ({at})", "มื้อสุดท้ายจดหรือยัง กินเสร็จแล้วกดเริ่ม IF ได้เลย"],
    ["🌙 ใกล้ปิดครัวแล้ว ({at})", "อีก {diff} นาที เก็บมื้อสุดท้ายให้เรียบร้อย"],
    ["🍽️ มื้อสุดท้ายก่อน {at}", "เหลืออีก {diff} นาที กินเสร็จอย่าลืมบอกโค้ช"],
    ["🔒 เตรียมเริ่ม IF {at}", "อีก {diff} นาที เติมน้ำไว้ข้างตัวได้เลย"]
  ],
  caff: [
    ["☕ ใกล้จุดตัดคาเฟอีน ({at})", "หลังเวลานี้งดกาแฟ ชา และเครื่องดื่มชูกำลัง"],
    ["☕ แก้วสุดท้ายก่อน {at}", "หลังจากนั้นเปลี่ยนเป็นน้ำเปล่า คืนนี้จะได้หลับง่ายขึ้น"],
    ["🚰 {at} เปลี่ยนเป็นน้ำเปล่า", "ถึงเวลาพักกาแฟของวันนี้ แตะเพื่อเริ่มนับ"],
    ["😴 เผื่อการนอนคืนนี้", "คาเฟอีนหยุดที่ {at} แตะเพื่อเริ่มนับ"]
  ],
  sleep: [
    ["🛌 อีกราว 1 ชม. ถึงเวลานอน ({at})", "เริ่มปิดจอ หรี่ไฟ"],
    ["🌙 เตรียมเข้านอน {at}", "งานที่เหลือไว้พรุ่งนี้ก็ได้"],
    ["📵 ใกล้เวลาวางมือถือ", "เป้าเข้านอนวันนี้ {at}"],
    ["😴 คืนนี้นอนตาม {at} กัน", "อาบน้ำ หรี่ไฟ แล้วเข้านอนตามเวลา"]
  ],
  week_good: [
    "👏 จดเกือบทุกวัน รักษาไว้แบบนี้",
    "🏆 สัปดาห์นี้ข้อมูลแน่นมาก",
    "🙌 จดสม่ำเสมอ โค้ชวิเคราะห์ให้ได้เต็มที่",
    "💚 ทำต่อแบบนี้อีกสัปดาห์"
  ],
  week_low: [
    "สัปดาห์หน้าลองเพิ่มอีก 1–2 วัน",
    "วันที่ยุ่ง จดแค่มื้อหลักก็พอ",
    "เริ่มใหม่พรุ่งนี้ ตั้งเป้าจดมื้อแรกให้ได้ก่อน",
    "😤 ยังน้อยไป สัปดาห์หน้าเอาให้เกิน 5 วัน"
  ],
  // ชุดโทนอ่อนโยน ใช้แทนหัวข้อเดียวกันเมื่อ st.ttc = true (ดู word())
  night_none_soft: [
    ["🌙 วันนี้ยังว่างอยู่", "นึกออกแค่ไหนพิมพ์แค่นั้นก็พอ"],
    ["🍚 จดคร่าวๆ ก็ได้นะ", "บอกแค่ชื่อเมนู เดี๋ยวโค้ชช่วยแยกให้"],
    ["🌷 ปิดวันแบบสบายๆ", "วันนี้กินอะไรไปบ้าง พิมพ์สั้นๆ ได้เลย"],
    ["👋 โค้ชรออยู่ตรงนี้นะ", "วันยุ่งๆ จดแค่มื้อเดียวก็มีประโยชน์แล้ว"]
  ],
  night_few_soft: [
    ["🧩 วันนี้จดมื้อหลักแล้ว {main} มื้อ", "มีมื้ออื่นอีกไหม เติมเท่าที่นึกออกได้เลย"],
    ["🌷 จดมาแล้ว {main} มื้อ ดีเลย", "ถ้ามีมื้อที่ยังไม่ได้จด พิมพ์บอกโค้ชได้"],
    ["🍽️ มีมื้อไหนตกหล่นไหม", "ตอนนี้มีมื้อหลัก {main} มื้อ เติมเพิ่มได้ถ้าสะดวก"]
  ],
  over_soft: [
    ["🌷 ขอบคุณที่จดครบวันนี้", "พรุ่งนี้กินตามปกติได้เลย ไม่ต้องอดชดเชย"],
    ["🌙 ปิดวันได้แล้ว", "ตัวเลขวันเดียวไม่ต้องกังวล เราดูภาพรวมหลายวัน"],
    ["💚 จดตามจริงแบบนี้ดีแล้ว", "พักผ่อนให้พอ พรุ่งนี้ค่อยไปต่อ"]
  ],
  protein_soft: [
    ["🥚 พรุ่งนี้เพิ่มโปรตีนอีกนิด", "เริ่มจากมื้อเช้าก็ได้ เช่น ไข่ เต้าหู้ หรืออกไก่"],
    ["🌷 วันนี้จดครบแล้ว", "มื้อหน้าลองเลือกกับข้าวที่มีโปรตีนเพิ่มอีกหน่อย"],
    ["💚 เก่งมากที่จดครบ", "พรุ่งนี้เติมโปรตีนทีละนิดในแต่ละมื้อก็พอ"]
  ],
  week_low_soft: [
    "🌷 จดเท่าที่สะดวกก็ได้ประโยชน์แล้ว",
    "วันที่ยุ่ง จดแค่มื้อหลักก็พอ",
    "สัปดาห์หน้าค่อยๆ ไปต่อด้วยกัน"
  ],
};
// โหมดอ่อนโยน (st.ttc): ใช้ชุด _soft ถ้ามี ไม่มีก็ใช้ชุดปกติ
const word = (st, key) => st.ttc === true && WORDS[key + '_soft'] ? key + '_soft' : key;
// เลือกข้อความตามเลขวัน: วันเดียวกันได้ข้อความเดิม วันถัดไปเปลี่ยน · today ผิดรูป = แบบแรก · แทน {ชื่อ} ด้วย vars
function pick(key, today, vars) {
  const list = WORDS[key] || [], day = /^\d{4}-\d{2}-\d{2}$/.test(today || '') ? Math.floor(Date.parse(today) / 864e5) : 0;
  const w = list.length ? list[(((day % list.length) + list.length) % list.length)] : ['', ''];
  const sub = s => String(s).replace(/\{(\w+)\}/g, (m, k) => vars && vars[k] != null ? vars[k] : m);
  return Array.isArray(w) ? [sub(w[0]), sub(w[1])] : [sub(w), ''];
}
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
//   ช่องเสริม (ไม่มีก็ทำงานเหมือนเดิม): sup [{at, left}] ทุกโปรไฟล์ · ttc true = โทนอ่อนโยน · bpToday true/false เฉพาะ ttc ที่เปิด bp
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

  // อาหารเสริม (ทุกโปรไฟล์ที่ตั้งรายการไว้): st.sup = [{at, left}] · หลายเวลาที่ตรงรอบเดียวกันรวมเป็นเรื่องเดียว · ไม่ใส่ชื่อรายการบนจอล็อก
  let supLeft = 0, supNew = false;
  for (const x of Array.isArray(st.sup) ? st.sup : []) {
    const left = x ? Math.floor(Number(x.left)) : 0, t0 = x ? toMin(x.at) : null;
    if (!(left > 0) || t0 == null) continue;
    const k = (toMin(at) - ceil30(t0)) / 30;
    if (k >= 0 && Number.isInteger(k) && k <= SUP_REPEAT) { supLeft += left; if (k === 0) supNew = true; }
  }
  if (supLeft) out.push(item(0, supNew ? `🌿 ถึงเวลาแล้ว ${supLeft} รายการ` : `🌿 ยังเหลือ ${supLeft} รายการ`, 'แตะเพื่อเปิดแอป แล้วกดติ๊ก', 'sup=1&p=' + (st.p || 'p1'), 'sup'));

  // โหมดอ่อนโยน: 19:00 ยังไม่ได้บันทึกค่าประจำวัน → เตือนครั้งเดียว (ไม่มีช่อง bpToday = ไม่เตือน)
  if (st.ttc === true && st.bpToday === false && at === '19:00') out.push(item(1, '📝 เหลือบันทึกของวันนี้ 1 อย่าง', 'แตะเพื่อเปิดแอป', 'bp=1&p=' + (st.p || 'p1'), 'daily'));

  // IF: กำลังอด → เตือนรอบแรกที่ครบเป้า · ไม่ได้อด → เตือนก่อนเวลาเริ่มอดตามแผน 30 นาที
  const ifs = st.ifs || {};
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(ifs.on || '')) {
    const end = Date.parse(ifs.on.slice(0, 16) + ':00+07:00') + (ifs.goal || 16) * 3600e3;
    const slotMs = Date.parse((st.today || '') + 'T' + at + ':00+07:00');
    const win = at === FIRST ? 510 : 30;   // รอบแรกของวัน (07:00) เก็บตกที่ครบตอนกลางคืนตั้งแต่ 22:30 เมื่อคืน
    if (end <= slotMs && end > slotMs - win * 60e3) { const [t, b] = pick('if_end', st.today, { goal: ifs.goal || 16 }); out.push(item(0, t, b, 'if=end', 'if')); }
  } else if (st.ttc !== true && ifs.at && toMin(ifs.at) != null) {
    const pre = Math.floor((((toMin(ifs.at) - 30) + 1440) % 1440) / 30) * 30;   // ปัดลงให้ตรงรอบครึ่งชั่วโมง (16:15 → 15:30)
    if (toMin(at) === pre) { const [t, b] = pick('if_start', st.today, { diff: toMin(ifs.at) - pre, at: ifs.at }); out.push(item(0, t, b, 'if=start', 'if')); }
  }

  // เตือนก่อนเข้านอน 1 ชม. และเตือนใกล้จุดตัดคาเฟอีน 30 นาที (เปิด-ปิดได้ในหน้าตั้งค่า)
  const sl = st.sleep || {};
  if (sl.pushSleep && sl.recBed && toMin(sl.recBed) != null) {
    const pre = Math.floor((((toMin(sl.recBed) - 60) + 1440) % 1440) / 30) * 30;
    if (toMin(at) === pre) {
      const [t, b] = pick('sleep', st.today, { at: sl.recBed });
      out.push(item(1, t, b + (sl.isDebt ? ` · มีหนี้การนอนสะสม ${sl.debtHr || 0} ชม.` : ''), '', 'sleep'));
    }
  }
  const caffStartedToday = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(sl.caffOn || '') && sl.caffOn.slice(0, 10) === st.today;
  if (sl.pushCaff && sl.caffCut && !sl.caffLate && !caffStartedToday && toMin(sl.caffCut) != null) {
    const pre = Math.floor((((toMin(sl.caffCut) - 30) + 1440) % 1440) / 30) * 30;
    if (toMin(at) === pre) {
      const [t, b] = pick('caff', st.today, { at: sl.caffCut });
      out.push(item(1, t, b, 'caff=start', 'caff'));
    }
  }

  if (slot === 'morning' && !st.weight && !st.trip) { const [t, b] = pick('weight', st.today); out.push(item(1, t, b, 'add=weight', 'morning')); }
  if (slot === 'noon' && !m.breakfast && !m.lunch) { const [t, b] = pick('noon', st.today); out.push(item(1, t, b, 'chat=1', 'noon')); }
  if (slot === 'evening' && !m.dinner && !after('13:30')) { const [t, b] = pick('evening', st.today); out.push(item(1, t, b + (fb ? ' · ' + fb : ''), 'chat=1', 'evening')); }
  if (slot === 'night') {
    const main = ['breakfast', 'lunch', 'dinner'].filter(k => m[k]).length;
    // ยังไม่จด/จดน้อย = 0.5 ให้มาก่อนเรื่องนอน (1) แต่หลังยา อาหารเสริม และ IF (0)
    if (dow === 0) out.push(item(food ? 1 : 0.5, '📊 สรุปสัปดาห์', weekly(st) + (!food ? ' · วันนี้ยังไม่ได้จด' : ''), food ? '' : 'chat=1', 'week'));
    else if (!food) { const [t, b] = pick(word(st, 'night_none'), st.today); out.push(item(0.5, t, b, 'chat=1', 'night')); }
    else if (main < 2) { const [t, b] = pick(word(st, 'night_few'), st.today, { main }); out.push(item(0.5, t, b + (fb ? ' · ' + fb : ''), 'chat=1', 'night')); }
    else if (inTarget(st)) { const [t, b] = pick('ok', st.today); out.push(item(2, t, b + ` · ${fmt(st.eaten.kcal)}/${fmt(st.target.kcal)} แคล · โปรตีน ${fmt(st.eaten.protein)} ก.` + (st.streak >= 3 ? ` · จดต่อเนื่อง ${st.streak} วัน` : ''), '', 'night')); }
    else if (st.target && st.eaten) out.push(strict(st));
  }
  return out;
}
// โค้ชดุ (ผู้ใช้ขอเอง): จดครบแต่หลุดเป้า → บอกตัวเลขตรงๆ + สั่งสิ่งที่ต้องทำ (ดุแต่ไม่ด่า ไม่ประจาน)
function strict(st) {
  const over = -st.left, pShort = st.pLeft > st.target.protein * 0.1;
  const vars = { over: fmt(over), pLeft: fmt(st.pLeft) };
  const [title, body] = pick(word(st, over > 100 ? 'over' : 'protein'), st.today, vars);
  const lines = [body, `วันนี้ ${fmt(st.eaten.kcal)}/${fmt(st.target.kcal)} แคล · โปรตีน ${fmt(st.eaten.protein)}/${fmt(st.target.protein)} ก.`];
  if (over > 100 && pShort && st.ttc !== true) lines.push(`โปรตีนขาดอีก ${fmt(st.pLeft)} ก.`);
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
  const k = st.left >= 0 ? `เหลือกินได้ ~${fmt(st.left)} แคล` : `เกินเป้ามา ~${fmt(-st.left)} แคล ${st.ttc === true ? 'กินมื้อต่อไปตามปกติได้' : 'ไม่เป็นไร มื้อหน้าเบาๆ'}`;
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
  if (w.days >= 6) parts.push(pick('week_good', st.today)[0]);
  else if (w.days < 5) parts.push(pick(word(st, 'week_low'), st.today)[0]);
  if (st.ttc !== true && w.days && t.kcal && w.kcal > t.kcal * 1.05) parts.push(`เฉลี่ยเกินเป้า ${fmt(w.kcal - t.kcal)} แคล/วัน`);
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
