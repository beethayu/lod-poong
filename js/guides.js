// ลดพุง: คู่มือ 50 สัปดาห์ · โหลดเฉพาะตอนเปิดหน้า (openGuide ใน core.js) · เนื้อหาอยู่ guides.json
// ติ๊ก: Settings.guide_chk = { id: true } · ลิงก์เอกสารเต็ม: Settings.guide_doc_url (ว่าง = ไม่มีปุ่ม)
const GUIDE_DOC_URL = 'https://docs.google.com/document/d/1CKnZUpAgIPARABd90IiRzUfxoTRs0wLVgGywuiPRLsg/edit?usp=drivesdk';   // แผนเต็มที่ผู้ใช้ส่งมา 15 ธ.ค. · Settings.guide_doc_url ทับได้
const RUN_GATE_KG = 95;   // ด่านน้ำหนักก่อนเริ่มวิ่ง (กก. ค่าเฉลี่ย 14 วัน)
let GUIDE = null, guideSec = 'eat', guideErr = false;

(function () {
  const st = document.createElement('style');
  st.textContent = `
    .g-tabs { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; margin-top: 12px; }
    .g-tab { display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 8px 2px; min-height: 92px; border-radius: 14px; background: var(--card); border: 1px solid var(--line); font-size: 12px; color: var(--muted); }
    .g-tab.on { border: 2px solid var(--brand); color: var(--brand); font-weight: 600; }
    .g-tab svg { width: 52px; height: 52px; }
    .g-tab text { font-size: 14px; font-weight: 700; fill: var(--ink); }
    .g-bd { padding: 4px 12px 12px; font-size: 14px; }
    .g-bd ul { margin: 0; padding-left: 20px; } .g-bd li { margin: 4px 0; }
    .g-tbl { width: 100%; border-collapse: collapse; font-size: 13px; }
    .g-tbl th { text-align: left; color: var(--muted); font-weight: 600; }
    .g-tbl th, .g-tbl td { padding: 6px 4px; border-top: 1px solid var(--line); vertical-align: top; }
    .g-chk { display: flex; align-items: center; gap: 10px; width: 100%; min-height: 48px; padding: 8px 12px; text-align: left; border-top: 1px solid var(--line); font-size: 14px; }
    .g-chk i { flex: none; width: 24px; height: 24px; border-radius: 7px; border: 2px solid var(--line2); display: grid; place-items: center; font-style: normal; font-weight: 700; color: #fff; }
    .g-chk.on i { background: var(--ok); border-color: var(--ok); }
    .g-chk.on span { color: var(--muted); }
    .g-gate { position: relative; height: 14px; border-radius: 99px; background: var(--ground); margin: 26px 0 8px; }
    .g-gate i { position: absolute; left: 0; top: 0; bottom: 0; border-radius: 99px; background: #e0a458; }
    .g-gate.ok i { background: #2f9e78; }
    .g-gate em { position: absolute; top: -4px; bottom: -4px; width: 3px; margin-left: -1px; background: var(--ink); }
    .g-gate em b { position: absolute; bottom: 100%; left: 50%; transform: translateX(-50%); white-space: nowrap; font-style: normal; font-size: 12px; }`;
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

// ด่านน้ำหนัก: เช็กอัตโนมัติจากค่าเฉลี่ย 14 วัน (ติ๊กเองไม่ได้)
function guideGate() {
  const a = bodyAvg(weights());
  const card = body => `<div class="ccard c-x"><div class="ch"><div class="mi">⚖️</div><b>ด่านน้ำหนัก ≤ ${RUN_GATE_KG} กก.</b><span>เช็กอัตโนมัติ</span></div><div class="g-bd">${body}</div></div>`;
  if (!a) return card('<p>ยังไม่มีน้ำหนัก ชั่งแล้วแอปจะเช็กให้</p>');
  const ok = a.weight <= RUN_GATE_KG;
  // สเกลแถบ: เริ่มต่ำกว่าเกณฑ์ 15 กก. ถึงน้ำหนักแรกที่จด (หรือค่าเฉลี่ยถ้าสูงกว่า)
  const lo = RUN_GATE_KG - 15, hi = Math.max(RUN_GATE_KG + 5, a.weight, num(weights()[0].weight));
  const at = v => Math.max(0, Math.min(100, (v - lo) / (hi - lo) * 100)).toFixed(1);
  return card(`<div class="g-gate ${ok ? 'ok' : ''}" role="img" aria-label="น้ำหนักเฉลี่ย ${a.weight} กก. เกณฑ์ ${RUN_GATE_KG} กก."><i style="width:${at(a.weight)}%"></i><em style="left:${at(RUN_GATE_KG)}%"><b>เกณฑ์ ${RUN_GATE_KG}</b></em></div>
    <p><b>เฉลี่ย 14 วัน ${a.weight} กก.</b> (ชั่งล่าสุด ${thDate(a.date)})<br>
    ${ok ? '✅ ผ่านด่านน้ำหนัก เช็กด่านร่างกายด้านล่างต่อ' : `⏳ อีก ${r1(a.weight - RUN_GATE_KG)} กก. ระหว่างนี้เดิน ปั่น และเวทไปก่อน`}</p>`);
}

function guideBlock(b, sec) {
  const box = (title, body) => `<div class="ccard ${sec.cls}"><div class="ch"><b>${esc(title)}</b></div>${body}</div>`;
  if (b.type === 'h') return `<div class="sec"><h3>${esc(b.text)}</h3></div>`;
  if (b.type === 'p') return `<p class="note" style="margin:12px 2px 0">${esc(b.text)}</p>`;
  if (b.type === 'list') return box(b.title, `<div class="g-bd"><ul>${b.items.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>`);
  if (b.type === 'table') return box(b.title, `<div class="g-bd"><table class="g-tbl"><tr>${b.head.map(x => `<th>${esc(x)}</th>`).join('')}</tr>${b.rows.map(r => `<tr>${r.map(x => `<td>${esc(x)}</td>`).join('')}</tr>`).join('')}</table></div>`);
  if (b.type === 'gate') return guideGate();
  const c = S().guide_chk || {};
  return box(b.title, b.items.map(x => `<button class="g-chk ${c[x.id] ? 'on' : ''}" data-id="${esc(x.id)}" aria-pressed="${!!c[x.id]}" onclick="guideTick('${esc(x.id)}')"><i>${c[x.id] ? '✓' : ''}</i><span>${esc(x.t)}</span></button>`).join(''));
}

function guideHtml() {
  const head = `<div class="hd"><div class="hd-in"><div class="hd-top"><button class="hd-btn" aria-label="กลับ" onclick="go('sum')">‹</button><div class="hd-title">📘 คู่มือ 50 สัปดาห์</div></div></div></div>`;
  if (!GUIDE) return head + `<div class="wrap">${guideErr ? '<div class="empty">โหลดคู่มือไม่สำเร็จ</div><button class="btn pri full" onclick="loadGuide();render()">ลองใหม่</button>' : '<div class="empty">กำลังโหลด…</div>'}</div>`;
  const sec = GUIDE.sections.find(x => x.id === guideSec) || GUIDE.sections[0];
  const url = String(S().guide_doc_url || GUIDE_DOC_URL).trim();
  return head + `<div class="wrap">
    <div class="g-tabs">${GUIDE.sections.map(x => `<button class="g-tab ${x === sec ? 'on' : ''}" data-sec="${x.id}" onclick="guideSec='${x.id}';render();document.getElementById('app').scrollTop=0">${guideRing(guidePct(x))}<span>${esc(x.short)}</span></button>`).join('')}</div>
    <div class="sec"><h3>${sec.icon} ${esc(sec.title)}</h3></div>
    ${sec.blocks.map(b => guideBlock(b, sec)).join('')}
    ${/^https:\/\//.test(url) ? `<a class="btn pri full" style="margin-top:14px;text-decoration:none" href="${esc(url)}" target="_blank" rel="noopener">เปิดคู่มือฉบับเต็ม (Google Doc)</a>` : ''}
  </div>`;
}

loadGuide();
