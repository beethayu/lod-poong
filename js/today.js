// ลดพุง: หน้าวันนี้ (การ์ดทุกใบ · IF · งดคาเฟอีน · ความดัน/ยา/PCOS) · แยกจาก index.html · โหลดก่อน init() ท้าย index.html
function neatCard(td) {
  const nd = neatDrop(td);
  if (!nd) return '';
  return `<div class="alert warn">👣 ก้าว 3 วันล่าสุดเฉลี่ย ${fmt(nd.avg)} · ปกติ ${fmt(nd.base)} (−${nd.pct}%)${nd.bb != null ? ' · Body Battery ตอนตื่น ' + nd.bb : ''}</div>`;
}
// ===== ปุ่ม ↻ ซิงก์ Garmin ตอนนี้: เซิร์ฟเวอร์สั่ง GitHub Actions รัน แล้วแอปรอจนข้อมูลชุดใหม่เข้า (ราว 1–2 นาที) =====
let gmSyncing = 0, gmDoneAt = 0, gmDoneTimer = 0;
function gmBtn() {
  if (!D || !D.gh_sync) return '';   // ยังไม่ได้ตั้ง token GitHub = ไม่โชว์ปุ่ม (รอบอัตโนมัติ 3 รอบยังทำงาน)
  // อยู่บนหัวข้อ "ร่างกายวันนี้" ข้างลิงก์กราฟ (เดิมอยู่ในการ์ดใต้เวลาซิงก์ ทับกันบนจอแคบ)
  return `<button class="gmsync" ${gmSyncing ? 'disabled' : ''} onclick="event.stopPropagation();gmSyncNow()">${gmSyncing ? '<span class="spin sm"></span> กำลังซิงก์' : '↻ ซิงก์'}</button>`;
}
// ชุด A: แถบซิงก์ Garmin นอกกล่องยุบ (4 สถานะ: กำลังซิงก์ / เสร็จ / เก่า >60 น. / ปกติ)
function garminSyncBar(td) {
  if (!hasGarmin()) return '';
  if (gmSyncing) {
    return `<div class="gmbar syncing"><span class="spin sm"></span><span class="grow">กำลังดึงข้อมูลจาก Garmin (~18 วิ)…</span></div>`;
  }
  if (gmDoneAt && Date.now() - gmDoneAt < 4500) {
    return `<div class="gmbar done"><span class="grow">✓ อัปเดตข้อมูลจาก Garmin แล้ว</span></div>`;
  }
  const x = dailyOf(td);
  if (devOld(x)) {
    const tStr = esc(String((x && x.gm_dev_at) || '').slice(0, 5));
    return `<div class="gmbar stale"><div class="gm-msg">⚠️ นาฬิกายังไม่ส่งข้อมูลใหม่ตั้งแต่ ${tStr}</div>
      <div class="gm-acts"><a class="gmbtn pri" href="gcm-ciq://">1. เปิด Garmin</a>${D && D.gh_sync ? '<button class="gmbtn" onclick="gmSyncNow()">2. ↻ ซิงก์เข้าแอป</button>' : ''}</div></div>`;
  }
  return '';
}
// ===== Body Battery: กราฟทั้งวัน (แตะวงแบต) — เส้นแบต + แท่งความเครียดทุก 15 นาที แบบหน้า Body Battery ของ Garmin =====
let bbOpen = false, bbDay = 0;   // bbDay 0 = วันนี้ · -1 = เมื่อวาน
// กาง/ซ่อนกราฟ: วาดใหม่แค่การ์ดนี้ (เดิม keepScroll วาดทั้งหน้า บน iPhone ช้า · ผู้ใช้ 1 ธ.ค.)
function bbRedraw() {
  const el = document.getElementById('bodyc');
  if (!el) return keepScroll();
  const box = document.createElement('div'); box.innerHTML = bodyCardToday(todayIso());
  if (box.firstElementChild) el.replaceWith(box.firstElementChild);
}
// เวลานาฬิกาส่งขึ้น Garmin ล่าสุด เก่ากว่า 60 นาที (เฉพาะวันนี้) → ข้อมูลยังไม่สด
function devOld(x) {
  const m = /^(\d{2}):(\d{2})/.exec(String((x && x.gm_dev_at) || '')); if (!m || x.date !== todayIso()) return false;
  const n = new Date(Date.now() + 7 * 3600e3), now = n.getUTCHours() * 60 + n.getUTCMinutes();   // เวลาไทย ตรงกับ gm_dev_at
  return now - (+m[1] * 60 + +m[2]) > 60;
}
const bbCol = v => v > 50 ? '#1E7B4D' : v > 25 ? '#C98A00' : '#B3261E';
// bb_tl 'v1;แบต,เครียด;...' 96 ช่อง → [{b, s}] (s: เลข · 'a' ออกกำลัง · null วัดไม่ได้)
function bbTl(x) {
  const t = String((x && x.bb_tl) || '');
  if (!/^v1;/.test(t)) return null;
  const a = t.slice(3).split(';').slice(0, 96).map(c => {
    const [b, s] = c.split(','), bv = b === '' || b == null ? NaN : Number(b), sv = s && s !== 'a' ? Number(s) : NaN;
    return { b: isFinite(bv) && bv >= 0 && bv <= 100 ? bv : null, s: s === 'a' ? 'a' : isFinite(sv) && sv > 0 ? Math.min(100, sv) : null };
  });
  return a.some(p => p.b != null || p.s != null) ? a : null;
}
function bbChart(tl, isToday) {
  const W = 320, H = 150, L = 26, R = 6, T = 8, B = 22, cw = (W - L - R) / 96, y = v => T + (100 - v) * (H - T - B) / 100;
  const nowSlot = isToday ? Math.floor((new Date().getHours() * 60 + new Date().getMinutes()) / 15) : 96;
  let g = '';
  [0, 25, 50, 75, 100].forEach(v => { g += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#E6E8E3" stroke-width="1"/><text x="${L - 4}" y="${y(v) + 3.5}" text-anchor="end" font-size="9" fill="#8A8F87">${v}</text>`; });
  [0, 4, 8, 12, 16, 20, 24].forEach(h => { const xx = L + h * 4 * cw; g += `<text x="${xx}" y="${H - 6}" text-anchor="middle" font-size="9" fill="#8A8F87">${String(h % 24).padStart(2, '0')}</text>`; });
  tl.forEach((p, i) => {
    const xx = L + i * cw;
    if (p.s === 'a') g += `<rect x="${xx}" y="${y(100)}" width="${cw}" height="${y(0) - y(100)}" fill="#C9CDC5" opacity=".45"/>`;
    else if (p.s > 0) g += `<rect x="${xx}" y="${y(p.s)}" width="${Math.max(1, cw - .4)}" height="${y(0) - y(p.s)}" fill="${p.s > 75 ? '#D9480F' : p.s > 50 ? '#F07C2E' : p.s > 25 ? '#F6A766' : '#5B8DEF'}" opacity=".8"/>`;
  });
  // เส้นแบต: ต่อเฉพาะช่องที่มีค่า ข้ามช่องว่างสั้น ๆ (≤ 1 ชม.)
  let path = '', last = -9;
  tl.forEach((p, i) => { if (p.b == null) return; const xx = (L + (i + .5) * cw).toFixed(1), yy = y(p.b).toFixed(1); path += (i - last > 4 ? 'M' : 'L') + xx + ' ' + yy; last = i; });
  if (path) g += `<path d="${path}" fill="none" stroke="#fff" stroke-width="4.5" stroke-linejoin="round"/><path d="${path}" fill="none" stroke="#1F4FB8" stroke-width="2.2" stroke-linejoin="round"/>`;
  if (isToday && nowSlot < 96) g += `<line x1="${L + nowSlot * cw}" x2="${L + nowSlot * cw}" y1="${y(100)}" y2="${y(0)}" stroke="#1E3A2B" stroke-dasharray="2 2" stroke-width="1"/>`;
  return `<svg viewBox="0 0 ${W} ${H}" class="bbsvg" role="img" aria-label="กราฟ Body Battery และความเครียดทั้งวัน">${g}</svg>`;
}
function bbPanel(td) {
  const d = addDays(td, bbDay), x = dailyOf(d), tl = bbTl(x), isToday = bbDay === 0;
  const tabs = `<div class="bbtabs">${[[0, 'วันนี้'], [-1, 'เมื่อวาน']].map(t => `<button class="${bbDay === t[0] ? 'on' : ''}" onclick="event.stopPropagation();bbDay=${t[0]};bbRedraw()">${t[1]}</button>`).join('')}</div>`;
  const chg = gv(x, 'bb_chg'), drn = gv(x, 'bb_drn'), hi = gv(x, 'bb_high'), lo = gv(x, 'bb_low'), st = gv(x, 'stress'), stm = gv(x, 'stress_max');
  // ข้อความสรุปจากกราฟ: แบตตั้งแต่เที่ยง (แบบที่ Garmin บอก) หรือจากค่าแรกถึงค่าล่าสุด
  let note = '';
  if (tl) {
    const pts = tl.map((p, i) => [i, p.b]).filter(p => p[1] != null);
    const noon = pts.find(p => p[0] >= 48), lastP = pts[pts.length - 1];
    if (noon && lastP && lastP[0] > noon[0] + 4) { const dv = lastP[1] - noon[1]; note = dv < 0 ? `แบตลด ${-dv} ตั้งแต่เที่ยง` : dv > 0 ? `แบตเพิ่ม ${dv} ตั้งแต่เที่ยง` : 'แบตทรงตัวตั้งแต่เที่ยง'; }
    // ใช้นาทีจาก Garmin (ตรงกับแถบด้านล่าง) · ไม่มีค่อยนับจากกราฟ
    const gmHi = (gv(x, 'st_med') || 0) + (gv(x, 'st_high') || 0);
    const hiM = gmHi > 0 ? gmHi : tl.filter(p => typeof p.s === 'number' && p.s > 50).length * 15;
    if (hiM >= 120) note += (note ? ' · ' : '') + `เครียดปานกลาง–สูงรวม ${hmClock(hiM)} ชม.`;
    if (isToday && lastP && lastP[1] <= 25) note += (note ? ' · ' : '') + 'คืนนี้นอนให้พอ แบตจะได้ชาร์จกลับ';
  }
  const sp = [['st_rest', 'พัก', '#5B8DEF'], ['st_low', 'ต่ำ', '#F6A766'], ['st_med', 'กลาง', '#F07C2E'], ['st_high', 'สูง', '#D9480F']].map(k => [gv(x, k[0]), k[1], k[2]]).filter(k => k[0] > 0);
  const stBar = sp.length ? `<div class="k" style="margin-top:10px">เวลาเครียดแต่ละระดับ</div><div class="slbar">${sp.map(k => `<i style="flex:${k[0]};background:${k[2]}"></i>`).join('')}</div><div class="lg">${sp.map(k => `<span><i style="background:${k[2]}"></i>${k[1]} ${hmClock(k[0])}</span>`).join('')}</div>` : '';
  const nums = `<div class="bbnums"><div><b style="color:#1E7B4D">${chg != null ? '+' + chg : '–'}</b><span>ชาร์จ</span></div><div><b style="color:#B3261E">${drn != null ? '−' + drn : '–'}</b><span>ใช้ไป</span></div><div><b>${hi != null ? hi : '–'}<small> / ${lo != null ? lo : '–'}</small></b><span>สูงสุด / ต่ำสุด</span></div><div><b>${st != null ? st : '–'}${stm != null ? `<small> / ${stm}</small>` : ''}</b><span>เครียดเฉลี่ย / สูงสุด</span></div></div>`;
  const chart = tl ? bbChart(tl, isToday) + `<div class="lg bblg"><span><i style="background:#1F4FB8"></i>Body Battery</span><span><i style="background:#F07C2E"></i>เครียด</span><span><i style="background:#5B8DEF"></i>พัก</span><span><i style="background:#C9CDC5"></i>ออกกำลัง</span></div>`
    : `<div class="t2" style="padding:18px 0;text-align:center">${x && x.garmin_at
      ? (isToday ? 'ยังไม่มีกราฟของวันนี้ · มาหลังซิงก์รอบถัดไป หรือกด ↻ ซิงก์' : 'ยังไม่มีกราฟของเมื่อวาน · จะเข้าในรอบซิงก์เช้า 07:17')
      : 'ไม่มีข้อมูล Garmin ' + (isToday ? 'วันนี้' : 'เมื่อวาน')}</div>`;
  return `<div class="bbpanel" onclick="event.stopPropagation()">${tabs}${note ? `<div class="bbnote">${esc(note)}</div>` : ''}${chart}${nums}${stBar}<div class="ref" style="margin-top:8px">ข้อมูลจาก Garmin Connect ณ เวลาซิงก์ ไม่ใช่สด · เปิดแอป Connect ให้ซิงก์ก่อนแล้วกด ↻ จะได้ค่าล่าสุด</div></div>`;
}
function gmSyncNow() {
  if (gmSyncing) return toast('กำลังซิงก์อยู่ รอสักครู่');
  gmDoneAt = 0; clearTimeout(gmDoneTimer);
  gmSyncing = Date.now(); keepScroll();   // วาดทันที ให้ปุ่มหมุนตอนแตะ (อยู่หน้าวันนี้ ไม่ใช่ฟอร์ม)
  const done = (d, msg, ok) => {
    gmSyncing = 0;
    if (d) setData(d, true);
    if (ok) {
      gmDoneAt = Date.now();
      clearTimeout(gmDoneTimer);
      gmDoneTimer = setTimeout(() => { gmDoneAt = 0; if (tab === 'today') keepScroll(); }, 4000);
    }
    renderSoon(); toast(msg);
  };   // soft: ไม่วาดทับฟอร์มที่กรอกค้าง
  api('garminSyncNow').then(r => {
    if (!r.started) { gmSyncing = 0; renderSoon(); return toast('เพิ่งซิงก์ไป กดใหม่ได้ในอีก ' + r.wait + ' นาที'); }
    toast('สั่งซิงก์แล้ว รอราว 1–2 นาที (ใช้แอปต่อได้)');
    const t0 = Date.now();
    const poll = () => api('getAll').then(d => {
      const g = (d.settings || {}).gm_last;
      if (g && g.at && g.at !== r.since) return done(d, '⌚ ได้ข้อมูล Garmin ล่าสุดแล้ว', true);
      if (Date.now() - t0 > 5 * 60e3) return done(d, 'ข้อมูลยังไม่เข้า (GitHub อาจคิวยาว) ลองดูอีกครั้งในไม่กี่นาที');
      setTimeout(poll, 15000);
    }).catch(() => { if (Date.now() - t0 > 5 * 60e3) done(null, 'เชื่อมต่อไม่ได้ ลองใหม่'); else setTimeout(poll, 15000); });
    setTimeout(poll, 40000);   // รันจริงใช้ ~40–90 วิ (ติดตั้ง + ล็อกอิน Garmin)
  }).catch(e => done(null, e.message));
}
function bodyCardToday(td) {
  if (!hasGarmin()) return '';
  const x = dailyOf(td), y = dailyOf(addDays(td, -1)), r = readiness(td);
  if (!x || !x.garmin_at) {
    const last = (D.daily || []).filter(z => z.garmin_at).sort((a, b) => a.date < b.date ? -1 : 1).pop();
    return `<div class="bodyc"><div class="row"><div class="ico">⌚</div><div class="grow"><div class="t1">ยังไม่มีข้อมูล Garmin วันนี้</div><div class="t2">ดึงเอง 07:17 · 12:17 · 16:47${last ? ' · ล่าสุด ' + esc(String(last.garmin_at).slice(5).replace('-', '/')) : ''}</div></div></div></div>`;
  }
  // วงใหญ่ = แบต "ตอนนี้" (ค่าที่ใช้ตัดสินฝึก) · ยังไม่มีค่าตอนนี้ → ใช้ตอนตื่น · แตะ = กางกราฟทั้งวัน
  const bb = bbWake(td), nw = bbNow(td), main = nw ? nw.v : bb;
  const col = main == null ? '#C9CDC5' : nw ? bbCol(main) : bb >= 60 ? '#1E7B4D' : bb >= 30 ? '#C98A00' : '#5A5FD0';
  const bbTxt = main == null ? '' : nw ? (main > 50 ? 'แบตยังเหลือดี' : main > 25 ? 'แบตเหลือปานกลาง' : 'แบตต่ำ ควรพัก') : bb >= 60 ? 'แบตฟื้นดี' : bb >= 30 ? 'แบตฟื้นพอใช้' : 'แบตยังต่ำ';
  const chg = gv(x, 'bb_chg'), drn = gv(x, 'bb_drn');
  const sub = [nw && bb != null ? 'ตอนตื่น ' + bb : '', chg != null ? 'ชาร์จ +' + chg : '', drn != null ? 'ใช้ไป −' + drn : ''].filter(Boolean).join(' · ');
  const ring = main == null ? '' : `<div class="bbrow" onclick="bbOpen=!bbOpen;bbRedraw()"><div class="bbring big" style="background:conic-gradient(${col} 0 ${main}%,#EEF0EC ${main}% 100%)"><div><b>${main}</b><small>${nw ? 'ตอนนี้' : 'ตอนตื่น'}</small></div></div>
      <div class="grow"><div class="t2">Body Battery</div><div class="t1" style="color:${col}">${bbTxt}</div>${sub ? `<div class="t2" style="white-space:normal">${sub}</div>` : ''}<div class="bbmore">${bbOpen ? 'ซ่อนกราฟ ▴' : 'ดูกราฟทั้งวัน ▾'}</div></div>
      <div class="gsrc">${x.gm_dev_at ? `นาฬิกาส่ง<br><b>${esc(String(x.gm_dev_at).slice(0, 5))}</b>` : `Garmin<br>${esc(String(x.garmin_at).slice(11, 16))}`}</div></div>${bbOpen ? bbPanel(td) : ''}`;
  const sl = gv(x, 'sleep_min');
  let slp = '';
  if (sl) {
    const dp = gv(x, 'sleep_deep') || 0, lt = gv(x, 'sleep_light') || 0, rm = gv(x, 'sleep_rem') || 0, aw = gv(x, 'sleep_awake') || 0;
    const parts = [[dp, '#353A99', 'หลับลึก'], [rm, '#6B70D6', 'REM'], [lt, '#9DA1E6', 'หลับตื้น'], [aw, '#D6D8F4', 'ตื่น']].filter(p => p[0] > 0);
    const sr = sleepRange(x);
    slp = `<div class="slp"><div class="hd2"><span>นอนเมื่อคืน${gv(x, 'sleep_score') ? ' · คะแนน ' + gv(x, 'sleep_score') : ''}</span>${sr ? `<span>${esc(sr)}</span>` : ''}</div>
      <b>${sleepTxt(sl)}</b>
      ${parts.length ? `<div class="slbar">${parts.map(p => `<i style="flex:${p[0]};background:${p[1]}"></i>`).join('')}</div><div class="lg">${parts.map(p => `<span>${p[2]} ${hmClock(p[0])}</span>`).join('')}</div>` : ''}</div>`;
  } else slp = `<div class="slp"><div class="hd2"><span>นอนเมื่อคืน</span></div><div class="t2" style="color:#5A5E9E">ไม่มีข้อมูล · ใส่นาฬิกาตอนนอนเพื่อดูการนอน</div></div>`;
  const rhr = gv(x, 'rhr'), base = r && r.base, st = gv(y, 'stress');
  const rhrS = rhr && base ? (rhr - base >= 5 ? `<span style="color:var(--warn)">สูงกว่าปกติ +${Math.round(rhr - base)}</span>` : `<span style="color:var(--ok)">ปกติ · ค่าปกติ ${Math.round(base)}</span>`) : `<span class="t2">กำลังเก็บค่าปกติ ${rhrCount(td)}/4 วัน</span>`;
  const stS = st == null ? '' : st <= 25 ? 'ผ่อนคลาย' : st <= 50 ? 'ต่ำ' : st <= 75 ? 'ปานกลาง' : 'สูง';
  const two = `<div class="two"><div><div class="k">ชีพจรขณะพัก</div><b>${rhr || '–'}</b> <small class="t2">ครั้ง/นาที</small><div class="s">${rhr ? rhrS : ''}</div></div>
      <div><div class="k">ความเครียดเมื่อวาน</div><b>${st == null ? '–' : st}</b> <small class="t2">/ 100</small><div class="s" style="color:${st != null && st > 50 ? 'var(--warn)' : 'var(--ok)'}">${stS}</div></div></div>`;
  const tip = r ? `<div class="rdy ${r.lv}">${r.cause ? `<b>${esc(r.cause)}</b><br>` : '✓ '}${esc(r.act)}</div>` : '';
  return `<div class="bodyc" id="bodyc">${ring}${slp}${two}${tip}</div>`;
}
function rhrAlertCard(td) {
  const a = rhrAlert(td); if (!a) return '';
  if (lsGet('lp_rhr_ack') === td) return `<div class="alert red" style="display:flex;gap:8px;align-items:center"><span style="flex:1">❤️ ชีพจรพักยังสูงกว่าปกติ (${a.v[2]} · ปกติ ${a.base}) — พักให้พอ${restToday(td) ? ' · วันนี้เป็นวันพัก' : ''}</span></div>`;
  const hi = Math.max(...a.v, a.base) + 2, lo = Math.min(a.base, ...a.v) - 8, h = v => Math.round(16 + (v - lo) / (hi - lo) * 44);
  const dn = d => ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'][new Date(d + 'T12:00:00').getDay()];
  const bars = [[a.base, 'ปกติ ' + a.base, '#E1E3DD']].concat(a.days.map((d, i) => [a.v[i], (d === td ? 'วันนี้ ' : dn(d) + ' ') + a.v[i], ['#E8857D', '#D8574D', '#B3261E'][i]]));
  return `<div class="rhrc"><div class="rh"><div class="ri">❤️</div><div class="grow"><b>ชีพจรพักสูงกว่าปกติ 3 วันติด</b><div class="fact">ร่างกายอาจล้าสะสม หรือกำลังจะป่วย${a.stress != null && a.stress > 50 ? ' · ความเครียดเมื่อวานก็สูง (' + a.stress + ')' : ''}</div></div></div>
    <div class="rbars">${bars.map(b => `<div><i style="height:${h(b[0])}px;background:${b[2]}"></i><span>${b[1]}</span></div>`).join('')}</div>
    <div class="rtxt">วันนี้พัก หรือเดินเบา ๆ 20–30 นาทีพอ<br>ดื่มน้ำให้พอ และเข้านอนเร็วกว่าปกติ<br><span style="color:var(--red)">มีไข้ เจ็บคอ หรือเหนื่อยผิดปกติ ไปพบแพทย์</span></div>
    <div class="rbtn">${restToday(td) ? `<div class="t2" style="flex:1;padding:12px 0">✓ วันนี้เป็นวันพักแล้ว</div>` : `<button class="btn pri" style="flex:1" onclick="lsSet('lp_rest','${td}');lsSet('lp_rhr_ack','${td}');keepScroll()">วันนี้เป็นวันพัก</button>`}<button class="btn" style="flex:1" onclick="lsSet('lp_rhr_ack','${td}');keepScroll()">รับทราบ</button></div>
    <div class="ref">Radin 2020 · Lancet Digital Health · Mishra 2020 · Nature Biomed Eng</div></div>`;
}
// การ์ดชีพจรตอนปกติ (ผู้ใช้ชอบอ่าน ให้ขึ้นทุกวัน) — สถานะ 3 วันล่าสุดเทียบค่าปกติ
function rhrCalmCard(td) {
  if (rhrAlert(td)) return '';
  const base = rhrMedian(td), days = [addDays(td, -2), addDays(td, -1), td], v = days.map(d => gv(dailyOf(d), 'rhr'));
  if (!v[2]) return '';
  if (base == null) return `<div class="rhrc calm"><div class="rh"><div class="ri">❤️</div><div class="grow"><div class="kick">ชีพจรขณะพัก</div><b style="color:var(--muted)">กำลังเก็บค่าปกติ ${rhrCount(td)}/4 วัน</b><div class="fact">วันนี้ ${v[2]} ครั้ง/นาที<br>ค่าปกตินับเฉพาะวันที่ใส่นาฬิกานอน ครบแล้วแอปจะเทียบและเตือนให้เอง</div></div></div>
    <div class="note2">วันที่ไม่ได้ใส่นาฬิกานอน ชีพจรพักที่นาฬิกาคิดมักสูงกว่าจริง จึงไม่เอามาเป็นค่าปกติ</div></div>`;
  const dn = d => ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'][new Date(d + 'T12:00:00').getDay()];
  const all = [base].concat(v.filter(Boolean)), hi = Math.max(...all) + 2, lo = Math.min(...all) - 8, h = x => Math.round(16 + (x - lo) / (hi - lo) * 40);
  const col = x => x - base >= 5 ? '#D8574D' : x - base >= 3 ? '#E3A33B' : '#5DA88A';
  const bars = [[base, 'ปกติ ' + Math.round(base), '#E1E3DD']].concat(days.map((d, i) => v[i] ? [v[i], (d === td ? 'วันนี้ ' : dn(d) + ' ') + v[i], col(v[i])] : null).filter(Boolean));
  const up = v.filter(x => x && x - base >= 5).length, mid = v.some(x => x && x - base >= 3);
  const head = up ? `สูงกว่าปกติ ${up} วัน · เฝ้าดูต่อ` : mid ? 'สูงขึ้นเล็กน้อย ยังไม่น่าห่วง' : 'ปกติ ไม่มีสัญญาณล้าสะสม';
  return `<div class="rhrc calm"><div class="rh"><div class="ri">❤️</div><div class="grow"><div class="kick">ชีพจรขณะพัก</div><b style="color:${up ? 'var(--red)' : mid ? 'var(--warn)' : 'var(--ok)'}">${head}</b></div></div>
    <div class="rbars">${bars.map(b => `<div><i style="height:${h(b[0])}px;background:${b[2]}"></i><span>${b[1]}</span></div>`).join('')}</div>
    <div class="note2">ถ้าสูงกว่าปกติ 5 ครั้ง/นาที ติดกัน 3 วัน มักเป็นสัญญาณล้าสะสมหรือกำลังจะป่วย แอปจะเตือนทันที</div>
    <div class="ref" style="padding-top:6px">ค่าปกติ = มัธยฐาน 2 สัปดาห์ก่อนหน้า · Radin 2020 · Lancet Digital Health</div></div>`;
}
// นอนน้อย / อดนอนสะสม → โหมดฟื้นตัว + แนะเวลาเข้านอนและจุดตัดคาเฟอีนทุกวัน · Al Khatib 2017 · Nedeltcheva 2010 · Saner 2020
function hungerCard(td) {
  const sl = gv(dailyOf(td), 'sleep_min'), ss = sleepStats(td), slDebt = ss.isDebt, slShort = !!(sl && sl < 360);
  const cut = caffCutOf(td), cutMin = hmToMin(cut) || 840;
  const caffLate = dayLogs(td).filter(l => l.kind === 'food' && (hmToMin(l.time) || 0) >= cutMin && CAFF_RE.test(String(l.name || '')) && !NO_CAFF_RE.test(String(l.name || '')));
  const caffTxt = caffLate.length ? caffLate.map(l => (l.time ? l.time + ' ' : '') + l.name).slice(0, 2).join(', ') : '';
  const caffLine = caffTxt ? `<div class="note2" style="padding:4px 0 0">☕ จุดตัดคาเฟอีน <span style="font-weight:700">${cut}</span> · <span style="color:var(--warn)">⚠️ มีหลังเวลาตัด (${esc(caffTxt)})</span></div>` : '';
  if (rhrAlert(td)) {
    if (!slDebt && !slShort && !caffTxt) return '';
    return `<div class="alert warn">😴 ${slDebt ? 'อดนอนสะสม ' + ss.short5 + ' ใน 5 คืน (หนี้ ' + ss.debtHr + ' ชม.) · ไม่ตัดแคลเพิ่ม เน้นโปรตีน' : slShort ? 'เมื่อคืนนอนแค่ ' + sleepTxt(sl) + ' · วันนี้มักหิวง่าย เน้นโปรตีนให้อิ่ม' : '☕ วันนี้มีคาเฟอีนหลัง ' + cut + ' (' + esc(caffTxt) + ') คืนนี้อาจหลับยากขึ้น'}${ss.recBed ? ' · คืนนี้แนะเข้านอน ' + ss.recBed : ''}${(slDebt || slShort) && caffTxt ? ' · มีคาเฟอีนหลัง ' + cut : ''}</div>`;
  }
  if (slDebt) {
    return `<div class="hungc"><div class="hh"><div class="hi">🛌</div><div class="grow"><div class="kick">โหมดฟื้นตัว · อดนอนสะสม</div><b>อดนอนสะสม ${ss.short5} ใน 5 คืน (หนี้ ${ss.debtHr} ชม.)</b><div class="fact">${sl ? 'เมื่อคืนนอน <strong>' + sleepTxt(sl) + '</strong> · ' : ''}${ss.recBed ? 'คืนนี้แนะเข้านอน <strong>' + ss.recBed + '</strong>' : 'คืนนี้ลองเข้านอนเร็วกว่าปกติ'}</div><div class="note2" style="padding:4px 0 0">อดนอนสะสมทำให้เสียกล้ามเนื้อและหิวง่ายขึ้น — ช่วงนี้เน้นฟื้นตัว ไม่กดดันตัวเอง</div>${caffLine}</div></div>
      <ol><li><b>ไม่ตัดแคลเพิ่ม</b> กินให้ถึงเป้า และ<b>ดันโปรตีนให้ถึงเป้า</b>เพื่อรักษากล้ามเนื้อ</li><li>ฝึกเวทเบาลง (−1 เซ็ต) แต่ยังฝึกต่อ เพื่อส่งสัญญาณให้ร่างกายเก็บกล้าม</li><li>${ss.recBed ? 'ตั้งเป้าเข้านอนราว <b>' + ss.recBed + '</b>' : 'เข้านอนเร็วขึ้น 30–60 นาที'} · เลี่ยงมื้อใหญ่ก่อนนอน 3 ชม. และคาเฟอีนหลัง ${cut}</li></ol>
      <div class="hf"><span class="ref">Nedeltcheva 2010 · Saner 2020</span><a class="lnk" onclick="go('coach');sendChat('อดนอนสะสมหลายคืน วันนี้จัดมื้อกินและฝึกยังไงดี')">ถามโค้ช: จัดวันฟื้นตัว ›</a></div></div>`;
  }
  if (!sl) return `<div class="hungc calm"><div class="hh"><div class="hi">😴</div><div class="grow"><div class="kick">การนอน · ความหิว</div><b>วันนี้จะหิวง่ายไหม</b><div class="fact">ยังไม่มีข้อมูลการนอนเมื่อคืน${ss.recBed ? '<br>คืนนี้แนะเข้านอน <strong>' + ss.recBed + '</strong>' : '<br>ใส่นาฬิกานอน แล้วแอปจะบอกทุกเช้า'}</div>${caffLine}</div></div>
    <div class="hf"><span class="ref">นอนน้อยกว่า 6 ชม. คนมักกินเพิ่มราว 385 แคล/วัน · Al Khatib 2017</span></div></div>`;
  if (sl >= 360) return `<div class="hungc calm"><div class="hh"><div class="hi">😴</div><div class="grow"><div class="kick">การนอน · ความหิว</div><b>${sl >= 420 ? 'นอนพอ ความหิววันนี้น่าจะปกติ' : 'นอนพอใช้ ความหิวไม่น่าเพิ่มมาก'}</b><div class="fact">เมื่อคืนนอน <strong>${sleepTxt(sl)}</strong>${ss.recBed ? '<br>คืนนี้แนะเข้านอน <strong>' + ss.recBed + '</strong>' + (sl < 420 ? ' เพื่อเก็บให้ถึง 7 ชม.' : '') : (sl < 420 ? '<br>คืนนี้ลองให้ถึง 7 ชม.' : '')}</div>${caffLine}</div></div>
    <div class="hf"><span class="ref">Al Khatib 2017 · Eur J Clin Nutr</span></div></div>`;
  return `<div class="hungc"><div class="hh"><div class="hi">🍳</div><div class="grow"><div class="kick">การนอน · ความหิว</div><b>วันนี้มักหิวง่ายกว่าปกติ</b><div class="fact">เมื่อคืนนอนแค่ <strong>${sleepTxt(sl)}</strong>${ss.recBed ? ' · คืนนี้แนะเข้านอน <strong>' + ss.recBed + '</strong>' : ''}</div><div class="note2" style="padding:4px 0 0">งานวิจัยพบคนนอนน้อยกินเพิ่มราว 385 แคล/วัน</div>${caffLine}</div></div>
    <ol><li>มื้อแรกเน้นโปรตีน 30 ก. ขึ้นไป (ไข่ 3 ฟอง + อกไก่ / นมโปรตีน) อิ่มนานกว่า</li><li>หิวช่วงบ่าย ดื่มน้ำ 1 แก้ว รอ 10 นาทีก่อนตัดสินใจ</li><li>วันนี้ไม่ซื้อขนมติดมือจากร้านสะดวกซื้อ</li></ol>
    <div class="hf"><span class="ref">Al Khatib 2017 · Eur J Clin Nutr</span><a class="lnk" onclick="go('coach');sendChat('นอนน้อย วันนี้กินอะไรดีให้อิ่มนาน')">ถามโค้ช: วันนี้กินอะไรดี ›</a></div></div>`;
}
// น้ำหนักเด้งขึ้น ≥ 0.3 กก. → ไขมันจริงเพิ่มได้ราว ส่วนเกิน ÷ 7,700 ที่เหลือน่าจะเป็นน้ำ
function weightBounce(tg, td, alertOnly) {
  const dw = dailyWeights(), n = dw.length; if (!n) return '';
  const cur = dw[n - 1], prev = n > 1 ? dw[n - 2] : null;
  const up = prev ? r1(cur.w - prev.w) : 0;
  if (cur.date !== td || !prev || dayDiff(prev.date, td) > 4 || up < 0.3) return alertOnly ? '' : weightCalm(tg, td, dw, cur, prev);
  const yd = addDays(td, -1), t = dayT(yd), budget = tg.kcal + exBack(exAll(t)), part = !t.n || partialDay(yd, tg), surplus = Math.round(t.kcal - budget);
  const causes = [];
  if ((D.sets || []).some(x => x.date === yd) || dayLogs(yd).some(l => l.kind === 'exercise' && /เวท|weight|strength/i.test(l.name))) causes.push('ฝึกเวทเมื่อวาน');
  const sl = gv(dailyOf(td), 'sleep_min'); if (sl && sl < 360) causes.push('นอน ' + sleepTxt(sl));
  if (!part && tg.carb && t.carb > tg.carb + 30) causes.push('คาร์บเกินเป้า ' + fmt(t.carb - tg.carb) + ' ก.');
  const st = gv(dailyOf(yd), 'stress'); if (st != null && st > 50) causes.push('ความเครียดสูง (' + st + ')');
  let head, body;
  if (!part && surplus > 200) {
    const fat = r1(surplus / 7700);
    head = 'ส่วนใหญ่ยังเป็นน้ำ';
    body = `เมื่อวานกินเกินเป้า ${fmt(surplus)} แคล ≈ ไขมันจริงราว ${fat < 0.1 ? 'ไม่ถึง 0.1' : fat} กก. ที่เหลือคือน้ำและอาหารในท้อง จะลงเองใน 1–3 วัน`;
  } else {
    head = 'น่าจะเป็นน้ำ ไม่ใช่ไขมัน';
    body = `ไขมัน ${up} กก. ต้องกินเกินราว ${fmt(Math.round(up * 7700 / 100) * 100)} แคล` + (part ? ' · เมื่อวานจดไม่ครบ เลยเทียบแคลไม่ได้' : ` แต่เมื่อวานกิน ${fmt(t.kcal)} อยู่ในเป้า ${fmt(Math.round(budget))}`);
  }
  return `<div class="wbc"><div class="wtop2"><div><div class="t2">น้ำหนักเช้านี้</div><b>${cur.w}</b> <small class="t2">กก.</small></div><div style="text-align:right"><div style="color:var(--warn);font-weight:700">+${up}</div><div class="t2">จาก${dayDiff(prev.date, td) === 1 ? 'เมื่อวาน' : 'ครั้งก่อน'}</div></div></div>
    ${tripBack() ? tripBackNote() : ''}<div class="wbox"><b>${head}</b><div>${body}</div>${causes.length ? `<div style="margin-top:8px">สิ่งที่เจอ</div><div class="wchips">${causes.map(c => `<span>${esc(c)}</span>`).join('')}</div><div style="font-size:12px;margin-top:8px;opacity:.85">อย่างนี้ทำให้ร่างกายเก็บน้ำได้ชั่วคราว 1–3 วัน</div>` : `<div style="font-size:12px;margin-top:6px;opacity:.85">น้ำหนักแกว่งวันละ 0.5–1 กก. เป็นปกติ (เกลือ แป้ง ขับถ่าย เวลาชั่ง)</div>`}</div>
    ${wTrend(dw, td)}</div>`;
}
// น้ำหนักวันปกติ: ลง / นิ่ง / ยังไม่ได้ชั่งวันนี้ — คิดด้วยเลขเดียวกัน (ไขมัน 1 กก. ≈ 7,700 แคล)
function weightCalm(tg, td, dw, cur, prev) {
  const ago = dayDiff(cur.date, td), d = prev ? r1(cur.w - prev.w) : 0, perDay = tg.deficit > 0 ? tg.deficit / 7700 : 0;
  let head, body, right = '';
  if (ago > 0) {
    head = ago >= 7 ? `ไม่ได้ชั่ง ${ago} วันแล้ว` : 'วันนี้ยังไม่ได้ชั่ง';
    right = `<button class="btn sm" onclick="tripOpen=!tripOpen;keepScroll()">🧳 ไปต่างจังหวัด</button>`;
    body = `ชั่งทุกเช้าหลังเข้าห้องน้ำ ก่อนกินดื่ม ให้เทียบกันได้ แอปจะดูเฉลี่ย 7 วันให้ ไม่ต้องกังวลตัวเลขรายวัน${perDay ? ` · ตามเป้า ไขมันลดได้ราว ${r1(perDay * 7)} กก./สัปดาห์` : ''}`;
  } else if (d <= -0.3) {
    right = `<div style="color:var(--ok);font-weight:700">${d}</div><div class="t2">จาก${dayDiff(prev.date, td) === 1 ? 'เมื่อวาน' : 'ครั้งก่อน'}</div>`;
    head = 'ลงดี แต่ส่วนใหญ่เป็นน้ำ';
    body = `ไขมันจริงลดได้ราววันละ ${perDay ? Math.round(perDay * 100) / 100 : '0.05–0.1'} กก.${tg.deficit > 0 ? ` (ขาดวันละ ${fmt(tg.deficit)} แคล ÷ 7,700)` : ''} ที่ลงมากกว่านั้นคือน้ำ อาจเด้งกลับได้ ดูเฉลี่ย 7 วันจะเห็นของจริง`;
  } else {
    right = prev ? `<div style="font-weight:700">${d > 0 ? '+' : ''}${d}</div><div class="t2">จาก${dayDiff(prev.date, td) === 1 ? 'เมื่อวาน' : 'ครั้งก่อน'}</div>` : '';
    head = 'นิ่ง แกว่งไม่ถึง 0.3 กก.';
    body = `ปกติมาก น้ำหนักรายวันแกว่ง 0.5–1 กก. จากเกลือ แป้ง ขับถ่าย เวลาชั่ง${perDay ? ` · ไขมันลดจริงวันละราว ${Math.round(perDay * 100) / 100} กก. เล็กกว่าการแกว่ง เลยต้องดูเฉลี่ย 7 วัน` : ''}`;
  }
  return `<div class="wbc"><div class="wtop2"><div><div class="t2">${ago ? 'น้ำหนักล่าสุด · ' + dayLabel(cur.date) : 'น้ำหนักเช้านี้'}</div><b>${cur.w}</b> <small class="t2">กก.</small></div><div style="text-align:right">${right}</div></div>
    <div class="wbox ${ago ? 'idle' : ''}"><b>${head}</b><div>${body}</div></div>
    ${tripOpen ? tripPicker() : ''}${tripBack() ? tripBackNote() : ''}
    ${wTrend(dw, td)}</div>`;
}
// เฉลี่ย 7 วัน เทียบสัปดาห์ก่อน + กราฟเล็ก 14 วัน
function wTrend(dw, td) {
  const av = (a, b) => { const x = dw.filter(w => w.date > a && w.date <= b); return x.length ? x.reduce((s, w) => s + w.w, 0) / x.length : null; };
  const a1 = av(addDays(td, -7), td), a0 = av(addDays(td, -14), addDays(td, -7));
  const trend = a1 != null && a0 != null ? (a1 <= a0 ? `<span style="color:var(--ok);font-weight:600">${r1(a1)} · ลง ${r1(a0 - a1)} จากสัปดาห์ก่อน</span>` : `<span style="color:var(--warn);font-weight:600">${r1(a1)} · ขึ้น ${r1(a1 - a0)} จากสัปดาห์ก่อน</span>`) : (a1 != null ? r1(a1) : '');
  const pts = dw.filter(w => w.date > addDays(td, -14));
  let svg = '';
  if (pts.length >= 3) {
    const W = 326, H = 60, lo = Math.min(...pts.map(p => p.w)) - 0.2, hi = Math.max(...pts.map(p => p.w)) + 0.2;
    const X = d => 6 + (13 - dayDiff(d, td)) / 13 * (W - 12), Y = v => 6 + (hi - v) / (hi - lo) * (H - 12);
    const avg = pts.map(p => { const x = pts.filter(q => q.date > addDays(p.date, -7) && q.date <= p.date); return x.reduce((s, q) => s + q.w, 0) / x.length; });
    svg = `<svg viewBox="0 0 ${W} ${H}" width="100%" style="display:block;margin-top:6px">${pts.map((p, i) => `<circle cx="${X(p.date).toFixed(1)}" cy="${Y(p.w).toFixed(1)}" r="${i === pts.length - 1 ? 4.5 : 3}" fill="${i === pts.length - 1 ? '#A85E00' : '#7FB3DD'}"/>`).join('')}
      <polyline points="${pts.map((p, i) => X(p.date).toFixed(1) + ',' + Y(avg[i]).toFixed(1)).join(' ')}" fill="none" stroke="#1f5f91" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
  }
  return `${trend ? `<div class="wavg"><div class="t2" style="display:flex;justify-content:space-between"><span>ดูเฉลี่ย 7 วันแทน</span>${trend}</div>${svg}${a1 != null && a0 != null && a1 <= a0 ? '<div style="font-size:13px;color:var(--brand);font-weight:600;margin-top:6px">ทิศทางยังลง ทำตามแผนต่อได้เลย</div>' : ''}</div>` : ''}`;
}
// เมื่อวานนอน < 6 ชม. แต่จดครบและกินไม่เกินเป้า (+100) → ชมในการ์ดโค้ช (ตรงกับบรรทัด ⭐ ใน Coach.gs)
function toughDay(tg) {
  const yd = addDays(todayIso(), -1), sl = gv(dailyOf(yd), 'sleep_min');
  if (!sl || sl >= 360) return false;
  const t = dayT(yd); if (!t.n || partialDay(yd, tg)) return false;
  return t.kcal <= tg.kcal + exBack(exAll(t)) + 100;
}
// เดินชดเชย: วันนี้ฝึกแบบเบา หรือร่างกายยังไม่พร้อม (ไม่ใช่ชีพจรสูงที่ควรพัก) → ชวนเดินให้ถึงเป้าก้าวแทน
function neatHint(td, si, goal) {
  if (!si || si.steps >= goal || rhrAlert(td)) return '';
  const lite = logs().some(l => l.date === td && l.kind === 'exercise' && /\(เบา\)/.test(l.name)), rd = readiness(td);
  if (!lite && !(rd && rd.lv === 'light')) return '';
  return `<div class="t2" style="padding:0 14px 12px;color:#A5400F">${lite ? 'วันนี้ฝึกเวทแบบเบา' : esc(rd.cause)} · เดินเพิ่มให้ถึง ${fmt(goal)} ก้าวช่วยเผาผลาญแทน โดยไม่ล้าเพิ่ม</div>`;
}
// แถวเล็กในไดอารี่ / ในการ์ดก้าว
function gmRow(d) {
  const x = dailyOf(d); if (!x || !x.garmin_at) return '';
  const p = [];
  const bb = bbWake(d); if (bb != null) p.push('BB ตื่น ' + bb);
  if (gv(x, 'rhr')) p.push('ชีพจรพัก ' + gv(x, 'rhr'));
  if (gv(x, 'stress') != null) p.push('เครียด ' + gv(x, 'stress'));
  return p.length ? `<div class="gmrow">${p.map(s => `<span>${s}</span>`).join('')}</div>` : '';
}

// ---------- วันนี้ ----------
function ringSvg(used, total, over) {
  const r = 62, c = 2 * Math.PI * r, p = Math.max(0, Math.min(1, total ? used / total : 0));
  return `<svg viewBox="0 0 150 150"><circle cx="75" cy="75" r="${r}" fill="none" stroke="rgba(255,255,255,.16)" stroke-width="13"/>
    <circle cx="75" cy="75" r="${r}" fill="none" stroke="${over ? '#ffb4a8' : '#9fe0c4'}" stroke-width="13" stroke-linecap="round"
      stroke-dasharray="${(c * p).toFixed(1)} ${c.toFixed(1)}"/></svg>`;
}
// โหมดแสดงแมโคร: 'eaten' (กินแล้ว) หรือ 'left' (เหลือ/ขาด)
function macMode() { return lsGet('lp_mac_mode') === 'left' ? 'left' : 'eaten'; }
function macToggle() { lsSet('lp_mac_mode', macMode() === 'left' ? 'eaten' : 'left'); keepScroll(); }
function macroBars(t, tg) {
  // โปรตีน = ยิ่งถึงยิ่งดี (ครบ = เขียว) · คาร์บ/ไขมัน = เพดาน เกิน 10% = แดง "เกิน"
  const leftMode = macMode() === 'left';
  const one = (name, v, goal, color, cap) => {
    const over = cap && goal && v > goal * 1.1, done = !cap && goal && v >= goal;
    const rem = Math.max(0, goal - v);
    const p = goal ? Math.min(100, (leftMode && !done ? rem : v) / goal * 100) : 0;
    let info;
    if (over) info = `${fmt(v)} / ${fmt(goal)} ก. · ⛔ เกิน ${fmt(v - goal)} ก.`;
    else if (leftMode) {
      info = done ? `<b>✓ ครบแล้ว</b> · กิน ${fmt(v)}/${fmt(goal)} ก.`
        : cap ? `${rem > 0 ? '<b>เหลือ ' + fmt(rem) + ' ก.</b>' : '<b>เต็มพอดี</b>'} · กิน ${fmt(v)}/${fmt(goal)}`
        : `<b>ขาดอีก ${fmt(rem)} ก.</b> · กิน ${fmt(v)}/${fmt(goal)}`;
    } else {
      const txt = done ? '✓ ครบแล้ว' : cap ? (v >= goal ? 'เต็มพอดี' : 'เหลือ ' + fmt(rem)) : 'ขาด ' + fmt(rem);
      info = `${fmt(v)} / ${fmt(goal)} ก. · ${txt}`;
    }
    const bar = over ? `<i style="width:100%;background:#d9473d"></i><s style="left:${(goal / v * 100).toFixed(1)}%"></s>`
      : `<i style="width:${done ? 100 : p}%;background:${done ? 'linear-gradient(90deg,#5cc08f,#1e7b4d)' : color}"></i>`;
    return `<div class="mbar${over ? ' over' : ''}${done ? ' done' : ''}"><div class="l"><b>${name}</b><span>${info}</span></div>
      <div class="bar">${bar}</div></div>`;
  };
  return `<div class="card maccard" role="button" tabindex="0" onclick="macToggle()">${one('💪 โปรตีน', t.protein, tg.protein, 'linear-gradient(90deg,#6aa8ea,#2a78d6)')}${one('🍚 คาร์บ', t.carb, tg.carb, 'linear-gradient(90deg,#f3c75a,#c98a00)', 1)}${one('🥑 ไขมัน', t.fat, tg.fat, 'linear-gradient(90deg,#f6a07a,#eb6834)', 1)}</div>`;
}
// ชุด B: การ์ด "🌙 เตรียมเข้านอน" แบบเปลี่ยนตามช่วงเวลา (Asia/Bangkok · รองรับข้ามเที่ยงคืน)
const BED_LEAD_MIN = 90, BED_WIN_MIN = 30;
function bedLightsOff(d) { lsSet('lp_bed_off', d || ''); if (d) lsSet('lp_bed_snz', ''); keepScroll(); }
function bedSnooze() { lsSet('lp_bed_snz', String(Date.now() + 30 * 60e3)); toast('⏰ ซ่อนการ์ดเตรียมเข้านอน 30 นาที'); keepScroll(); }
function bedtimeCard(td) {
  const nowBkk = new Date(Date.now() + 7 * 3600e3);
  const nowMin = nowBkk.getUTCHours() * 60 + nowBkk.getUTCMinutes();
  if (nowMin >= 180 && nowMin < 1080) return '';   // ช่วงเช้า–บ่าย (03:00–17:59) ไม่แสดง
  const nightKey = nowMin < 180 ? addDays(td, -1) : td;   // หลังเที่ยงคืนนับเป็นคืนเดิม
  const ss = sleepStats(td), cut = caffCutOf(td);
  let recMin = hmToMin(ss && ss.recBed);
  if (recMin == null) { const cm = hmToMin(cut); recMin = cm != null ? (cm + 510) % 1440 : 22 * 60 + 30; }
  const nowAdj = nowMin < 180 ? nowMin + 1440 : nowMin;
  const recAdj = recMin < 360 ? recMin + 1440 : recMin;
  const diff = nowAdj - recAdj;
  if (diff < -BED_LEAD_MIN) return '';   // ก่อนเวลานอนแนะนำมากกว่า 90 นาที ไม่แสดง
  if (lsGet('lp_bed_off') === nightKey) {
    return `<div class="bedcard off"><span class="grow">🌙 บันทึกปิดไฟนอนแล้ว · ฝันดีครับ</span><button class="bed-undo" onclick="bedLightsOff('')">เลิกทำ</button></div>`;
  }
  const snz = Number(lsGet('lp_bed_snz') || 0);
  if (snz && Date.now() < snz) return '';
  const tdEsc = esc(nightKey).replace(/'/g, "\\'");
  if (diff <= BED_WIN_MIN) {
    const winStr = minToHm(recMin) + ' – ' + minToHm(recMin + BED_WIN_MIN);
    const cd = diff < 0
      ? (Math.round(-diff) >= 60 ? 'อีก ' + Math.floor(Math.round(-diff) / 60) + ' ชม.' + (Math.round(-diff) % 60 ? ' ' + (Math.round(-diff) % 60) + ' น.' : '') : 'อีก ' + Math.round(-diff) + ' นาที')
      : 'ถึงช่วงเข้านอนแล้ว';
    const cutMin = hmToMin(cut) || 840;
    const caffLate = dayLogs(td).filter(l => l.kind === 'food' && (hmToMin(l.time) || 0) >= cutMin && CAFF_RE.test(String(l.name || '')) && !NO_CAFF_RE.test(String(l.name || '')));
    const caffBadge = caffLate.length
      ? `<span class="bed-pill warn">☕ มีคาเฟอีนหลัง ${esc(cut)}</span>`
      : `<span class="bed-pill ok">☕ คุมคาเฟอีนแล้ว ✓</span>`;
    const sl = gv(dailyOf(td), 'sleep_min');
    const why = ss && ss.debtHr >= 1 ? 'หนี้นอนสะสม ' + ss.debtHr + ' ชม. · คืนนี้พักให้พอเพื่อฟื้นตัว'
      : sl && sl < 360 ? 'เมื่อคืนนอนแค่ ' + sleepTxt(sl) + ' · คืนนี้เก็บคืนให้พอ'
      : ss && ss.wakeAvg ? 'รักษารอบการนอน · ปกติตื่นราว ' + ss.wakeAvg
      : 'รักษารอบการนอนให้สม่ำเสมอ เพื่อฟื้นตัวเต็มที่';
    return `<div class="bedcard">
      <div class="bed-top"><span class="bed-k">🌙 เตรียมเข้านอนคืนนี้</span>${caffBadge}</div>
      <div class="bed-main"><span class="bed-win">${esc(winStr)}</span><span class="bed-cd">${esc(cd)}</span></div>
      <div class="bed-why">${esc(why)}</div>
      <div class="bed-acts"><button class="bedbtn pri" onclick="bedLightsOff('${tdEsc}')">🌙 ปิดไฟนอนแล้ว</button><button class="bedbtn" onclick="bedSnooze()">เลื่อน 30 น.</button></div>
    </div>`;
  }
  const lateMin = Math.round(diff);
  const lateTxt = lateMin >= 60 ? Math.floor(lateMin / 60) + ' ชม.' + (lateMin % 60 ? ' ' + (lateMin % 60) + ' น.' : '') : lateMin + ' นาที';
  const wakeMin = hmToMin(ss && ss.wakeAvg) != null ? hmToMin(ss.wakeAvg) : (recMin + 480) % 1440;
  let wakeAdj = wakeMin; while (wakeAdj <= nowAdj) wakeAdj += 1440;
  const remMin = Math.max(0, Math.min(720, wakeAdj - nowAdj));
  const remTxt = Math.floor(remMin / 60) + ' ชม.' + (remMin % 60 ? ' ' + (remMin % 60) + ' น.' : '');
  return `<div class="bedcard late">
    <div class="bed-top"><span class="bed-k">🌌 เลยเวลานอนแนะนำ ${esc(lateTxt)}</span></div>
    <div class="bed-main"><span class="bed-win" style="font-size:20px">นอนตอนนี้ยังได้ ~${esc(remTxt)}</span></div>
    <div class="bed-why">ไม่เป็นไรครับ วางมือถือแล้วหลับได้เลย ทุกนาทีที่ได้พักมีค่า</div>
    <div class="bed-acts"><button class="bedbtn pri" onclick="bedLightsOff('${tdEsc}')">🌙 ปิดไฟนอนตอนนี้</button></div>
  </div>`;
}
// สถานะพับการ์ดชั้น 2 หน้าวันนี้ (เก็บใน localStorage ข้ามวัน · ค่าเริ่มต้นยุบทั้ง 3 ตัว)
function foldGet() {
  try {
    const o = JSON.parse(lsGet('lp_fold') || '{}');
    return Object.assign({ plan: 0, body: 0, steps: 0 }, o && typeof o === 'object' ? o : {});
  } catch (e) { return { plan: 0, body: 0, steps: 0 }; }
}
function foldToggle(k) {
  const f = foldGet();
  f[k] = f[k] ? 0 : 1;
  lsSet('lp_fold', JSON.stringify(f));
  keepScroll();
}
// การ์ด "วันนี้ตามแผนไหม": รวมทุกเป้าไว้ที่เดียว แยกกลุ่มสี — เกิน (งดเพิ่ม) / ไม่ตามแผน / ระหว่างวัน / ตามแผน
// ของที่ต้องสะสมทั้งวัน (โปรตีน น้ำ ก้าว) ก่อน 18:00 นับเป็น "ระหว่างวัน" ไม่ใช่ไม่ตามแผน
function planEval(tg, t, td, budget) {
  if (!t.n && !t.water) return null;
  const s = S(), late = new Date().getHours() >= 18, G = { red: [], warn: [], wait: [], ok: [] }, dont = [];
  const left = Math.round(budget - t.kcal);
  const foods = dayLogs(td).filter(l => l.kind === 'food').sort((a, b) => num(b.kcal) - num(a.kcal));
  const heavy = foods.slice(0, 2).filter(l => num(l.kcal) >= 300).map(l => esc(l.name) + ' ' + fmt(num(l.kcal))).join(' · ');
  const pShort = Math.max(0, Math.round(tg.protein - t.protein)), night = new Date().getHours() >= 21;
  // แคลเกินแต่โปรตีนยังขาด → ไม่สั่ง "งดกินเพิ่ม" เฉย ๆ (ขัดกับโปรตีนขาด) บอกมื้อต่อไปให้ชัด
  if (left < 0) { G.red.push(['แคลอรี่', 'เกิน ' + fmt(-left), heavy ? 'หนักสุด: ' + heavy : '']);
    dont.push(pShort >= 15 && !night ? '👉 <b>มื้อต่อไปกินแค่โปรตีนไม่ติดมัน + ผัก (~300 แคล)</b> เช่น อกไก่ย่าง ปลานึ่ง ไข่ต้ม ต้มจืด — เติมโปรตีนที่ขาด ' + pShort + ' ก.'
      : pShort >= 15 ? '<b>งดกินเพิ่ม</b> ถ้าหิวจริง ไข่ต้มหรือนมจืด 1 กล่อง (ได้โปรตีนด้วย)' : '<b>งดกินเพิ่ม</b> ถ้าหิวเลือกผักลวก ไข่ต้ม น้ำเปล่า'); }
  else if (left < 200 && t.n) G.warn.push(['แคลอรี่', 'เหลือ ' + fmt(left), 'ใกล้เต็มแล้ว มื้อถัดไปเลือกเบา ๆ']);
  else G.ok.push(['แคลอรี่', 'เหลือ ' + fmt(left), '']);
  const cap = (name, v, goal, tip) => {
    if (!goal) return;
    if (v > goal * 1.1) { G.red.push([name, 'เกิน ' + fmt(v - goal) + ' ก.', '']); dont.push(tip); }
    else G.ok.push([name, fmt(v) + '/' + fmt(goal) + ' ก.', '']);
  };
  cap('คาร์บ (ข้าว แป้ง น้ำตาล)', t.carb, tg.carb, '<b>งดข้าว แป้ง ของหวาน</b> เพิ่มอีก');
  cap('ไขมัน (ทอด มัน กะทิ)', t.fat, tg.fat, '<b>งดของทอด หมูสามชั้น กะทิ</b>');
  const need = (name, v, goal, unit, hint) => {
    if (!goal) return;
    if (v >= goal) G.ok.push([name, '✓ ' + fmt(v) + unit, '']);
    else (late || (name === 'โปรตีน' && left < 0) ? G.warn : G.wait).push([name, 'ขาด ' + fmt(goal - v) + unit, hint]);
  };
  need('โปรตีน', t.protein, tg.protein, ' ก.', left < 0 ? 'เติมจากมื้อต่อไป แบบไม่ติดมัน ไม่มีข้าว' : 'ไข่ อกไก่ นมจืด เต้าหู้');
  need('น้ำดื่ม', t.water, num(s.water_goal) || 2500, ' มล.', '');
  const x = dailyOf(td); if (x && num(x.steps)) need('ก้าวเดิน', num(x.steps), num(s.step_goal) || 8000, ' ก้าว', '');
  { const mw = moveWeek(), nd = mw.goal - mw.min;
    if (nd <= 0) G.ok.push(['ขยับสัปดาห์นี้', '✓ ' + fmt(mw.min) + ' นาที', '']);
    else (mw.left <= 2 && nd / mw.left > 60 ? G.warn : G.wait).push(['ขยับสัปดาห์นี้', fmt(mw.min) + '/' + fmt(mw.goal) + ' นาที', 'อีกวันละ ~' + Math.ceil(nd / mw.left) + ' นาที']); }
  if (s.if_on) G.ok.push(['IF', 'กำลังอดอยู่', '']); else if (ifDue()) G.warn.push(['IF', 'ถึงเวลาเริ่มแล้ว', 'เริ่มอด ' + ifAt() + ' ตามแผน']);
  if (tripNow()) ['warn', 'wait', 'ok'].forEach(k => G[k] = G[k].filter(r => /แคลอรี่|โปรตีน/.test(r[0])));  // เดินทาง: เหลือแค่แคล + โปรตีน
  const lv = G.red.length ? 'red' : G.warn.length ? 'warn' : 'ok';
  const barLv = G.red.length ? 'red' : G.warn.length ? 'warn' : G.wait.length ? 'wait' : 'ok';
  return { G, dont, left, pShort, night, lv, barLv };
}
function planCardHtml(ev, infold) {
  if (!ev) return '';
  const { G, dont, left, pShort, night, lv } = ev;
  const head = { red: '⛔ มี ' + G.red.length + ' อย่างเกินแผน', warn: '⚠️ มี ' + G.warn.length + ' อย่างยังไม่ตามแผน', ok: '✅ วันนี้ตามแผน' }[lv];
  const row = r => `<div class="prow"><span class="n">${r[0]}${r[2] ? `<span class="d">${r[2]}</span>` : ''}</span><span class="v">${r[1]}</span></div>`;
  const grp = (k, title) => G[k].length ? `<div class="pgrp ${k}"><div class="gt">${title}</div>${G[k].map(row).join('')}${k === 'red' && dont.length ? dont.map(x => `<div class="pdont">${/^👉/.test(x) ? '' : '🚫 '}${x}</div>`).join('') : ''}</div>` : '';
  return `<div class="card pcard${infold ? ' infold' : ''}">${infold ? '' : `<div class="kick">${tripNow() ? '🧳 โหมดเดินทาง · เป้าแค่จดทุกมื้อ + โปรตีน' : '📋 วันนี้ตามแผนไหม'}</div>`}<div class="ph ${lv}">${head}</div>
    ${grp('red', left < 0 && pShort >= 15 && !night ? '⛔ เกินแล้ว — มื้อต่อไปคุมเข้ม' : '⛔ เกินแล้ว — ห้ามเพิ่ม')}${grp('warn', '⚠️ ไม่ตามแผน')}${grp('wait', '⏳ ระหว่างวัน (ยังมีเวลา)')}${grp('ok', '✅ ตามแผน')}</div>`;
}
function planCard(tg, t, td, budget) { return planCardHtml(planEval(tg, t, td, budget), false); }
function planFoldCard(tg, t, td, budget, open) {
  const ev = planEval(tg, t, td, budget);
  const title = tripNow() ? 'โหมดเดินทาง · ตามแผนไหม' : 'วันนี้ตามแผนไหม';
  if (!ev) {
    if (!open) return `<div class="foldsec"><button class="foldbar" onclick="foldToggle('plan')"><div class="ico">📋</div><div class="fmeta"><div class="ft1">${esc(title)}</div><div class="ft2">ยังไม่ได้จดอาหารหรือน้ำวันนี้</div></div><span class="foldpill">รอจด</span><span class="foldchev">▾</span></button></div>`;
    return `<div class="foldsec"><div class="foldhd"><h3>📋 ${esc(title)}</h3><button class="foldbtn" onclick="foldToggle('plan')">ยุบ ▴</button></div><div class="card pad"><div class="t2" style="white-space:normal">ยังไม่ได้จดอาหารหรือน้ำวันนี้ — จดมื้อแรกหรือดื่มน้ำแล้วแอปจะเทียบแผนให้ทันที</div></div></div>`;
  }
  if (open) {
    return `<div class="foldsec"><div class="foldhd"><h3>${tripNow() ? '🧳 โหมดเดินทาง · ตามแผนไหม' : '📋 วันนี้ตามแผนไหม'}</h3><button class="foldbtn" onclick="foldToggle('plan')">ยุบ ▴</button></div>${planCardHtml(ev, true)}</div>`;
  }
  const pill = ev.barLv === 'red' ? (ev.left < 0 ? '⛔ เกิน ' + fmt(-ev.left) + ' แคล' : '⛔ เกินแผน')
    : ev.barLv === 'warn' ? '⚠️ ไม่ตามแผน'
    : ev.barLv === 'wait' ? '⏳ ระหว่างวัน' : '✅ ตามแผน';
  const sub = ev.G.red.length ? ev.G.red.map(r => r[0].replace(/\s*\(.*\)/, '') + ' ' + r[1]).slice(0, 2).join(' · ')
    : ev.G.warn.length ? ev.G.warn.map(r => r[0].replace(/\s*\(.*\)/, '') + ' ' + r[1]).slice(0, 2).join(' · ')
    : ev.G.wait.length ? 'ยังมีเวลาอีก ' + ev.G.wait.length + ' เป้า' : 'ครบทุกเป้าแล้ววันนี้';
  const cls = ev.barLv === 'red' ? ' is-red' : ev.barLv === 'warn' ? ' is-warn' : '';
  const pcls = ev.barLv === 'red' ? 'red' : ev.barLv === 'warn' ? 'warn' : ev.barLv === 'ok' ? 'ok' : '';
  return `<div class="foldsec"><button class="foldbar${cls}" onclick="foldToggle('plan')"><div class="ico">📋</div><div class="fmeta"><div class="ft1">${esc(title)}</div><div class="ft2">${esc(sub)}</div></div><span class="foldpill ${pcls}">${esc(pill)}</span><span class="foldchev">▾</span></button></div>`;
}
function bodyFoldCard(td, open) {
  const gm = hasGarmin(), x = dailyOf(td);
  const nw = gm ? bbNow(td) : null, bbW = gm ? bbWake(td) : null, bb = nw ? nw.v : bbW;
  const sl = gv(x, 'sleep_min'), ss = sleepStats(td), cut = caffCutOf(td);
  const rd = gm ? readiness(td) : null, ra = gm ? rhrAlert(td) : null;
  if (open) {
    const gr = gm || (D.daily || []).length ? `<a class="lnk" style="min-height:44px;display:inline-flex;align-items:center;padding:0 4px" onclick="go('sum');setTimeout(()=>{const e=document.getElementById('c_rhr');if(e)e.scrollIntoView()},50)">กราฟ ›</a>` : '';
    return `<div class="foldsec"><div class="foldhd"><h3>⌚ ร่างกาย · การนอน · ความหิว</h3>${gm ? gmBtn() : ''}${gr}<button class="foldbtn" onclick="foldToggle('body')">ยุบ ▴</button></div>
      <div class="foldbody">${gm ? bodyCardToday(td) : ''}${hungerCard(td)}${gm ? rhrCalmCard(td) : ''}</div></div>`;
  }
  const parts = [];
  if (bb != null) parts.push('BB ' + bb);
  if (sl) parts.push('นอน ' + sleepTxt(sl));
  parts.push('ตัดกาแฟ ' + cut);
  let pill = '', plv = '';
  if (ra) { pill = 'ชีพจรสูง'; plv = 'red'; }
  else if (ss && ss.isDebt) { pill = 'โหมดฟื้นตัว'; plv = 'warn'; }
  else if (sl && sl < 360) { pill = 'นอนน้อย'; plv = 'warn'; }
  else if (rd && rd.lv === 'rest') { pill = 'ควรพัก'; plv = 'red'; }
  else if (rd && rd.lv === 'light') { pill = 'ฝึกเบาลง'; plv = 'warn'; }
  else if (sl && sl >= 420) { pill = 'นอนพอ'; plv = 'ok'; }
  else if (sl) { pill = 'นอนพอใช้'; plv = 'ok'; }
  else if (bb != null) { pill = bb >= 60 ? 'แบตดี' : bb >= 30 ? 'แบตกลาง' : 'แบตต่ำ'; plv = bb >= 60 ? 'ok' : bb >= 30 ? 'warn' : 'red'; }
  else { pill = gm ? 'รอข้อมูล' : 'ดูเพิ่ม'; plv = ''; }
  const cls = plv === 'red' ? ' is-red' : plv === 'warn' ? ' is-warn' : '';
  return `<div class="foldsec"><button class="foldbar${cls}" onclick="foldToggle('body')"><div class="ico">⌚</div><div class="fmeta"><div class="ft1">ร่างกาย · การนอน · ความหิว</div><div class="ft2">${esc(parts.join(' · '))}</div></div><span class="foldpill ${plv}">${esc(pill)}</span><span class="foldchev">▾</span></button></div>`;
}
function stepsFoldCard(td, open) {
  const goal = num(S().step_goal) || 8000, si = stepInfo(td), mw = moveWeek(), nd = hasGarmin() ? neatDrop(td) : null;
  if (open) {
    const gr = (D.daily || []).length ? `<a class="lnk" style="min-height:44px;display:inline-flex;align-items:center;padding:0 4px" onclick="go('sum');setTimeout(()=>{const e=document.getElementById('c_steps');if(e)e.scrollIntoView()},50)">กราฟ ›</a>` : '';
    return `<div class="foldsec"><div class="foldhd"><h3>👣 ก้าวเดิน · ขยับสัปดาห์นี้</h3>${gr}<button class="foldbtn" onclick="foldToggle('steps')">ยุบ ▴</button></div>${stepCard(td)}</div>`;
  }
  const sub = `${si ? fmt(si.steps) + '/' + fmt(goal) + ' ก้าว' : 'ยังไม่มีก้าววันนี้'} · ขยับ ${fmt(mw.min)}/${fmt(mw.goal)} นาที`;
  let pill = '', plv = '';
  if (nd) { pill = 'ก้าวลด −' + nd.pct + '%'; plv = 'warn'; }
  else if (si && si.steps >= goal && mw.min >= mw.goal) { pill = 'ครบเป้า ✓'; plv = 'ok'; }
  else if (mw.min >= mw.goal) { pill = 'ขยับครบ ✓'; plv = 'ok'; }
  else if (si && si.steps >= goal) { pill = 'ก้าวครบ ✓'; plv = 'ok'; }
  else if (mw.left <= 2 && (mw.goal - mw.min) / mw.left > 60) { pill = 'เร่งขยับ'; plv = 'warn'; }
  const cls = plv === 'warn' ? ' is-warn' : '';
  return `<div class="foldsec"><button class="foldbar${cls}" onclick="foldToggle('steps')"><div class="ico">👣</div><div class="fmeta"><div class="ft1">ก้าวเดิน · ขยับสัปดาห์นี้</div><div class="ft2">${esc(sub)}</div></div>${pill ? `<span class="foldpill ${plv}">${esc(pill)}</span>` : ''}<span class="foldchev">▾</span></button></div>`;
}
function trainStripToday(td) {
  const p = plan();
  let title = 'ฝึกวันนี้', sub = 'แตะดูแผนฝึก';
  if (W) { title = 'กำลังฝึก: ' + (W.name || 'ตามแผน'); sub = 'แตะเพื่อกลับไปนับเซ็ต'; }
  else if (!eqReady()) { sub = 'ตั้งอุปกรณ์ + จัดแผนฝึก'; }
  else if (!p || !(p.days || []).length) { sub = 'จัดแผนฝึก'; }
  else if ((D.sets || []).some(x => x.date === td && x.day_idx !== '')) { sub = '✅ วันนี้ฝึกครบแล้ว'; }
  else if (!isTrainDay(td)) { title = 'ฝึกวันนี้ · วันพักกล้าม'; sub = 'เดินเบา ๆ 20–30 นาทีพอ'; }
  else {
    const d = p.days[nextDayIdx()] || p.days[0], rd = hasGarmin() ? readiness(td) : null;
    title = 'ฝึกวันนี้: ' + (d && d.name ? d.name : 'ตามแผน');
    sub = (rd && rd.lv !== 'ok' ? rd.head + ' · ' : '') + (d && d.items ? d.items.length + ' ท่า' : 'แตะเริ่มฝึก');
  }
  return `<button class="row" onclick="tSeg='today';go('train')"><div class="ico">🏋️</div><div class="grow"><div class="t1">${esc(title)}</div><div class="t2">${esc(sub)}</div></div><span style="color:var(--muted);font-size:18px">›</span></button>`;
}
function sumStripCard(td) {
  const dw = dailyWeights(), cur = dw.length ? dw[dw.length - 1] : null;
  const av = (a, b) => { const x = dw.filter(w => w.date > a && w.date <= b); return x.length ? x.reduce((s, w) => s + w.w, 0) / x.length : null; };
  const a1 = av(addDays(td, -7), td), a0 = av(addDays(td, -14), addDays(td, -7));
  const title = cur ? 'สรุปสัปดาห์ · น้ำหนัก ' + cur.w + ' กก.' : 'สรุปสัปดาห์ · น้ำหนัก';
  const sub = a1 != null && a0 != null ? 'เฉลี่ย 7 วัน ' + r1(a1) + ' (' + (a1 <= a0 ? 'ลง ' + r1(a0 - a1) : 'ขึ้น ' + r1(a1 - a0)) + ' จากสัปดาห์ก่อน)'
    : a1 != null ? 'เฉลี่ย 7 วัน ' + r1(a1) + ' กก.'
    : cur ? 'ชั่งล่าสุด ' + dayLabel(cur.date) : 'ยังไม่มีข้อมูลน้ำหนัก · แตะดูสรุปและกราฟ';
  return `<button class="navstrip" onclick="go('sum')"><div class="ico">📈</div><div class="grow"><div class="t1">${esc(title)}</div><div class="t2">${esc(sub)}</div></div><span class="nchev">›</span></button>`;
}
function bodyNavStripCard(td) {
  const w = waists(), lw = w.length ? w[w.length - 1] : null, photos = D.photos || [], nx = nextPhotoDate(), due = nx <= td;
  const wTxt = lw ? 'รอบเอว ' + num(lw.waist) + ' ซม.' : 'ยังไม่ได้วัดรอบเอว';
  const pTxt = !photos.length ? 'ยังไม่มีรูปหุ่น' : due ? 'ถึงรอบถ่ายรูปแล้ว' : 'ถ่ายครั้งถัดไป ' + thDate(nx).replace(/ \d+$/, '');
  return `<button class="navstrip" onclick="go('body')"><div class="ico">📸</div><div class="grow"><div class="t1">รูปหุ่น · รอบเอว</div><div class="t2">${esc(wTxt)} · ${due && photos.length ? '<b style="color:var(--warn)">' + esc(pTxt) + '</b>' : esc(pTxt)}</div></div><span class="nchev">›</span></button>`;
}
function cyclingBarHtml(td, tg) {
  const cyc = tg && tg.cycling;
  if (!cyc) return '';
  const sub = cyc.manual ? 'ปรับระดับเองวันนี้' : (cyc.ySteps != null ? `ก้าวเมื่อวาน ${fmt(cyc.ySteps)}` : 'ยังไม่มีก้าวเมื่อวาน · ใช้เบา');
  return `<div class="cyc-bar"><div class="cyc-hd"><b>⚡ Calorie Cycling · โปรตีน ${tg.protein} ก.</b><span class="t2">${esc(sub)}</span></div>
    <div class="cyc-pills">${['light', 'mod', 'heavy'].map(k => {
      const c = CYCLING_LEVELS[k];
      return `<button class="cyc-pill ${cyc.key === k ? 'on' : ''}" onclick="setCyclingLevel('${k}','${td}')"><span>${c.label}</span><small>${fmt(tg.auto.kcal + c.add)}</small></button>`;
    }).join('')}</div></div>`;
}
function p1WeekCard(td) {
  if (curProfile() !== 'p1') return '';
  const rec = recoveryToday(td), plan = p1WeekPlan(td, rec);
  const dow = new Date(td + 'T12:00:00').getDay();
  const ph = trainPhase(), labels = [[1,'จ'],[2,'อ'],[3,'พ'],[4,'พฤ'],[5,'ศ'],[6,'ส'],[0,'อา']].map(([d, nm]) => [d, nm, p1PhaseDay(ph, d).short]);
  const recPill = rec ? `<span class="foldpill ${rec.level === 'red' ? 'red' : rec.level === 'yellow' ? 'warn' : 'ok'}">${rec.icon} ${esc(rec.title)} · RHR ${rec.rhr} (ฐาน ${rec.base})</span>` : '';
  return `<div class="wk-card" role="button" tabindex="0" style="cursor:pointer" onclick="tSeg='today';go('train')"><div class="wk-hd"><b>📅 ${planWeek(td) ? 'ส.' + planWeek(td) + '/50 · ' : ''}ตารางวันนี้: ${esc(plan.title)}</b>${recPill}</div>
    <div class="wk-sub">${esc(plan.sub)}${rec && rec.level !== 'green' ? ' · ' + esc(rec.advice) : ''}</div>
    <div class="wk-strip">${labels.map(([d, nm, sh]) => `<div class="wk-d ${d === dow ? 'on' : ''}${plan.isRest && d === dow ? ' rest' : ''}"><div>${nm}</div><div>${plan.isRest && d === dow ? 'พัก' : sh}</div></div>`).join('')}</div></div>`;
}
function caffFoldCard(td, open) {
  const cut = caffCutOf(td), cutMin = hmToMin(cut) || 840;
  const late = dayLogs(td).filter(l => l.kind === 'food' && (hmToMin(l.time) || 0) >= cutMin && CAFF_RE.test(String(l.name || '')) && !NO_CAFF_RE.test(String(l.name || '')));
  if (open) {
    return `<div class="foldsec"><div class="foldhd"><h3>☕ งดคาเฟอีน · จุดตัด ${esc(cut)}</h3><button class="foldbtn" onclick="foldToggle('caff')">ยุบ ▴</button></div>${caffCard()}</div>`;
  }
  const done = dayLogs(td).find(l => l.kind === 'caff' && !/หลุด/.test(String(l.note || '')));
  const pill = late.length ? 'มีหลังตัด' : done ? 'คุมแล้ว ✓' : 'จุดตัด ' + cut;
  const plv = late.length ? 'warn' : done ? 'ok' : '';
  return `<div class="foldsec"><button class="foldbar${plv === 'warn' ? ' is-warn' : ''}" onclick="foldToggle('caff')"><div class="ico">☕</div><div class="fmeta"><div class="ft1">งดคาเฟอีน</div><div class="ft2">จุดตัด ${esc(cut)}${late.length ? ' · มีหลังเวลาตัด' : ''}</div></div><span class="foldpill ${plv}">${esc(pill)}</span><span class="foldchev">▾</span></button></div>`;
}
function profChipHtml() {
  const p = ((D && D.profiles) || []).find(x => x.id === curProfile()) || { id: curProfile(), name: curProfile(), sex: S().sex };
  const ico = p.sex === 'female' ? '👩' : p.sex === 'male' ? '👨' : '👤';
  return `<button class="profchip" onclick="openProfiles()" aria-label="สลับโปรไฟล์">${ico} ${esc(p.name || p.id)} ▾</button>`;
}
// ===== หน้าแรก: หัวเขียว (วงกลมซ้าย + 3 แถบแมโครขวา) · Bento กดไว · โฟกัสวันนี้ · สุขภาพ & ติดตาม =====
function homeStreak(td) {
  let n = 0;
  for (let i = 0; i < 7; i++) {
    const d = addDays(td, -i);
    if (dayLogs(d).some(l => l.kind === 'food' || l.kind === 'water' || l.kind === 'exercise')) n++;
  }
  return n;
}
function homeHeroHtml(td, t, tg, budget, exAdd, left, over, ttc) {
  const pw = planWeek(td), st = homeStreak(td);
  const mRow = (label, v, goal, color, cap, isPro) => {
    const g = num(goal), pct = g ? Math.min(100, v / g * 100) : 0;
    const rem = Math.max(0, Math.round(g - v));
    const isOver = cap && g && v > g * 1.1;
    const isDone = !cap && g && v >= g;
    const stepBase = isPro && g >= 150 ? 130 : 0;
    const stepPct = stepBase ? Math.min(96, stepBase / g * 100) : 0;
    const right = isOver ? 'เกิน ' + fmt(Math.round(v - g)) : isDone ? 'ครบ ✓' : (stepBase && v >= stepBase ? '≥130 · ขาด ' + fmt(rem) : (cap ? 'เหลือ ' : 'ขาด ') + fmt(rem));
    const goalTxt = stepBase ? `${stepBase}→${fmt(g)} ก.` : `${fmt(g)} ก.`;
    return `<div class="hm-row${isPro ? ' pro-main' : ''}"><div class="hm-head"><span>${label} <b>${fmt(Math.round(v))}</b>/${goalTxt}</span><span class="hm-rem${isOver ? ' over' : ''}">${right}</span></div>
      <div class="hm-bar${isPro ? ' pro-bar' : ''}"><i style="width:${pct.toFixed(1)}%;background:${isOver ? '#ffb4a8' : color}"></i>${stepPct ? `<em class="hm-tick" style="left:${stepPct.toFixed(1)}%" title="ขั้นต่ำ ${stepBase} ก."></em>` : ''}</div></div>`;
  };
  return `<div class="hd h-hero${ttc ? ' ttc' : ''}"><div class="hd-in">
      <div class="hd-top">
        <div class="hd-title">วันนี้ <span class="hd-sub" style="font-weight:400">${thDate(td, true)}${pw ? ' · ส.' + pw + '/50' : ''}</span></div>
        <div class="h-top-r"><span class="h-streak" aria-label="ความสม่ำเสมอ 7 วัน">🔥 ${st}/7 วัน</span>${profChipHtml()}<button class="hd-btn" onclick="go('set')" aria-label="ตั้งค่า">⚙️</button></div>
      </div>
      <div class="h-split">
        <div class="ring h-ring">${ringSvg(t.kcal, budget, over)}<div class="c"><b>${fmt(Math.abs(left))}</b><small>${over ? 'เกินเป้า' : 'เหลือแคล'}</small><span class="h-goal">เป้า ${fmt(Math.round(budget))}</span></div></div>
        <div class="h-info">
          <div class="hi-top"><span class="hi-lbl">กินแล้ว${exAdd > 0 ? ' (+' + fmt(Math.round(exAdd)) + ')' : ''}</span><span class="hi-val">${fmt(Math.round(t.kcal))} / ${fmt(Math.round(budget))}</span></div>
          <div class="hm-stack">
            ${mRow('โปรตีน', t.protein, tg.protein, '#F5C542', false, true)}
            ${mRow('คาร์บ', t.carb, tg.carb, '#5BC0EB', true, false)}
            ${mRow('ไขมัน', t.fat, tg.fat, '#F79256', true, false)}
          </div>
        </div>
      </div>
    </div></div>`;
}
function homeIfToggle() {
  const s = S();
  if (s.if_on) { ifEnd(); return; }
  const v = todayIso() + 'T' + nowHM();
  const o = { if_on: v, if_goal: ifGoal(), if_at: ifAt() };
  sync('saveSettings', [o], () => Object.assign(D.settings, o));
  toast('⏱️ เริ่ม IF ' + v.slice(11));
  keepScroll();
}
function homeBentoHtml(s, td, t, fold) {
  const wg = num(s.water_goal) || 2500;
  const wPct = Math.min(100, wg ? t.water / wg * 100 : 0);
  const goal = ifGoal(), at = ifAt();
  let ifVal = 'ยังไม่เริ่ม', ifSub = at + '–' + addHM(at, goal), ifPct = 0, ifOn = false;
  if (s.if_on) {
    ifOn = true;
    const st = ifStartMs(s.if_on), min = Math.max(0, (Date.now() - st) / 60000);
    const end = new Date(st + goal * 3600e3), reached = min >= goal * 60;
    ifVal = hm(min) + ' ชม.';
    ifSub = reached ? 'ครบ ' + goal + ' ชม. แล้ว' : 'ครบเป้า ' + String(end.getHours()).padStart(2, '0') + ':' + String(end.getMinutes()).padStart(2, '0') + ' น.';
    ifPct = Math.min(100, min / (goal * 60) * 100);
  } else if (ifDue()) {
    ifVal = 'ถึงเวลาเริ่ม';
  }
  return `<div class="hbento">
    <div class="card hb-card" id="hb_water">
      <div class="hb-tap" role="button" tabindex="0" onclick="foldToggle('water')">
        <div class="hb-hd"><span class="hb-k">💧 น้ำดื่ม</span><span class="hb-chev">${fold.water ? '▴' : '▾'}</span></div>
        <div class="hb-val">${fmt(t.water)} <small>/ ${fmt(wg)}</small></div>
        <div class="hb-sub">${t.water >= wg ? 'ครบเป้าแล้ว ✓' : 'เหลือ ' + fmt(Math.max(0, wg - t.water)) + ' มล.'}</div>
      </div>
      <div class="hb-bar"><i style="width:${wPct.toFixed(1)}%;background:#2E90D1"></i></div>
      <div class="hb-btns">
        <button class="hb-btn mini" aria-label="ลดน้ำดื่มล่าสุด" onclick="water(-1)">−</button>
        <button class="hb-btn" onclick="water(250)">+250 มล.</button>
      </div>
      <button class="hb-btn water-ok${t.water >= wg ? ' done' : ''}" onclick="waterGoalDone()" ${t.water >= wg ? 'disabled' : ''}>${t.water >= wg ? 'ดื่มน้ำครบเป้าแล้ว ✓' : 'ดื่มน้ำถึงเป้า ✓'}</button>
    </div>
    <div class="card hb-card" id="hb_if">
      <div class="hb-tap" role="button" tabindex="0" onclick="tdlFold('if')">
        <div class="hb-hd"><span class="hb-k">⏱️ IF ${goal}:${24 - goal}</span><span class="hb-chev">${fold.if || ifMode ? '▴' : '▾'}</span></div>
        <div class="hb-val">${esc(ifVal)}</div>
        <div class="hb-sub">${esc(ifSub)}</div>
      </div>
      <div class="hb-bar"><i style="width:${ifPct.toFixed(1)}%;background:${ifOn ? '#2D8A6E' : '#CFDAD6'}"></i></div>
      <div class="hb-btns">
        <button class="hb-btn ${ifOn ? 'if-on' : 'pri'}" onclick="homeIfToggle()">${ifOn ? 'หยุดอด' : '▶ เริ่ม IF'}</button>
      </div>
    </div>
  </div>
  ${fold.water ? `<div class="hb-exp">${waterCard(td, t)}</div>` : ''}
  ${fold.if || ifMode ? `<div class="hb-exp">${ifCard()}</div>` : ''}`;
}
function homeTrainCard(td) {
  const isP1 = curProfile() === 'p1';
  let title = 'ฝึกวันนี้', sub = 'แตะดูแผนฝึก', badge = 'ไปหน้าฝึก ›';
  if (W) {
    title = 'กำลังฝึก: ' + (W.name || 'ตามแผน');
    sub = 'แตะเพื่อกลับไปนับเซ็ต';
    badge = 'ฝึกต่อ ›';
  } else if (isP1) {
    const rec = recoveryToday(td), pl = p1WeekPlan(td, rec), ph = trainPhase();
    title = 'ฝึกวันนี้ · ' + String(pl.title).split(' / ')[0];
    sub = pl.sub + (rec && rec.level !== 'green' ? ' · ' + rec.title : '') + ' · เฟส ' + ph + '/4';
  } else if (typeof isKbMode === 'function' && isKbMode()) {
    title = 'ฝึกวันนี้ · คลิป Kettlebell';
    sub = 'เปิดคลิปและกดบันทึก';
  } else {
    const p = plan();
    if (!eqReady()) sub = 'ตั้งอุปกรณ์ + จัดแผนฝึก';
    else if (!p || !(p.days || []).length) sub = 'จัดแผนฝึก';
    else if ((D.sets || []).some(x => x.date === td && x.day_idx !== '')) sub = '✅ วันนี้ฝึกครบแล้ว';
    else if (!isTrainDay(td)) { title = 'ฝึกวันนี้ · วันพักกล้าม'; sub = 'เดินเบา ๆ 20–30 นาทีพอ'; }
    else {
      const d = p.days[nextDayIdx()] || p.days[0], rd = hasGarmin() ? readiness(td) : null;
      title = 'ฝึกวันนี้ · ' + (d && d.name ? d.name : 'ตามแผน');
      sub = (rd && rd.lv !== 'ok' ? rd.head + ' · ' : '') + (d && d.items ? d.items.length + ' ท่า' : 'แตะเริ่มฝึก');
    }
  }
  return `<button class="card h-train" onclick="tSeg='today';go('train')">
    <div class="grow"><div class="ht-title">🏋️ ${esc(title)}</div><div class="ht-sub">${esc(sub)}</div></div>
    <span class="ht-go">${badge}</span>
  </button>`;
}
function homeWeightCard(tg, td) {
  const s = S(), ttc = isTtcMode(), isP1 = curProfile() === 'p1';
  const dw = dailyWeights(), cur = dw.length ? dw[dw.length - 1] : null;
  const ba = bodyAvg(weights()), avg7 = wpAvg7(td);
  const w0 = num(s.wp_w0), goal = num(s.wp_goal), hasWp = w0 > goal && goal > 0;
  const cls = 'card hw-card wpcard' + (profSex() === 'female' ? ' fem' : '') + (ttc ? ' ttc' : '');
  const topHtml = `<div class="hw-top">
    <div><div class="hb-k">⚖️ น้ำหนักวันนี้</div><div class="hw-main">${cur ? r1(cur.w) + ' <small>กก.</small>' : '<small>ยังไม่ได้ชั่ง</small>'}</div></div>
    <div class="hw-right">${ba ? `<span class="hw-trend">แนวโน้ม 14 วัน ${r1(ba.weight)} กก.</span>` : ''}${cur ? `<div class="hw-date">${cur.date === td ? 'เช้านี้' : dayLabel(cur.date)}</div>` : ''}</div>
  </div>`;
  if (WP) {
    return `<div class="${cls}" id="wpcard">${topHtml}
      <div class="hw-form">
        <label class="frow"><span>ตั้งต้น</span><input type="text" inputmode="decimal" value="${esc(WP.w0)}" oninput="WP.w0=this.value" aria-label="น้ำหนักตั้งต้น"><span class="sfx">กก.</span></label>
        <label class="frow"><span>เป้า</span><input type="text" inputmode="decimal" value="${esc(WP.goal)}" oninput="WP.goal=this.value" aria-label="น้ำหนักเป้า"><span class="sfx">กก.</span></label>
        <div class="wp-btns"><button class="btn pri" style="min-height:44px" onclick="wpSave()">บันทึกเป้า</button><button class="btn" style="min-height:44px" onclick="WP=null;render()">ยกเลิก</button></div>
      </div></div>`;
  }
  const ph = trainPhase();
  const gateLine = isP1 && ph === 1 && !ttc
    ? `<div class="hw-gate"><span>ด่านวิ่ง ≤100 กก.: <b>${ba ? (ba.weight <= 100 ? 'ผ่านเกณฑ์น้ำหนักแล้ว ✓' : 'อีก ' + r1(ba.weight - 100) + ' กก.') : 'รอชั่ง'}</b></span>${num(s.goal_weight) > 0 ? `<span>เป้า ${r1(num(s.goal_weight))} กก.</span>` : ''}</div>`
    : '';
  let progHtml = '';
  if (hasWp) {
    if (avg7 == null) {
      progHtml = `<div class="wp-note">ยังไม่มีน้ำหนักใน 7 วันนี้ ชั่งน้ำหนักก่อนหลอดจะอัปเดต</div>
        <button class="btn full" style="min-height:44px;margin-top:8px" onclick="openForm('weight')">＋ จดน้ำหนัก</button>`;
    } else {
      const pct = wpProgress(w0, goal, avg7), at = pct >= 100, left = Math.max(0, r1(avg7 - goal));
      const msg = at ? (ttc ? 'ถึงเป้าแล้ว คุยกับหมอเรื่องเริ่มตรวจหน้ายิ้มได้' : 'ถึงเป้าแล้ว 🎉 ตั้งเป้าถัดไปได้') : `เหลืออีก ${left} กก.`;
      progHtml = `<div class="wp-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(pct)}"><i style="width:${pct.toFixed(1)}%"></i></div>
        <div class="wp-nums"><span>ตั้งต้น <b>${r1(w0)}</b></span><span>เฉลี่ย 7 วัน <b>${r1(avg7)}</b></span><span>เป้า <b>${r1(goal)}</b></span></div>
        <div class="wp-msg">${msg}</div>
        ${ttc ? '<div class="wp-note">เป้านี้ตั้งเอง ไม่ใช่เกณฑ์ของ Clearblue และก่อนถึงเป้าก็ตั้งครรภ์ได้ หมอให้เริ่มก่อนได้</div>' : ''}
        ${gateLine}
        <div class="hw-foot"><button class="lnk wp-edit" onclick="wpOpen()">แก้เป้า</button><button class="lnk wp-edit" onclick="openForm('weight')">＋ จดน้ำหนัก</button></div>`;
    }
  } else {
    const refW = ba ? ba.weight : (cur ? cur.w : null);
    const gatePct = isP1 && ph === 1 && !ttc && refW != null ? (refW <= 100 ? 100 : Math.max(8, Math.min(95, (115 - refW) / 15 * 100))) : null;
    progHtml = `${gatePct != null ? `<div class="wp-bar"><i style="width:${gatePct.toFixed(1)}%"></i></div>` : ''}${gateLine}
      <div class="wp-note">${ttc ? 'เน้นดูแลสุขภาพอย่างอ่อนโยน ตั้งเป้าน้ำหนักเองได้เมื่อพร้อม' : 'ยังไม่ได้ตั้งหลอดเป้าน้ำหนัก ตั้งไว้ดูความคืบหน้าได้'}</div>
      <div class="hw-acts"><button class="btn" style="min-height:44px;flex:1" onclick="wpOpen()">ตั้งเป้าน้ำหนัก</button><button class="btn" style="min-height:44px;flex:1" onclick="openForm('weight')">＋ จดน้ำหนัก</button></div>`;
  }
  return `<div class="${cls}${hasWp && avg7 != null && wpProgress(w0, goal, avg7) >= 100 ? ' hit' : ''}" id="wpcard">${topHtml}${progHtml}</div>`;
}
function tdlRow(k, open, ico, label, val, lv, act, body, nav, id) {
  const tap = nav ? nav : `tdlFold('${k}')`;
  return `<div class="tdl-it${open ? ' open' : ''}"${id ? ` id="${id}"` : ''}><div class="tdl-row" role="button" tabindex="0" onclick="${tap}">
    <span class="tdl-ico">${ico}</span><span class="tdl-l">${esc(label)}</span><span class="tdl-v${lv ? ' ' + lv : ''}">${esc(val)}</span>
    ${act || ''}<span class="tdl-chev">${nav ? '›' : open ? '▴' : '▾'}</span></div>${open && body ? `<div class="tdl-body">${body()}</div>` : ''}</div>`;
}
function tdlFold(k) {
  const m = k === 'if' ? ifMode : k === 'caff' ? caffMode : '';
  if (k === 'if') ifMode = ''; if (k === 'caff') caffMode = '';
  if (m && !foldGet()[k]) { keepScroll(); return; }
  foldToggle(k);
}
function homeCareGroup(td, fold) {
  const showBp = isBpMode(), showCyc = isCycMode(), showTtc = isTtcMode();
  if (!showBp && !showCyc && !showTtc) return '';
  const rows = [];
  if (showBp) {
    const bpList = (D.bp || []).filter(r => String(r.date) === td);
    const bpLast = bpList.find(r => r.slot === 'pm') || bpList.find(r => r.slot === 'am') || bpList[bpList.length - 1];
    const bpVal = bpLast ? (BP_DOT[bpLast.level] || '') + ' ' + bpLast.sys + '/' + bpLast.dia : 'เตือน 19:00 น.';
    const bpLv = bpLast ? (bpLast.level === 'red' ? 'red' : bpLast.level === 'orange' || bpLast.level === 'yellow' ? 'warn' : 'ok') : '';
    const bpAct = `<button class="tdl-act" onclick="event.stopPropagation();openBpForm('${td}')">＋ วัด</button>`;
    rows.push(tdlRow('bp', !!fold.bp, '🩺', 'ความดัน', bpVal, bpLv, bpAct, () => bpCardHtml(td, true), null, 'bpcard'));
  }
  if (showCyc) {
    const { openRow, day } = pcosStatus(td);
    const cycVal = openRow ? 'วันที่ ' + day : 'ไม่อยู่ในรอบ';
    rows.push(tdlRow('cyc', !!fold.cyc, '🌸', 'รอบเดือน', cycVal, openRow ? 'ok' : '', '', () => pcosCardHtml(td, true), null, 'cyccard'));
  }
  if (showTtc) {
    const c = S().ttc_chk || {}, n = TTC_CHK.filter(([id]) => c[id]).length;
    rows.push(tdlRow('ttc', !!fold.ttc, '🩺', 'เช็กลิสต์คุยกับหมอ', '(' + n + '/' + TTC_CHK.length + ')', n === TTC_CHK.length ? 'ok' : '', '', () => ttcChkHtml(true), null, 'ttccard'));
  }
  return `<div class="h-sec"><h3>${showTtc ? 'ดูแลเฉพาะตัว · เตรียมมีบุตร' : 'ดูแลเฉพาะตัว'}</h3></div>
  <div class="tdl hg-card${showTtc ? ' ttc' : ''}">${rows.join('')}</div>`;
}
function homeHealthGroup(s, tg, td, t, budget, fold) {
  const goal = num(s.step_goal) || 8000, si = stepInfo(td), nd = hasGarmin() ? neatDrop(td) : null;
  const stVal = si ? fmt(si.steps) + ' / ' + fmt(goal) : 'ยังไม่มีก้าววันนี้';
  const gm = hasGarmin(), x = dailyOf(td), nw = gm ? bbNow(td) : null, bb = nw ? nw.v : (gm ? bbWake(td) : null);
  const sl = gv(x, 'sleep_min'), ss = sleepStats(td), rd = gm ? readiness(td) : null, ra = gm ? rhrAlert(td) : null;
  const bdParts = []; if (bb != null) bdParts.push('แบต ' + bb); if (sl) bdParts.push('นอน ' + sleepTxt(sl));
  const bdLv = ra || (rd && rd.lv === 'rest') ? 'red' : (ss && ss.isDebt) || (sl && sl < 360) || (bb != null && bb < 30) ? 'warn' : '';
  const cut = caffCutOf(td), cutMin = hmToMin(cut) || 840;
  const late = dayLogs(td).some(l => l.kind === 'food' && (hmToMin(l.time) || 0) >= cutMin && CAFF_RE.test(String(l.name || '')) && !NO_CAFF_RE.test(String(l.name || '')));
  const cfDone = dayLogs(td).some(l => l.kind === 'caff' && !/หลุด/.test(String(l.note || '')));
  const cfVal = late ? 'มีหลังจุดตัด ' + cut : cfDone ? 'คุมได้ ✓' : 'จุดตัด ' + cut;
  const ev = planEval(tg, t, td, budget);
  const pnVal = !ev ? 'ยังไม่ได้จด' : ev.barLv === 'red' ? (ev.left < 0 ? 'เกิน ' + fmt(-ev.left) + ' แคล' : 'เกินแผน') : ev.barLv === 'warn' ? 'ยังไม่ตามแผน ' + ev.G.warn.length + ' อย่าง' : ev.barLv === 'wait' ? 'ระหว่างวัน · อีก ' + ev.G.wait.length + ' เป้า' : 'ครบทุกเป้า ✓';
  const pnLv = ev ? (ev.barLv === 'red' ? 'red' : ev.barLv === 'warn' ? 'warn' : ev.barLv === 'ok' ? 'ok' : '') : '';
  const w = waists(), lw = w.length ? w[w.length - 1] : null, photos = D.photos || [], due = photos.length && nextPhotoDate() <= td;
  const phVal = due ? 'ถึงรอบถ่ายรูป' : lw ? 'เอว ' + num(lw.waist) + ' ซม.' : 'ยังไม่ได้วัด';
  const hasSup = supItems().some(i => i.on !== false);
  const grLink = id => `<a class="lnk tdl-lnk" onclick="go('sum');setTimeout(()=>{const e=document.getElementById('${id}');if(e)e.scrollIntoView()},50)">กราฟ ›</a>`;
  const watchBody = () => gm
    ? `<div class="tdl-sub">${gmBtn()}${grLink('c_rhr')}</div>${bodyCardToday(td)}${hungerCard(td)}${rhrCalmCard(td)}`
    : `<div class="card pad"><div class="t2" style="white-space:normal">⌚ Apple Watch · กรอกก้าวหรือเวลานอนเองได้ และรองรับการซิงก์ผ่าน Apple Health ในอนาคต</div></div>${hungerCard(td)}`;
  return `<div class="h-sec"><h3>สุขภาพ & ติดตาม</h3><a class="lnk" onclick="go('sum')">สรุป ›</a></div>
  <div class="hg-wrap">
    <div class="tdl hg-card">
      ${tdlRow('steps', !!fold.steps, '👣', 'ก้าว', stVal, nd ? 'warn' : si && si.steps >= goal ? 'ok' : '', '', () => `${(D.daily || []).length ? `<div class="tdl-sub">${grLink('c_steps')}</div>` : ''}${stepCard(td)}`)}
      ${tdlRow('body', !!fold.body, '⌚', gm ? 'ร่างกาย · Garmin' : 'Apple Watch', bdParts.join(' · ') || (gm ? 'รอข้อมูล' : 'ดูเพิ่ม'), bdLv, '', watchBody)}
    </div>
    <div class="tdl hg-card">
      ${tdlRow('caff', !!(fold.caff || caffMode), '☕', 'คาเฟอีน', cfVal, late ? 'warn' : cfDone ? 'ok' : '', '', () => caffCard())}
      ${tdlRow('plan', !!fold.plan, '📋', 'ตามแผนไหม', pnVal, pnLv, '', () => `${ev ? planCardHtml(ev, true) : '<div class="card pad"><div class="t2" style="white-space:normal">ยังไม่ได้จดอาหารหรือน้ำวันนี้ จดมื้อแรกแล้วการ์ดนี้จะบอกว่าตามแผนไหม</div></div>'}${cyclingBarHtml(td, tg)}`)}
      ${tdlRow('photo', false, '📸', 'รูปหุ่น · รอบเอว', phVal, due ? 'warn' : '', '', null, "go('body')")}
      ${!hasSup ? tdlRow('supadd', !!fold.supadd, '💊', 'อาหารเสริม', 'ยังไม่มีรายการ · กดเพิ่ม', '', '', () => supQuickFormHtml(true)) : ''}
    </div>
  </div>`;
}
function todayHtml() {
  const s = S(), tg = calcTarget(s), td = todayIso(), t = dayT(td);
  const eb = exEatback(s), exAdd = exAll(t) * eb, budget = tg.kcal + exAdd, left = Math.round(budget - t.kcal), over = left < 0;
  const fold = foldGet(), ttc = isTtcMode(), isP2 = curProfile() === 'p2';
  return `${homeHeroHtml(td, t, tg, budget, exAdd, left, over, ttc)}
    <div class="wrap h-body">
      ${garminSyncBar(td)}
      ${hasGarmin() ? rhrAlertCard(td) : ''}
      ${alertsHtml(tg)}
      ${tripNow() ? tripCard() : weightBounce(tg, td, true)}
      ${hasGarmin() ? neatCard(td) : ''}
      ${bedtimeCard(td)}
      ${homeBentoHtml(s, td, t, fold)}
      ${medBarHtml(td)}
      ${supCardHtml(td)}
      ${isP2 ? p2RepeatMealsCard(td) : ''}
      <div class="h-sec"><h3>โฟกัสวันนี้</h3><a class="lnk" onclick="go('diary')">ไดอารี่ ›</a></div>
      ${homeTrainCard(td)}
      ${homeWeightCard(tg, td)}
      ${homeCareGroup(td, fold)}
      ${homeHealthGroup(s, tg, td, t, budget, fold)}
    </div>`;
}

// ---------- การ์ดก้าว + การนอน ----------
let stepOpen = false;
// ===== นาทีขยับต่อสัปดาห์ (จันทร์–อาทิตย์) =====
// วันละ max(Intensity Minutes จาก Garmin, นาทีออกกำลังที่จด) — ไม่บวกกันเพราะนาฬิกานับช่วงที่จดไปแล้ว
// เป้าเริ่มต้น 250 นาที: ACSM 2009 — มากกว่า 250 นาที/สัปดาห์ สัมพันธ์กับการลดน้ำหนักที่ชัดเจน
const moveGoal = () => num(S().move_goal) || 250;
function moveWeek() {
  const td = todayIso(), mon = addDays(td, -((new Date(td + 'T12:00:00').getDay() + 6) % 7)), days = [];
  let min = 0;
  for (let i = 0; i < 7; i++) { const d = addDays(mon, i); if (d > td) { days.push(null); continue; }
    const x = dailyOf(d), m = Math.max(num(x && x.int_min), totals(dayLogs(d)).exMin); days.push(m); min += m; }
  const left = days.filter(v => v === null).length + 1;  // รวมวันนี้
  return { min: Math.round(min), days, left, goal: moveGoal() };
}
function moveCard() {
  const w = moveWeek(), p = Math.min(100, w.min / w.goal * 100), need = Math.max(0, w.goal - w.min);
  const TD = ['จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส', 'อา'], mx = Math.max(60, ...w.days.map(v => v || 0));
  return `<div class="mvcard"><div class="mvt"><span>🚶 สัปดาห์นี้ขยับ <b>${fmt(w.min)}</b> / ${fmt(w.goal)} นาที</span><span class="${need ? '' : 'ok'}">${need ? 'อีก ' + fmt(need) + ' · วันละ ~' + Math.ceil(need / w.left) + ' นาที' : 'ถึงเป้าแล้ว 🎉'}</span></div>
    <div class="sbar"><i style="width:${p}%;background:${need ? '' : '#1e7b4d'}"></i></div>
    <div class="mvd">${w.days.map((v, i) => `<div><i style="height:${v ? Math.max(3, v / mx * 28) : 0}px" class="${v === null ? 'f' : ''}"></i><span>${TD[i]}</span></div>`).join('')}</div>
    <div class="mvn">นับนาที Intensity จาก Garmin หรือที่จดออกกำลัง (วันละค่าที่มากกว่า) · เดินเร็วรอบละ 10–20 นาทีหลังมื้อก็นับ · มากกว่า 250 นาที/สัปดาห์ ลดได้ชัด (ACSM 2009)</div></div>`;
}
function setMove(v) {
  if (!confirm('ตั้งเป้าขยับ ' + v + ' นาที/สัปดาห์? (≈ วันละ ' + Math.round(v / 7) + ' นาที)')) return;
  sync('saveSettings', [{ move_goal: v }], () => { D.settings.move_goal = v; });
  toast('✅ เป้าขยับ ' + v + ' นาที/สัปดาห์ · ดูที่หน้าวันนี้'); render();
}
// ===== โหมดเดินทาง (Settings.trip {from, to}) — ไม่ต้องชั่ง เป้าแค่จดทุกมื้อ + โปรตีน =====
let tripOpen = false, tripStart = 0;
const tripOf = () => { const t = S().trip; return t && t.from && t.to ? t : null; };
const tripNow = () => { const t = tripOf(), d = todayIso(); return !!(t && d >= t.from && d <= t.to); };
const tripBack = () => { const t = tripOf(), d = todayIso(); return !!(t && d > t.to && d <= addDays(t.to, 3)); };
function setTrip(v) { sync('saveSettings', [{ trip: v }], () => { D.settings.trip = v; }); tripOpen = false; toast(v ? '🧳 ตั้งโหมดเดินทางแล้ว' : 'จบโหมดเดินทางแล้ว'); render(); }
function tripPicker() {
  const st = addDays(todayIso(), tripStart);
  return `<div class="trippick"><div class="t1">🧳 โหมดเดินทาง — ไม่ต้องชั่ง แอปไม่เตือน เป้าเหลือแค่จดทุกมื้อ + โปรตีน</div>
    <div class="sugg" style="margin-top:6px">${[[0, 'เริ่มวันนี้'], [1, 'เริ่มพรุ่งนี้']].map(([v, n]) => `<button class="chip ${tripStart === v ? 'on' : ''}" onclick="tripStart=${v};keepScroll()">${n}</button>`).join('')}</div>
    <div class="t2" style="margin:8px 0 4px">ไปกี่วัน (ถึงวันไหน)</div>
    <div class="sugg">${[2, 3, 4, 5, 7, 10].map(n => `<button class="chip" onclick="setTrip({from:'${st}',to:'${addDays(st, n - 1)}'})">${n} วัน · ถึง ${thDate(addDays(st, n - 1)).replace(/ \d+$/, '')}</button>`).join('')}</div></div>`;
}
function tripCard() {
  const t = tripOf(), left = dayDiff(todayIso(), t.to);
  return `<div class="wbc"><div class="wbox trip"><b>🧳 โหมดเดินทาง · ${left ? 'อีก ' + (left + 1) + ' วัน (ถึง ' + thDate(t.to) + ')' : 'วันสุดท้าย'}</b>
    <div>ไม่ต้องชั่ง (ชั่งข้างนอกเสื้อผ้า กระเป๋า เวลาต่าง เทียบไม่ได้) · เป้าแค่ <b>จดทุกมื้อ</b> (ถ่ายรูปส่งโค้ชก็พอ) + <b>โปรตีนให้ถึง</b> · ร้านตามสั่ง: กะเพราไก่ไข่ต้ม ข้าวน้อย · 7-11: อกไก่ ไข่ต้ม นมจืด</div>
    <div style="display:flex;gap:8px;margin-top:10px"><button class="btn sm" onclick="setTrip({from:'${t.from}',to:'${addDays(todayIso(), -1)}'})">กลับบ้านแล้ว</button><button class="btn sm" onclick="setTrip({from:'${t.from}',to:'${addDays(t.to, 1)}'})">+1 วัน</button></div></div></div>`;
}
const tripBackNote = () => `<div class="wbox trip" style="margin-bottom:8px"><b>🏠 เพิ่งกลับจากเดินทาง</b><div>น้ำหนัก 3–5 วันแรกอาจขึ้น 1–2 กก. ส่วนใหญ่เป็นน้ำจากอาหารเค็มและแป้ง จะลงเองถ้ากินตามเป้า ดูเฉลี่ย 7 วันแทน</div></div>`;

// ===== เป้าสัปดาห์ (แบบโค้ช DPP / Look AHEAD: เลือกเอง 1–2 อย่าง วัดได้ แอปนับให้) — Settings.wk_goal {week, ids, n} =====
const WK = [
  ['log', '📝 จดครบทุกมื้อ', (d, tg, t) => t.n > 0 && !partialDay(d, tg)],
  ['protein', '💪 โปรตีนถึงเป้า', (d, tg, t) => t.protein >= tg.protein * 0.9],
  ['kcal', '🍽️ ไม่เกินเป้าแคล', (d, tg, t) => t.n > 0 && !partialDay(d, tg) && t.kcal <= tg.kcal + exBack(exAll(t))],
  ['water', '💧 น้ำถึงเป้า', (d, tg, t) => t.water >= (num(S().water_goal) || 2500)],
  ['sleep', '😴 นอน ≥ 7 ชม.', d => num((dailyOf(d) || {}).sleep_min) >= 420],
  ['move', '🚶 ขยับครบเป้าสัปดาห์', null]
];
let wkPick = [];
const monOf = d => addDays(d, -((new Date(d + 'T12:00:00').getDay() + 6) % 7));
function wkEval(id, mon, tg) {
  const g = WK.find(x => x[0] === id), td = todayIso(), days = [];
  if (!g) return null;
  if (!g[2]) { const w = moveWeek(); return { id, name: g[1], weekly: true, val: w.min, goal: w.goal, done: w.min >= w.goal }; }
  for (let i = 0; i < 7; i++) { const d = addDays(mon, i); if (d > td) { days.push(null); continue; } const ok = g[2](d, tg, dayT(d)); days.push(ok ? 1 : d === td ? null : 0); }
  return { id, name: g[1], days, cnt: days.filter(v => v === 1).length };
}
function wkCard(tg) {
  const s = S(), td = todayIso(), mon = monOf(td), wg = s.wk_goal, n = (wg && wg.n) || 5;
  if (!wg || wg.week !== mon || !(wg.ids || []).length) {
    let prev = '';
    if (wg && wg.week === addDays(mon, -7) && (wg.ids || []).length) prev = `<div class="wkprev">สัปดาห์ที่แล้ว: ${wg.ids.map(id => { const r = wkEval(id, wg.week, tg); return r ? (r.weekly ? r.name.replace(/^\S+\s/, '') + (r.done ? ' ✓' : '') : r.name.replace(/^\S+\s/, '') + ' ' + r.cnt + '/' + n + (r.cnt >= n ? ' ✓' : '')) : ''; }).join(' · ')}</div>`;
    return `<div class="card wkcard"><div class="kick">🎯 เป้าสัปดาห์นี้</div><div class="wkh">เลือก 1–2 อย่างที่จะทำให้ได้ ${n} วัน</div>${prev}
      <div class="sugg" style="margin-top:8px">${WK.map(([id, nm]) => `<button class="chip ${wkPick.includes(id) ? 'on' : ''}" onclick="wkToggle('${id}')">${nm}</button>`).join('')}</div>
      <button class="btn pri full" style="margin-top:10px" ${wkPick.length ? '' : 'disabled'} onclick="wkSave()">เริ่มสัปดาห์นี้</button>
      <div class="note2" style="margin-top:6px">โค้ชลดน้ำหนักในงานวิจัย (DPP, Look AHEAD) ให้ตั้งเป้าเล็กที่วัดได้ทีละ 1–2 อย่าง แล้วเช็กทุกสัปดาห์</div></div>`;
  }
  const TD = ['จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส', 'อา'];
  const rows = wg.ids.map(id => wkEval(id, mon, tg)).filter(Boolean).map(r => r.weekly
    ? `<div class="wkr"><div class="wkn">${r.name}<span class="${r.done ? 'ok' : ''}">${fmt(r.val)}/${fmt(r.goal)} นาที${r.done ? ' 🎉' : ''}</span></div></div>`
    : `<div class="wkr"><div class="wkn">${r.name}<span class="${r.cnt >= n ? 'ok' : ''}">${r.cnt >= n ? 'ครบ ' + r.cnt + ' วัน 🎉' : r.cnt + '/' + n + ' วัน'}</span></div>
      <div class="wkd">${r.days.map((v, i) => `<div><i class="${v === 1 ? 'y' : v === 0 ? 'x' : addDays(mon, i) === td ? 't' : ''}">${v === 1 ? '✓' : v === 0 ? '–' : ''}</i><span>${TD[i]}</span></div>`).join('')}</div></div>`).join('');
  return `<div class="card wkcard"><div class="kick" style="display:flex;justify-content:space-between">🎯 เป้าสัปดาห์นี้<a class="lnk" style="font-size:13px" onclick="wkPick=${esc(JSON.stringify(wg.ids))};wkReset()">เปลี่ยน</a></div>${rows}</div>`;
}
function wkToggle(id) { wkPick = wkPick.includes(id) ? wkPick.filter(x => x !== id) : wkPick.concat(id).slice(-2); keepScroll(); }
function wkSave() { const v = { week: monOf(todayIso()), ids: wkPick.slice(0, 2), n: 5 }; sync('saveSettings', [{ wk_goal: v }], () => { D.settings.wk_goal = v; }); wkPick = []; toast('🎯 ตั้งเป้าสัปดาห์แล้ว'); render(); }
function wkReset() { const v = Object.assign({}, S().wk_goal, { ids: [] }); D.settings.wk_goal = v; keepScroll(); }
function stepCard(td) {
  if (!(D.daily || []).length) return `<div class="card stepcard"><button class="row" onclick="openShortcut()"><div class="ico">⌚</div><div class="grow"><div class="t1">ดึงก้าว + การนอนจากนาฬิกา</div><div class="t2">ตั้งทางลัดครั้งเดียว ข้อมูลไหลเข้าเอง</div></div><span>›</span></button>${moveCard()}</div>`;
  const goal = num(S().step_goal) || 8000, si = stepInfo(td), x = dailyOf(td);
  const last = (D.daily || []).filter(r => hasSteps(r)).sort((a, b) => a.date < b.date ? -1 : 1).pop();
  let top;
  if (si) {
    const p = Math.min(100, si.steps / goal * 100), eb = exEatback(), stAdd = si.kcal * eb;
    top = `<button class="stp" onclick="stepOpen=!stepOpen;keepScroll()">
      <div class="top"><div class="big">${fmt(si.steps)} <small>/ ${fmt(goal)} ก้าว</small></div><span class="kc">${si.kcal && eb > 0 ? '+' + fmt(stAdd) + ' แคล' : eb === 0 ? 'ไม่คืนแคล' : 'ยังไม่ได้คืน'}</span></div>
      <div class="sbar"><i style="width:${p}%"></i><em style="left:${Math.min(100, STEP_BASE / goal * 100)}%"></em></div>
      <div class="meta"><span>${si.steps >= goal ? 'ถึงเป้าแล้ว 🎉' : 'อีก ' + fmt(goal - si.steps) + ' ก้าว ≈ ' + Math.ceil((goal - si.steps) / 110) + ' นาที'}</span><span>${si.at ? 'อัปเดต ' + si.at : ''} ⓘ</span></div>
      ${stepOpen ? `<div class="why">ก้าวปกติวันละ ${fmt(STEP_BASE)} รวมอยู่ในเป้า ${fmt(calcTarget(S()).kcal)} แคลแล้ว จึงนับเฉพาะส่วนที่เกิน<br>
        ${fmt(si.steps)}${si.used ? ' − ' + fmt(si.used) + ' (ช่วงเดิน/วิ่งที่จดเป็นออกกำลังแล้ว)' : ''} − ${fmt(STEP_BASE)} = <b>${fmt(si.extra)} ก้าว</b> ≈ ${fmt(si.kcal)} แคล<br>
        ${eb === 0 ? 'ตั้งค่าไม่คืนแคลออกกำลัง (0%)' : (eb === 0.5 ? 'บวกคืนครึ่งเดียวเหมือนออกกำลัง' : 'บวกคืน ' + Math.round(eb * 100) + '% เหมือนออกกำลัง') + ' = <b>+' + fmt(stAdd) + ' แคล</b>'}<br><span style="opacity:.75">เลขแคลในแอปสุขภาพนับการขยับทุกอย่าง รวมช่วงที่จดแยกไว้แล้ว ตัวเลขจึงไม่เท่ากัน</span></div>` : ''}
    </button>`;
  } else {
    top = `<div class="row"><div class="ico">👣</div><div class="grow"><div class="t1">ยังไม่มีก้าววันนี้</div><div class="t2">${last ? 'ล่าสุด ' + dayLabel(last.date) + ' ' + fmt(num(last.steps)) + ' ก้าว · ' : ''}<a href="gcm-ciq://" style="color:inherit;text-decoration:underline;font-weight:700" onclick="event.stopPropagation()">เปิด Garmin Connect</a> แล้วปิด เพื่อดึงใหม่</div></div></div>`;
  }
  const sl = x && num(x.sleep_min) > 0 && !x.garmin_at ? x : null;   // มีการ์ดร่างกายวันนี้แล้ว ไม่ซ้ำการนอน
  const slSr = sl ? sleepRange(sl) : '';
  const slr = sl ? `<div class="slrow"><div class="ico">😴</div><div class="grow"><b>${sleepTxt(sl.sleep_min)}</b><div class="t2">เมื่อคืน${slSr ? ' ' + esc(slSr) : ''}${num(sl.sleep_min) < 360 ? ' · นอนน้อย หิวง่ายขึ้น ระวังมื้อดึก' : ''}</div></div></div>` : '';
  return `<div class="card stepcard">${top}${si ? neatHint(td, si, goal) : ''}${moveCard()}${slr}</div>`;
}

function p2RepeatMealsCard(td) {
  const seen = {}, rec = [];
  const list = logs().filter(l => l.kind === 'food' && l.name).slice().reverse();
  for (const l of list) {
    const k = String(l.name).trim().toLowerCase();
    if (!k || seen[k]) continue;
    seen[k] = 1; rec.push(l);
    if (rec.length >= 3) break;
  }
  if (!rec.length) return '';
  return `<div class="p2rep"><div class="p2rep-hd"><span>🍽️ กดซ้ำมื้อเดิม (3 ล่าสุด)</span><a class="lnk" onclick="go('coach')">💬 พิมพ์เอง</a></div>
    <div class="p2rep-list">${rec.map(l => `<button class="p2rep-btn" onclick="repeatFood('${esc(l.log_id)}','${td}')"><span class="grow"><b>${esc(l.name)}</b>${l.qty ? ` <small style="color:var(--muted)">(${esc(l.qty)})</small>` : ''}</span><span style="color:#1E7B4D;font-weight:700;flex:none">＋ ${fmt(num(l.kcal))} แคล</span></button>`).join('')}</div></div>`;
}
function repeatFood(id, td) {
  const src = logs().find(l => l.log_id === id);
  if (!src) return;
  const hm = nowHM();
  const o = { log_id: newLogId(), date: td || todayIso(), time: hm, kind: 'food', meal: mealOf(hm), name: src.name, qty: src.qty || '',
    kcal: num(src.kcal), protein: num(src.protein), carb: num(src.carb), fat: num(src.fat), source: 'repeat', note: 'กดซ้ำมื้อเดิม', created_at: todayIso() + ' ' + hm + ':00', parts: src.parts || '' };
  sync('saveLog', [o], () => { D.log.push(o); });
  toast('จดซ้ำ "' + src.name + '" แล้ว ✓');
}
// ---------- น้ำดื่ม ----------
let wOpen = false, wAmt = 330;
const W_CHIPS = [[100, 'จิบ ๆ'], [200, 'แก้วเล็ก'], [330, 'กระป๋อง'], [500, 'ขวดกลาง'], [750, 'กระบอก'], [1000, '1 ลิตร'], [1500, 'ขวดใหญ่']];
function bottleSvg(p) {
  const y = 92 - 80 * Math.min(1, p);
  return `<svg viewBox="0 0 64 96" width="64" height="96"><defs><clipPath id="bc"><path d="M22 4h20v10q12 6 12 18v54q0 6-6 6H16q-6 0-6-6V32q0-12 12-18z"/></clipPath>
      <linearGradient id="wg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7cc0f0"/><stop offset="1" stop-color="#3d8fd6"/></linearGradient></defs>
    <path d="M22 4h20v10q12 6 12 18v54q0 6-6 6H16q-6 0-6-6V32q0-12 12-18z" fill="#EAF3FB" stroke="#9cbfdc" stroke-width="2"/>
    <g clip-path="url(#bc)"><path d="M0 ${y} q8 -5 16 0 t16 0 t16 0 t16 0 V96 H0z" fill="url(#wg)"/></g>
    <text x="32" y="60" text-anchor="middle" font-size="14" font-weight="700" fill="${p > .5 ? '#fff' : '#1f5f91'}">${Math.round(p * 100)}%</text></svg>`;
}
// ปุ่มที่สอง = ปริมาณที่ใช้บ่อยสุด (ไม่นับ 250)
function waterFav() {
  const c = {};
  logs().filter(l => l.kind === 'water' && num(l.ml) !== 250 && num(l.ml) > 0).forEach(l => c[num(l.ml)] = (c[num(l.ml)] || 0) + 1);
  const best = Object.keys(c).sort((a, b) => c[b] - c[a])[0];
  return best ? Number(best) : 600;
}
function waterCard(date, t) {
  const wg = num(S().water_goal) || 2500, wl = dayLogs(date).filter(l => l.kind === 'water'), last = wl[wl.length - 1];
  const fav = waterFav(), favName = (W_CHIPS.find(c => c[0] === fav) || [0, fav === 600 ? 'ขวดเล็ก' : 'ที่ใช้บ่อย'])[1];
  const rest = Math.max(0, wg - t.water);
  return `<div class="card wcardbox">
      <div class="wcard">${bottleSvg(t.water / wg)}<div class="grow">
        <div class="wnum">${fmt(t.water)} <small>/ ${fmt(wg)} มล.</small></div>
        <div class="t2" style="white-space:normal">${rest ? `อีก ${fmt(rest)} มล. ≈ ${Math.ceil(rest / 250)} แก้ว` : 'ครบเป้าแล้ว 🎉'}</div>
        ${last ? `<div class="wlog">ล่าสุด ${fmt(num(last.ml))} มล. ${esc(last.time || '')}<a onclick="water(-1)">ลบ</a></div>` : ''}</div></div>
      <div class="wbtns"><button onclick="water(250)">+250<small>แก้ว</small></button><button onclick="water(${fav})">+${fav}<small>${favName}</small></button>
        ${rest ? `<button class="pri" onclick="waterGoalDone()">ถึงเป้า ✓<small>+${fmt(rest)}</small></button>` : ''}
        <button class="more ${wOpen ? 'on' : ''}" onclick="wOpen=!wOpen;keepScroll()">${wOpen ? '✕ ปิด' : '＋ อื่น ๆ'}<small>กำหนดเอง</small></button></div>
      ${wOpen ? `<div class="wcustom"><div class="t2" style="margin-bottom:8px">เลือกปริมาณ หรือพิมพ์เอง</div>
        <div class="chips">${W_CHIPS.map(([m, n]) => `<button class="chip ${wAmt === m ? 'on' : ''}" onclick="wAmt=${m};keepScroll()">${n} ${m}</button>`).join('')}</div>
        <div class="inrow"><label><input id="wIn" value="${wAmt}" inputmode="numeric" oninput="wAmt=num(this.value)"><span class="t2">มล.</span></label>
          <button class="btn pri" onclick="saveWaterCustom()">บันทึก</button></div></div>` : ''}
    </div>`;
}
function saveWaterCustom() {
  const el = document.getElementById('wIn'), ml = Math.round(num(el ? el.value : wAmt));
  if (!ml || ml < 10 || ml > 5000) return alert('ใส่ปริมาณ 10–5000 มล.');
  if (el) el.blur();
  wOpen = false; water(ml);
}

// ===== IF อดอาหาร =====
// Settings: if_goal (ชม.), if_at (เวลาเริ่มตามแผน 'HH:MM'), if_on (กำลังอด: 'YYYY-MM-DDTHH:MM' หรือ '')
// จบแล้ว → Log kind 'fast' (date/time = เริ่ม, minutes) · ยืนยันเวลาในการ์ด (ไม่เด้ง) ด้วย input time = วงล้อของ iPhone
let ifMode = '', ifSel = null, ifEditId = '';   // ifMode: '' | 'start' | 'end' | 'set' | 'edit'
const ifStartMs = v => new Date(String(v) + ':00').getTime();
const isoMin = d => isoOf(d) + 'T' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
const hm = m => Math.floor(m / 60) + ':' + String(Math.floor(m % 60)).padStart(2, '0');
const hmTxt = m => { const h = Math.floor(m / 60), n = Math.round(m % 60); return h + ' ชม.' + (n ? ' ' + n + ' น.' : ''); };
const ifGoal = () => num(S().if_goal) || 14;
const ifAt = () => S().if_at || '20:00';
const addHM = (t, h) => { const [a, b] = t.split(':').map(Number), m = ((a * 60 + b + h * 60) % 1440 + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
function lastFoodAt() {
  const f = logs().filter(l => l.kind === 'food').map(l => l.date + 'T' + String(l.time || '12:00').padStart(5, '0')).sort().pop();
  return f && (Date.now() - ifStartMs(f)) < 20 * 3600e3 && Date.now() > ifStartMs(f) ? f : '';
}
const fastsAll = () => logs().filter(l => l.kind === 'fast').sort((a, b) => (a.date + a.time) < (b.date + b.time) ? 1 : -1);
const fastEnd = l => isoMin(new Date(ifStartMs(l.date + 'T' + l.time) + num(l.minutes) * 60000));
// ถึงเวลาเริ่มตามแผนแล้วหรือยัง (ช่วง 6 ชม. หลังเวลาเริ่ม และยังไม่ได้อดวันนี้)
function ifDue() {
  const now = new Date(), at = new Date(isoOf(now) + 'T' + ifAt() + ':00').getTime(), t = now.getTime();
  return !S().if_on && t >= at && t < at + 6 * 3600e3 && !fastsAll().some(l => ifStartMs(l.date + 'T' + l.time) > at - 3 * 3600e3);
}
const IF_PH = [[0, 'ย่อยมื้อล่าสุด'], [4, 'น้ำตาลในเลือดเริ่มลด ใช้พลังงานสะสม'], [12, 'ร่างกายดึงไขมันมาใช้มากขึ้น'], [16, 'ครบช่วงหลักแล้ว ทำได้ดี']];
// ตัวเลือกเวลา: วัน (เมื่อวาน/วันนี้) + input time + ชิปลัด
// ---------- วงล้อเลือกวัน/ชั่วโมง/นาที (ทำเอง ใช้ scroll-snap — input time ของ iOS ที่แต่งไว้แตะไม่ติด) ----------
// WH[key] = { o: อ็อบเจกต์ {d, t} ที่จะแก้, days: [YYYY-MM-DD ...] }
const WH = {}, WROW = 40;
const dayName = d => d === todayIso() ? 'วันนี้' : d === addDays(todayIso(), -1) ? 'เมื่อวาน' : thDate(d).replace(/ \d+$/, '');
function wheelHtml(key, o, nDays) {
  const days = []; for (let i = nDays - 1; i >= 0; i--) days.push(addDays(todayIso(), -i));
  if (days.indexOf(o.d) < 0) days.unshift(o.d);
  WH[key] = { o, days };
  const col = (c, items) => `<div class="wcol" data-k="${key}" data-c="${c}" onscroll="wheelScroll(this)">${items.map((x, i) => `<div class="wit" onclick="wheelTap(this,${i})">${x}</div>`).join('')}</div>`;
  const hh = [], mm = []; for (let i = 0; i < 24; i++) hh.push(String(i).padStart(2, '0')); for (let i = 0; i < 60; i++) mm.push(String(i).padStart(2, '0'));
  setTimeout(() => wheelSet(key), 0);
  return `<div class="wheel" id="wh_${key}"><div class="wband"></div>${col('d', days.map(dayName))}${col('h', hh)}<div class="wsep">:</div>${col('m', mm)}</div>`;
}
function wheelSet(key) {
  const w = WH[key], box = document.getElementById('wh_' + key); if (!w || !box) return;
  const [h, m] = w.o.t.split(':').map(Number), idx = { d: Math.max(0, w.days.indexOf(w.o.d)), h, m };
  box.querySelectorAll('.wcol').forEach(el => { el._lock = 1; el.scrollTop = idx[el.dataset.c] * WROW; setTimeout(() => el._lock = 0, 80); });
}
function wheelScroll(el) {
  if (el._lock) return;
  clearTimeout(el._t);
  el._t = setTimeout(() => {
    const w = WH[el.dataset.k]; if (!w) return;
    const n = el.children.length, i = Math.max(0, Math.min(n - 1, Math.round(el.scrollTop / WROW)));
    const [h, m] = w.o.t.split(':');
    if (el.dataset.c === 'd') w.o.d = w.days[i];
    if (el.dataset.c === 'h') w.o.t = String(i).padStart(2, '0') + ':' + m;
    if (el.dataset.c === 'm') w.o.t = h + ':' + String(i).padStart(2, '0');
  }, 90);
}
function wheelTap(it, i) { const el = it.parentNode; el.scrollTo({ top: i * WROW, behavior: 'smooth' }); }
function ifPicker(title, sel, chips, okTxt, ok) {
  return `<div class="ifpick"><div class="t1" style="text-align:center;margin-bottom:6px">${title}</div>
    ${wheelHtml('if', sel, 2)}
    <div class="sugg" style="justify-content:center;margin-top:8px">${chips.map(([n, d, t]) => `<button class="chip" onclick="ifSel.d='${d}';ifSel.t='${t}';wheelSet('if')">${n}</button>`).join('')}</div>
    <div class="ifbtns"><button class="btn" onclick="ifMode='';ifRe()">ยกเลิก</button><button class="btn pri" style="flex:2" onclick="${ok}">${okTxt}</button></div></div>`;
}
const selIso = sel => sel.d + 'T' + sel.t;
const selOf = iso => ({ d: iso.slice(0, 10), t: iso.slice(11, 16) });
const selNow = () => ({ d: todayIso(), t: nowHM() });
function ifCard() {
  const s = S(), goal = ifGoal(), at = ifAt(), done = fastsAll();
  if (ifMode === 'end' && !s.if_on) ifMode = '';
  const week = done.filter(l => l.date >= addDays(todayIso(), -6));
  const hist = week.length ? `<button class="ifhist" onclick="go('ifh')">7 วัน: ${week.slice().reverse().map(l => `<span class="${num(l.minutes) >= goal * 60 ? 'ok' : ''}">${(num(l.minutes) / 60).toFixed(0)}</span>`).join('')} ชม. <u>ประวัติ ›</u></button>` : '';
  const menu = `<div class="ifmenu"><button onclick="go('ifh')">📋 ประวัติ</button><button onclick="ifMode=ifMode==='set'?'':'set';ifRe()">⚙️ ตั้งค่า</button></div>`;
  let body = '';
  if (ifMode === 'set') {
    body = `<div class="setrows" style="margin-top:4px"><div class="setrow col"><span>แผน IF</span><div class="sugg">${[14, 16, 18, 20].map(h => `<button class="chip ${goal === h ? 'on' : ''}" onclick="setIf({if_goal:${h}})">${h}:${24 - h}</button>`).join('')}</div></div>
      <div class="setrow col"><span>เวลาเริ่มอด</span><div class="sugg">${['14:00', '16:00', '17:00', '18:00', '19:00', '20:00', '21:00'].map(t => `<button class="chip ${at === t ? 'on' : ''}" onclick="setIf({if_at:'${t}'})">${t}</button>`).join('')}</div></div>
      <div class="setrow"><span>เวลากินได้</span><b>${addHM(at, goal)}</b></div></div>
      <p class="note" style="margin:6px 0 0">แนะนำ IF 14:10 ยืดหยุ่น · ปิดครัวก่อน 20:00 น. (ห่างเวลานอน ≥ 3 ชม.) · ระหว่างอดดื่มน้ำ กาแฟดำ ชาไม่หวานได้ · ช่วงกินยังคุมแคลและโปรตีนตามเป้า · ถ้ามีเบาหวานหรือกินยาประจำ ปรึกษาหมอก่อน</p>
      <button class="btn full" style="margin-top:8px" onclick="ifMode='';ifRe()">เสร็จ</button>`;
  } else if (ifMode === 'start') {
    const lf = lastFoodAt(), ch = [['ตอนนี้', todayIso(), nowHM()]];
    if (lf) ch.push(['มื้อล่าสุด ' + lf.slice(11), lf.slice(0, 10), lf.slice(11)]);
    ch.push(['ตามแผน ' + at, new Date().getHours() * 60 + new Date().getMinutes() >= +at.slice(0, 2) * 60 + +at.slice(3) ? todayIso() : addDays(todayIso(), -1), at]);
    body = ifPicker('ยืนยันเวลาเริ่มอด', ifSel, ch, '▶ เริ่ม IF', 'ifStartSel()');
  } else if (ifMode === 'end' && s.if_on) {
    body = ifPicker('ยืนยันเวลาจบ (กินมื้อแรก)', ifSel, [['ตอนนี้', todayIso(), nowHM()]], '✅ จบ IF', 'ifEndSel()');
  } else if (s.if_on) {
    const st = ifStartMs(s.if_on), min = Math.max(0, (Date.now() - st) / 60000), pct = Math.min(1, min / (goal * 60));
    const end = new Date(st + goal * 3600e3), reached = min >= goal * 60, ph = IF_PH.filter(p => min / 60 >= p[0]).pop()[1], R = 34, C = 2 * Math.PI * R;
    body = `<div class="ifrun"><div class="ifring"><svg viewBox="0 0 80 80"><circle cx="40" cy="40" r="${R}" fill="none" stroke="#EDE7FB" stroke-width="8"/><circle cx="40" cy="40" r="${R}" fill="none" stroke="${reached ? '#1E7B4D' : '#6B4FD0'}" stroke-width="8" stroke-linecap="round" stroke-dasharray="${(C * pct).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 40 40)"/></svg>
        <div class="c"><b>${hm(min)}</b><small>/ ${goal} ชม.</small></div></div>
      <div class="grow"><div class="t1">${reached ? '🎉 ครบ ' + goal + ' ชม. แล้ว กินได้' : 'กำลังอดอาหาร'}</div>
        <div class="t2">เริ่ม ${s.if_on.slice(0, 10) !== todayIso() ? 'เมื่อวาน ' : ''}${s.if_on.slice(11)} · ${reached ? 'เลยมา ' + hm(min - goal * 60) + ' ชม.' : 'กินได้ ' + String(end.getHours()).padStart(2, '0') + ':' + String(end.getMinutes()).padStart(2, '0') + (isoOf(end) !== todayIso() ? ' พรุ่งนี้' : '')}</div>
        <div class="ifph">${ph}</div></div></div>
      <div class="ifbtns"><button class="btn sm" onclick="ifSel=selOf(S().if_on);ifMode='start';ifRe()">แก้เวลาเริ่ม</button><button class="btn sm" onclick="ifCancel()">ยกเลิก</button><button class="btn sm pri" style="flex:1.4" onclick="ifSel=selNow();ifMode='end';ifRe()">${reached ? '✅ จบ IF' : 'จบ IF'}</button></div>
      <p class="note" style="margin:6px 0 0">จดอาหารเมื่อไร จะจบ IF ให้อัตโนมัติ</p>`;
  } else {
    const due = ifDue();
    body = `<div class="ifidle"><div class="grow"><div class="t1">${due ? '🔔 ถึงเวลาเริ่ม IF แล้ว' : 'การอดอาหาร (IF) ' + goal + ':' + (24 - goal)}</div>
        <div class="t2">${at} – ${addHM(at, goal)}${done[0] ? ' · ครั้งก่อน ' + hmTxt(num(done[0].minutes)) : ''}</div></div>
      <button class="ifgo" onclick="ifSel=selNow();ifMode='start';ifRe()">▶ เริ่ม IF</button></div>`;
  }
  return `<div class="card ifcard ${s.if_on && !ifMode ? 'on' : ''} ${ifDue() && !ifMode ? 'due' : ''}" id="ifcard">${body}${ifMode ? '' : hist}${ifMode ? '' : menu}</div>`;
}
function ifRe() { const el = document.getElementById('ifcard'); if (el) el.outerHTML = ifCard(); else keepScroll(); }
function setIf(o) { sync('saveSettings', [o], () => Object.assign(D.settings, o)); ifRe(); }
function ifStartSel() {
  const v = selIso(ifSel); if (ifStartMs(v) > Date.now() + 60000) return alert('เวลาเริ่มอยู่ในอนาคต');
  ifMode = ''; const o = { if_on: v, if_goal: ifGoal(), if_at: ifAt() };
  sync('saveSettings', [o], () => Object.assign(D.settings, o)); toast('⏱️ เริ่ม IF ' + v.slice(11)); keepScroll();
}
function ifEndSel() { const v = selIso(ifSel); if (ifStartMs(v) <= ifStartMs(S().if_on)) return alert('เวลาจบต้องหลังเวลาเริ่ม'); ifMode = ''; ifEnd(ifStartMs(v)); }
function ifEnd(atMs) {
  const s = S(); if (!s.if_on) return;
  const min = Math.round(((atMs || Date.now()) - ifStartMs(s.if_on)) / 60000);
  const o = { log_id: newLogId(), kind: 'fast', date: s.if_on.slice(0, 10), time: s.if_on.slice(11), name: 'อดอาหาร', minutes: Math.max(0, min), note: 'เป้า ' + ifGoal() + ' ชม.', source: 'tap' };
  if (min >= 30) sync('saveLog', [o], () => D.log.push(o));
  sync('saveSettings', [{ if_on: '' }], () => { D.settings.if_on = ''; });
  keepScroll(); toast(`✅ อดไป ${hmTxt(Math.max(0, min))}`);
}
function ifCancel() { if (!confirm('ยกเลิกรอบนี้ (ไม่บันทึก)?')) return; sync('saveSettings', [{ if_on: '' }], () => { D.settings.if_on = ''; }); keepScroll(); }
// จดอาหารหลังเวลาเริ่ม > 30 นาที → จบ IF ที่เวลามื้อนั้นอัตโนมัติ
function ifAutoEnd() {
  const s = S(); if (!s.if_on || ifMode) return;
  const st = ifStartMs(s.if_on);
  const f = logs().filter(l => l.kind === 'food').map(l => ifStartMs(l.date + 'T' + String(l.time || '12:00').padStart(5, '0'))).filter(t => t > st + 30 * 60000 && t <= Date.now() + 5 * 60000).sort()[0];
  if (f) ifEnd(f);
}
setInterval(() => {
  if (tab === 'today' && D) {
    if (!ifMode && (S().if_on || ifDue())) ifRe();
    if (!caffMode && (S().caff_on || caffDue())) caffRe();
  }
}, 30000);

// ===== งดคาเฟอีนแบบ IF =====
// Settings: caff_on ('YYYY-MM-DDTHH:MM' หรือ ''), caff_cut_custom ('HH:MM' หรือ '' = อัตโนมัติตาม caffCut(recBed))
// จบแล้ว → Log kind 'caff' (date/time = เริ่ม, name: 'งดคาเฟอีน', minutes, note, source: 'tap')
let caffMode = '', caffSel = null, caffBusy = false;   // caffMode: '' | 'start' | 'end' | 'slip' | 'set' | 'hist'
const caffMs = v => Date.parse(String(v || '').slice(0, 16) + ':00+07:00');
const bkkHM = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(11, 16);
const caffNowSel = () => ({ d: todayIso(), t: bkkHM() });
function caffCutOf(td) {
  const custom = String(S().caff_cut_custom || '').trim();
  if (/^\d{1,2}:\d{2}$/.test(custom)) return custom.padStart(5, '0');
  return caffCut(sleepStats(td || todayIso()).recBed);
}
function caffTarget(td, cut) {
  const ss = sleepStats(td || todayIso()), cutMin = hmToMin(cut) || 840;
  const recMin = hmToMin(ss.recBed);
  if (recMin != null) {
    const diff = (recMin - cutMin + 1440) % 1440;
    if (diff >= 360 && diff <= 720) return { goalMin: diff, bed: ss.recBed };
  }
  return { goalMin: 510, bed: minToHm((cutMin + 510) % 1440) };
}
const caffsAll = () => logs().filter(l => l.kind === 'caff').sort((a, b) => (a.date + a.time) < (b.date + b.time) ? 1 : -1);
function caffLateLogs(td, cutMin) {
  return dayLogs(td).filter(l => l.kind === 'food' && (hmToMin(l.time) || 0) >= cutMin && CAFF_RE.test(String(l.name || '')) && !NO_CAFF_RE.test(String(l.name || '')))
    .sort((a, b) => (hmToMin(a.time) || 0) - (hmToMin(b.time) || 0));
}
function caffSlipLogs(td) {
  return dayLogs(td).filter(l => l.kind === 'caff' && /หลุด/.test(String(l.note || '')))
    .sort((a, b) => (hmToMin(a.time) || 0) - (hmToMin(b.time) || 0));
}
function caffLastDrink(td, cutMin) {
  const late = caffLateLogs(td, cutMin), slips = caffSlipLogs(td);
  const all = [];
  late.forEach(l => all.push({ time: String(l.time || '14:00').padStart(5, '0'), name: l.name, ms: caffMs(td + 'T' + String(l.time || '14:00').padStart(5, '0')) }));
  slips.forEach(l => all.push({ time: String(l.time || '14:00').padStart(5, '0'), name: l.name || 'เผลอดื่มคาเฟอีน', ms: caffMs(td + 'T' + String(l.time || '14:00').padStart(5, '0')) }));
  all.sort((a, b) => a.ms - b.ms);
  return all.length ? all[all.length - 1] : null;
}
function caffDue(td) {
  const d = td || todayIso(), s = S(), cut = caffCutOf(d), cutMin = hmToMin(cut) || 840;
  const onStr = String(s.caff_on || ''), onValid = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(onStr);
  const onDate = onValid ? onStr.slice(0, 10) : '';
  const onGoalMin = onValid ? caffTarget(onDate, caffCutOf(onDate)).goalMin : 510;
  const onActive = !!(onValid && (onDate === d || (onDate === addDays(d, -1) && Date.now() < caffMs(onStr) + onGoalMin * 60000)));
  if (onActive) return false;
  if (dayLogs(d).some(l => l.kind === 'caff' && !/หลุด/.test(String(l.note || '')))) return false;
  if (caffLastDrink(d, cutMin)) return false;
  const nowMin = hmToMin(bkkHM()) || 0;
  return nowMin >= cutMin && nowMin < Math.min(1440, cutMin + 360);
}
const CAFF_PH = [
  [0, 'คาเฟอีนยังออกฤทธิ์อยู่'],
  [3, 'คาเฟอีนลดลงราวครึ่งหนึ่งแล้ว'],
  [6, 'ใกล้จางหมด เตรียมหลับสบาย'],
  [8.5, 'คาเฟอีนจางพอเข้านอนแล้ว']
];
function caffPicker(title, sel, chips, okTxt, ok, nDays) {
  return `<div class="ifpick"><div class="t1" style="text-align:center;margin-bottom:6px">${title}</div>
    ${wheelHtml('caff', sel, nDays || 2)}
    <div class="sugg" style="justify-content:center;margin-top:8px">${chips.map(([n, d, t]) => `<button class="chip" onclick="caffSel.d='${d}';caffSel.t='${t}';wheelSet('caff')">${n}</button>`).join('')}</div>
    <div class="ifbtns"><button class="btn" onclick="caffMode='';caffRe()">ยกเลิก</button><button class="btn caffpri" style="flex:2" onclick="${ok}">${okTxt}</button></div></div>`;
}
function caffHist7(td) {
  const items = [];
  for (let i = 6; i >= 0; i--) {
    const d = addDays(td, -i);
    const cut = caffCutOf(d), cutMin = hmToMin(cut) || 840;
    const dl = dayLogs(d);
    const hasOk = dl.some(l => l.kind === 'caff' && !/หลุด/.test(String(l.note || '')));
    const hasBad = caffLateLogs(d, cutMin).length > 0 || dl.some(l => l.kind === 'caff' && /หลุด/.test(String(l.note || '')));
    const cls = hasBad ? 'bad' : hasOk ? 'ok' : '';
    const ch = hasBad ? '✕' : hasOk ? '✓' : '·';
    items.push(`<span class="${cls}" title="${thDate(d)}">${ch}</span>`);
  }
  return `<div class="ifhist caffhist">7 วัน: ${items.join('')}</div>`;
}
function caffCard() {
  const s = S(), td = todayIso(), ss = sleepStats(td), autoCut = caffCut(ss.recBed);
  const custom = String(s.caff_cut_custom || '').trim(), cut = caffCutOf(td), cutMin = hmToMin(cut) || 840;
  const tg = caffTarget(td, cut), goalMin = tg.goalMin;
  const onStr = String(s.caff_on || ''), onValid = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(onStr);
  const onDate = onValid ? onStr.slice(0, 10) : '';
  const onGoalMin = onValid ? caffTarget(onDate, caffCutOf(onDate)).goalMin : goalMin;
  const onActive = !!(onValid && (onDate === td || (onDate === addDays(td, -1) && Date.now() < caffMs(onStr) + onGoalMin * 60000)));
  if ((caffMode === 'end' || caffMode === 'slip') && !onActive) caffMode = '';
  const lastDrink = caffLastDrink(td, cutMin);
  const onLastDrink = onActive && onDate !== td ? caffLastDrink(onDate, hmToMin(caffCutOf(onDate)) || 840) : null;
  const drinkObj = lastDrink || onLastDrink;
  const drinkAfterOn = !!(drinkObj && (!onActive || drinkObj.ms > caffMs(onStr)));
  const doneToday = dayLogs(td).find(l => l.kind === 'caff' && !/หลุด/.test(String(l.note || '')));
  const due = !drinkAfterOn && caffDue(td);
  const hist = caffHist7(td);
  const menu = `<div class="ifmenu"><button onclick="caffMode=caffMode==='hist'?'':'hist';caffRe()">📋 ประวัติ</button><button onclick="caffMode=caffMode==='set'?'':'set';caffRe()">⚙️ ตั้งเวลาตัด</button></div>`;
  let body = '', cardCls = '';
  if (caffMode === 'set') {
    const opts = ['12:00', '13:00', '13:30', '14:00', '14:30', '15:00'];
    body = `<div class="setrows" style="margin-top:4px">
      <div class="setrow col"><span>เวลาตัดคาเฟอีน</span><div class="sugg">
        <button class="chip ${!custom ? 'on' : ''}" onclick="setCaff({caff_cut_custom:''})">อัตโนมัติ (${autoCut})</button>
        ${opts.map(t => `<button class="chip ${custom === t ? 'on' : ''}" onclick="setCaff({caff_cut_custom:'${t}'})">${t}</button>`).join('')}
      </div></div>
      <div class="setrow"><span>ช่วงงดถึงเข้านอน</span><b>${cut} – ${tg.bed} (${(goalMin / 60).toFixed(1).replace(/\.0$/, '')} ชม.)</b></div></div>
      <p class="note" style="margin:6px 0 0">อัตโนมัติจะถอยจากเวลาเข้านอนแนะนำ 8.5 ชม. (คุมช่วง 12:00–15:00) · ถ้าไม่มีข้อมูลการนอนใช้ 14:00</p>
      <button class="btn full" style="margin-top:8px;min-height:42px" onclick="caffMode='';caffRe()">เสร็จ</button>`;
  } else if (caffMode === 'hist') {
    const list = caffsAll().slice(0, 14);
    body = `<div class="t1" style="margin-bottom:6px">📋 ประวัติงดคาเฟอีน (ล่าสุด 14 รายการ)</div>
      ${list.length ? list.map(l => {
        const slip = /หลุด/.test(String(l.note || ''));
        return `<div class="caffhrow"><div class="grow"><b>${thDate(l.date)}</b> · ${l.time} ${slip ? '<span style="color:var(--warn)">⚠️ เผลอดื่ม</span>' : '✓ ' + hmTxt(num(l.minutes))}
          ${l.note ? `<div class="t2">${esc(l.note)}</div>` : ''}</div>
          <button class="btn sm" style="min-height:36px" onclick="caffDelLog('${l.log_id}')">ลบ</button></div>`;
      }).join('') : '<div class="empty" style="padding:12px 0">ยังไม่มีประวัติงดคาเฟอีน</div>'}
      <button class="btn full" style="margin-top:8px;min-height:42px" onclick="caffMode='';caffRe()">ปิด</button>`;
  } else if (caffMode === 'start') {
    if (!caffSel) caffSel = caffNowSel();
    const ch = [['ตอนนี้', td, bkkHM()], ['เวลาตัด ' + cut, td, cut]];
    body = caffPicker('ยืนยันเวลาเริ่มงดคาเฟอีน', caffSel, ch, '☕ เริ่มงด', 'caffStartSel()', 1);
  } else if (caffMode === 'end' && onActive) {
    if (!caffSel) caffSel = caffNowSel();
    body = caffPicker('ยืนยันเวลาจบงดคาเฟอีน', caffSel, [['ตอนนี้', td, bkkHM()]], '✅ จบงดคาเฟอีน', 'caffEndSel()', 2);
  } else if (caffMode === 'slip' && onActive) {
    if (!caffSel) caffSel = caffNowSel();
    body = caffPicker('เวลาที่เผลอดื่มคาเฟอีน', caffSel, [['ตอนนี้', td, bkkHM()]], 'บันทึกเผลอดื่ม', 'caffSlipSel()', 1);
  } else if (drinkAfterOn) {
    cardCls = 'late';
    const dMin = hmToMin(drinkObj.time) || cutMin;
    const clearMin = dMin + 510, clearHm = minToHm(clearMin % 1440), nextDay = clearMin >= 1440;
    body = `<div class="caffwarn"><b>⚠️ มีคาเฟอีนหลังเวลาตัด (${drinkObj.time} · ${esc(drinkObj.name)})</b><br>
      คาเฟอีนจะจางลงราว <b>${clearHm}${nextDay ? ' (พรุ่งนี้)' : ''}</b> (+8.5 ชม. จากแก้วล่าสุด)</div>
      <div class="ifbtns"><button class="btn caffpri" onclick="caffQuickContinue()">☕ งดต่อจากนี้</button></div>`;
  } else if (onActive) {
    const st = caffMs(onStr), min = Math.max(0, (Date.now() - st) / 60000), pct = Math.min(1, min / onGoalMin);
    const reached = min >= onGoalMin, ph = (reached ? CAFF_PH[3] : CAFF_PH.filter(p => min / 60 >= p[0]).pop() || CAFF_PH[0])[1];
    const R = 34, C = 2 * Math.PI * R, goalHr = (onGoalMin / 60).toFixed(1).replace(/\.0$/, '');
    const endMs = st + onGoalMin * 60000, endBkk = new Date(endMs + 7 * 3600e3);
    const endHm = endBkk.toISOString().slice(11, 16), endIso = endBkk.toISOString().slice(0, 10);
    const endTxt = endHm + (endIso > td ? ' พรุ่งนี้' : '');
    cardCls = 'on' + (reached ? ' done' : '');
    body = `<div class="ifrun"><div class="ifring"><svg viewBox="0 0 80 80"><circle cx="40" cy="40" r="${R}" fill="none" stroke="#F6E3D0" stroke-width="8"/><circle cx="40" cy="40" r="${R}" fill="none" stroke="${reached ? '#1E7B4D' : '#A1521A'}" stroke-width="8" stroke-linecap="round" stroke-dasharray="${(C * pct).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 40 40)"/></svg>
        <div class="c"><b>${hm(min)}</b><small>/ ${goalHr} ชม.</small></div></div>
      <div class="grow"><div class="t1">${reached ? '🎉 งดคาเฟอีนครบเป้าแล้ว' : 'กำลังงดคาเฟอีน'}</div>
        <div class="t2">เริ่ม ${onDate !== td ? 'เมื่อวาน ' : ''}${onStr.slice(11)} · ${reached ? 'ครบเป้า ' + endTxt : 'เป้าถึง ' + endTxt + ' (อีก ' + hmTxt(Math.max(0, onGoalMin - min)) + ')'}</div>
        <div class="caffph">${ph}</div></div></div>
      <div class="ifbtns">
        <button class="btn sm" onclick="caffSel=selOf(S().caff_on);caffMode='start';caffRe()">แก้เวลาเริ่ม</button>
        <button class="btn sm" onclick="caffSel=caffNowSel();caffMode='slip';caffRe()">เผลอดื่ม</button>
        <button class="btn sm caffpri" onclick="caffSel=caffNowSel();caffMode='end';caffRe()">${reached ? '✅ จบ' : 'จบ'}</button>
      </div>`;
  } else if (doneToday) {
    body = `<div class="ifidle"><div class="grow"><div class="t1">✅ วันนี้งดคาเฟอีนแล้ว</div>
        <div class="t2">เริ่ม ${doneToday.time} · งดได้ ${hmTxt(num(doneToday.minutes))}</div></div>
      <button class="btn sm" style="min-height:42px;flex:none" onclick="caffSel=caffNowSel();caffMode='start';caffRe()">เริ่มใหม่</button></div>`;
  } else {
    if (due) cardCls = 'due';
    const nowMin = hmToMin(bkkHM()) || 0, leftMin = Math.max(0, cutMin - nowMin);
    body = `<div class="ifidle"><div class="grow"><div class="t1">${due ? '🔔 ถึงเวลางดคาเฟอีนแล้ว' : 'งดคาเฟอีนก่อนนอน'}</div>
        <div class="t2">${cut}–${tg.bed}${due ? ' · เป้า ' + (goalMin / 60).toFixed(1).replace(/\.0$/, '') + ' ชม.' : leftMin > 0 ? ' · อีก ' + hmTxt(leftMin) : ''}</div></div>
      <button class="caffgo" onclick="caffSel=caffNowSel();caffMode='start';caffRe()">☕ เริ่มงด</button></div>`;
  }
  return `<div class="card ifcard caffcard ${caffMode ? '' : cardCls}" id="caffcard">${body}${caffMode ? '' : hist}${caffMode ? '' : menu}</div>`;
}
function caffRe() { const el = document.getElementById('caffcard'); if (el) el.outerHTML = caffCard(); else keepScroll(); }
function caffLock(ms) { caffBusy = true; setTimeout(() => { caffBusy = false; }, ms || 400); }
function setCaff(o) { if (caffBusy) return; caffLock(); sync('saveSettings', [o], () => Object.assign(D.settings, o)); caffRe(); }
function caffStartSel() {
  if (caffBusy) return;
  const v = selIso(caffSel || caffNowSel());
  if (caffMs(v) > Date.now() + 60000) return alert('เวลาเริ่มอยู่ในอนาคต');
  caffLock(); caffMode = '';
  sync('saveSettings', [{ caff_on: v }], () => { D.settings.caff_on = v; });
  toast('☕ เริ่มงดคาเฟอีน ' + v.slice(11)); keepScroll();
}
function caffQuickContinue() {
  if (caffBusy) return;
  caffLock();
  const v = todayIso() + 'T' + bkkHM();
  caffMode = '';
  sync('saveSettings', [{ caff_on: v }], () => { D.settings.caff_on = v; });
  toast('☕ งดคาเฟอีนต่อตั้งแต่ ' + v.slice(11)); keepScroll();
}
function caffEndSel() {
  if (caffBusy) return;
  const s = S(); if (!s.caff_on) return;
  const v = selIso(caffSel || caffNowSel());
  if (caffMs(v) <= caffMs(s.caff_on)) return alert('เวลาจบต้องหลังเวลาเริ่ม');
  caffLock(); caffMode = '';
  caffEnd(caffMs(v), '');
}
function caffSlipSel() {
  if (caffBusy) return;
  const s = S();
  const sel = caffSel || caffNowSel(), v = selIso(sel);
  if (caffMs(v) > Date.now() + 60000) return alert('เวลาอยู่ในอนาคต');
  caffLock(); caffMode = '';
  const min = s.caff_on ? Math.max(0, Math.round((caffMs(v) - caffMs(s.caff_on)) / 60000)) : 0;
  const o = { log_id: newLogId(), kind: 'caff', date: sel.d, time: sel.t, name: 'เผลอดื่มคาเฟอีน', minutes: min, note: 'หลุดหลังตัด', source: 'tap' };
  sync('saveLog', [o], () => D.log.push(o));
  if (s.caff_on) sync('saveSettings', [{ caff_on: '' }], () => { D.settings.caff_on = ''; });
  toast('⚠️ บันทึกเผลอดื่มแล้ว'); keepScroll();
}
function caffEnd(atMs, noteExtra) {
  const s = S(); if (!s.caff_on) return;
  const startDate = s.caff_on.slice(0, 10), startTime = s.caff_on.slice(11, 16);
  const cut = caffCutOf(startDate), tg = caffTarget(startDate, cut);
  const min = Math.max(0, Math.round(((atMs || Date.now()) - caffMs(s.caff_on)) / 60000));
  const o = { log_id: newLogId(), kind: 'caff', date: startDate, time: startTime, name: 'งดคาเฟอีน', minutes: min, note: noteExtra || ('เป้าถึง ' + tg.bed), source: 'tap' };
  if (min >= 15) sync('saveLog', [o], () => D.log.push(o));
  sync('saveSettings', [{ caff_on: '' }], () => { D.settings.caff_on = ''; });
  if (!noteExtra) { keepScroll(); toast(min >= 15 ? '✅ งดคาเฟอีนได้ ' + hmTxt(min) : 'ยกเลิกรอบงดคาเฟอีนแล้ว'); }
  else caffRe();
}
function caffAutoEnd() {
  const s = S(); if (!s.caff_on || caffMode || caffBusy) return;
  const onStr = String(s.caff_on), td = todayIso();
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(onStr)) return;
  const onDate = onStr.slice(0, 10);
  if (onDate >= td) return;   // ยังเป็นของวันนี้ ไม่ปิดอัตโนมัติ
  const cut = caffCutOf(onDate), cutMin = hmToMin(cut) || 840, tg = caffTarget(onDate, cut);
  const st = caffMs(onStr), endMs = st + tg.goalMin * 60000;
  if (Date.now() < endMs) return;   // ยังไม่เลยเวลานอนเป้าหมาย
  caffLock(1000);
  const ld = caffLastDrink(onDate, cutMin);
  if (ld && ld.ms > st) {
    sync('saveSettings', [{ caff_on: '' }], () => { D.settings.caff_on = ''; });
    caffRe();
    return;
  }
  caffEnd(endMs, 'จบอัตโนมัติ · เป้าถึง ' + tg.bed);
}
function caffDelLog(id) {
  if (caffBusy || !confirm('ลบประวัตินี้?')) return;
  caffLock();
  sync('deleteLog', [id], () => { D.log = D.log.filter(l => l.log_id !== id); });
  caffRe();
}

// ---------- หน้าประวัติ IF (แท็บจริง) ----------
let ifhEdit = '', ifhS = null, ifhE = null;
function ifhHtml() {
  const list = fastsAll(), goal = ifGoal();
  const longest = list.reduce((m, l) => Math.max(m, num(l.minutes)), 0), total = list.reduce((m, l) => m + num(l.minutes), 0);
  const row = l => {
    const e = fastEnd(l), on = ifhEdit === l.log_id;
    return `<button class="row" onclick="ifhOpen('${l.log_id}')"><div class="grow"><div class="t1">${thDate(l.date)}</div><div class="t2">${l.time} – ${e.slice(11)}${e.slice(0, 10) !== l.date ? ' (+1)' : ''}</div></div>
        <b style="color:${num(l.minutes) >= goal * 60 ? '#1E7B4D' : 'inherit'}">${hmTxt(num(l.minutes))}</b><span class="t2">${on ? '▴' : '›'}</span></button>${on ? ifhEditor(l) : ''}`;
  };
  return `<div class="hd"><div class="hd-in"><div class="hd-top"><button class="hd-btn" onclick="go('today')">‹</button><div class="hd-title grow">ประวัติการอดอาหาร</div><button class="hd-btn" onclick="ifhOpen('new')" aria-label="เพิ่ม">＋</button></div></div></div>
    <div class="wrap">
      <div class="card pad" style="margin-top:12px"><div style="font-size:26px;font-weight:700">${hmTxt(longest)}</div><div class="t2">อดนานที่สุด</div>
        <div class="ifstat"><div><b>${Math.round(total / 60)} ชม.</b><span>ชั่วโมงสะสม</span></div><div><b>${list.length}</b><span>จำนวนครั้ง</span></div><div><b>${list.filter(l => num(l.minutes) >= goal * 60).length}</b><span>ถึงเป้า ${goal} ชม.</span></div></div></div>
      ${ifhEdit === 'new' ? `<div class="sec"><h3>➕ บันทึกย้อนหลัง</h3></div><div class="card">${ifhEditor(null)}</div>` : ''}
      <div class="sec"><h3>ประวัติ</h3></div>
      <div class="card">${list.map(row).join('') || '<div class="empty">ยังไม่มี — กด ＋ เพื่อบันทึกย้อนหลัง</div>'}</div>
    </div>`;
}
function ifhOpen(id) {
  if (ifhEdit === id) { ifhEdit = ''; return keepScroll(); }
  ifhEdit = id;
  const l = fastsAll().find(x => x.log_id === id);
  if (l) { ifhS = { d: l.date, t: l.time }; const e = fastEnd(l); ifhE = { d: e.slice(0, 10), t: e.slice(11) }; }
  else { const y = addDays(todayIso(), -1); ifhS = { d: y, t: ifAt() }; ifhE = { d: todayIso(), t: addHM(ifAt(), ifGoal()) }; }
  keepScroll();
}
function ifhEditor(l) {
  return `<div class="seted" style="margin:0 12px 12px">
    <div class="flbl" style="margin-top:0">เริ่มอด</div>${wheelHtml('hs', ifhS, 7)}
    <div class="flbl">จบ (กินมื้อแรก)</div>${wheelHtml('he', ifhE, 7)}
    <div style="display:flex;gap:6px;margin-top:10px">${l ? `<button class="btn sm red" onclick="ifhDel('${l.log_id}')">ลบ</button>` : `<button class="btn sm" onclick="ifhEdit='';keepScroll()">ยกเลิก</button>`}<button class="btn sm pri" style="flex:1" onclick="ifhSave('${l ? l.log_id : ''}')">บันทึก</button></div></div>`;
}
const i18d = d => d === todayIso() ? 'วันนี้' : d === addDays(todayIso(), -1) ? 'เมื่อวาน' : thDate(d).replace(/ \d+$/, '');
function ifhSave(id) {
  const a = ifStartMs(ifhS.d + 'T' + ifhS.t), b = ifStartMs(ifhE.d + 'T' + ifhE.t), min = Math.round((b - a) / 60000);
  if (!(min > 0)) return alert('เวลาจบต้องหลังเวลาเริ่ม');
  if (min > 72 * 60) return alert('นานเกิน 72 ชม. ตรวจวันที่อีกครั้ง');
  const old = id && fastsAll().find(x => x.log_id === id);
  const o = Object.assign({}, old || { log_id: newLogId(), kind: 'fast', name: 'อดอาหาร', source: 'manual', note: 'เป้า ' + ifGoal() + ' ชม.' }, { date: ifhS.d, time: ifhS.t, minutes: min });
  sync('saveLog', [o], () => { const i = D.log.findIndex(x => x.log_id === o.log_id); if (i >= 0) D.log[i] = o; else D.log.push(o); });
  ifhEdit = ''; toast('บันทึกแล้ว ' + hmTxt(min)); keepScroll();
}
function ifhDel(id) { if (!confirm('ลบรายการนี้?')) return; sync('deleteLog', [id], () => { D.log = D.log.filter(x => x.log_id !== id); }); ifhEdit = ''; keepScroll(); }

function alertsHtml(tg) {
  const out = [], td = todayIso(), dw = dailyWeights();
  // น้ำหนักนิ่ง: ใช้ผล "เช็กแผน" (แท็บสรุป) แทนเตือนแบบเดิม
  const sc = stallCheck(tg);
  if (sc.ok && sc.stall && !tripNow() && !tripBack()) out.push(`<div class="alert warn">⚖️ น้ำหนักแทบไม่ลง ${sc.span} วัน (${r1(sc.e)} → ${r1(sc.l)}) — <a class="lnk" onclick="go('sum');setTimeout(()=>{const e=document.getElementById('c_stall');if(e)e.scrollIntoView()},50)">ดูเช็กแผน ›</a></div>`);
  // กินต่ำกว่าเป้ามากหลายวัน
  let low = 0, seen = 0, sum = 0;
  for (let i = 1; i <= 4; i++) { const d = addDays(td, -i), t = totals(dayLogs(d)); if (t.n && !partialDay(d, tg)) { seen++; sum += t.kcal; if (t.kcal < tg.kcal - 500 || t.kcal < tg.floor) low++; } }
  if (seen >= 3 && low >= 3) {
    const belowFloor = sum / seen < tg.floor, nd = neatDrop(td);
    out.push(`<div class="alert red">🍽️ ${low} วันล่าสุดกิน${belowFloor ? 'ต่ำกว่าขั้นต่ำปลอดภัย (' + fmt(tg.floor) + ')' : 'ต่ำกว่าเป้าเกิน 500 แคล'}${nd ? ' · ก้าวลดลง ' + nd.pct + '%' : ''} — ${belowFloor || nd ? 'ร่างกายอาจกำลังประหยัดพลังงาน กินให้ถึงเป้า โดยเฉพาะโปรตีน' : 'กินให้พอเป้า ไม่งั้นกล้ามหายและเผาผลาญลดลง'}</div>`);
  }
  return out.join('');
}
function water(ml) {
  const date = tab === 'diary' ? dDate : todayIso();
  if (ml > 0) {
    const o = { log_id: newLogId(), date, time: date === todayIso() ? nowHM() : '12:00', kind: 'water', name: 'น้ำ', ml, source: 'tap' };
    sync('saveLog', [o], () => D.log.push(o));
  } else {
    const last = dayLogs(date).filter(l => l.kind === 'water').pop();
    if (last) sync('deleteLog', [last.log_id], () => { D.log = D.log.filter(l => l.log_id !== last.log_id); });
  }
}
function waterGoalDone() {
  const date = tab === 'diary' ? dDate : todayIso();
  const wg = num(S().water_goal) || 2500;
  const cur = totals(dayLogs(date)).water;
  const rest = Math.max(0, Math.round(wg - cur));
  if (!rest) return toast('💧 ดื่มน้ำครบเป้าแล้ว ✓');
  const o = { log_id: newLogId(), date, time: date === todayIso() ? nowHM() : '12:00', kind: 'water', name: 'น้ำ (ถึงเป้า)', ml: rest, source: 'tap' };
  sync('saveLog', [o], () => D.log.push(o));
  toast('💧 ดื่มน้ำถึงเป้า ' + fmt(wg) + ' มล. แล้ว ✓');
}

// ---------- ความดันโลหิต & เตือนกินยา (เฟส 3A-3) ----------
const BP_DOT = { green: '🟢', orange: '🟠', red: '🔴' };
const BP_SYMS = ['เจ็บแน่นหน้าอก', 'ปวดหัวรุนแรง', 'ตามัว', 'แขนขาอ่อนแรง/ปากเบี้ยว/พูดไม่ชัด', 'หอบเหนื่อย'];
function medBarHtml(td) {
  if (!isBpMode()) return '';
  const s = S();
  if (s.med_on === false || String(s.med_on) === 'false') return '';
  const medAt = hm2(s.med_at) || '08:00', medName = s.med_name || 'Cardiplot 10';
  const taken = (D.med || []).find(m => String(m.date) === td);
  if (taken) {
    return `<div class="medbar done" id="medbar"><span>✅ กินยาเช้าแล้ว ${esc(taken.time || '')} น.</span><button class="lnk" onclick="medUndo('${td}')">ยกเลิก</button></div>`;
  }
  if (bkkHM() < medAt) return '';
  return `<div class="medbar" id="medbar"><div class="med-info"><div class="med-t1">💊 ${esc(medName)} · ${esc(medAt)}</div><div class="med-t2">ถึงเวลากินยาแล้ว</div></div><button class="medbtn" onclick="medTake('${td}')">กินแล้ว ✓</button></div>`;
}
function medTake(td) {
  if ((D.med || []).some(m => String(m.date) === td)) { toast('วันนี้บันทึกกินยาแล้ว'); return; }
  const t = bkkHM(), s = S();
  D.med = (D.med || []).filter(m => String(m.date) !== td);
  D.med.push({ med_id: 'tmp_' + Date.now(), date: td, time: t, name: s.med_name || 'Cardiplot 10' });
  sync('saveMed', [{ date: td, time: t, taken: true }], () => {});
  toast('บันทึกกินยาแล้ว ✓');
  keepScroll();
}
function medUndo(td) {
  if (!confirm('ยกเลิกการบันทึกกินยาวันนี้?')) return;
  D.med = (D.med || []).filter(m => String(m.date) !== td);
  sync('saveMed', [{ date: td, taken: false }], () => {});
  toast('ยกเลิกแล้ว');
  keepScroll();
}
function bpCardHtml(td, inFold) {
  if (!isBpMode()) return '';
  const list = (D.bp || []).filter(r => String(r.date) === td);
  const am = list.find(r => r.slot === 'am'), pm = list.find(r => r.slot === 'pm');
  const chip = (label, slot, r) => `<button class="bpchip ${r ? esc(r.level) : ''}" onclick="openBpForm('${td}','${slot}')"><small>${label}</small><strong>${r ? (BP_DOT[r.level] || '') + ' ' + r.sys + '/' + r.dia : 'ยังไม่วัด'}</strong></button>`;
  return `<div class="bpcard"${inFold ? '' : ' id="bpcard"'}><div class="bpcard-hd"><b>🩺 ความดันวันนี้</b><button class="lnk" onclick="go('bprep')">📋 สรุปให้หมอ</button></div>
    <div class="bpchips">${chip('☀️ เช้า', 'am', am)}${chip('🌙 เย็น', 'pm', pm)}</div>
    <button class="btn full" style="margin-top:8px;min-height:44px" onclick="openBpForm('${td}')">＋ จดความดัน</button></div>`;
}
let BPF = null;
function openBpForm(td, slot, keepDraft) {
  const sl = slot || (bkkHM() < '14:00' ? 'am' : 'pm');
  const ex = (D.bp || []).find(r => String(r.date) === td && String(r.slot) === sl);
  const keep = keepDraft && !ex && BPF && !BPF.bp_id && BPF.td === td;
  const syms = keep ? BPF.symptoms.slice() : (ex && ex.symptoms ? String(ex.symptoms).split(',').map(x => x.trim()).filter(Boolean) : []);
  BPF = {
    td, slot: sl, bp_id: ex ? ex.bp_id : '',
    sys1: keep ? BPF.sys1 : (ex ? ex.sys1 : ''), dia1: keep ? BPF.dia1 : (ex ? ex.dia1 : ''), pul1: keep ? BPF.pul1 : (ex ? ex.pul1 : ''),
    sys2: keep ? BPF.sys2 : (ex ? ex.sys2 : ''), dia2: keep ? BPF.dia2 : (ex ? ex.dia2 : ''), pul2: keep ? BPF.pul2 : (ex ? ex.pul2 : ''),
    symptoms: syms, note: keep ? BPF.note : (ex ? (ex.note || '') : '')
  };
  const inp = (k, ph) => `<input class="inp" type="number" inputmode="numeric" placeholder="${ph}" value="${esc(BPF[k])}" oninput="BPF.${k}=this.value">`;
  const body = `<div class="seg" style="margin-bottom:10px">${[['am', '☀️ เช้า'], ['pm', '🌙 เย็น']].map(([v, n]) => `<button class="${BPF.slot === v ? 'on' : ''}" onclick="openBpForm('${td}','${v}',true)">${n}</button>`).join('')}</div>
    <p class="note" style="margin:0 0 10px">นั่งพัก 5 นาที วัด 2 ครั้งห่าง 1 นาที · เช้าวัดก่อนกินยา/อาหาร</p>
    <div class="flbl" style="margin-top:4px">ครั้งที่ 1</div>
    <div class="bp-grid2">${inp('sys1', 'ตัวบน')}${inp('dia1', 'ตัวล่าง')}${inp('pul1', 'ชีพจร')}</div>
    <div class="flbl" style="margin-top:10px">ครั้งที่ 2</div>
    <div class="bp-grid2">${inp('sys2', 'ตัวบน')}${inp('dia2', 'ตัวล่าง')}${inp('pul2', 'ชีพจร')}</div>
    <div class="flbl" style="margin-top:12px">อาการร่วม (ถ้ามี)</div>
    <div class="card" style="padding:4px 12px">${BP_SYMS.map((sym, i) => `<label class="bp-sym"><input type="checkbox" ${BPF.symptoms.indexOf(sym) >= 0 ? 'checked' : ''} onchange="toggleBpSym(${i},this.checked)"><span>${esc(sym)}</span></label>`).join('')}</div>
    <div class="fld" style="margin-top:10px"><label>บันทึกเพิ่ม (ถ้ามี)</label><input class="inp" value="${esc(BPF.note)}" placeholder="เช่น วัดหลังเดิน" oninput="BPF.note=this.value"></div>`;
  const foot = (ex ? `<button class="btn" style="color:var(--bad)" onclick="delBp('${esc(ex.bp_id)}')">ลบ</button>` : '') + `<button class="btn pri" style="flex:2" onclick="saveBpForm()">บันทึกความดัน</button>`;
  openSheet(ex ? 'แก้ไขความดัน' : 'จดความดัน', body, foot);
}
function toggleBpSym(idx, chk) {
  const sym = BP_SYMS[idx];
  if (!BPF || !sym) return;
  BPF.symptoms = BPF.symptoms.filter(x => x !== sym);
  if (chk) BPF.symptoms.push(sym);
}
function parseBpRead(sRaw, dRaw, pRaw, idx) {
  if (String(sRaw).trim() === '' || String(dRaw).trim() === '') throw new Error('กรอกค่าความดันครั้งที่ ' + idx + ' ให้ครบ');
  const sys = Math.round(num(sRaw)), dia = Math.round(num(dRaw));
  if (!isFinite(sys) || sys < 60 || sys > 260) throw new Error('ค่าตัวบนครั้งที่ ' + idx + ' ต้องอยู่ระหว่าง 60–260');
  if (!isFinite(dia) || dia < 30 || dia > 160) throw new Error('ค่าตัวล่างครั้งที่ ' + idx + ' ต้องอยู่ระหว่าง 30–160');
  if (sys <= dia) throw new Error('ค่าตัวบนต้องมากกว่าตัวล่าง (ครั้งที่ ' + idx + ')');
  let pul = '';
  if (String(pRaw).trim() !== '') {
    pul = Math.round(num(pRaw));
    if (!isFinite(pul) || pul < 30 || pul > 200) throw new Error('ชีพจรครั้งที่ ' + idx + ' ต้องอยู่ระหว่าง 30–200');
  }
  return { sys, dia, pul };
}
function saveBpForm() {
  if (!BPF) return;
  let r1, r2;
  try {
    r1 = parseBpRead(BPF.sys1, BPF.dia1, BPF.pul1, 1);
    r2 = parseBpRead(BPF.sys2, BPF.dia2, BPF.pul2, 2);
  } catch (e) { return alert(e.message); }
  const sys = Math.round((r1.sys + r2.sys) / 2), dia = Math.round((r1.dia + r2.dia) / 2);
  const pul = (r1.pul !== '' && r2.pul !== '') ? Math.round((r1.pul + r2.pul) / 2) : (r1.pul !== '' ? r1.pul : r2.pul);
  const level = bpLevel(sys, dia, Math.max(r1.sys, r2.sys), Math.max(r1.dia, r2.dia), BPF.symptoms.length > 0);
  const time = bkkHM();
  const payload = {
    bp_id: BPF.bp_id || undefined,
    date: BPF.td, slot: BPF.slot, time,
    sys1: r1.sys, dia1: r1.dia, pul1: r1.pul,
    sys2: r2.sys, dia2: r2.dia, pul2: r2.pul,
    symptoms: BPF.symptoms.slice(), note: BPF.note
  };
  const localRow = Object.assign({}, payload, { bp_id: BPF.bp_id || ('tmp_' + Date.now()), sys, dia, pul, level, symptoms: BPF.symptoms.join(',') });
  D.bp = (D.bp || []).filter(r => !(String(r.date) === BPF.td && String(r.slot) === BPF.slot) && (!BPF.bp_id || String(r.bp_id) !== String(BPF.bp_id)));
  D.bp.push(localRow);
  sync('saveBp', [payload], () => {});
  closeSheet();
  render();
  if (level === 'red') showBpRedModal(sys, dia, BPF.symptoms);
  else if (level === 'orange') toast('สูงกว่าเกณฑ์ที่บ้าน วัดต่อทุกวันแล้วให้หมอดู (' + sys + '/' + dia + ')');
  else toast('บันทึกแล้ว 🟢 ' + sys + '/' + dia);
}
function delBp(bpId) {
  if (!confirm('ลบรายการความดันนี้?')) return;
  D.bp = (D.bp || []).filter(r => String(r.bp_id) !== String(bpId));
  sync('deleteBp', [bpId], () => {});
  closeSheet();
  toast('ลบแล้ว');
  render();
}
// ---------- อาหารเสริม (ทุกโปรไฟล์ · รายการตั้งเองใน Settings.sup_list) ----------
let supOpen = false, supAdding = false, supNewName = '', supNewAt = '08:00';
function supTimeOpts() {
  const out = [];
  for (let h = 7; h <= 21; h++) {
    out.push(String(h).padStart(2, '0') + ':00');
    if (h < 21) out.push(String(h).padStart(2, '0') + ':30');
  }
  return out;
}
function supQuickFormHtml(inline) {
  return `<div class="sup-form${inline ? ' sup-form-in' : ''}">
    <input id="supNameIn" type="text" maxlength="40" placeholder="ชื่ออาหารเสริม" aria-label="ชื่ออาหารเสริม" value="${esc(supNewName)}" oninput="supNewName=this.value">
    <select aria-label="เวลาเตือนอาหารเสริม" onchange="supNewAt=this.value">${supTimeOpts().map(t => `<option value="${t}"${t === supNewAt ? ' selected' : ''}>${t}</option>`).join('')}</select>
    <button class="btn pri sm" style="min-height:44px" onclick="supQuickSave()">บันทึก</button>
    ${inline ? '' : `<button class="btn sm" style="min-height:44px" onclick="supAdding=false;keepScroll()">ยกเลิก</button>`}
  </div>`;
}
function supQuickSave() {
  const name = String(supNewName || '').trim();
  if (!name) { toast('ใส่ชื่ออาหารเสริม'); return; }
  const cur = Array.isArray(S().sup_list) ? S().sup_list.slice() : [];
  if (cur.length >= SUP_MAX) { toast('เพิ่มได้สูงสุด ' + SUP_MAX + ' รายการ'); return; }
  const at = /^\d{2}:\d{2}$/.test(supNewAt) ? supNewAt : '08:00';
  const item = { id: 'S' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36), name: name.slice(0, 40), at, on: true };
  const next = cur.concat([item]);
  sync('saveSettings', [{ sup_list: next }], () => { D.settings.sup_list = next; });
  supNewName = ''; supNewAt = '08:00'; supAdding = false; supOpen = true;
  const f = foldGet();
  if (f.supadd) { delete f.supadd; lsSet('lp_fold', JSON.stringify(f)); }
  toast('เพิ่มอาหารเสริมแล้ว ✓');
  keepScroll();
}
function supCardHtml(td) {
  const all = supItems();
  const items = all.filter(i => i.on !== false).sort((a, b) => String(a.at).localeCompare(String(b.at)));
  if (!items.length) return '';
  const done = new Set((D.sup || []).filter(r => String(r.date) === td).map(r => String(r.item_id)));
  const n = items.filter(i => done.has(String(i.id))).length;
  const allDone = n === items.length;
  if (allDone && !supOpen && !supAdding) {
    return `<div class="sup-done-wrap" id="supcard"><button class="sup-done-bar" onclick="supOpen=true;keepScroll()"><span>✅ อาหารเสริมวันนี้ครบแล้ว (${n}/${items.length})</span><span class="sup-done-act">กาง/แก้ ▾</span></button></div>`;
  }
  const pills = items.map(i => {
    const on = done.has(String(i.id));
    return `<button class="sup-pill${on ? ' on' : ''}" aria-pressed="${on}" onclick="supTick('${esc(i.id)}')"><span class="sup-mark">${on ? '✓' : '○'}</span><b>${esc(i.name)}</b><small>${esc(i.at)}</small></button>`;
  }).join('');
  const canAdd = (Array.isArray(S().sup_list) ? S().sup_list.length : all.length) < SUP_MAX;
  const form = supAdding ? supQuickFormHtml(false) : '';
  return `<div class="bpcard supcard" id="supcard">
    <div class="bpcard-hd"><b>💊 อาหารเสริมวันนี้ <span class="sm">${n}/${items.length}</span></b>
      <div class="sup-hd-r">${allDone && !supAdding ? '<button class="lnk" onclick="supOpen=false;keepScroll()">พับ ▴</button>' : ''}${canAdd ? `<button class="sup-add-btn" onclick="supAdding=!supAdding;supOpen=true;keepScroll()">＋ เพิ่ม</button>` : ''}</div>
    </div>
    <div class="sup-pills">${pills}</div>${form}
  </div>`;
}
function supTick(id) {
  const td = todayIso(), it = supItems().find(i => String(i.id) === String(id));
  if (!it) return;
  const has = (D.sup || []).some(r => String(r.date) === td && String(r.item_id) === String(id));
  if (has) {
    D.sup = (D.sup || []).filter(r => !(String(r.date) === td && String(r.item_id) === String(id)));
    sync('saveSup', [{ date: td, item_id: id, taken: false }], () => {});
  } else {
    const t = bkkHM();
    D.sup = (D.sup || []).concat([{ sup_id: td + '_' + id, date: td, item_id: id, time: t, name: it.name }]);
    sync('saveSup', [{ date: td, item_id: id, taken: true, time: t }], () => {});
    const items = supItems().filter(i => i.on !== false);
    const done = new Set((D.sup || []).filter(r => String(r.date) === td).map(r => String(r.item_id)));
    if (items.length && items.every(i => done.has(String(i.id)))) supOpen = false;
  }
  keepScroll();
}

// ---------- หลอดความคืบหน้าน้ำหนัก (ทุกโปรไฟล์) ----------
let WP = null;
function wpAvg7(td) {
  const dw = dailyWeights().filter(x => x.date > addDays(td, -7) && x.date <= td);
  return dw.length ? dw.reduce((a, x) => a + x.w, 0) / dw.length : null;
}
function wpOpen() {
  const td = todayIso(), avg = wpAvg7(td), s = S();
  if (num(s.wp_w0) > num(s.wp_goal) && num(s.wp_goal) > 0) { WP = { w0: num(s.wp_w0), goal: num(s.wp_goal) }; render(); return; }
  if (avg == null) { toast('ชั่งน้ำหนักก่อน แล้วค่อยตั้งเป้า'); return; }
  const w0 = r1(avg), g = num(s.goal_weight);
  WP = { w0: w0, goal: (!isTtcMode() && g > 0 && g < w0) ? g : r1(w0 * 0.95) };
  render();
}
function wpSave() {
  const w0 = num(WP && WP.w0), goal = num(WP && WP.goal);
  if (!(goal > 0) || !(w0 > goal)) { toast('เป้าต้องน้อยกว่าน้ำหนักตั้งต้น'); return; }
  const o = { wp_w0: w0, wp_goal: goal };
  sync('saveSettings', [o], () => { D.settings = Object.assign({}, D.settings, o); });
  WP = null; toast('ตั้งเป้าแล้ว'); render();
}
function wpBarHtml(td) {
  const s = S(), w0 = num(s.wp_w0), goal = num(s.wp_goal), ttc = isTtcMode();
  const cls = 'wpcard' + (profSex() === 'female' ? ' fem' : '');
  const hd = '<div class="bpcard-hd"><b>🎯 ความคืบหน้าน้ำหนัก</b></div>';
  if (WP) {
    return `<div class="bpcard ${cls}" id="wpcard">${hd}<label class="frow"><span>ตั้งต้น</span><input type="text" inputmode="decimal" value="${esc(WP.w0)}" oninput="WP.w0=this.value" aria-label="น้ำหนักตั้งต้น"><span class="sfx">กก.</span></label>
      <label class="frow"><span>เป้า</span><input type="text" inputmode="decimal" value="${esc(WP.goal)}" oninput="WP.goal=this.value" aria-label="น้ำหนักเป้า"><span class="sfx">กก.</span></label>
      <div class="wp-btns"><button class="btn pri" style="min-height:44px" onclick="wpSave()">บันทึกเป้า</button><button class="btn" style="min-height:44px" onclick="WP=null;render()">ยกเลิก</button></div></div>`;
  }
  if (!(w0 > goal && goal > 0)) {
    return `<div class="bpcard ${cls}" id="wpcard">${hd}<div class="wp-note">ยังไม่ได้ตั้งเป้า ตั้งไว้ดูความคืบหน้าเป็นหลอด</div><button class="btn full" style="min-height:44px;margin-top:8px" onclick="wpOpen()">ตั้งเป้าน้ำหนัก</button></div>`;
  }
  const avg = wpAvg7(td);
  if (avg == null) {
    return `<div class="bpcard ${cls}" id="wpcard">${hd}<div class="wp-note">ยังไม่มีน้ำหนักใน 7 วันนี้ ชั่งน้ำหนักก่อนหลอดจะอัปเดต</div><button class="btn full" style="min-height:44px;margin-top:8px" onclick="openForm('weight')">＋ จดน้ำหนัก</button></div>`;
  }
  const pct = wpProgress(w0, goal, avg), at = pct >= 100, left = Math.max(0, r1(avg - goal));
  const msg = at ? (ttc ? 'ถึงเป้าแล้ว คุยกับหมอเรื่องเริ่มตรวจหน้ายิ้มได้' : 'ถึงเป้าแล้ว 🎉 ตั้งเป้าถัดไปได้') : `เหลืออีก ${left} กก.`;
  return `<div class="bpcard ${cls}${at ? ' hit' : ''}" id="wpcard">${hd}
    <div class="wp-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(pct)}"><i style="width:${pct.toFixed(1)}%"></i></div>
    <div class="wp-nums"><span>ตั้งต้น <b>${r1(w0)}</b></span><span>ตอนนี้ <b>${r1(avg)}</b></span><span>เป้า <b>${r1(goal)}</b></span></div>
    <div class="wp-msg">${msg}</div>
    ${ttc ? '<div class="wp-note">เป้านี้ตั้งเอง ไม่ใช่เกณฑ์ของ Clearblue และก่อนถึงเป้าก็ตั้งครรภ์ได้ หมอให้เริ่มก่อนได้</div>' : ''}
    <button class="lnk wp-edit" onclick="wpOpen()">แก้เป้า</button></div>`;
}

// ---------- เช็กลิสต์คุยกับหมอ (เฉพาะโหมดเตรียมมีบุตร) ----------
const TTC_CHK = [['bpmed', 'ทบทวนยาความดัน'], ['folic', 'ถามหมอเรื่องโฟลิกและเช็กซ้ำกับอาหารเสริมอื่น'], ['supall', 'ให้หมอดูอาหารเสริมทุกตัว'], ['bp', 'ค่าความดัน'], ['sugar', 'ตรวจน้ำตาล'], ['pcos', 'แผนดูแล PCOS']];
function ttcChkHtml(inFold) {
  if (!isTtcMode()) return '';
  const c = S().ttc_chk || {}, n = TTC_CHK.filter(([id]) => c[id]).length;
  const rows = TTC_CHK.map(([id, t]) => `<button class="ttcrow${c[id] ? ' on' : ''}" aria-pressed="${!!c[id]}" onclick="ttcChkTap('${id}')"><span class="ttcbox">${c[id] ? '✓' : ''}</span><span>${esc(t)}</span></button>`).join('');
  return `<div class="bpcard ttccard"${inFold ? '' : ' id="ttccard"'}>
    <div class="ttc-badge">🌿 โหมดเตรียมมีบุตร · เตือนวัดความดัน 19:00 น.</div>
    <div class="bpcard-hd"><b>🩺 เรื่องที่ควรคุยกับหมอ</b><span class="sm">${n}/${TTC_CHK.length}</span></div>
    ${rows}
    <div class="wp-note"><b>ห้ามหยุดยาเอง</b> · อาจตั้งครรภ์ ให้ติดต่อแพทย์เรื่องยาทันที</div></div>`;
}
function ttcChkTap(id) {
  const c = Object.assign({}, S().ttc_chk);
  if (c[id]) delete c[id]; else c[id] = true;
  sync('saveSettings', [{ ttc_chk: c }], () => { D.settings.ttc_chk = c; });
  keepScroll();
}

// ---------- ประวัติรอบเดือน ----------
let CY = null;
const cycSorted = () => (D.cycle || []).slice().sort((a, b) => String(a.start || '').localeCompare(String(b.start || '')));
const cycNewId = () => 'C' + Date.now().toString(36).toUpperCase() + Math.floor(Math.random() * 1679616).toString(36).toUpperCase().padStart(4, '0');
function cycLens(list) {
  const out = [];
  list.forEach((r, i) => { const nx = list[i + 1]; if (nx) out.push({ id: r.cyc_id, len: dayDiff(String(r.start).slice(0, 10), String(nx.start).slice(0, 10)) }); });
  return out;
}
function cycHtml() {
  const td = todayIso(), list = cycSorted(), lens = cycLens(list), lenOf = {};
  lens.forEach(x => { lenOf[x.id] = x.len; });
  const last6 = lens.slice(-6).map(x => x.len);
  const sum = last6.length ? `<div class="cycsum"><div><small>สั้นสุด</small><b>${Math.min.apply(null, last6)} วัน</b></div><div><small>ยาวสุด</small><b>${Math.max.apply(null, last6)} วัน</b></div><div><small>นับจาก</small><b>${last6.length} รอบล่าสุด</b></div></div>` : '<div class="wp-note">ยังไม่มีรอบที่ครบพอจะคำนวณความยาวรอบ</div>';
  const rows = list.slice().reverse().map(r => {
    const st = String(r.start).slice(0, 10), en = String(r.end || '').slice(0, 10);
    const per = en ? (dayDiff(st, en) + 1) + ' วัน' : 'กำลังนับ';
    const len = lenOf[r.cyc_id] ? lenOf[r.cyc_id] + ' วัน' : (en ? '—' : 'กำลังนับ');
    return `<div class="cycrow"><div class="grow"><b>${thDate(st)}${en ? ' – ' + thDate(en) : ''}</b><small>ประจำเดือน ${per} · ความยาวรอบ ${len}</small></div>
      <button class="lnk" onclick="cycEdit('${esc(r.cyc_id)}')">แก้</button><button class="lnk" onclick="cycDel('${esc(r.cyc_id)}')">ลบ</button></div>`;
  }).join('') || '<div class="empty">ยังไม่มีบันทึกรอบ</div>';
  const form = CY ? `<div class="bpcard"><div class="bpcard-hd"><b>${CY.id ? 'แก้รอบ' : 'เพิ่มรอบย้อนหลัง'}</b></div>
      <label class="frow"><span>วันเริ่ม</span><input type="date" value="${esc(CY.start)}" max="${td}" onchange="CY.start=this.value"></label>
      <label class="frow"><span>วันสิ้นสุด</span><input type="date" value="${esc(CY.end)}" max="${td}" onchange="CY.end=this.value"></label>
      <div class="wp-btns"><button class="btn pri" style="min-height:44px" onclick="cycSave()">บันทึก</button><button class="btn" style="min-height:44px" onclick="CY=null;render()">ยกเลิก</button></div></div>`
    : `<button class="btn pri full" style="min-height:44px;margin-top:10px" onclick="CY={id:'',start:'',end:''};render()">＋ เพิ่มรอบย้อนหลัง</button>`;
  return `<div class="hd"><div class="hd-in"><div class="hd-top"><button class="hd-btn" onclick="CY=null;go('today')" aria-label="กลับ">‹</button><div class="hd-title">ประวัติรอบเดือน</div></div></div></div>
    <div class="wrap">${sum}${form}<div class="card cyclist">${rows}</div>
    <div class="wp-note">ใช้จดบันทึก ไม่ใช่การวินิจฉัย ห้ามใช้คุมกำเนิด</div></div>`;
}
function cycEdit(id) {
  const r = (D.cycle || []).find(x => String(x.cyc_id) === String(id));
  if (r) { CY = { id: r.cyc_id, start: String(r.start).slice(0, 10), end: String(r.end || '').slice(0, 10) }; render(); }
}
function cycDel(id) {
  if (!confirm('ลบรอบนี้?')) return;
  D.cycle = (D.cycle || []).filter(x => String(x.cyc_id) !== String(id));
  sync('deleteCycle', [id], () => {});
  render();
}
function cycSave() {
  const td = todayIso(), st = CY.start, en = CY.end;
  if (!st) { toast('ใส่วันเริ่ม'); return; }
  if (st > td || (en && en > td)) { toast('วันที่ต้องไม่เกินวันนี้'); return; }
  if (en && en < st) { toast('วันสิ้นสุดต้องไม่ก่อนวันเริ่ม'); return; }
  if (!CY.id && !en) { toast('รอบย้อนหลังต้องใส่วันสิ้นสุด'); return; }
  const hit = cycSorted().some(r => String(r.cyc_id) !== String(CY.id) && String(r.start).slice(0, 10) <= (en || td) && st <= (String(r.end || '').slice(0, 10) || td));
  if (hit) { toast('ช่วงนี้ทับกับรอบที่บันทึกไว้'); return; }
  if (CY.id) {
    const id = CY.id;
    sync('saveCycle', [{ cyc_id: id, start: st, end: en }], () => { const r = (D.cycle || []).find(x => String(x.cyc_id) === String(id)); if (r) { r.start = st; r.end = en; } });
  } else {
    const cid = cycNewId();
    sync('saveCycle', [{ action: 'add', cyc_id: cid, start: st, end: en }], () => { D.cycle = (D.cycle || []).concat([{ cyc_id: cid, start: st, end: en, note: '' }]); });
  }
  CY = null; toast('บันทึกแล้ว'); render();
}

const PCOS_TAGS = ['บวมน้ำ', 'เพลีย', 'สิว', 'อยากหวาน'];
function pcosStatus(td) {
  const cycs = (D.cycle || []).slice().sort((a, b) => String(a.start || '').localeCompare(String(b.start || '')));
  const openRow = cycs.filter(r => !String(r.end || '').trim()).pop() || null;
  let day = null;
  if (openRow) {
    const d0 = new Date(String(openRow.start).slice(0, 10) + 'T00:00:00Z').getTime();
    const d1 = new Date(String(td).slice(0, 10) + 'T00:00:00Z').getTime();
    day = (isFinite(d0) && isFinite(d1)) ? Math.max(1, Math.floor((d1 - d0) / 86400000) + 1) : 1;
  }
  const symRow = (D.sym || []).find(r => String(r.date) === td);
  const tags = symRow && symRow.tags ? String(symRow.tags).split(',').map(x => x.trim()).filter(x => PCOS_TAGS.indexOf(x) >= 0) : [];
  return { openRow, day, tags };
}
function pcosCardHtml(td, inFold) {
  if (!isCycMode()) return '';
  const { openRow, day, tags } = pcosStatus(td);
  const title = openRow ? `🌸 รอบเดือน · วันที่ ${day}` : '🌸 รอบเดือน · ไม่อยู่ในรอบ';
  const undoBtn = (openRow && String(openRow.start) === td)
    ? `<button class="lnk pcos-undo" onclick="undoCycleStart('${esc(openRow.cyc_id)}')">ยกเลิก</button>` : '';
  const mainBtn = openRow
    ? `<button class="btn full" style="min-height:44px" onclick="cycleTap()">จบรอบวันนี้</button>`
    : `<button class="btn pri full" style="min-height:44px" onclick="cycleTap()">🌸 เริ่มรอบวันนี้</button>`;
  const chips = PCOS_TAGS.map((t, i) => `<button class="pcos-tag ${tags.indexOf(t) >= 0 ? 'on' : ''}" onclick="toggleSymTag(${i})">${esc(t)}</button>`).join('');
  return `<div class="bpcard"${inFold ? '' : ' id="cyccard"'}><div class="bpcard-hd"><b>${title}</b>${undoBtn}</div>${mainBtn}<div class="pcos-tags">${chips}</div><button class="lnk cyc-hist" onclick="go('cyc')">ประวัติรอบ ›</button></div>`;
}
function cycleTap() {
  const td = todayIso();
  const { openRow } = pcosStatus(td);
  // sync() เรียก local ทันที (ไม่ได้ส่งผลเซิร์ฟเวอร์กลับ) → สร้าง cyc_id ที่หน้าเว็บ ให้ชีตใช้ id เดียวกัน
  if (openRow) {
    sync('saveCycle', [{ action: 'end', cyc_id: openRow.cyc_id, end: td }], () => { openRow.end = td; });
    toast('จบรอบวันนี้แล้ว');
  } else {
    const cid = 'C' + Date.now().toString(36).toUpperCase() + Math.floor(Math.random() * 1679616).toString(36).toUpperCase().padStart(4, '0');
    sync('saveCycle', [{ action: 'start', cyc_id: cid, start: td }], () => { D.cycle = (D.cycle || []).concat([{ cyc_id: cid, start: td, end: '', note: '' }]); });
    toast('เริ่มรอบวันนี้แล้ว');
  }
}
function undoCycleStart(id) {
  D.cycle = (D.cycle || []).filter(x => String(x.cyc_id) !== String(id));
  sync('deleteCycle', [id], () => {});
  toast('ยกเลิกแล้ว');
  render();
}
function toggleSymTag(i) {
  const tag = PCOS_TAGS[i];
  if (!tag) return;
  const td = todayIso();
  const cur = pcosStatus(td).tags;
  const next = cur.indexOf(tag) >= 0 ? cur.filter(x => x !== tag) : cur.concat([tag]);
  D.sym = (D.sym || []).filter(r => String(r.date) !== td);
  if (next.length) D.sym.push({ date: td, tags: next.join(',') });
  sync('saveSym', [{ date: td, tags: next }], () => {});
  render();
}
function showBpRedModal(sys, dia, syms) {
  const ov = document.createElement('div');
  ov.className = 'bpred-ov';
  ov.innerHTML = `<div class="bpred-box"><div class="bpred-ico">🚨</div>
    <div class="bpred-title">ความดันสูงอันตราย/มีอาการ (${sys}/${dia})</div>
    <div class="bpred-msg">${syms && syms.length ? 'มีอาการ: ' + esc(syms.join(', ')) + '<br>' : ''}พักแล้ววัดซ้ำใน 5 นาที ถ้ายังสูงหรือมีอาการ ไปโรงพยาบาลทันที หรือโทร 1669</div>
    <a class="bpred-call" href="tel:1669">📞 โทร 1669</a>
    <button class="bpred-ok" onclick="this.closest('.bpred-ov').remove()">เข้าใจแล้ว</button></div>`;
  document.body.appendChild(ov);
}
function bprepHtml() {
  const s = S(), td = todayIso(), from14 = addDays(td, -13), from7 = addDays(td, -6);
  const prof = ((D && D.profiles) || []).find(p => p.id === curProfile()) || {};
  const age = ageOf(s), bpAll = D.bp || [], medAll = D.med || [];
  const bp7 = bpAll.filter(r => String(r.date) >= from7 && String(r.date) <= td);
  const avgBox = (label, list) => {
    if (!list.length) return `<div class="rep-box"><small>${label}</small><b>—</b><small>0 วัน</small></div>`;
    const sys = Math.round(list.reduce((a, r) => a + num(r.sys), 0) / list.length);
    const dia = Math.round(list.reduce((a, r) => a + num(r.dia), 0) / list.length);
    const pls = list.map(r => num(r.pul)).filter(v => v > 0);
    const pul = pls.length ? Math.round(pls.reduce((a, v) => a + v, 0) / pls.length) : 0;
    const days = new Set(list.map(r => r.date)).size;
    const lv = bpLevel(sys, dia, sys, dia, false);
    return `<div class="rep-box"><small>${label}</small><b>${BP_DOT[lv] || ''} ${sys}/${dia}</b><small>${pul ? 'ชีพจร ' + pul + ' · ' : ''}วัดครบ ${days}/7 วัน</small></div>`;
  };
  const med7 = new Set(medAll.filter(m => String(m.date) >= from7 && String(m.date) <= td).map(m => m.date)).size;
  const med14 = new Set(medAll.filter(m => String(m.date) >= from14 && String(m.date) <= td).map(m => m.date)).size;
  const rows14 = [];
  for (let i = 0; i < 14; i++) {
    const d = addDays(td, -i);
    const am = bpAll.find(r => String(r.date) === d && r.slot === 'am');
    const pm = bpAll.find(r => String(r.date) === d && r.slot === 'pm');
    const med = medAll.some(m => String(m.date) === d);
    const syms = [am && am.symptoms, pm && pm.symptoms].filter(Boolean).join(', ');
    const cell = r => r ? `${BP_DOT[r.level] || ''} ${r.sys}/${r.dia}${r.pul ? ' (' + r.pul + ')' : ''}` : '—';
    rows14.push(`<tr><td>${thDate(d)}</td><td>${cell(am)}</td><td>${cell(pm)}</td><td>${med ? '✓' : '—'}</td><td>${syms ? esc(syms) : '—'}</td></tr>`);
  }
  const medInfo = (s.med_on !== false && String(s.med_on) !== 'false') ? `${esc(s.med_name || 'Cardiplot 10')} (${esc(hm2(s.med_at) || '08:00')})` : 'ปิดเตือนยา';
  return `<div class="hd noprint"><div class="hd-in"><div class="hd-top"><button class="hd-btn" onclick="go('today')">‹</button><div class="hd-title">สรุปความดันให้หมอ</div></div></div></div>
    <div class="wrap" id="bprep">
      <div class="rep-hd"><b style="font-size:16px">รายงานความดันโลหิตที่บ้าน (14 วัน)</b>
        <div class="t2" style="margin-top:4px">${esc(prof.name || curProfile())}${age ? ' · อายุ ' + age + ' ปี' : ''} · ยา: ${medInfo}</div>
        <div class="t2">ช่วงวันที่ ${thDate(from14)} – ${thDate(td)}</div>
        <div class="t2" style="margin-top:4px">กินยาครบ 7 วัน: <b>${med7}/7 วัน (${Math.round(med7 / 7 * 100)}%)</b> · 14 วัน: <b>${med14}/14 วัน (${Math.round(med14 / 14 * 100)}%)</b></div></div>
      <div class="rep-sum">${avgBox('เฉลี่ย 7 วัน เช้า', bp7.filter(r => r.slot === 'am'))}${avgBox('เฉลี่ย 7 วัน เย็น', bp7.filter(r => r.slot === 'pm'))}${avgBox('เฉลี่ย 7 วัน รวม', bp7)}</div>
      <table><thead><tr><th>วันที่ (พ.ศ.)</th><th>เช้า</th><th>เย็น</th><th>ยา</th><th>อาการ</th></tr></thead><tbody>${rows14.join('')}</tbody></table>
      <p class="note" style="margin-top:10px">วัดที่บ้าน รอบละ 2 ครั้ง ตามแนวทาง HBPM สมาคมความดันโลหิตสูงฯ 2567 · ไม่ใช่คำวินิจฉัย</p>
      <button class="btn pri full noprint" style="margin-top:12px" onclick="window.print()">🖨️ พิมพ์ / เซฟ PDF</button>
    </div>`;
}

