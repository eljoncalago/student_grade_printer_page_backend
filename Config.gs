// ============================================================
// SGMS QR PRINTER + REPORT CARD — Config.gs
// MODIFIED: Added getSourceDatabase() for source spreadsheet
// ============================================================

var CONFIG = {
  SPREADSHEET_NAME: 'QR_GENERATOR_DATABASE',
  SHEETS: {
    STUDENTS: 'STUDENTS',
    QR_TOKENS: 'QR_TOKENS',
    ADMINS: 'ADMINS',
    AUDIT_LOG: 'AUDIT_LOG'
  },
  // Source SGMS database sheet names (READ-ONLY)
  SOURCE_SHEETS: {
    STUDENTS: 'STUDENTS',
    GRADING_TERMS: 'GRADING_TERMS',
    ACTIVITIES: 'ACTIVITIES',
    SCORES: 'SCORES',
    SETTINGS: 'SETTINGS'
  },
  SESSION_DURATION_HOURS: 24,
  MAX_QR_PER_BATCH: 100
};

/**
 * Get the QR Generator's own database spreadsheet.
 * Uses PropertiesService key: 'QR_DATABASE_ID'
 */
function getDatabase() {
  var props = PropertiesService.getScriptProperties();
  var spreadsheetId = props.getProperty('QR_DATABASE_ID');

  if (!spreadsheetId) {
    // Try to find by name
    var files = DriveApp.getFilesByName(CONFIG.SPREADSHEET_NAME);
    if (files.hasNext()) {
      var file = files.next();
      spreadsheetId = file.getId();
      props.setProperty('QR_DATABASE_ID', spreadsheetId);
    } else {
      throw new Error('QR Generator database not found. Please set QR_DATABASE_ID in Script Properties.');
    }
  }

  return SpreadsheetApp.openById(spreadsheetId);
}

/**
 * Get the SOURCE (original SGMS) spreadsheet — READ ONLY.
 * Uses PropertiesService key: 'SOURCE_SPREADSHEET_ID'
 * Returns null if not configured (not an error — just not set up yet).
 */
function getSourceDatabase() {
  var props = PropertiesService.getScriptProperties();
  var spreadsheetId = props.getProperty('SOURCE_SPREADSHEET_ID');

  if (!spreadsheetId || spreadsheetId.trim() === '') {
    return null;
  }

  try {
    var ss = SpreadsheetApp.openById(spreadsheetId.trim());
    return ss;
  } catch (e) {
    Logger.log('getSourceDatabase error: ' + e.message);
    return null;
  }
}

/**
 * Check if SOURCE_SPREADSHEET_ID is configured.
 */
function isSourceConfigured() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('SOURCE_SPREADSHEET_ID');
  return !!(id && id.trim() !== '');
}
