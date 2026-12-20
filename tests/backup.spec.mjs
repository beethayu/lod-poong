import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backupSrc = fs.readFileSync(path.join(__dirname, '..', 'gas', 'Backup.gs'), 'utf8');

function iterOf(arr) {
  let i = 0;
  return {
    hasNext: () => i < arr.length,
    next: () => arr[i++]
  };
}

function createEnv(opts = {}) {
  const propsStore = Object.assign({}, opts.props || {});
  const folders = new Map();
  const files = new Map();
  const triggers = [];
  const errors = [];
  let seq = 1;
  let nowMs = opts.nowMs || Date.parse('2026-12-20T03:05:00+07:00');
  let failCopy = false;

  const makeFile = (name, folderId, createdMs) => {
    const id = 'file_' + (seq++);
    const rec = {
      id,
      name,
      folderId,
      createdMs: createdMs != null ? createdMs : nowMs,
      trashed: false,
      getId: () => id,
      getName: () => rec.name,
      getDateCreated: () => new Date(rec.createdMs),
      isTrashed: () => rec.trashed,
      setTrashed: v => { rec.trashed = !!v; }
    };
    files.set(id, rec);
    return rec;
  };

  const makeFolder = (name) => {
    const id = 'fld_' + (seq++);
    const rec = {
      id,
      name,
      trashed: false,
      getId: () => id,
      getName: () => rec.name,
      isTrashed: () => rec.trashed,
      setTrashed: v => { rec.trashed = !!v; },
      getFiles: () => iterOf([...files.values()].filter(f => f.folderId === id))
    };
    folders.set(id, rec);
    return rec;
  };

  const srcSheetId = 'sheet_main_1';
  const mainSheetFile = {
    getId: () => srcSheetId,
    makeCopy: (name, folder) => {
      if (failCopy) throw new Error('DRIVE_QUOTA_ERR');
      nowMs += 1000;
      return makeFile(name, folder.getId(), nowMs);
    }
  };

  const formatBkk = (date, pattern) => {
    const d = new Date(date.getTime() + 7 * 3600 * 1000);
    const pad = n => String(n).padStart(2, '0');
    const yyyy = d.getUTCFullYear();
    const MM = pad(d.getUTCMonth() + 1);
    const dd = pad(d.getUTCDate());
    const HH = pad(d.getUTCHours());
    const mm = pad(d.getUTCMinutes());
    const ss = pad(d.getUTCSeconds());
    if (pattern === 'yyyy-MM-dd') return `${yyyy}-${MM}-${dd}`;
    if (pattern === 'HHmm') return `${HH}${mm}`;
    if (pattern === 'yyyy-MM-dd HH:mm:ss') return `${yyyy}-${MM}-${dd} ${HH}:${mm}:${ss}`;
    throw new Error('Unsupported format pattern: ' + pattern);
  };

  const ctx = {
    PROFILE_: opts.profile || 'p1',
    Date: class MockDate extends Date {
      constructor(...a) { super(...(a.length ? a : [nowMs])); }
      static now() { return nowMs; }
    },
    console: {
      error: (...a) => errors.push(a.join(' '))
    },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: k => (Object.prototype.hasOwnProperty.call(propsStore, k) ? propsStore[k] : null),
        setProperty: (k, v) => { propsStore[k] = String(v); },
        deleteProperty: k => { delete propsStore[k]; }
      })
    },
    SpreadsheetApp: {
      getActiveSpreadsheet: () => ({ getId: () => srcSheetId })
    },
    DriveApp: {
      getFolderById: id => {
        if (!folders.has(id)) throw new Error('Folder not found: ' + id);
        return folders.get(id);
      },
      getFoldersByName: name => iterOf([...folders.values()].filter(f => f.name === name)),
      createFolder: name => makeFolder(name),
      getFileById: id => {
        assert.equal(id, srcSheetId);
        return mainSheetFile;
      }
    },
    ScriptApp: {
      WeekDay: { SUNDAY: 'SUNDAY' },
      getProjectTriggers: () => triggers.slice(),
      deleteTrigger: t => {
        const idx = triggers.indexOf(t);
        if (idx >= 0) triggers.splice(idx, 1);
      },
      newTrigger: handler => {
        const cfg = { handler, weekDay: null, hour: null, nearMinute: null };
        const builder = {
          timeBased: () => builder,
          onWeekDay: d => { cfg.weekDay = d; return builder; },
          atHour: h => { cfg.hour = h; return builder; },
          nearMinute: m => { cfg.nearMinute = m; return builder; },
          create: () => {
            const trg = {
              id: 'trg_' + (seq++),
              cfg,
              getHandlerFunction: () => cfg.handler
            };
            triggers.push(trg);
            return trg;
          }
        };
        return builder;
      }
    },
    Utilities: {
      formatDate: (date, tz, pat) => {
        assert.equal(tz, 'Asia/Bangkok');
        return formatBkk(date, pat);
      }
    },
    withLock_: fn => fn(),
    ss_: () => ({ getId: () => srcSheetId }),
    nowStr_: () => formatBkk(new Date(nowMs), 'yyyy-MM-dd HH:mm:ss')
  };

  vm.createContext(ctx);
  vm.runInContext(backupSrc, ctx, { filename: 'gas/Backup.gs' });

  return {
    ctx,
    propsStore,
    folders,
    files,
    triggers,
    errors,
    makeFile,
    setNow: ms => { nowMs = ms; },
    setFailCopy: v => { failCopy = !!v; }
  };
}

let passed = 0;
function runCase(name, fn) {
  fn();
  passed++;
  process.stdout.write(`  ✓ ${name}\n`);
}

// (a) ก๊อปชื่อถูก + รันซ้ำวันเดียวกันต่อ _HHmm + โฟลเดอร์ถูกทิ้งสร้างใหม่
runCase('(a) ก๊อปชื่อถูก (ลดพุง_backup_YYYY-MM-DD) และรันซ้ำวันเดียวกันต่อ _HHmm', () => {
  const env = createEnv({ nowMs: Date.parse('2026-12-20T03:05:00+07:00') });
  const r1 = env.ctx.backupSheetNow();
  assert.equal(r1.ok, true);
  assert.equal(r1.name, 'ลดพุง_backup_2026-12-20');
  assert.equal(r1.kept, 1);
  assert.equal(r1.trashed, 0);
  const fldId = env.propsStore.BACKUP_FOLDER_ID;
  assert.ok(fldId);
  assert.equal(env.folders.get(fldId).getName(), 'สำรองชีต ลดพุง');

  // รันซ้ำวันเดียวกัน เวลา 14:27 → ต่อท้าย _1427
  env.setNow(Date.parse('2026-12-20T14:27:00+07:00'));
  const r2 = env.ctx.backupSheetNow();
  assert.equal(r2.ok, true);
  assert.equal(r2.name, 'ลดพุง_backup_2026-12-20_1427');
  assert.equal(r2.kept, 2);

  // โฟลเดอร์เก่าถูกทิ้งลงถังขยะ → สร้างโฟลเดอร์ใหม่แล้วจำ ID ใหม่
  env.folders.get(fldId).setTrashed(true);
  env.setNow(Date.parse('2026-12-27T03:00:00+07:00'));
  const r3 = env.ctx.backupSheetNow();
  assert.equal(r3.ok, true);
  assert.notEqual(env.propsStore.BACKUP_FOLDER_ID, fldId);
});

// (b) Retention เก็บ 8 ไฟล์ล่าสุด และไม่ลบไฟล์เก่าเมื่อ makeCopy พัง
runCase('(b) Retention เก็บ 8 ไฟล์ล่าสุด และไม่ลบไฟล์เก่าเมื่อ makeCopy พัง', () => {
  const env = createEnv({ nowMs: Date.parse('2026-12-20T03:00:00+07:00') });
  const folder = env.ctx.backupFolder_();
  // สร้างไฟล์เก่าไว้ก่อน 9 ไฟล์ (วันที่ 1–9)
  const seeded = [];
  for (let i = 1; i <= 9; i++) {
    const day = String(i).padStart(2, '0');
    seeded.push(env.makeFile(
      `ลดพุง_backup_2026-11-${day}`,
      folder.getId(),
      Date.parse(`2026-11-${day}T03:00:00+07:00`)
    ));
  }
  // ไฟล์อื่นในโฟลเดอร์ที่ไม่ใช่ prefix นี้ต้องไม่ถูกแตะ
  const unrelated = env.makeFile('เอกสารอื่น.xlsx', folder.getId(), Date.parse('2025-01-01T00:00:00+07:00'));

  // ก๊อปพังก่อน → ต้องไม่ลบไฟล์เก่าแม้มีเกิน 8 ไฟล์ และบันทึก BACKUP_LAST ok:false
  env.setFailCopy(true);
  assert.throws(() => env.ctx.backupSheetNow(), /DRIVE_QUOTA_ERR/);
  assert.equal(seeded.filter(f => f.isTrashed()).length, 0);
  const lastFail = JSON.parse(env.propsStore.BACKUP_LAST);
  assert.equal(lastFail.ok, false);
  assert.match(lastFail.error, /DRIVE_QUOTA_ERR/);
  assert.ok(env.errors.length >= 1);

  // ก๊อปสำเร็จ → มีรวม 10 ไฟล์ backup → เก็บ 8 ไฟล์ล่าสุด ย้าย 2 ไฟล์เก่าสุดลงถังขยะ
  env.setFailCopy(false);
  const res = env.ctx.backupSheetNow();
  assert.equal(res.ok, true);
  assert.equal(res.kept, 8);
  assert.equal(res.trashed, 2);
  assert.equal(seeded[0].isTrashed(), true);
  assert.equal(seeded[1].isTrashed(), true);
  for (let i = 2; i < seeded.length; i++) assert.equal(seeded[i].isTrashed(), false);
  assert.equal(unrelated.isTrashed(), false);
});

// (c) backupEnsureTrigger รันซ้ำ 2 รอบเหลือ 1 trigger และ backupInfo คืน triggerCount: 1
runCase('(c) backupEnsureTrigger รันซ้ำ 2 รอบเหลือ 1 trigger (อาทิตย์ 03:00) และ backupInfo คืน triggerCount: 1', () => {
  const env = createEnv();
  env.ctx.backupEnsureTrigger();
  env.ctx.backupEnsureTrigger();
  assert.equal(env.triggers.length, 1);
  assert.equal(env.triggers[0].cfg.handler, 'backupWeeklyTick');
  assert.equal(env.triggers[0].cfg.weekDay, 'SUNDAY');
  assert.equal(env.triggers[0].cfg.hour, 3);
  assert.equal(env.triggers[0].cfg.nearMinute, 0);

  const info = env.ctx.backupInfo();
  assert.equal(info.triggerOn, true);
  assert.equal(info.triggerCount, 1);

  // backupSetup รันแล้วไม่เบิ้ล trigger และคืน last.ok = true
  const setupInfo = env.ctx.backupSetup();
  assert.equal(setupInfo.triggerOn, true);
  assert.equal(setupInfo.triggerCount, 1);
  assert.ok(setupInfo.folderId);
  assert.equal(setupInfo.last.ok, true);
});

// (d) PROFILE_ = 'p2' เรียก backupSetup/backupInfo ถูกปฏิเสธ
runCase('(d) PROFILE_ = p2 เรียก backupSetup และ backupInfo ถูกปฏิเสธด้วย PIN_AUTH', () => {
  const env = createEnv({ profile: 'p2' });
  assert.throws(() => env.ctx.backupInfo(), /PIN_AUTH: เฉพาะโปรไฟล์หลักเท่านั้น/);
  assert.throws(() => env.ctx.backupSetup(), /PIN_AUTH: เฉพาะโปรไฟล์หลักเท่านั้น/);
  assert.equal(env.triggers.length, 0);
  assert.equal(env.files.size, 0);
});

process.stdout.write(`\nAll ${passed} backup tests passed.\n`);
