/**
 * Form backend for BOTH moneymindtool.com and the Digicreature site.
 * Both sites post to the same web app URL, and a URL runs only one script,
 * so do not deploy a different version from the other repository.
 *
 * To update the live script:
 *   1. In the leads spreadsheet: Extensions > Apps Script. Keep a copy of the
 *      old code, then replace it with this file and save.
 *   2. Deploy > Manage deployments > Edit > New version > Deploy.
 *      This keeps the URL both sites use.
 *
 * Errors appear in the Apps Script editor under Executions.
 */

var HEADERS = ['Timestamp', 'Name', 'Email', 'Company', 'Phone', 'Message', 'Source'];
var MAX_PER_MINUTE = 20; // for both sites together; Apps Script cannot see visitor IPs

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    var data = JSON.parse(e.postData.contents);
    var problem = check(data);
    if (problem) return reply(false, problem);

    lock.waitLock(10000); // throws if it cannot get the lock
    if (overLimit()) {
      console.warn('Lead refused: over ' + MAX_PER_MINUTE + ' a minute');
      return reply(false, 'Too many messages, try again later');
    }

    var isChatbot = /chatbot/i.test(data.source);
    getSheet(isChatbot ? 'Chat Leads' : 'Form Leads').appendRow([
      new Date(),
      clean(data.name, 200),
      clean(data.email, 200),
      clean(data.company, 200),
      clean(data.phone, 30),
      clean(data.message, 5000),
      clean(data.source, 100)
    ]);
    return reply(true);
  } catch (err) {
    console.error('Lead not saved: ' + err); // details stay in the log
    return reply(false, 'Not saved');
  } finally {
    lock.releaseLock();
  }
}

function doGet() {
  return reply(true);
}

/** Returns what is wrong with a submission, or '' if it can be saved. */
function check(data) {
  if (!data || typeof data !== 'object') return 'Invalid request';
  if (data.website) return 'Rejected'; // hidden field that only bots fill in
  if (!String(data.name || '').trim()) return 'Name is required';
  var digits = String(data.phone || '').replace(/\D/g, '');
  // Loose on purpose: chatbot visitors type things like "my email is a@b.com".
  var emailOk = /[^\s@]@[^\s@]+\.[^\s@]/.test(String(data.email || '').slice(0, 200));
  var phoneOk = digits.length >= 7 && digits.length <= 15;
  return emailOk || phoneOk ? '' : 'A valid email or phone is required';
}

/** Limits length, and stops text such as =IMPORTXML(...) running as a formula. */
function clean(value, max) {
  var text = String(value || '').slice(0, max);
  return /^\s*[=+\-@]/.test(text) ? "'" + text : text;
}

/** Counts saves in the current minute. Call only while holding the lock. */
function overLimit() {
  var cache = CacheService.getScriptCache();
  var key = 'leads:' + Math.floor(Date.now() / 60000);
  var used = Number(cache.get(key) || 0);
  if (used >= MAX_PER_MINUTE) return true;
  cache.put(key, String(used + 1), 120);
  return false;
}

/** Creates the tab if someone has renamed or deleted it, so no lead is lost. */
function getSheet(name) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    sheet.appendRow(HEADERS);
  }
  return sheet;
}

/** moneymindtool.com has checked `result`; the Digicreature script used `ok`. */
function reply(ok, error) {
  var body = { ok: ok, result: ok ? 'success' : 'error' };
  if (error) body.error = error;
  return ContentService
    .createTextOutput(JSON.stringify(body))
    .setMimeType(ContentService.MimeType.JSON);
}
