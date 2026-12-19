// Smoke test ก่อน push · วิธีรัน: HANDOFF.md ข้อ 2
// ไม่ต้องมีเซิร์ฟเวอร์ และไม่แตะชีตจริง: ไฟล์เสิร์ฟจากโฟลเดอร์ repo, API จำลอง
// ออกเน็ตจริงเฉพาะ Google Fonts (ความสูง .bnav ขึ้นกับฟอนต์) คำขออื่นถูกดักทั้งหมด
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const ORIGIN = 'https://lodpoong.test';
const TODAY = '2026-12-15';
const MIN_TAP = 40;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };

test.use({
  viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3,
  timezoneId: 'Asia/Bangkok', locale: 'th-TH', serviceWorkers: 'block'
});

const dayBack = n => new Date(Date.parse(TODAY + 'T00:00:00Z') - n * 864e5).toISOString().slice(0, 10);
const SETTINGS = { height: 177, sex: 'male', birth: '1986-01-01', activity: 1.2, rate: 2, macro_auto: true, macro_split: 'bal', goal_weight: 90 };

// น้ำหนัก: 3 ครั้งช่วงต้น (20–18 วันก่อน) + 3 ครั้งล่าสุด · อาหาร: 2 มื้อ x 1,000 แคล ย้อนหลัง 12 วัน
function makeLog(lateWeight = 99, foodDays = 12) {
  const log = [];
  const weigh = (ago, w) => log.push({ log_id: 'W' + ago, date: dayBack(ago), time: '07:00', kind: 'weight', weight: w, fat_pct: 30 });
  [20, 19, 18].forEach(a => weigh(a, 100));
  [2, 1, 0].forEach(a => weigh(a, lateWeight));
  for (let i = 1; i <= foodDays; i++) {
    [['breakfast', '08:00'], ['dinner', '18:00']].forEach(([meal, time]) => log.push({ log_id: meal + i, date: dayBack(i), time, kind: 'food', meal, name: 'ข้าว', kcal: 1000, protein: 60, carb: 100, fat: 30 }));
  }
  return log;
}
const makeData = () => ({
  today: TODAY, settings: { ...SETTINGS }, log: makeLog(),
  daily: [{ date: dayBack(1), steps: 8000, sleep_min: 420 }],
  chat: [{ role: 'user', at: TODAY + ' 09:00', text: 'สวัสดี' }, { role: 'model', at: TODAY + ' 09:00', text: 'สวัสดีครับ' }]
});

// เปิดแอปพร้อมข้อมูลจำลอง คืนรายการปัญหาที่เจอ (ว่าง = ผ่าน)
// saves = อาร์เรย์เก็บค่าที่ส่ง saveSettings (ใส่เฉพาะเทสต์ที่อนุญาตให้บันทึก)
async function openApp(page, { noFonts = false, saves = null, calls = null, catalog = null, catalogFail = false, coachReply = null, search = '' } = {}) {
  const problems = [];
  page.on('pageerror', e => problems.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') problems.push('console.error: ' + m.text()); });
  page.on('dialog', d => { problems.push('dialog: ' + d.message()); d.dismiss(); });
  const data = makeData();

  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin === ORIGIN) {
      const file = path.join(ROOT, url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname));
      if (!fs.existsSync(file)) { problems.push('missing file: ' + url.pathname); return route.fulfill({ status: 404, body: '' }); }
      return route.fulfill({ body: fs.readFileSync(file), contentType: TYPES[path.extname(file)] || 'application/octet-stream' });
    }
    if (url.hostname === 'script.google.com') {
      const { fn, args } = JSON.parse(route.request().postData() || '{}');
      if (fn === 'saveSettings' && saves) { saves.push(args[0]); return route.fulfill({ json: { ok: true, result: { ok: true } }, headers: { 'access-control-allow-origin': '*' } }); }
      if (calls && (fn === 'saveLog' || fn === 'deleteLog')) { calls.push({ fn, args }); return route.fulfill({ json: { ok: true, result: {} }, headers: { 'access-control-allow-origin': '*' } }); }
      // อนุญาตเฉพาะคำขออ่าน · คำขอบันทึก/อื่น ๆ = ไม่ผ่าน
      if (fn === 'coachSend' && coachReply) return route.fulfill({ json: { ok: true, result: coachReply }, headers: { 'access-control-allow-origin': '*' } });
      if (fn === 'getFoodCatalog' && catalogFail) return route.fulfill({ json: { ok: false, error: 'ฐานอาหารล่ม' }, headers: { 'access-control-allow-origin': '*' } });
      const reads = { getAll: data, pushInfo: { on: false }, tgInfo: { on: false }, getTip: { text: '' }, getFoodCatalog: catalog || { refs: [], prods: [], units: [] } };
      if (!(fn in reads)) problems.push('unexpected API call: ' + fn);
      return route.fulfill({ json: { ok: true, result: reads[fn] || {} }, headers: { 'access-control-allow-origin': '*' } });
    }
    if (!noFonts && (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com')) {
      const res = await route.fetch().catch(() => null);
      if (res) return route.fulfill({ response: res });
    }
    return route.fulfill({ body: '', contentType: 'text/css' });
  });
  await page.clock.setFixedTime(new Date(TODAY + 'T12:00:00+07:00'));
  await page.addInitScript(d => {
    localStorage.setItem('lp_key', 'test-key-000000');
    localStorage.setItem('lp_profile', 'p1');
    localStorage.setItem('lp_data', JSON.stringify(d));
  }, data);

  const loaded = page.waitForResponse(r => r.url().includes('script.google.com'));
  await page.goto(ORIGIN + '/' + search);
  await loaded;
  await page.waitForFunction(() => apiLive === 0 && QUOTES && D);
  return problems;
}

const tab = (page, t) => page.locator(`.bnav button[data-t="${t}"]`).click();

// ปุ่มหลักที่มองเห็นต้องแตะได้ไม่ต่ำกว่า MIN_TAP
const smallButtons = page => page.$$eval('.bnav button, .compose .cbtn, .btn:not(.sm), .qcard-ft .qibtn', (els, min) => els
  .map(el => ({ el, r: el.getBoundingClientRect() }))
  .filter(({ r }) => r.width > 0 && r.height > 0)
  .filter(({ r }) => r.width < min - 0.5 || r.height < min - 0.5)
  .map(({ el, r }) => `${el.className || el.tagName} "${el.textContent.trim().slice(0, 20)}" ${Math.round(r.width)}x${Math.round(r.height)}`), MIN_TAP);

async function checkScreen(page, name) {
  await expect(page.locator('#app .hd').first(), name).toBeVisible();
  await expect(page.locator('#app'), name).not.toContainText('แสดงหน้านี้ไม่สำเร็จ');   // render() กลืน error ไว้เป็นข้อความนี้
  expect(await smallButtons(page), 'ปุ่มเล็กเกินในหน้า ' + name).toEqual([]);
}

test.describe('หน้าจอ iPhone 390x844', () => {
  test('โหลดและสลับครบ 5 แท็บ + ตั้งค่า โดยไม่มี error', async ({ page }) => {
    const problems = await openApp(page);
    await checkScreen(page, 'today (ตอนโหลด)');
    for (const t of ['diary', 'coach', 'train', 'sum', 'today']) {
      await tab(page, t);
      await expect(page.locator('.bnav button.on')).toHaveAttribute('data-t', t);
      await checkScreen(page, t);
    }
    await page.locator(`#app [onclick="go('set')"]`).first().click();
    expect(await page.evaluate(() => tab)).toBe('set');
    await checkScreen(page, 'set');
    expect(problems).toEqual([]);
  });

  test('แท็บโค้ช: ช่องพิมพ์ .compose ติดแถบ .bnav', async ({ page }) => {
    const problems = await openApp(page);
    await tab(page, 'coach');
    await expect(page.locator('#compose')).toBeVisible();
    await expect.poll(() => page.evaluate(async () => (await document.fonts.load('12px "IBM Plex Sans Thai"', 'โค้ช')).length),
      { message: 'โหลดฟอนต์ IBM Plex Sans Thai ไม่ได้ (เทสต์นี้ต้องต่อเน็ต)' }).toBeGreaterThan(0);
    const compose = await page.locator('#compose').boundingBox();
    const nav = await page.locator('#bnav').boundingBox();
    const gap = nav.y - (compose.y + compose.height);   // บวก = ช่องโหว่ · ลบ = ทับกัน
    expect(gap, 'ช่องว่าง compose→bnav (px)').toBeLessThanOrEqual(1);
    expect(gap, 'compose ทับ bnav (px)').toBeGreaterThanOrEqual(-2);
    expect(problems).toEqual([]);
  });

  test('แท็บโค้ช: .compose ติด .bnav แม้ฟอนต์โหลดไม่ได้', async ({ page }) => {
    const problems = await openApp(page, { noFonts: true });
    await tab(page, 'coach');
    await expect(page.locator('#compose')).toBeVisible();
    const compose = await page.locator('#compose').boundingBox();
    const nav = await page.locator('#bnav').boundingBox();
    const gap = nav.y - (compose.y + compose.height);
    expect(gap, 'ช่องว่าง compose→bnav (px) ตอนไม่มีฟอนต์').toBeLessThanOrEqual(1);
    expect(gap, 'compose ทับ bnav (px) ตอนไม่มีฟอนต์').toBeGreaterThanOrEqual(-2);
    expect(problems).toEqual([]);
  });

  test('หน้าสรุป: .qcard ไม่มี margin-top ติดลบ และไม่ทับการ์ดข้างบน', async ({ page }) => {
    const problems = await openApp(page);
    await tab(page, 'sum');
    const card = page.locator('#app .qcard');
    await expect(card).toBeVisible();
    await expect(card.locator('.qth')).not.toHaveText('คำคมวันนี้');   // โหลด quotes.json แล้วจริง
    const r = await card.evaluate(el => ({
      marginTop: parseFloat(getComputedStyle(el).marginTop),
      gap: el.getBoundingClientRect().top - el.previousElementSibling.getBoundingClientRect().bottom
    }));
    expect(r.marginTop).toBeGreaterThanOrEqual(0);
    expect(r.gap).toBeGreaterThanOrEqual(-0.5);
    expect(problems).toEqual([]);
  });
});

test.describe('คู่มือ 50 สัปดาห์', () => {
  test('หน้าแรกไม่โหลด guides.js · เปิดคู่มือได้ครบ 4 หมวด · ติ๊กแล้วบันทึก guide_chk', async ({ page }) => {
    const loadedFiles = [], saves = [];
    page.on('request', r => loadedFiles.push(new URL(r.url()).pathname));
    const problems = await openApp(page, { saves });
    expect(loadedFiles.filter(p => /guides\.js/.test(p))).toEqual([]);
    await tab(page, 'sum');
    await page.getByRole('button', { name: /คู่มือ 50 สัปดาห์/ }).click();
    await expect(page.locator('#app .g-tab')).toHaveCount(4);
    await expect(page.locator('.bnav button.on')).toHaveAttribute('data-t', 'sum');
    expect(loadedFiles).toEqual(expect.arrayContaining(['/js/guides.js', '/guides.json']));
    await expect(page.getByRole('link', { name: /Google Doc/ })).toHaveAttribute('href', /docs\.google\.com\/document\//);   // ลิงก์แผนเต็มค่าเริ่มต้น
    for (const id of ['eat', 'clock', 'lift', 'run']) {
      await page.locator(`.g-tab[data-sec="${id}"]`).click();
      expect(await page.locator('#app .g-chk').count(), id).toBeGreaterThan(0);
      await checkScreen(page, 'guide ' + id);
      expect(await page.evaluate(() => { const a = document.getElementById('app'); return a.scrollWidth - a.clientWidth; }), 'ล้นจอด้านข้าง ' + id).toBeLessThanOrEqual(0);
    }
    await expect(page.locator('#app')).toContainText('เฉลี่ย 14 วัน 99 กก.');   // ด่านวิ่ง: เกณฑ์ 100 กก.
    await expect(page.locator('#app')).toContainText('ผ่านด่านแล้ว');
    await expect(page.locator('#app')).toContainText('เกณฑ์ 100');
    await expect(page.locator('.g-chk[data-id^="gate_"]')).toHaveCount(5);
    const item = page.locator('.g-chk[data-id="run_5k"]');
    await item.click();
    await expect(item).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(() => saves).toEqual([{ guide_chk: { run_5k: true } }]);
    await expect(page.locator('.g-tab[data-sec="run"] text')).toHaveText('13%');   // 1 จาก 8 ข้อ
    await page.evaluate(() => { D.settings.guide_doc_url = 'https://docs.google.com/document/d/test'; render(); });
    await expect(page.getByRole('link', { name: /Google Doc/ })).toBeVisible();
    expect(problems).toEqual([]);
  });
});

test.describe('คู่มือ: พับ/กางการ์ด', () => {
  test('ค่าเริ่มต้น · กดกาง · ติ๊กครบไม่พับทันที · สลับแท็บแล้วพับ · กาง/พับทั้งหมด', async ({ page }) => {
    const saves = [];
    const problems = await openApp(page, { saves });
    await tab(page, 'sum');
    await page.getByRole('button', { name: /คู่มือ 50 สัปดาห์/ }).click();
    const heads = page.locator('#app .g-tog');
    const openHeads = page.locator('#app .g-tog[aria-expanded="true"]');
    const go = id => page.locator(`.g-tab[data-sec="${id}"]`).click();

    await expect(page.locator('#app .g-tab')).toHaveCount(4);
    // ตาราง/รายการพับไว้ · กดแล้วกาง · ตารางข้อความยาวเป็นการ์ดแถว
    await expect(page.locator('#app .g-tbl, #app .g-scard')).toHaveCount(0);
    for (const h of await heads.filter({ hasText: 'แถว' }).all()) await h.click();
    expect(await page.locator('#app .g-scard').count()).toBeGreaterThan(0);
    for (const h of await heads.all()) expect((await h.boundingBox()).height).toBeGreaterThanOrEqual(44);

    // แท็บตามเวลา: เช็กลิสต์กางใบเดียว
    await go('clock');
    await expect(page.locator('#app .g-chk')).toHaveCount(3);

    // ติ๊กครบทั้งใบ: ยังกางอยู่จนกว่าจะสลับแท็บ แล้วใบถัดไปกางแทน
    const first = await page.locator('#app .g-chk').evaluateAll(els => els.map(e => e.dataset.id));
    for (const id of first) await page.locator(`.g-chk[data-id="${id}"]`).click();
    await expect(page.locator('#app .g-done')).toHaveCount(1);
    await expect(page.locator(`.g-chk[data-id="${first[0]}"]`)).toBeVisible();
    await expect.poll(() => saves.length).toBe(first.length);
    await go('eat');
    await go('clock');
    await expect(page.locator(`.g-chk[data-id="${first[0]}"]`)).toHaveCount(0);
    await expect(page.locator('#app .g-chk')).toHaveCount(3);
    await heads.filter({ hasText: 'ครบแล้ว' }).click();
    await expect(page.locator(`.g-chk[data-id="${first[0]}"]`)).toHaveAttribute('aria-pressed', 'true');

    await page.getByRole('button', { name: 'กางทั้งหมด' }).click();
    await expect(openHeads).toHaveCount(await heads.count());
    expect(await page.evaluate(() => { const a = document.getElementById('app'); return a.scrollWidth - a.clientWidth; })).toBeLessThanOrEqual(0);
    await page.getByRole('button', { name: 'พับทั้งหมด' }).click();
    await expect(openHeads).toHaveCount(0);
    expect(problems).toEqual([]);
  });
});

test.describe('สูตรคำนวณ', () => {
  let problems = [];
  test.beforeEach(async ({ page }) => { problems = await openApp(page); });
  test.afterEach(() => expect(problems).toEqual([]));

  // ตั้ง D ใหม่แล้วเรียก calcTarget ด้วยน้ำหนัก 100 กก. ไขมัน 30% (มวลไร้ไขมัน 70 · BMR 1,882)
  const target = (page, settings = {}, steps = 8000, profile = 'p1') => page.evaluate(([s, daily, p]) => {
    localStorage.setItem('lp_profile', p);
    D.settings = s; D.daily = daily;
    return calcTarget(D.settings, { weight: 100, fat_pct: 30 });
  }, [{ ...SETTINGS, ...settings }, [{ date: dayBack(1), steps }], profile]);

  test('calcTarget: ปิด Calorie Cycling + tdee_adj', async ({ page }) => {
    expect(await target(page)).toMatchObject({ bmr: 1882, tdee: 2258, kcal: 1750, protein: 140, fat: 58, carb: 167, floor: 1690, low: false, deficit: 508, days: 151, cycling: null });
    expect(await target(page, { tdee_adj: -200 })).toMatchObject({ tdee: 2058, kcal: 1550, protein: 140, fat: 52, carb: 131, floor: 1540 });
    expect(await target(page, { tdee_adj: 150 })).toMatchObject({ tdee: 2408, kcal: 1900 });
    expect(await target(page, { rate: 4 })).toMatchObject({ kcal: 1690, low: true });
    expect(await target(page, { macro_auto: false, kcal: 1900, protein: 150, carb: 180, fat: 60 })).toMatchObject({ kcal: 1900, protein: 150, carb: 180, fat: 60, base: 1750 });
  });

  test('calcTarget: เปิด Calorie Cycling + tdee_adj', async ({ page }) => {
    const on = { cal_cycling: true };
    expect(await target(page, on, 6999)).toMatchObject({ kcal: 1750, cycling: { key: 'light' } });
    expect(await target(page, on, 7000)).toMatchObject({ kcal: 1950, cycling: { key: 'mod' } });
    expect(await target(page, on, 12000)).toMatchObject({ kcal: 1950, cycling: { key: 'mod' } });
    expect(await target(page, on, 12001)).toMatchObject({ kcal: 2150, base: 1750, protein: 140, fat: 72, carb: 236, cycling: { key: 'heavy' } });
    expect(await target(page, { ...on, tdee_adj: -200 }, 8000)).toMatchObject({ kcal: 1750, base: 1550, protein: 140 });
    expect(await target(page, { ...on, cyc_ovr: { date: TODAY, level: 'heavy' } }, 1000)).toMatchObject({ kcal: 2150, cycling: { manual: true, auto: 'light' } });
    expect(await target(page, { ...on, cyc_ovr: { date: dayBack(1), level: 'heavy' } }, 1000)).toMatchObject({ kcal: 1750, cycling: { manual: false } });
    expect(await target(page, on, 13000, 'p2')).toMatchObject({ kcal: 1750, cycling: null });   // cycling เฉพาะ p1
  });

  test('bodyAvg: เป้าแคลใช้ค่าเฉลี่ย 14 วัน และหน้าเว็บ = GAS', async ({ page }) => {
    // ดึง bodyAvg_ + ตัวช่วยจาก gas/Code.gs มารันใน Node เทียบกับหน้าเว็บ
    const gs = fs.readFileSync(path.join(ROOT, 'gas', 'Code.gs'), 'utf8');
    const fnSrc = name => { const i = gs.indexOf('function ' + name + '('); let j = gs.indexOf('{', i), d = 0;
      for (let k = j; k < gs.length; k++) { if (gs[k] === '{') d++; else if (gs[k] === '}' && --d === 0) return gs.slice(i, k + 1); } };
    const gasAvg = new Function(['numStr_', 'num_', 'fatCarry_', 'bodyAvg_'].map(fnSrc).join('\n') + '\nconst BODY_AVG_DAYS_ = 14;\nreturn bodyAvg_;')();
    // 20 วัน น้ำหนักลงวันละ 0.2 · วัด % ไขมันวันเว้นวัน · วันล่าสุดตาชั่งเพี้ยน (ไขมัน 25%)
    const log = Array.from({ length: 20 }, (_, i) => ({ kind: 'weight', date: dayBack(19 - i), time: '07:00', weight: 110 - i * 0.2, fat_pct: i % 2 ? '' : 32 - i * 0.05 }));
    log[19].fat_pct = 25;
    const web = await page.evaluate(l => bodyAvg(l), log);
    const gas = gasAvg(log);
    expect(web).toEqual(gas);
    expect(web.n).toBe(14);
    expect(web.weight).toBeCloseTo(log.slice(6).reduce((a, x) => a + x.weight, 0) / 14, 1);
    expect(web.fat_pct).toBeGreaterThan(30);   // วันเดียวที่เพี้ยนไม่ลากค่าเฉลี่ยลงไปที่ 25%
    // ค่าเริ่มต้นใหม่: ไม่คืนแคล · ไม่ตั้งระดับกิจกรรม = เดินบ้าง 1.375
    expect(await page.evaluate(() => exEatback({}))).toBe(0);
    expect(await target(page, { activity: '' })).toMatchObject({ tdee: Math.round(1882 * 1.375) });
  });

  // GAS: ดึง trainZone2_ + ageOf_ มารันใน Node เทียบกับหน้าเว็บ
  const gasZone = () => {
    const src = ['Coach.gs', 'Code.gs'].map(f => fs.readFileSync(path.join(ROOT, 'gas', f), 'utf8')).join('\n');
    const fn = name => { const i = src.indexOf('function ' + name + '('); let d = 0;
      for (let k = src.indexOf('{', i); k < src.length; k++) { if (src[k] === '{') d++; else if (src[k] === '}' && --d === 0) return src.slice(i, k + 1); } };
    return new Function('today_', 'addDays_', ['numStr_', 'num_', 'ageOf_', 'trainZone2_'].map(fn).join('\n') + '\nreturn trainZone2_;')(() => TODAY, (iso, k) => new Date(Date.parse(iso + 'T00:00:00Z') + k * 864e5).toISOString().slice(0, 10));   // addDays_ ของจริงใช้ Utilities ของ GAS
  };
  const rhrDays = (rhr, n = 14, sleep = 420) => Array.from({ length: n }, (_, i) => ({ date: dayBack(i + 3), rhr, sleep_min: sleep }));

  test('trainZone2: Karvonen HRR และหน้าเว็บ = GAS', async ({ page }) => {
    const gas = gasZone();
    const both = async (s, daily) => {
      const web = await page.evaluate(([x, d]) => { D.settings = x; D.daily = d; return trainZone2(); }, [s, daily]);
      expect(gas(s, Object.fromEntries(daily.map(x => [x.date, x])), TODAY)).toEqual(web);
      return web;
    };
    const age34 = { birth: '1992-01-01' }, want = { lo: 111, hi: 134, bikeLo: 105, bikeHi: 128, rhr: 63, hrmax: 184 };
    expect(await both(age34, rhrDays(63))).toEqual({ ...want, dyn: true });
    expect(await both({}, [])).toEqual({ ...want, dyn: false });   // ไม่มีอายุ/RHR = ค่าเดียวกัน
    expect(await both(age34, rhrDays(55, 3))).toMatchObject({ rhr: 63 });   // ข้อมูลไม่ครบ 4 วัน
    expect(await both(age34, rhrDays(55, 14, 0))).toMatchObject({ rhr: 63 });   // ไม่ใส่นอน = ไม่นับ
    expect(await both(age34, rhrDays(55, 4))).toMatchObject({ rhr: 55, lo: 107, hi: 131 });
    const mixed = rhrDays(60, 4).map((x, i) => ({ ...x, rhr: 60 + i }));   // มัธยฐาน .5
    await both(age34, mixed);
    await both({ age: 50 }, rhrDays(70));
  });

  test('ปั่นหนัก: เฟส 1–2 เป็นปุ่มล็อกกดไม่ได้ เฟส 3 กดได้', async ({ page }) => {
    await tab(page, 'train');
    const hard = page.locator('#app button', { hasText: 'ปั่นสลับจังหวะ 25 น.' });
    for (const ph of [1, 2]) {
      await page.evaluate(p => { D.settings.train_phase = p; render(); }, ph);
      await expect(hard).toBeDisabled();
      await expect(hard).toContainText('ปลดล็อกเฟส 3');
    }
    await page.evaluate(() => { D.settings.train_phase = 3; render(); });
    await expect(hard).toBeEnabled();
    await expect(hard).not.toContainText('ปลดล็อก');
  });

  test('templatePlan: <= 3 วัน = A/B Hip-Biased วันละ 5 ท่า', async ({ page }) => {
    const r = await page.evaluate(() => {
      Object.assign(D.settings, { equip: ['db', 'bench', 'bar', 'sand'], train_days: [1, 3, 5], base: {} });
      const ids = () => templatePlan().days.map(d => d.items.map(i => i.id));
      const normal = ids(), carry = itemOf('suitcase');
      D.settings.base = { knee: 1 };
      const sore = ids();
      D.settings.train_days = [1, 2, 4, 5];
      return { normal, sore, carry, four: ids().length, eq: myEq(), pics: ['sand_box_squat', 'suitcase'].every(id => !!FLAT[id]) };
    });
    expect(r.eq).toEqual(expect.arrayContaining(['db', 'bench', 'bar', 'sand']));
    expect(r.normal.map(d => d.length)).toEqual([5, 5]);
    expect(r.normal[0]).toContain('sand_box_squat');
    expect(r.normal[1]).toContain('suitcase');
    expect(r.sore[1][0]).toBe('box_squat');   // เข่าเจ็บ: ไม่ลันจ์
    expect(r.carry).toMatchObject({ lo: 30, hi: 45 });
    expect(r.four).toBe(4);
    expect(r.pics).toBe(true);
  });

  test('p1WeekPlan: วันเวทตรงกับ nextDayIdx() ของแผนจริง', async ({ page }) => {
    const r = await page.evaluate(() => {
      D.settings.train_phase = 1;
      D.settings.plan = { days: [{ name: 'Day A', items: [{ id: 'a1', name: 'ท่า1' }, { id: 'a2', name: 'ท่า2' }] }, { name: 'Day B', items: [{ id: 'b1', name: 'ท่า3' }] }] };
      D.sets = [{ day_idx: 0, created_at: '2026-12-10 08:00' }];
      return { idx: nextDayIdx(), mon: p1WeekPlan('2026-12-14', null) };
    });
    expect(r.idx).toBe(1);
    expect(r.mon).toMatchObject({ title: 'เวท: Day B', sub: 'ท่า3' });
  });

  test('recoveryToday: นอนน้อย/แบตต่ำแต่ RHR ปกติ ไม่เป็น green', async ({ page }) => {
    const r = await page.evaluate(([td]) => {
      D.daily = Array.from({ length: 10 }, (_, i) => ({ date: addDays(td, -i - 1), rhr: 60, sleep_min: 420 }))
        .concat([{ date: td, rhr: 60, sleep_min: 300, garmin_at: td + ' 07:00', bb_wake: 20 }]);
      return { rec: recoveryToday(td), rd: readiness(td) };
    }, [TODAY]);
    expect(r.rd).not.toBeNull();
    expect(r.rec.level).not.toBe('green');
  });

  test('phaseSuggest: เฉลี่ย 14 วัน ≤100 + ติ๊ก 3/5 = to 2, gateDone 3', async ({ page }) => {
    const sg = await page.evaluate(() => {
      D.settings.train_phase = 1;
      D.settings.guide_chk = { gate_walk: true, gate_calf: true, gate_box: true };
      D.log = [{ kind: 'weight', date: addDays(todayIso(), -1), time: '07:00', weight: 99 }, { kind: 'weight', date: todayIso(), time: '07:00', weight: 99 }];
      return phaseSuggest();
    });
    expect(sg).toMatchObject({ to: 2, gateDone: 3, gateTotal: 5 });
  });

  test('ปุ่มคู่มือจากแท็บฝึก เปิดแท็บ run และ ‹ กลับแท็บฝึก', async ({ page }) => {
    await tab(page, 'train');
    await page.locator('#app button[onclick*="openGuide(\'run\')"]').first().click();
    await expect(page.locator('.g-tab.on')).toHaveAttribute('data-sec', 'run');
    await page.locator('button[aria-label="กลับ"]').click();
    expect(await page.evaluate(() => tab)).toBe('train');
  });

  test('bikeHrMet', async ({ page }) => {
    const met = (name, hr, s = { birth: '1986-01-01' }) => page.evaluate(([n, h, x]) => { D.settings = x; const r = bikeHrMet(n, h); return r && r.met; }, [name, hr, s]);
    const bike = 'ปั่นอยู่กับที่';
    expect(await met(bike, 107)).toBe(4);
    expect(await met(bike, 108)).toBe(6);    // 60% ของ HRmax 180
    expect(await met(bike, 135)).toBe(6);    // 75%
    expect(await met(bike, 136)).toBe(8.5);
    expect(await met('เดินเร็ว', 120)).toBeNull();
    expect(await met(bike, 0)).toBeNull();
    expect(await met(bike, 120, {})).toBeNull();   // ไม่รู้อายุ
  });

  test('stallCheck', async ({ page }) => {
    const check = log => page.evaluate(([l, s]) => { D.settings = s; D.log = l; return stallCheck({ tdee: 2258, kcal: 1750 }); }, [log, SETTINGS]);
    // ลด 1 กก. ใน 18 วัน กินเฉลี่ย 2,000 → เผาจริง 2,000 + 7,700/18 = 2,430
    expect(await check(makeLog(99))).toMatchObject({ ok: true, span: 18, intake: 2000, loss: 1, real: 2430, diff: 172, stall: false, cover: 12 });
    expect(await check(makeLog(99.9))).toMatchObject({ ok: true, stall: true });
    expect(await check(makeLog(99, 9))).toEqual({ ok: false, need: { e: 3, l: 3, k: 9 } });
    // วันที่จดมื้อเดียวไม่นับ
    const oneMeal = makeLog(99, 10).filter(l => l.log_id !== 'dinner1');
    expect(await check(oneMeal)).toEqual({ ok: false, need: { e: 3, l: 3, k: 9 } });
  });

  test('planWeek: ไม่ตั้งคืน null · ย้อน 14 วัน = 3 · ย้อน 400 วัน cap 50', async ({ page }) => {
    const wk = ps => page.evaluate(v => { D.settings = v ? { plan_start: v } : {}; return planWeek(); }, ps);
    expect(await wk('')).toBeNull();
    expect(await wk(dayBack(14))).toBe(3);
    expect(await wk(dayBack(400))).toBe(50);
  });

  test('trainPhaseCard: เฟส 1 ถึงเกณฑ์ ≤100 + ด่าน 3/5 → ปุ่ม openGuide(run) เดียว', async ({ page }) => {
    const html = await page.evaluate(ps => {
      D.settings = { train_phase: 1, plan_start: ps, guide_chk: { gate_walk: true, gate_calf: true, gate_box: true } };
      D.log = Array.from({ length: 14 }, (_, i) => ({ kind: 'weight', date: addDays(todayIso(), -i), time: '07:00', weight: 99 }));
      return trainPhaseCard();
    }, dayBack(14));
    expect((html.match(/openGuide\('run'\)/g) || []).length).toBe(1);
    expect(html).toContain('เช็กด่านร่างกายในคู่มือ (3/5)');
    expect(html).toContain('สัปดาห์ที่ 3/50');
  });

  test('แก้วันเริ่มแผน: กดแก้ → ย้อน 7 วัน → บันทึก → planWeek เปลี่ยนเป็น 2', async ({ page }) => {
    const saves = [];
    const pr = await openApp(page, { saves });
    await page.evaluate(t => { D.settings.plan_start = t; }, TODAY);
    await tab(page, 'train');
    expect(await page.evaluate(() => planWeek())).toBe(1);
    await page.locator('#app a', { hasText: 'แก้' }).first().click();
    await page.locator('#psDate').fill(dayBack(7));
    await page.locator('#app button', { hasText: 'บันทึก' }).first().click();
    expect(await page.evaluate(() => D.settings.plan_start)).toBe(dayBack(7));
    expect(await page.evaluate(() => planWeek())).toBe(2);
    await expect.poll(() => saves).toEqual([{ plan_start: dayBack(7) }]);
    expect(pr).toEqual([]);
  });

  test('หน่วยจริงในฟอร์มอาหาร: - / + คำนวณจากค่าฐาน · qty และกรัมใน note ตาม · ไม่โชว์กรัมที่ไม่รู้ · ฟิลด์ _ ถูกลบก่อนบันทึก', async ({ page }) => {
    const calls = [];
    const pr = await openApp(page, { calls });
    await page.evaluate(() => {
      F = null; openForm('food', 'lunch');
      Object.assign(F, { name: 'เมนูสมมติ', qty: '2 ฟอง', kcal: 150, protein: 12, carb: 1, fat: 10.4, note: 'ไข่สมมติ 100 ก.' });
      initParts(); render();
    });
    const bar = page.locator('#fScaleBar');
    await expect(bar).toContainText('2 ฟอง');
    await expect(bar).toContainText('≈ 100 ก.');
    await bar.getByLabel('เพิ่มจำนวน').click();
    const snap = () => page.evaluate(() => ({ qty: F.qty, kcal: F.kcal, protein: F.protein, carb: F.carb, fat: F.fat, note: F.note }));
    expect(await snap()).toEqual({ qty: '3 ฟอง', kcal: 225, protein: 18, carb: 1.5, fat: 15.6, note: 'ไข่สมมติ 150 ก.' });
    for (let i = 0; i < 4; i++) await bar.getByLabel('เพิ่มจำนวน').click();
    for (let i = 0; i < 5; i++) await bar.getByLabel('ลดจำนวน').click();
    expect(await snap()).toEqual({ qty: '2 ฟอง', kcal: 150, protein: 12, carb: 1, fat: 10.4, note: 'ไข่สมมติ 100 ก.' });
    await bar.getByRole('button', { name: 'ดูเป็น ก.' }).click();
    await expect(bar).toContainText('100 ก.');
    expect(await page.evaluate(() => F.qty)).toBe('100 ก.');
    await page.evaluate(() => { F = null; openForm('food', 'lunch'); Object.assign(F, { name: 'เมนูสมมติ', qty: '', kcal: 200, protein: 10, carb: 20, fat: 8, note: '' }); initParts(); render(); });
    await expect(bar).toContainText('1 ที่');
    expect(await bar.textContent()).not.toMatch(/≈|ก\./);
    await bar.getByLabel('เพิ่มจำนวน').click();
    expect(await page.evaluate(() => [F.qty, F.kcal, F.note])).toEqual(['1.5 ที่', 300, '']);
    await page.locator('#saveBtn').click();
    await expect.poll(() => calls.length).toBe(1);
    expect(Object.keys(calls[0].args[0]).filter(k => k.startsWith('_'))).toEqual([]);
    expect(pr).toEqual([]);
  });

  test('หน่วยจริงในอาหารแยกส่วนประกอบ: ปรับรายส่วน · s คงรูป "N ก." · บันทึกแล้วไม่มีฟิลด์ _', async ({ page }) => {
    const calls = [];
    const pr = await openApp(page, { calls });
    await page.evaluate(() => {
      F = null; openForm('food', 'lunch');
      Object.assign(F, { name: 'จานสมมติ', qty: '1 จาน', kcal: 150, protein: 6, carb: 18, fat: 4, note: '',
        parts: JSON.stringify([{ n: 'ส่วนหนึ่ง', q: '2 ชิ้น', k: 100, p: 5, c: 10, f: 3, s: '60 ก.' }, { n: 'ส่วนสอง', q: '', k: 50, p: 1, c: 8, f: 1, s: '' }]) });
      initParts(); render();
    });
    const p0 = page.locator('#pq_0'), p1 = page.locator('#pq_1');
    await expect(p0).toContainText('≈ 60 ก.');
    await expect(p1).toContainText('1 ที่');
    expect(await p1.textContent()).not.toMatch(/≈/);
    await p0.getByLabel('เพิ่มจำนวน').click();
    await p1.getByLabel('เพิ่มจำนวน').click();
    const r = await page.evaluate(() => ({ ps: F._parts.map(p => ({ q: p.q, k: p.k, p: p.p, c: p.c, f: p.f, s: p.s })), total: F.kcal }));
    expect(r.ps[0]).toEqual({ q: '3 ชิ้น', k: 150, p: 7.5, c: 15, f: 4.5, s: '90 ก.' });
    expect(r.ps[1]).toEqual({ q: '1.5 ที่', k: 75, p: 1.5, c: 12, f: 1.5, s: '' });
    expect(r.total).toBe(225);
    await p0.getByLabel('ลดจำนวน').click();
    expect(await page.evaluate(() => F._parts[0])).toEqual({ n: 'ส่วนหนึ่ง', q: '2 ชิ้น', k: 100, p: 5, c: 10, f: 3, s: '60 ก.' });
    await page.locator('#saveBtn').click();
    await expect.poll(() => calls.length).toBe(1);
    const o = calls[0].args[0];
    expect(Object.keys(o).filter(k => k.startsWith('_'))).toEqual([]);
    expect(JSON.parse(o.parts).map(p => Object.keys(p).join(''))).toEqual(['nqkpcfs', 'nqkpcfs']);
    expect(pr).toEqual([]);
  });

  test('หน้า pick: กด + → - 1 + → กด + แก้ log_id เดิม → กด - ถึง 0 = deleteLog', async ({ page }) => {
    const calls = [];
    const pr = await openApp(page, { calls });
    await page.evaluate(() => {
      D.log.push({ log_id: 'HX1', date: addDays(todayIso(), -1), time: '12:00', kind: 'food', meal: 'lunch', name: 'เมนูสมมติ', qty: '1 ฟอง', kcal: 80, protein: 6, carb: 1, fat: 5.5, parts: '' });
      openPick('lunch'); P.seg = 'hist'; render();
    });
    await page.locator('#pq').fill('เมนูสมมติ');
    const row = page.locator('.prow').first();
    await row.locator('.plus').click();
    await expect(row.locator('.ps-v')).toHaveText('1');
    await expect.poll(() => calls.length).toBe(1);
    const id = calls[0].args[0].log_id;
    expect(calls[0].fn).toBe('saveLog');
    await row.getByLabel('เพิ่มจำนวน').click();
    await expect(row.locator('.ps-v')).toHaveText('2');
    await expect.poll(() => calls.length).toBe(2);
    expect(calls[1].fn).toBe('saveLog');
    expect(calls[1].args[0]).toMatchObject({ log_id: id, qty: '2 ฟอง', kcal: 160, protein: 12, carb: 2, fat: 11 });
    expect(await page.evaluate(() => D.log.filter(l => l.name === 'เมนูสมมติ').length)).toBe(2);
    await row.getByLabel('ลดจำนวน').click();
    await expect.poll(() => calls.length).toBe(3);
    expect(calls[2].args[0]).toMatchObject({ log_id: id, qty: '1 ฟอง', kcal: 80, protein: 6, fat: 5.5 });
    await row.getByLabel('ลดจำนวน').click();
    await expect.poll(() => calls.length).toBe(4);
    expect(calls[3]).toEqual({ fn: 'deleteLog', args: [id] });
    expect(await page.evaluate(() => D.log.filter(l => l.name === 'เมนูสมมติ').map(l => l.log_id))).toEqual(['HX1']);
    await expect(row.locator('.plus')).toBeVisible();
    expect(pr).toEqual([]);
  });

  // ข้อมูลสมมติล้วน (ไม่ใช่ค่า Thai FCD จริง)
  const FAKE_CAT = {
    refs: [['Z01', 'T', 'ของทดสอบ ก', 'ทดสอบเอ', 123.4, 7.7, 20.5, 3.3, 0],
      ['Z02', 'HOME', 'เมนูบ้านสมมติ', '', 210, 9.5, 30.1, 6.6, 250],
      ['Z03', 'HOME', 'เมนูบ้านไม่มีกรัม', '', 90, 4, 10, 2, 0]],
    prods: [['PZ1', 'ขนมซองสมมติ', 'ยี่ห้อทดสอบ', '0000000000001', 'serving', 30, 150, 2.5, 18, 7.5],
      ['PZ2', 'ผงสมมติ', 'ยี่ห้อทดสอบ', '0000000000002', '100g', 40, 380, 11, 70, 6]],
    units: [['ฟองสมมติ', 55, 'ไข่ทดสอบ']],
  };

  test('calcRefNutr / calcProdNutr: ปัดเศษเท่ากับ applyRef_ / applyProduct_ ของ GAS', async ({ page }) => {
    const rd = f => fs.readFileSync(path.join(ROOT, 'gas', f), 'utf8');
    const src = { 'Code.gs': rd('Code.gs'), 'FoodRef.gs': rd('FoodRef.gs'), 'Products.gs': rd('Products.gs') };
    const fnSrc = (file, name) => { const gs = src[file], i = gs.indexOf('function ' + name + '('); let j = gs.indexOf('{', i), d = 0;
      for (let k = j; k < gs.length; k++) { if (gs[k] === '{') d++; else if (gs[k] === '}' && --d === 0) return gs.slice(i, k + 1); } };
    const body = [['Code.gs', 'numStr_'], ['Code.gs', 'num_'], ['FoodRef.gs', 'refName_'], ['FoodRef.gs', 'applyRef_'], ['Products.gs', 'applyProduct_']].map(a => fnSrc(...a)).join('\n');
    const gas = new Function('byCode', body + '\nconst foodRef_ = () => ({ byCode });\nreturn { applyRef_, applyProduct_ };')(
      { Z01: { code: 'Z01', group: 'T', th: 'ของทดสอบ ก', kcal: 123.4, protein: 7.7, carb: 20.5, fat: 3.3 }, Z09: { code: 'Z09', group: 'T', th: 'ของทดสอบ ข', kcal: 77.7, protein: 0.5, carb: 13.4, fat: 1.1 } });
    await openApp(page);
    for (const [code, g] of [['Z01', 100], ['Z01', 37.5], ['Z01', 1], ['Z09', 63], ['Z09', 250.5], ['Z09', 3000]]) {
      const e = { ref: code, grams: g, name: 'ทดสอบ' }; gas.applyRef_(e);
      const mine = await page.evaluate(([c, gg]) => calcRefNutr(c === 'Z01' ? { kcal: 123.4, protein: 7.7, carb: 20.5, fat: 3.3 } : { kcal: 77.7, protein: 0.5, carb: 13.4, fat: 1.1 }, gg), [code, g]);
      expect(mine, code + ' ' + g).toEqual({ kcal: e.kcal, protein: e.protein, carb: e.carb, fat: e.fat });
    }
    const P1 = { per: 'serving', sg: 30, kcal: 150, protein: 2.5, carb: 18, fat: 7.5 }, P2 = { per: '100g', sg: 40, kcal: 380, protein: 11, carb: 70, fat: 6 };
    for (const [pr, sv, g] of [[P1, 1, 0], [P1, 1.5, 0], [P1, 3, 0], [P2, 1, 0], [P2, 2, 0], [P2, 1, 55], [P2, 1, 123.5]]) {
      const e = { servings: sv, grams: g };
      gas.applyProduct_(e, { per: pr.per, serving_g: pr.sg, kcal: pr.kcal, protein: pr.protein, carb: pr.carb, fat: pr.fat });
      const mine = await page.evaluate(([a, b, c]) => calcProdNutr(a, b, c), [pr, sv, g]);
      expect(mine, JSON.stringify([pr.per, sv, g])).toEqual({ kcal: e.kcal, protein: e.protein, carb: e.carb, fat: e.fat });
    }
  });

  test('pick ค้นฐานอาหาร: ประวัติ · ของซอง + · เมนูบ้านมีกรัม + · FoodRef ไม่มี + เปิดฟอร์ม 100 ก.', async ({ page }) => {
    const calls = [];
    const pr = await openApp(page, { calls, catalog: FAKE_CAT });
    await page.evaluate(() => {
      D.log.push({ log_id: 'HX9', date: addDays(todayIso(), -1), time: '12:00', kind: 'food', meal: 'lunch', name: 'ทดสอบประวัติ', qty: '1 ที่', kcal: 100, protein: 5, carb: 10, fat: 2, parts: '' });
      openPick('lunch'); P.seg = 'hist'; render();
    });
    await page.waitForFunction(() => FOOD_CAT);
    await page.locator('#pq').fill('ทดสอบ');
    await expect(page.locator('.prow', { hasText: 'ทดสอบประวัติ' }).locator('.plus')).toBeVisible();
    const prod = page.locator('.prow', { hasText: 'ขนมซองสมมติ' });
    await expect(prod.locator('.plus')).toBeVisible();
    await prod.locator('.plus').click();
    await expect(prod.locator('.ps-v')).toHaveText('1');
    await expect.poll(() => calls.length).toBe(1);
    expect(calls[0].args[0]).toMatchObject({ name: 'ขนมซองสมมติ (ยี่ห้อทดสอบ)', qty: '1 ที่', kcal: 150, protein: 2.5, carb: 18, fat: 7.5, note: '30 ก.' });
    await prod.getByLabel('เพิ่มจำนวน').click();
    await expect.poll(() => calls.length).toBe(2);
    expect(calls[1].args[0]).toMatchObject({ log_id: calls[0].args[0].log_id, qty: '1.5 ที่', kcal: 225, note: '45 ก.' });
    await page.locator('#pq').fill('เมนูบ้าน');
    const home = page.locator('.prow', { hasText: 'เมนูบ้านสมมติ' });
    await expect(home.locator('.plus')).toBeVisible();
    await expect(page.locator('.prow', { hasText: 'เมนูบ้านไม่มีกรัม' }).locator('.plus')).toHaveCount(0);
    await page.locator('#pq').fill('ของทดสอบ');
    const ref = page.locator('.prow', { hasText: 'ของทดสอบ ก' });
    await expect(ref).toBeVisible();
    await expect(ref.locator('.plus')).toHaveCount(0);
    await ref.locator('.pb').click();
    await expect(page.locator('#f_qty')).toHaveValue('100 ก.');
    await expect(page.locator('#f_kcal')).toHaveValue('123');
    expect(calls.length).toBe(2);
    expect(pr).toEqual([]);
  });

  test('getFoodCatalog ล้มเหลว: หน้า pick ยังค้นจากประวัติและเพิ่มได้', async ({ page }) => {
    const calls = [];
    const pr = await openApp(page, { calls, catalogFail: true });
    await page.evaluate(() => {
      D.log.push({ log_id: 'HX8', date: addDays(todayIso(), -1), time: '12:00', kind: 'food', meal: 'lunch', name: 'เมนูสมมติ', qty: '1 ฟอง', kcal: 80, protein: 6, carb: 1, fat: 5.5, parts: '' });
      openPick('lunch'); P.seg = 'hist'; render();
    });
    await expect(page.locator('#pcat')).toContainText('โหลดฐานอาหารไม่ได้');
    await page.locator('#pq').fill('เมนูสมมติ');
    await page.locator('.prow').first().locator('.plus').click();
    await expect.poll(() => calls.length).toBe(1);
    expect(await page.evaluate(() => FOOD_CAT)).toBeNull();
    expect(pr.filter(x => !/getFoodCatalog|ฐานอาหารล่ม/.test(x))).toEqual([]);
  });

  test('lsSet: พื้นที่เต็ม → ทิ้ง lp_food_cat แล้วเขียน lp_q ได้ · แคชเกิน 300,000 ตัวอักษรอยู่ในหน่วยความจำอย่างเดียว', async ({ page }) => {
    await openApp(page, { catalog: FAKE_CAT });
    const r = await page.evaluate(async () => {
      await loadFoodCatalog(true);
      const stored = localStorage.getItem('lp_food_cat') !== null;
      const orig = Storage.prototype.setItem; let thrown = 0;
      Storage.prototype.setItem = function (k, v) { if (k !== 'lp_food_cat' && localStorage.getItem('lp_food_cat') !== null) { thrown++; throw new Error('QuotaExceededError'); } return orig.call(this, k, v); };
      lsSet('lp_q', '[{"x":1}]');
      Storage.prototype.setItem = orig;
      const afterFull = { cat: localStorage.getItem('lp_food_cat'), q: localStorage.getItem('lp_q'), thrown };
      // แคชใหญ่เกินเพดาน
      FOOD_CAT = null;
      const big = { refs: Array.from({ length: 4000 }, (_, i) => ['B' + i, 'T', 'ของสมมติยาว ' + 'ก'.repeat(60) + i, 'alias' + i, 1, 1, 1, 1, 0]), prods: [], units: [] };
      const f0 = window.fetch;
      window.fetch = async () => ({ ok: true, status: 200, text: async () => JSON.stringify({ ok: true, result: big }), json: async () => ({ ok: true, result: big }) });
      await loadFoodCatalog(true);
      window.fetch = f0;
      return { stored, afterFull, bigLen: JSON.stringify(FOOD_CAT).length, mem: !!FOOD_CAT, ls: localStorage.getItem('lp_food_cat') };
    });
    expect(r.stored).toBe(true);
    expect(r.afterFull).toEqual({ cat: null, q: '[{"x":1}]', thrown: 1 });
    expect(r.bigLen).toBeGreaterThan(300000);
    expect(r.mem).toBe(true);
    expect(r.ls).toBeNull();
  });

  const coachReplyOf = ms => ({ delta: true, logAdd: [], chat: [
    { msg_id: 'MT1', role: 'user', text: 'กินไข่สมมติ', at: TODAY + ' 12:00:00' },
    { msg_id: 'MT1R', role: 'model', text: 'ตอบสมมติแล้ว', at: TODAY + ' 12:00:05', log_ids: '' }], sent: { msg_id: 'MT1', entries: 0, ms } });
  const askCoach = async page => {
    await page.evaluate(() => { D.gemini = 'k'; go('coach'); });
    await page.locator('#cmsg').fill('กินไข่สมมติ');
    await page.evaluate(() => sendChat());
    await expect(page.locator('.mrow.m .bub', { hasText: 'ตอบสมมติแล้ว' })).toBeVisible();
  };

  test('โค้ช: มี sent.ms แล้วโชว์เวลาใต้คำตอบ · ลองหลายครั้งโชว์จำนวนครั้ง', async ({ page }) => {
    const pr = await openApp(page, { coachReply: coachReplyOf({ prep: 1000, ai: 15000, write: 3000, total: 20000, tries: 2 }) });
    await askCoach(page);
    const bub = page.locator('.mrow.m .bub', { hasText: 'ตอบสมมติแล้ว' });
    await expect(bub.locator('.at')).toContainText('AI 15 วิ · บันทึก 3 วิ · ลอง 2 ครั้ง');
    await expect(bub.locator('.at')).toContainText('ใช้ ');
    expect(pr).toEqual([]);
  });

  test('โค้ช: ไม่มี sent.ms หรือค่าไม่ใช่ตัวเลข ไม่โชว์เวลา คำตอบยังขึ้นปกติ', async ({ page }) => {
    const pr = await openApp(page, { coachReply: coachReplyOf(undefined) });
    await askCoach(page);
    await expect(page.locator('.mrow.m .bub .at')).toHaveCount(0);
    expect(pr).toEqual([]);
    const page2 = await page.context().newPage();
    const pr2 = await openApp(page2, { coachReply: coachReplyOf({ prep: 'x', ai: null, write: 'abc', total: {}, tries: 'z' }) });
    await page2.evaluate(() => { D.gemini = 'k'; go('coach'); });
    await page2.locator('#cmsg').fill('กินไข่สมมติ');
    await page2.evaluate(() => { pending = null; sendChat(); });
    await expect(page2.locator('.mrow.m .bub', { hasText: 'ตอบสมมติแล้ว' })).toBeVisible();
    await expect(page2.locator('.mrow.m .bub .at')).toHaveCount(0);
    expect(pr2).toEqual([]);
  });

  // ---------- ชุดคำเตือน (push-worker/worker.js) ----------
  const loadWorker = () => {
    const src = fs.readFileSync(path.join(ROOT, 'push-worker', 'worker.js'), 'utf8')
      .replace(/^export default \{/m, 'const __entry = {').replace(/^export \{ decide \};/m, '');
    return new Function(src + '\nreturn { decide, merge, pick, WORDS, APP };')();
  };
  const dayN = (i) => new Date(Date.UTC(2026, 11, 1 + i)).toISOString().slice(0, 10);
  const baseSt = today => ({ p: 'p1', today, meals: { breakfast: 1, lunch: 1, dinner: 1 }, foodCount: 3, foodTimes: ['08:00', '12:00', '19:00'],
    target: { kcal: 2000, protein: 100 }, eaten: { kcal: 1900, protein: 98 }, left: 100, pLeft: 2, streak: 5, weight: 70, week: {} });
  // แต่ละหัวข้อ: สร้าง st + เวลา/วัน → หาเรื่องที่ติดแท็กนั้น
  const TOPICS = {
    night_none: { at: '21:00', dow: 2, tag: 'lp-night', st: s => Object.assign(baseSt(s), { foodCount: 0, foodTimes: [], meals: {} }) },
    night_few: { at: '21:00', dow: 2, tag: 'lp-night', st: s => Object.assign(baseSt(s), { meals: { breakfast: 1 }, foodCount: 1, foodTimes: ['08:00'], left: 900, eaten: { kcal: 1100, protein: 50 }, pLeft: 50 }) },
    noon: { at: '12:30', dow: 2, tag: 'lp-noon', st: s => Object.assign(baseSt(s), { meals: {}, foodCount: 0, foodTimes: [] }) },
    evening: { at: '17:00', dow: 2, tag: 'lp-evening', st: s => Object.assign(baseSt(s), { meals: { breakfast: 1, lunch: 1 }, foodCount: 2, foodTimes: ['08:00', '12:00'] }) },
    weight: { at: '08:00', dow: 2, tag: 'lp-morning', st: s => Object.assign(baseSt(s), { weight: null }) },
    ok: { at: '21:00', dow: 2, tag: 'lp-night', st: s => baseSt(s) },
    over: { at: '21:00', dow: 2, tag: 'lp-night', st: s => Object.assign(baseSt(s), { eaten: { kcal: 2500, protein: 100 }, left: -500, pLeft: 0 }) },
    protein: { at: '21:00', dow: 2, tag: 'lp-night', st: s => Object.assign(baseSt(s), { eaten: { kcal: 1500, protein: 60 }, left: 500, pLeft: 40 }) },
    if_end: { at: '07:00', dow: 2, tag: 'lp-if', st: s => Object.assign(baseSt(s), { ifs: { on: new Date(Date.parse(s) - 864e5).toISOString().slice(0, 10) + 'T15:00', goal: 16 } }) },
    if_start: { at: '19:30', dow: 2, tag: 'lp-if', st: s => Object.assign(baseSt(s), { ifs: { at: '20:00', goal: 16 } }) },
    caff: { at: '14:30', dow: 2, tag: 'lp-caff', st: s => Object.assign(baseSt(s), { sleep: { pushCaff: true, caffCut: '15:00' } }) },
    sleep: { at: '21:00', dow: 2, tag: 'lp-sleep', st: s => Object.assign(baseSt(s), { sleep: { pushSleep: true, recBed: '22:00' } }) },
  };
  const BAD = /[{}]|undefined|NaN/;
  const find = (W, k, i) => { const T = TOPICS[k], st = T.st(dayN(i)); return W.decide(T.at, T.dow, st).find(x => x.tag === T.tag); };

  test('คำเตือน: ทุกหัวข้อออกข้อความ · วนครบทุกแบบ · วันติดกันไม่ซ้ำ · ไม่มี { } undefined NaN', async () => {
    const W = loadWorker();
    for (const k of Object.keys(TOPICS)) {
      const n = W.WORDS[k].length, titles = [];
      for (let i = 0; i < 2 * n + 3; i++) {
        const it = find(W, k, i);
        expect(it, k + ' day ' + i).toBeTruthy();
        expect(BAD.test(it.title + ' ' + it.body), k + ': ' + it.title + ' | ' + it.body).toBe(false);
        titles.push(it.title);
      }
      expect(new Set(titles).size, k + ' วนไม่ครบทุกแบบ').toBe(n);
      for (let i = 1; i < titles.length; i++) if (n > 1) expect(titles[i], k + ' ซ้ำวันติดกัน').not.toBe(titles[i - 1]);
    }
    const vars = { over: '500', pLeft: '40', main: 1, goal: 16, diff: 30, at: '20:00' };
    for (const k of Object.keys(W.WORDS)) for (let i = 0; i < 12; i++) {
      const [t, b] = W.pick(k, dayN(i), vars);
      expect(BAD.test(t + ' ' + b), k + ' ' + i).toBe(false);
    }
    expect(W.pick('weight', 'xx')[0]).toBe(W.WORDS.weight[0][0]);
    expect(W.pick('weight', dayN(3))).toEqual(W.pick('weight', dayN(3)));
  });

  test('คำเตือน: ตัวเลขจริงไม่หาย · ลิงก์ chat=1 เฉพาะเรื่องอาหาร · ยาคงเดิม', async () => {
    const W = loadWorker(), A = W.APP;
    for (const k of ['night_none', 'night_few', 'noon', 'evening']) expect(find(W, k, 0).url, k).toBe(A + '?chat=1');
    expect(find(W, 'weight', 0).url).toBe(A + '?add=weight');
    expect(find(W, 'if_end', 0).url).toBe(A + '?if=end');
    expect(find(W, 'if_start', 0).url).toBe(A + '?if=start');
    expect(find(W, 'caff', 0).url).toBe(A + '?caff=start');
    const few = find(W, 'night_few', 0); expect(few.body).toContain('เหลือกินได้ ~900 แคล');
    expect(find(W, 'evening', 0).body).toContain('เหลือกินได้');
    const ok = find(W, 'ok', 0); expect(ok.body).toContain('1,900/2,000 แคล · โปรตีน 98 ก.'); expect(ok.body).toContain('จดต่อเนื่อง 5 วัน');
    const over = find(W, 'over', 0); expect(over.title + over.body).toContain('500');
    const ovp = W.decide('21:00', 2, Object.assign(TOPICS.over.st(dayN(0)), { pLeft: 40 })).find(x => x.tag === 'lp-night');
    expect(ovp.body).toContain('โปรตีนขาดอีก 40 ก.'); expect(ovp.body).toContain('2,500/2,000 แคล');
    const pr = find(W, 'protein', 0); expect(pr.title + pr.body).toContain('40'); expect(pr.body).toContain('1,500/2,000 แคล');
    expect(find(W, 'if_end', 0).title + find(W, 'if_end', 0).body).toContain('16');
    expect(find(W, 'if_start', 0).title + find(W, 'if_start', 0).body).toContain('30');
    const sl = W.decide('21:00', 2, Object.assign(TOPICS.sleep.st(dayN(0)), { sleep: { pushSleep: true, recBed: '22:00', isDebt: true, debtHr: 2 } })).find(x => x.tag === 'lp-sleep');
    expect(sl.body).toContain('หนี้การนอนสะสม 2 ชม.');
    // สรุปสัปดาห์
    const wk = (days, food, kcal) => W.decide('21:00', 0, Object.assign(baseSt(dayN(0)), { foodCount: food, week: { days, kcal, protein: 90 } })).find(x => x.tag === 'lp-week');
    expect(W.WORDS.week_good.some(w => wk(6, 3, 1900).body.includes(w))).toBe(true);
    expect(W.WORDS.week_low.some(w => wk(3, 3, 1900).body.includes(w))).toBe(true);
    const hi = wk(6, 3, 2300); expect(hi.body).toContain('เฉลี่ยเกินเป้า 300 แคล/วัน'); expect(hi.body).not.toContain('ต้องคุม');
    expect(wk(6, 3, 1900).url).toBe(A); expect(wk(6, 0, 1900).url).toBe(A + '?chat=1');
    // ยากินยาคงเดิมทุกตัวอักษร
    const med = (at) => W.decide(at, 2, Object.assign(baseSt(dayN(0)), { med: { on: true, taken: false, at: '08:00', name: 'ยาสมมติ' } })).find(x => x.tag === 'lp-med');
    expect(med('08:00')).toEqual({ pri: 0, title: '💊 ถึงเวลากิน ยาสมมติ', body: 'แตะเพื่อเปิดแอป แล้วกด "กินแล้ว ✓"', url: A + '?med=1&p=p1', tag: 'lp-med' });
    expect(med('08:30').title).toBe('💊 ยังไม่ได้กด กินยาแล้ว (เตือนครั้งที่ 2)');
  });

  test('คำเตือน: อาหารเสริมรวมตามเวลา ซ้ำ 1 ครั้ง · ยามาก่อน · โหมดอ่อนโยน · 21:00 เรื่องจดมาก่อนนอน · GAS เก่าไม่พัง', async () => {
    const W = loadWorker(), A = W.APP, d = dayN(0);
    const run = (at, x, dow = 2) => W.decide(at, dow, Object.assign(baseSt(d), x));
    const sup = (at, list, x) => run(at, Object.assign({ p: 'p2', sup: list }, x)).filter(i => i.tag === 'lp-sup');
    // เวลาเดียวกัน/ชนรอบเดียวกัน = เรื่องเดียว · ซ้ำครั้งเดียว · ติ๊กครบ = เงียบ
    expect(sup('09:00', [{ at: '09:00', left: 2 }])).toEqual([{ pri: 0, title: '🌿 ถึงเวลาแล้ว 2 รายการ', body: 'แตะเพื่อเปิดแอป แล้วกดติ๊ก', url: A + '?sup=1&p=p2', tag: 'lp-sup' }]);
    expect(sup('09:30', [{ at: '09:00', left: 1 }])[0].title).toBe('🌿 ยังเหลือ 1 รายการ');
    expect(sup('09:30', [{ at: '09:00', left: 1 }, { at: '09:30', left: 2 }]).map(i => i.title)).toEqual(['🌿 ถึงเวลาแล้ว 3 รายการ']);
    for (const at of ['08:30', '10:00', '21:00']) expect(sup(at, [{ at: '09:00', left: 1 }])).toEqual([]);
    expect(sup('09:00', [{ at: '09:00', left: 0 }])).toEqual([]);
    expect(sup('21:00', [{ at: '21:00', left: 1 }]).length).toBe(1);
    expect(sup('21:30', [{ at: '21:00', left: 1 }]).length).toBe(1);
    expect(sup('22:00', [{ at: '21:00', left: 1 }])).toEqual([]);
    for (const bad of [undefined, null, 'x', {}, [null], [{ at: 'x', left: 1 }], [{ at: '09:00' }], [{ at: '09:00', left: 'x' }]]) expect(sup('09:00', bad)).toEqual([]);
    // ชนกับยา: ยาบนสุด
    const med = { on: true, taken: false, at: '21:00', name: 'ยาสมมติ' };
    const none = { foodCount: 0, foodTimes: [], meals: {} }, sleep = { pushSleep: true, recBed: '22:00' };
    const all = run('21:00', Object.assign({ med, sup: [{ at: '21:00', left: 1 }], sleep }, none));
    expect(W.merge(all).title).toContain('ยาสมมติ');
    expect(W.merge(all).body).toContain('🌿 ถึงเวลาแล้ว 1 รายการ');
    // 21:00 ยังไม่จด/จดน้อย/สรุปสัปดาห์ที่ยังไม่จด → หัวข้อและลิงก์เป็นเรื่องจด ไม่ใช่เรื่องนอน
    const top = (x, dow) => W.merge(run('21:00', Object.assign({ sleep }, x), dow));
    expect([top(none).tag, top(none).url]).toEqual(['lp-night', A + '?chat=1']);
    const few = { foodCount: 1, meals: { breakfast: 1 } }; expect([top(few).tag, top(few).url]).toEqual(['lp-night', A + '?chat=1']);
    expect([top(none, 0).tag, top(none, 0).url]).toEqual(['lp-week', A + '?chat=1']);
    expect(top({}).tag).toBe('lp-sleep');
    // 19:00 เฉพาะ ttc ที่ยังไม่บันทึก · ไม่มีช่อง = เงียบ
    const daily = (at, x) => run(at, x).filter(i => i.tag === 'lp-daily');
    expect(daily('19:00', { ttc: true, bpToday: false })).toHaveLength(1);
    for (const x of [{}, { ttc: true }, { ttc: true, bpToday: true }, { bpToday: false }]) expect(daily('19:00', x)).toEqual([]);
    expect(daily('19:30', { ttc: true, bpToday: false })).toEqual([]);
    // โหมดอ่อนโยน: ใช้ชุด _soft · ไม่มี if_start · สรุปสัปดาห์ไม่มีคำตำหนิ
    for (const k of ['night_none', 'night_few', 'over', 'protein']) for (let i = 0; i < 10; i++) {
      const it = W.decide('21:00', 2, Object.assign(TOPICS[k].st(dayN(i)), { ttc: true })).find(x => x.tag === 'lp-night');
      expect(W.WORDS[k + '_soft'].map(w => w[0].replace('{main}', '1'))).toContain(it.title);
      expect(BAD.test(it.title + it.body)).toBe(false); expect(it.title + it.body).not.toMatch(/😤|🚨|ข้ออ้าง/);
    }
    expect(run('19:30', { ttc: true, ifs: { at: '20:00', goal: 16 } })).toEqual([]);
    const wk = run('21:00', { ttc: true, week: { days: 3, kcal: 2600, protein: 90 } }, 0)[0].body;
    expect(wk).not.toContain('เกินเป้า'); expect(W.WORDS.week_low_soft.some(w => wk.includes(w))).toBe(true);
    // ข้อความใหม่บนจอล็อกเป็นกลาง
    const fresh = sup('09:00', [{ at: '09:00', left: 1 }]).concat(daily('19:00', { ttc: true, bpToday: false }));
    for (const i of fresh) expect(i.title + i.body).not.toMatch(/ความดัน|รอบเดือน|ไข่ตก|หน้ายิ้ม|ตั้งครรภ์|ยา|อาหารเสริม/);
  });

  test('ลิงก์ ?chat=1: เปิดแอปใหม่ → แท็บโค้ช · live → แท็บโค้ช ล้าง URL · ข้อความค้างไม่หาย · ฟอร์มไม่ถูกพาออก · ?add=food ยังใช้ได้', async ({ page }) => {
    const pr = await openApp(page, { search: '?chat=1' });
    expect(await page.evaluate(() => tab)).toBe('coach');
    expect(await page.evaluate(() => location.search)).toBe('');
    await page.evaluate(() => { go('today'); openLink('?chat=1', true); });
    expect(await page.evaluate(() => tab)).toBe('coach');
    const chatN = await page.evaluate(() => (D.chat || []).length);
    await page.locator('#cmsg').fill('ข้อความค้างสมมติ');
    await page.evaluate(() => openLink('?chat=1', true));
    await expect(page.locator('#cmsg')).toHaveValue('ข้อความค้างสมมติ');
    expect(await page.evaluate(() => (D.chat || []).length)).toBe(chatN);
    await page.evaluate(() => { openForm('food', 'lunch'); render(); });
    expect(await page.evaluate(() => tab)).toBe('add');
    await page.evaluate(() => openLink('?chat=1', true));
    expect(await page.evaluate(() => tab)).toBe('add');
    await page.evaluate(() => { go('today'); openLink('?add=food&meal=lunch', true); });
    await expect.poll(() => page.evaluate(() => tab)).toBe('add');
    expect(pr).toEqual([]);
  });
});
