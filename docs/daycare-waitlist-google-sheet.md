# Daycare waitlist → Google Sheet

Every daycare waitlist sign-up is saved in the database, emailed to forms@poppynz.com, and
added as a row to a Google Sheet. The Sheet part uses a small script attached to the Sheet
(Google Apps Script), so no Google Cloud project or key is needed. If the Sheet is down or not
set up, the sign-up is still saved and emailed.

## 1. Kay: make the Sheet (5 minutes)

1. Signed in to the Poppynz Google account, create a new Google Sheet named
   **Poppynz forms**. Leave it empty; the script adds the **Daycare waitlist** tab and its
   column headings on the first sign-up.
2. In the Sheet: **Extensions → Apps Script**. Delete what's there and paste the script below.
3. Click **Project Settings** (gear) → **Script properties** → **Add script property**:
   name `SECRET`, value: a long random password (for example from a password manager).
   Keep it; Springfield needs it in step 2.
4. Click **Deploy → New deployment** → type **Web app**:
   - Execute as: **Me**
   - Who has access: **Anyone**
   Click **Deploy**, allow the permissions Google asks for, and copy the **Web app URL**
   (it ends in `/exec`).
5. Send Springfield the URL and the secret privately (not by plain email or chat if you can
   avoid it; a password manager share is best).

"Anyone" only lets someone post to the script; without the secret the script refuses the
row. Nobody can read the Sheet through it.

```js
// Poppynz forms: appends one row per sign-up sent by the Poppynz API.
function doPost(e) {
  try {
    var body = JSON.parse(e.postData.contents);
    var secret = PropertiesService.getScriptProperties().getProperty('SECRET');
    if (!secret || body.secret !== secret) return reply({ ok: false, error: 'bad secret' });

    var spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    var name = String(body.sheet || 'Forms').slice(0, 90);
    var sheet = spreadsheet.getSheetByName(name) || spreadsheet.insertSheet(name);
    if (sheet.getLastRow() === 0) {
      sheet.appendRow(body.columns);
      sheet.getRange(1, 1, 1, body.columns.length).setFontWeight('bold');
      sheet.setFrozenRows(1);
    }
    // Text that starts like a formula is stored as plain text, never run.
    var values = body.values.map(function (value) {
      return typeof value === 'string' && /^[=+\-@]/.test(value) ? "'" + value : value;
    });
    var lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      sheet.appendRow(values);
    } finally {
      lock.releaseLock();
    }
    return reply({ ok: true });
  } catch (error) {
    return reply({ ok: false, error: String(error) });
  }
}

function reply(result) {
  return ContentService.createTextOutput(JSON.stringify(result)).setMimeType(
    ContentService.MimeType.JSON
  );
}
```

## 2. Springfield: point the API at it

Set on the API service (prod and, if wanted, staging with its own Sheet):

```
FORMS_SHEET_URL=<the Web app URL from step 1.4>
FORMS_SHEET_SECRET=<the SECRET from step 1.3>
```

Restart the API. With these unset, rows are skipped and only logged.

## 3. Check it

Submit one family and one daycare on the daycare waitlist page. Each should appear as a row in
**Daycare waitlist** within a few seconds, and as an email at forms@poppynz.com.

## Notes

- A re-sign-up (same email and type) changes nothing: the first sign-up stays as it is in
  the database, and no new Sheet row or email is sent. Nobody has proved the address is
  theirs, so a second form cannot overwrite the first. Someone who wants their details
  changed writes to support. The admin CSV
  (`/api/v1/admin/daycare-waitlist?format=csv`) is the list.
- If the script is edited, use **Deploy → Manage deployments → Edit → New version** so the
  URL stays the same.
- The Sheet holds personal information (names, emails, phone numbers, postal codes). Share it
  only with people who need it.
