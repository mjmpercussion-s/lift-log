// Dear Deadlift: private backup to your own Google Sheet.
// Paste this whole file into the sheet's Apps Script editor (Extensions > Apps Script),
// then change the KEY line to your own private code.
const KEY = 'PUT-YOUR-PRIVATE-CODE-HERE';
const COLS = ['Date', 'Workout', 'Exercise', 'Set', 'Type', 'Weight', 'Reps', 'RPE', 'Distance', 'Seconds', 'Exercise note', 'Workout ID'];

function doGet() { return reply({ok: true, msg: 'Dear Deadlift sheet is working.'}); }

function doPost(e) {
  let d;
  try { d = JSON.parse(e.postData.contents); } catch (err) { return reply({ok: false, msg: 'bad data'}); }
  if (!d || KEY.indexOf('PUT-YOUR') === 0 || d.key !== KEY) return reply({ok: false, msg: 'wrong code'});
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    if (d.action === 'load') {
      const b = ss.getSheetByName('Backup');
      const text = b && b.getLastRow() > 1 ? b.getRange(2, 1, b.getLastRow() - 1, 1).getValues().map(r => String(r[0]).slice(1)).join('') : '';
      return reply({ok: true, data: text});
    }
    // Full copy of the app's data, used by "Restore from Google Sheet".
    // Written first to a spare tab so a failure can't damage the last good backup.
    const parts = [];
    for (let i = 0; i < d.data.length; i += 40000) parts.push(['|' + d.data.slice(i, i + 40000)]);
    const old = ss.getSheetByName('Backup (saving)'); if (old) ss.deleteSheet(old);
    const nb = ss.insertSheet('Backup (saving)', ss.getNumSheets());
    nb.getRange(1, 1).setValue('Saved ' + new Date() + '. Used by the app to restore. Do not edit this tab.');
    nb.getRange(2, 1, parts.length, 1).setNumberFormat('@').setValues(parts);
    const prev = ss.getSheetByName('Backup'); if (prev) ss.deleteSheet(prev);
    nb.setName('Backup');
    // Readable list, one row per set
    const sh = ss.getSheetByName('Sets') || ss.insertSheet('Sets', 0);
    sh.clearContents();
    const rows = [COLS].concat(d.rows.map(r => r.map((v, i) => i === 0 ? new Date(v) : v)));
    sh.getRange(1, 1, rows.length, COLS.length).setValues(rows);
    sh.getRange(1, 1, 1, COLS.length).setFontWeight('bold');
    sh.setFrozenRows(1);
    return reply({ok: true});
  } finally { lock.releaseLock(); }
}

function reply(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
