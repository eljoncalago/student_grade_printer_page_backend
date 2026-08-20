// ============================================================
// SGMS QR PRINTER + REPORT CARD — SettingsService.gs (NEW)
// Manages SOURCE_SPREADSHEET_ID in PropertiesService.
// ============================================================

/**
 * Handler: get current source settings.
 * Does NOT require authentication — used on Settings page load.
 * Payload: {}
 */
function handleGetSourceSettings(payload) {
  try {
    var props = PropertiesService.getScriptProperties();
    var spreadsheetId = props.getProperty('SOURCE_SPREADSHEET_ID') || '';

    var connected = false;
    var schoolName = '';

    if (spreadsheetId.trim() !== '') {
      // Quick connectivity check
      try {
        var ss = SpreadsheetApp.openById(spreadsheetId.trim());
        if (ss) {
          connected = true;
          var settingsData = getSourceSettingsData();
          schoolName = settingsData.schoolName || '';
        }
      } catch (e) {
        connected = false;
      }
    }

    return createResponse(true, {
      spreadsheetId: spreadsheetId,
      connected: connected,
      schoolName: schoolName,
      lastTested: null
    });
  } catch (e) {
    Logger.log('handleGetSourceSettings error: ' + e.message);
    return createResponse(false, null, 'Failed to read settings: ' + e.message);
  }
}

/**
 * Handler: save source spreadsheet ID.
 * Requires admin token.
 * Payload: { spreadsheetId: string }
 */
function handleUpdateSourceSettings(payload, token) {
  try {
    // Validate token
    if (!token) {
      return createResponse(false, null, 'Authentication required.');
    }
    var sessionData = validateSession(token);
    if (!sessionData || !sessionData.valid) {
      return createResponse(false, null, 'Invalid or expired session.');
    }

    if (!payload || !payload.spreadsheetId) {
      return createResponse(false, null, 'spreadsheetId is required.');
    }

    var newId = String(payload.spreadsheetId).trim();

    if (newId === '') {
      return createResponse(false, null, 'Spreadsheet ID cannot be empty.');
    }

    // Validate the spreadsheet is accessible before saving
    var schoolName = '';
    try {
      var ss = SpreadsheetApp.openById(newId);
      if (!ss) {
        return createResponse(false, null, 'Cannot open spreadsheet with the provided ID. Check the ID and sharing permissions.');
      }
      // Try to read settings
      var props2 = PropertiesService.getScriptProperties();
      props2.setProperty('SOURCE_SPREADSHEET_ID', newId);
      var settingsData = getSourceSettingsData();
      schoolName = settingsData.schoolName || '';
    } catch (e) {
      return createResponse(false, null,
        'Cannot access spreadsheet: ' + e.message +
        '. Make sure the spreadsheet is shared with the Google account running this Apps Script.'
      );
    }

    // Save to PropertiesService
    var props = PropertiesService.getScriptProperties();
    props.setProperty('SOURCE_SPREADSHEET_ID', newId);

    Logger.log('SOURCE_SPREADSHEET_ID updated by admin: ' + sessionData.adminId);

    return createResponse(true, {
      saved: true,
      spreadsheetId: newId,
      schoolName: schoolName
    });
  } catch (e) {
    Logger.log('handleUpdateSourceSettings error: ' + e.message);
    return createResponse(false, null, 'Failed to save settings: ' + e.message);
  }
}
