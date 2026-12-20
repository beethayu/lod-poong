// ===== สำรองชีตอัตโนมัติรายสัปดาห์ลง Google Drive =====
// โฟลเดอร์ปลายทาง: "สำรองชีต ลดพุง" · เก็บ 8 ไฟล์ล่าสุด (เกินนั้นย้ายลงถังขยะ) · Trigger อาทิตย์ 03:00 น. (เวลาไทย)

const BACKUP_FOLDER_NAME_ = 'สำรองชีต ลดพุง';
const BACKUP_PREFIX_ = 'ลดพุง_backup_';
const BACKUP_KEEP_ = 8;
const BACKUP_HANDLER_ = 'backupWeeklyTick';

function backupAuth_() {
  if (PROFILE_ !== 'p1') throw new Error('PIN_AUTH: เฉพาะโปรไฟล์หลักเท่านั้น');
}

function backupProps_() {
  return PropertiesService.getScriptProperties();
}

function backupLastRead_() {
  try {
    const raw = backupProps_().getProperty('BACKUP_LAST');
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    return null;
  }
}

function backupNotifyErr_(errMsg) {
  try {
    const p = backupProps_();
    const tok = p.getProperty('TG_BOT_TOKEN') || '';
    const cid = p.getProperty('TG_CHAT_ID') || '';
    if (!tok || !cid) return;
    const text = '⚠️ <b>สำรองชีต ลดพุง ไม่สำเร็จ</b>\n' + String(errMsg || '').slice(0, 300);
    if (typeof tgSend_ === 'function') {
      tgSend_(tok, cid, text);
    } else if (typeof UrlFetchApp !== 'undefined' && UrlFetchApp && typeof UrlFetchApp.fetch === 'function') {
      UrlFetchApp.fetch('https://api.telegram.org/bot' + tok + '/sendMessage', {
        method: 'post',
        contentType: 'application/json',
        payload: JSON.stringify({ chat_id: String(cid), text: text, parse_mode: 'HTML', disable_web_page_preview: true }),
        muteHttpExceptions: true
      });
    }
  } catch (e) {}
}

function backupFolder_() {
  const props = backupProps_();
  const savedId = props.getProperty('BACKUP_FOLDER_ID') || '';
  if (savedId) {
    try {
      const f = DriveApp.getFolderById(savedId);
      if (f && !f.isTrashed()) return f;
    } catch (e) {}
  }
  if (typeof DriveApp.getFoldersByName === 'function') {
    const it = DriveApp.getFoldersByName(BACKUP_FOLDER_NAME_);
    while (it && it.hasNext()) {
      const existing = it.next();
      if (existing && !existing.isTrashed()) {
        props.setProperty('BACKUP_FOLDER_ID', existing.getId());
        return existing;
      }
    }
  }
  const created = DriveApp.createFolder(BACKUP_FOLDER_NAME_);
  props.setProperty('BACKUP_FOLDER_ID', created.getId());
  return created;
}

function backupListFiles_(folder) {
  const out = [];
  const it = folder.getFiles();
  while (it && it.hasNext()) {
    const f = it.next();
    if (!f || f.isTrashed()) continue;
    const nm = String(f.getName() || '');
    if (nm.indexOf(BACKUP_PREFIX_) === 0) out.push(f);
  }
  return out;
}

function backupSheetNow() {
  return withLock_(() => {
    const props = backupProps_();
    const at = nowStr_();
    try {
      const folder = backupFolder_();
      const now = new Date();
      const day = Utilities.formatDate(now, 'Asia/Bangkok', 'yyyy-MM-dd');
      const baseName = BACKUP_PREFIX_ + day;
      const existing = backupListFiles_(folder);
      const hasDup = existing.some(f => String(f.getName() || '') === baseName);
      const copyName = hasDup ? baseName + '_' + Utilities.formatDate(now, 'Asia/Bangkok', 'HHmm') : baseName;

      const src = DriveApp.getFileById(ss_().getId());
      src.makeCopy(copyName, folder);

      // Retention: ทำหลัง makeCopy สำเร็จเท่านั้น
      const all = backupListFiles_(folder).sort((a, b) => b.getDateCreated().getTime() - a.getDateCreated().getTime());
      const toTrash = all.slice(BACKUP_KEEP_);
      toTrash.forEach(f => f.setTrashed(true));
      const kept = Math.min(all.length, BACKUP_KEEP_);
      const trashed = toTrash.length;

      const status = { ok: true, at: at, name: copyName, kept: kept, trashed: trashed, error: '' };
      props.setProperty('BACKUP_LAST', JSON.stringify(status));
      return status;
    } catch (err) {
      const msg = String((err && err.message) || err);
      const status = { ok: false, at: at, name: '', kept: 0, trashed: 0, error: msg };
      props.setProperty('BACKUP_LAST', JSON.stringify(status));
      console.error('backupSheetNow failed:', msg);
      backupNotifyErr_(msg);
      throw err;
    }
  });
}

function backupClearTriggers() {
  ScriptApp.getProjectTriggers().forEach(t => {
    if (t.getHandlerFunction() === BACKUP_HANDLER_) ScriptApp.deleteTrigger(t);
  });
}

function backupEnsureTrigger() {
  backupClearTriggers();
  return ScriptApp.newTrigger(BACKUP_HANDLER_)
    .timeBased()
    .onWeekDay(ScriptApp.WeekDay.SUNDAY)
    .atHour(3)
    .nearMinute(0)
    .create();
}

function backupWeeklyTick() {
  return backupSheetNow();
}

function backupInfo() {
  backupAuth_();
  const triggers = ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === BACKUP_HANDLER_);
  const props = backupProps_();
  return {
    triggerOn: triggers.length > 0,
    triggerCount: triggers.length,
    folderId: props.getProperty('BACKUP_FOLDER_ID') || '',
    last: backupLastRead_()
  };
}

function backupSetup() {
  backupAuth_();
  backupEnsureTrigger();
  backupSheetNow();
  return backupInfo();
}
