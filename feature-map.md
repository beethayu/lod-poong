# feature-map.md — แผนที่โครงสร้างและฟีเจอร์ (lod-poong-p1)

> Single Source of Truth สำหรับค้นหาไฟล์ ฟังก์ชัน วิธีเข้าถึง และ Selector · ห้ามอ่านโค้ดทั้งไฟล์ถ้าไม่จำเป็น ให้ใช้ไฟล์นี้ร่วมกับ `grep -n`

## 1. โครงสร้างไฟล์และลำดับโหลด

| ส่วน | ไฟล์ | บทบาทหลัก |
|---|---|---|
| Entry & Shell | `index.html`, `styles.css`, `sw.js`, `manifest.json` | โครง SPA, `APP_BUILD`, แถบ `.bnav`, ช่องแชต `#compose`, `#sheet`, `#restbar`, `#syncdot`, Service Worker |
| Frontend JS (เรียงตามลำดับโหลด) | `js/core.js` → `js/diary-food.js` → `js/coach-quotes.js` → `js/train.js` → `js/sum-settings.js` → `js/today.js` | **ต้องโหลด `core.js` ก่อน และ `today.js` ท้ายสุด** |
| Lazy-load & Data | `js/guides.js`, `guides.json`, `quotes.json` | `guides.js` โหลดครั้งแรกเมื่อเรียก `openGuide()` (ไม่ถ่วงหน้าแรก) |
| Backend (GAS) | `gas/Api.gs`, `Code.gs`, `Coach.gs`, `FoodRef.gs`, `Products.gs`, `Health.gs`, `Garmin.gs`, `Push.gs`, `Telegram.gs`, `Backup.gs` | Web App API (`POST text/plain {fn, args, k, p, pt}` → `{ok, result}`) ผูก Google Sheets |
| Push Worker | `push-worker/worker.js`, `push-worker/wrangler.toml` | Cloudflare Worker ส่ง Web Push (`/health`, `/test`, `/run` + Cron) |
| Sync & Tools | `garmin/sync.py`, `tools/check.mjs`, `tools/sync_drive.py` | ดึงข้อมูล Garmin เข้า GAS · ด่านตรวจก่อนส่งงาน · รวมโค้ดขึ้น Google Drive (มีเฉพาะในเครื่อง) |
| CI/CD | `.github/workflows/static.yml`, `gas-deploy.yml`, `garmin-sync.yml` | Deploy GitHub Pages (แทนค่า `APP_BUILD` + คัดเฉพาะไฟล์เว็บลง `_site`), Deploy GAS (`clasp`), Sync Garmin (07:17 / 12:17 / 16:47 น.) |
| Tests | `tests/smoke.spec.js` | Playwright 54 เคส (ข้อมูลจำลอง ไม่แตะชีตจริง) |

## 2. แผนที่หน้าจอหลักและหน้าย่อย (Router: `go(tab)` ใน `js/core.js`)

แถบนำทางล่าง `#bnav` มี 5 แท็บหลัก (`button[data-t="..."]` และสถานะแอ็กทีฟ `.bnav button.on`):

| หน้าจอ (`tab`) | แท็บแม่ (`PARENT`) | ไฟล์ | ฟังก์ชันเรนเดอร์หลัก | วิธีเข้าถึง / Selector / Deep Link |
|---|---|---|---|---|
| **วันนี้** (`today`) | `today` | `js/today.js` | `todayHtml()` | `.bnav button[data-t="today"]` · `go('today')` |
| **ไดอารี่** (`diary`) | `diary` | `js/diary-food.js` | `diaryHtml()` | `.bnav button[data-t="diary"]` · `go('diary')` |
| **โค้ช** (`coach`) | `coach` | `js/coach-quotes.js` | `coachHtml()` | `.bnav button[data-t="coach"]` · แสดง `#compose`, `#cmsg`, `#sendBtn`, `#msgs` |
| **ฝึก** (`train`) | `train` | `js/train.js` | `trainHtml()` | `.bnav button[data-t="train"]` · สลับ sub-tab ผ่านตัวแปร `tSeg` (`today`/`plan`/`lib`/`eq`) |
| **สรุป** (`sum`) | `sum` | `js/sum-settings.js` | `sumHtml()` | `.bnav button[data-t="sum"]` · `go('sum')` |
| **ฟอร์มเพิ่ม/แก้** (`add`) | `diary` | `js/diary-food.js` | `addHtml()` | `openForm(kind, meal)` / `editLog(id)` · `?add=food&meal=lunch`, `?add=weight`, `?add=exercise` |
| **เลือกอาหารเร็ว** (`pick`) | `diary` | `js/diary-food.js` | `pickHtml()` | `openPick(meal)` · ค้นหา `#pq`, รายการ `#plist`, `askCoach()` เมื่อค้นไม่เจอ · หน้า add: `saveLabel()`, `applyMacroFix()` (`#macroFix`) |
| **ตั้งค่า** (`set`) | `today` | `js/sum-settings.js` | `setHtml()` | ปุ่ม ⚙️ บนหัวหน้าวันนี้ (`go('set')`) |
| **คู่มือ 50 สัปดาห์** (`guide`) | `sum` | `js/guides.js` | `guideHtml()` | `openGuide(sec)` (`eat`/`clock`/`lift`/`run`) · `.g-tab[data-sec="..."]`, `.g-chk[data-id="..."]`, `.g-tog` |
| **รูปหุ่น & รอบเอว** (`body`) | `today` | `js/coach-quotes.js` | `bodyHtml()` | การ์ดรูปหุ่น (`go('body')`) · อัปโหลด `#bodyFile`, รอบเอว `#waistc` |
| **ประวัติ IF** (`ifh`) | `today` | `js/today.js` | `ifhHtml()` | จากการ์ด IF (`go('ifh')`) |
| **คลังคำคม** (`quotes`) | `sum` | `js/coach-quotes.js` | `qHtml()` | จาก `.qcard` (`go('quotes')`) |
| **รายงานความดัน** (`bprep`) | `today` | `js/today.js` | `bprepHtml()` | จากการ์ดความดัน `#bprep` (`go('bprep')`) |

**Overlay / Global Selectors (`index.html` + `js/core.js`):**
- Bottom Sheet: `#sheet.on` (`openSheet()`, `closeSheet()`, `#shTitle`, `#shBody`, `#shFoot`)
- ตัวนับเวลาพักฝึก: `#restbar` (`#restT`, `startRest()`, `stopRest()`)
- สถานะซิงก์/แจ้งเตือน: `#syncdot`, `#toast`, `#busy`, `.netbar`
- Deep Links (`openLink()` ใน `js/core.js`): `?if=start|end`, `?caff=start`, `?add=food|weight|exercise&meal=...`, `?med=1&p=<pid>`, `?sup=1&p=<pid>`, `?bp=1&p=<pid>`, `?chat=1` (เปิดแชตโค้ช)

## 3. แผนที่ฟีเจอร์ย่อยตามไฟล์

### `js/core.js` — แกนกลาง, API/Sync, คำนวณสูตร, โปรไฟล์
- **แคชฐานอาหาร:** `loadFoodCatalog(force)` (`FOOD_CAT`, localStorage `lp_food_cat` อายุ 7 วัน ≤300,000 ตัวอักษร), `lsSet()` (เต็ม → ทิ้งแคชนี้แล้วเขียนซ้ำ)
- **API & Offline Sync:** `api()`, `api1()`, `run()`, `sync()`, `pumpSync()` (retry เน็ตหลุด 4 รอบ), `load()`, `checkUpdate()`, `updGo()`
- **โปรไฟล์ & รหัสผ่าน:** `showKeyBox()`, `showSetup()`, `openChangeKey()`, `openGemini()`, `openProfiles()`, `selectProfile()`, `doVerifyPin()`, `openNewProfile()`
- **สูตรคำนวณกลาง:**
  - `calcTarget(s, lw, date)`: BMR (เฉลี่ย Mifflin กับ Katch เมื่อมี % ไขมัน), TDEE, `exEatback()`, `cyclingInfo()`, `tdee_adj`
  - วันวิ่งยาว: `longRunDay()`, `tgOn(tg, d)` (เป้าของวันนั้น), `longRunBar()`, `setLongRun()` · เมนูซ้ำรอยืนยัน: `addDups()`, `dupBar()`, `dupSave()` (`lp_dup`) · HRV: `hrvStatus()`
  - GAS คู่กัน: `calcTarget_`/`tgOn_`, `recoveryToday_`/`hrvStatus_`, `isDupFood_` (`Code.gs`) · `stallCheck_`, `entryTime_` (`Coach.gs`)
  - `bodyAvg(ws)` / `latestW()` / `dailyWeights()`: น้ำหนักเฉลี่ย 14 วัน
  - `planWeek(td)` / `setPlanStart(iso)` / `savePlanStartEdit()`: นับสัปดาห์ X/50 (`#psDate`)
  - `trainPhase()` / `trainZone2(td)` (Karvonen HRR) / `phaseSuggest()` / `trainPhaseCard()` / `p1WeekPlan(td, rec)`
  - `readiness(d)` / `recoveryToday(td)` / `recoveryTraffic()` / `rhrAlert(td)` / `sleepStats(td)` / `neatDrop(td)`
  - `bpLevel()` (เกณฑ์ความดันโลหิต) · `wpProgress()` (หลอดเป้าน้ำหนักทุกโปรไฟล์) · `isTtcMode()`

### `js/today.js` — การ์ดหน้าวันนี้ & สุขภาพประจำวัน
- **หน้าแรก p1 (รายการบรรทัดเดียว):** `todayListP1()` แถว `tdlRow()` (CSS `.tdl-*`, หัว `.hdbars`) · กาง/พับ `tdlFold()` จำใน `lp_fold` · ปุ่มเริ่ม IF `tdlIfStart()` · p2 ยังใช้ชุดการ์ดเดิมใน `todayHtml()`
- **ภาพรวม & แผนวันนี้:** `planEval()`, `planFoldCard()`, `p1WeekCard()` (ตัวนับสัปดาห์ + ตารางสัปดาห์), `cyclingBarHtml()`, `macroBars()`, `ringSvg()`
- **Garmin & ร่างกาย:** `garminSyncBar()`, `gmSyncNow()`, `bbPanel()`, `bbChart()`, `bodyFoldCard()`, `bodyCardToday()`, `rhrAlertCard()`, `rhrCalmCard()`, `bedtimeCard()`, `stepsFoldCard()`, `stepCard()`, `neatCard()`
- **โหมดเดินทาง & เป้าสัปดาห์:** `tripPicker()`, `tripCard()`, `wkCard()` (`wkToggle`, `wkSave`, `wkReset`)
- **น้ำหนัก & น้ำ:** `weightBounce()`, `weightCalm()`, `wTrend()`, `waterCard()`, `water()`, `saveWaterCustom()` (`#wIn`)
- **IF & งดคาเฟอีน:** `ifCard()` (`#ifcard`, `ifPicker`, `ifStartSel`, `ifEnd`, `ifAutoEnd`, `ifhHtml`), `caffCard()` (`#caffcard`, `caffFoldCard`, `caffStartSel`, `caffEnd`, `caffSlipSel`, `caffAutoEnd`)
- **ยา / ความดัน / PCOS / อาหารเสริม / เป้าน้ำหนัก / ttc:** `medBarHtml()` (`#medbar`, `medTake`, `medUndo`), `wpBarHtml()` (`#wpcard`, `wpSave`), `supCardHtml()` (`#supcard`), `ttcChkHtml()`, `bpCardHtml()` (`#bpcard`), `openBpForm()`, `saveBpForm()`, `showBpRedModal()`, `pcosCardHtml()`, `cycleTap()`, `toggleSymTag()`, `p2RepeatMealsCard()`

### `js/diary-food.js` — ไดอารี่, ฟอร์มอาหาร/แยกส่วนประกอบ, ออกกำลังกาย
- **ไดอารี่:** `diaryHtml()`, `weekStrip()`, `statFloat()`, `logRow()`, `toggleRow()`, `shiftDay()`
- **ฟอร์มจด/แก้:** `addHtml()`, `openForm()`, `editLog()`, `saveForm()`, `delLog()`, `aiEstimate()` (`#aiBtn`, `#saveBtn`)
- **อาหารแยกส่วนประกอบ (Parts) & ปรับสัดส่วน:** `initParts()`, `stepFood()`, `unitFood()`, `ratioFood()`, `stepPart()`, `unitPart()`, `ratioPart()`, `parseQty()`, `mkU()`, `uStepperHtml()`, `openAddPart()`, `aiEstimatePart()`, `partsEditHtml()`, `editPartGram()`, `editPartKcal()`, `syncPartsTotals()` (`#partsBox`, `#addPartBox`)
- **หน้าเลือกอาหารเร็ว (`pick`):** `pickListHtml()`, `quickAdd()` (กด ＋ ครั้งแรก), `pickStep()` (`.pstep` ปรับ/ลบ `log_id` เดิม), `pickScaleParts()`
- **ปุ่มปรับปริมาณ:** `uStepperHtml()`, `uDefaultStep()` (กรัม ≤30/31–99/≥100 → 5/10/25), `ratioFood()` / `ratioPart()` (ชิป `U_RATIOS` เฉพาะของกรัมล้วน `gramBase`)
- **ค้นฐานอาหารในหน้า `pick`:** `catSectionsHtml()`, `catSearch()`, `catBase()`, `catAdd()` (＋ เฉพาะของซองแบบ serving / เมนูบ้านที่มีกรัม), `catOpen()` (FoodRef และของซอง 100g เปิดฟอร์ม 100 ก.), `calcRefNutr()` / `calcProdNutr()` (ปัดเศษเหมือน `applyRef_` / `applyProduct_`), `refreshCat()` (`#pcat`)
- **สูตรแคลออกกำลัง:** `bikeHrMet()`, `exMet()`, `exKcal()`, `exPrev()` (`#bikeExtra`, `#exPrev`)

### `js/coach-quotes.js` — แชตโค้ช AI, คำคม, รูปหุ่น & รอบเอว
- **แชตโค้ช:** `coachHtml()`, `sendChat()`, `coachTimingHtml()` (เวลาใต้คำตอบ), `waitBoxHtml()`/`waitState()`/`waitRange()` (กล่องรอ 3 ขั้น, `lp_wait`), `shrinkImage()` (1024px), `applyDelta()`, `undoMsg()`, `clearChat()`, `onPhoto()` (`#photoFile`), `showPhoto()`, `maybeTip()`, `coachCard()`, `coachSummaryCard()`
- **แคชรูปในเครื่อง:** `loadPhoto()` (หน่วยความจำ → IndexedDB `lp_photos` → `getPhoto`), `photoGet()`, `photoPut()` (เก็บ `PHOTO_KEEP` = 40 รูป), `photoDel()` (`delPhoto()` เรียกหลังลบรูปหุ่นสำเร็จ), `cacheSentPhotos()` (หลังส่งแชต), `showPhoto()` (ขึ้นทีละรูป), `loadFull()`
- **รูปหุ่น & AI เทียบรูป:** `bodyHtml()`, `bodyCard()`, `takePhoto()`, `onBodyFile()`, `delPhoto()`, `pcBlock()`, `pcRun()` (เรียก `comparePhotos` แบบ `.aiwork` ไม่บังจอ)
- **รอบเอว:** `waistMini()`, `waistCard()` (`#waistc`), `saveWaist()`
- **คำคม:** `quoteTodayCard()`, `quoteBox()`, `loadQuotes()`, `qHtml()`, `qJudge()`, `qSave()` (`.qcard`, `.qth`)

### `js/train.js` — ระบบฝึกเวท, ปั่น, นับเซ็ต
- **หน้าฝึก & อุปกรณ์:** `trainHtml()`, `eqSetupHtml()`, `baseHtml()`, `dbSetupHtml()`, `kbTrainHtml()` (วิดีโอ Kettlebell สำหรับโปรไฟล์เสริม)
- **จัดแผน & ก้าวหน้า:** `templatePlan()` (≤3 วัน = Day A/B Hip-Biased วันละ 6 ท่า), `aiMakePlan()` (การ์ด `.aiwork`), `nextDayIdx()`, `prog()`, `applyProg()`, `planHtml()`, `libHtml()`, `trainCardToday()`
- **ระหว่างฝึก:** `startWorkout()`, `workoutHtml()`, `tapSet()`, `adjSet()`, `addSet()`, `finishWorkout()`, `startRest()`, `flatSvg()` (ภาพการ์ตูนท่าฝึก)

### `js/sum-settings.js` — สรุป/กราฟ, น้ำหนักนิ่ง, ตั้งค่า, แจ้งเตือน
- **สรุป & กราฟ:** `sumHtml()`, `stallCheck()`, `stallCard()`, `setAdj()`, `lineChart()`, `kcalChart()`, `barChart()`, `stepCharts()`, `gmCharts()` (`#c_steps`, `#c_rhr`, `#c_stall`)
- **ตั้งค่า & แจ้งเตือน:** `setHtml()`, `saveSet()`, `supSetHtml()` (`supSet`, `supAdd`, `supDel`), `birthRow()` (`#bwheel`), `pushCardHtml()`, `pushOn()`, `pushOff()`, `tgCardHtml()`, `tgSave()`, `tgTestSend()`, `openShortcut()`, `hkStatus()`

### `js/guides.js` + `guides.json` — คู่มือ 50 สัปดาห์
- **4 หมวด (`GUIDE.sections`):** `eat` (กิน & IF), `clock` (นาฬิกาชีวิต), `lift` (เวท & ดึงข้อ), `run` (ด่านวิ่ง 7 ข้อ + พิมพ์เขียว)
- **ฟังก์ชันหลัก:** `guideHtml()`, `guideHero()`, `guideBlock()`, `guideCard()`, `guideToggle()`, `guideAll()`, `guideTick()` (บันทึก `Settings.guide_chk`), `guideGate()`
- **Selectors สำคัญ:** `.g-tab[data-sec="..."]`, `.g-tog[aria-expanded]`, `.g-chk[data-id="..."]`, `.g-done`, `.g-tbl`, `.g-scard`

## 4. Backend API (`gas/`) & โครงสร้าง Google Sheets

**Endpoint Allowance (`API_ALLOW_` ใน `gas/Api.gs`):**
- **Core (`Code.gs`):** `initSetup`, `getAll`, `saveSettings`, `saveLog`, `deleteLog`, `saveBp`, `deleteBp`, `saveMed`, `saveSup`, `saveCycle`, `deleteCycle`, `saveSym`, `saveWorkout`, `setGeminiKey`, `changeApiKey`, `listProfiles`, `verifyPin`, `saveProfile`
- **AI & Photo (`Coach.gs`):** `coachSend` (`fastFood_` ทางลัดไม่ผ่าน AI, `foodOnly_` พรอมต์สั้น, `mergePlate_` รวมจาน), `coachUndo`, `clearChat`, `getTip`, `getPhoto`, `estimateFood`, `savePhoto`, `deletePhoto`, `aiPlan`, `comparePhotos`
- **กันตัวเลขอาหารเพี้ยน:** `reconcileParts_()` + `capParts_()` (เพดานตามกรัม), `PLATE_RE_`, `DRY_RULES_` ใน `Coach.gs` · `dryRef_()`, `riceMissing_()`, `AUTO_SAVE_HOUSE_` ใน `FoodRef.gs` · `FAKE_MEAT_RE_`, `FILLING_HINTS_`, `refCandidates_()`, `ingredientCandidates_()` ใน `FoodRef.gs` · เทสต์ `tests/food-ai.spec.mjs`
- **Food & Barcode (`FoodRef.gs`, `Products.gs`):** `saveFoodRef`, `saveHouseMenu`, `lookupBarcode`, `getFoodCatalog` (ฐานอาหารย่อ refs/prods/units ให้หน้า pick ค้นในเครื่อง)
- **Health & Garmin (`Health.gs`, `Garmin.gs`):** `importHealth`, `garminTokens`, `importGarmin`, `garminSyncNow`, `setGhToken`
- **Push & Telegram (`Push.gs`, `Telegram.gs`):** `savePushSub`, `pushInfo`, `pushStatus`, `pushStatusAll`, `pushMark`, `pushGone`, `tgInfo`, `saveTgConfig`, `tgTest`
- **Backup (`Backup.gs`, เฉพาะ `p1`):** `backupInfo`, `backupSetup` · Trigger `backupWeeklyTick` · เทสต์ `tests/backup.spec.mjs`

**ชีตหลัก (`SH_` ใน `gas/Code.gs`):** `Log`, `Chat`, `Settings`, `Tips`, `BodyPhotos`, `Sets`, `Daily`, `BP`, `Med`, `Sup`, `Cycle`, `Sym` (โปรไฟล์อื่นเติม prefix `<pid>_` ยกเว้นชีตร่วม `FoodRef`, `FoodUnits`, `HouseMenu`, `Products`)

## 5. เทสต์และด่านตรวจ

คำสั่งรันทั้งหมดอยู่ใน `HANDOFF.md`

**สิ่งที่ `tests/smoke.spec.js` ครอบคลุม (21 เคส):**
- UI & Layout: สลับครบ 5 แท็บ + ตั้งค่าไม่มี error · `.compose` ติด `.bnav` (ทั้งมีและไม่มีฟอนต์) · `.qcard` ไม่ทับการ์ดบน
- คู่มือ 50 สัปดาห์: หน้าแรกไม่โหลด `guides.js` · เปิดครบ 4 หมวด · ติ๊กบันทึก `guide_chk` · พับ/กางการ์ดและสลับแท็บ · ปุ่มคู่มือจากแท็บฝึกเปิดหมวด `run` และกดกลับได้
- สูตรคำนวณ & Logic (ตรวจตรงกันระหว่าง JS กับ GAS): `calcTarget` (เปิด/ปิด Calorie Cycling + `tdee_adj`), `bodyAvg` (14 วัน), `trainZone2` (Karvonen HRR), ล็อกปั่นหนักเฟส 1–2, `templatePlan` (≤3 วัน A/B Hip-Biased 6 ท่า), `p1WeekPlan`, `recoveryToday`, `phaseSuggest`, `bikeHrMet`, `stallCheck`, `planWeek`, `trainPhaseCard`, ปุ่มแก้วันเริ่มแผน (`#psDate`) · กันจดซ้ำ, เวลากิน, HRV, ซิงก์ค้าง 48 ชม., วันวิ่งยาว
