// Smoke test ก่อน push · วิธีรัน: PROJECT.md หัวข้อ "ทดสอบก่อน push"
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
async function openApp(page, { noFonts = false, saves = null } = {}) {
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
      // อนุญาตเฉพาะคำขออ่าน · คำขอบันทึก/อื่น ๆ = ไม่ผ่าน
      const reads = { getAll: data, pushInfo: { on: false }, tgInfo: { on: false } };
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
  await page.goto(ORIGIN + '/');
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
});
