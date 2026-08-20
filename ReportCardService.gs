// ============================================================
// SGMS QR PRINTER + REPORT CARD — ReportCardService.gs (NEW)
// Calculates student report card data from source SGMS DB.
// Grade calculation is an EXACT port of GradeCalculation.gs
// from the original sgms_backend — DO NOT CHANGE THE FORMULA.
// ============================================================

/**
 * Handler: get report card for a single student.
 * Payload: { studentId: string }
 */
function handleGetStudentReportCard(payload, token) {
  try {
    if (!payload || !payload.studentId) {
      return createResponse(false, null, 'studentId is required.');
    }

    var result = calculateStudentReportCard(payload.studentId);
    if (!result.success) {
      return createResponse(false, null, result.error);
    }

    return createResponse(true, result.data);
  } catch (e) {
    Logger.log('handleGetStudentReportCard error: ' + e.message);
    return createResponse(false, null, 'Internal error: ' + e.message);
  }
}

/**
 * Handler: get report cards for multiple students.
 * Payload: { studentIds: string[] }
 */
function handleGetMultipleReportCards(payload, token) {
  try {
    if (!payload || !payload.studentIds || !Array.isArray(payload.studentIds)) {
      return createResponse(false, null, 'studentIds array is required.');
    }

    if (payload.studentIds.length === 0) {
      return createResponse(true, []);
    }

    var results = [];
    var errors = [];

    payload.studentIds.forEach(function(studentId) {
      var result = calculateStudentReportCard(studentId);
      if (result.success) {
        results.push(result.data);
      } else {
        errors.push({ studentId: studentId, error: result.error });
      }
    });

    return createResponse(true, {
      reportCards: results,
      errors: errors,
      total: payload.studentIds.length,
      successful: results.length,
      failed: errors.length
    });
  } catch (e) {
    Logger.log('handleGetMultipleReportCards error: ' + e.message);
    return createResponse(false, null, 'Internal error: ' + e.message);
  }
}

/**
 * Handler: test source connection.
 * Returns { connected, schoolName, studentCount, termCount }
 */
function handleTestSourceConnection(payload, token) {
  try {
    var check = isSourceConfiguredAndAccessible();

    if (!check.configured) {
      return createResponse(true, {
        connected: false,
        schoolName: '',
        studentCount: 0,
        termCount: 0,
        message: 'Source spreadsheet not configured. Go to Settings to add the Spreadsheet ID.'
      });
    }

    if (!check.accessible) {
      return createResponse(true, {
        connected: false,
        schoolName: '',
        studentCount: 0,
        termCount: 0,
        message: check.error || 'Cannot access spreadsheet.'
      });
    }

    // Read counts
    var students = getAllSourceRecords(CONFIG.SOURCE_SHEETS.STUDENTS) || [];
    var terms = getAllSourceRecords(CONFIG.SOURCE_SHEETS.GRADING_TERMS) || [];
    var settings = getSourceSettingsData();

    return createResponse(true, {
      connected: true,
      schoolName: settings.schoolName || '',
      studentCount: students.length,
      termCount: terms.length
    });
  } catch (e) {
    Logger.log('handleTestSourceConnection error: ' + e.message);
    return createResponse(true, {
      connected: false,
      schoolName: '',
      studentCount: 0,
      termCount: 0,
      message: 'Error: ' + e.message
    });
  }
}

/**
 * Read school settings from source SETTINGS sheet.
 * @returns {{ schoolName: string, calculationMode: string, overallPassingPercent: number }}
 */
function getSourceSettingsData() {
  var defaults = {
    schoolName: '',
    calculationMode: 'STRICT',
    overallPassingPercent: 50
  };

  try {
    var records = getAllSourceRecords(CONFIG.SOURCE_SHEETS.SETTINGS);
    if (!records || records.length === 0) return defaults;

    var settingsMap = {};
    records.forEach(function(row) {
      if (row.SETTING_KEY) {
        settingsMap[String(row.SETTING_KEY).trim()] = row.SETTING_VALUE;
      }
    });

    return {
      schoolName: settingsMap['SCHOOL_NAME'] || defaults.schoolName,
      calculationMode: settingsMap['CALCULATION_MODE'] || defaults.calculationMode,
      overallPassingPercent: parseFloat(settingsMap['OVERALL_PASSING_PERCENT']) || defaults.overallPassingPercent
    };
  } catch (e) {
    Logger.log('getSourceSettingsData error: ' + e.message);
    return defaults;
  }
}

// ── GRADE CALCULATION ─────────────────────────────────────────
// EXACT port of calculateStudentGrades() from sgms_backend
// GradeCalculation.gs — DO NOT MODIFY THE FORMULA.
// ─────────────────────────────────────────────────────────────

/**
 * Calculate full report card data for a student.
 * @param {string} studentId
 * @returns {{ success: boolean, data: ReportCardData|null, error: string|null }}
 */
function calculateStudentReportCard(studentId) {
  // 1. Check source is configured
  if (!isSourceConfigured()) {
    return {
      success: false,
      data: null,
      error: 'Academic data source not configured. Please go to Settings and enter the Source Spreadsheet ID.'
    };
  }

  var ss = getSourceSpreadsheet();
  if (!ss) {
    return {
      success: false,
      data: null,
      error: 'Cannot access source spreadsheet. Check the Spreadsheet ID and sharing permissions.'
    };
  }

  // 2. Read student
  var student = findSourceRecordById(CONFIG.SOURCE_SHEETS.STUDENTS, 'STUDENT_ID', studentId);
  if (!student) {
    return {
      success: false,
      data: null,
      error: 'Student not found: ' + studentId
    };
  }

  // 3. Read settings
  var settings = getSourceSettingsData();
  var calculationMode = String(settings.calculationMode || 'STRICT').toUpperCase();
  var overallPassingPercent = settings.overallPassingPercent || 50;

  // 4. Read grading terms — sort by TERM_ORDER
  var allTerms = getAllSourceRecords(CONFIG.SOURCE_SHEETS.GRADING_TERMS) || [];
  allTerms.sort(function(a, b) {
    return (parseInt(a.TERM_ORDER) || 0) - (parseInt(b.TERM_ORDER) || 0);
  });

  // 5. Read all activities
  var allActivities = getAllSourceRecords(CONFIG.SOURCE_SHEETS.ACTIVITIES) || [];

  // 6. Read student scores
  var allScores = findSourceRecords(CONFIG.SOURCE_SHEETS.SCORES, { STUDENT_ID: studentId }) || [];

  // Build score lookup: activityId → rawScore
  var scoreMap = {};
  allScores.forEach(function(score) {
    var actId = String(score.ACTIVITY_ID).trim();
    scoreMap[actId] = parseFloat(score.RAW_SCORE) || 0;
  });

  // 7. Student grade level
  var studentGradeLevel = String(student.GRADE_LEVEL).trim();

  // 8. Calculate per term
  var termGrades = [];
  var overallGrade = 0;

  allTerms.forEach(function(term) {
    var termId = String(term.TERM_ID).trim();
    var weightPercent = parseFloat(term.WEIGHT_PERCENT) || 0;

    // Skip terms with 0 weight
    if (weightPercent === 0) return;

    // Filter activities for this term
    var termActivities = allActivities.filter(function(act) {
      if (String(act.TERM_ID).trim() !== termId) return false;

      // Filter by IS_ACTIVE
      var isActive = act.IS_ACTIVE;
      if (isActive !== true && String(isActive).toUpperCase() !== 'TRUE') return false;

      // Filter by GRADE_LEVEL (blank = shared all grades)
      var actGrade = String(act.GRADE_LEVEL).trim();
      if (actGrade === '' || actGrade === 'undefined' || actGrade === 'null') return true;
      return actGrade === studentGradeLevel;
    });

    // Skip terms with no active activities
    if (termActivities.length === 0) return;

    // Sort activities by ACTIVITY_ORDER
    termActivities.sort(function(a, b) {
      return (parseInt(a.ACTIVITY_ORDER) || 0) - (parseInt(b.ACTIVITY_ORDER) || 0);
    });

    // Calculate scores
    var totalMaxScore = 0;
    var totalRawScore = 0;
    var activityDetails = [];

    termActivities.forEach(function(act) {
      var actId = String(act.ACTIVITY_ID).trim();
      var maxScore = parseFloat(act.MAX_SCORE) || 0;
      var hasScore = scoreMap.hasOwnProperty(actId);
      var rawScore = hasScore ? (scoreMap[actId] || 0) : 0;

      if (calculationMode === 'STRICT') {
        // STRICT: count ALL activities regardless of whether scored
        totalMaxScore += maxScore;
        totalRawScore += rawScore;
      } else {
        // PROGRESS: only count activities that have scores
        if (hasScore) {
          totalMaxScore += maxScore;
          totalRawScore += rawScore;
        }
      }

      activityDetails.push({
        activityId: actId,
        activityName: String(act.ACTIVITY_NAME || '').trim(),
        activityType: String(act.ACTIVITY_TYPE || '').trim(),
        maxScore: maxScore,
        rawScore: rawScore,
        hasScore: hasScore
      });
    });

    // Calculate percentages
    var rawPercentage = totalMaxScore > 0 ? (totalRawScore / totalMaxScore) * 100 : 0;
    var weightedScore = (rawPercentage * weightPercent) / 100;

    // Term passing: check against term's PASSING_PERCENT
    var termPassingPercent = parseFloat(term.PASSING_PERCENT) || 50;
    var termPassed = rawPercentage >= termPassingPercent;

    termGrades.push({
      termId: termId,
      termName: String(term.TERM_NAME || '').trim(),
      termOrder: parseInt(term.TERM_ORDER) || 0,
      weight: weightPercent,
      rawPercentage: Math.round(rawPercentage * 100) / 100,
      weightedScore: Math.round(weightedScore * 100) / 100,
      passed: termPassed,
      activities: activityDetails,
      totalMaxScore: totalMaxScore,
      totalRawScore: Math.round(totalRawScore * 100) / 100
    });

    overallGrade += weightedScore;
  });

  // 9. Round overall grade to 2 decimal places
  overallGrade = Math.round(overallGrade * 100) / 100;
  var overallPassed = overallGrade >= overallPassingPercent;

  // 10. Build display name
  var englishName = String(student.ENGLISH_NAME || '').trim();
  var thaiName = String(student.THAI_NAME || '').trim();
  var displayName = englishName || thaiName || studentId;

  // 11. Assemble ReportCardData
  var reportCardData = {
    studentId: studentId,
    studentName: displayName,
    thaiName: thaiName,
    englishName: englishName,
    gradeLevel: parseInt(student.GRADE_LEVEL) || 0,
    section: parseInt(student.SECTION_NUMBER) || 0,
    classNumber: parseInt(student.CLASS_NUMBER) || 0,
    academicYear: '',   // Not stored in STUDENTS — can be added to SETTINGS if needed
    schoolName: settings.schoolName || '',
    calculationMode: calculationMode,
    termGrades: termGrades,
    overallGrade: overallGrade,
    overallPassed: overallPassed,
    overallPassingPercent: overallPassingPercent
  };

  return { success: true, data: reportCardData, error: null };
}
