// ลดพุง: คู่มือ 50 สัปดาห์ · โหลดเฉพาะตอนเปิดหน้า (openGuide ใน core.js) · เนื้อหาอยู่ guides.json
// ติ๊ก: Settings.guide_chk = { id: true } · ลิงก์เอกสารเต็ม: Settings.guide_doc_url (ว่าง = ไม่มีปุ่ม)
const GUIDE_DOC_URL = 'https://docs.google.com/document/d/1CKnZUpAgIPARABd90IiRzUfxoTRs0wLVgGywuiPRLsg/edit?usp=drivesdk';   // แผนเต็มที่ผู้ใช้ส่งมา 15 ธ.ค. · Settings.guide_doc_url ทับได้
const RUN_GATE_KG = 100;   // ด่านน้ำหนักก่อนเริ่มวิ่ง (กก. ค่าเฉลี่ย 14 วัน)
let GUIDE = null, guideSec = guidePendSec || 'eat', guideErr = false;
// พับ/กางการ์ด: guideOpen = ที่ผู้ใช้กดเอง · guideAuto = ค่าเริ่มต้นที่ตรึงไว้จนสลับแท็บ (ติ๊กครบแล้วจอไม่กระโดด) · ไม่บันทึกลงเครื่อง
let guideOpen = {}, guideAuto = {}, guideShown = '', guideKey = '';

(function () {
  const st = document.createElement('style');
  st.textContent = `
    .g-tabs { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; margin-top: 12px; }
    .g-tab { display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 8px 2px; min-height: 72px; border-radius: 14px; background: var(--card); border: 1px solid var(--line); font-size: 12px; color: var(--muted); }
    .g-tab.on { border: 2px solid var(--brand); color: var(--brand); font-weight: 600; }
    .g-tab svg { width: 38px; height: 38px; }
    .g-tab text { font-size: 15px; font-weight: 700; fill: var(--ink); }
    .g-bd { padding: 4px 12px 12px; font-size: 14px; }
    .g-bd ul { margin: 0; }
    .g-tbl { width: 100%; border-collapse: collapse; font-size: 13px; margin-top: 8px; }
    .g-tbl th { text-align: left; color: var(--muted); font-weight: 600; }
    .g-tbl th, .g-tbl td { padding: 9px 6px; border-top: 1px solid var(--line); vertical-align: top; }
    .g-chk { display: flex; align-items: center; gap: 10px; width: 100%; min-height: 48px; padding: 8px 12px; text-align: left; border-top: 1px solid var(--line); font-size: 14px; }
    .g-chk i { flex: none; width: 24px; height: 24px; border-radius: 7px; border: 2px solid var(--line2); display: grid; place-items: center; font-style: normal; font-weight: 700; color: #fff; }
    .g-chk.on i { background: var(--ok); border-color: var(--ok); }
    .g-chk.on span { color: var(--muted); }
    .c-k { --g: #17694D; --g1: #1E7B4D; --g2: #145c43; --gs: #E3F5EC; }
    .c-t { --g: #5B3FB0; --g1: #6d4fc4; --g2: #46308c; --gs: #F1ECFD; }
    .c-w { --g: #1f5f91; --g1: #2a78d6; --g2: #1d4f80; --gs: #E3F0FB; }
    .c-x { --g: #8A5300; --g1: #a86500; --g2: #7a4600; --gs: #FFF1D6; }
    .g-hero { margin-top: 12px; border-radius: 18px; padding: 14px; color: #fff; background: linear-gradient(135deg, var(--g1), var(--g2)); }
    .g-hero h2 { margin: 0 0 12px; font-size: 18px; display: flex; align-items: center; gap: 10px; }
    .g-hero h2 i { font-style: normal; width: 40px; height: 40px; border-radius: 12px; background: rgba(255,255,255,.18); display: grid; place-items: center; font-size: 22px; flex: none; }
    .g-stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
    .g-stats div { background: rgba(255,255,255,.14); border-radius: 12px; padding: 10px 4px; text-align: center; font-size: 11.5px; line-height: 1.3; }
    .g-stats b { display: block; font-size: 23px; line-height: 1.25; font-variant-numeric: tabular-nums; }
    .g-bd.pad { padding: 12px 14px 16px; }
    .g-key { display: flex; flex-wrap: wrap; gap: 6px 14px; font-size: 12px; color: var(--muted); margin-bottom: 10px; }
    .g-key span { display: flex; align-items: center; gap: 5px; }
    .g-key i { width: 12px; height: 12px; border-radius: 3px; flex: none; }
    .g-lbl { display: block; font-size: 12.5px; margin: 12px 0 4px; }
    .g-lbl.red { color: #B83227; font-weight: 600; }
    .g-row { display: flex; align-items: center; height: 26px; font-size: 13px; font-weight: 700; font-variant-numeric: tabular-nums; }
    .g-row i { height: 100%; border-radius: 6px; font-style: normal; color: #fff; display: flex; align-items: center; justify-content: flex-end; flex: none; overflow: hidden; }
    .g-row i.def { justify-content: center; background: #E3F5EC; border: 1.5px solid #4ba67c; color: #17694D; margin-left: 1px; }
    .g-row b { margin-left: 6px; white-space: nowrap; }
    .g-plot { position: relative; margin-top: 8px; }
    .g-zone { position: absolute; top: 0; bottom: 0; background: rgba(42,120,214,.12); border-left: 1.5px dashed #2a78d6; border-right: 1.5px dashed #2a78d6; }
    .g-zlbl { text-align: right; color: #1f5f91; font-size: 12.5px; font-weight: 700; }
    .g-rng { position: relative; height: 24px; font-size: 12.5px; font-weight: 700; }
    .g-rng::before { content: ''; position: absolute; left: 0; right: 0; top: 50%; border-top: 1px solid var(--line); }
    .g-rng i { position: absolute; top: 8px; height: 8px; background: #2a78d6; }
    .g-rng em, .g-rng u { position: absolute; top: 5px; width: 14px; height: 14px; margin-left: -7px; border-radius: 50%; background: #2a78d6; border: 2px solid #fff; }
    .g-rng u { background: #B83227; }
    .g-rng b { position: absolute; top: 3px; white-space: nowrap; line-height: 18px; }
    .g-rng b.l { transform: translateX(-100%); padding-right: 10px; }
    .g-rng b.r { padding-left: 10px; }
    .g-plot .g-lbl { position: relative; }
    .g-axis { position: relative; height: 18px; font-size: 11px; color: var(--muted); border-top: 1px solid var(--line2); margin-top: 6px; }
    .g-axis span { position: absolute; top: 2px; transform: translateX(-50%); white-space: nowrap; }
    .g-axis span:first-child { transform: none; }
    .g-steps { display: flex; padding: 14px 6px 12px; }
    .g-step { flex: 1; min-width: 0; position: relative; text-align: center; font-size: 12.5px; line-height: 1.35; }
    .g-step::before { content: ''; position: absolute; top: 15px; left: -50%; width: 100%; height: 4px; background: var(--line); }
    .g-step:first-child::before { display: none; }
    .g-step.done::before, .g-step.now::before { background: var(--g1); }
    .g-step i { position: relative; z-index: 1; margin: 0 auto 6px; width: 34px; height: 34px; border-radius: 50%; display: grid; place-items: center; font-style: normal; font-weight: 700; background: #fff; border: 3px solid var(--line2); color: var(--muted); }
    .g-step.now i { border-color: var(--g1); color: var(--g); background: var(--gs); }
    .g-step.done i { border-color: var(--g1); background: var(--g1); color: #fff; }
    .g-step b { display: block; }
    .g-step span { display: block; color: var(--muted); font-size: 11.5px; padding: 0 2px; }
    .g-big { display: flex; align-items: flex-end; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
    .g-big b { display: block; font-size: 38px; line-height: 1.15; color: var(--g); font-variant-numeric: tabular-nums; }
    .g-pill { border-radius: 99px; padding: 6px 12px; font-weight: 700; background: #FFEDD5; color: #9A3412; margin-bottom: 6px; }
    .g-pill.ok { background: #E3F5EC; color: #17694D; }
    .g-gate { position: relative; height: 26px; border-radius: 99px; background: var(--ground); border: 1px solid var(--line); margin: 30px 0 4px; }
    .g-gate i { position: absolute; left: 0; top: 0; bottom: 0; border-radius: 99px; background: linear-gradient(90deg,#f2c27b,#d9822b); }
    .g-gate.ok i { background: linear-gradient(90deg,#9fe0c4,#2f9e78); }
    .g-gate em { position: absolute; top: -8px; bottom: -8px; width: 4px; margin-left: -2px; border-radius: 2px; background: var(--ink); }
    .g-gate em b { position: absolute; bottom: 100%; left: 50%; transform: translateX(-50%); white-space: nowrap; font-style: normal; font-size: 12.5px; }
    .g-cnt { margin-left: auto; }
    .g-tbl tr:nth-child(even) td { background: var(--gs); }
    .g-tbl th { background: var(--gs); color: var(--g); }
    .g-tbl td:first-child { font-weight: 600; }
    .g-bd ul { list-style: none; padding: 0; }
    .g-bd li { position: relative; padding-left: 18px; margin: 8px 0; }
    .g-bd li::before { content: ''; position: absolute; left: 2px; top: .55em; width: 8px; height: 8px; border-radius: 2px; background: var(--g1); }
    .ccard .ch.g-tog { width: 100%; min-height: 54px; text-align: left; }
    .ccard .ch .g-done { border-radius: 99px; padding: 3px 9px; background: var(--ok); color: #fff; white-space: nowrap; }
    .g-all { display: flex; justify-content: flex-end; gap: 8px; margin-top: 8px; }
    .g-all button { min-height: 40px; padding: 0 14px; border-radius: 99px; border: 1px solid var(--line); background: var(--card); font-size: 13px; color: var(--muted); }
    .g-scard { padding: 10px 0; border-top: 1px solid var(--line); font-size: 13.5px; line-height: 1.5; }
    .g-st { font-weight: 700; color: var(--g); font-size: 14.5px; margin-bottom: 2px; }
    .g-sk { color: var(--muted); }`;
  document.head.appendChild(st);
})();

function loadGuide() {
  guideErr = false;
  fetch('guides.json?v=' + encodeURIComponent(APP_BUILD), { cache: 'no-store' })
    .then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(j => { GUIDE = j; if (tab === 'guide') keepScroll(); })
    .catch(() => { guideErr = true; if (tab === 'guide') keepScroll(); });
}

const guideItems = sec => sec.blocks.filter(b => b.type === 'check').reduce((a, b) => a.concat(b.items), []);

function guidePct(sec) {
  const c = S().guide_chk || {}, it = guideItems(sec);
  return it.length ? Math.round(it.filter(x => c[x.id]).length / it.length * 100) : 0;
}

function guideRing(pct) {
  const len = 2 * Math.PI * 22;
  return `<svg viewBox="0 0 52 52" aria-hidden="true"><circle cx="26" cy="26" r="22" fill="none" stroke="var(--line)" stroke-width="6"/>
    ${pct ? `<circle cx="26" cy="26" r="22" fill="none" stroke="var(--ok)" stroke-width="6" stroke-linecap="round" stroke-dasharray="${(len * pct / 100).toFixed(1)} ${len.toFixed(1)}" transform="rotate(-90 26 26)"/>` : ''}
    <text x="26" y="31" text-anchor="middle">${pct}%</text></svg>`;
}

function guideTick(id) {
  const c = Object.assign({}, S().guide_chk), app = document.getElementById('app'), sc = app.scrollTop;
  if (c[id]) delete c[id]; else c[id] = true;
  sync('saveSettings', [{ guide_chk: c }], () => { D.settings.guide_chk = c; });
  app.scrollTop = sc;
}

// การ์ดพับได้ทุกใบ: guideBlock ตั้ง guideKey ก่อนเรียก
function guideCard(sec, icon, title, body, side, done) {
  const open = guideKey in guideOpen ? guideOpen[guideKey] : guideAuto[guideKey];
  return `<div class="ccard ${sec.cls}"><button class="ch g-tog" aria-expanded="${open}" onclick="guideToggle('${esc(guideKey)}',${!open})"><span class="mi">${icon}</span><b>${esc(title)}</b>${done ? '<span class="g-done">✓ ครบแล้ว</span>' : side ? `<span>${esc(side)}</span>` : ''}<span aria-hidden="true">${open ? '▴' : '▾'}</span></button>${open ? body : ''}</div>`;
}

function guideDefault(b, sec) {
  if (b.type === 'table' || b.type === 'list') return false;
  if (b.type !== 'check') return true;
  const c = S().guide_chk || {}, todo = x => x.items.some(i => !c[i.id]);
  // แท็บตามเวลา: กางเฉพาะใบแรกที่ยังไม่ครบ (สัปดาห์ปัจจุบัน)
  return sec.id === 'clock' ? b === sec.blocks.find(x => x.type === 'check' && todo(x)) : todo(b);
}

function guideToggle(key, open) { guideOpen[key] = open; keepScroll(); }

function guideAll(open) {
  const sec = GUIDE.sections.find(x => x.id === guideSec) || GUIDE.sections[0];
  sec.blocks.forEach((b, i) => { if (b.type !== 'h' && b.type !== 'p') guideOpen[sec.id + ':' + i] = open; });
  keepScroll();
}

function guideTable(b) {
  if (b.head.length >= 3 && b.rows.some(r => r.some(x => String(x).length > 18))) {
    return b.rows.map(r => `<div class="g-scard"><div class="g-st">${esc(r[0])}</div>${r.slice(1).map((x, i) => `<div><span class='g-sk'>${esc(b.head[i + 1])}:</span> ${esc(x)}</div>`).join('')}</div>`).join('');
  }
  return `<table class="g-tbl"><tr>${b.head.map(x => `<th>${esc(x)}</th>`).join('')}</tr>${b.rows.map(r => `<tr>${r.map(x => `<td>${esc(x)}</td>`).join('')}</tr>`).join('')}</table>`;
}
const guideLegend = items => `<div class="g-key">${items.map(([c, t]) => `<span><i style="${c}"></i>${esc(t)}</span>`).join('')}</div>`;

// ค่าเฉลี่ยต่อวันของวันที่จดครบ ใน 14 วันก่อนวันนี้ (อ่านอย่างเดียว ไม่เปลี่ยนสูตร)
function guideIntake(tg) {
  const td = todayIso(), t = [];
  for (let i = 1; i <= 14; i++) { const d = addDays(td, -i), x = dayT(d); if (x.n && !partialDay(d, tg)) t.push(x); }
  const avg = k => Math.round(t.reduce((a, x) => a + x[k], 0) / t.length);
  return t.length ? { n: t.length, kcal: avg('kcal'), protein: avg('protein') } : null;
}

// กราฟแท่งแคล: ที่จด · BMR · เป้า (+ส่วนที่ติดลบ) เทียบ TDEE
function guideKcal(sec) {
  const tg = calcTarget(S()), got = guideIntake(tg), def = Math.max(0, tg.tdee - tg.kcal);
  const max = Math.ceil(Math.max(tg.tdee, tg.kcal, tg.bmr, got ? got.kcal : 0) * 1.18 / 500) * 500;
  const w = v => (v / max * 100).toFixed(1);
  const bar = (label, v, color, cls) => `<span class="g-lbl ${cls || ''}">${esc(label)}</span><div class="g-row"><i style="width:${w(v)}%;background:${color}"></i><b>${fmt(v)}</b></div>`;
  const ticks = []; for (let v = 0; v <= max; v += 1000) ticks.push(v);
  return guideCard(sec, '🔥', 'พลังงานต่อวัน', `<div class="g-bd pad">
    ${guideLegend([['background:#C74134', 'ที่จดจริง'], ['background:#6B7280', 'BMR'], ['background:#2a78d6', 'เป้า'], ['background:#E3F5EC;border:1.5px solid #4ba67c', 'ส่วนที่ติดลบ']])}
    ${got ? bar(`ที่จดเฉลี่ย (${got.n} วัน)`, got.kcal, '#C74134', 'red') : '<span class="g-lbl">ยังไม่มีวันที่จดครบใน 14 วัน</span>'}
    ${bar('BMR (พลังงานพื้นฐานขณะพัก)', tg.bmr, '#6B7280')}
    <span class="g-lbl">เป้ากิน เทียบ TDEE (ที่ใช้จริงทั้งวัน) ${fmt(tg.tdee)}</span>
    <div class="g-row"><i style="width:${w(tg.kcal)}%;background:#2a78d6;padding-right:8px;box-sizing:border-box">${fmt(tg.kcal)}</i>${def ? `<i class="def" style="width:${w(def)}%">${def / max >= .12 ? '−' + fmt(def) : ''}</i>` : ''}<b>${fmt(tg.tdee)}</b></div>
    <div class="g-axis">${ticks.map(v => `<span style="left:${w(v)}%">${fmt(v)}</span>`).join('')}</div></div>`, 'kcal');
}

// กราฟโปรตีนแบบภาพตัวอย่าง: จุดปัจจุบัน + ช่วงแนะนำ 4 สูตร + โซนเป้าจากแผนของผู้ใช้ (เฉพาะโปรไฟล์ p1)
function guideProtein(b, sec) {
  const tg = calcTarget(S()), got = guideIntake(tg), plan = curProfile() === 'p1';
  const max = 230, at = v => Math.max(0, Math.min(100, v / max * 100)).toFixed(1);
  const range = (lo, hi) => `<div class="g-rng"><i style="left:${at(lo)}%;width:${(at(hi) - at(lo)).toFixed(1)}%"></i><em style="left:${at(lo)}%"></em><em style="left:${at(hi)}%"></em><b class="l" style="left:${at(lo)}%">${lo}</b><b class="r" style="left:${at(hi)}%">${hi}</b></div>`;
  const dot = (v, color) => `<div class="g-rng"><u style="left:${at(v)}%;${color}"></u><b class="${v > max * .2 ? 'l' : 'r'}" style="left:${at(v)}%">${v} ก.</b></div>`;
  const leg = [['background:#B83227;border-radius:50%', 'ที่กินจริง'], ['background:#17694D;border-radius:50%', 'เป้าในแอป']];
  if (plan) leg.push(['background:#2a78d6', 'ช่วงแนะนำแต่ละสูตร'], ['background:rgba(42,120,214,.12);border:1.5px dashed #2a78d6', `โซนเป้าหมาย ${b.zone[0]}–${b.zone[1]}`]);
  return guideCard(sec, '🥩', 'โปรตีนต่อวัน', `<div class="g-bd pad">${guideLegend(leg)}
    ${plan ? `<div class="g-zlbl">โซนเป้าหมาย ${b.zone[0]}–${b.zone[1]} ก./วัน</div>` : ''}
    <div class="g-plot">${plan ? `<div class="g-zone" style="left:${at(b.zone[0])}%;width:${(at(b.zone[1]) - at(b.zone[0])).toFixed(1)}%"></div>` : ''}
      ${got ? `<span class="g-lbl red">ที่กินจริง เฉลี่ย ${got.n} วัน</span>${dot(got.protein, '')}` : '<span class="g-lbl">ยังไม่มีวันที่จดครบใน 14 วัน</span>'}
      <span class="g-lbl">เป้าในแอปตอนนี้</span>${dot(tg.protein, 'background:#17694D')}
      ${plan ? b.ranges.map(([t, lo, hi]) => `<span class="g-lbl">${esc(t)}</span>${range(lo, hi)}`).join('') : ''}
    </div>
    <div class="g-axis">${[0, 50, 100, 150, 200].map(v => `<span style="left:${at(v)}%">${v}</span>`).join('')}</div>
    ${plan ? '<p class="note" style="margin:8px 0 0">ช่วงและโซนคัดจากแผนที่คุณส่งมา (คิดจากน้ำหนัก ณ วันทำแผน)</p>' : ''}</div>`, 'กรัม');
}

// ไทม์ไลน์: ขั้นที่ติ๊กครบ = เขียว/ทึบ · ขั้นแรกที่ยังไม่ครบ = ขั้นปัจจุบัน
function guideSteps(b, sec) {
  const c = S().guide_chk || {};
  const done = b.items.map(x => x.ids.every(id => c[id])), now = done.indexOf(false);
  return guideCard(sec, sec.icon, b.title, `<div class="g-steps">${b.items.map((x, i) => `<div class="g-step ${done[i] ? 'done' : i === now ? 'now' : ''}"><i>${done[i] ? '✓' : i + 1}</i><b>${esc(x.label)}</b><span>${esc(x.sub)}</span>${x.ids.length > 1 ? `<span>${x.ids.filter(id => c[id]).length}/${x.ids.length}</span>` : ''}</div>`).join('')}</div>`, `${done.filter(Boolean).length}/${done.length} ขั้น`);
}

// ด่านน้ำหนัก: เช็กอัตโนมัติจากค่าเฉลี่ย 14 วัน (ติ๊กเองไม่ได้)
function guideGate(sec) {
  const a = bodyAvg(weights());
  const card = body => guideCard(sec, '⚖️', `ด่านน้ำหนัก ≤ ${RUN_GATE_KG} กก.`, `<div class="g-bd pad">${body}</div>`, 'เช็กอัตโนมัติ');
  if (!a) return card('<p>ยังไม่มีน้ำหนัก ชั่งแล้วแอปจะเช็กให้</p>');
  const ok = a.weight <= RUN_GATE_KG;
  // สเกลแถบ: เริ่มต่ำกว่าเกณฑ์ 15 กก. ถึงน้ำหนักแรกที่จด (หรือค่าเฉลี่ยถ้าสูงกว่า)
  const lo = RUN_GATE_KG - 15, hi = Math.max(RUN_GATE_KG + 5, a.weight, num(weights()[0].weight));
  const at = v => Math.max(0, Math.min(100, (v - lo) / (hi - lo) * 100)).toFixed(1);
  return card(`<div class="g-big"><div><span>เฉลี่ย 14 วัน </span><b>${a.weight} กก.</b></div><span class="g-pill ${ok ? 'ok' : ''}">${ok ? '✅ ผ่านด่านแล้ว' : `อีก ${r1(a.weight - RUN_GATE_KG)} กก.`}</span></div>
    <div class="g-gate ${ok ? 'ok' : ''}" role="img" aria-label="น้ำหนักเฉลี่ย ${a.weight} กก. เกณฑ์ ${RUN_GATE_KG} กก."><i style="width:${at(a.weight)}%"></i><em style="left:${at(RUN_GATE_KG)}%"><b>เกณฑ์ ${RUN_GATE_KG}</b></em></div>
    <p class="note" style="margin:12px 0 0">ชั่งล่าสุด ${thDate(a.date)} · ${ok ? 'เช็กด่านร่างกายด้านล่างต่อ' : 'ระหว่างนี้เดิน ปั่น และเวทไปก่อน'}</p>`);
}

function guideBlock(b, sec) {
  if (b.type === 'h') return `<div class="sec"><h3>${esc(b.text)}</h3></div>`;
  if (b.type === 'p') return `<p class="note" style="margin:12px 2px 0">${esc(b.text)}</p>`;
  if (b.type === 'list') return guideCard(sec, '💡', b.title, `<div class="g-bd"><ul>${b.items.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>`, `${b.items.length} ข้อ`);
  if (b.type === 'table') return guideCard(sec, '📋', b.title, `<div class="g-bd">${guideTable(b)}</div>`, `${b.rows.length} แถว`);
  if (b.type === 'gate') return guideGate(sec);
  if (b.type === 'kcalchart') return guideKcal(sec);
  if (b.type === 'protein') return guideProtein(b, sec);
  if (b.type === 'steps') return guideSteps(b, sec);
  const c = S().guide_chk || {}, n = b.items.filter(x => c[x.id]).length;
  return guideCard(sec, '✅', b.title, b.items.map(x => `<button class="g-chk ${c[x.id] ? 'on' : ''}" data-id="${esc(x.id)}" aria-pressed="${!!c[x.id]}" onclick="guideTick('${esc(x.id)}')"><i>${c[x.id] ? '✓' : ''}</i><span>${esc(x.t)}</span></button>`).join(''), `${n}/${b.items.length}`, n === b.items.length);
}

// การ์ดหัวสีของหมวด + ตัวเลขเด่น ({kcal}/{protein} = เป้าในแอป · {gate} = ด่านน้ำหนัก)
function guideHero(sec) {
  const tg = calcTarget(S());
  const val = v => v.replace('{kcal}', fmt(tg.kcal)).replace('{protein}', tg.protein).replace('{gate}', RUN_GATE_KG);
  return `<div class="g-hero ${sec.cls}"><h2><i>${sec.icon}</i>${esc(sec.title)}</h2><div class="g-stats">${(sec.hero || []).map(([v, t]) => `<div><b>${esc(val(v))}</b>${esc(t)}</div>`).join('')}</div></div>`;
}

function guideHtml() {
  const head = `<div class="hd"><div class="hd-in"><div class="hd-top"><button class="hd-btn" aria-label="กลับ" onclick="go(guideBack || 'sum')">‹</button><div class="hd-title">📘 คู่มือ 50 สัปดาห์</div></div></div></div>`;
  if (!GUIDE) return head + `<div class="wrap">${guideErr ? '<div class="empty">โหลดคู่มือไม่สำเร็จ</div><button class="btn pri full" onclick="loadGuide();render()">ลองใหม่</button>' : '<div class="empty">กำลังโหลด…</div>'}</div>`;
  const sec = GUIDE.sections.find(x => x.id === guideSec) || GUIDE.sections[0];
  const url = String(S().guide_doc_url || GUIDE_DOC_URL).trim();
  // เปลี่ยนแท็บ หรือเพิ่งเข้าหน้าคู่มือ = คิดค่าเริ่มต้นใหม่
  if (guideShown !== sec.id || !document.querySelector('#app .g-tabs')) { guideShown = sec.id; guideAuto = {}; }
  const blocks = sec.blocks.map((b, i) => {
    guideKey = sec.id + ':' + i;
    if (!(guideKey in guideAuto)) guideAuto[guideKey] = guideDefault(b, sec);
    return guideBlock(b, sec);
  }).join('');
  return head + `<div class="wrap">
    <div class="g-tabs">${GUIDE.sections.map(x => `<button class="g-tab ${x === sec ? 'on' : ''}" data-sec="${x.id}" onclick="guideSec='${x.id}';render();document.getElementById('app').scrollTop=0">${guideRing(guidePct(x))}<span>${esc(x.short)}</span></button>`).join('')}</div>
    ${guideHero(sec)}
    <div class="g-all"><button onclick="guideAll(true)">กางทั้งหมด</button><button onclick="guideAll(false)">พับทั้งหมด</button></div>
    ${blocks}
    ${/^https:\/\//.test(url) ? `<a class="btn pri full" style="margin-top:14px;text-decoration:none" href="${esc(url)}" target="_blank" rel="noopener">เปิดคู่มือฉบับเต็ม (Google Doc)</a>` : ''}
  </div>`;
}

loadGuide();
