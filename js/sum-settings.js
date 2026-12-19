// ลดพุง: หน้าสรุป · กราฟ · แจ้งเตือน · ตั้งค่า · ทางลัด (แยกจาก index.html)
// ---------- สรุป ----------
// ===== เช็กแผน: การเผาผลาญจริง = แคลเฉลี่ยวันที่จดครบ + (น้ำหนักเฉลี่ยที่ลด × 7,700 ÷ จำนวนวัน) =====
// ช่วง 21 วัน · ต้องชั่ง ≥ 3 ครั้งใน 7 วันแรก และ ≥ 3 ครั้งใน 7 วันล่าสุด · จดครบ ≥ 10 วัน (ไม่นับวันนี้ / วันจดไม่ครบ)
// ไม่ได้ชั่ง (เช่น ไปต่างจังหวัด) = ข้ามไปเอง ไม่ต้องชั่งข้างนอก
const SC_W = 21;
function stallCheck(tg) {
  const td = todayIso(), a0 = addDays(td, -SC_W + 1), dw = dailyWeights();
  const early = dw.filter(w => w.date >= a0 && w.date < addDays(a0, 7)), late = dw.filter(w => w.date > addDays(td, -7));
  const kc = [];
  for (let i = 1; i < SC_W; i++) { const d = addDays(td, -i), f = dayLogs(d).filter(l => l.kind === 'food'); if (f.length && !partialDay(d, tg)) kc.push(totals(f).kcal); }
  const need = { e: early.length, l: late.length, k: kc.length };
  if (early.length < 3 || late.length < 3 || kc.length < 10) return { ok: false, need };
  const avg = (a, k) => a.reduce((x, y) => x + y[k], 0) / a.length;
  const off = w => dayDiff(a0, w.date);
  const e = avg(early, 'w'), l = avg(late, 'w'), span = Math.round(avg(late.map(w => ({ o: off(w) })), 'o') - avg(early.map(w => ({ o: off(w) })), 'o'));
  const intake = kc.reduce((x, y) => x + y, 0) / kc.length, loss = e - l;
  const real = Math.round((intake + loss * 7700 / span) / 10) * 10;
  const diff = real - tg.tdee, perWk = loss / span * 7;
  return { ok: true, need, e, l, span, intake: Math.round(intake), loss, real, diff, perWk, stall: perWk < 0.15, cover: kc.length };
}
// เว้นอย่างน้อย 14 วันจากการปรับครั้งก่อน (Settings.tdee_adj_at = วันที่ปรับล่าสุด)
const ADJ_GAP = 14;
function adjDaysLeft() {
  const at = String(S().tdee_adj_at || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(at)) return 0;
  return Math.max(0, ADJ_GAP - dayDiff(at, todayIso()));
}
// เลขเป้า 3 ระดับของ Calorie Cycling: ใหม่ (ถ้ากดยืนยัน) เทียบกับเดิม
function cycLevelsHtml(ns, tg) {
  if (!tg.cycling) return '';
  const nt = calcTarget(ns);
  return `<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-top:8px">${['light', 'mod', 'heavy'].map(k => { const c = CYCLING_LEVELS[k]; return `<div style="background:#F3F7F4;border-radius:10px;padding:6px 4px;text-align:center"><div style="font-size:12px">${c.label}</div><b style="font-size:16px">${fmt(nt.auto.kcal + c.add)}</b><div style="font-size:11px;opacity:.7">เดิม ${fmt(tg.auto.kcal + c.add)}</div></div>`; }).join('')}</div>`;
}
function stallProgress(c) {
  const e = Math.min(c.need.e, 3), l = Math.min(c.need.l, 3), k = Math.min(c.need.k, 10), pct = Math.round((e + l + k) / 16 * 100);
  return `<div class="gl" style="margin-top:6px"><span>ความคืบหน้าเก็บข้อมูล</span><b>${pct}%</b></div><div class="gbar"><i style="width:${pct}%"></i></div>
    <div class="fact" style="margin-top:4px">ชั่งเช้าช่วงต้น <b>${e}/3</b> วัน · ชั่งเช้าสัปดาห์นี้ <b>${l}/3</b> วัน · จดอาหารครบ <b>${k}/10</b> วัน</div>`;
}
function stallCard(tg) {
  const s = S(), c = stallCheck(tg), adj = num(s.tdee_adj), left = adjDaysLeft();
  const adjRow = adj ? `<div class="note2" style="margin-top:8px">ตอนนี้ปรับเป้าไว้ ${adj > 0 ? '+' : ''}${fmt(adj)} แคล/วัน จากเช็กครั้งก่อน · <a class="lnk" onclick="setAdj(0)">ยกเลิก</a></div>` : '';
  const coolRow = left > 0 ? `<div class="note2" style="margin-top:8px">⏳ ปรับเป้าครั้งล่าสุด ${s.tdee_adj_at ? thDate(s.tdee_adj_at) : ''} · เว้นอย่างน้อย ${ADJ_GAP} วัน ปรับรอบใหม่ได้อีก ${left} วัน</div>` : '';
  let kick = '🔎 เช็กแผน (21 วันล่าสุด)', head, cls = 'ok', body;
  // เสนอปรับ tdee_adj ทีละไม่เกิน 250 (ขั้นต่ำ 150) · ไม่ปรับเอง ต้องกดยืนยัน · แสดงเลขใหม่ 3 ระดับก่อนกด
  const offer = (step, lead) => {
    const newAdj = Math.round((adj + step) / 10) * 10, ns = Object.assign({}, s, { tdee_adj: newAdj }), nt = calcTarget(ns);
    const lv = cycLevelsHtml(ns, tg);
    const btn = left > 0 ? '' : `<div style="display:flex;gap:8px;margin-top:10px"><button class="btn pri" style="flex:1" onclick="setAdj(${newAdj})">ใช้เป้าใหม่ ${fmt(nt.auto.kcal)}${tg.cycling ? ' (ฐาน)' : ''}</button>${step < 0 ? `<button class="btn" style="flex:1" onclick="setMove(${moveGoal() < 300 ? 300 : moveGoal() + 60})">เดินเพิ่มแทน<br><small style="font-weight:400">${moveGoal() < 300 ? 300 : moveGoal() + 60} นาที/สัปดาห์</small></button>` : ''}</div>`;
    return { nt, html: `<div class="fact" style="margin-top:6px">${lead(nt)}</div>${lv}${coolRow}${btn}` };
  };
  if (!c.ok) {
    head = 'กำลังเก็บข้อมูล'; cls = 'wait';
    body = `${stallProgress(c)}
      ${c.need.l < 3 ? `<div class="fact" style="margin-top:4px">กลับมาชั่งที่บ้านอีก ${3 - c.need.l} เช้า ก็คิดได้</div>` : ''}${coolRow}
      <div class="note2">ไม่ได้ชั่งบางวัน (เช่น ไปต่างจังหวัด) ไม่เป็นไร ข้ามไปเอง · อย่าชั่งข้างนอกแล้วจด (เสื้อผ้า กระเป๋า เวลาต่าง ทำให้เพี้ยน) · จดอาหารต่อทุกวัน</div>`;
  } else {
    const fact = `<div class="fact">เฉลี่ยกินวันละ <b>${fmt(c.intake)}</b> แคล (จดครบ ${c.cover} วัน) · น้ำหนักเฉลี่ย ${r1(c.e)} → ${r1(c.l)} ใน ${c.span} วัน (${Math.abs(c.perWk) < 0.1 ? 'แทบไม่เปลี่ยน' : (c.perWk > 0 ? 'ลง ' : 'ขึ้น ') + r1(Math.abs(c.perWk)) + ' กก./สัปดาห์'})<br>
      → ร่างกายใช้จริงราว <b>${fmt(c.real)}</b> แคล/วัน · แอปคิดไว้ ${fmt(tg.tdee)}</div>`;
    const why = `<div class="note2">น้ำหนักนิ่งได้จาก: จดต่ำกว่าจริง (น้ำมันผัด น้ำจิ้ม เครื่องดื่ม ของกินเล่น — คนเราจดขาดได้ถึงครึ่ง, Lichtman 1992 NEJM) · เพิ่งเริ่มออกกำลังใหม่ (กล้ามเก็บน้ำ 1–2 สัปดาห์) · กินเค็ม/แป้งมากช่วงท้าย · นอนน้อย · กินน้อยเกินจนขยับตัวน้อยลง (NEAT ตก)/ร่างกายประหยัดพลังงาน</div>`;
    if (c.diff <= -150) {
      if (c.intake < tg.floor) {
        head = c.stall ? 'น้ำหนักนิ่ง · กินต่ำกว่าขั้นต่ำปลอดภัย' : 'กินต่ำกว่าขั้นต่ำปลอดภัย'; cls = 'warn';
        body = fact + `<div class="fact" style="margin-top:6px">ค่าเฉลี่ยที่จด (<b>${fmt(c.intake)}</b> แคล) ต่ำกว่าขั้นต่ำปลอดภัย (<b>${fmt(tg.floor)}</b> แคล) ไม่ควรลดเป้าแคลลงอีก ลองกินให้ถึงขั้นต่ำ เน้นโปรตีน และเช็กจำนวนก้าวกับการพักผ่อน</div>` + why;
      } else {
        // ปรับทีละไม่เกิน 250 แคล · ห่างจากสูตรเกิน 20% มักเป็นเพราะจดไม่ครบ ไม่ใช่เผาผลาญต่ำจริง
        const big = c.diff < -0.2 * tg.tdee, o = offer(-Math.min(-c.diff, 250), nt => `ถ้าจดครบจริง เป้า${tg.cycling ? 'ฐาน' : ''}ใหม่ควรเป็น <b>${fmt(nt.auto.kcal)}</b> แคล (เดิม ${fmt(tg.auto.kcal)}) · โปรตีนเท่าเดิม ${nt.protein} ก.${nt.low ? ' · ชนขั้นต่ำปลอดภัยแล้ว อยากลดเร็วขึ้นให้เดินเพิ่มแทน' : ''}${big ? '<br>⚠️ ห่างจากสูตรมาก (เกิน 20%) มักเป็นเพราะมีของที่ไม่ได้จด เลยปรับแค่ไม่เกิน 250 แคลก่อน แล้วลองจดละเอียดขึ้น' : ''}`);
        head = c.stall ? 'น้ำหนักนิ่ง · ร่างกายใช้น้อยกว่าที่แอปคิด' : 'ร่างกายใช้น้อยกว่าที่แอปคิด'; cls = 'warn';
        body = fact + o.html + why;
      }
    } else if (c.stall) {
      head = 'น้ำหนักนิ่ง แต่ตัวเลขที่จดดูตรงแผน'; cls = 'warn';
      body = fact + `<div class="fact" style="margin-top:6px">น่าจะมีของที่ไม่ได้จด หรือน้ำค้าง ลองจดละเอียดขึ้น 1 สัปดาห์ (น้ำมัน น้ำจิ้ม เครื่องดื่ม) ก่อนลดแคล</div>` + why;
    } else if (c.diff >= 150) {
      const o = offer(Math.min(c.diff, 250), nt => `ลดได้ดีกว่าที่แอปคิด · ถ้าจะเพิ่มเป้า${tg.cycling ? 'ฐาน' : ''}เป็น <b>${fmt(nt.auto.kcal)}</b> แคล (เดิม ${fmt(tg.auto.kcal)}) ก็ได้ ไม่บังคับ`);
      head = 'ลดได้ดีกว่าที่แอปคิด'; cls = 'ok';
      body = fact + o.html;
    } else {
      head = 'ตรงตามแผน ไม่ต้องปรับ';
      body = fact + coolRow;
    }
  }
  return `<div class="ccard" id="c_stall"><div class="sck">${kick}</div><div class="sch ${cls}">${head}</div>${body}${adjRow}</div>`;
}
function setAdj(v) {
  if (v && adjDaysLeft() > 0) return toast(`ปรับรอบใหม่ได้อีก ${adjDaysLeft()} วัน (เว้น ${ADJ_GAP} วัน)`);
  if (v && !confirm('ปรับเป้าแคลตามการเผาผลาญจริง? (ยกเลิกได้ภายหลัง)')) return;
  const at = v ? todayIso() : '';
  sync('saveSettings', [{ tdee_adj: v, tdee_adj_at: at }], () => { D.settings.tdee_adj = v; D.settings.tdee_adj_at = at; });
  toast(v ? '✅ ปรับเป้าแล้ว เช็กใหม่ได้อีก 14 วัน' : 'ยกเลิกการปรับแล้ว'); render();
}
function sumHtml() {
  const s = S(), tg = calcTarget(s), td = todayIso();
  const from = sumRange ? addDays(td, -sumRange + 1) : '0000';
  const dw = dailyWeights(), dwr = dw.filter(w => w.date >= from);
  const first = dw[0], lw = latestW(), g = num(s.goal_weight);
  const lost = first && lw ? r1(first.w - lw.weight) : 0;
  const span = first ? first.w - g : 0, pct = span > 0 && lw ? Math.max(0, Math.min(1, (first.w - lw.weight) / span)) : 0;
  const days = []; for (let i = 13; i >= 0; i--) { const d = addDays(td, -i); const t = dayT(d); t.ex = exAll(t); days.push({ d, ...t }); }
  const wk = [], mon = addDays(td, -((new Date(td + 'T12:00:00').getDay() + 6) % 7));
  for (let i = 0; i < 6; i++) {
    const a = addDays(mon, -7 * i), b = addDays(a, 6), dd = [];
    for (let k = 0; k < 7; k++) { const d = addDays(a, k); if (d > td) break; const t = totals(dayLogs(d)); if (t.n) dd.push(t); }
    const ws = dw.filter(w => w.date >= a && w.date <= b);
    wk.push({ a, n: dd.length, kcal: dd.length ? dd.reduce((s, t) => s + t.kcal, 0) / dd.length : 0, pro: dd.length ? dd.reduce((s, t) => s + t.protein, 0) / dd.length : 0, w: ws.length ? ws.reduce((s, x) => s + x.w, 0) / ws.length : 0 });
  }
  return `<div class="hd tall"><div class="hd-in"><div class="hd-top"><div class="hd-title">📊 สรุป</div></div>
      <div class="seg-dk">${[[30, '30 วัน'], [90, '90 วัน'], [0, 'ทั้งหมด']].map(([v, n]) => `<button class="${sumRange === v ? 'on' : ''}" onclick="sumRange=${v};render()">${n}</button>`).join('')}</div></div></div>
    <div class="wrap">${curProfile() === 'p1' && (num(s.wp_w0) || WP) ? '<div style="margin-top:12px">' + wpBarHtml(td) + '</div>' : ''}
      <div class="float"><div class="big2"><b>−${lost > 0 ? lost : 0} กก.</b><span>ลดไปแล้ว ตั้งแต่ ${first ? thDate(first.date) : '-'}</span></div>
        <div class="coach" style="margin:0;box-shadow:none;border-radius:0;background:none"><div class="goal" style="background:none;border:0"><div class="gl"><span>เริ่ม ${first ? first.w : '-'}</span><b>ล่าสุด ${lw ? lw.weight : '-'} · ${Math.round(pct * 100)}%</b><span>เป้า ${g}</span></div>
          <div class="gbar"><i style="width:${pct * 100}%"></i><em style="left:${pct * 100}%"></em></div>
          <div class="gl"><span>เหลือ ${lw ? Math.max(0, r1(lw.weight - g)) : '-'} กก.</span><span>${tg.days ? 'ถึงเป้าราว ' + thDate(addDays(td, tg.days)) : ''}</span></div>
          ${tg.days ? `<p class="note" style="margin:6px 0 0">วันถึงเป้าเป็นค่าประมาณแบบเส้นตรง ช่วงหลังอาจลดช้าลงเพราะร่างกายปรับการเผาผลาญตามน้ำหนักที่ลด (Hall 2011)</p>` : ''}</div></div></div>
      <button class="btn full" style="margin-top:12px" onclick="openGuide()">📘 คู่มือ 50 สัปดาห์ ›</button>
      ${quoteTodayCard(tg)}
      <div class="ccard c-w"><div class="ch"><div class="mi">⚖️</div><b>น้ำหนัก</b><span>เส้น = เฉลี่ย 7 วัน</span></div>
        <div class="chart">${lineChart('cw', dwr, 'w', 'var(--c-w)', '#9cc0ea', g)}<div class="ctip" id="cw_tip">แตะกราฟเพื่อดูค่า</div></div></div>
      <div class="ccard c-f"><div class="ch"><div class="mi">🔥</div><b>% ไขมัน</b><span>${lw && lw.fat_pct ? 'ล่าสุด ' + lw.fat_pct + '%' : ''}</span></div>
        <div class="chart">${dwr.filter(w => w.f).length ? lineChart('cf', dwr.filter(w => w.f), 'f', 'var(--c-f)', '#f4b596') + '<div class="ctip" id="cf_tip"></div>' : '<div class="empty">ยังไม่มีข้อมูล % ไขมัน</div>'}</div></div>
      <div class="ccard c-k"><div class="ch"><div class="mi">🍽️</div><b>แคลอรี่ 14 วัน</b><span>เป้า ${fmt(tg.kcal)}</span></div>
        <div class="chart">${kcalChart(days, tg)}<div class="ctip" id="ck_tip">แตะแท่งเพื่อดูตัวเลข</div></div></div>
      ${stallCard(tg)}
      ${stepCharts(td)}
      ${gmCharts(td)}
      <div class="ccard c-t"><div class="ch"><div class="mi">📅</div><b>รายสัปดาห์</b><span>เฉลี่ยต่อวันที่จด</span></div>
        <table class="tbl"><tr><th>สัปดาห์</th><th>แคล</th><th>โปรตีน</th><th>น้ำหนัก</th></tr>
        ${wk.map((w, i) => { const nw = wk[i + 1]; const dlt = w.w && nw && nw.w ? r1(w.w - nw.w) : null;
          return `<tr><td>${thDate(w.a).replace(/ \d+$/, '')}${w.a === mon ? ' (นี้)' : ''}</td><td class="${w.n ? (w.kcal > tg.kcal + 100 ? 'r' : 'g') : ''}">${w.n ? fmt(w.kcal) : '-'}</td>
            <td class="${w.n ? (w.pro >= tg.protein * 0.9 ? 'g' : '') : ''}">${w.n ? fmt(w.pro) + ' ก.' : '-'}</td><td>${w.w ? r1(w.w) : '-'}${dlt != null ? ` <small class="${dlt <= 0 ? 'down' : 'up'}">${dlt > 0 ? '+' : ''}${dlt}</small>` : ''}</td></tr>`; }).join('')}</table></div>
      <p class="note" style="margin:10px 2px">เป้าต่อวัน ${fmt(tg.kcal)} แคล · โปรตีน ${tg.protein} คาร์บ ${tg.carb} ไขมัน ${tg.fat} ก. · BMR ${fmt(tg.bmr)} · TDEE ${fmt(tg.tdee)}</p>
    </div>`;
}

const CH = {};
function lineChart(id, pts, key, color, dotColor, goal, unit) {
  if (!pts.length) return '<div class="empty">ยังไม่มีข้อมูล</div>';
  const W = 360, H = 190, L = 34, R = 10, T = 10, B = 24;
  const t0 = new Date(pts[0].date + 'T12:00:00').getTime(), t1 = new Date(pts[pts.length - 1].date + 'T12:00:00').getTime();
  const span = Math.max(1, t1 - t0);
  // เฉลี่ย 7 วัน (ย้อนหลังตามวันที่)
  const avg = pts.map(p => { const a = addDays(p.date, -6), x = pts.filter(q => q.date >= a && q.date <= p.date); return x.reduce((s, q) => s + q[key], 0) / x.length; });
  let lo = Math.min(...pts.map(p => p[key])), hi = Math.max(...pts.map(p => p[key]));
  if (goal && goal > lo - 3) lo = Math.min(lo, goal);
  if (hi - lo < 2) { hi += 1; lo -= 1; }
  const pad = (hi - lo) * 0.08; lo -= pad; hi += pad;
  const X = d => L + (pts.length === 1 ? (W - L - R) / 2 : (new Date(d + 'T12:00:00').getTime() - t0) / span * (W - L - R));
  const Y = v => T + (hi - v) / (hi - lo) * (H - T - B);
  const step = (hi - lo) / 4;
  let g = '';
  for (let i = 0; i <= 4; i++) { const v = lo + step * i; g += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="#E6E8E3"/><text x="${L - 5}" y="${Y(v) + 4}" font-size="10.5" text-anchor="end" fill="#8A9294">${r1(v)}</text>`; }
  const ticks = [pts[0], pts[Math.floor(pts.length / 2)], pts[pts.length - 1]].filter((p, i, a) => a.indexOf(p) === i);
  g += ticks.map((p, i) => `<text x="${X(p.date)}" y="${H - 6}" font-size="10.5" text-anchor="${pts.length === 1 ? 'middle' : i === 0 ? 'start' : i === ticks.length - 1 ? 'end' : 'middle'}" fill="#8A9294">${thDate(p.date).replace(/ \d+$/, '')}</text>`).join('');
  if (goal && goal >= lo && goal <= hi) g += `<line x1="${L}" x2="${W - R}" y1="${Y(goal)}" y2="${Y(goal)}" stroke="#5B6466" stroke-dasharray="4 4"/>`;
  g += pts.map(p => `<circle cx="${X(p.date)}" cy="${Y(p[key])}" r="2.8" fill="${dotColor}"/>`).join('');
  if (pts.length > 1) g += `<polyline points="${pts.map((p, i) => X(p.date).toFixed(1) + ',' + Y(avg[i]).toFixed(1)).join(' ')}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>`;
  CH[id] = { pts, avg, key, X, L, W, R, unit };
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" style="display:block;touch-action:pan-y" onpointerdown="chTip('${id}',event)" onpointermove="chTip('${id}',event)">${g}<line id="${id}_cur" y1="${T}" y2="${H - B}" stroke="#1B2224" stroke-width="1" style="display:none"/></svg>`;
}
function chTip(id, ev) {
  const c = CH[id]; if (!c) return;
  const svg = ev.currentTarget, rect = svg.getBoundingClientRect(), x = (ev.clientX - rect.left) / rect.width * c.W;
  let bi = 0, bd = 1e9; c.pts.forEach((p, i) => { const d = Math.abs(c.X(p.date) - x); if (d < bd) { bd = d; bi = i; } });
  const p = c.pts[bi], cur = document.getElementById(id + '_cur');
  cur.setAttribute('x1', c.X(p.date)); cur.setAttribute('x2', c.X(p.date)); cur.style.display = '';
  document.getElementById(id + '_tip').innerHTML = `<b>${thDate(p.date, true)}</b> · ${p[c.key]}${c.unit != null ? c.unit : c.key === 'f' ? '%' : ' กก.'} · เฉลี่ย 7 วัน <b>${r1(c.avg[bi])}</b>`;
}
function kcalChart(days, tg) {
  const W = 360, H = 170, L = 34, R = 6, T = 10, B = 22;
  const hi = Math.max(tg.kcal * 1.3, ...days.map(d => d.kcal)) || 2000;
  const bw = (W - L - R) / days.length;
  const Y = v => T + (1 - v / hi) * (H - T - B);
  let g = '';
  [0, 0.5, 1].forEach(f => { const v = Math.round(hi * f / 100) * 100; g += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="#E6E8E3"/><text x="${L - 5}" y="${Y(v) + 4}" font-size="10.5" text-anchor="end" fill="#8A9294">${v >= 1000 ? r1(v / 1000) + 'k' : v}</text>`; });
  days.forEach((d, i) => {
    const x = L + i * bw + bw * 0.18, w = bw * 0.64, budget = tg.kcal + exBack(d.ex), h = Y(0) - Y(d.kcal);
    const col = !d.kcal ? '#E6E8E3' : d.kcal > budget + 100 ? 'var(--c-fat)' : 'var(--c-pro)';
    g += `<rect x="${x.toFixed(1)}" y="${(Y(0) - Math.max(h, 2)).toFixed(1)}" width="${w.toFixed(1)}" height="${Math.max(h, 2).toFixed(1)}" rx="3" fill="${col}"/>
      <rect x="${(L + i * bw).toFixed(1)}" y="${T}" width="${bw.toFixed(1)}" height="${H - T - B}" fill="transparent" onclick="kTip(${i})"/>`;
    if (i % 2 === 1 || i === days.length - 1) g += `<text x="${(x + w / 2).toFixed(1)}" y="${H - 6}" font-size="10" text-anchor="middle" fill="#8A9294">${new Date(d.d + 'T12:00:00').getDate()}</text>`;
  });
  g += `<line x1="${L}" x2="${W - R}" y1="${Y(tg.kcal)}" y2="${Y(tg.kcal)}" stroke="#1B2224" stroke-dasharray="4 4"/>`;
  CH.k = days;
  return `<div class="legend"><span><i class="dot" style="background:var(--c-pro);border-radius:2px"></i>ไม่เกินเป้า</span><span><i class="dot" style="background:var(--c-fat);border-radius:2px"></i>เกินเป้า</span><span><i style="height:0;border-top:2px dashed #1B2224"></i>เป้า</span></div>
    <svg viewBox="0 0 ${W} ${H}" width="100%" style="display:block">${g}</svg>`;
}
// กราฟแท่ง 14 วัน ก้าว / นอน
// inv = ยิ่งต่ำยิ่งดี (ความเครียด): แท่งที่เกินเป้าจาง
function barChart(id, pts, goal, color, lab, unit, inv) {
  const W = 360, H = 150, L = 34, R = 6, T = 10, B = 22;
  const hi = Math.ceil((Math.max(goal * 1.15, ...pts.map(p => p.v)) || 1) / unit) * unit;
  const bw = (W - L - R) / pts.length, Y = v => T + (1 - v / hi) * (H - T - B);
  let g = '';
  [0, 0.5, 1].forEach(f => { const v = hi * f; g += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="#E6E8E3"/><text x="${L - 5}" y="${Y(v) + 4}" font-size="10.5" text-anchor="end" fill="#8A9294">${lab(v)}</text>`; });
  pts.forEach((p, i) => {
    const x = L + i * bw + bw * 0.18, w = bw * 0.64, h = p.v ? Math.max(2, Y(0) - Y(p.v)) : 2;
    g += `<rect x="${x.toFixed(1)}" y="${(Y(0) - h).toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="3" fill="${p.v ? color : '#E6E8E3'}" opacity="${p.v && (inv ? p.v > goal : p.v < goal) ? .55 : 1}"/>
      <rect x="${(L + i * bw).toFixed(1)}" y="${T}" width="${bw.toFixed(1)}" height="${H - T - B}" fill="transparent" onclick="document.getElementById('${id}_tip').innerHTML=CH['${id}'][${i}]"/>`;
    if (i % 2 === 1 || i === pts.length - 1) g += `<text x="${(x + w / 2).toFixed(1)}" y="${H - 6}" font-size="10" text-anchor="middle" fill="#8A9294">${new Date(p.d + 'T12:00:00').getDate()}</text>`;
  });
  g += `<line x1="${L}" x2="${W - R}" y1="${Y(goal)}" y2="${Y(goal)}" stroke="#1B2224" stroke-dasharray="4 4"/>`;
  CH[id] = pts.map(p => p.tip);
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" style="display:block">${g}</svg>`;
}
function stepCharts(td) {
  if (!(D.daily || []).length) return '';
  const goal = num(S().step_goal) || 8000, eb = exEatback(), sp = [], np = [];
  for (let i = 13; i >= 0; i--) {
    const d = addDays(td, -i), x = dailyOf(d), si = stepInfo(d);
    sp.push({ d, v: si ? si.steps : 0, tip: `<b>${thDate(d, true)}</b> · ${si ? fmt(si.steps) + ' ก้าว' + (si.kcal && eb > 0 ? ' · ได้คืน +' + fmt(si.kcal * eb) + ' แคล' : '') : 'ไม่มีข้อมูล'}` });
    const m = x ? num(x.sleep_min) : 0, sr = sleepRange(x);
    np.push({ d, v: m / 60, tip: `<b>${thDate(d, true)}</b> · ${m ? 'นอน ' + sleepTxt(m) + (sr ? ' (' + esc(sr) + ')' : '') : 'ไม่มีข้อมูล'}` });
  }
  const sv = sp.filter(p => p.v && p.d !== td), nv = np.filter(p => p.v);
  const avgS = sv.length ? sv.reduce((s, p) => s + p.v, 0) / sv.length : 0, avgN = nv.length ? nv.reduce((s, p) => s + p.v, 0) / nv.length : 0;
  const ss = sleepStats(td);
  const regLine = ss.bedAvg ? `<div class="t2" style="text-align:center;margin-top:6px;white-space:normal">เข้านอนเฉลี่ย <b>${ss.bedAvg}</b> (±${ss.bedSd} น.)${ss.bedSd > 60 ? ' · เวลาเข้านอนแกว่ง (ควรคุมไม่เกิน ±60 น.)' : ''}</div>` : '';
  return `<div class="ccard c-s" id="c_steps"><div class="ch"><div class="mi">👣</div><b>ก้าวเดิน 14 วัน</b><span>${avgS ? 'เฉลี่ย ' + fmt(avgS) + '/วัน' : ''}</span></div>
      <div class="chart"><div class="legend"><span><i style="height:0;border-top:2px dashed #1B2224"></i>เป้า ${fmt(goal)}</span><span>แท่งจาง = ไม่ถึงเป้า</span></div>${barChart('cs', sp, goal, '#E8662A', v => v >= 1000 ? r1(v / 1000) + 'k' : Math.round(v), 2000)}<div class="ctip" id="cs_tip">แตะแท่งเพื่อดูตัวเลข</div></div></div>
    ${nv.length ? `<div class="ccard c-n"><div class="ch"><div class="mi">😴</div><b>การนอน 14 คืน</b><span>เฉลี่ย ${sleepTxt(avgN * 60)}</span></div>
      <div class="chart"><div class="legend"><span><i style="height:0;border-top:2px dashed #1B2224"></i>7 ชม.</span></div>${barChart('cn', np, 7, '#5A5FD0', v => r1(v) + 'h', 2)}<div class="ctip" id="cn_tip">แตะแท่งเพื่อดูเวลา</div>${regLine}</div></div>` : ''}`;
}
// ร่างกายจาก Garmin: ชีพจรขณะพัก 30 วัน (เส้นเฉลี่ย 7 วัน) · Body Battery ตอนตื่น / ความเครียด 14 วัน
function gmCharts(td) {
  if (!hasGarmin()) return '';
  const rp = [];
  for (let i = 29; i >= 0; i--) { const d = addDays(td, -i), v = gv(dailyOf(d), 'rhr'); if (v) rp.push({ date: d, v }); }
  const bp = [], sp = [];
  for (let i = 13; i >= 0; i--) {
    const d = addDays(td, -i), x = dailyOf(d), b = bbWake(d), st = gv(x, 'stress');
    bp.push({ d, v: b || 0, tip: `<b>${thDate(d, true)}</b> · ${b != null ? 'Body Battery ตอนตื่น ' + b + (gv(x, 'bb_high') != null && d !== td ? ' · ทั้งวัน ' + gv(x, 'bb_low') + '–' + gv(x, 'bb_high') : '') : 'ไม่มีข้อมูล (ไม่ได้ใส่นอน)'}` });
    sp.push({ d, v: st || 0, tip: `<b>${thDate(d, true)}</b> · ${st != null ? 'ความเครียดเฉลี่ย ' + st + (gv(x, 'stress_max') ? ' · สูงสุด ' + gv(x, 'stress_max') : '') : 'ไม่มีข้อมูล'}` });
  }
  let rhrHead = '';
  if (rp.length >= 2) {
    const a = rp.slice(0, Math.min(7, rp.length)), b = rp.slice(-Math.min(7, rp.length));
    const av = l => Math.round(l.reduce((s, x) => s + x.v, 0) / l.length), d0 = av(a), d1 = av(b);
    rhrHead = d0 === d1 ? 'ทรงตัว ' + d1 : d0 + ' → ' + d1 + (d1 < d0 ? ' · ลดลง ' + (d0 - d1) : ' · สูงขึ้น ' + (d1 - d0));
  }
  const bv = bp.filter(p => p.v), sv = sp.filter(p => p.v && p.d !== td);
  const avg = l => l.length ? Math.round(l.reduce((s, p) => s + p.v, 0) / l.length) : 0;
  return `<div class="ccard c-h" id="c_rhr"><div class="ch"><div class="mi">❤️</div><b>ชีพจรขณะพัก 30 วัน</b><span>${rhrHead}</span></div>
      <div class="chart"><div class="legend"><span><i class="dot" style="background:#E0607A"></i>รายวัน</span><span><i style="height:0;border-top:2.5px solid #A3263F"></i>เฉลี่ย 7 วัน</span></div>${lineChart('crh', rp, 'v', '#A3263F', '#E0607A', 0, ' ครั้ง/นาที')}<div class="ctip" id="crh_tip">แตะกราฟเพื่อดูตัวเลข · ค่อย ๆ ลดลงเมื่อฟิตขึ้นและน้ำหนักลด</div></div></div>
    ${bv.length ? `<div class="ccard c-b"><div class="ch"><div class="mi">🔋</div><b>Body Battery ตอนตื่น 14 วัน</b><span>เฉลี่ย ${avg(bv)}</span></div>
      <div class="chart"><div class="legend"><span><i style="height:0;border-top:2px dashed #1B2224"></i>60 = ฟื้นตัวดี</span><span>แท่งจาง = ต่ำกว่า 60</span></div>${barChart('cbb', bp, 60, '#1E7B4D', v => Math.round(v), 20)}<div class="ctip" id="cbb_tip">แตะแท่งเพื่อดูตัวเลข</div></div></div>` : ''}
    ${sv.length ? `<div class="ccard c-x"><div class="ch"><div class="mi">🌡️</div><b>ความเครียดเฉลี่ย 14 วัน</b><span>เฉลี่ย ${avg(sv)}</span></div>
      <div class="chart"><div class="legend"><span><i style="height:0;border-top:2px dashed #1B2224"></i>50</span><span>ยิ่งต่ำยิ่งดี · แท่งจาง = เกิน 50</span></div>${barChart('cst', sp, 50, '#C98A00', v => Math.round(v), 25, true)}<div class="ctip" id="cst_tip">แตะแท่งเพื่อดูตัวเลข</div></div></div>` : ''}`;
}
function kTip(i) { const d = CH.k[i]; document.getElementById('ck_tip').innerHTML = `<b>${thDate(d.d, true)}</b> · กิน ${fmt(d.kcal)} · โปรตีน ${fmt(d.protein)} ก.${d.ex ? ' · ออกกำลัง ' + fmt(d.ex) : ''}`; }

// ---------- แจ้งเตือนให้จด (Web Push · ตัวส่ง = Cloudflare Worker lod-poong-push · โค้ดใน push-worker/) ----------
const VAPID_PUBLIC = 'BHeE7boc-NfE5eC13EFvV7YH-P9xYCWYZTYHDKfcTGUxd8Es4OeuaAFGqekF7S8UH7EsCBrkElgZeYxgthDEUqI';   // คีย์สาธารณะ (ไม่ใช่ความลับ) ต้องตรงกับ VAPID_PUBLIC ใน Cloudflare Worker lod-poong-push
let PU = { st: '', chk: false };   // st: '' ยังไม่รู้ | 'on' | 'off'
const isStandalone = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const pushOk = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
function b64uBytes(s) { const t = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)); return Uint8Array.from(t, c => c.charCodeAt(0)); }
const keyMatch = s => { try { const a = new Uint8Array(s.options.applicationServerKey), b = b64uBytes(VAPID_PUBLIC); return a.length === b.length && a.every((x, i) => x === b[i]); } catch (e) { return true; } };
// เปิดอยู่จริง = เครื่องมี subscription ที่ใช้คีย์ปัจจุบัน และหลังบ้านยังเก็บไว้ (Worker อาจลบไปแล้วเมื่อหมดอายุ)
function pushRefresh() {
  if (!pushOk()) return;
  Promise.all([
    navigator.serviceWorker.getRegistration().then(r => r ? r.pushManager.getSubscription() : null),
    api('pushInfo').catch(() => null)
  ]).then(([s, info]) => { PU.st = s && keyMatch(s) && (!info || info.on) ? 'on' : 'off'; if (tab === 'set') render(); }).catch(() => {});
}
function pushCardHtml() {
  if (!PU.chk) { PU.chk = true; pushRefresh(); }
  const row = (t2, btn) => `<div class="card verrow"><div class="grow"><div class="t1">🔔 แจ้งเตือนให้จด</div><div class="t2">${t2}</div></div>${btn || ''}</div>`;
  if (!isStandalone()) return row('บน iPhone: กดปุ่มแชร์ (□↑) ใน Safari → "เพิ่มไปยังหน้าจอโฮม" (Add to Home Screen) แล้วเปิดจากไอคอนนั้นก่อน');
  if (!pushOk()) return row('เครื่องนี้ยังไม่รองรับ ลองลบไอคอนแล้วเพิ่มลงหน้าจอโฮมใหม่');
  if (!VAPID_PUBLIC) return row('ยังไม่ได้ตั้งเซิร์ฟเวอร์แจ้งเตือน');
  if (Notification.permission === 'denied') return row('ถูกปิดไว้ในเครื่อง: การตั้งค่า › การแจ้งเตือน › ลดพุง');
  if (PU.st === 'on') return row('เปิดอยู่ · 08:00 12:30 17:00 21:00 เตือนเฉพาะที่ยังไม่จด', `<button class="btn" onclick="pushOff()">ปิด</button>`);
  return row('เตือน 08:00 12:30 17:00 21:00 เฉพาะเมื่อยังไม่จด', `<button class="btn pri" onclick="pushOn()">เปิด</button>`);
}
function pushOn() {
  // iOS: ต้องขออนุญาตทันทีจากการกดปุ่ม ห้ามมี await อื่นก่อน
  Notification.requestPermission().then(p => {
    if (p !== 'granted') { toast('ยังไม่ได้อนุญาตแจ้งเตือน'); render(); throw null; }
    busy('กำลังเปิดแจ้งเตือน…');
    return navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready);
  })
    .then(reg => reg.pushManager.getSubscription()
      .then(s => s && !keyMatch(s) ? s.unsubscribe().then(() => null) : s)   // คีย์เปลี่ยน → ทิ้งตัวเก่า
      .then(s => s || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64uBytes(VAPID_PUBLIC) })))
    .then(sub => api('savePushSub', [sub.toJSON()]))
    .then(() => { busy(false); PU.st = 'on'; toast('🔔 เปิดแจ้งเตือนแล้ว'); render(); })
    .catch(e => { busy(false); if (e) handleErr(e); });
}
function pushOff() {
  busy('กำลังปิดแจ้งเตือน…');
  navigator.serviceWorker.getRegistration().then(r => r ? r.pushManager.getSubscription() : null)
    .then(s => s ? s.unsubscribe() : null)
    .then(() => api('savePushSub', [null]))
    .then(() => { busy(false); PU.st = 'off'; toast('ปิดแจ้งเตือนแล้ว'); render(); })
    .catch(e => { busy(false); handleErr(e); });
}

// ---------- แจ้งเตือนผ่าน Telegram (รันจาก Google Apps Script ทุก 30 น.) ----------
let TG = { chk: false, on: false, triggerOn: false, chatMask: '', open: false, tok: '', cid: '' };
function tgRefresh() {
  api('tgInfo').then(r => {
    if (!r) return;
    TG.on = !!r.on; TG.triggerOn = !!r.triggerOn; TG.chatMask = r.chatMask || '';
    if (tab === 'set') render();
  }).catch(() => {});
}
function tgCardHtml() {
  if (!TG.chk) { TG.chk = true; tgRefresh(); }
  const sub = TG.on
    ? `เปิดใช้งานอยู่ (ตรวจทุก 30 น.)${TG.chatMask ? ' · Chat ' + esc(TG.chatMask) : ''}${TG.triggerOn ? '' : '<br><span style="color:var(--warn)">⚠️ ยังไม่ได้เปิดรอบเตือนอัตโนมัติ</span>'}`
    : 'ยังไม่เชื่อมต่อ · เตือนเสถียรบน iPhone ไม่ต้องพึ่ง Cloudflare';
  const btns = TG.on
    ? `<div style="display:flex;gap:6px;flex:none"><button class="btn sm" style="min-height:42px" onclick="tgTestSend()">🔔 ทดสอบส่ง</button><button class="btn sm" style="min-height:42px" onclick="TG.open=!TG.open;render()">${TG.open ? 'ซ่อน' : 'จัดการ'}</button></div>`
    : `<button class="btn pri" style="min-height:42px;flex:none" onclick="TG.open=!TG.open;render()">${TG.open ? 'ซ่อน' : 'เชื่อมต่อ'}</button>`;
  const form = TG.open ? `<div style="flex-basis:100%;margin-top:10px;border-top:1px solid var(--line);padding-top:10px">
      <div class="note" style="margin:0 0 8px;line-height:1.5">
        <b>วิธีตั้งค่า (ทำครั้งเดียว ~2 นาที):</b><br>
        1. ทัก <b>@BotFather</b> ใน Telegram → พิมพ์ <code>/newbot</code> เพื่อรับ Bot Token<br>
        2. กดเข้าแชตบอทที่สร้างแล้วกด <b>Start</b><br>
        3. ทัก <b>@userinfobot</b> เพื่อดูตัวเลข <b>Chat ID</b>
      </div>
      <div style="display:flex;flex-direction:column;gap:8px">
        <input type="password" autocomplete="off" placeholder="Bot Token (เช่น 123456:ABC...)" value="${esc(TG.tok)}" oninput="TG.tok=this.value" style="width:100%;box-sizing:border-box;min-height:44px;font-size:16px;padding:8px 12px;border:1px solid var(--line);border-radius:10px;background:#fff">
        <input type="text" inputmode="numeric" autocomplete="off" placeholder="Chat ID (ตัวเลข เช่น 123456789)" value="${esc(TG.cid)}" oninput="TG.cid=this.value" style="width:100%;box-sizing:border-box;min-height:44px;font-size:16px;padding:8px 12px;border:1px solid var(--line);border-radius:10px;background:#fff">
        <div style="display:flex;gap:8px;margin-top:2px">
          <button class="btn pri" style="flex:1;min-height:44px" onclick="tgSave()">บันทึกและเปิด</button>
          ${TG.on ? `<button class="btn red" style="min-height:44px" onclick="tgOff()">ตัดการเชื่อมต่อ</button>` : ''}
        </div>
      </div>
    </div>` : '';
  return `<div class="card verrow" style="flex-wrap:wrap;margin-top:8px"><div class="grow"><div class="t1">✈️ แจ้งเตือนผ่าน Telegram</div><div class="t2" style="white-space:normal">${sub}</div></div>${btns}${form}</div>`;
}
function tgSave() {
  const tok = String(TG.tok || '').trim(), cid = String(TG.cid || '').trim();
  if (!tok || !cid) return alert('กรุณากรอก Bot Token และ Chat ID ให้ครบ');
  busy('กำลังเชื่อมต่อ Telegram…');
  api('saveTgConfig', [tok, cid]).then(r => {
    busy(false);
    TG.on = !!(r && r.on); TG.triggerOn = !!(r && r.triggerOn); TG.chatMask = (r && r.chatMask) || '';
    TG.tok = ''; TG.cid = ''; TG.open = false;
    toast('✈️ เชื่อมต่อ Telegram แล้ว'); render();
  }).catch(e => { busy(false); handleErr(e); });
}
function tgTestSend() {
  busy('กำลังส่งข้อความทดสอบ…');
  api('tgTest').then(() => {
    busy(false); toast('✅ ส่งข้อความทดสอบเข้า Telegram แล้ว');
  }).catch(e => { busy(false); handleErr(e); });
}
function tgOff() {
  if (!confirm('ตัดการเชื่อมต่อ Telegram และปิดรอบเตือนอัตโนมัติ?')) return;
  busy('กำลังตัดการเชื่อมต่อ…');
  api('saveTgConfig', [null, null]).then(() => {
    busy(false);
    TG.on = false; TG.triggerOn = false; TG.chatMask = ''; TG.tok = ''; TG.cid = ''; TG.open = false;
    toast('ตัดการเชื่อมต่อ Telegram แล้ว'); render();
  }).catch(e => { busy(false); handleErr(e); });
}

// ---------- ตั้งค่า (แท็บ) ----------
let SS = null;
function toggleProfileMode(k) {
  const profs = (D && D.profiles) || [];
  const pr = profs.find(x => x.id === curProfile()) || { id: curProfile(), modes: {} };
  const curModes = Object.assign({ bp: false, pcos: false, kb: false, ttc: false }, S().modes || {}, pr.modes || {});
  const nextModes = Object.assign({}, curModes, { [k]: !curModes[k] });
  busy('กำลังบันทึกโหมด…');
  api('saveProfile', [{ id: curProfile(), modes: nextModes }]).then(() => {
    busy(false);
    if (pr.id) pr.modes = nextModes;
    if (D && D.settings) D.settings.modes = nextModes;
    sync('saveSettings', [{ modes: nextModes }], () => {});   // ชีต Settings มีค่า modes เก่า (saveSet บันทึกทั้งก้อน) จะทับค่าโปรไฟล์
    if (SS) SS.modes = nextModes;
    if (k === 'bp' && nextModes.bp && (!S().med_name || !S().med_at)) {
      const defMed = { med_on: true, med_name: S().med_name || 'Cardiplot 10', med_at: S().med_at || '08:00' };
      sync('saveSettings', [defMed], () => { D.settings = Object.assign({}, D.settings, defMed); if (SS) Object.assign(SS, defMed); });
    }
    toast('บันทึกโหมดแล้ว');
    render();
  }).catch(e => { busy(false); handleErr(e); });
}
// รายการอาหารเสริม: แก้ใน SS แล้วบันทึกพร้อมปุ่มบันทึกของหน้า
const SUP_TIMES = (() => { const a = []; for (let h = 7; h <= 21; h++) { a.push(('0' + h).slice(-2) + ':00'); if (h < 21) a.push(('0' + h).slice(-2) + ':30'); } return a; })();
function supDraft() { SS.sup_list = (Array.isArray(SS.sup_list) ? SS.sup_list : []).map(x => Object.assign({}, x)); return SS.sup_list; }
function supSet(i, k, v) { const l = supDraft(); if (l[i]) { l[i][k] = v; if (k !== 'name') render(); } }
function supAdd() { const l = supDraft(); if (l.length >= SUP_MAX) return; l.push({ id: 'S' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36), name: '', at: '08:00', on: true }); render(); }
function supDel(i) { const l = supDraft(); l.splice(i, 1); render(); }
function supSetHtml(s) {
  const l = Array.isArray(s.sup_list) ? s.sup_list : [];
  const rows = l.map((it, i) => `<div class="suped"><input type="text" maxlength="40" value="${esc(it.name)}" placeholder="ชื่ออาหารเสริม" aria-label="ชื่อรายการ" oninput="supSet(${i},'name',this.value)">
      <select aria-label="เวลา" onchange="supSet(${i},'at',this.value)">${SUP_TIMES.map(t => `<option value="${t}"${t === it.at ? ' selected' : ''}>${t}</option>`).join('')}</select>
      <button class="supsw${it.on !== false ? ' on' : ''}" aria-pressed="${it.on !== false}" onclick="supSet(${i},'on',${it.on === false})">${it.on !== false ? 'เปิด' : 'ปิด'}</button>
      <button class="supx" aria-label="ลบรายการ" onclick="supDel(${i})">✕</button></div>`).join('');
  return `<div class="flbl">💊 อาหารเสริม (เลือกเพิ่มเองได้ สูงสุด ${SUP_MAX} รายการ)</div>
    <div class="card fcard" style="padding:8px 12px">${rows || '<div class="t2" style="padding:8px 2px">ยังไม่มีรายการ</div>'}${l.length < SUP_MAX ? '<button class="btn full" style="min-height:44px;margin:6px 0" onclick="supAdd()">＋ เพิ่มรายการ</button>' : ''}
      <div class="t2" style="padding:2px 2px 6px">ตั้งเวลาได้ 07:00–21:00 ทุกครึ่งชั่วโมง · รายการว่าง = ไม่แสดงการ์ดและไม่เตือน</div></div>`;
}
function setHtml() {
  if (!SS) SS = Object.assign({}, S());
  const s = SS, tg = calcTarget(s), lw = latestW();
  const fr = (label, key, sfx, ph) => `<label class="frow"><span>${label}</span><input type="text" inputmode="decimal" value="${esc(s[key])}" placeholder="${ph || ''}" onchange="SS.${key}=this.value;render()">${sfx ? `<span class="sfx">${sfx}</span>` : ''}</label>`;
  const eta = tg.days ? thDate(addDays(todayIso(), tg.days)) : '-';
  const maxRate = Math.max(0, (tg.tdee - tg.floor) * 30 / 7700);  // กินเท่าขั้นต่ำพอดี = ลดได้เร็วสุดเท่านี้
  return `<div class="hd"><div class="hd-in"><div class="hd-top"><button class="hd-btn" onclick="SS=null;go('today')">‹</button><div class="hd-title">ตั้งค่า</div></div></div></div>
    <div class="wrap">
      <div class="card fcard" style="margin-bottom:10px">
        <button class="row" onclick="openProfiles()"><div class="ico">👤</div><div class="grow"><div class="t1">โปรไฟล์: ${esc((((D && D.profiles) || []).find(p => p.id === curProfile()) || {}).name || curProfile())}</div><div class="t2">สลับโปรไฟล์ / เพิ่มโปรไฟล์ใหม่ (มี PIN แยก)</div></div><span>›</span></button>
        <div class="flbl" style="margin:4px 14px 4px">โหมดของโปรไฟล์นี้</div>
        ${[['bp', '🩺 ความดัน+เตือนยา', false], ['pcos', '🌸 PCOS', false], ['kb', '🏋️ Kettlebell', false]].concat(profSex() === 'female' ? [['ttc', '🤰 เตรียมมีบุตร', false]] : []).map(([mk, mlabel, soon]) => {
          const on = !soon && !!(mk === 'bp' ? isBpMode() : mk === 'pcos' ? isPcosMode() : mk === 'kb' ? isKbMode() : mk === 'ttc' ? isTtcMode() : false);
          return `<div class="frow" style="min-height:50px"><span style="width:auto;flex:1;color:var(--ink)">${mlabel}${soon ? '<span class="mode-soon">เร็ว ๆ นี้</span>' : ''}</span><div class="seg" style="width:124px;flex:none"><button class="${on ? 'on' : ''}" style="min-height:40px;height:40px${soon ? ';opacity:.45' : ''}" ${soon ? 'disabled' : `onclick="if(!${on})toggleProfileMode('${mk}')"`}>เปิด</button><button class="${!on ? 'on' : ''}" style="min-height:40px;height:40px${soon ? ';opacity:.45' : ''}" ${soon ? 'disabled' : `onclick="if(${on})toggleProfileMode('${mk}')"`}>ปิด</button></div></div>`;
        }).join('')}
      </div>
      <div class="card verrow"><div class="grow"><div class="t1">เวอร์ชันแอป</div><div class="t2">อัปเดตล่าสุด ${buildTxt(APP_BUILD)}</div></div><button class="btn" onclick="checkUpdate(true)">เช็กอัปเดต</button></div>
      ${pushCardHtml()}
      ${tgCardHtml()}
      <div class="card fcard" style="margin-top:8px">
        <div class="frow" style="min-height:54px"><span style="width:auto;flex:1;color:var(--ink)">🛌 เตือนก่อนเข้านอน 1 ชม.<small style="display:block;color:var(--muted);font-size:12.5px">อิงเวลาเข้านอนแนะนำคืนนี้</small></span><div class="seg" style="width:124px;flex:none">${[[true, 'เปิด'], [false, 'ปิด']].map(([v, n]) => `<button class="${pushFlag(s, 'push_sleep') === v ? 'on' : ''}" style="min-height:42px;height:42px" onclick="setPushOpt('push_sleep',${v})">${n}</button>`).join('')}</div></div>
        <div class="frow" style="min-height:54px"><span style="width:auto;flex:1;color:var(--ink)">☕ เตือนจุดตัดคาเฟอีน<small style="display:block;color:var(--muted);font-size:12.5px">เตือนก่อนเวลาตัด 30 นาที</small></span><div class="seg" style="width:124px;flex:none">${[[true, 'เปิด'], [false, 'ปิด']].map(([v, n]) => `<button class="${pushFlag(s, 'push_caff') === v ? 'on' : ''}" style="min-height:42px;height:42px" onclick="setPushOpt('push_caff',${v})">${n}</button>`).join('')}</div></div>
        <div class="frow" style="min-height:54px"><span style="width:auto;flex:1;color:var(--ink)">🍱 เตือนอาหาร / น้ำหนัก / IF<small style="display:block;color:var(--muted);font-size:12.5px">จดมื้อ ชั่งน้ำหนัก และเตือน IF / ลืมจบ IF</small></span><div class="seg" style="width:124px;flex:none">${[[true, 'เปิด'], [false, 'ปิด']].map(([v, n]) => `<button class="${pushFlag(s, 'push_meals') === v ? 'on' : ''}" style="min-height:42px;height:42px" onclick="setPushOpt('push_meals',${v})">${n}</button>`).join('')}</div></div>
        <div class="frow" style="min-height:54px"><span style="width:auto;flex:1;color:var(--ink)">💧 เตือนดื่มน้ำ<small style="display:block;color:var(--muted);font-size:12.5px">15:00 (&lt;50%) และ 18:30 (&lt;75%)</small></span><div class="seg" style="width:124px;flex:none">${[[true, 'เปิด'], [false, 'ปิด']].map(([v, n]) => `<button class="${pushFlag(s, 'push_water') === v ? 'on' : ''}" style="min-height:42px;height:42px" onclick="setPushOpt('push_water',${v})">${n}</button>`).join('')}</div></div>
        <div class="frow" style="min-height:54px"><span style="width:auto;flex:1;color:var(--ink)">🚴 เตือนออกกำลัง / ขยับ<small style="display:block;color:var(--muted);font-size:12.5px">17:30 เมื่อยังไม่ขยับ (ข้ามวันอดนอนสะสม)</small></span><div class="seg" style="width:124px;flex:none">${[[true, 'เปิด'], [false, 'ปิด']].map(([v, n]) => `<button class="${pushFlag(s, 'push_move') === v ? 'on' : ''}" style="min-height:42px;height:42px" onclick="setPushOpt('push_move',${v})">${n}</button>`).join('')}</div></div>
      </div>
      <div class="card verrow" style="flex-wrap:wrap"><div class="grow"><div class="t1">🧳 โหมดเดินทาง</div><div class="t2">${tripNow() ? 'เปิดอยู่ ถึง ' + thDate(tripOf().to) : 'ไปต่างจังหวัด ไม่มีเครื่องชั่ง'}</div></div>${tripNow() ? `<button class="btn" onclick="setTrip({from:'${tripOf().from}',to:'${addDays(todayIso(), -1)}'})">ปิด</button>` : `<button class="btn" onclick="tripOpen=!tripOpen;render()">ตั้ง</button>`}${tripOpen && !tripNow() ? `<div style="flex-basis:100%">${tripPicker()}</div>` : ''}</div>
      ${supSetHtml(s)}
      ${isBpMode() ? `<div class="flbl">💊 เตือนกินยา</div>
      <div class="card fcard">
        <div class="frow" style="min-height:54px"><span style="width:auto;flex:1;color:var(--ink)">เปิดเตือนกินยา</span><div class="seg" style="width:124px;flex:none">${[[true, 'เปิด'], [false, 'ปิด']].map(([v, n]) => `<button class="${(s.med_on !== false && String(s.med_on) !== 'false') === v ? 'on' : ''}" style="min-height:42px;height:42px" onclick="SS.med_on=${v};render()">${n}</button>`).join('')}</div></div>
        <label class="frow"><span>ชื่อยา</span><input type="text" value="${esc(s.med_name || 'Cardiplot 10')}" placeholder="Cardiplot 10" onchange="SS.med_name=this.value;render()"></label>
        <label class="frow"><span>เวลากินยา</span><input type="time" min="07:00" max="21:00" value="${esc(hm2(s.med_at) || '08:00')}" onchange="SS.med_at=this.value;render()"></label>
        <p class="note" style="margin:6px 12px 10px">ต้องเปิดแจ้งเตือนในแอปก่อน (ตั้งได้ช่วง 07:00–21:00)</p>
      </div>` : ''}
      <div class="flbl">เป้าหมาย</div>
      <div class="card fcard">${fr('น้ำหนักเป้า', 'goal_weight', 'กก.')}
        <div class="frow"><span>ลดเดือนละ</span><div class="chips" style="flex:1;justify-content:flex-end">${[1, 2, 3, 4].map(r => `<button class="chip ${num(s.rate) === r ? 'on' : ''}" style="padding:0 12px${r > maxRate + 0.05 && num(s.rate) !== r ? ';opacity:.4' : ''}" onclick="SS.rate=${r};render()">${r}</button>`).join('')}</div><span class="sfx">กก.</span></div>
        <div class="preview ${tg.low ? 'bad' : ''}">กินวันละ ~<b>${fmt(tg.kcal)}</b> แคล · ถึงเป้าประมาณ <b>${eta}</b>${tg.days ? ` (${Math.round(tg.days / 30.4 * 10) / 10} เดือน)` : ''}
          ${tg.low ? `<br>⚠️ เร็วเกินหลัก: ขั้นต่ำ ${fmt(tg.floor)} แคล (ขาดไม่เกิน 25%) เลยลดจากการกินได้สูงสุด ~${r1(maxRate)} กก./เดือน — เลือก ${[1, 2, 3, 4].filter(r => r > maxRate).join('/')} ได้ผลเท่ากัน · อยากเร็วกว่านี้ = เดิน/ออกกำลังเพิ่ม` : ''}
          <br><span style="opacity:.8">จากน้ำหนักเฉลี่ย 14 วัน ${tg.weight} กก.${tg.fat_pct ? ' ไขมัน ' + tg.fat_pct + '%' : ''} · BMR ${fmt(tg.bmr)} × ${s.activity} = ${fmt(tg.tdee)}</span></div></div>
      <div class="flbl">ชีวิตประจำวัน (ไม่นับออกกำลัง)</div>
      <div class="card">${ACT.map(([v, n, d]) => `<button class="row" onclick="SS.activity=${v};render()"><div class="grow"><div class="t1">${n}</div><div class="t2">${d}</div></div><div class="amt" style="text-align:right;${num(s.activity) === v ? 'color:var(--brand);font-weight:700' : 'color:var(--muted);font-weight:500'}">${fmt(Math.round(tg.bmr * v))} <small>แคล</small>${num(s.activity) === v ? ' ✓' : ''}</div></button>`).join('')}</div>
      <p class="note" style="margin:6px 2px 0">ตัวเลข = กินเท่านี้น้ำหนักคงที่ · การเดินนับแยกจากก้าวนาฬิกาแล้ว เลือก "นั่งทำงาน" ได้เลย</p>
      <div class="flbl">ร่างกาย</div>
      <div class="card fcard">${fr('ส่วนสูง', 'height', 'ซม.')}${birthRow(s)}
        <div class="frow"><span>เพศ</span><div class="seg" style="flex:1">${[['male', 'ชาย'], ['female', 'หญิง']].map(([v, n]) => `<button class="${s.sex === v ? 'on' : ''}" onclick="SS.sex='${v}';render()">${n}</button>`).join('')}</div></div></div>
      <div class="flbl">แมโครต่อวัน</div>
      <div class="card fcard">${curProfile() === 'p1' ? `<label class="frow chk"><span>Calorie Cycling ตามก้าว Garmin<small>เบา = เป้าฐาน · กลาง = ฐาน +200 · หนัก = ฐาน +400 แคล · โปรตีน 2 ก./กก. มวลไม่รวมไขมัน · เปิดแล้วแนะนำตั้งคืนแคลออกกำลัง 0% (ปรับกลับได้) · ปิด = สูตรเดิม</small></span><input type="checkbox" ${isTrue(s.cal_cycling) ? 'checked' : ''} onchange="SS.cal_cycling=this.checked;if(this.checked)SS.ex_eatback=0;render()"></label>` : ''}<label class="frow chk"><span>ตั้งอัตโนมัติ<small>โปรตีน 2 ก./กก. มวลไม่รวมไขมัน (เก็บกล้าม) · ไขมัน ${Math.round(splitOf(s)[2] * 100)}% · ที่เหลือคาร์บ</small></span><input type="checkbox" ${isTrue(s.macro_auto) ? 'checked' : ''} onchange="SS.macro_auto=this.checked;render()"></label>
        <div class="frow"><span>สัดส่วน</span><div class="seg" style="flex:1">${SPLIT.map(([v, n]) => `<button class="${splitOf(s)[0] === v ? 'on' : ''}" onclick="SS.macro_split='${v}';render()">${n}</button>`).join('')}</div></div>
        ${isTrue(s.macro_auto) ? `<div class="preview">แคล ${fmt(tg.kcal)} · โปรตีน ${tg.protein} · คาร์บ ${tg.carb} · ไขมัน ${tg.fat} ก.</div>` :
          fr('แคลอรี่', 'kcal', 'แคล', tg.auto.kcal) + fr('โปรตีน', 'protein', 'ก.', tg.auto.protein) + fr('คาร์บ', 'carb', 'ก.', tg.auto.carb) + fr('ไขมัน', 'fat', 'ก.', tg.auto.fat)}
        ${fr('น้ำดื่มต่อวัน', 'water_goal', 'มล.')}${fr('เป้าก้าวต่อวัน', 'step_goal', 'ก้าว', '8000')}${fr('เป้านาทีขยับต่อสัปดาห์', 'move_goal', 'นาที', '250')}
        <div class="frow"><span>คืนแคลออกกำลัง</span><div class="seg" style="flex:1">${[[0.5, '50%'], [0.25, '25%'], [0, '0%']].map(([v, n]) => `<button class="${exEatback(s) === v ? 'on' : ''}" style="min-height:42px;height:42px" onclick="SS.ex_eatback=${v};render()">${n}</button>`).join('')}</div></div>
        <div class="preview" style="font-size:12.5px;margin-top:0">${exEatback(s) === 0.5 ? 'บวกคืนครึ่งเดียวของแคลออกกำลัง+ก้าวเกินฐาน (ระวังกินเกินเป้า)' : exEatback(s) === 0.25 ? 'บวกคืน 25% — เหมาะเมื่อน้ำหนักลงช้าแต่ยังอยากได้แคลเพิ่มวันฝึกหนัก' : 'ค่าเริ่มต้น: ไม่คืนแคล — กินตามเป้าคงที่ทุกวัน เข้ากับ IF'}</div></div>
      <details class="refs"><summary>📚 ตัวเลขพวกนี้อิงงานวิจัยไหน</summary>
        <p><b>พลังงาน (BMR)</b> — สูตร Katch-McArdle คิดจากมวลไม่รวมไขมัน (ใช้ % ไขมันจากเครื่องชั่ง)</p>
        <p><b>ความเร็วลด / ขั้นต่ำ</b> — Jensen MD et al. 2013 AHA/ACC/TOS Guideline for the Management of Overweight and Obesity (Circulation 2014): ขาดวันละ 500–750 แคล · ผู้ชายราว 1,500–1,800 แคล → แอปให้ขาดได้ไม่เกิน 25% และไม่ต่ำกว่า 1,500<br>
          Helms ER, Aragon AA, Fitschen PJ. J Int Soc Sports Nutr 2014: ลด 0.5–1% ของน้ำหนักต่อสัปดาห์ เก็บกล้ามได้ดี</p>
        <p><b>โปรตีน 2 ก./กก. มวลไม่รวมไขมัน</b> — Morton RW et al. Br J Sports Med 2018 (meta-analysis 49 งาน): ประโยชน์ต่อกล้ามคงที่ราว 1.6 ก./กก./วัน (สูงสุด ~2.2) · Jäger R et al. ISSN Position Stand: Protein and Exercise 2017: 1.4–2.0 ก./กก. ช่วงลดแคลเอนไปทางสูง · คนน้ำหนักเยอะคิดจากมวลไม่รวมไขมันแทนน้ำหนักเต็ม</p>
        <p><b>ไขมัน vs คาร์บ</b> — Gardner CD et al. JAMA 2018 (DIETFITS, 609 คน 12 เดือน): ไขมันต่ำกับคาร์บต่ำลดได้ไม่ต่างกัน · Hall KD, Guo J. Gastroenterology 2017: แคลเท่ากัน ไขมันในตัวลดใกล้เคียงกัน → เลือกแบบที่กินต่อเนื่องได้ · ช่วงไขมัน 20–35% ของแคล ตาม IOM Acceptable Macronutrient Distribution Range (2005)</p>
        <p class="t2" style="white-space:normal">เป็นภาพรวมงานวิจัย ไม่ใช่คำแนะนำทางการแพทย์ · มีโรคประจำตัว/กินยา ถามหมอก่อนลดแคล</p></details>
      <div class="flbl">โค้ชเน้นเรื่อง</div>
      <div class="card fcard"><label class="frow tall"><textarea onchange="SS.focus=this.value">${esc(s.focus)}</textarea></label></div>
      <button class="btn pri full" style="margin-top:14px" onclick="saveSet()">บันทึกการตั้งค่า</button>
      <div class="flbl" style="margin-top:22px">อื่น ๆ</div>
      <div class="card">
        ${isWatchDev() ? `<div class="row"><div class="ico">⌚</div><div class="grow"><div class="t1">Apple Watch</div><div class="t2">ดูก้าวและการนอนบน Watch · ในแอปเน้นจดอาหาร/น้ำหนัก/สุขภาพ</div></div></div>` :
        `<button class="row" onclick="openShortcut()"><div class="ico">⌚</div><div class="grow"><div class="t1">${hasGarmin() ? 'ทางลัดน้ำหนัก (เครื่องชั่ง)' : 'ทางลัด Apple Health'}</div><div class="t2">${hasGarmin() ? 'น้ำหนัก + % ไขมัน · ก้าว/นอนมาจาก Garmin แล้ว' : 'น้ำหนัก ไขมัน ก้าว การนอน ออกกำลังจากนาฬิกา'}</div></div><span>›</span></button>
        ${(() => { const g = (D.settings || {}).gm_last; return `<div class="row"><div class="ico">⌚</div><div class="grow"><div class="t1">Garmin Connect</div><div class="t2">${g && g.at ? 'ดึงล่าสุด ' + esc(String(g.at).slice(5).replace('-', '/')) + ' · ' + (g.days || 0) + ' วัน · ' + (g.fields || []).length + ' ชนิดข้อมูล' + (g.acts ? ' · ออกกำลัง ' + g.acts : '') : 'ยังไม่เคยดึง'}<br>ดึงเองวันละ 3 รอบ 07:17 · 12:17 · 16:47 (GitHub Actions อาจช้า 30–60 นาที) · ร่างกาย การนอน ชีพจรพัก Body Battery ความเครียด</div></div></div>`; })()}`}
        <button class="row" onclick="openGemini()"><div class="ico">✨</div><div class="grow"><div class="t1">รหัส Gemini</div><div class="t2">${D.gemini ? 'ใส่แล้ว' : 'ยังไม่ได้ใส่ — โค้ชยังใช้ไม่ได้'}</div></div><span>›</span></button>
        <button class="row" onclick="openChangeKey()"><div class="ico">🔑</div><div class="grow"><div class="t1">เปลี่ยนรหัสเข้าแอป</div>${D.weakKey ? `<div class="t2" style="color:#C0392B">⚠️ รหัสสั้นกว่า ${KEY_MIN} ตัว ควรเปลี่ยน</div>` : ''}</div><span>›</span></button>
        <a class="row" href="${esc(D.sheetUrl || '#')}" target="_blank" style="color:inherit;text-decoration:none"><div class="ico">📄</div><div class="grow"><div class="t1">เปิด Google Sheets</div></div><span>›</span></a>
      </div>
      <p class="note" style="text-align:center;margin-top:14px">ลดพุง v${esc(D.version || '')}</p>
    </div>`;
}
// ---------- วันเกิด: แถวในการ์ด แตะแล้วกางวงล้อ วัน | เดือน | ปี พ.ศ. ----------
let bOpen = false, bSel = null;
function birthRow(s) {
  const b = String(s.birth || ''), ok = /^\d{4}-\d{2}-\d{2}$/.test(b);
  const txt = ok ? `${Number(b.slice(8))} ${TH_M[Number(b.slice(5, 7)) - 1]} ${Number(b.slice(0, 4)) + 543} <span class="t2">· ${ageOf(s)} ปี</span>` : `<span class="t2">${num(s.age) ? num(s.age) + ' ปี · ' : ''}แตะเพื่อใส่</span>`;
  const row = `<button class="frow" style="width:100%;text-align:left" onclick="bToggle()"><span>วันเกิด</span><div class="grow" style="text-align:right;font-size:16px">${txt}</div><span class="sfx">${bOpen ? '⌃' : '›'}</span></button>`;
  if (!bOpen) return row;
  const ys = []; for (let y = Number(todayIso().slice(0, 4)) - 10; y >= 1930; y--) ys.push(y);
  BW.ys = ys;
  const col = (c, items) => `<div class="wcol" data-c="${c}" onscroll="bScroll(this)" style="width:${c === 'm' ? 92 : c === 'y' ? 96 : 64}px">${items.map((x, i) => `<div class="wit" onclick="wheelTap(this,${i})">${x}</div>`).join('')}</div>`;
  const dd = []; for (let i = 1; i <= 31; i++) dd.push(i);
  setTimeout(bSet, 0);
  return row + `<div style="padding:4px 14px 12px"><div class="wheel" id="bwheel"><div class="wband"></div>${col('d', dd)}${col('m', TH_M)}${col('y', ys.map(y => y + 543))}</div>
    <div class="ifbtns"><button class="btn" onclick="bOpen=false;render()">ยกเลิก</button><button class="btn pri" style="flex:2" onclick="bOk()">ตกลง</button></div></div>`;
}
const BW = { ys: [] };
function bToggle() {
  bOpen = !bOpen;
  if (bOpen) {
    const b = String(SS.birth || '');
    if (/^\d{4}-\d{2}-\d{2}$/.test(b)) bSel = { y: Number(b.slice(0, 4)), m: Number(b.slice(5, 7)), d: Number(b.slice(8)) };
    else bSel = { y: Number(todayIso().slice(0, 4)) - (num(SS.age) || 40), m: 1, d: 1 };
  }
  render();
}
function bSet() {
  const box = document.getElementById('bwheel'); if (!box || !bSel) return;
  const idx = { d: bSel.d - 1, m: bSel.m - 1, y: Math.max(0, BW.ys.indexOf(bSel.y)) };
  box.querySelectorAll('.wcol').forEach(el => { el._lock = 1; el.scrollTop = idx[el.dataset.c] * WROW; setTimeout(() => el._lock = 0, 80); });
}
function bScroll(el) {
  if (el._lock || !bSel) return;
  clearTimeout(el._t);
  el._t = setTimeout(() => {
    const i = Math.max(0, Math.min(el.children.length - 1, Math.round(el.scrollTop / WROW)));
    if (el.dataset.c === 'd') bSel.d = i + 1; else if (el.dataset.c === 'm') bSel.m = i + 1; else bSel.y = BW.ys[i];
  }, 90);
}
function bOk() {
  const last = new Date(bSel.y, bSel.m, 0).getDate(), d = Math.min(bSel.d, last);  // 31 ก.พ. → 28/29
  SS.birth = bSel.y + '-' + String(bSel.m).padStart(2, '0') + '-' + String(d).padStart(2, '0');
  SS.age = ageOf(SS); bOpen = false; render();
}
function saveSet() {
  document.querySelectorAll('#app input').forEach(el => el.blur());
  const o = Object.assign({}, SS);
  delete o.guide_chk; delete o.ttc_chk; delete o.wp_w0; delete o.wp_goal;   // สำเนาในหน้าตั้งค่าอาจเก่า ห้ามทับค่าติ๊กคู่มือ
  ['goal_weight', 'height', 'age', 'water_goal', 'step_goal', 'move_goal', 'kcal', 'protein', 'carb', 'fat'].forEach(k => o[k] = o[k] === '' ? '' : num(o[k]));
  o.rate = num(o.rate); o.activity = num(o.activity); o.macro_auto = isTrue(o.macro_auto); o.cal_cycling = isTrue(o.cal_cycling); o.ex_eatback = exEatback(o); o.push_sleep = pushFlag(o, 'push_sleep'); o.push_caff = pushFlag(o, 'push_caff'); o.push_meals = pushFlag(o, 'push_meals'); o.push_water = pushFlag(o, 'push_water'); o.push_move = pushFlag(o, 'push_move');
  if (isBpMode()) {
    o.med_on = o.med_on !== false && String(o.med_on) !== 'false';
    o.med_name = String(o.med_name || 'Cardiplot 10').trim().slice(0, 80) || 'Cardiplot 10';
    o.med_at = hm2(o.med_at) || '08:00';
    if (o.med_on && (o.med_at < '07:00' || o.med_at > '21:00')) return alert('ตั้งเวลาเตือนยาได้ช่วง 07:00–21:00 เท่านั้น');
  }
  if (Array.isArray(o.sup_list)) {
    o.sup_list = o.sup_list.map(x => ({ id: x.id, name: String(x.name || '').trim(), at: hm2(x.at), on: x.on !== false }));
    if (o.sup_list.length > SUP_MAX) return alert('ตั้งอาหารเสริมได้ไม่เกิน ' + SUP_MAX + ' รายการ');
    if (o.sup_list.some(x => !x.name || x.name.length > 40)) return alert('ใส่ชื่ออาหารเสริมให้ครบ (ไม่เกิน 40 ตัวอักษร)');
    if (o.sup_list.some(x => x.at < '07:00' || x.at > '21:00')) return alert('ตั้งเวลาอาหารเสริมได้ช่วง 07:00–21:00 เท่านั้น');
  }
  if (!o.goal_weight) return alert('ใส่น้ำหนักเป้า');
  sync('saveSettings', [o], () => { D.settings = Object.assign({}, D.settings, o); SS = null; tab = 'today'; });
  document.getElementById('app').scrollTop = 0;
  toast('บันทึกแล้ว');
}
function copyTxt(t, el) {
  const done = () => { toast('ก๊อปแล้ว'); if (el) { el.textContent = '✓ ก๊อปแล้ว'; setTimeout(() => el.textContent = 'ก๊อป', 1600); } };
  try { navigator.clipboard.writeText(t).then(done, () => { prompt('ก๊อปข้อความนี้', t); }); } catch (e) { prompt('ก๊อปข้อความนี้', t); }
}
function cpy(label, t) { return `<span class="cprow"><span class="code">${esc(t)}</span><button class="btn sm" onclick="copyTxt('${esc(t).replace(/'/g, '&#39;')}',this)">ก๊อป</button></span>`; }
function hkStatus() {
  const ws = weights().filter(w => w.source === 'shortcut').pop(), dl = (D.daily || []).slice().sort((a, b) => a.date < b.date ? -1 : 1);
  const st = dl.filter(x => hasSteps(x)).pop(), sl = dl.filter(x => num(x.sleep_min) > 0).pop(), wo = logs().filter(l => l.source === 'health').sort((a, b) => a.date < b.date ? -1 : 1).pop();
  const r = (ic, n, v) => `<div class="hkst"><span>${ic} ${n}</span><b class="${v ? '' : 'no'}">${v || 'ยังไม่มี'}</b></div>`;
  return `<div class="card hkcard"><div class="t2" style="padding:10px 12px 2px;font-weight:600">ข้อมูลล่าสุดที่เข้าแอป</div>
    ${r('⚖️', 'น้ำหนัก', ws ? thDate(ws.date) + ' · ' + num(ws.weight) + ' กก.' : '')}
    ${r('👣', 'ก้าว', st ? dayLabel(st.date) + (st.steps_at ? ' ' + st.steps_at : '') + ' · ' + fmt(num(st.steps)) : '')}
    ${r('😴', 'การนอน', sl ? dayLabel(sl.date) + ' · ' + sleepTxt(sl.sleep_min) : '')}
    ${r('⌚', 'ออกกำลังจากนาฬิกา', wo ? dayLabel(wo.date) + ' · ' + esc(wo.name.replace('นาฬิกา: ', '')) : '')}
    ${hkLast()}</div>`;
}
function hkLast() {
  const h = (D.settings || {}).hk_last; if (!h || !h.at) return '';
  const vals = Object.keys(h.vals || {}).map(k => esc(k) + ' ' + h.vals[k]).join(' · ');
  return `<div class="hkst" style="display:block;font-size:12.5px;color:var(--t2,#6B7375)">ทางลัดส่งมาล่าสุด ${esc(String(h.at).slice(5))} · น้ำหนัก ${h.w || 0} · ก้าว ${h.s || 0} · นอน ${h.n || 0} · ออกกำลัง ${h.o || 0} บรรทัด
    ${hasGarmin() ? '' : h.n ? '<br>ค่าการนอน: ' + vals : (h.s ? '<br>⚠️ ไม่มีบรรทัดการนอนเลย — Garmin ยังไม่ส่งเข้าแอปสุขภาพ หรือทางลัดส่วนนอนไม่ทำงาน' : '')}
    ${!hasGarmin() && h.n && (h.ex || [])[0] ? '<br><span style="word-break:break-all">' + esc(h.ex[0]) + '</span>' : ''}</div>`;
}
function openShortcut() {
  const k = lsGet(KEY_STORE) || '';
  const rep = (lead, extra) => `เพิ่ม <b>ทำซ้ำกับแต่ละรายการ</b> (หมวด การเขียนสคริปต์) → ข้างในเพิ่ม <b>ข้อความ</b> (ค้นด้วย Text): พิมพ์ <code>${lead}</code> เว้นวรรค ${extra} → ต่อด้วย <b>เพิ่มไปยังตัวแปร</b> ชื่อ <code>ข้อมูล</code> (ยังอยู่ข้างในทำซ้ำ)`;
  const iso = n => `แทรก <b>รายการที่ทำซ้ำ › ${n}</b> (แตะแล้วเลือกรูปแบบ <b>ISO 8601</b>)`;
  // ต่อ Garmin แล้ว: ก้าว/นอน/ออกกำลังมาจาก Garmin ทางเดียว (เซิร์ฟเวอร์ไม่รับจาก Apple Health) → ทางลัดเหลือแค่น้ำหนัก + ไขมัน
  if (hasGarmin()) return openSheet('ทางลัดน้ำหนัก (เครื่องชั่ง)', `<div class="alert info" style="margin-top:0">ก้าว · การนอน · ออกกำลัง มาจากนาฬิกา Garmin ตรงแล้ว ทางลัดนี้ใช้ส่งแค่ <b>น้ำหนัก + % ไขมัน</b> จากเครื่องชั่ง Xiaomi</div>
    ${hkStatus()}
    <div class="flbl">มีทางลัดเดิมอยู่แล้ว: ตัดให้สั้นลง</div>
    <ol class="steps">
      <li>แอป <b>คำสั่งลัด</b> → แตะ ⋯ ที่ทางลัด <b>ส่งข้อมูลลดพุง</b></li>
      <li>ลบ 3 ชุดนี้ (ชุดละ "ค้นหาตัวอย่างสุขภาพ" + "ทำซ้ำกับแต่ละรายการ" ที่อยู่ใต้มัน): <b>ก้าว</b> · <b>การวิเคราะห์การนอนหลับ</b> · <b>การออกกำลังกาย</b> — ปัดซ้ายที่แต่ละขั้น หรือแตะ ⓧ</li>
      <li>เหลือไว้: น้ำหนัก · % ไขมัน · URL · รับเนื้อหาของ URL</li>
      <li>แท็บ <b>ระบบอัตโนมัติ</b> → ลบอันที่สั่งตอน <b>Garmin Connect ถูกปิด</b> · อันเวลา 12:00 / 16:00 ลบได้ (เหลือ 08:00 กับ 20:00 พอ)</li>
      <li>กด ▶ รันทดสอบ 1 ครั้ง → กล่องด้านบนต้องขึ้น "น้ำหนัก …" ส่วนก้าว/นอนเป็น 0 = ถูกต้อง</li>
    </ol>
    <p class="note">ไม่ตัดก็ได้ ไม่มีผลเสีย ระบบไม่เอาก้าว/นอนจากทางลัดแล้ว แค่รันช้ากว่า</p>
    <div class="flbl">ยังไม่มีทางลัด: สร้างใหม่</div>
    <ol class="steps">
      <li>ตั้งค่า iPhone → สุขภาพ → การเข้าถึงข้อมูลและอุปกรณ์ → <b>Xiaomi Home</b> → เปิด น้ำหนัก + % ไขมันในร่างกาย</li>
      <li>แอป <b>คำสั่งลัด</b> → ＋ → ตั้งชื่อ ${cpy('', 'ส่งข้อมูลลดพุง')}</li>
      <li><b>น้ำหนัก</b>: เพิ่ม <b>ค้นหาตัวอย่างสุขภาพ</b> → ประเภท <b>น้ำหนัก</b> · หน่วย <b>กก.</b> · ตัวกรอง วันที่เริ่ม อยู่ใน <b>14 วันล่าสุด</b><br>${rep('w', iso('วันที่เริ่ม') + ' เว้นวรรค แทรก <b>รายการที่ทำซ้ำ › ค่า</b>')}</li>
      <li><b>% ไขมัน</b>: ทำเหมือนข้อ 3 ประเภท <b>เปอร์เซ็นต์ไขมันในร่างกาย</b> (ระวัง: ไม่ใช่ "ไขมันทั้งหมด" ที่เป็นไขมันจากอาหาร) ใช้ <code>f</code> แทน <code>w</code></li>
      <li>นอกทำซ้ำ เพิ่ม <b>URL</b> วาง ${cpy('', API_URL)} แล้วต่อด้วย <b>รับเนื้อหาของ URL</b> แตะ ⌄ ขยาย วิธีการ <b>POST</b> · ขอเนื้อหา <b>JSON</b> เพิ่ม 3 ช่องแบบ <b>ข้อความ</b>:<br>
        <code>fn</code> = ${cpy('', 'importHealth')}<code>k</code> = ${k ? cpy('', k) : '<span class="code">(รหัสเข้าแอป)</span>'}<code>args</code> = แทรกตัวแปร <b>ข้อมูล</b></li>
      <li>แท็บ <b>ระบบอัตโนมัติ</b> → ＋ → <b>เวลาของวัน</b> 08:00 ทุกวัน → เรียกใช้ทันที · ปิดแจ้งเตือน → เลือกทางลัดนี้ · ทำอีกอันเวลา 20:00</li>
    </ol>
    <p class="note">เครื่องชั่งขึ้น "ยังไม่ได้เชื่อมเกตเวย์ Bluetooth Mesh" ให้เปิด Xiaomi Home ใกล้เครื่องชั่งตอนชั่ง</p>`);
  openSheet('ทางลัด Apple Health', `<div class="alert info" style="margin-top:0">เครื่องชั่ง Xiaomi + นาฬิกา Garmin → Apple Health → ทางลัดนี้ → แอปลดพุง · ส่งซ้ำได้ ไม่ลงเบิ้ล</div>
    ${hkStatus()}
    <div class="flbl">ก่อนเริ่ม (ทำครั้งเดียว)</div>
    <ol class="steps">
      <li>แอป <b>Garmin Connect</b> → เพิ่มเติม → ตั้งค่า → แอปที่เชื่อมต่อ → <b>Apple Health</b> → เปิดทุกอย่าง</li>
      <li>ตั้งค่า iPhone → สุขภาพ → การเข้าถึงข้อมูลและอุปกรณ์ → <b>Xiaomi Home</b> → เปิด น้ำหนัก + % ไขมันในร่างกาย</li>
      <li>แอป <b>สุขภาพ</b> → ค้นหา "ก้าว" → แหล่งข้อมูลและการเข้าถึง → แก้ไข → ลาก <b>Garmin Connect</b> ขึ้นบนสุด (กันนับก้าวซ้ำกับ iPhone)</li>
    </ol>
    <div class="flbl">สร้างทางลัด</div>
    <p class="note">ถ้าทำทางลัดน้ำหนักแบบเก่าไว้แล้ว ลบแล้วทำใหม่ตามนี้ง่ายกว่า</p>
    <ol class="steps">
      <li>แอป <b>คำสั่งลัด</b> → ＋ → ตั้งชื่อ ${cpy('', 'ส่งข้อมูลลดพุง')}</li>
      <li><b>น้ำหนัก</b>: เพิ่ม <b>ค้นหาตัวอย่างสุขภาพ</b> → ประเภท <b>น้ำหนัก</b> · หน่วย <b>กก.</b> · ตัวกรอง วันที่เริ่ม อยู่ใน <b>14 วันล่าสุด</b> (ครั้งแรกลบตัวกรอง = ส่งย้อนหลังทั้งหมด)<br>${rep('w', iso('วันที่เริ่ม') + ' เว้นวรรค แทรก <b>รายการที่ทำซ้ำ › ค่า</b>')}</li>
      <li><b>% ไขมัน</b>: ทำเหมือนข้อ 2 ประเภท <b>เปอร์เซ็นต์ไขมันในร่างกาย</b> (ระวัง: ไม่ใช่ "ไขมันทั้งหมด" ที่เป็นไขมันจากอาหาร) ใช้ <code>f</code> แทน <code>w</code></li>
      <li><b>ก้าว</b>: ค้นหาตัวอย่างสุขภาพ ประเภท <b>ก้าว</b> · 14 วันล่าสุด · <b>จัดกลุ่มตาม วัน</b> · ปิด <b>เติมส่วนที่ขาดหาย</b> · เพิ่มฟิลเตอร์ <b>ที่มา คือ Connect</b> (นับเฉพาะนาฬิกา ไม่ปนก้าว iPhone) (สำคัญ — ได้ยอดรวมต่อวันเท่ากับในแอปสุขภาพ)<br>${rep('s', iso('วันที่เริ่ม') + ' เว้นวรรค แทรก <b>ค่า</b>')}</li>
      <li><b>การนอน</b>: ประเภท <b>การวิเคราะห์การนอนหลับ</b> · <b>3 วันล่าสุด</b><br>${rep('n', iso('วันที่เริ่ม') + ' เว้นวรรค ' + iso('วันที่สิ้นสุด') + ' เว้นวรรค แทรก <b>ค่า</b>')}</li>
      <li><b>ออกกำลังจากนาฬิกา</b> (ถ้าในรายการประเภทมี <b>การออกกำลังกาย</b> — ไม่มีข้ามได้): 3 วันล่าสุด<br>${rep('o', iso('วันที่เริ่ม') + ' เว้นวรรค ' + iso('วันที่สิ้นสุด') + ' เว้นวรรค แทรก <b>ประเภท</b>')}</li>
      <li>นอกทำซ้ำทั้งหมด เพิ่ม <b>URL</b> วาง ${cpy('', API_URL)} แล้วต่อด้วย <b>รับเนื้อหาของ URL</b> แตะ ⌄ ขยาย
        วิธีการ <b>POST</b> · ขอเนื้อหา <b>JSON</b> เพิ่ม 3 ช่องแบบ <b>ข้อความ</b>:<br>
        <code>fn</code> = ${cpy('', 'importHealth')}<code>k</code> = ${k ? cpy('', k) : '<span class="code">(รหัสเข้าแอป)</span>'}<code>args</code> = แทรกตัวแปร <b>ข้อมูล</b></li>
      <li>เพิ่ม <b>แสดงการแจ้งเตือน</b> → แทรก <b>เนื้อหาของ URL</b> แล้วกด ▶ รัน (ครั้งแรกกดอนุญาตสุขภาพ) → ขึ้น "ลดพุง: น้ำหนัก +… · ก้าว … วัน · นอน … คืน" แล้วกล่องด้านบนจะเปลี่ยน<br><span class="t2">ผ่านแล้วลบขั้นแจ้งเตือนทิ้งได้ จะได้ไม่เด้งทุกรอบ</span></li>
    </ol>
    <div class="flbl">ให้ส่งเอง (ระบบอัตโนมัติ)</div>
    <ol class="steps">
      <li>แท็บ <b>ระบบอัตโนมัติ</b> → ＋ → <b>เวลาของวัน</b> 08:00 ทุกวัน → <b>เรียกใช้ทันที</b> · ปิด <b>แจ้งเตือนเมื่อเรียกใช้</b> → เลือกทางลัดนี้</li>
      <li>ทำซ้ำอีก 3 อัน: <b>12:00 · 16:00 · 20:00</b></li>
      <li>＋ → <b>แอป</b> → เลือก <b>Garmin Connect</b> → ติ๊ก <b>ถูกปิด</b> (เอา ถูกเปิด ออก) → เรียกใช้ทันที → ทางลัดนี้</li>
    </ol>
    <p class="note">อยากเห็นก้าวล่าสุด: เปิด Garmin Connect รอซิงก์ 5–10 วิ แล้วปัดปิด ทางลัดจะส่งเข้าแอปเอง · เครื่องชั่งขึ้น "ยังไม่ได้เชื่อมเกตเวย์ Bluetooth Mesh" ให้เปิด Xiaomi Home ใกล้เครื่องชั่งตอนชั่ง</p>`);
}
