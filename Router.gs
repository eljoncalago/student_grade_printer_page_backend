// ============================================================
// SGMS QR PRINTER + REPORT CARD — Router.gs
// MODIFIED: Added new routes for settings and report cards.
// EXISTING routes are PRESERVED — nothing removed.
// ============================================================

/**
 * Main HTTP POST entry point for Google Apps Script Web App.
 */
function doPost(e) {
  try {
    var body = JSON.parse(e.postData.contents);
    var action = body.action;
    var token = body.token || null;

    // Remove token from payload before passing to handlers
    var payload = Object.assign({}, body);
    delete payload.action;
    delete payload.token;

    return routeRequest(action, payload, token);
  } catch (err) {
    Logger.log('doPost error: ' + err.message);
    return ContentService
      .createTextOutput(JSON.stringify({ success: false, error: 'Invalid request: ' + err.message }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

/**
 * HTTP GET — health check / CORS preflight.
 */
function doGet(e) {
  return ContentService
    .createTextOutput(JSON.stringify({ success: true, message: 'SGMS QR Printer API is running.' }))
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * Route an action to the appropriate handler.
 * @param {string} action
 * @param {Object} payload
 * @param {string|null} token
 */
function routeRequest(action, payload, token) {
  var result;

  try {
    switch (action) {

      // ── Auth ──────────────────────────────────────────────
      case 'login':
        result = handleLogin(payload);
        break;

      case 'validateSession':
        result = handleValidateSession(payload, token);
        break;

      // ── Students ──────────────────────────────────────────
      case 'getStudents':
        result = handleGetStudents(payload, token);
        break;

      case 'getStudent':
        result = handleGetStudent(payload, token);
        break;

      case 'createStudent':
        result = handleCreateStudent(payload, token);
        break;

      case 'updateStudent':
        result = handleUpdateStudent(payload, token);
        break;

      case 'deleteStudent':
        result = handleDeleteStudent(payload, token);
        break;

      case 'searchStudents':
        result = handleSearchStudents(payload, token);
        break;

      // ── QR ────────────────────────────────────────────────
      case 'generateStudentQR':
        result = handleGenerateStudentQR(payload, token);
        break;

      case 'generateBatchQR':
        result = handleGenerateBatchQR(payload, token);
        break;

      case 'validateQR':
        result = handleValidateQR(payload);
        break;

      // ── Import / Export ───────────────────────────────────
      case 'importStudents':
        result = handleImportStudents(payload, token);
        break;

      case 'exportStudents':
        result = handleExportStudents(payload, token);
        break;

      // ── Audit ─────────────────────────────────────────────
      case 'getAuditLog':
        result = handleGetAuditLog(payload, token);
        break;

      // ── Admins ────────────────────────────────────────────
      case 'getAdmins':
        result = handleGetAdmins(payload, token);
        break;

      case 'createAdmin':
        result = handleCreateAdmin(payload, token);
        break;

      case 'changePassword':
        result = handleChangePassword(payload, token);
        break;

      // ── Settings (NEW) ────────────────────────────────────
      case 'getSourceSettings':
        result = handleGetSourceSettings(payload);
        break;

      case 'updateSourceSettings':
        result = handleUpdateSourceSettings(payload, token);
        break;

      // ── Report Cards (NEW) ────────────────────────────────
      case 'testSourceConnection':
        result = handleTestSourceConnection(payload, token);
        break;

      case 'getStudentReportCard':
        result = handleGetStudentReportCard(payload, token);
        break;

      case 'getMultipleReportCards':
        result = handleGetMultipleReportCards(payload, token);
        break;

      // ── Unknown ───────────────────────────────────────────
      default:
        result = createResponse(false, null, 'Unknown action: ' + action);
    }
  } catch (e) {
    Logger.log('routeRequest error for action "' + action + '": ' + e.message);
    result = createResponse(false, null, 'Handler error: ' + e.message);
  }

  return ContentService
    .createTextOutput(JSON.stringify(result))
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * Standard response builder.
 * @param {boolean} success
 * @param {*} data
 * @param {string|null} error
 */
function createResponse(success, data, error) {
  var response = { success: success };
  if (data !== null && data !== undefined) response.data = data;
  if (error) response.error = error;
  return response;
}
