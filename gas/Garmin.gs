// ===== ข้อมูลจาก Garmin Connect (สคริปต์ garmin/sync.py รันบน GitHub Actions ทุกเช้า) =====
// ทางเดินข้อมูล: นาฬิกา → แอป Connect (ซิงก์เบื้องหลัง) → คลาวด์ Garmin → GitHub Actions → importGarmin → ชีต Daily / Log
// ไม่ต้องผ่าน Apple Health และคำสั่งลัด · ได้ค่าที่ Health ไม่มี (HRV, Body Battery, ความเครียด, คะแนนนอน, VO2max)
// token ล็อกอิน Garmin เก็บใน Script Properties GARMIN_TOKENS (ไม่เก็บใน GitHub เพราะ repo เป็นสาธารณะ)

const GM_FIELDS_ = ['steps', 'sleep_min', 'sleep_from', 'sleep_to', 'sleep_score', 'sleep_deep', 'sleep_rem', 'sleep_light',
  'sleep_awake', 'rhr', 'hrv', 'hrv_week', 'hrv_status', 'bb_high', 'bb_low', 'bb_wake', 'stress', 'stress_max', 'readiness',
  'vo2max', 'kcal_active', 'kcal_total', 'int_min', 'floors', 'spo2', 'resp', 'bb_now', 'bb_now_at',
  'bb_chg', 'bb_drn', 'st_rest', 'st_low', 'st_med', 'st_high', 'bb_tl', 'gm_dev_at', 'hrv_7d_status'];
const GM_TXT_ = ['sleep_from', 'sleep_to', 'hrv_status', 'hrv_7d_status', 'bb_now_at', 'bb_tl', 'gm_dev_at'];   // เก็บเป็นข้อความ ไม่แปลงเป็นเลข

// สคริปต์ขอ token ที่เก็บไว้ (ล็อกอินซ้ำทุกวันจาก GitHub อาจโดน Garmin บล็อก)
function garminTokens() {
  return PropertiesService.getScriptProperties().getProperty('GARMIN_TOKENS') || '';
}

// p = { days: [{date, steps, sleep_min, ...}], acts: [{start, end, type}], tokens: 'JSON' }
function importGarmin(p) {
  p = p || {};
  if (p.tokens && String(p.tokens).charAt(0) === '{') {
    PropertiesService.getScriptProperties().setProperty('GARMIN_TOKENS', String(p.tokens));
  }
  return withLock_(() => {
    const at = today_() + ' ' + nowTime_(), t = today_();
    let nd = 0;
    (p.days || []).forEach(d => {
      let date;
      try { date = isoDate_(d.date); } catch (e) { return; }
      const o = { garmin_at: at };
      GM_FIELDS_.forEach(k => {
        const v = d[k];
        if (v === undefined || v === null || v === '') return;
        if (k === 'bb_tl' && !/^v1;[0-9a,;]*$/.test(String(v))) return;   // รับเฉพาะรูปแบบที่แอปอ่านได้ (ช่องนี้แอปวาดกราฟ)
        o[k] = GM_TXT_.indexOf(k) >= 0 ? String(v).slice(0, 4000) : Number(v);
      });
      if (Object.keys(o).length < 2) return;
      if (!o.hrv_7d_status && o.hrv_status) o.hrv_7d_status = o.hrv_status;   // hrvSummary.status = สถานะ 7 วันอยู่แล้ว
      // ก้าว/แบตตอนนี้ = ค่า ณ เวลาที่นาฬิกาส่งขึ้น Garmin ล่าสุด (gm_dev_at) ไม่ใช่เวลากดซิงก์
      const dev = /^\d{2}:\d{2}$/.test(o.gm_dev_at || '') ? o.gm_dev_at : '';
      if (o.steps !== undefined) o.steps_at = date === t ? (dev || nowTime_()) : '';
      if (dev && o.bb_now !== undefined) o.bb_now_at = dev;
      dailyPut_(date, o);
      nd++;
    });
    // ออกกำลังจากนาฬิกา → ใช้ทางเดียวกับ Apple Health (รหัส H+เวลาเริ่ม จึงไม่ลงซ้ำกับที่ทางลัดส่งมา)
    // ส่ง avg_hr / dist_m แนบไปด้วย (เฉพาะคาร์ดิโอ/เดิน/วิ่ง importWorkouts_ จะใส่ใน note)
    const acts = (p.acts || []).filter(a => a && a.start && a.end).map(a => ({
      line: 'o ' + a.start + ' ' + a.end + ' ' + (a.type || ''),
      avg_hr: a.avg_hr, dist_m: a.dist_m
    }));
    const no = acts.length ? importWorkouts_(acts) : { added: 0 };
    try {
      upsert_(SH_.SET, { key: 'gm_last', value: JSON.stringify({ at: at, days: nd, acts: acts.length, added: no.added,
        fields: (p.days || []).length ? Object.keys(p.days[p.days.length - 1]).filter(k => GM_FIELDS_.indexOf(k) >= 0) : [] }) });
    } catch (e) {}
    return { ok: true, days: nd, acts: acts.length, added: no.added };
  });
}

// ===== ปุ่ม "↻ ซิงก์" ในแอป: สั่ง GitHub Actions (garmin-sync.yml) รันทันที ดึงวันนี้ทุกค่าพร้อมกัน =====
// token GitHub แบบ fine-grained (เฉพาะ repo lod-poong · Actions: Read and write) เก็บใน Script Properties GH_TOKEN
// ตั้งด้วย setGhToken (Lead-Claude เรียกผ่าน API ด้วยรหัสแอป · ไม่เก็บใน repo) · กดซ้ำได้ทุก 5 นาที กัน Garmin บล็อก (429)
function setGhToken(t) {
  t = String(t || '').trim();
  if (t && !/^(github_pat_|ghp_)[A-Za-z0-9_]{20,}$/.test(t)) throw new Error('รูปแบบ token GitHub ไม่ถูกต้อง');
  const p = PropertiesService.getScriptProperties();
  if (t) p.setProperty('GH_TOKEN', t); else p.deleteProperty('GH_TOKEN');
  return { ok: true, set: !!t };
}
function garminSyncNow() {
  const p = PropertiesService.getScriptProperties(), tok = p.getProperty('GH_TOKEN');
  if (!tok) throw new Error('ปุ่มซิงก์ยังไม่พร้อม (ยังไม่ได้ตั้ง token GitHub) · รอบอัตโนมัติ 07:17 · 12:17 · 16:47 ยังทำงาน');
  const since = (settings_().gm_last || {}).at || '';
  const last = Number(p.getProperty('GH_SYNC_AT') || 0), gap = 5 * 60000;
  if (Date.now() - last < gap) return { started: false, wait: Math.ceil((gap - (Date.now() - last)) / 60000), since: since };
  const r = UrlFetchApp.fetch('https://api.github.com/repos/beethayu/lod-poong/actions/workflows/garmin-sync.yml/dispatches', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { Authorization: 'Bearer ' + tok, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
    payload: JSON.stringify({ ref: 'main', inputs: { days: '1' } })
  });
  const code = r.getResponseCode();
  if (code !== 204) throw new Error('สั่งซิงก์ไม่สำเร็จ (GitHub ' + code + (code === 401 || code === 403 ? ' · token หมดอายุหรือสิทธิ์ไม่พอ' : '') + ')');
  p.setProperty('GH_SYNC_AT', String(Date.now()));
  return { started: true, since: since };
}
