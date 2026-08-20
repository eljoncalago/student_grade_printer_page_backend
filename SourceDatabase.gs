// ============================================================
// SGMS QR PRINTER + REPORT CARD — SourceDatabase.gs (NEW)
// Read-only access helpers for the original SGMS spreadsheet.
// NEVER writes, inserts, updates, or deletes from source.
// ============================================================

/**
 * Open the configured source spreadsheet.
 * Returns null if not configured or not accessible.
 */
function getSourceSpreadsheet() {
  return getSourceDatabase(); // delegates to Config.gs
}

/**
 * Get a specific sheet from the source spreadsheet.
 * @param {string} sheetName
 * @returns {GoogleAppsScript.Spreadsheet.Sheet|null}
 */
function getSourceSheet(sheetName) {
  var ss = getSourceSpreadsheet();
  if (!ss) return null;

  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    Logger.log('getSourceSheet: sheet not found: ' + sheetName);
    return null;
  }
  return sheet;
}

/**
 * Read all rows from a source sheet as an array of objects.
 * First row is treated as headers.
 * @param {string} sheetName
 * @returns {Object[]|null} array of row objects, or null on error
 */
function getAllSourceRecords(sheetName) {
  try {
    var sheet = getSourceSheet(sheetName);
    if (!sheet) return null;

    var data = sheet.getDataRange().getValues();
    if (data.length < 2) return []; // header only or empty

    var headers = data[0].map(function(h) { return String(h).trim(); });
    var records = [];

    for (var i = 1; i < data.length; i++) {
      var row = data[i];
      // Skip completely empty rows
      var isEmpty = row.every(function(cell) { return cell === '' || cell === null || cell === undefined; });
      if (isEmpty) continue;

      var obj = {};
      headers.forEach(function(header, idx) {
        obj[header] = row[idx];
      });
      records.push(obj);
    }

    return records;
  } catch (e) {
    Logger.log('getAllSourceRecords error (' + sheetName + '): ' + e.message);
    return null;
  }
}

/**
 * Find a single record by ID field.
 * @param {string} sheetName
 * @param {string} idField  - column header name (e.g. 'STUDENT_ID')
 * @param {string} id       - value to match
 * @returns {Object|null}
 */
function findSourceRecordById(sheetName, idField, id) {
  var records = getAllSourceRecords(sheetName);
  if (!records) return null;

  var idStr = String(id).trim();
  for (var i = 0; i < records.length; i++) {
    if (String(records[i][idField]).trim() === idStr) {
      return records[i];
    }
  }
  return null;
}

/**
 * Find all records matching given criteria (key-value pairs).
 * @param {string} sheetName
 * @param {Object} criteria  - e.g. { STUDENT_ID: 'S001' }
 * @returns {Object[]|null}
 */
function findSourceRecords(sheetName, criteria) {
  var records = getAllSourceRecords(sheetName);
  if (!records) return null;

  return records.filter(function(record) {
    return Object.keys(criteria).every(function(key) {
      return String(record[key]).trim() === String(criteria[key]).trim();
    });
  });
}

/**
 * Check if the source spreadsheet is configured and accessible.
 * @returns {{ configured: boolean, accessible: boolean, error: string|null }}
 */
function isSourceConfiguredAndAccessible() {
  if (!isSourceConfigured()) {
    return { configured: false, accessible: false, error: 'SOURCE_SPREADSHEET_ID not set.' };
  }

  try {
    var ss = getSourceSpreadsheet();
    if (!ss) {
      return { configured: true, accessible: false, error: 'Cannot open spreadsheet. Check the ID and sharing permissions.' };
    }
    // Try reading a sheet to confirm access
    var sheets = ss.getSheets();
    return { configured: true, accessible: true, error: null, sheetCount: sheets.length };
  } catch (e) {
    return { configured: true, accessible: false, error: e.message };
  }
}
