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
// ดึงฟังก์ชันจากไฟล์ GAS มารันใน Node เทียบกับหน้าเว็บ
const fnOf = (file, name) => { const src = fs.readFileSync(path.join(ROOT, file), 'utf8'), i = src.indexOf('function ' + name + '('); let d = 0;
  for (let k = src.indexOf('{', i); k < src.length; k++) { if (src[k] === '{') d++; else if (src[k] === '}' && --d === 0) return src.slice(i, k + 1); } };
const isoAdd = (iso, k) => new Date(Date.parse(iso + 'T00:00:00Z') + k * 864e5).toISOString().slice(0, 10);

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
      try { const res = await route.fetch(); return await route.fulfill({ response: res }); } catch {}
    }
    return route.fulfill({ body: '', contentType: 'text/css' }).catch(() => {});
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
    await expect(page.locator('.g-chk[data-id^="gate_"]')).toHaveCount(7);
    const item = page.locator('.g-chk[data-id="run_5k"]');
    await item.click();
    await expect(item).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(() => saves).toEqual([{ guide_chk: { run_5k: true } }]);
    await expect(page.locator('.g-tab[data-sec="run"] text')).toHaveText('10%');   // 1 จาก 10 ข้อ
    await page.evaluate(() => { D.settings.guide_doc_url = 'https://docs.google.com/document/d/test'; render(); });
    await expect(page.getByRole('link', { name: /Google Doc/ })).toBeVisible();
    expect(problems).toEqual([]);
  });
});

test('หน้าแรกใหม่ (p1): หัวเขียววงกลมซ้าย+3 แถบแมโครขวา · แถวน้ำ/IF · โฟกัสวันนี้ · กลุ่มสุขภาพ 5 แถว', async ({ page }) => {
  const saves = [], calls = [];
  const problems = await openApp(page, { saves, calls });
  // 1) หัวเขียว: วงกลมซ้าย + 3 แถบแมโครขวา + ปิลความสม่ำเสมอ + ไม่มีปุ่มจดอาหาร/ตารางเลขซ้ำ
  await expect(page.locator('#app .h-hero .h-ring')).toBeVisible();
  await expect(page.locator('#app .h-hero .hm-row')).toHaveCount(3);
  await expect(page.locator('#app .h-hero .h-streak')).toContainText('/7 วัน');
  await expect(page.locator('#app .eq')).toHaveCount(0);
  await expect(page.locator('#app button', { hasText: '+ จดอาหาร' })).toHaveCount(0);
  // 2) แถวน้ำ + IF เรียงลง: ตอนพับไม่มีปุ่ม กดแถวแล้วกาง
  await expect(page.locator('#hb_water button')).toHaveCount(0);
  await expect(page.locator('#hb_if button')).toHaveCount(0);
  const [wBox, iBox] = [await page.locator('#hb_water').boundingBox(), await page.locator('#hb_if').boundingBox()];
  expect(iBox.y).toBeGreaterThanOrEqual(wBox.y + wBox.height - 1);
  await page.locator('#hb_water .tdl-row').click();
  await page.locator('#hb_water button', { hasText: '+250' }).click();
  await expect(page.locator('#hb_water .tdl-v')).toContainText('250 /');
  await page.locator('#hb_water a', { hasText: 'ลบ' }).click();
  await expect(page.locator('#hb_water .tdl-v')).toContainText('0 /');
  await page.locator('#hb_water .tdl-row').click();
  await page.locator('#hb_if .tdl-row').click();
  await page.locator('#hb_if button', { hasText: 'เริ่ม IF' }).click();
  await page.locator('#hb_if .chip', { hasText: 'ตามแผน' }).click();
  await page.locator('#hb_if button', { hasText: 'เริ่ม IF' }).click();
  await expect(page.locator('#hb_if .tdl-v.ok')).toBeVisible();
  await page.locator('#hb_if button', { hasText: 'จบ IF' }).click();
  await page.locator('#hb_if .chip', { hasText: 'ตอนนี้' }).click();
  await page.locator('#hb_if button', { hasText: 'จบ IF' }).click();
  await expect(page.locator('#hb_if button', { hasText: 'เริ่ม IF' })).toBeVisible();
  await page.locator('#hb_if .tdl-row').click();
  // 3) โซนโฟกัสวันนี้: การ์ดฝึก (แตะไปหน้าฝึก) + การ์ดน้ำหนักรวม 14 วันและด่านวิ่ง 100 กก.
  await expect(page.locator('#app .h-train')).toBeVisible();
  await expect(page.locator('#wpcard')).toContainText('แนวโน้ม 14 วัน');
  await expect(page.locator('#wpcard')).toContainText('ด่านวิ่ง ≤100 กก.');
  // 4) น้ำ/IF + โซนสุขภาพ & ติดตาม: 8 แถวพับได้เมื่ออาหารเสริมว่าง แตะกางในที่
  await expect(page.locator('#app .tdl-row')).toHaveCount(8);
  await expect(page.locator('#app .tdl-body')).toHaveCount(0);
  for (const r of await page.locator('#app .tdl-row').all()) expect((await r.boundingBox()).height).toBeGreaterThanOrEqual(44);
  await page.locator('#app .tdl-row', { hasText: 'ก้าว' }).click();
  await expect(page.locator('#app .tdl-body')).toHaveCount(1);
  // แตะการ์ดฝึกไปหน้าฝึก
  await page.locator('#app .h-train').click();
  expect(await page.evaluate(() => tab)).toBe('train');
  await tab(page, 'today');
  expect(await page.evaluate(() => { const a = document.getElementById('app'); return a.scrollWidth - a.clientWidth; })).toBeLessThanOrEqual(0);
  expect(problems).toEqual([]);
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

  // ตั้ง D ใหม่แล้วเรียก calcTarget ด้วยน้ำหนัก 100 กก. ไขมัน 30% (มวลไร้ไขมัน 70 · BMR = เฉลี่ย Mifflin 1,911 กับ Katch 1,882 = 1,897)
  const target = (page, settings = {}, steps = 8000, profile = 'p1') => page.evaluate(([s, daily, p]) => {
    localStorage.setItem('lp_profile', p);
    D.settings = s; D.daily = daily;
    return calcTarget(D.settings, { weight: 100, fat_pct: 30 });
  }, [{ ...SETTINGS, ...settings }, [{ date: dayBack(1), steps }], profile]);

  test('calcTarget: ปิด Calorie Cycling + tdee_adj', async ({ page }) => {
    expect(await target(page)).toMatchObject({ bmr: 1897, tdee: 2276, kcal: 1760, protein: 140, fat: 59, carb: 167, floor: 1710, low: false, deficit: 516, days: 149, cycling: null });
    expect(await target(page, { tdee_adj: -200 })).toMatchObject({ tdee: 2076, kcal: 1560, protein: 140, fat: 52, carb: 133, floor: 1560 });
    expect(await target(page, { tdee_adj: 150 })).toMatchObject({ tdee: 2426, kcal: 1910 });
    expect(await target(page, { rate: 4 })).toMatchObject({ kcal: 1710, low: true });
    expect(await target(page, { macro_auto: false, kcal: 1900, protein: 150, carb: 180, fat: 60 })).toMatchObject({ kcal: 1900, protein: 150, carb: 180, fat: 60, base: 1760 });
  });

  test('calcTarget: เปิด Calorie Cycling + tdee_adj', async ({ page }) => {
    const on = { cal_cycling: true };
    expect(await target(page, on, 6999)).toMatchObject({ kcal: 1760, cycling: { key: 'light' } });
    expect(await target(page, on, 7000)).toMatchObject({ kcal: 1960, cycling: { key: 'mod' } });
    expect(await target(page, on, 12000)).toMatchObject({ kcal: 1960, cycling: { key: 'mod' } });
    expect(await target(page, on, 12001)).toMatchObject({ kcal: 2160, base: 1760, protein: 140, fat: 72, carb: 238, cycling: { key: 'heavy' } });
    expect(await target(page, { ...on, tdee_adj: -200 }, 8000)).toMatchObject({ kcal: 1760, base: 1560, protein: 140 });
    expect(await target(page, { ...on, cyc_ovr: { date: TODAY, level: 'heavy' } }, 1000)).toMatchObject({ kcal: 2160, cycling: { manual: true, auto: 'light' } });
    expect(await target(page, { ...on, cyc_ovr: { date: dayBack(1), level: 'heavy' } }, 1000)).toMatchObject({ kcal: 1760, cycling: { manual: false } });
    expect(await target(page, on, 13000, 'p2')).toMatchObject({ kcal: 1760, cycling: null });   // cycling เฉพาะ p1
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
    expect(await target(page, { activity: '' })).toMatchObject({ tdee: Math.round(1897 * 1.375) });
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
    await page.locator('#app .t-cardio-bar .t-strip-hd').click();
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

  test('templatePlan: <= 3 วัน = A/B Hip-Biased วันละ 6 ท่า (เพิ่ม Wall Sit + Seated Calf)', async ({ page }) => {
    const r = await page.evaluate(() => {
      Object.assign(D.settings, { equip: ['db', 'bench', 'bar', 'sand'], train_days: [1, 3, 5], base: {} });
      const ids = () => templatePlan().days.map(d => d.items.map(i => i.id));
      const normal = ids(), carry = itemOf('suitcase'), ws = itemOf('wall_sit'), sc = itemOf('seated_calf');
      D.settings.base = { knee: 1 };
      const sore = ids();
      D.settings.train_days = [1, 2, 4, 5];
      return { normal, sore, carry, ws, sc, four: ids().length, eq: myEq(), pics: ['sand_box_squat', 'suitcase', 'wall_sit', 'seated_calf'].every(id => !!FLAT[id]) };
    });
    expect(r.eq).toEqual(expect.arrayContaining(['db', 'bench', 'bar', 'sand']));
    expect(r.normal.map(d => d.length)).toEqual([6, 6]);
    expect(r.normal[0]).toContain('sand_box_squat');
    expect(r.normal[0][r.normal[0].length - 1]).toBe('wall_sit');
    expect(r.normal[1]).toContain('suitcase');
    expect(r.normal[1]).toContain('seated_calf');
    expect(r.sore[1][0]).toBe('box_squat');   // เข่าเจ็บ: ไม่ลันจ์
    expect(r.carry).toMatchObject({ lo: 30, hi: 45 });
    expect(r.ws).toMatchObject({ lo: 30, hi: 45 });
    expect(r.sc).toMatchObject({ sets: 3, lo: 10, hi: 12 });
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

  test('recoveryToday: นอนน้อย/แบตต่ำ, RHR ≥+8 แดง, หนี้นอน 7 วัน ≥5 ชม. หรือเฉลี่ย 3 คืน <6.2 ชม. เหลือง', async ({ page }) => {
    const r = await page.evaluate(([td]) => {
      const mkBase = () => Array.from({ length: 14 }, (_, i) => ({ date: addDays(td, -i - 3), rhr: 60, sleep_min: 420 }));
      D.daily = mkBase().concat([{ date: td, rhr: 60, sleep_min: 300, garmin_at: td + ' 07:00', bb_wake: 20 }]);
      const lowBb = recoveryToday(td), rd = readiness(td);
      D.daily = mkBase().concat([{ date: td, rhr: 68, sleep_min: 420 }]);
      const rhrRed = recoveryToday(td);
      // หนี้การนอน 7 วัน ≥ 5 ชม. (ขาดคืนละ 50 นาที × 6 คืน = 300 นาที)
      D.daily = mkBase().concat(Array.from({ length: 6 }, (_, i) => ({ date: addDays(td, -i), rhr: 60, sleep_min: 370 })));
      const debtYellow = recoveryToday(td);
      // นอนเฉลี่ย 3 คืน < 6.2 ชม. (365 นาที × 3 คืน, หนี้ 7 วันแค่ 165 นาที < 300)
      D.daily = mkBase().concat(Array.from({ length: 3 }, (_, i) => ({ date: addDays(td, -i), rhr: 60, sleep_min: 365 })));
      const avg3Yellow = recoveryToday(td);
      return { lowBb, rd, rhrRed, debtYellow, avg3Yellow };
    }, [TODAY]);
    expect(r.rd).not.toBeNull();
    expect(r.lowBb.level).not.toBe('green');
    expect(r.rhrRed.level).toBe('red');
    expect(r.debtYellow.level).toBe('yellow');
    expect(r.avg3Yellow.level).toBe('yellow');
  });

  test('phaseSuggest: เฉลี่ย 14 วัน ≤100 + ติ๊ก 3/7 = to 2, gateDone 3', async ({ page }) => {
    const sg = await page.evaluate(() => {
      D.settings.train_phase = 1;
      D.settings.guide_chk = { gate_walk: true, gate_calf: true, gate_box: true };
      D.log = [{ kind: 'weight', date: addDays(todayIso(), -1), time: '07:00', weight: 99 }, { kind: 'weight', date: todayIso(), time: '07:00', weight: 99 }];
      return phaseSuggest();
    });
    expect(sg).toMatchObject({ to: 2, gateDone: 3, gateTotal: 7 });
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

  // 28 วันเต็มก่อนวันนี้: ชั่งทุกวัน (perDay = ลดวันละกี่กก.) + จด 2 มื้อรวม kcal
  const month = ({ kcal = 2000, perDay = 0, skipW = [], skipK = [] } = {}) => {
    const log = [];
    for (let i = 1; i <= 28; i++) {
      if (!skipW.includes(i)) log.push({ log_id: 'W' + i, date: dayBack(i), time: '07:00', kind: 'weight', weight: 100 + perDay * i, fat_pct: 30 });
      if (!skipK.includes(i)) [['breakfast', '08:00', 1000], ['dinner', '18:00', kcal - 1000]].forEach(([meal, time, k]) => log.push({ log_id: meal + i, date: dayBack(i), time, kind: 'food', meal, name: 'ข้าว', kcal: k, protein: 60, carb: 100, fat: 30 }));
    }
    return log;
  };

  test('stallCheck: 28 วัน 4 สัปดาห์ · ต้องชั่ง ≥4 และจดครบ ≥5 ทุกสัปดาห์ · หน้าเว็บ = GAS', async ({ page }) => {
    const gas = new Function('numStr_', 'addDays_', fnOf('gas/Coach.gs', 'stallCheck_') + '\nreturn stallCheck_;')(Number, isoAdd);
    const check = async (log, tg = { tdee: 2258, kcal: 1750 }) => {
      const web = await page.evaluate(([l, s, t]) => { D.settings = s; D.log = l; return stallCheck(t); }, [log, SETTINGS, tg]);
      expect(gas(log, tg, TODAY)).toEqual(web);
      return web;
    };
    // ลดวันละ 1/28 กก. กินเฉลี่ย 2,000 → เผาจริง 2,000 + 7,700/28 = 2,275
    expect(await check(month({ perDay: 1 / 28 }))).toMatchObject({ ok: true, span: 28, intake: 2000, real: 2275, diff: 17, stall: false, cover: 28 });
    expect(await check(month())).toMatchObject({ ok: true, stall: true, real: 2000, diff: -258 });
    // สัปดาห์เก่าสุด (วันที่ 22–28): ชั่ง 4 วันผ่าน · 3 วันไม่ผ่าน · จดครบ 5 ผ่าน · 4 ไม่ผ่าน
    expect((await check(month({ skipW: [22, 23, 24] }))).ok).toBe(true);
    expect(await check(month({ skipW: [22, 23, 24, 25] }))).toMatchObject({ ok: false, need: { w: [3, 7, 7, 7] } });
    expect((await check(month({ skipK: [22, 23] }))).ok).toBe(true);
    expect(await check(month({ skipK: [22, 23, 24] }))).toMatchObject({ ok: false, need: { k: [4, 7, 7, 7] } });
  });

  test('stallCard: ต่าง 150 ไม่เตือน · 151 มีปุ่มเดียว ±100 · เว้น 28 วัน · ต่ำกว่าขั้นต่ำไม่เสนอลด', async ({ page }) => {
    const card = (kcal, tg = {}, settings = {}) => page.evaluate(([l, s, t]) => {
      D.settings = s; D.log = l;
      const el = document.createElement('div'); el.innerHTML = stallCard(Object.assign({}, calcTarget(s), t));
      return [...el.querySelectorAll('button')].map(b => b.textContent.trim()).filter(x => x.startsWith('ปรับ'));
    }, [month({ kcal }), { ...SETTINGS, ...settings }, { tdee: 2000, floor: 1500, ...tg }]);
    expect(await card(2150)).toEqual([]);
    expect(await card(1850)).toEqual([]);
    expect(await card(2151)).toEqual([expect.stringMatching(/^ปรับ \+100/)]);
    expect(await card(1849)).toEqual([expect.stringMatching(/^ปรับ −100/)]);
    expect(await card(1849, { floor: 1900 })).toEqual([]);
    expect(await card(2151, {}, { tdee_adj: 100, tdee_adj_at: dayBack(27) })).toEqual([]);
    expect(await card(2151, {}, { tdee_adj: 100, tdee_adj_at: dayBack(28) })).toHaveLength(1);
  });

  test('planWeek: ไม่ตั้งคืน null · ย้อน 14 วัน = 3 · ย้อน 400 วัน cap 50', async ({ page }) => {
    const wk = ps => page.evaluate(v => { D.settings = v ? { plan_start: v } : {}; return planWeek(); }, ps);
    expect(await wk('')).toBeNull();
    expect(await wk(dayBack(14))).toBe(3);
    expect(await wk(dayBack(400))).toBe(50);
  });

  test('trainPhaseCard: เฟส 1 ถึงเกณฑ์ ≤100 + ด่าน 3/7 → ปุ่ม openGuide(run) เดียว', async ({ page }) => {
    const html = await page.evaluate(ps => {
      D.settings = { train_phase: 1, plan_start: ps, guide_chk: { gate_walk: true, gate_calf: true, gate_box: true } };
      D.log = Array.from({ length: 14 }, (_, i) => ({ kind: 'weight', date: addDays(todayIso(), -i), time: '07:00', weight: 99 }));
      return trainPhaseCard();
    }, dayBack(14));
    expect((html.match(/openGuide\('run'\)/g) || []).length).toBe(1);
    expect(html).toContain('เช็กด่านร่างกายในคู่มือ (3/7)');
    expect(html).toContain('สัปดาห์ที่ 3/50');
  });

  test('dr-upgrade-r1: ดื่มน้ำถึงเป้า ✓ และ 1-Tap Quick Protein', async ({ page }) => {
    await openApp(page);
    await page.locator('#hb_water .tdl-row').click();
    await page.locator('#hb_water button', { hasText: 'ถึงเป้า ✓' }).click();
    await expect(page.locator('#hb_water')).toContainText('ครบเป้าแล้ว ✓');
    await page.evaluate(() => openPick('lunch'));
    await expect(page.locator('#qpro')).toBeVisible();
    await page.locator('#qpro button', { hasText: 'ไข่ต้ม 2 ฟอง' }).click();
    const added = await page.evaluate(() => D.log.some(l => l.kind === 'food' && l.name === 'ไข่ต้ม' && Number(l.protein) === 13));
    expect(added).toBe(true);
  });

  test('แก้วันเริ่มแผน: กดแก้ → ย้อน 7 วัน → บันทึก → planWeek เปลี่ยนเป็น 2', async ({ page }) => {
    const saves = [];
    const pr = await openApp(page, { saves });
    await page.evaluate(t => { D.settings.plan_start = t; }, TODAY);
    await tab(page, 'train');
    expect(await page.evaluate(() => planWeek())).toBe(1);
    await page.locator('#app .t-phase-hd').click();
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

  test('pick ค้นฐานอาหาร: ประวัติ · ของซอง · เมนูบ้าน · ตาราง มี + ทุกแถว · แตะชื่อเปิดฟอร์ม 100 ก.', async ({ page }) => {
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
    await expect(page.locator('.prow', { hasText: 'เมนูบ้านไม่มีกรัม' }).locator('.plus')).toBeVisible();
    await page.locator('#pq').fill('ของทดสอบ');
    const ref = page.locator('.prow', { hasText: 'ของทดสอบ ก' });
    await expect(ref).toBeVisible();
    await expect(ref.locator('.plus')).toBeVisible();
    await expect(ref.locator('.mac')).toContainText('โปรตีน');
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

// ---------- GAS จำลองในหน่วยความจำ (ไม่แตะชีตจริง): อาหารเสริม · รอบเดือน · modes · pushStatus ----------
test.describe('GAS: อาหารเสริม / ttc / รอบเดือน', () => {
  const GAS_TODAY = '2026-12-15';
  function makeGas(profiles) {
    const vm = require('vm');
    const sheetsData = {};
    const props = { API_KEY: 'test-key-000000', PROFILES: JSON.stringify(profiles) };
    const mkSheet = name => {
      const d = sheetsData[name] || (sheetsData[name] = []);
      const grow = (r, c) => { while (d.length < r) d.push([]); d.slice(0, r).forEach(x => { while (x.length < c) x.push(''); }); };
      const rng = (r, c, nr = 1, nc = 1) => ({
        getValues: () => { grow(r + nr - 1, c + nc - 1); return d.slice(r - 1, r - 1 + nr).map(x => x.slice(c - 1, c - 1 + nc)); },
        setValues: v => { grow(r + v.length - 1, c + v[0].length - 1); v.forEach((row, i) => row.forEach((x, j) => { d[r - 1 + i][c - 1 + j] = x; })); return rng(r, c, nr, nc); },
        setValue: x => { grow(r, c); d[r - 1][c - 1] = x; return rng(r, c, nr, nc); },
        setFontWeight: () => rng(r, c, nr, nc), setNumberFormat: () => rng(r, c, nr, nc)
      });
      return {
        getRange: rng, getDataRange: () => rng(1, 1, Math.max(1, d.length), Math.max(1, ...d.map(x => x.length))),
        getLastRow: () => d.length, getLastColumn: () => Math.max(0, ...d.map(x => x.length)), getMaxRows: () => 1000,
        deleteRow: i => { d.splice(i - 1, 1); }, setFrozenRows: () => {}
      };
    };
    const made = {};
    const ss = {
      getSheetByName: n => (n in sheetsData ? (made[n] || (made[n] = mkSheet(n))) : null),
      insertSheet: n => { sheetsData[n] = []; return made[n] = mkSheet(n); },
      getSheets: () => Object.keys(sheetsData).map(n => ({ getLastRow: () => sheetsData[n].length })), getUrl: () => 'x', deleteSheet: () => {}
    };
    const pad = n => String(n).padStart(2, '0');
    const ctx = vm.createContext({
      console, Date, Math, JSON, Object, Array, String, Number, RegExp, Error, isFinite, parseInt, parseFloat,
      SpreadsheetApp: { getActiveSpreadsheet: () => ss, flush: () => {} },
      LockService: { getScriptLock: () => ({ waitLock: () => {}, releaseLock: () => {} }) },
      PropertiesService: { getScriptProperties: () => ({ getProperty: k => (k in props ? props[k] : null), setProperty: (k, v) => { props[k] = String(v); }, deleteProperty: k => { delete props[k]; } }) },
      CacheService: { getScriptCache: () => ({ get: () => null, put: () => {}, remove: () => {} }) },
      Utilities: {
        formatDate: (d, tz, f) => { const x = new Date(d.getTime() + 7 * 36e5); const p = { yyyy: x.getUTCFullYear(), MM: pad(x.getUTCMonth() + 1), dd: pad(x.getUTCDate()), HH: pad(x.getUTCHours()), mm: pad(x.getUTCMinutes()), ss: pad(x.getUTCSeconds()) };
          return f.replace(/yyyy|MM|dd|HH|mm|ss/g, k => p[k]); },
        computeHmacSha256Signature: () => [1, 2, 3], computeDigest: () => [1, 2, 3], sleep: () => {},
        DigestAlgorithm: { SHA_256: 1 }, Charset: { UTF_8: 1 }
      }
    });
    ['Code.gs', 'Api.gs', 'Coach.gs', 'Health.gs', 'Push.gs', 'Garmin.gs', 'FoodRef.gs', 'Products.gs'].forEach(f => vm.runInContext(fs.readFileSync(path.join(ROOT, 'gas', f), 'utf8'), ctx, { filename: f }));
    vm.runInContext(`today_ = () => '${GAS_TODAY}'; nowTime_ = () => '12:00'; nowStr_ = () => '${GAS_TODAY} 12:00:00'; bodyPhotos_ = () => []; Utilities.sleep = () => {};`, ctx);
    const run = (src, pid = 'p1') => { ctx.PROFILE_ = pid; return vm.runInContext(src, ctx); };
    const call = (fn, args = [], pid = 'p1') => { ctx.PROFILE_ = pid; ctx.__a = JSON.parse(JSON.stringify(args)); return JSON.parse(JSON.stringify(vm.runInContext(`${fn}.apply(null, __a)`, ctx) ?? null)); };
    const fails = (fn, args, pid) => { try { call(fn, args, pid); } catch (e) { return String(e.message); } return null; };
    return { ctx, call, run, fails, props, sheetsData };
  }
  const SUP = [{ id: 'Sa1b2', name: 'รายการทดสอบ ก', at: '08:00', on: true }, { id: 'Sc3d4', name: 'รายการทดสอบ ข', at: '08:00', on: true }, { id: 'Se5f6', name: 'รายการทดสอบ ค', at: '19:30', on: true }];
  const P = (id, modes = {}, sex = 'male') => ({ id, name: id, sex, birth: '', device: 'iphone', pin_hash: '', salt: '', modes: { bp: false, pcos: false, kb: false, ...modes } });

  test('sup_list: เกิน 6 / เวลานอกช่วง / ชื่อผิด = ปฏิเสธและไม่แตะค่าเดิม · ผ่านแล้วเก็บ id เดิม', async () => {
    const g = makeGas([P('p1')]);
    g.call('getAll');
    expect(g.call('saveSettings', [{ sup_list: SUP }])).toEqual({ ok: true });
    const keep = JSON.stringify(g.call('getAll').settings.sup_list);
    const bad = [
      Array.from({ length: 7 }, (_, i) => ({ id: 'S' + i + 'xyz', name: 'ก' + i, at: '08:00', on: true })),
      [{ id: 'Sa1b2', name: 'ก', at: '06:30', on: true }], [{ id: 'Sa1b2', name: 'ก', at: '21:30', on: true }],
      [{ id: 'Sa1b2', name: 'ก', at: '08:15', on: true }], [{ id: 'Sa1b2', name: '  ', at: '08:00', on: true }],
      [{ id: 'Sa1b2', name: 'ก'.repeat(41), at: '08:00', on: true }], [{ id: 'Sa1b2', name: 'ก', at: '08:00' }, { id: 'Sa1b2', name: 'ข', at: '09:00' }], 'ไม่ใช่รายการ'
    ];
    for (const b of bad) {
      expect(g.fails('saveSettings', [{ sup_list: b }]), JSON.stringify(b).slice(0, 60)).toBeTruthy();
      expect(JSON.stringify(g.call('getAll').settings.sup_list)).toBe(keep);
    }
    expect(g.call('saveSettings', [{ sup_list: [{ id: 'Sa1b2', name: 'ชื่อใหม่', at: '21:00', on: false }, { name: 'ไม่มี id', at: '07:00' }] }])).toEqual({ ok: true });
    const l = g.call('getAll').settings.sup_list;
    expect(l[0]).toEqual({ id: 'Sa1b2', name: 'ชื่อใหม่', at: '21:00', on: false });
    expect(l[1].id).toMatch(/^S[0-9A-Za-z]{3,40}$/);
    expect(l[1].on).toBe(true);
  });

  test('saveSup: ติ๊กทีละรายการ · ส่งซ้ำไม่เบิ้ล · ยกเลิกเฉพาะรายการ · แก้ชื่อ/เวลาแล้วประวัติวันนี้ไม่หาย · วันอนาคต/รายการแปลกถูกปฏิเสธ', async () => {
    const g = makeGas([P('p1')]);
    g.call('getAll'); g.call('saveSettings', [{ sup_list: SUP }]);
    expect(g.call('saveSup', [{ date: GAS_TODAY, item_id: 'Sa1b2', taken: true, time: '8:05' }]).saved).toMatchObject({ sup_id: GAS_TODAY + '_Sa1b2', item_id: 'Sa1b2', time: '08:05' });
    expect(g.call('saveSup', [{ date: GAS_TODAY, item_id: 'Sa1b2', taken: true }]).dup).toBe(true);
    g.call('saveSup', [{ date: GAS_TODAY, item_id: 'Sc3d4', taken: true }]);
    expect(g.call('getAll').sup.map(x => x.item_id).sort()).toEqual(['Sa1b2', 'Sc3d4']);
    g.call('saveSup', [{ date: GAS_TODAY, item_id: 'Sa1b2', taken: false }]);
    expect(g.call('getAll').sup.map(x => x.item_id)).toEqual(['Sc3d4']);
    g.call('saveSettings', [{ sup_list: [{ ...SUP[1], name: 'ชื่อใหม่', at: '20:00' }, SUP[2]] }]);
    expect(g.call('getAll').sup.map(x => x.item_id)).toEqual(['Sc3d4']);
    expect(g.fails('saveSup', [{ date: GAS_TODAY, item_id: 'Sa1b2', taken: true }])).toBeTruthy();
    expect(g.fails('saveSup', [{ date: '2026-12-16', item_id: 'Sc3d4', taken: true }])).toBeTruthy();
    expect(g.fails('saveSup', [{ date: GAS_TODAY, item_id: 'Sxxxx', taken: true }])).toBeTruthy();
    expect(g.run('API_ALLOW_.indexOf("saveSup") >= 0')).toBe(true);
  });

  test('sup_list ว่าง: getAll ไม่มี sup · pushStatus ไม่มี sup/ttc/bpToday (แจ้งเตือนเดิม)', async () => {
    const g = makeGas([P('p1', { bp: true })]);
    const all = g.call('getAll');
    expect(all.sup).toBeUndefined();
    const st = g.call('pushStatus', [{ allowNoSub: true }]);
    for (const k of ['sup', 'ttc', 'bpToday']) expect(k in st, k).toBe(false);
    expect(st.med).toMatchObject({ on: true, taken: false });
  });

  test('pushStatus: sup รวมตามเวลา ไม่มีชื่อรายการ · ติ๊กแล้ว left ลด · ยาความดันยังไม่ถูกนับว่ากิน · ttc:true + bpToday เฉพาะ ttc', async () => {
    const g = makeGas([P('p1', { bp: true }, 'female'), P('p2', { bp: true, ttc: true }, 'female')]);
    for (const pid of ['p1', 'p2']) { g.call('getAll', [], pid); g.call('saveSettings', [{ sup_list: [...SUP, { id: 'Sg7h8', name: 'รายการปิด', at: '10:00', on: false }] }], pid); }
    let st = g.call('pushStatus', [{ allowNoSub: true }]);
    expect(st.sup).toEqual([{ at: '08:00', left: 2 }, { at: '19:30', left: 1 }]);
    const text = JSON.stringify(st);
    for (const s of SUP) expect(text).not.toContain(s.name);
    expect(text).not.toContain('รายการปิด');
    g.call('saveSup', [{ date: GAS_TODAY, item_id: 'Sa1b2', taken: true }]);
    st = g.call('pushStatus', [{ allowNoSub: true }]);
    expect(st.sup).toEqual([{ at: '08:00', left: 1 }, { at: '19:30', left: 1 }]);
    expect(st.med.taken).toBe(false);
    expect('ttc' in st || 'bpToday' in st).toBe(false);
    const s2 = g.call('pushStatus', [{ allowNoSub: true }], 'p2');
    expect(s2.sup).toEqual([{ at: '08:00', left: 2 }, { at: '19:30', left: 1 }]);   // รายการแยกตามโปรไฟล์ ติ๊กของ p1 ไม่ข้ามมา
    expect(s2).toMatchObject({ ttc: true, bpToday: false });
    g.call('saveBp', [{ date: GAS_TODAY, slot: 'am', time: '07:30', sys1: 120, dia1: 80, pul1: 70, sys2: 118, dia2: 78, pul2: 70 }], 'p2');
    expect(g.call('pushStatus', [{ allowNoSub: true }], 'p2').bpToday).toBe(true);
    const g2 = makeGas([P('p1', { ttc: true })]);
    g2.call('getAll');
    const s3 = g2.call('pushStatus', [{ allowNoSub: true }]);
    expect(s3.ttc).toBe(true);
    expect('bpToday' in s3).toBe(false);
  });

  test('modes: แอปเก่าบันทึกโดยไม่มี ttc ไม่รีเซ็ต · ttc ยึดค่าโปรไฟล์แม้ชีต Settings มี modes เก่า', async () => {
    const g = makeGas([P('p1', { bp: true, ttc: true })]);
    g.call('getAll');
    g.call('saveProfile', [{ id: 'p1', modes: { bp: true, pcos: true, kb: false } }]);
    expect(g.call('listProfiles')[0].modes).toEqual({ bp: true, pcos: true, kb: false, ttc: true });
    g.call('saveSettings', [{ modes: { bp: true, pcos: true, kb: false } }]);
    expect(g.call('getAll').settings.modes.ttc).toBe(true);
    g.call('saveProfile', [{ id: 'p1', modes: { bp: true, pcos: true, kb: false, ttc: false } }]);
    expect(g.call('listProfiles')[0].modes.ttc).toBe(false);
    expect(g.call('getAll').settings.modes.ttc).toBe(false);
    const fresh = makeGas([{ id: 'p1', name: 'x', modes: { bp: true } }]);
    expect(fresh.call('listProfiles')[0].modes.ttc).toBe(false);
  });

  test('รอบเดือน: ใช้ได้เมื่อเปิด pcos หรือ ttc · add ส่งซ้ำไม่เบิ้ล · ทับช่วง/วันอนาคต/เปิดค้างเกิน 1 ถูกปฏิเสธ', async () => {
    const none = makeGas([P('p1')]); none.call('getAll');
    expect(none.fails('saveCycle', [{ action: 'add', cyc_id: 'Cabcd', start: '2026-10-01', end: '2026-10-05' }])).toBeTruthy();
    expect(none.call('getAll').cycle).toBeUndefined();
    const g = makeGas([P('p1', { ttc: true }, 'female')]); g.call('getAll');
    const add = (id, start, end) => g.call('saveCycle', [{ action: 'add', cyc_id: id, start, end }]);
    add('Cabcd', '2026-10-01', '2026-10-05');
    expect(add('Cabcd', '2026-10-01', '2026-10-05').saved.cyc_id).toBe('Cabcd');
    expect(g.call('getAll').cycle.length).toBe(1);
    add('Cefgh', '2026-10-30', '2026-11-03');
    expect(g.fails('saveCycle', [{ action: 'add', cyc_id: 'Cijkl', start: '2026-11-02', end: '2026-11-06' }])).toBeTruthy();
    expect(g.fails('saveCycle', [{ action: 'add', cyc_id: 'Cmnop', start: '2026-12-10', end: '2026-12-20' }])).toBeTruthy();
    expect(g.fails('saveCycle', [{ action: 'add', cyc_id: 'Cqrst', start: '2026-11-20' }])).toBeTruthy();
    expect(g.fails('saveCycle', [{ action: 'add', cyc_id: 'Cuvwx', start: '2026-11-10', end: '2026-11-08' }])).toBeTruthy();
    expect(g.call('getAll').cycle.length).toBe(2);
    expect(g.fails('saveCycle', [{ cyc_id: 'Cefgh', start: '2026-10-04', end: '2026-11-03' }])).toBeTruthy();   // แก้แล้วทับรอบแรก
    expect(g.call('saveCycle', [{ cyc_id: 'Cefgh', start: '2026-10-29', end: '2026-11-03' }]).saved.start).toBe('2026-10-29');
    g.call('saveCycle', [{ action: 'start', start: '2026-12-01' }]);
    expect(g.fails('saveCycle', [{ cyc_id: 'Cabcd', end: '' }])).toBeTruthy();   // เปิดค้างได้ไม่เกิน 1
    g.call('deleteCycle', ['Cabcd']);
    expect(g.call('getAll').cycle.length).toBe(2);
    const p = makeGas([P('p1', { pcos: true }, 'female')]); p.call('getAll');
    expect(p.call('saveCycle', [{ action: 'add', cyc_id: 'Cabcd', start: '2026-10-01', end: '2026-10-05' }]).saved.cyc_id).toBe('Cabcd');
  });

  test('Coach: ttcRule_ เฉพาะ ttc · p2Rule_ ผูกโหมด ไม่อ้างโปรไฟล์', async () => {
    const g = makeGas([P('p1')]);
    expect(g.run("ttcRule_({ modes: { ttc: false } })")).toBe('');
    const t = g.run("ttcRule_({ modes: { ttc: true } })");
    for (const w of ['ไม่เร่งลดแคล', 'ห้ามแนะนำขนาดยา', 'ห้ามวินิจฉัย', 'ห้ามทำนาย']) expect(t).toContain(w);
    expect(g.run("p2Rule_({ modes: {} })", 'p2')).toBe('');
    expect(g.run("p2Rule_({ modes: { bp: true, ttc: true } })", 'p9')).toContain('ความดันสูง + เตรียมมีบุตร');
    expect(fs.readFileSync(path.join(ROOT, 'gas', 'Coach.gs'), 'utf8')).not.toMatch(/PROFILE_ !== 'p2'/);
  });

  const food = (id, extra = {}) => ({ log_id: id, date: GAS_TODAY, time: '12:00', kind: 'food', meal: 'lunch', name: 'ข้าวผัดทดสอบ', kcal: 500, protein: 20, carb: 60, fat: 15, ...extra });
  const foods = g => g.call('getAll').log.filter(l => l.kind === 'food');

  test('กันจดซ้ำ: วัน+มื้อ+ชื่อ+แคลตรงกัน ต้องยืนยัน · force_dup บันทึกและไม่ลงชีต · แก้รายการเดิมผ่าน', async () => {
    const g = makeGas([P('p1')]);
    g.call('getAll');
    g.call('saveLog', [food('L1', { created_at: '2026-12-15 08:00:00' })]);
    expect(g.call('saveLog', [food('L2')])).toEqual({ ok: true, dup: true, confirm: true, log_id: 'L2', name: 'ข้าวผัดทดสอบ' });
    expect(foods(g)).toHaveLength(1);
    expect(g.call('saveLog', [food('L2', { force_dup: true })]).dup).toBeUndefined();
    expect(foods(g)).toHaveLength(2);
    expect(JSON.stringify(g.sheetsData)).not.toContain('force_dup');
    expect(g.call('saveLog', [food('L1', { qty: '1 จาน' })]).dup).toBeUndefined();   // แก้รายการเดิม
    expect(g.call('saveLog', [food('L2')]).dup).toBeUndefined();                     // ส่งซ้ำ id เดิม
    // คนละมื้อ/คนละแคล และจดเกิน 2 นาทีแล้ว = ไม่ซ้ำ
    const g2 = makeGas([P('p1')]);
    g2.call('getAll');
    g2.call('saveLog', [food('A', { created_at: '2026-12-15 08:00:00' })]);
    expect(g2.call('saveLog', [food('B', { meal: 'dinner', created_at: '2026-12-15 08:00:00' })]).dup).toBeUndefined();
    expect(g2.call('saveLog', [food('C', { kcal: 501, created_at: '2026-12-15 08:00:00' })]).dup).toBeUndefined();
    // กฎ 2 นาทีเดิม: ยืนยันได้เหมือนกัน
    g2.call('saveLog', [food('D', { name: 'นมทดสอบ', created_at: new Date(Date.now() + 7 * 36e5).toISOString().slice(0, 19).replace('T', ' ') })]);
    expect(g2.call('saveLog', [food('E', { name: 'นมทดสอบ', kcal: 90 })]).confirm).toBe(true);
    expect(g2.call('saveLog', [food('E', { name: 'นมทดสอบ', kcal: 90, force_dup: true })]).dup).toBeUndefined();
  });

  test('กันจดซ้ำในแชต: ส่งรายการค้างกลับ (pending) · แทนที่รายการเดิมไม่ถือว่าซ้ำ', async () => {
    const g = makeGas([P('p1')]);
    g.call('getAll');
    const say = (text, data) => { g.ctx.__ai = JSON.stringify(data); g.run('geminiCall_ = () => __ai; fastFood_ = () => null'); return g.call('coachSend', [text]); };
    const e = { kind: 'food', meal: 'lunch', name: 'ข้าวผัดทดสอบ', kcal: 500, protein: 20, carb: 60, fat: 15 };
    say('กินข้าวผัดตอนเที่ยง', { reply: 'จดแล้ว', entries: [e] });
    expect(foods(g)).toHaveLength(1);
    // แก้ข้อความล่าสุด: ค่าใหม่เท่าแถวที่กำลังถูกแทน ต้องไม่ติดซ้ำ
    const again = say('แก้ข้าวผัดเป็นจานเดียว', { reply: 'แก้แล้ว', replace_last: true, entries: [e] });
    expect(again.pending || []).toEqual([]);
    expect(foods(g)).toHaveLength(1);
    const d = say('กินข้าวผัดเที่ยง', { reply: 'จดแล้ว', entries: [e] });
    expect(foods(g)).toHaveLength(1);
    expect(d.pending).toHaveLength(1);
    expect(d.pending[0]).toMatchObject({ name: 'ข้าวผัดทดสอบ', kcal: 500, meal: 'lunch' });
    expect(g.call('saveLog', [Object.assign({}, d.pending[0], { force_dup: true })]).dup).toBeUndefined();
  });

  test('เวลากิน: ไม่ได้บอกเวลา = ไม่เชื่อ AI · วันอื่นตามมื้อ · มื้อที่ผ่านไปแล้วตามมื้อ · ไม่เป็นอนาคต', async () => {
    const g = makeGas([P('p1')]);
    const t = (meal, text, now = '13:00', date = GAS_TODAY, time = '03:33') => g.run(`entryTime_(${JSON.stringify({ kind: 'food', meal, date, time })}, ${JSON.stringify(text)}, '${GAS_TODAY}', '${now}', null)`);
    expect(t('lunch', 'กินข้าว')).toBe('13:00');
    expect(t('breakfast', 'มื้อเช้ากินโจ๊ก')).toBe('08:00');
    expect(t('dinner', 'มื้อเย็นกินข้าว', '10:00')).toBe('10:00');
    for (const [meal, hm] of [['breakfast', '08:00'], ['lunch', '12:00'], ['dinner', '18:30'], ['snack', '15:00']]) expect(t(meal, 'เมื่อวานกินข้าว', '13:00', '2026-12-14')).toBe(hm);
    expect(t('lunch', 'กินข้าวตอน 11:15', '13:00', GAS_TODAY, '11:15')).toBe('11:15');
    expect(t('dinner', 'กินตอนสองทุ่ม', '23:00', GAS_TODAY, '20:00')).toBe('20:00');
    // ทางลัด fastFood_ ใช้กติกาเดียวกัน: created_at = เวลาพิมพ์
    g.call('getAll');
    g.ctx.__f = { kind: 'food', meal: 'breakfast', name: 'โจ๊กทดสอบ', kcal: 300, protein: 10, carb: 40, fat: 8 };
    g.run('fastFood_ = () => __f');
    g.call('coachSend', ['มื้อเช้า โจ๊กทดสอบ']);
    expect(foods(g)[0]).toMatchObject({ time: '08:00', created_at: '2026-12-15 12:00:00' });
  });

  test('HRV/Garmin: คอลัมน์ hrv_7d_status ต่อท้ายชีตเดิมโดยแถวเก่าไม่ขยับ · ไม่ส่งมาใช้ hrv_status', async () => {
    const g = makeGas([P('p1')]);
    const head = g.run('SH_.DAILY.head'), name = g.run('SH_.DAILY.name');
    expect(head.slice(-2)).toEqual(['gm_dev_at', 'hrv_7d_status']);
    const oldHead = head.slice(0, -1), row = oldHead.map(h => h === 'date' ? '2026-12-01' : h === 'rhr' ? 61 : '');
    g.sheetsData[name] = [oldHead.slice(), row.slice()];
    g.call('getAll');
    g.call('importGarmin', [{ days: [{ date: '2026-12-14', hrv_status: 'LOW' }, { date: GAS_TODAY, hrv_status: 'LOW', hrv_7d_status: 'POOR' }] }]);
    expect(g.sheetsData[name][0]).toEqual(head);
    expect(g.sheetsData[name][1].slice(0, oldHead.length)).toEqual(row);
    const daily = Object.fromEntries(g.call('getAll').daily.map(x => [x.date, x]));
    expect(daily['2026-12-14'].hrv_7d_status).toBe('LOW');
    expect(daily[GAS_TODAY].hrv_7d_status).toBe('POOR');
  });

  test('โค้ช: Garmin ค้างเกิน 48 ชม. มีบรรทัดเตือน (48 ชม. พอดีไม่เตือน)', async () => {
    const text = at => { const g = makeGas([P('p1')]); g.call('getAll'); g.run(`dailyPut_('2026-12-13', { garmin_at: '${at}' })`); return g.run(`coachContext_(settings_(), [], '${GAS_TODAY}').text`); };
    expect(text('2026-12-13 11:59')).toContain('48 ชม.');
    expect(text('2026-12-13 12:00')).not.toContain('48 ชม.');
  });

  test('โค้ช: กฎฝึกตรงหน้าเว็บ (ด่าน 7 ข้อ · ปั่น 1.3–1.5 เท่า · IF 14:10) · สวิตช์วิ่งยาวเฉพาะเฟส 3–4', async () => {
    const g = makeGas([P('p1')]);
    const rule = ph => g.run(`trainRule_({ train_phase: ${ph} }, { lo: 1, hi: 2, bikeLo: 1, bikeHi: 2, rhr: 63 })`);
    for (const w of ['7 ข้อ', 'Wall Sit', 'Seated/Bent-Knee Calf Raise', '1.3–1.5 เท่า', '60–75 นาที', 'IF 14:10', '20:00']) expect(rule(1)).toContain(w);
    expect(rule(2)).toContain('เปิดใช้ในเฟส 3–4');
    expect(rule(3)).toContain('เปิดสวิตช์ "วันนี้วิ่งยาว"');
    const push = fs.readFileSync(path.join(ROOT, 'gas', 'Push.gs'), 'utf8');
    expect(push).toContain("|| '20:00', goal: num_(s.if_goal) || 14");
  });
});

// ---------- ใบ C: อาหารเสริม · หลอดเป้าน้ำหนัก · โหมด ttc · ประวัติรอบ ----------
test.describe('หน้าจอ: อาหารเสริม / เป้าน้ำหนัก / ttc', () => {
  const SUPL = [{ id: 'Sa1b2', name: 'รายการทดสอบ ก', at: '19:30', on: true }, { id: 'Sc3d4', name: 'รายการทดสอบ ข', at: '08:00', on: true }, { id: 'Se5f6', name: 'รายการปิด', at: '10:00', on: false }];
  // ตั้งค่าโปรไฟล์/ค่า Settings หลังโหลด แล้ววาดใหม่ · sync ถูกดักไว้ ไม่ยิง API
  async function setup(page, { sex = 'female', modes = {}, settings = {} } = {}) {
    const problems = await openApp(page);
    await page.evaluate(({ sex, modes, settings }) => {
      window.__sync = [];
      sync = (fn, args, local) => { window.__sync.push({ fn, args }); if (local) local(); };
      D.profiles = [{ id: 'p1', name: 'ทดสอบ', sex, modes: Object.assign({ bp: false, pcos: false, kb: false, ttc: false }, modes) }];
      D.settings = Object.assign({}, D.settings, { sex }, settings);
      D.sup = []; D.cycle = [];
      tab = 'today'; render();
    }, { sex, modes, settings });
    return problems;
  }
  const calls = page => page.evaluate(() => window.__sync);

  test('wpProgress: ค่าตามสเปก 80→76', async ({ page }) => {
    await openApp(page);
    const r = await page.evaluate(() => [80, 78, 76, 82, 70].map(x => wpProgress(80, 76, x)).concat([wpProgress(80, 80, 79), wpProgress(80, 85, 79)]));
    expect(r).toEqual([0, 50, 100, 0, 100, null, null]);
  });

  test('sup_list ว่าง = ไม่มีการ์ดอาหารเสริม (เหมือนเดิม) · ttc ปิด = ไม่มีเช็กลิสต์/หน้ายิ้ม', async ({ page }) => {
    const problems = await setup(page);
    await expect(page.locator('#supcard')).toHaveCount(0);
    await expect(page.locator('#ttccard')).toHaveCount(0);
    await expect(page.locator('#cyccard')).toHaveCount(0);
    await expect(page.locator('#app')).not.toContainText('หน้ายิ้ม');
    await expect(page.locator('#app')).not.toContainText('ตั้งครรภ์');
    expect(problems).toEqual([]);
  });

  test('การ์ดอาหารเสริม: ปิลเรียงตามเวลา · แตะซ้ำย้อนได้ · ครบแล้วพับเป็นแถบเขียวแตะกางแก้ได้ · เพิ่มเองได้ ≤6 รายการ', async ({ page }) => {
    await setup(page, { sex: 'male', settings: { sup_list: SUPL } });
    const names = await page.locator('#supcard .sup-pill b').allTextContents();
    expect(names).toEqual(['รายการทดสอบ ข', 'รายการทดสอบ ก']);
    const boxes = await page.locator('#supcard .sup-pill').evaluateAll(els => els.map(e => e.getBoundingClientRect()).map(r => [r.width, r.height]));
    boxes.forEach(([w, h]) => { expect(w).toBeGreaterThanOrEqual(44); expect(h).toBeGreaterThanOrEqual(44); });
    // ติ๊กตัวแรกและแตะซ้ำเพื่อย้อนกลับ
    await page.locator('#supcard .sup-pill').nth(0).click();
    await expect(page.locator('#supcard .sup-pill.on')).toHaveCount(1);
    expect((await calls(page)).pop()).toMatchObject({ fn: 'saveSup', args: [{ item_id: 'Sc3d4', taken: true }] });
    await page.locator('#supcard .sup-pill').nth(0).click();
    await expect(page.locator('#supcard .sup-pill.on')).toHaveCount(0);
    expect((await calls(page)).pop()).toMatchObject({ fn: 'saveSup', args: [{ item_id: 'Sc3d4', taken: false }] });
    // ติ๊กครบทุกตัว → พับเป็นแถบเขียว → แตะกางออกมาแก้ได้
    await page.locator('#supcard .sup-pill').nth(0).click();
    await page.locator('#supcard .sup-pill').nth(1).click();
    await expect(page.locator('#supcard .sup-done-bar')).toContainText('ครบแล้ว (2/2)');
    await page.locator('#supcard .sup-done-bar').click();
    await expect(page.locator('#supcard .sup-pill.on')).toHaveCount(2);
    // กด "+ เพิ่ม" เชื่อมระบบ sup_list เดิม
    await page.locator('#supcard .sup-add-btn').click();
    await page.locator('#supNameIn').fill('รายการเพิ่มใหม่');
    await page.locator('#supcard .sup-form button', { hasText: 'บันทึก' }).click();
    expect((await calls(page)).pop()).toMatchObject({ fn: 'saveSettings' });
    await expect(page.locator('#supcard .sup-pill')).toHaveCount(3);
    await expect(page.locator('#app')).not.toContainText('ตั้งครรภ์');
    await expect(page.locator('#app')).not.toContainText('หน้ายิ้ม');
  });

  test('หลอดเป้าน้ำหนัก: ยังไม่ตั้ง → ปุ่มตั้งเป้า เติมค่าจากเฉลี่ย 7 วัน (ttc = ×0.95) แก้ได้ก่อนบันทึก', async ({ page }) => {
    await setup(page, { modes: { ttc: true } });
    await expect(page.locator('#wpcard')).toContainText('ตั้งเป้าน้ำหนัก');
    await page.locator('#wpcard button', { hasText: 'ตั้งเป้าน้ำหนัก' }).click();
    const [w0, goal] = await page.locator('#wpcard input').evaluateAll(els => els.map(e => e.value));
    expect([w0, goal]).toEqual(['99', '94.1']);
    await page.locator('#wpcard input').nth(1).fill('95');
    await page.locator('#wpcard input').nth(1).blur();
    await page.locator('#wpcard button', { hasText: 'บันทึกเป้า' }).click();
    expect((await calls(page)).pop()).toMatchObject({ fn: 'saveSettings', args: [{ wp_w0: 99, wp_goal: 95 }] });
    await expect(page.locator('#wpcard')).toContainText('เหลืออีก 4 กก.');
    await expect(page.locator('#wpcard')).toContainText('เป้านี้ตั้งเอง ไม่ใช่เกณฑ์ของ Clearblue');
    await expect(page.locator('#wpcard .wp-bar')).toHaveAttribute('aria-valuenow', '0');
  });

  test('หลอดเป้าน้ำหนัก: หน้าแรกแสดงแนวโน้ม 14 วัน+หลอดเป้า · ใช้ goal_weight · ถึงเป้าต่างกันระหว่าง ttc กับปกติ · ไม่มีน้ำหนัก 7 วัน = ชวนชั่ง', async ({ page }) => {
    await setup(page, { sex: 'male', settings: { goal_weight: 90 } });
    await expect(page.locator('#wpcard')).toHaveCount(1);
    await expect(page.locator('#wpcard')).toContainText('แนวโน้ม 14 วัน');
    await page.locator('#wpcard button', { hasText: 'ตั้งเป้าน้ำหนัก' }).click();
    expect(await page.locator('#wpcard input').evaluateAll(els => els.map(e => e.value))).toEqual(['99', '90']);
    await page.evaluate(() => { WP = null; D.settings.wp_w0 = 104; D.settings.wp_goal = 99; render(); });
    await expect(page.locator('#wpcard')).toContainText('ถึงเป้าแล้ว 🎉 ตั้งเป้าถัดไปได้');
    await expect(page.locator('#wpcard')).not.toContainText('ตั้งครรภ์');
    await page.evaluate(() => { D.profiles[0].modes.ttc = true; render(); });
    await expect(page.locator('#wpcard')).toContainText('ถึงเป้าแล้ว คุยกับหมอเรื่องเริ่มตรวจหน้ายิ้มได้');
    await page.evaluate(() => { D.log = D.log.filter(l => l.kind !== 'weight' || l.date < addDays(todayIso(), -10)); render(); });
    await expect(page.locator('#wpcard')).toContainText('ยังไม่มีน้ำหนักใน 7 วัน');
    await expect(page.locator('#wpcard .wp-bar')).toHaveCount(0);
  });

  test('หน้าแรกใหม่ (p2 / โหมด ttc): หัวโทนอ่อนโยน · 3 แถบแมโคร · แถวน้ำ/IF · กล่องดูแลเฉพาะตัวพับใต้โฟกัส · Apple Watch', async ({ page }) => {
    const problems = await setup(page, { sex: 'female', modes: { ttc: true, bp: true, pcos: true }, settings: { sup_list: SUPL } });
    await page.evaluate(() => {
      localStorage.setItem('lp_profile', 'p2');
      D.profiles = [{ id: 'p2', name: 'โปรไฟล์ 2', sex: 'female', modes: { bp: true, pcos: true, kb: false, ttc: true } }];
      tab = 'today'; render();
    });
    await expect(page.locator('#app .h-hero.ttc')).toBeVisible();
    await expect(page.locator('#app .h-hero .hm-row')).toHaveCount(3);
    await expect(page.locator('#hb_water')).toBeVisible();
    await expect(page.locator('#hb_if')).toBeVisible();
    await expect(page.locator('#supcard .sup-pill')).toHaveCount(2);
    await expect(page.locator('#bpcard')).toBeVisible();
    await expect(page.locator('#cyccard')).toBeVisible();
    await expect(page.locator('#ttccard')).toBeVisible();
    await expect(page.locator('#app .tdl-body')).toHaveCount(0);
    await expect(page.locator('#app .tdl-row')).toHaveCount(10);
    // ดูแลเฉพาะตัวอยู่ใต้โฟกัสวันนี้ (#wpcard)
    const [wpY, bpY] = await page.evaluate(() => ['#wpcard', '#bpcard'].map(s => document.querySelector(s).getBoundingClientRect().top));
    expect(bpY).toBeGreaterThan(wpY);
    await page.locator('#ttccard .tdl-row').click();
    await expect(page.locator('#ttccard')).toContainText('เตือนวัดความดัน 19:00 น.');
    await expect(page.locator('#ttccard .ttcrow')).toHaveCount(6);
    await expect(page.locator('#wpcard')).not.toContainText('ด่านวิ่ง');
    expect(await page.evaluate(() => { const a = document.getElementById('app'); return a.scrollWidth - a.clientWidth; })).toBeLessThanOrEqual(0);
    expect(problems).toEqual([]);
  });

  test('ttc เปิด: เช็กลิสต์หมอ 6 ข้อ + ข้อความคงที่ · ไม่มีปุ่มตรวจหน้ายิ้ม · การ์ดรอบเดือนใบเดียวแม้เปิด pcos ด้วย', async ({ page }) => {
    await setup(page, { modes: { ttc: true, pcos: true } });
    await expect(page.locator('#cyccard')).toHaveCount(1);
    await expect(page.locator('#ttccard')).toContainText('(0/6)');
    await page.locator('#ttccard .tdl-row').click();
    await expect(page.locator('#ttccard .ttcrow')).toHaveCount(6);
    await expect(page.locator('#ttccard')).toContainText('ห้ามหยุดยาเอง');
    await expect(page.locator('#ttccard')).toContainText('อาจตั้งครรภ์ ให้ติดต่อแพทย์เรื่องยาทันที');
    await expect(page.locator('#app button', { hasText: /หน้ายิ้ม/ })).toHaveCount(0);
    await page.locator('#ttccard .ttcrow').first().click();
    expect((await calls(page)).pop()).toMatchObject({ fn: 'saveSettings', args: [{ ttc_chk: { bpmed: true } }] });
    await expect(page.locator('#ttccard .ttcrow.on')).toHaveCount(1);
  });

  test('การ์ดรอบเดือนผูกกับโหมด ttc (ไม่ใช่ p2) · หน้าประวัติรอบ: ความยาวรอบ วันมีประจำเดือน สั้น/ยาวสุด กำลังนับ ไม่ทำนาย', async ({ page }) => {
    await setup(page, { modes: { ttc: true } });
    await page.evaluate(() => {
      D.cycle = [{ cyc_id: 'C1', start: '2026-09-01', end: '2026-09-05' }, { cyc_id: 'C2', start: '2026-09-30', end: '2026-10-03' }, { cyc_id: 'C3', start: '2026-11-02', end: '2026-11-06' }, { cyc_id: 'C4', start: '2026-12-10', end: '' }];
      render();
    });
    await page.locator('#cyccard .tdl-row').click();
    await page.locator('#cyccard .cyc-hist').click();
    expect(await page.evaluate(() => tab)).toBe('cyc');
    const txt = await page.locator('#app').innerText();
    expect(txt).toContain('ความยาวรอบ 29 วัน');   // 1 ก.ย. → 30 ก.ย.
    expect(txt).toContain('ความยาวรอบ 33 วัน');   // 30 ก.ย. → 2 พ.ย.
    expect(txt).toContain('ความยาวรอบ 38 วัน');   // 2 พ.ย. → 10 ธ.ค.
    expect(txt).toContain('ประจำเดือน 5 วัน');
    expect(txt).toContain('กำลังนับ');
    await expect(page.locator('.cycsum')).toContainText('29 วัน');
    await expect(page.locator('.cycsum')).toContainText('38 วัน');
    expect(txt).toContain('ใช้จดบันทึก ไม่ใช่การวินิจฉัย ห้ามใช้คุมกำเนิด');
    expect(txt).not.toMatch(/ทำนาย|รอบหน้า|คาดว่า|ไข่ตก/);
    await checkScreen(page, 'cyc');
  });

  test('ประวัติรอบ: เพิ่มย้อนหลัง/ลบมีถามก่อน · ทับช่วงเดิมและวันอนาคตถูกปฏิเสธ', async ({ page }) => {
    await setup(page, { modes: { ttc: true } });
    await page.evaluate(() => { D.cycle = [{ cyc_id: 'C1', start: '2026-11-02', end: '2026-11-06' }]; go('cyc'); });
    const fill = async (a, b) => { await page.locator('.bpcard input[type=date]').nth(0).fill(a); await page.locator('.bpcard input[type=date]').nth(1).fill(b); };
    await page.locator('button', { hasText: 'เพิ่มรอบย้อนหลัง' }).click();
    await fill('2026-11-05', '2026-11-08');
    await page.locator('button', { hasText: /^บันทึก$/ }).click();
    expect((await calls(page)).filter(c => c.fn === 'saveCycle')).toHaveLength(0);   // ทับช่วง
    await fill('2026-12-20', '2026-12-25');
    await page.locator('button', { hasText: /^บันทึก$/ }).click();
    expect((await calls(page)).filter(c => c.fn === 'saveCycle')).toHaveLength(0);   // อนาคต
    await fill('2026-10-04', '2026-10-08');
    await page.locator('button', { hasText: /^บันทึก$/ }).click();
    expect((await calls(page)).pop()).toMatchObject({ fn: 'saveCycle', args: [{ action: 'add', start: '2026-10-04', end: '2026-10-08' }] });
    expect(await page.evaluate(() => D.cycle.length)).toBe(2);
    let asked = 0;
    page.removeAllListeners('dialog');
    page.on('dialog', d => { asked++; d.dismiss(); });
    await page.locator('.cycrow button', { hasText: 'ลบ' }).first().click();
    expect(asked).toBe(1);
    expect(await page.evaluate(() => D.cycle.length)).toBe(2);
    page.removeAllListeners('dialog');
    page.on('dialog', d => d.accept());
    await page.locator('.cycrow button', { hasText: 'ลบ' }).first().click();
    expect(await page.evaluate(() => D.cycle.length)).toBe(1);
    expect((await calls(page)).pop().fn).toBe('deleteCycle');
  });

  test('ตั้งค่า: สวิตช์ ttc เฉพาะเพศหญิง · แก้รายการอาหารเสริม (เพิ่ม/ปิด/ลบ/เวลา) ส่งแบบตรวจแล้ว · รายการแยกตามโปรไฟล์', async ({ page }) => {
    await setup(page, { sex: 'male' });
    await page.evaluate(() => go('set'));
    await expect(page.locator('#app')).not.toContainText('เตรียมมีบุตร');
    await page.evaluate(() => { D.profiles[0].sex = 'female'; D.settings.sex = 'female'; SS = null; render(); });
    await expect(page.locator('#app')).toContainText('เตรียมมีบุตร');
    await page.locator('button', { hasText: '＋ เพิ่มรายการ' }).click();
    await page.locator('.suped input').first().fill('รายการทดสอบ ก');
    await page.locator('.suped input').first().blur();
    await page.locator('.suped select').first().selectOption('20:30');
    await page.locator('.suped .supsw').first().click();
    expect(await page.evaluate(() => SS.sup_list)).toMatchObject([{ name: 'รายการทดสอบ ก', at: '20:30', on: false }]);
    for (let i = 0; i < 8; i++) if (await page.locator('button', { hasText: '＋ เพิ่มรายการ' }).count()) await page.locator('button', { hasText: '＋ เพิ่มรายการ' }).click();
    expect(await page.locator('.suped').count()).toBe(6);
    await page.locator('.suped .supx').nth(5).click();
    expect(await page.locator('.suped').count()).toBe(5);
    // รายการที่ชื่อว่างต้องไม่ถูกส่ง
    const before = (await calls(page)).length;
    page.removeAllListeners('dialog'); let msg = '';
    page.on('dialog', d => { msg = d.message(); d.dismiss(); });
    await page.evaluate(() => saveSet());
    expect(msg).toContain('ชื่ออาหารเสริม');
    expect((await calls(page)).length).toBe(before);
    // เวลานอกช่วง
    await page.evaluate(() => { SS.sup_list = [{ id: 'Sx1y2', name: 'รายการทดสอบ ก', at: '22:00', on: true }]; });
    await page.evaluate(() => saveSet());
    expect(msg).toContain('07:00–21:00');
    // โปรไฟล์อื่น: รายการไม่ปนกัน
    await page.evaluate(() => { SS = null; D.settings.sup_list = []; tab = 'today'; render(); });
    await expect(page.locator('#supcard')).toHaveCount(0);
  });

  test('อาหารเสริมว่าง: มีแถวเพิ่มในสุขภาพ & ติดตาม (ไม่ชน #supcard) และกดเพิ่มรายการแรกได้', async ({ page }) => {
    await setup(page, { sex: 'male' });
    await expect(page.locator('#supcard')).toHaveCount(0);
    const row = page.locator('#app .hg-wrap .tdl-row', { hasText: 'อาหารเสริม' });
    await expect(row).toContainText('ยังไม่มีรายการ · กดเพิ่ม');
    await row.click();
    await page.locator('#supNameIn').fill('รายการแรกทดสอบ');
    await page.locator('#app .hg-wrap .sup-form button', { hasText: 'บันทึก' }).click();
    expect((await calls(page)).pop()).toMatchObject({ fn: 'saveSettings' });
    await expect(page.locator('#supcard .sup-pill')).toHaveCount(1);
    await expect(page.locator('#app .hg-wrap .tdl-row', { hasText: 'อาหารเสริม' })).toHaveCount(0);
  });

  test('โปรไฟล์ไม่มี Garmin (!hasGarmin): แถวร่างกายแสดง Apple Watch โดยไม่มีคำว่า Garmin และกางดูได้', async ({ page }) => {
    await setup(page, { sex: 'female', modes: { ttc: true } });
    await page.evaluate(() => {
      localStorage.setItem('lp_profile', 'p2');
      D.profiles = [{ id: 'p2', name: 'โปรไฟล์ 2', sex: 'female', modes: { bp: true, pcos: true, kb: false, ttc: true } }];
      tab = 'today'; render();
    });
    const watchRow = page.locator('#app .hg-wrap .tdl-row', { hasText: 'Apple Watch' });
    await expect(watchRow).toHaveCount(1);
    await expect(page.locator('#app .hg-wrap')).not.toContainText('Garmin');
    await watchRow.click();
    await expect(page.locator('#app .hg-wrap .tdl-body')).toContainText('Apple Health');
    await expect(page.locator('#app .hg-wrap .tdl-body')).not.toContainText('Garmin');
  });

  test('ลิงก์ sup=1&p= และ bp=1&p= เลื่อนไปการ์ดที่ถูกต้อง เหมือน med=1', async ({ page }) => {
    await setup(page, { sex: 'male', modes: { bp: true }, settings: { sup_list: SUPL } });
    await page.evaluate(() => { document.getElementById('app').scrollTop = 0; });
    await page.evaluate(() => openLink('?sup=1&p=p1', true));
    await expect(page.locator('#supcard')).toBeInViewport();
    await page.evaluate(() => { document.getElementById('app').scrollTop = 0; });
    await page.evaluate(() => openLink('?bp=1&p=p1', true));
    await expect(page.locator('#bpcard')).toBeInViewport();
    expect(await page.evaluate(() => location.search)).toBe('');
  });

  for (const w of [320, 390, 430]) {
    test(`ไม่ล้นจอที่ ${w}px (การ์ดใหม่ทั้งหมด)`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: 800 });
      await setup(page, { modes: { ttc: true, pcos: true, bp: true }, settings: { sup_list: SUPL, wp_w0: 99, wp_goal: 90 } });
      await page.evaluate(() => { D.cycle = [{ cyc_id: 'C1', start: '2026-12-10', end: '' }]; render(); });
      for (const t of ['today', 'cyc', 'set']) {
        await page.evaluate(t => { tab = t; render(); }, t);
        const over = await page.evaluate(() => { const a = document.getElementById('app'); return a.scrollWidth - a.clientWidth; });
        expect(over, 'ล้นแนวนอนในหน้า ' + t).toBeLessThanOrEqual(0);
      }
      await page.evaluate(() => { tab = 'today'; render(); });
      expect(await smallButtons(page)).toEqual([]);
    });
  }
});

test.describe('หน้าฝึกใหม่: แถบย่อ 7 วัน/เฟส · รูปการ์ตูน flatSvg ครบ · แท็บแผน·อุปกรณ์ · โหมด KB', () => {
  test('หน้าฝึก p1: แท็บย่อย, แถบย่อ 7 วัน/เฟส, รูป flatSvg ครบทุกท่า, ย้ายอุปกรณ์ไปแผน, คาร์ดิโอพับ + ล่าสุด 3 รายการ', async ({ page }) => {
    const pr = await openApp(page, { noFonts: true });
    await page.evaluate(td => {
      Object.assign(D.settings, { eq_ok: true, equip: ['db', 'bench', 'bar', 'sand'], train_days: [1, 3, 5], train_phase: 1, plan_start: td });
      D.settings.plan = templatePlan();
      D.log = [1, 2, 3, 4, 5].map(i => ({ log_id: 'EX' + i, date: addDays(td, -i), time: '07:00', kind: 'exercise', name: 'เดินเร็ว ' + i, minutes: 20 + i, kcal: 120 + i * 10 }));
      tSeg = 'today'; tWkOpen = false; tPhaseOpen = false; tCardioOpen = false; eqEdit = false; W = null;
      tab = 'train'; render();
    }, TODAY);

    // 1) แท็บย่อยครบ 3 แท็บ
    await expect(page.locator('#app .t-seg button')).toHaveText(['วันนี้', 'แผน · อุปกรณ์', 'ท่าทั้งหมด']);

    // 2) แถบย่อ 7 วัน พับอยู่ก่อน แตะแล้วกางกราฟแท่ง 7 วัน
    await expect(page.locator('#app .t-wk-bar .actbars')).toHaveCount(0);
    await page.locator('#app .t-wk-bar .t-strip-hd').click();
    await expect(page.locator('#app .t-wk-bar .actbars > div')).toHaveCount(7);
    await page.locator('#app .t-wk-bar .t-strip-hd').click();
    await expect(page.locator('#app .t-wk-bar .actbars')).toHaveCount(0);

    // 3) แถบย่อ เฟส 1/4 พับอยู่ก่อน แตะกางดูรายละเอียด Zone 2 / ด่านวิ่ง + ปุ่มคู่มือ
    await expect(page.locator('#app .t-phase-body')).toHaveCount(0);
    await page.locator('#app .t-phase-hd').click();
    await expect(page.locator('#app .t-phase-body')).toContainText('HR Zone 2');
    await page.locator('#app .t-phase-hd').click();

    // 4) โปรแกรมเวทวันนี้ + ปุ่มเริ่มฝึก + รูปการ์ตูน flatSvg (เสื้อกล้ามแดง #D9452B กางเกงดำ #26292C) ครบทุกท่า
    const dayCount = await page.evaluate(() => plan().days[nextDayIdx()].items.length);
    await expect(page.locator('#app .today-w .trow')).toHaveCount(dayCount);
    await expect(page.locator('#app .today-w .trow .exfig svg')).toHaveCount(dayCount);
    const flatColors = await page.evaluate(() => Array.from(document.querySelectorAll('#app .today-w .trow .exfig svg')).every(svg => {
      const h = svg.innerHTML;
      return h.includes('#D9452B') && h.includes('#26292C');
    }));
    expect(flatColors).toBe(true);
    await expect(page.locator('#app .today-w .startbtn')).toBeVisible();

    // 5) อุปกรณ์และวันฝึกไม่คั่นกลางหน้า "วันนี้" แต่อยู่ในแท็บ "แผน · อุปกรณ์"
    await expect(page.locator('#app .t-eq-card')).toHaveCount(0);
    await page.locator('#app .t-seg button', { hasText: 'แผน · อุปกรณ์' }).click();
    await expect(page.locator('#app .t-eq-card')).toBeVisible();
    await page.locator('#app .t-eq-tog').click();
    await expect(page.locator('#app .t-eq-edit')).toBeVisible();
    await page.locator('#app .t-seg button', { hasText: 'วันนี้' }).click();

    // 6) คาร์ดิโอ/ปั่นพับได้ + ประวัติล่าสุดไม่เกิน 3 รายการ
    await expect(page.locator('#app .t-cardio-bar .exq')).toHaveCount(0);
    await page.locator('#app .t-cardio-bar .t-strip-hd').click();
    await expect(page.locator('#app .t-cardio-bar .exq button')).toHaveCount(3);
    await expect(page.locator('#app .t-cardio-bar .t-bike-btn')).toHaveCount(3);
    await expect(page.locator('#app .t-recent .row')).toHaveCount(3);

    // 7) กดเริ่มฝึกเข้าหน้ากำลังฝึก (workoutHtml) นับเซ็ตได้เหมือนเดิม
    await page.locator('#app .today-w .startbtn').click();
    await expect(page.locator('#app .wex').first()).toBeVisible();
    await expect(page.locator('#app .wex .cir').first()).toBeVisible();
    await page.evaluate(() => { W = null; saveW(); render(); });

    // 8) ไม่ล้นจอแนวนอนที่ 320 / 390 / 430px
    for (const w of [320, 390, 430]) {
      await page.setViewportSize({ width: w, height: 800 });
      const over = await page.evaluate(() => { const a = document.getElementById('app'); return a.scrollWidth - a.clientWidth; });
      expect(over, 'หน้าฝึกล้นแนวนอนที่ ' + w + 'px').toBeLessThanOrEqual(0);
    }
    expect(pr).toEqual([]);
  });

  test('หน้าฝึก p2 โหมดคลิป Kettlebell: แสดงแถบ 7 วัน + การ์ดคลิป โดยไม่โชว์เฟส/แท็บเวท', async ({ page }) => {
    const pr = await openApp(page, { noFonts: true });
    await page.evaluate(() => {
      localStorage.setItem('lp_profile', 'p2');
      D.profiles = [{ id: 'p2', name: 'โปรไฟล์ 2', sex: 'female', modes: { bp: false, pcos: false, kb: true, ttc: false } }];
      W = null; tWkOpen = false;
      tab = 'train'; render();
    });
    await expect(page.locator('#app .t-seg')).toHaveCount(0);
    await expect(page.locator('#app .t-phase-bar')).toHaveCount(0);
    await expect(page.locator('#app .t-wk-bar')).toBeVisible();
    await expect(page.locator('#app')).toContainText('ออกกำลังตามคลิป Kettlebell');
    expect(pr).toEqual([]);
  });
});

// ข้อมูลสมมติล้วน
test.describe('กล่องรอโค้ช + จดเร็ว', () => {
  const reply = (id, model) => ({ delta: true, logAdd: [], chat: [
    { msg_id: id, role: 'user', text: 'ทดสอบ', at: TODAY + ' 12:00:00' },
    { msg_id: id + 'R', role: 'model', text: 'ตอบสมมติ ' + id, at: TODAY + ' 12:00:05', log_ids: '' }],
    sent: { msg_id: id, entries: 0, model, ms: { prep: 10, ai: 0, write: 1000, total: 1100 } } });
  const startWait = (page, n = 0) => page.evaluate(nn => { D.gemini = 'k'; go('coach'); pending = { text: 'ทดสอบ', n: nn, t0: Date.now() }; render(); startWaitTick(); }, n);
  const ageWait = (page, sec) => page.evaluate(s => { pending.t0 = Date.now() - s * 1000; }, sec);

  test('3 ขั้นตามเวลา · ช้ากว่าปกติ · ยกเลิกโผล่ที่ 18 วิ · tick ไม่ render ทั้งหน้า · ไม่ล้น 390px', async ({ page }) => {
    const pr = await openApp(page);
    await startWait(page);
    await page.waitForFunction(() => apiLive === 0 && tipState !== 'loading');
    await page.evaluate(() => { document.querySelector('.waitbox').dataset.keep = '1'; });
    const stat = page.locator('#waitStat'), on = page.locator('.wstep.on'), cancel = page.locator('#waitCancel');
    await expect(page.locator('.wstep')).toHaveCount(3);
    await expect(stat).toHaveText('น่าจะกำลังส่งข้อความ… 0 วิ · ปกติ 5–12 วิ');
    await ageWait(page, 5);
    await expect(stat).toContainText('น่าจะกำลังคิดแคล… 5 วิ');
    await expect(on).toContainText('โค้ชคิดแคล');
    await ageWait(page, 11);
    await expect(on).toContainText('บันทึก');
    await ageWait(page, 17);
    await expect(stat).toHaveText('ช้ากว่าปกติ 17 วิ · ปกติ 5–12 วิ');
    await expect(cancel).toBeHidden();
    await ageWait(page, 18);
    await expect(cancel).toBeVisible();
    expect((await cancel.boundingBox()).height).toBeGreaterThanOrEqual(44);
    await expect(page.locator('.waitbox')).toHaveAttribute('data-keep', '1');
    expect(await page.evaluate(() => { const a = document.getElementById('app'), r = document.querySelector('.waitbox').getBoundingClientRect(); return a.scrollWidth <= a.clientWidth && r.right <= 390; })).toBe(true);
    await cancel.click();
    expect(await page.evaluate(() => pending.canceled)).toBe(true);
    expect(pr.filter(x => !x.startsWith('dialog'))).toEqual([]);
  });

  test('ช่วงปกติจากประวัติเวลา: ต้องมี ≥3 ครั้ง · แยกข้อความ/มีรูป · เก็บ ≤10 ตัวเลข', async ({ page }) => {
    await openApp(page);
    const r = await page.evaluate(() => {
      const out = [waitRange(false), waitRange(true)];
      waitRecord(false, 3000); waitRecord(false, 4000);
      out.push(waitRange(false));
      waitRecord(false, 6000);
      out.push(waitRange(false), waitRange(true));
      for (let i = 0; i < 15; i++) waitRecord(true, 9000 + i * 100);
      out.push(JSON.parse(localStorage.getItem('lp_wait')).p.length);
      return out;
    });
    expect(r).toEqual([[5, 12], [8, 18], [5, 12], [3, 4], [8, 18], 10]);
  });

  test('บันทึกเวลาเฉพาะรอบที่ผ่าน AI · fast แสดง "จดไว ไม่ผ่าน AI"', async ({ page }) => {
    for (const [model, count] of [['fast', 0], ['gemini-x', 1]]) {
      const p = await page.context().newPage();
      await openApp(p, { coachReply: reply('M' + count, model) });
      await p.evaluate(() => { localStorage.removeItem('lp_wait'); D.gemini = 'k'; go('coach'); });
      await p.locator('#cmsg').fill('ทดสอบ');
      await p.evaluate(() => { sendChat(); pending.t0 -= 4000; });
      const bub = p.locator('.mrow.m .bub', { hasText: 'ตอบสมมติ M' + count });
      await expect(bub).toBeVisible();
      if (model === 'fast') { await expect(bub.locator('.at')).toContainText('จดไว ไม่ผ่าน AI'); await expect(bub.locator('.at')).not.toContainText('AI 0 วิ'); }
      else await expect(bub.locator('.at')).toContainText('AI 0 วิ');
      expect(await p.evaluate(() => waitHist().t.length)).toBe(count);
      await p.close();
    }
  });

  test('รูปส่งโค้ชย่อด้านยาว 1024 · รูปหุ่นคง 1600', async ({ page }) => {
    await openApp(page);
    const r = await page.evaluate(async () => {
      const c = document.createElement('canvas'); c.width = 2400; c.height = 1200;
      const file = new File([await new Promise(ok => c.toBlob(ok, 'image/png'))], 'a.png', { type: 'image/png' });
      const size = src => new Promise(ok => { const i = new Image(); i.onload = () => ok(i.width); i.src = src; });
      return [await size('data:image/jpeg;base64,' + await shrinkImage(file)), String(makeThumb).includes('1600')];
    });
    expect(r).toEqual([1024, true]);
  });

  test('pick ค้นไม่เจอ: ถามโค้ช AI เติมช่องพิมพ์ ไม่ส่งเอง ไม่ทับร่าง · ฐานยังโหลด = ยังไม่แสดง · escape คำค้น', async ({ page }) => {
    const calls = [];
    const pr = await openApp(page, { calls });
    const q = '<img src=x onerror=alert(1)>\'"ไม่มีเมนูนี้';
    await page.evaluate(() => openPick('lunch'));
    await page.waitForFunction(() => FOOD_CAT && !FOOD_CAT_BUSY);
    await page.evaluate(() => { FOOD_CAT_BUSY = Promise.resolve(); });
    await page.locator('#pq').fill(q);
    await expect(page.locator('.askai')).toHaveCount(0);
    await page.evaluate(() => { FOOD_CAT_BUSY = null; pickList(); });
    await expect(page.locator('.askai')).toHaveText('💬 ถามโค้ช AI: “' + q + '”');
    await expect(page.locator('#plist > :first-child')).toHaveClass('askai');
    await expect(page.locator('#plist img')).toHaveCount(0);
    await page.evaluate(() => { document.getElementById('cmsg').value = 'ร่างเดิม'; });
    await page.locator('.askai').click();
    await expect(page.locator('#cmsg')).toHaveValue('ร่างเดิม\n' + q);
    expect(await page.evaluate(() => [tab, pending])).toEqual(['coach', null]);
    expect(calls).toEqual([]);
    expect(pr).toEqual([]);
  });

  test('หน้า add: บันทึกด่วนเมื่อมีชื่อ+แคล · กดรัวบันทึกครั้งเดียว', async ({ page }) => {
    const calls = [];
    const pr = await openApp(page, { calls });
    await page.evaluate(() => openForm('food', 'lunch'));
    const btn = page.locator('#saveBtn');
    await page.locator('#f_kcal').fill('350');
    await expect(btn).toHaveText('บันทึก (350 แคล)');
    await page.locator('#f_name').fill('เมนูด่วนสมมติ');
    await expect(btn).toHaveText('บันทึกด่วน (350 แคล)');
    await page.evaluate(() => { const b = document.getElementById('saveBtn'); b.click(); b.click(); saveForm(); });
    await expect.poll(() => calls.length).toBe(1);
    expect(calls[0].args[0]).toMatchObject({ name: 'เมนูด่วนสมมติ', kcal: 350, meal: 'lunch' });
    expect(await page.evaluate(() => D.log.filter(l => l.name === 'เมนูด่วนสมมติ').length)).toBe(1);
    expect(pr).toEqual([]);
  });

  test('ปรับ P/C/F ตามแคลใหม่: ไม่มี parts · ฐานเดิม ไม่คูณทบ ไม่เปลี่ยนเอง', async ({ page }) => {
    const pr = await openApp(page);
    await page.evaluate(() => { D.log.push({ log_id: 'MF1', date: todayIso(), time: '12:00', kind: 'food', meal: 'lunch', name: 'เมนูสมมติ', qty: '1 จาน', kcal: 400, protein: 20, carb: 40, fat: 10 }); editLog('MF1'); });
    const fix = page.locator('#macroFix'), vals = () => Promise.all(['protein', 'carb', 'fat'].map(n => page.locator('#f_' + n).inputValue()));
    await expect(fix).toBeHidden();
    await page.locator('#f_kcal').fill('5');
    await page.locator('#f_kcal').fill('600');
    expect(await vals()).toEqual(['20', '40', '10']);
    await fix.click();
    expect(await vals()).toEqual(['30', '60', '15']);
    await expect(fix).toBeHidden();
    await page.locator('#f_kcal').fill('800');
    await fix.click();
    expect(await vals()).toEqual(['40', '80', '20']);
    await page.locator('#f_protein').fill('33');
    await page.locator('#f_kcal').fill('400');
    await fix.click();
    expect(await vals()).toEqual(['16.5', '40', '10']);
    expect(pr).toEqual([]);
  });

  test('ปรับ P/C/F ตามแคลใหม่: มี parts ผลรวมส่วนย่อยตรงกับยอดรวม', async ({ page }) => {
    const calls = [];
    const pr = await openApp(page, { calls });
    await page.evaluate(() => {
      const parts = [{ n: 'ข้าว', q: '1 ทัพพี', k: 100, p: 2, c: 22, f: 0, s: '80 ก.' }, { n: 'กับสมมติ', q: '1 ที่', k: 200, p: 12, c: 8, f: 9, s: '' }, { n: 'ไข่สมมติ', q: '1 ฟอง', k: 100, p: 6, c: 1, f: 7, s: '' }];
      D.log.push({ log_id: 'MF2', date: todayIso(), time: '12:00', kind: 'food', meal: 'lunch', name: 'จานสมมติ', qty: '1 จาน', kcal: 400, protein: 20, carb: 31, fat: 16, parts: JSON.stringify(parts) });
      editLog('MF2');
    });
    await page.locator('#f_kcal').fill('501');
    await page.locator('#macroFix').click();
    const r = await page.evaluate(() => ({ k: F._parts.map(p => p.k), sum: ['p', 'c', 'f'].map(x => r1(F._parts.reduce((a, p) => a + p[x], 0))), tot: [F.protein, F.carb, F.fat] }));
    expect(r.k.reduce((a, b) => a + b, 0)).toBe(501);
    expect(r.tot).toEqual(r.sum);
    await expect(page.locator('#f_kcal')).toHaveValue('501');
    await page.locator('#saveBtn').click();
    await expect.poll(() => calls.length).toBe(1);
    const o = calls[0].args[0], ps = JSON.parse(o.parts);
    expect([o.kcal, ps.reduce((a, p) => a + p.k, 0)]).toEqual([501, 501]);
    expect(o.protein).toBe(Math.round(ps.reduce((a, p) => a + p.p, 0) * 10) / 10);
    expect(pr).toEqual([]);
  });
});

// ---------- กันจดซ้ำ · วันวิ่งยาว · HRV · ซิงก์ค้าง ----------
test.describe('เป้ารายวันและสัญญาณฟื้นตัว', () => {
  const calls = [];
  let problems = [];
  test.beforeEach(async ({ page }) => { calls.length = 0; problems = await openApp(page, { calls }); });
  test.afterEach(() => expect(problems).toEqual([]));

  test('เมนูซ้ำรอยืนยัน: ไม่หายเมื่อรีโหลด · แยกโปรไฟล์ · บันทึกซ้ำส่ง force_dup · ไม่บันทึกไม่ส่ง', async ({ page }) => {
    const it = (id, name) => ({ log_id: id, date: TODAY, time: '12:00', kind: 'food', meal: 'lunch', name, kcal: 500, protein: 20, carb: 60, fat: 15 });
    await page.evaluate(([a, b]) => { addDups([a, b], 'p1'); addDups([a], 'p1'); render(); }, [it('X1', 'เมนูทดสอบหนึ่ง'), it('X2', 'เมนูทดสอบสอง')]);
    expect(await page.evaluate(() => [loadDups('p1').length, loadDups('p2').length])).toEqual([2, 0]);
    await page.reload();
    await page.waitForFunction(() => apiLive === 0 && QUOTES && D);
    await expect(page.locator('.dupbar .duprow')).toHaveCount(2);
    await page.locator('.dupbar .duprow', { hasText: 'เมนูทดสอบหนึ่ง' }).getByText('บันทึกซ้ำ').click();
    await expect.poll(() => calls.length).toBe(1);
    expect(calls[0]).toMatchObject({ fn: 'saveLog', args: [{ log_id: 'X1', force_dup: true }] });
    await page.locator('.dupbar').getByText('ไม่บันทึก').click();
    await expect(page.locator('.dupbar')).toHaveCount(0);
    expect(calls).toHaveLength(1);
  });

  test('วันวิ่งยาว: +250 จากคาร์บ เฉพาะ p1 เฟส 3–4 และเฉพาะวันที่เลือก · หน้าเว็บ = GAS', async ({ page }) => {
    const src = ['numStr_', 'num_', 'longRunDay_', 'tgOn_'].map(n => fnOf('gas/Code.gs', n)).join('\n');
    expect(src).toContain('function tgOn_');
    const t = (s, date, p = 'p1') => page.evaluate(([x, d, pid]) => {
      localStorage.setItem('lp_profile', pid); D.settings = x; D.daily = [];
      const r = calcTarget(x, { weight: 100, fat_pct: 30 }, d);
      return { kcal: r.kcal, protein: r.protein, carb: r.carb, fat: r.fat, long_run: r.long_run };
    }, [s, date, p]);
    const on = { ...SETTINGS, train_phase: 3, long_runs: [TODAY] };
    const base = await t({ ...SETTINGS, train_phase: 3 }, TODAY);
    expect(await t(on, TODAY)).toEqual({ ...base, kcal: base.kcal + 250, carb: base.carb + 63, long_run: true });
    expect(await t({ ...on, train_phase: 4 }, TODAY)).toMatchObject({ kcal: base.kcal + 250 });
    expect(await t({ ...on, train_phase: 2 }, TODAY)).toEqual(base);
    expect(await t(on, dayBack(1))).toEqual(base);
    expect(await t(on, TODAY, 'p2')).toMatchObject({ long_run: false });
    const manual = { ...on, macro_auto: false, kcal: 1900, protein: 150, carb: 180, fat: 60 };
    expect(await t(manual, TODAY)).toMatchObject({ kcal: 2150, protein: 150, carb: 243, fat: 60 });
    // การ์ดเมื่อวาน/สรุปใช้เป้าของวันนั้น
    expect(await page.evaluate(([x, y]) => { localStorage.setItem('lp_profile', 'p1'); D.settings = x; const tg = calcTarget(x); return tgOn(tg, y).kcal - tg.kcal; }, [{ ...on, long_runs: [dayBack(1)] }, dayBack(1)])).toBe(250);
  });

  test('สวิตช์วิ่งยาวในแท็บฝึก: เฟส 2 ไม่มี · เฟส 3 กดแล้วบันทึกวันที่', async ({ page }) => {
    const bar = ph => page.evaluate(p => { D.settings.train_phase = p; return longRunBar(); }, ph);
    expect(await bar(2)).toBe('');
    expect(await bar(3)).toContain('วันนี้วิ่งยาว');
    expect(await page.evaluate(([td, old]) => {
      sync = (fn, args, local) => { if (local) local(); };
      D.settings.train_phase = 3; D.settings.long_runs = [old];
      setLongRun(true);
      return D.settings.long_runs;
    }, [TODAY, dayBack(60)])).toEqual([TODAY]);
  });

  test('HRV 7 วัน: มีสถานะ ≥21 คืนใน 28 วันจึงใช้ · LOW เหลือง · POOR แดง · หน้าเว็บ = GAS', async ({ page }) => {
    const gas = new Function('addDays_', 'const HRV_OK_RE_ = /^(BALANCED|UNBALANCED|LOW|POOR)$/;\n' + fnOf('gas/Code.gs', 'hrvStatus_') + '\nreturn hrvStatus_;')(isoAdd);
    const run = async (nights, today, key = 'hrv_7d_status') => {
      const daily = Array.from({ length: 28 }, (_, i) => ({ date: dayBack(i), rhr: 60, sleep_min: 420, ...(i < nights ? { [key]: i ? 'BALANCED' : today } : {}) }));
      const web = await page.evaluate(([d, td]) => { D.daily = d; return [hrvStatus(td), recoveryToday(td).level]; }, [daily, TODAY]);
      expect(gas(Object.fromEntries(daily.map(x => [x.date, x])), TODAY)).toBe(web[0]);
      return web[1];
    };
    await page.evaluate(() => { readiness = () => null; });
    expect(await run(20, 'POOR')).toBe('green');
    expect(await run(21, 'POOR')).toBe('red');
    expect(await run(21, 'LOW')).toBe('yellow');
    expect(await run(21, 'UNBALANCED')).toBe('yellow');
    expect(await run(21, 'BALANCED')).toBe('green');
    expect(await run(21, 'NONE')).toBe('green');
    expect(await run(21, 'LOW', 'hrv_status')).toBe('yellow');
  });

  test('ไฟฟื้นตัว: ค่าปกติ RHR +4 เหลือง +8 แดง · หน้าเว็บ = GAS', async ({ page }) => {
    const gas = new Function('num_', fnOf('gas/Code.gs', 'recoveryTraffic_') + '\nreturn recoveryTraffic_;')(Number);
    for (const [rhr, level] of [[63, 'green'], [64, 'yellow'], [67, 'yellow'], [68, 'red']]) {
      expect(await page.evaluate(r => recoveryTraffic(r, null, 60).level, rhr)).toBe(level);
      expect(gas(rhr, null, 60).level).toBe(level);
    }
  });

  test('ซิงก์ Garmin ค้าง: เกิน 48 ชม. ขึ้นแถบเตือน · 48 ชม. พอดีไม่ขึ้น · ไม่เคยซิงก์ไม่ขึ้น', async ({ page }) => {
    const bar = at => page.evaluate(a => { D.daily = a ? [{ date: a.slice(0, 10), garmin_at: a }] : []; return garminStale(); }, at);
    expect(await bar(dayBack(2) + ' 12:00')).toBe('');
    expect(await bar(dayBack(2) + ' 11:59')).not.toBe('');
    expect(await bar('')).toBe('');
    await page.evaluate(a => { D.daily = [{ date: a.slice(0, 10), garmin_at: a }]; tab = 'today'; render(); }, dayBack(3) + ' 08:00');
    await expect(page.locator('#gm48')).toContainText('48 ชม.');
  });
});
