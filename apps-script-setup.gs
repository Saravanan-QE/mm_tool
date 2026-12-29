/**
 * Form backend for BOTH moneymindtool.com and the Digicreature site.
 * Both sites post to the same web app URL, and a URL runs only one script,
 * so keep one deployed copy and do not deploy a different version from
 * the other repository.
 *
 * BEFORE REPLACING the live script: save a copy of it, and carry over anything
 * it does that this file does not (for example, email notifications).
 *
 * Setup:
 *   1. In the leads spreadsheet: Extensions > Apps Script, paste this file.
 *      If the script is not attached to a spreadsheet, add a script property
 *      named SHEET_ID (Project Settings > Script properties). Do not write the
 *      ID in this public file.
 *   2. Run setup() once to approve access and create the "Website Leads" tab.
 *   3. Deploy > Manage deployments > Edit > New version. This keeps the URL
 *      both sites use. (Execute as: Me. Who has access: Anyone.)
 *
 * Errors appear in the Apps Script editor under Executions.
 */

var TAB_NAME = 'Website Leads'; // its own tab, so older tabs keep their columns
var HEADERS = ['Timestamp', 'Source', 'Name', 'Email', 'Phone', 'Company', 'Message', 'Page', 'Referrer'];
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

    getSheet().appendRow([
      new Date(),
      clean(data.source || 'Unknown', 100),
      clean(data.name, 200),
      clean(data.email, 200),
      clean(data.phone, 30),
      clean(data.company, 200),
      clean(data.message, 5000),
      clean(data.page, 300),
      clean(data.referrer, 300)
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
  var email = String(data.email || '').trim();
  var digits = String(data.phone || '').replace(/\D/g, '');
  var emailOk = email.length <= 200 && /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(email);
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

function getSheet() {
  var id = PropertiesService.getScriptProperties().getProperty('SHEET_ID');
  var ss = id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(TAB_NAME) || ss.insertSheet(TAB_NAME);
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
    sheet.setFrozenRows(1);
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

/** Run once from the editor to approve access and create the tab. */
function setup() {
  getSheet();
}
