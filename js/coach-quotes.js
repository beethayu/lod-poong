// ลดพุง: โค้ช/แชต · คำคม · รูปหุ่น · รอบเอว (แยกจาก index.html)
// ===== รอบเอว (Log kind 'waist', ซม.) — วัดตรงสะดือ ทุก 2 สัปดาห์พร้อมรูป =====
const waists = () => logs().filter(l => l.kind === 'waist' && num(l.waist) > 0).sort((a, b) => (a.date + a.time) < (b.date + b.time) ? -1 : 1);
const waistAt = d => { const w = waists().filter(x => x.date <= d).pop(); return w ? num(w.waist) : null; };
let waistIn = '';
function waistMini() {
  const w = waists(), l = w[w.length - 1], f = w[0];
  return `<button class="row wmini" onclick="go('body');setTimeout(()=>{const e=document.getElementById('waistc');if(e)e.scrollIntoView({block:'center'})},60)"><div class="ico">📏</div><div class="grow"><div class="t1">${l ? 'รอบเอว ' + num(l.waist) + ' ซม.' + (f !== l ? ` <small style="color:${num(l.waist) <= num(f.waist) ? 'var(--ok)' : 'var(--warn)'}">${r1(num(l.waist) - num(f.waist)) > 0 ? '+' : ''}${r1(num(l.waist) - num(f.waist))} จากครั้งแรก</small>` : '') : 'ยังไม่ได้วัดรอบเอว'}</div>
    <div class="t2">${l ? dayLabel(l.date) + (dayDiff(l.date, todayIso()) >= 14 ? ' · ครบ 2 สัปดาห์ วัดใหม่ได้' : '') : 'แม่นกว่ารูป บอกไขมันหน้าท้องได้ดี'}</div></div><span>›</span></button>`;
}
function waistCard() {
  const w = waists(), l = w[w.length - 1], f = w[0];
  const hist = w.slice(-6).reverse().map(x => `<div class="wrow"><span>${thDate(x.date)}</span><b>${num(x.waist)} ซม.</b></div>`).join('');
  return `<div class="card pad" id="waistc">
    ${l ? `<div class="wbig"><b>${num(l.waist)}</b> ซม. ${f !== l ? `<span style="color:${num(l.waist) <= num(f.waist) ? 'var(--ok)' : 'var(--warn)'}">${r1(num(l.waist) - num(f.waist)) > 0 ? '+' : ''}${r1(num(l.waist) - num(f.waist))} ซม. จาก ${thDate(f.date)}</span>` : ''}</div>
      <div class="t2" style="white-space:normal">เกณฑ์ผู้ชายเอเชีย ไม่เกิน 90 ซม. (IDF 2006) · ${num(l.waist) > 90 ? 'อีก ' + r1(num(l.waist) - 90) + ' ซม.' : 'ผ่านเกณฑ์แล้ว 🎉'}</div>` : ''}
    <div class="wform"><input type="text" inputmode="decimal" placeholder="${l ? num(l.waist) : 'เช่น 110'}" value="${esc(waistIn)}" oninput="waistIn=this.value"><span>ซม.</span><button class="btn pri" onclick="saveWaist()">บันทึก</button></div>
    <div class="note2" style="margin-top:8px">วัดตอนเช้าก่อนกิน สายวัดผ่านสะดือ ขนานพื้น หายใจออกสบาย ๆ ไม่แขม่วท้อง · วัดทุก 2 สัปดาห์พร้อมถ่ายรูป</div>
    ${hist ? `<div class="whist">${hist}</div>` : ''}</div>`;
}
function saveWaist() {
  const v = num(waistIn); if (v < 40 || v > 250) return alert('ใส่รอบเอวเป็นเซนติเมตร เช่น 110');
  const o = { log_id: newLogId(), date: todayIso(), time: nowHM(), kind: 'waist', name: 'รอบเอว', waist: Math.round(v * 10) / 10, source: 'tap' };
  waistIn = ''; sync('saveLog', [o], () => D.log.push(o)); toast('📏 บันทึกรอบเอวแล้ว');
}

// ===== AI เทียบรูปหุ่น (comparePhotos ใน Coach.gs) =====
let pcBusy = false;
function pcBlock(a, b) {
  const r = S().pc_last, mine = r && r.a === a.photo_id && r.b === b.photo_id;
  if (!D.gemini) return '';
  const res = mine ? `<div class="pcres ${r.comparable ? '' : 'no'}"><div class="kick">🤖 โค้ชเทียบ ${thDate(r.dA)} → ${thDate(r.dB)}</div><div class="ph">${esc(r.head)}</div>
      ${(r.changes || []).length ? `<ul>${r.changes.map(c => `<li>${esc(c)}</li>`).join('')}</ul>` : ''}${r.tip ? `<div class="note2">📷 ${esc(r.tip)}</div>` : ''}
      <div class="note2">AI ดูจากรูปเท่านั้น ไม่บอก % ไขมัน · ตัวเลขจริงดูจากน้ำหนัก + รอบเอว</div></div>` : '';
  return `<div class="card pad" style="margin-top:10px">${res}${pcBusy ? `<div class="aiwork"><b>🤖 โค้ชกำลังเทียบรูป…</b><small>ประมาณ 10–30 วินาที · ใช้แอปส่วนอื่นต่อได้เลย</small><i></i></div>`
    : `<button class="btn ${mine ? '' : 'pri'} full" style="margin-top:${mine ? 10 : 0}px" onclick="pcRun('${a.photo_id}','${b.photo_id}')">🤖 ${mine ? 'ให้โค้ชเทียบใหม่' : 'ให้โค้ชเทียบ 2 รูปนี้'}</button>`}</div>`;
}
function pcRun(a, b) {
  const pa = (D.photos || []).find(p => p.photo_id === a), pb = (D.photos || []).find(p => p.photo_id === b); if (!pa || !pb) return;
  const wAt = d => { const w = dailyWeights().filter(x => x.date <= d).pop(); return w ? w.w : ''; };
  pcBusy = true; keepScroll();
  api('comparePhotos', [a, b, { wA: wAt(pa.date), wB: wAt(pb.date), waistA: waistAt(pa.date) || '', waistB: waistAt(pb.date) || '' }])
    .then(r => { pcBusy = false; D.settings.pc_last = r; lsSet(DATA_STORE, JSON.stringify(D)); keepScroll(); })
    .catch(e => { pcBusy = false; keepScroll(); alert(e.message || 'เทียบไม่สำเร็จ ลองใหม่'); });
}

// ---------- การ์ดโค้ช ----------
const COACH_SVG = `<svg class="coach-svg" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><defs><clipPath id="c2"><rect width="100" height="100" rx="24"/></clipPath></defs><g clip-path="url(#c2)"><rect width="100" height="100" fill="#E8F1F5"/><path d="M12 96C12 76 28 66 50 66C72 66 88 76 88 96V100H12V96Z" fill="#F8FAFC"/><polygon points="35,66 65,66 50,94" fill="#60A5FA"/><rect x="42" y="54" width="16" height="15" rx="6" fill="#F0C299"/><polygon points="37,65 50,68 43,78 33,72" fill="#93C5FD"/><polygon points="63,65 50,68 57,78 67,72" fill="#93C5FD"/><polygon points="46,68 54,68 52,73 48,73" fill="#475569"/><polygon points="48,73 52,73 54,88 50,94 46,88" fill="#475569"/><polygon points="35,66 42,76 38,80 44,86 35,96 27,76" fill="#E2E8F0"/><polygon points="65,66 58,76 62,80 56,86 65,96 73,76" fill="#E2E8F0"/><path d="M33 67C28 73 26 81 26 87" fill="none" stroke="#94A3B8" stroke-width="2.5" stroke-linecap="round"/><circle cx="26" cy="88" r="4" fill="#CBD5E1"/><circle cx="26" cy="88" r="1.8" fill="#94A3B8"/><path d="M67 67L70 74" fill="none" stroke="#94A3B8" stroke-width="2.5" stroke-linecap="round"/><path d="M64 89C62 81 65 74 71 74C77 74 79 81 77 88" fill="none" stroke="#94A3B8" stroke-width="2.4" stroke-linecap="round"/><circle cx="64" cy="89.5" r="2" fill="#475569"/><circle cx="77" cy="88.5" r="2" fill="#475569"/><ellipse cx="30.5" cy="40" rx="3.5" ry="5.5" fill="#F0C299"/><ellipse cx="69.5" cy="40" rx="3.5" ry="5.5" fill="#F0C299"/><path d="M31 35C31 20 69 20 69 35V41C69 53 60.5 60 50 60C39.5 60 31 53 31 41V35Z" fill="#FAD7B4"/><path d="M30 37C29 20 40 12 52 12C63 12 71 19 70 37C68 28 65 24 61 22C54 27 42 27 35 29C32 30 31 33 30 37Z" fill="#4A4A4A"/><path d="M38 35.5C40 34 43 34 45 35.2" fill="none" stroke="#4A4A4A" stroke-width="2.2" stroke-linecap="round"/><path d="M55 35.2C57 34 60 34 62 35.5" fill="none" stroke="#4A4A4A" stroke-width="2.2" stroke-linecap="round"/><circle cx="41.5" cy="40.5" r="2.7" fill="#262A2E"/><circle cx="58.5" cy="40.5" r="2.7" fill="#262A2E"/><circle cx="42.4" cy="39.6" r="0.9" fill="#FFFFFF"/><circle cx="59.4" cy="39.6" r="0.9" fill="#FFFFFF"/><path d="M44.5 49.5C47 52.2 53 52.2 55.5 49.5" fill="none" stroke="#B87A56" stroke-width="2.3" stroke-linecap="round"/></g></svg>`;
const COACH_SVG_SM = `<span class="coach-ico">${COACH_SVG}</span>`;
function parseTip(t) {
  if (!t) return null;
  try { const o = JSON.parse(t); if (o && (o.head || o.body)) return o; } catch (e) {}
  return { head: '', body: String(t) };
}
// จดอาหารติดกันกี่วัน (นับวันนี้ถ้าจดแล้ว ไม่งั้นนับถึงเมื่อวาน)
function streak() {
  const td = todayIso(), has = d => logs().some(l => l.date === d && l.kind === 'food');
  let d = has(td) ? td : addDays(td, -1), n = 0;
  while (has(d) && n < 999) { n++; d = addDays(d, -1); }
  return n;
}
function proteinDays(tg) {
  let hit = 0, seen = 0;
  for (let i = 1; i <= 7; i++) { const d = addDays(todayIso(), -i), t = totals(dayLogs(d)); if (t.n && !partialDay(d, tg)) { seen++; if (t.protein >= tg.protein * 0.9) hit++; } }
  return { hit, seen };
}
let coachInfoOpen = false;
function coachCard(tg, inCoachTab) {
  const s = S(), td = todayIso(), lw = latestW(), dw = dailyWeights();
  const tip = parseTip(D.tip);
  let head = '', body = '';
  if (!D.gemini) body = 'ใส่รหัส Gemini ในตั้งค่า (⚙️) เพื่อเปิดโค้ช AI';
  else if (tip) { head = tip.head; body = tip.body; }
  else if (tipState === 'err') body = `โหลดคำแนะนำไม่ได้ <a class="lnk" onclick="tipState='';maybeTip(true)">ลองใหม่</a>`;
  else body = '<span class="spin sm"></span> โค้ชกำลังดูข้อมูลวันนี้…';
  const st = streak(), pd = proteinDays(tg);
  const badges = [];
  if (st) badges.push(`<span class="badge fire">🔥 จดติดกัน ${st} วัน</span>`);
  if (pd.seen) badges.push(`<span class="badge pro">🎯 โปรตีนถึงเป้า ${pd.hit}/${pd.seen} วัน</span>`);
  if (toughDay(tg)) badges.push(`<span class="badge pro" style="background:#EEF0FD;color:#353A99">💪 เมื่อวานนอนน้อย แต่คุมอาหารอยู่</span>`);
  let goal = '';
  if (lw && dw.length) {
    const start = dw[0].w, g = num(s.goal_weight), span = start - g;
    const pct = span > 0 ? Math.max(0, Math.min(1, (start - lw.weight) / span)) : 0;
    goal = `<div class="goal"><div class="gl"><span>เริ่ม ${start}</span><b>ล่าสุด ${lw.weight} กก. · มาแล้ว ${Math.round(pct * 100)}%</b><span>เป้า ${g}</span></div>
      <div class="gbar"><i style="width:${pct * 100}%"></i><em style="left:${pct * 100}%"></em></div>
      <div class="gl"><span>${lw.weight > g ? 'เหลืออีก ' + r1(lw.weight - g) + ' กก.' : 'ถึงเป้าแล้ว 🎉'}</span><span>${tg.days ? 'ถึงเป้าราว ' + thDate(addDays(td, tg.days)) : ''}</span></div></div>`;
  }
  const h = Number(nowHM().split(':')[0]);
  const q = h < 10 ? 'มื้อเช้ากินอะไรดี' : h < 15 ? 'มื้อกลางวันกินอะไรดี' : h < 21 ? 'เย็นนี้กินอะไรดี' : 'สรุปวันนี้';
  return `<div class="coach">
      <div class="top"><div class="av">${COACH_SVG}</div><div class="grow">
        <div class="who">โค้ชวันนี้${D.gemini && tip ? ` · <a class="lnk" style="font-size:12.5px" onclick="maybeTip(true)">↻</a>` : ''}</div>
        ${head ? `<div class="head">${esc(head)}</div>` : ''}<div class="body">${tip ? esc(body) : body}</div></div></div>
      ${badges.length ? `<div class="chipsrow">${badges.join('')}</div>` : ''}
      ${inCoachTab ? '' : quoteBox(tg)}
      ${goal}
      <div class="ask">${inCoachTab ? `<button onclick="sendChat('${q}')">🍽️ ${q}</button><button onclick="sendChat('สรุปวันนี้')">📊 สรุปวันนี้</button>` : `<button onclick="go('coach')">💬 ถามโค้ช</button><button onclick="go('coach');sendChat('${q}')">🍽️ ${q}</button>`}</div>
    </div>`;
}
function coachSummaryCard(tg) {
  if (coachInfoOpen) {
    return `<div class="coach-sum"><div class="foldhd"><h3>${COACH_SVG_SM} คำแนะนำรายวัน · เป้าน้ำหนัก</h3><button class="foldbtn" onclick="coachInfoOpen=false;keepScroll()">ยุบ ▴</button></div>${coachCard(tg, true)}</div>`;
  }
  const tip = parseTip(D.tip), st = streak(), pd = proteinDays(tg), lw = latestW();
  const title = tip && tip.head ? 'โค้ชวันนี้: ' + tip.head : 'โค้ชวันนี้ · คำแนะนำรายวัน';
  const parts = [];
  if (st) parts.push('🔥 จดติดกัน ' + st + ' วัน');
  if (pd.seen) parts.push('🎯 โปรตีน ' + pd.hit + '/' + pd.seen + ' วัน');
  if (lw) parts.push('น้ำหนัก ' + lw.weight + ' กก.');
  const sub = parts.length ? parts.join(' · ') : (tip && tip.body ? tip.body : 'แตะกางดูคำแนะนำรายวันและเป้าน้ำหนัก');
  return `<div class="coach-sum"><button class="foldbar" onclick="coachInfoOpen=true;keepScroll()"><div class="ico">${COACH_SVG_SM}</div><div class="fmeta"><div class="ft1">${esc(title)}</div><div class="ft2">${esc(sub)}</div></div><span class="foldchev">▾</span></button></div>`;
}
function quoteTodayCard(tg) {
  const p = qPick(tg);
  if (!p) {
    return `<div class="qcard"><div class="qcard-bd"><div class="qmk">“</div><div class="grow"><div class="qth">คำคมวันนี้</div><div class="qwho">กำลังโหลดคลังคำคม…</div></div></div>
      <div class="qcard-ft"><a class="qlnk" onclick="go('quotes')">คลังคำคม ›</a><button class="qibtn chat" onclick="go('coach')">💬 โค้ช</button></div></div>`;
  }
  const q = p.q, fav = (S().q_fav || []).includes(q.id), act = p.hit ? p.c.act : q.do, nw = qAll().filter(qPending).length;
  const qid = esc(String(q.id || '')).replace(/'/g, "\\'");
  return `<div class="qcard">
      <div class="qcard-bd">
        ${q.big ? `<div class="qbig">${esc(q.big)}</div>` : '<div class="qmk">“</div>'}
        <div class="grow">
          <div class="qth">${esc(q.th)}</div>
          <div class="qwho">— ${qWho(q)}</div>
          ${act ? `<div class="qdo"><b>วันนี้</b> ${esc(act)}</div>` : ''}
        </div>
      </div>
      <div class="qcard-ft">
        <button class="qibtn star ${fav ? 'on' : ''}" aria-label="${fav ? 'เอาดาวออก' : 'ติดดาว'}" onclick="qSet('q_fav','${qid}',${!fav})">${fav ? '★' : '☆'}</button>
        <button class="qibtn" aria-label="เปลี่ยนคำคม" onclick="qOff++;keepScroll()">↻ เปลี่ยน</button>
        <a class="qlnk" onclick="go('quotes')">${nw ? `ใหม่ ${nw} · ` : ''}ทั้งหมด ›</a>
        <button class="qibtn chat" onclick="go('coach')">💬 โค้ช</button>
      </div>
    </div>`;
}

// ===== คำคม (quotes.json ใน repo · งานรายสัปดาห์เติมของใหม่ added=วันที่ → รอผู้ใช้กด ✓/✗) =====
// Settings: q_fav [id] ติดดาว (ขึ้นบ่อยขึ้น) · q_ok [id] เก็บของใหม่ · q_no [id] ไม่เอา · my_q [{id, th, who, src}] เพิ่มเอง
let QUOTES = null, qOff = 0, qOpen = '', qCat = 'all', qAdd = false;
try { QUOTES = JSON.parse(lsGet('lp_quotes') || 'null'); } catch (e) { QUOTES = null; }
function loadQuotes() {
  fetch('quotes.json?v=' + Date.now(), { cache: 'no-store' }).then(r => r.json()).then(q => {
    if (!Array.isArray(q)) return; QUOTES = q; lsSet('lp_quotes', JSON.stringify(q));
    if (D && !D.needsSetup && (tab === 'today' || tab === 'sum' || tab === 'quotes')) keepScroll();
  }).catch(() => {});
}
const Q_CAT = { habit: 'นิสัย', eat: 'การกิน', grit: 'ความอดทน', sleep: 'การนอน', move: 'ออกกำลัง', num: 'ตัวเลขจากงานวิจัย', mine: 'ของฉัน' };
const qh = id => [...String(id)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7);
function qAll() { return (QUOTES || []).concat((S().my_q || []).map(q => Object.assign({ cat: 'mine' }, q))); }
function qPending(q) { const s = S(); return !!q.added && !(s.q_ok || []).includes(q.id) && !(s.q_no || []).includes(q.id); }
function qPool() { const no = S().q_no || []; return qAll().filter(q => !no.includes(q.id) && !qPending(q)).sort((a, b) => qh(a.id) - qh(b.id)); }
// เหตุผลที่เลือกให้วันนี้ (ใช้ตัวเลขจริง) — นอนน้อย > โปรตีนขาด > เดินน้อย > จดติดกัน
function qCtx(tg) {
  const td = todayIso(), yd = addDays(td, -1), sl = gv(dailyOf(td), 'sleep_min');
  if (sl && sl < 360) return { tag: 'sleep_short', why: 'เมื่อคืนนอน ' + sleepTxt(sl), act: 'คืนนี้ปิดจอก่อนนอน 30 นาที ให้ได้ 7 ชม.' };
  const t = dayT(yd);
  if (t.n && !partialDay(yd, tg) && tg.protein && t.protein < tg.protein * 0.9) return { tag: 'protein_low', why: `เมื่อวานโปรตีน ${fmt(t.protein)} จากเป้า ${fmt(tg.protein)} ก.`, act: 'มื้อแรกวันนี้เน้นโปรตีน 30 ก. ขึ้นไป' };
  const ys = gv(dailyOf(yd), 'steps');
  if (ys != null && ys < 5000) return { tag: 'steps_low', why: `เมื่อวานเดิน ${fmt(ys)} ก้าว`, act: 'เดินหลังมื้อเที่ยง 10 นาที' };
  const st = streak(); if (st >= 2) return { tag: 'streak', why: `คุณจดติดกัน ${st} วันแล้ว`, act: `จดให้ครบทุกมื้อ เป็นวันที่ ${st + 1} ติดกัน` };
  return { tag: '' };
}
// เปลี่ยนเองทุกวัน: วนตามลำดับคงที่ (ครบทุกอันก่อนซ้ำ) · ที่ติดดาวแทรกอีกรอบ · วันที่เข้าเงื่อนไขเลือกจากหมวดนั้นก่อน · แตะ = อันถัดไป
function qPick(tg) {
  const pool = qPool(); if (!pool.length) return null;
  const fav = S().q_fav || [], c = qCtx(tg), n = Math.round(Date.parse(todayIso() + 'T12:00:00') / 864e5) + qOff;
  const list = pool.concat(pool.filter(q => fav.includes(q.id)));
  const m = c.tag && !qOff ? pool.filter(q => (q.tags || []).includes(c.tag)) : [];
  const q = m.length ? m[n % m.length] : list[((n % list.length) + list.length) % list.length];
  return { q, c, hit: !!m.length };
}
// คำคมที่แสดงอยู่ในการ์ดโค้ชตอนนี้ (รวมที่แตะเปลี่ยนแล้ว) → ส่งให้โค้ชเห็น คุยต่อจากคำคมได้ · ไม่มี/ผิดพลาด = null
function quoteCtx() {
  try {
    if (!QUOTES) return null;
    const p = qPick(calcTarget(S())); if (!p) return null;
    const q = p.q, act = p.hit ? p.c.act : q.do;
    return { th: q.th, en: q.en || '', who: q.who || '', src: q.src || '', year: q.year || '', easy: q.easy || '', act: act || '', why: p.hit ? p.c.why : '' };
  } catch (e) { return null; }
}
const qWho = q => esc(q.who || '') + (q.src ? ' · ' + esc(q.src) : '') + (q.year ? ' (' + esc(String(q.year)) + ')' : '');
function quoteBox(tg) {
  const p = qPick(tg); if (!p) return '';
  const q = p.q, act = p.hit ? p.c.act : q.do, nw = qAll().filter(qPending).length;
  return `<div class="qbox" onclick="qOff++;keepScroll()">
      ${q.big ? `<div class="qbig">${esc(q.big)}</div>` : '<div class="qmk">“</div>'}
      <div class="grow"><div class="qth">${esc(q.th)}</div>${q.en ? `<div class="qen">“${esc(q.en)}”</div>` : ''}<div class="qwho">— ${qWho(q)}</div>
        ${q.easy ? `<div class="qeasy"><b>พูดง่าย ๆ</b> ${esc(q.easy)}</div>` : ''}${act ? `<div class="qdo"><b>วันนี้</b> ${esc(act)}</div>` : ''}
        <div class="qft"><span>แตะ = อันถัดไป</span><a class="lnk" onclick="event.stopPropagation();go('quotes')">${nw ? `ใหม่ ${nw} · ` : ''}ดูทั้งหมด ›</a></div></div></div>`;
}
function qSet(k, id, on) {
  const l = (S()[k] || []).filter(x => x !== id).concat(on ? [id] : []);
  sync('saveSettings', [{ [k]: l }], () => { D.settings[k] = l; }); keepScroll();
}
function qJudge(id, ok) { qSet(ok ? 'q_ok' : 'q_no', id, true); toast(ok ? '✓ เก็บไว้ในคลังแล้ว' : 'ตัดออกแล้ว'); }
function qDelMine(id) { if (!confirm('ลบคำคมนี้?')) return; const l = (S().my_q || []).filter(q => q.id !== id); sync('saveSettings', [{ my_q: l }], () => { D.settings.my_q = l; }); qOpen = ''; keepScroll(); }
function qSave() {
  const g = id => (document.getElementById(id).value || '').trim(), th = g('qa_th');
  if (!th) return toast('ใส่ข้อความคำคมก่อน');
  const l = (S().my_q || []).concat([{ id: 'm' + Date.now(), th, who: g('qa_who') || 'ไม่ระบุ', src: g('qa_src') }]);
  sync('saveSettings', [{ my_q: l }], () => { D.settings.my_q = l; }); qAdd = false; qCat = 'mine'; keepScroll();
}
function qFull(q, extra) {
  const fav = (S().q_fav || []).includes(q.id);
  return `<div class="qfull"><div class="qtop">${q.big ? `<span class="qbig sm">${esc(q.big)}</span>` : ''}<div class="grow qth">${esc(q.th)}</div>
      <button class="qstar ${fav ? 'on' : ''}" aria-label="ติดดาว" onclick="qSet('q_fav','${q.id}',${!fav})">${fav ? '★' : '☆'}</button></div>
    ${q.en ? `<div class="qen">“${esc(q.en)}”</div>` : ''}${q.easy ? `<div class="qeasy"><b>พูดง่าย ๆ</b> ${esc(q.easy)}</div>` : ''}${extra || ''}
    <div class="qsrc">${qWho(q)}${q.about ? '<br>' + esc(q.about) : ''}</div></div>`;
}
function qHtml() {
  const s = S(), all = qAll(), fav = s.q_fav || [], no = s.q_no || [], pend = all.filter(qPending), pool = qPool();
  const tg = calcTarget(S()), p = qPick(tg);
  const cats = [['all', 'ทั้งหมด'], ['fav', '⭐ ที่ชอบ']].concat(Object.keys(Q_CAT).filter(k => pool.some(q => q.cat === k)).map(k => [k, Q_CAT[k]]));
  const row = q => {
    const on = qOpen === q.id;
    return `<button class="row qrow" onclick="qOpen=qOpen==='${q.id}'?'':'${q.id}';keepScroll()"><div class="grow" style="min-width:0"><div class="t1">${q.big ? '<b style="color:#8A5300">' + esc(q.big) + '</b> ' : ''}${esc(q.th)}</div><div class="t2">${esc(q.who || '')}${q.year ? ' · ' + q.year : ''}</div></div>
      ${fav.includes(q.id) ? '<span style="color:#C98A00">★</span>' : ''}<span class="t2">${on ? '▴' : '›'}</span></button>
      ${on ? qFull(q, `<div class="qact">${q.cat === 'mine' ? `<button class="btn sm red" onclick="qDelMine('${q.id}')">ลบ</button>` : `<button class="btn sm" onclick="qSet('q_no','${q.id}',true)">ไม่เอาอันนี้</button>`}</div>`) : ''}`;
  };
  const shown = qCat === 'all' ? pool : qCat === 'fav' ? pool.filter(q => fav.includes(q.id)) : pool.filter(q => q.cat === qCat);
  const groups = Object.keys(Q_CAT).map(k => [k, shown.filter(q => q.cat === k)]).filter(g => g[1].length);
  return `<div class="hd"><div class="hd-in"><div class="hd-top"><button class="hd-btn" onclick="go('sum')">‹</button><div class="grow"><div class="hd-title">คลังคำคม</div><div class="hd-sub">${pool.length} คำคม · ติดดาว ${fav.filter(id => pool.some(q => q.id === id)).length}</div></div><button class="hd-btn" onclick="qAdd=!qAdd;keepScroll()" aria-label="เพิ่มคำคม">＋</button></div>
      <div class="qchips">${cats.map(c => `<button class="chip ${qCat === c[0] ? 'on' : ''}" onclick="qCat='${c[0]}';qOpen='';keepScroll()">${c[1]}</button>`).join('')}</div></div></div>
    <div class="wrap">
      ${qAdd ? `<div class="sec"><h3>➕ เพิ่มคำคมของฉัน</h3></div><div class="card pad">
        <label class="t2">ข้อความ</label><textarea id="qa_th" class="qin" rows="3" placeholder="คำคมที่ชอบ"></textarea>
        <label class="t2" style="display:block;margin-top:10px">ใครพูด</label><input id="qa_who" class="qin" placeholder="เช่น ชื่อคน">
        <label class="t2" style="display:block;margin-top:10px">ที่มา (ถ้ามี)</label><input id="qa_src" class="qin" placeholder="หนังสือ / คลิป / ปี">
        <div class="qact"><button class="btn" style="flex:1" onclick="qAdd=false;keepScroll()">ยกเลิก</button><button class="btn pri" style="flex:1" onclick="qSave()">บันทึก</button></div></div>` : ''}
      ${pend.length ? `<div class="sec"><h3>✨ ใหม่สัปดาห์นี้ · ${pend.length}</h3><span class="sm">เก็บอันที่ชอบ</span></div><div class="card">${pend.map(q => qFull(q, `<div class="qact"><button class="btn sm" style="flex:1" onclick="qJudge('${q.id}',false)">✗ ไม่เอา</button><button class="btn sm pri" style="flex:1" onclick="qJudge('${q.id}',true)">✓ เก็บ</button></div>`)).join('')}</div>` : ''}
      ${p && qCat === 'all' ? `<div class="sec"><h3>วันนี้</h3></div><div class="card">${qFull(p.q, `${p.hit ? `<div class="qdo"><b>ทำไมเลือกให้วันนี้</b> ${esc(p.c.why)}</div>` : ''}${(p.hit ? p.c.act : p.q.do) ? `<div class="qdo"><b>วันนี้</b> ${esc(p.hit ? p.c.act : p.q.do)}</div>` : ''}`)}</div>` : ''}
      ${groups.map(g => `<div class="sec"><h3>${Q_CAT[g[0]]} · ${g[1].length}</h3></div><div class="card">${g[1].map(row).join('')}</div>`).join('') || `<div class="empty">${qCat === 'fav' ? 'ยังไม่ได้ติดดาว — แตะคำคมแล้วกด ☆' : 'ยังไม่มีคำคม'}</div>`}
      ${no.length ? `<div class="t2" style="text-align:center;margin:14px 0">ตัดออกไว้ ${no.length} อัน · <a class="lnk" onclick="sync('saveSettings',[{q_no:[]}],()=>{D.settings.q_no=[]});keepScroll()">เอากลับมาทั้งหมด</a></div>` : ''}
      <div class="t2" style="text-align:center;margin:10px 0 24px">คำคมจากหนังสือ/งานวิจัยต้นฉบับ เช็กที่มาแล้วทุกอัน · ของใหม่มาทุกวันอาทิตย์</div>
    </div>`;
}

// ---------- รูปหุ่น ----------
const POSES = [['front', 'หน้า'], ['side', 'ข้าง'], ['back', 'หลัง']];
const bodySil = fill => `<svg viewBox="0 0 60 100"><circle cx="30" cy="13" r="9" fill="${fill}"/><path d="M14 30q16-8 32 0l4 32h-8l-2 34h-8l-2-22-2 22h-8l-2-34h-8z" fill="${fill}"/></svg>`;
const photosOf = pose => (D.photos || []).filter(p => p.pose === pose).sort((a, b) => a.date < b.date ? -1 : 1);
let upPose = '', upBusy = {};
function slotHtml(pose, name, p, act) {
  const busyNow = upBusy[pose];
  return `<button class="pslot ${p && p.thumb ? 'has' : ''}" onclick="${act}">${p && p.thumb ? `<img src="data:image/jpeg;base64,${p.thumb}">` : bodySil('#F2C9AE')}
    ${busyNow ? '<div class="pbusy"><span class="spin sm"></span></div>' : ''}<span>${name}${p ? ' · ' + thDate(p.date).replace(/ \d+$/, '') : ''}</span></button>`;
}
function nextPhotoDate() {
  const all = (D.photos || []).map(p => p.date).sort();
  return all.length ? addDays(all[all.length - 1], 14) : todayIso();
}
function bodyCard() {
  const nx = nextPhotoDate(), due = nx <= todayIso();
  return `<div class="card bodycard"><div class="pgrid">${POSES.map(([k, n]) => { const l = photosOf(k); return slotHtml(k, n, l[l.length - 1], `takePhoto('${k}')`); }).join('')}</div>
    <div class="prow2"><div class="grow t2" style="white-space:normal">ถ่ายทุก 2 สัปดาห์ · ครั้งถัดไป <b style="color:${due ? '#C2410C' : 'var(--ink)'}">${due ? 'วันนี้' : thDate(nx)}</b></div>
      <button class="btn sm photo-btn" onclick="go('body')">📷 ${due ? 'ถ่ายรูปหุ่น' : 'ดูทั้งหมด'}</button></div>${waistMini()}</div>`;
}
function takePhoto(pose) { upPose = pose; document.getElementById('bodyFile').click(); }
function makeThumb(file) {
  return new Promise((ok, bad) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const one = (max, q) => { const sc = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas');
        c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        return c.toDataURL('image/jpeg', q).split(',')[1]; };
      const full = one(1600, 0.82), thumb = one(260, 0.7);
      URL.revokeObjectURL(url); ok({ full, thumb });
    };
    img.onerror = () => { URL.revokeObjectURL(url); bad(new Error('เปิดรูปไม่ได้')); };
    img.src = url;
  });
}
function onBodyFile(inp) {
  const f = (inp.files || [])[0]; inp.value = '';
  if (!f || !upPose) return;
  const pose = upPose, date = todayIso();
  makeThumb(f).then(({ full, thumb }) => {
    // โชว์รูปย่อทันที แล้วอัปโหลดเบื้องหลัง
    D.photos = (D.photos || []).filter(p => !(p.date === date && p.pose === pose)).concat([{ photo_id: 'tmp', date, pose, file_id: '', thumb }]);
    upBusy[pose] = true; keepScroll();
    return api('savePhoto', [date, pose, full, thumb]).then(d => { upBusy[pose] = false; setData(d); keepScroll(); toast('📸 บันทึกรูปแล้ว'); });
  }).catch(e => { upBusy[pose] = false; keepScroll(); handleErr(e); });
}

// แท็บรูปหุ่น: เทียบรูปแรก (หรือที่เลือก) กับล่าสุด
let bPose = 'front', bLeft = '';
function bodyHtml() {
  const list = photosOf(bPose), last = list[list.length - 1];
  const left = list.find(p => p.photo_id === bLeft) || list[0];
  const wAt = d => { const w = dailyWeights().filter(x => x.date <= d).pop(); return w ? w.w + ' กก.' : ''; };
  const pic = (p, label) => p ? `<div class="cmp"><div class="cimg" id="ci_${p.photo_id}">${p.thumb ? `<img src="data:image/jpeg;base64,${p.thumb}">` : '<span class="spin sm"></span>'}</div>
      <div class="t1" style="text-align:center">${label}</div><div class="t2" style="text-align:center">${thDate(p.date)} · ${wAt(p.date)}</div>
      <button class="btn sm red" style="display:block;margin:6px auto 0" onclick="delPhoto('${p.photo_id}')">🗑️ ลบรูปนี้</button></div>` : '';
  setTimeout(() => [left, last].forEach(p => p && p.file_id && loadFull(p)), 0);
  return `<div class="hd"><div class="hd-in"><div class="hd-top"><button class="hd-btn" onclick="go('today')">‹</button><div class="hd-title">รูปหุ่น</div></div>
      <div class="seg-dk">${POSES.map(([k, n]) => `<button class="${bPose === k ? 'on' : ''}" onclick="bPose='${k}';bLeft='';render()">${n} (${photosOf(k).length})</button>`).join('')}</div></div></div>
    <div class="wrap">
      <div class="card bodycard" style="margin-top:12px"><div class="pgrid">${POSES.map(([k, n]) => { const l = photosOf(k); return slotHtml(k, n, l[l.length - 1], `takePhoto('${k}')`); }).join('')}</div>
        <div class="prow2"><div class="grow t2" style="white-space:normal">แตะช่องเพื่อถ่าย/เลือกรูปของวันนี้ · ยืนท่าเดิม แสงเดิม ตอนเช้าก่อนกิน</div></div></div>
      ${list.length ? `<div class="sec"><h3>เทียบ${(POSES.find(x => x[0] === bPose) || [])[1]}</h3></div>
        <div class="card pad"><div class="cmpgrid">${pic(left, list.length > 1 ? 'ก่อน' : 'รูปเดียว')}${list.length > 1 ? pic(last, 'ล่าสุด') : ''}</div>
          ${list.length > 2 ? `<div class="flbl" style="margin-top:12px">เปลี่ยนรูปฝั่งซ้าย</div><div class="hscroll">${list.slice(0, -1).map(p => `<button class="chip ${p === left ? 'on' : ''}" onclick="bLeft='${p.photo_id}';render()">${thDate(p.date)}</button>`).join('')}</div>` : ''}
          </div>`
        : `<div class="empty">ยังไม่มีรูปท่านี้ — แตะช่องด้านบนเพื่อถ่าย</div>`}
      ${list.length > 1 && left !== last ? pcBlock(left, last) : ''}
      <div class="sec"><h3>📏 รอบเอว</h3></div>${waistCard()}
    </div>`;
}
const PHOTO_KEEP = 40;
let photoDb = null;
function photoDbOpen() {
  if (!photoDb) photoDb = new Promise((ok, bad) => {
    try {
      const rq = indexedDB.open('lp_photos', 1);
      rq.onupgradeneeded = () => rq.result.createObjectStore('lp_photos', { keyPath: 'id' });
      rq.onsuccess = () => ok(rq.result);
      rq.onerror = () => bad(rq.error);
    } catch (e) { bad(e); }
  });
  return photoDb;
}
function photoGet(id) {
  return photoDbOpen().then(db => new Promise(ok => {
    const rq = db.transaction('lp_photos').objectStore('lp_photos').get(id);
    rq.onsuccess = () => ok(rq.result ? rq.result.src : null);
    rq.onerror = () => ok(null);
  })).catch(() => null);
}
function photoPut(id, src) {
  if (!id || !src) return Promise.resolve();
  return photoDbOpen().then(db => new Promise(ok => {
    const tx = db.transaction('lp_photos', 'readwrite'), st = tx.objectStore('lp_photos');
    st.put({ id, src, at: Date.now() });
    const all = st.getAll();
    all.onsuccess = () => {
      const rows = all.result.sort((a, b) => b.at - a.at);
      rows.slice(PHOTO_KEEP).forEach(r => st.delete(r.id));
    };
    tx.oncomplete = () => ok(); tx.onerror = () => ok(); tx.onabort = () => ok();
  })).catch(() => {});
}
function photoDel(id) {
  if (!id) return Promise.resolve();
  return photoDbOpen().then(db => new Promise(ok => {
    const tx = db.transaction('lp_photos', 'readwrite');
    tx.objectStore('lp_photos').delete(id);
    tx.oncomplete = () => ok(); tx.onerror = () => ok(); tx.onabort = () => ok();
  })).catch(() => {});
}
const fullCache = {};
function loadPhoto(fileIds, i) {
  const id = String(fileIds).split(',')[i];
  if (fullCache[id]) return Promise.resolve(fullCache[id]);
  return photoGet(id).then(hit => {
    if (hit) return (fullCache[id] = hit);
    return api('getPhoto', [fileIds, i]).then(r => {
      const src = `data:${r.mime};base64,${r.b64}`;
      fullCache[id] = src; photoPut(id, src); return src;
    });
  });
}
function loadFull(p) {
  const put = src => { const el = document.getElementById('ci_' + p.photo_id); if (el) el.innerHTML = `<img src="${src}">`; };
  loadPhoto(p.file_id, 0).then(put).catch(() => {});
}
function cacheSentPhotos(d, imgs) {
  try {
    const m = d && d.sent && d.sent.msg_id, row = m && (D.chat || []).find(c => c.msg_id === m);
    const ids = String((row && row.photo_id) || (d && d.sent && d.sent.photo_id) || '').split(',').filter(Boolean);
    ids.forEach((id, i) => { if (imgs[i]) { const src = 'data:image/jpeg;base64,' + imgs[i]; fullCache[id] = src; photoPut(id, src); } });
  } catch (e) {}
}
function delPhoto(id) {
  if (!confirm('ลบรูปนี้?')) return;
  const row = (D.photos || []).find(x => x.photo_id === id);
  const fids = String((row && row.file_id) || '').split(',').filter(Boolean);
  run('deletePhoto', [id], 'กำลังลบ…', () => {
    fids.forEach(fid => { delete fullCache[fid]; photoDel(fid); });
    bLeft = ''; toast('ลบแล้ว');
  });
}

let tipState = '';
// สถานะวันนี้ที่โค้ชควรรู้: o = แคลเกิน, n = เหลือ < 200 · p = โปรตีนขาด ≥ 15 ก.
function tipKey() {
  const tg = calcTarget(S()), td = todayIso(), t = dayT(td), left = tg.kcal + exBack(exAll(t)) - t.kcal;
  if (!t.n) return td;
  return td + '|' + (left < 0 ? 'o' : left < 200 ? 'n' : 'k') + (tg.protein - t.protein >= 15 ? 'p' : '');
}
function maybeTip(force) {
  if (!D || !D.gemini || tipState === 'loading' || (tipState === 'err' && !force)) return;
  const key = tipKey(), changed = D.tip && key !== lsGet('lp_tipkey') && /\|[on]/.test(key);
  if (D.tip && !force && !changed) return;
  if (!force && !changed) lsSet('lp_tipkey', key);
  tipState = 'loading';
  api('getTip', [!!(force || changed), quoteCtx()]).then(t => { tipState = ''; D.tip = t; lsSet('lp_tipkey', key); lsSet(DATA_STORE, JSON.stringify(D)); if (tab === 'today' || tab === 'coach') render(); })
    .catch(() => { tipState = 'err'; if (tab === 'today' || tab === 'coach') render(); });
}

// เตือนแบบไม่ใช้ AI
// ---------- โค้ช (แชต) ----------
let pending = null, photos = [], waitTick = null, chatErr = null;
const COACH_TIMING = {};   // msg_id คำตอบ → เวลาที่ใช้ (เก็บในหน่วยความจำ ไม่ลงชีต)
const secTxt = ms => String(Math.round(ms / 1000));
function coachTimingHtml(id) {
  const t = COACH_TIMING[id]; if (!t) return '';
  const ok = v => typeof v === 'number' && isFinite(v) && v >= 0, m = t.ms || {};
  if (!ok(m.total) && !ok(m.ai) && !ok(m.write)) return '';
  const total = ok(t.wall) ? t.wall : m.total;
  const fast = t.model === 'fast';
  const bits = fast ? ['จดไว ไม่ผ่าน AI'] : [];
  if (ok(total)) bits.push('ใช้ ' + secTxt(total) + ' วิ');
  if (!fast && ok(m.ai)) bits.push('AI ' + secTxt(m.ai) + ' วิ');
  if (ok(m.write)) bits.push('บันทึก ' + secTxt(m.write) + ' วิ');
  if (!bits.length) return '';
  if (ok(m.tries) && m.tries > 1) bits.push('ลอง ' + m.tries + ' ครั้ง');
  return `<span class="at" style="text-align:left">${bits.join(' · ')}</span>`;
}
function waitSec() { return pending && pending.t0 ? Math.max(0, Math.floor((Date.now() - pending.t0) / 1000)) : 0; }
// เวลารอจริงย้อนหลัง (วินาทีล้วน) แยกข้อความ t / มีรูป p → ช่วง "ปกติ X–Y วิ"
const WAIT_STORE = 'lp_wait', WAIT_CANCEL_SEC = 18, WAIT_STEPS = ['ส่งข้อความ', 'โค้ชคิดแคล', 'บันทึก'];
function waitHist() {
  let h = null;
  try { h = JSON.parse(lsGet(WAIT_STORE) || 'null'); } catch (e) {}
  const nums = a => (Array.isArray(a) ? a.filter(v => typeof v === 'number' && isFinite(v) && v > 0) : []).slice(-10);
  return { t: nums(h && h.t), p: nums(h && h.p) };
}
function waitRecord(hasPhoto, ms) {
  if (!(ms > 0)) return;
  const h = waitHist(), k = hasPhoto ? 'p' : 't';
  h[k] = h[k].concat([Math.round(ms / 100) / 10]).slice(-10);
  lsSet(WAIT_STORE, JSON.stringify(h));
}
// ตัดค่าโดดด้านช้าออก (ใช้ราวเปอร์เซ็นไทล์ 80) กันครั้งที่ค้างครั้งเดียวดึงช่วงให้กว้าง
function waitRange(hasPhoto) {
  const a = waitHist()[hasPhoto ? 'p' : 't'].sort((x, y) => x - y);
  if (a.length < 3) return hasPhoto ? [8, 18] : [5, 12];
  const lo = Math.max(1, Math.round(a[Math.floor((a.length - 1) * 0.1)]));
  return [lo, Math.max(lo + 1, Math.round(a[Math.floor((a.length - 1) * 0.8)]))];
}
// ขั้นเป็นการประมาณจากเวลาอย่างเดียว (หลังบ้านไม่ส่งสถานะระหว่างทาง)
function waitState() {
  const sec = waitSec(), hasPhoto = !!(pending && pending.n), [lo, hi] = waitRange(hasPhoto);
  const slow = sec > hi, step = sec < (hasPhoto ? 4 : 2) ? 0 : slow || sec < Math.max(lo, hi * 0.75) ? 1 : 2;
  const head = slow ? 'ช้ากว่าปกติ' : 'น่าจะกำลัง' + ['ส่งข้อความ', 'คิดแคล', 'บันทึก'][step] + '…';
  return { sec, step, text: `${head} ${sec} วิ · ปกติ ${lo}–${hi} วิ` };
}
function waitBoxHtml() {
  const w = waitState();
  return `<div class="wsteps">${WAIT_STEPS.map((n, i) => `<div class="wstep${i === w.step ? ' on' : ''}" id="wstep${i}">${i + 1}. ${n}</div>`).join('')}</div>
    <div class="wstat"><span class="typing-dots"><i></i><i></i><i></i></span><span id="waitStat">${w.text}</span></div>
    <button id="waitCancel" class="btn red" style="display:${w.sec >= WAIT_CANCEL_SEC ? 'flex' : 'none'}" onclick="cancelChatWait()">ยกเลิก</button>`;
}
function stopWaitTick() { if (waitTick) { clearInterval(waitTick); waitTick = null; } }
function startWaitTick() {
  stopWaitTick();
  waitTick = setInterval(() => {
    if (!pending) return stopWaitTick();
    const w = waitState(), el = document.getElementById('waitStat');
    if (el) el.textContent = w.text;
    WAIT_STEPS.forEach((n, i) => { const s = document.getElementById('wstep' + i); if (s) s.classList.toggle('on', i === w.step); });
    const btn = document.getElementById('waitCancel');
    if (btn && w.sec >= WAIT_CANCEL_SEC) btn.style.display = 'flex';
  }, 1000);
}
function cancelChatWait() {
  if (!pending) return;
  pending.canceled = true;
  if (pending.ctrl) pending.ctrl.abort();
  if (pending.restore) pending.restore();
  toast('ยกเลิกการรอแล้ว ข้อความเดิมยังอยู่');
}
function retryChatErr() {
  if (!chatErr) return;
  const e = chatErr; chatErr = null;
  if (e.imgs && e.imgs.length && !photos.length) { photos = e.imgs.slice(); renderThumbs(); }
  sendChat(e.text || undefined);
}
function scrollChat() { setTimeout(() => { const a = document.getElementById('app'); a.scrollTop = a.scrollHeight; }, 30); }
function growTa(el) { el.style.height = '42px'; el.style.height = Math.min(120, el.scrollHeight + 2) + 'px'; }
function applyDelta(d) {
  if (!d || !d.delta) { setData(d); return; }
  if (!D) D = { log: [], chat: [] };
  const delSet = {}; (d.logDel || []).forEach(id => delSet[id] = 1);
  let log = (D.log || []).filter(l => !delSet[l.log_id]);
  if (d.logAdd && d.logAdd.length) {
    const addSet = {}; d.logAdd.forEach(l => addSet[l.log_id] = 1);
    log = log.filter(l => !addSet[l.log_id]).concat(d.logAdd);
  }
  D.log = log;
  if (d.setsDelMsg) D.sets = (D.sets || []).filter(x => x.msg_id !== d.setsDelMsg);
  if (d.setsAdd && d.setsAdd.length) D.sets = (D.sets || []).concat(d.setsAdd);
  if (d.chat && d.chat.length) {
    const cur = D.chat || [];
    const seen = {}; cur.forEach(c => seen[c.msg_id] = 1);
    D.chat = cur.concat(d.chat.filter(c => !seen[c.msg_id])).slice(-80);
  }
  if (d.pending && d.pending.length) addDups(d.pending);
  lsSet(dataKey(), JSON.stringify(D));
  clearTimeout(renderWait); renderWait = null; render();
}
function sendChat(q) {
  if (pending) return;
  if (!D.gemini) { alert('ยังไม่ได้ใส่รหัส Gemini — ไปที่ วันนี้ → ⚙️ ตั้งค่า'); return; }
  const ta = document.getElementById('cmsg');
  const text = (q || ta.value).trim();
  if (!text && !photos.length) return;
  const imgs = photos.map(p => p.b64), sentPhotos = photos.slice();
  // ข้อความที่มีอยู่ก่อนส่ง — ใช้แยกว่าข้อความที่เจอตอนเช็กซ้ำเป็นของรอบนี้จริง (ส่งรูปอย่างเดียว ข้อความว่าง ซ้ำกับรอบก่อนได้)
  const before = {}; (D.chat || []).forEach(c => before[c.msg_id] = 1);
  const ctrl = new AbortController();
  chatErr = null;
  pending = { text, n: imgs.length, t0: Date.now(), ctrl };
  if (!q) { ta.value = ''; growTa(ta); }
  photos = []; renderThumbs(); ta.blur();
  // ส่งไม่สำเร็จ → คืนข้อความ + รูปที่เลือกไว้ (เดิมคืนแค่ข้อความ และใส่ในช่องเก่าที่ถูก render ทับไปแล้ว)
  const restore = () => {
    stopWaitTick(); pending = null; render();
    if (!photos.length && sentPhotos.length) { photos = sentPhotos; renderThumbs(); }
    const box = document.getElementById('cmsg');
    if (!q && box && !box.value) { box.value = text; growTa(box); }
  };
  pending.restore = restore;
  render(); scrollChat(); startWaitTick();
  api('coachSend', [text, imgs, 'image/jpeg', quoteCtx()], false, { ctrl }).then(d => {
    const t0 = pending && pending.t0, sent = d && d.sent, wall = t0 ? Date.now() - t0 : null;
    if (sent && sent.msg_id && sent.ms && typeof sent.ms === 'object') COACH_TIMING[sent.msg_id + 'R'] = { wall, ms: sent.ms, model: sent.model };
    if (sent && sent.model !== 'fast' && !sent.dup) waitRecord(!!imgs.length, wall);
    stopWaitTick(); pending = null; chatErr = null; applyDelta(d); scrollChat();
    if (imgs.length) cacheSentPhotos(d, imgs);
    if (d && d.pending && d.pending.length) toast('มีเมนูซ้ำ รอกดยืนยันด้านบน');
    else if (d && d.sent && d.sent.dup) toast('ข้อความนี้จดไปแล้ว ไม่จดซ้ำ');
  }).catch(e => {
    if (pending && pending.canceled) return;
    // เน็ตหลุดระหว่างรอ แต่เซิร์ฟเวอร์อาจจดไปแล้ว → เช็กก่อนบอกว่าไม่สำเร็จ (กันส่งซ้ำแล้วจดเบิ้ล)
    if (e.net && !e.aborted) return new Promise(r => setTimeout(r, 8000)).then(() => api('getAll')).then(d => {
      const hit = (d.chat || []).some(c => c.role === 'user' && !before[c.msg_id] && String(c.text).trim() === text && (!!c.photo_id === !!imgs.length));
      if (hit) { stopWaitTick(); pending = null; setData(d); scrollChat(); toast('โค้ชตอบแล้ว (สัญญาณหลุดระหว่างรอ)'); return; }
      throw e;
    }).catch(() => { restore(); alert('ส่งไม่ถึงโค้ช สัญญาณหลุด ข้อความและรูปยังอยู่ กดส่งใหม่ได้เลย (ไม่จดซ้ำ)'); });
    const msg = String(e.message || '');
    const busyErr = /503|429|high demand|RESOURCE_EXHAUSTED|UNAVAILABLE|คนใช้เยอะ/i.test(msg);
    if (busyErr) {
      chatErr = { msg: 'โค้ชคนใช้เยอะชั่วคราว ลองส่งใหม่', text, imgs: sentPhotos };
      restore(); scrollChat(); return;
    }
    restore();
    if (e.auth || e.setup) return handleErr(e);
    alert(msg);
  });
}
function undoMsg(id) { if (confirm('ยกเลิกสิ่งที่จดจากข้อความนี้?')) run('coachUndo', [id], 'กำลังยกเลิก…', () => toast('ยกเลิกแล้ว')); }
function clearChat() { if (confirm('ล้างประวัติแชตทั้งหมด? (รายการที่จดไว้ยังอยู่)')) run('clearChat', [], 'กำลังล้าง…'); }
function shrinkImage(file) {
  return new Promise((ok, bad) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const max = 1024, sc = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      ok(c.toDataURL('image/jpeg', 0.82).split(',')[1]);
    };
    img.onerror = () => { URL.revokeObjectURL(url); bad(new Error('เปิดรูปไม่ได้')); };
    img.src = url;
  });
}
function onPhoto(inp) {
  const files = [...(inp.files || [])].slice(0, 4 - photos.length); inp.value = '';
  if (!files.length) return;
  Promise.all(files.map(shrinkImage)).then(list => { list.forEach(b64 => photos.push({ b64 })); renderThumbs(); }).catch(e => alert(e.message));
}
function renderThumbs() {
  document.getElementById('thumbs').innerHTML = photos.map((p, i) => `<div><img src="data:image/jpeg;base64,${p.b64}"><button onclick="photos.splice(${i},1);renderThumbs()">✕</button></div>`).join('');
}
function showPhoto(ids) {
  const list = String(ids).split(',').filter(Boolean);
  openSheet('รูป', '<div class="empty"><span class="spin sm"></span> กำลังโหลดรูป…</div>');
  const body = document.getElementById('shBody');
  body.innerHTML = list.map((_, i) => `<div class="photo-slot" id="phs_${i}" style="margin-bottom:8px"><div class="empty"><span class="spin sm"></span></div></div>`).join('');
  list.forEach((_, i) => loadPhoto(ids, i).then(src => {
    const el = document.getElementById('phs_' + i); if (el) el.innerHTML = `<img class="photo" src="${src}">`;
  }).catch(e => { const el = document.getElementById('phs_' + i); if (el) el.innerHTML = `<div class="empty">${esc(e.message)}</div>`; }));
}
// iOS: คีย์บอร์ดขึ้น → ซ่อนเมนูล่าง ให้ช่องพิมพ์ติดคีย์บอร์ด
if (window.visualViewport) {
  const vv = window.visualViewport;
  const onVV = () => {
    const kb = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
    document.body.classList.toggle('kb', kb > 120);
    document.body.style.setProperty('--kb', kb + 'px');
  };
  vv.addEventListener('resize', onVV); vv.addEventListener('scroll', onVV);
}

// ---------- โค้ช ----------
function coachHtml() {
  const tg = calcTarget(S()), t = dayT(todayIso());
  const left = Math.round(tg.kcal + exBack(exAll(t)) - t.kcal), pl = Math.round(tg.protein - t.protein);
  const h = Number(nowHM().split(':')[0]);
  const quick = [h < 15 ? 'มื้อต่อไปกินอะไรดี' : 'เย็นนี้กินอะไรดี', 'สรุปวันนี้', 'ฝึกอะไรวันนี้', 'ทำไมน้ำหนักไม่ลง'];
  const chat = (D.chat || []).filter(c => c.role === 'user' || c.role === 'model');
  let lastDay = '';
  const items = chat.map(c => {
    const day = String(c.at).slice(0, 10), out = [];
    if (day !== lastDay) { lastDay = day; out.push(`<div class="daysep"><span>${dayLabel(day)}</span></div>`); }
    if (c.role === 'user') out.push(`<div class="mrow u"><div class="bub">${c.photo_id ? `<a class="ph" onclick="showPhoto('${c.photo_id}')">📷 รูป ${String(c.photo_id).split(',').length} รูป</a>` : ''}${esc(c.text)}<span class="at">${String(c.at).slice(11, 16)}</span></div></div>`);
    else {
      out.push(`<div class="mrow m"><div class="mav">${COACH_SVG}</div><div class="bub">${esc(c.text)}${coachTimingHtml(c.msg_id)}</div></div>`);
      const ids = String(c.log_ids || '').split(',').filter(Boolean);
      if (ids.length) out.push(entryCard2(c, ids));
    }
    return out.join('');
  }).join('');
  const wait = pending ? `<div class="mrow u"><div class="bub">${pending.n ? `<span class="ph">📷 รูป ${pending.n} รูป</span>` : ''}${esc(pending.text)}</div></div><div class="mrow m"><div class="mav">${COACH_SVG}</div><div class="bub waitbox">${waitBoxHtml()}</div></div>` : '';
  const errBox = !pending && chatErr ? `<div class="cerr"><div>⚠️ ${esc(chatErr.msg)}</div><div class="acts"><button class="btn sm pri" onclick="retryChatErr()">🔄 ส่งใหม่</button><button class="btn sm" onclick="chatErr=null;render()">ปิด</button></div></div>` : '';
  return `<div class="cstick"><div class="hd"><div class="hd-in">
      <div class="hd-top"><div class="coachhd grow"><div class="av">${COACH_SVG}</div><div><div class="hd-title" style="font-size:18px">โค้ชลดพุง</div><div class="st">พร้อมจด · ถามได้ทุกเรื่อง</div></div></div>
        ${chat.length ? `<button class="hd-btn" onclick="clearChat()" aria-label="ล้างแชต">🧹</button>` : ''}</div>
      <div class="cstats"><div class="${left < 0 ? 'over' : ''}"><small>${left < 0 ? '⚠️ เกินวันนี้' : '✅ เหลือกินได้'}</small><b>${fmt(Math.abs(left))}</b> แคล</div>
        <div><small>💪 โปรตีน${pl > 0 ? 'ขาดอีก' : ''}</small>${pl > 0 ? `<b>${fmt(pl)}</b> ก.` : '<b>ครบ 🎉</b>'}</div></div>
      <div class="qchips">${quick.map((q, i) => `<button class="qchip q${i + 1}" onclick="sendChat('${q}')">${q}</button>`).join('')}</div>
    </div></div></div>
    <div class="wrap">
      ${coachSummaryCard(tg)}
      <div class="msgs2" id="msgs">
        ${!chat.length && !pending ? `<div class="mrow m"><div class="mav">${COACH_SVG}</div><div class="bub">สวัสดีครับ พิมพ์หรือถ่ายรูปได้เลย ผมจดให้ทันที เช่น
• เช้ากินข้าวมันไก่ 1 จาน กาแฟเย็น
• น้ำหนัก 107.4
• เมื่อวานเย็นกินหมูกระทะ
• เดินเร็ว 40 นาที ดื่มน้ำ 2 แก้ว
จดผิดกด ยกเลิก หรือพิมพ์บอกให้แก้</div></div>` : ''}
        ${items}${wait}${errBox}</div></div>`;
}
function entryCard2(c, ids) {
  const list = ids.map(id => logs().find(l => l.log_id === id)).filter(Boolean);
  const off = isTrue(c.undone) || !list.length;
  const kc = list.filter(l => l.kind === 'food').reduce((s, l) => s + num(l.kcal), 0);
  return `<div class="ec2 ${off ? 'ecard off' : ''}"><div class="eh"><span>${off ? 'ยกเลิกแล้ว' : '✓ จดแล้ว ' + list.length + ' รายการ'}</span><span>${kc ? fmt(kc) + ' แคล' : ''}</span></div>
    ${list.map(l => `<button class="row" ${off ? '' : `onclick="editLog('${l.log_id}')"`}><div class="ico">${l.kind === 'food' ? (MEALS.find(m => m[0] === l.meal) || MEALS[3])[2] : KIND[l.kind][1]}</div>
      <div class="grow"><div class="t1">${esc(l.kind === 'water' ? 'น้ำ' : l.kind === 'weight' ? 'น้ำหนัก ' + num(l.weight) + ' กก.' : l.name)}</div>
        <div class="t2">${l.date !== String(c.at).slice(0, 10) ? dayLabel(l.date) + ' · ' : ''}${l.kind === 'food' ? [l.qty, (MEALS.find(m => m[0] === l.meal) || MEALS[3])[1], 'P' + num(l.protein) + ' C' + num(l.carb) + ' F' + num(l.fat)].filter(Boolean).join(' · ') : l.kind === 'exercise' ? num(l.minutes) + ' นาที' : ''}</div></div>
      <div class="amt">${l.kind === 'water' ? fmt(num(l.ml)) + ' <small>มล.</small>' : l.kind === 'weight' ? '' : fmt(num(l.kcal)) + ' <small>แคล</small>'}</div></button>`).join('')}
    ${off ? '' : `<div class="acts"><button class="btn sm" onclick="${list.length === 1 ? `editLog('${list[0].log_id}')` : `toast('แตะรายการที่จะแก้')`}">✏️ แก้</button><button class="btn sm red" onclick="undoMsg('${c.msg_id}')">ยกเลิก</button></div>`}</div>`;
}
