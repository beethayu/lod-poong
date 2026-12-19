# HANDOFF — ลดพุง (lod-poong)

> สถานะและงานค้างอยู่ใน `PROJECT.md` (📌 สถานะล่าสุด) · ตำแหน่งไฟล์/ฟังก์ชันอยู่ใน `feature-map.md`
> repo: `Shared\lod-poong-p1` (กิ่ง `fix/phase3` = main) · แพตช์: `Shared\lod-poong-push\patches\`

## 1. ด่านตรวจก่อนส่งงาน (รันทุกครั้ง)
รันจากโฟลเดอร์ `lod-poong-p1`:

```powershell
# ตรวจแพตช์ · --scope = ไฟล์ที่อนุญาตให้แก้ คั่นด้วย , (ลงท้าย / = ทั้งโฟลเดอร์)
node tools/check.mjs --patch ../lod-poong-push/patches/ชื่องาน.diff --scope "js/today.js,styles.css"

# ตรวจงานที่แก้ค้างใน repo
node tools/check.mjs --scope "js/today.js,styles.css"
```

- ส่งงานได้เมื่อขึ้น 🟢 เท่านั้น และแนบผลที่พิมพ์ออกมาทั้งหมด
- ⛔ = แก้แล้วรันใหม่ · 🛑 = รันตรวจไม่ได้ (เช่น แพตช์ใส่กับโค้ดล่าสุดไม่ได้) ต้องทำแพตช์ใหม่
- `console.log` ที่จำเป็นจริง ใส่ `// check-ok เหตุผล` ท้ายบรรทัด
- โค้ดชั่วคราวใส่แท็ก `DEV_DEBUG_ONLY` ทุกจุด · พบในไฟล์ที่ขึ้นระบบจริง = ⛔ · บน branch `wip/` เป็นแค่คำเตือน
- branch ขึ้นต้น `wip/` = 🟡 ห้าม merge/push เข้า main
- ⚠️ ไฟล์เสี่ยง (`gas/*.gs`, ไฟล์สูตร, `push-worker/`, `garmin/`, workflow) = เตือน ไม่บล็อก ต้องมีคนตรวจตัวเลข/ตรรกะ
- ด่านนี้ไม่ได้ตรวจว่าตัวเลขคำนวณถูกหรือหน้าจอไม่ล้น ต้องรันข้อ 2 ด้วย

## 2. ชุดเทสต์หน้าจอและสูตร (ข้อมูลจำลอง ไม่แตะชีตจริง · ต้องต่อเน็ตโหลดฟอนต์)

```powershell
# ครั้งแรกในเครื่อง
npm.cmd i --no-save --no-package-lock @playwright/test@1.66.0
npx.cmd playwright install chromium

# ทุกครั้งก่อน push
npx.cmd playwright test tests/smoke.spec.js
```

## 3. ขึ้นเว็บ (เมื่อผู้ใช้ตอบ push แล้วเท่านั้น)

```powershell
git push origin HEAD:main
gh run list --limit 5
```

- แก้ `gas/` = deploy Apps Script ทันทีที่ push · แก้ `push-worker/` ต้องวางโค้ดใน Cloudflare เอง
- Pages ล้มแบบ "Fetching artifact metadata failed" → `gh workflow run static.yml` (ห้ามใช้ rerun-failed-jobs)

## 4. ไฟล์ภายในต้องไม่หลุดขึ้นเว็บ
- `static.yml` คัดเฉพาะไฟล์ที่แอปใช้ลง `_site` แล้วขึ้นเว็บแค่นั้น · ไฟล์เว็บใหม่ต้องเพิ่มในบรรทัด `cp`
- `check.mjs` ข้อ 7 จับทั้งไฟล์ภายในหลุด และไฟล์ที่แอปเรียกใช้แต่ลืมใส่
- หลัง push ต้องได้ 404 ทั้งหมด:

```powershell
foreach ($f in 'PROJECT.md','HISTORY.md','HANDOFF.md','feature-map.md','CLAUDE.md','tools/check.mjs','gas/Code.gs') { curl.exe -s -o NUL -w "%{http_code} $f`n" "https://beethayu.github.io/lod-poong/$f" }
```

- repo เป็นสาธารณะ ไฟล์เหล่านี้ยังเปิดอ่านได้บน GitHub
