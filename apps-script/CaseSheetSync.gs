var CASE_CONNECTION_SHEET = "현황시트연결";
var CASE_MAPPING_SHEET = "항목매핑";
var CASE_MEASUREMENT_SHEET = "측정값설정";
var CASE_SNAPSHOT_SHEET = "현황최신";
var CASE_UFOLIO_LATEST_SHEET = "유폴리오최신";
var CASE_COMPARISON_SHEET = "비교결과";
var CASE_PROS_CROSS_SHEET = "보철비교";
var CASE_LATE_SHEET = "지각자";
var CASE_LATE_HEADERS = ["출석번호", "학번", "이름", "구분", "마지막 전송 시각 (한국 시간)", "기준일 대비 일수"];
var CASE_ORTHO_LAB_SHEET = "교정기공";
var CASE_ORTHO_LAB_HEADERS = ["출석번호", "이름", "교정 기공 승인수 누적", "교정 기공 점수 합계"];
var CASE_SUBMISSION_CHECK_SHEET = "전송확인";
// 학생용 파일은 앞의 3열만 가져간다. 학번(D)은 수식 조회용이라 내보내지 않는다.
var CASE_SUBMISSION_CHECK_HEADERS = ["번호", "이름", "최신 유폴 인증 전송일시", "학번"];
var CASE_UNMAPPED_SHEET = "미매핑항목";
var CASE_DIAGNOSTIC_SHEET = "연결진단";
var CASE_SYNC_LOG_SHEET = "동기화로그";

var CASE_SNAPSHOT_HEADERS = [
  "동기화시각", "소스키", "매핑키", "출석번호", "학번", "이름", "과", "현황표시명",
  "완료값", "예정값", "인증대상값", "검토상태", "측정값", "U-FOLIO 대상", "집계방식",
  "우선순위", "상태", "노후",
];
var CASE_COMPARISON_HEADERS = [
  "출석번호", "학번", "이름", "과", "현황표시명", "측정값", "현황값",
  "제출건수", "승인수", "미승인", "환자수", "점수", "최신 유폴 인증",
];
var CASE_MEASUREMENT_HEADERS = ["실습차수", "과", "메뉴/구분", "항목", "측정값"];
var CASE_PROS_CROSS_HEADERS = ["출석번호", "학번", "이름", "항목", "현황조사값", "개인별토탈값", "유폴리오값", "상태"];
// 보철비교: 왼쪽=기존 현황조사(PROS), 오른쪽=개인별토탈(PROS_TOTAL) 시트. 두 값 모두 예정 포함 누적이다.
// 비교결과의 가철·고정·임플은 완료값을 쓰므로 왼쪽은 누적 전용 매핑(PROS_CUM_*)을 읽는다.
// 차팅 케이스 현황(PROS_CHART) 시트는 실시간 현황조사용이라 비교하지 않는다.
var CASE_PROS_CROSS_PAIRS = [
  { label: "가철 누적", left: "PROS_CUM_REMOVABLE", right: "PROS_TOTAL_REMOVABLE" },
  { label: "고정 누적", left: "PROS_CUM_FIXED", right: "PROS_TOTAL_FIXED" },
  { label: "임플 누적", left: "PROS_CUM_IMPLANT", right: "PROS_TOTAL_IMPLANT" },
  { label: "임수 누적", left: "PROS_IMPLANT_ASSIST", right: "PROS_TOTAL_IMPLANT_ASSIST" },
];
// 비교결과의 보철 행은 현황시트 열 순서대로 보여준다.
var CASE_PROS_COMPARISON_ORDER = [
  "PROS_REMOVABLE", "PROS_FIXED", "PROS_IMPLANT", "PROS_IMPLANT_ASSIST", "PROS_CHARTING",
  "PROS_DIAG_TOTAL", "PROS_STUDENT_EVAL", "PROS_FACULTY_OBS", "PROS_LAB", "PROS_LAB_SCORE",
];
var CASE_UNMAPPED_HEADERS = ["매핑키", "소스키", "현황표시명", "검토상태", "인증대상식", "U-FOLIO 대상", "비고"];
var CASE_DIAGNOSTIC_HEADERS = ["시각", "소스키", "행", "상태", "상세"];
var CASE_SYNC_LOG_HEADERS = ["시각", "정상 소스", "실패 소스", "현황 집계", "비교 건수", "상태"];

function case_expressionColumnRefs_(expression) {
  var text = String(expression == null ? "" : expression).trim();
  if (!text) return [];
  var match = /^([A-Z_]+)\((.*)\)$/.exec(text);
  if (!match) throw new Error("지원하지 않는 집계식입니다: " + text);
  var operation = match[1];
  var args = match[2].trim();
  if (operation === "VALUE" || operation === "NUMBER_OR_ZERO" || operation === "NONEMPTY_AS_ONE" || operation === "HAS_STATUS_O") {
    case_columnIndex_(args);
    return [args.toUpperCase()];
  }
  if (operation === "SUM") {
    return args.split(",").map(function (value) {
      var reference = value.trim().toUpperCase();
      case_columnIndex_(reference);
      return reference;
    });
  }
  if (operation === "COUNT_NONEMPTY" || operation === "COUNT_STATUS") {
    var rangeText = operation === "COUNT_STATUS" ? args.split(",")[0].trim() : args;
    var indexes = case_rangeIndexes_(rangeText);
    var output = [];
    for (var index = indexes[0]; index <= indexes[1]; index += 1) output.push(case_columnLetter_(index + 1));
    return output;
  }
  throw new Error("지원하지 않는 집계식입니다: " + text);
}

function case_columnLetter_(column) {
  var result = "";
  var value = column;
  while (value > 0) {
    value -= 1;
    result = String.fromCharCode(65 + (value % 26)) + result;
    value = Math.floor(value / 26);
  }
  return result;
}

function case_requiredColumns_(connection, mappings) {
  var seen = {};
  var columns = [];
  function add(reference) {
    var normalized = String(reference == null ? "" : reference).trim().toUpperCase();
    if (!normalized || seen[normalized]) return;
    case_columnIndex_(normalized);
    seen[normalized] = true;
    columns.push(normalized);
  }
  add(connection.attendanceColumn);
  add(connection.nameColumn);
  mappings.forEach(function (mapping) {
    [mapping.completedExpression, mapping.plannedExpression, mapping.certificationExpression].forEach(function (expression) {
      case_expressionColumnRefs_(expression).forEach(add);
    });
  });
  columns.sort(function (left, right) { return case_columnIndex_(left) - case_columnIndex_(right); });
  return columns;
}

function case_attendanceKey_(value) {
  var text = String(value == null ? "" : value).trim();
  return /^\d+$/.test(text) ? String(Number(text)) : text;
}

function case_clone_(value) {
  var output = {};
  Object.keys(value || {}).forEach(function (key) { output[key] = value[key]; });
  return output;
}

function case_refreshAll_(services) {
  var now = services.now();
  var connections = services.getConnections().filter(function (row) { return String(row.active).toUpperCase() === "Y"; });
  var mappings = services.getMappings().filter(function (row) { return String(row.active).toUpperCase() === "Y"; });
  var measurementSettings = services.getMeasurementSettings ? services.getMeasurementSettings() : {};
  // 같은 항목을 측정값을 나눠 비교하는 매핑(영상 IO 매수·점수, 보철 기공 승인수·점수)은
  // 측정값설정 한 칸으로 덮으면 한 행으로 합쳐져 사라지므로 각 매핑의 측정값을 그대로 쓴다.
  var ownMeasurementsByTarget = {};
  mappings.forEach(function (mapping) {
    var key = case_firstTargetKey_(mapping.ufolioTargets);
    ownMeasurementsByTarget[key] = ownMeasurementsByTarget[key] || {};
    ownMeasurementsByTarget[key][case_effectiveMeasurement_(mapping, {})] = true;
  });
  mappings.forEach(function (mapping) {
    var split = Object.keys(ownMeasurementsByTarget[case_firstTargetKey_(mapping.ufolioTargets)]).length > 1;
    mapping.measurement = case_effectiveMeasurement_(mapping, split ? {} : measurementSettings);
  });
  var latestByKey = services.getLatestUfolio();
  var latestSubmissionAt = services.getLatestSubmissionAt ? services.getLatestSubmissionAt() : {};
  var rosterByAttendance = {};
  var rosterIds = {};
  services.getRoster().forEach(function (student) {
    rosterByAttendance[case_attendanceKey_(student.attendanceNo)] = student;
    rosterIds[String(student.studentId)] = true;
  });
  // 명단에서 빠진 학생은 원본 읽기가 실패해도 이전 스냅샷으로 되살아나지 않는다.
  // 비활성으로 바꾼 매핑의 이전 스냅샷도 남기지 않고, 검토상태는 현재 매핑을 따른다.
  // (그대로 두면 끈 매핑의 예전 '승인' 행이 비교결과에 계속 남는다.)
  var mappingByKey = {};
  mappings.forEach(function (mapping) { mappingByKey[mapping.mappingKey] = mapping; });
  var previous = services.getPreviousSnapshot().filter(function (row) {
    return rosterIds[String(row.studentId)] && mappingByKey[row.mappingKey];
  });
  previous.forEach(function (row) { row.reviewStatus = mappingByKey[row.mappingKey].reviewStatus; });

  var snapshotRows = previous.map(case_clone_);
  // 이전 스냅샷을 유지하는(원본 실패 등) 행에도 현재 측정값설정을 다시 적용한다.
  var measurementByMapping = {};
  mappings.forEach(function (mapping) { measurementByMapping[mapping.mappingKey] = mapping.measurement; });
  snapshotRows.forEach(function (row) {
    if (measurementByMapping[row.mappingKey]) row.measurement = measurementByMapping[row.mappingKey];
  });
  var diagnostics = [];
  var connectionResults = [];

  connections.forEach(function (connection) {
    var sourceMappings = mappings.filter(function (mapping) { return mapping.sourceKey === connection.sourceKey; });
    try {
      if (!String(connection.url || "").trim()) throw new Error("스프레드시트 URL이 비어 있습니다.");
      var requiredColumns = case_requiredColumns_(connection, sourceMappings);
      var readRows = services.readSource(connection, requiredColumns);
      if (!Array.isArray(readRows)) throw new Error("원본 읽기 결과가 배열이 아닙니다.");
      var nextSourceRows = [];
      var seenAttendance = {};
      readRows.forEach(function (readRow, readIndex) {
        var values = Array.isArray(readRow) ? readRow : readRow.values;
        var rowNumber = Array.isArray(readRow) ? readIndex + Number(connection.firstDataRow || 1) : readRow.rowNumber;
        var attendance = values[case_columnIndex_(connection.attendanceColumn)];
        if (case_isBlank_(attendance)) return;
        var attendanceKey = case_attendanceKey_(attendance);
        if (seenAttendance[attendanceKey]) throw new Error("출석번호가 중복되었습니다: " + attendanceKey);
        seenAttendance[attendanceKey] = true;
        var student = rosterByAttendance[attendanceKey];
        var sourceName = values[case_columnIndex_(connection.nameColumn)];
        if (!student || case_normalizeName_(sourceName) !== case_normalizeName_(student.name)) {
          diagnostics.push({
            at: now,
            sourceKey: connection.sourceKey,
            rowNumber: rowNumber,
            status: "학생불일치",
            detail: "출석번호 또는 이름이 학생명단과 일치하지 않습니다.",
          });
          return;
        }
        sourceMappings.forEach(function (mapping) {
          try {
            var completed = mapping.completedExpression ? case_evaluateExpression_(mapping.completedExpression, values) : "";
            var planned = mapping.plannedExpression ? case_evaluateExpression_(mapping.plannedExpression, values) : "";
            var certification = case_evaluateExpression_(mapping.certificationExpression, values);
            nextSourceRows.push({
              syncedAt: now,
              sourceKey: connection.sourceKey,
              mappingKey: mapping.mappingKey,
              attendanceNo: student.attendanceNo,
              studentId: student.studentId,
              name: student.name,
              department: mapping.department || connection.department || "",
              label: mapping.label,
              completedValue: completed,
              plannedValue: planned,
              sourceValue: certification,
              reviewStatus: mapping.reviewStatus,
              measurement: mapping.measurement,
              ufolioTargets: mapping.ufolioTargets,
              aggregation: mapping.aggregation,
              priority: Number(mapping.priority || connection.priority || 0),
              status: mapping.reviewStatus === "승인" ? "정상" : "매핑대기",
              stale: false,
            });
          } catch (error) {
            throw new Error("행 " + rowNumber + " / " + mapping.mappingKey + ": " + String(error.message || error));
          }
        });
      });
      snapshotRows = snapshotRows.filter(function (row) { return row.sourceKey !== connection.sourceKey; }).concat(nextSourceRows);
      connectionResults.push({ sourceKey: connection.sourceKey, lastSuccess: now, status: "정상", error: "" });
    } catch (error) {
      var retained = previous.filter(function (row) { return row.sourceKey === connection.sourceKey; }).map(function (row) {
        var stale = case_clone_(row);
        stale.stale = true;
        stale.status = "원본노후";
        if (measurementByMapping[stale.mappingKey]) stale.measurement = measurementByMapping[stale.mappingKey];
        return stale;
      });
      snapshotRows = snapshotRows.filter(function (row) { return row.sourceKey !== connection.sourceKey; }).concat(retained);
      var message = String(error.message || error);
      connectionResults.push({ sourceKey: connection.sourceKey, lastSuccess: "", status: retained.length ? "원본노후" : "원본오류", error: message });
      diagnostics.push({ at: now, sourceKey: connection.sourceKey, rowNumber: "", status: retained.length ? "원본노후" : "원본오류", detail: message });
    }
  });

  var unmappedRows = mappings.filter(function (mapping) { return mapping.reviewStatus !== "승인"; }).map(function (mapping) {
    return {
      mappingKey: mapping.mappingKey,
      sourceKey: mapping.sourceKey,
      label: mapping.label,
      reviewStatus: mapping.reviewStatus,
      certificationExpression: mapping.certificationExpression,
      ufolioTargets: mapping.ufolioTargets,
      note: mapping.note || "",
    };
  });

  var winnerByKey = {};
  snapshotRows.forEach(function (row) {
    if (row.reviewStatus !== "승인") return;
    var signature = [row.studentId, row.measurement, String(row.ufolioTargets || "").split(/\r?\n/).sort().join("\n")].join("|");
    var previousWinner = winnerByKey[signature];
    if (!previousWinner || Number(row.priority || 0) > Number(previousWinner.priority || 0)) winnerByKey[signature] = row;
  });

  // 비교결과에는 승인된 매핑만 올린다. 검토필요·보류는 (숨김) 미매핑항목에서만 관리한다.
  var comparisonRows = [];
  snapshotRows.forEach(function (row) {
    if (row.reviewStatus !== "승인") return;
    var signature = [row.studentId, row.measurement, String(row.ufolioTargets || "").split(/\r?\n/).sort().join("\n")].join("|");
    if (winnerByKey[signature] !== row) return;
    var aggregated = case_aggregateUfolio_({
      ufolioTargets: row.ufolioTargets,
      measurement: row.measurement,
      aggregation: row.aggregation,
    }, latestByKey, row.studentId);
    if (case_isBlank_(row.sourceValue) && !aggregated.found && !aggregated.unavailable) return;
    var comparisonStatus;
    if (row.stale || row.status === "원본노후") comparisonStatus = "원본노후";
    else if (row.status === "원본오류") comparisonStatus = "원본오류";
    else if (aggregated.unavailable) comparisonStatus = "U-FOLIO측정값안받음";
    else if (!aggregated.found && aggregated.targetFound) comparisonStatus = "U-FOLIO측정값없음";
    else comparisonStatus = case_compareValues_(row.sourceValue, aggregated.found ? aggregated.value : "");
    comparisonRows.push(case_comparisonRow_(row, aggregated, comparisonStatus, latestSubmissionAt[row.studentId] || ""));
  });

  snapshotRows.sort(case_snapshotSort_);
  comparisonRows.sort(case_comparisonSort_);
  unmappedRows.sort(function (left, right) { return String(left.mappingKey).localeCompare(String(right.mappingKey), "ko"); });
  return {
    snapshotRows: snapshotRows,
    comparisonRows: comparisonRows,
    prosCrossRows: case_prosCrossRows_(snapshotRows, latestByKey),
    unmappedRows: unmappedRows,
    diagnostics: diagnostics,
    connectionResults: connectionResults,
  };
}

// 보철비교: 현황조사 시트와 개인별토탈 시트의 같은 항목을 나란히 비교하고,
// 참고용으로 해당 항목의 유폴리오 값(스냅샷의 측정값 기준)을 붙인다.
function case_prosCrossRows_(snapshotRows, latestByKey) {
  var relevant = {};
  CASE_PROS_CROSS_PAIRS.forEach(function (pair) {
    relevant[pair.left] = true;
    relevant[pair.right] = true;
  });
  var rowByKey = {};
  var anchorByStudent = {};
  snapshotRows.forEach(function (row) {
    if (!relevant[row.mappingKey] || row.reviewStatus !== "승인") return;
    rowByKey[row.mappingKey + "|" + row.studentId] = row;
    if (!anchorByStudent[row.studentId]) anchorByStudent[row.studentId] = row;
  });
  var output = [];
  Object.keys(anchorByStudent).forEach(function (studentId) {
    CASE_PROS_CROSS_PAIRS.forEach(function (pair, order) {
      var left = rowByKey[pair.left + "|" + studentId];
      var right = rowByKey[pair.right + "|" + studentId];
      if (!left && !right) return;
      var anchor = left || right;
      var aggregated = case_aggregateUfolio_(anchor, latestByKey, studentId);
      output.push({
        attendanceNo: anchor.attendanceNo,
        studentId: studentId,
        name: anchor.name,
        label: pair.label,
        order: order,
        leftValue: left ? left.sourceValue : "",
        rightValue: right ? right.sourceValue : "",
        ufolioValue: aggregated.targetFound ? (aggregated.found ? aggregated.value : "") : "미인증",
        status: !left || !right
          ? "원본누락"
          : (case_compareValues_(left.sourceValue, right.sourceValue) === "일치" ? "일치" : "불일치"),
      });
    });
  });
  output.sort(function (left, right) {
    var leftNo = Number(left.attendanceNo);
    var rightNo = Number(right.attendanceNo);
    if (isFinite(leftNo) && isFinite(rightNo) && leftNo !== rightNo) return leftNo - rightNo;
    return left.order - right.order;
  });
  return output;
}

function case_comparisonRow_(row, aggregated, status, latestAuthAt) {
  var authenticated = !!(aggregated && aggregated.targetFound);
  var ufolioValue = aggregated && aggregated.unavailable ? "안받음" : (aggregated && aggregated.found ? aggregated.value : "");
  var metrics = (aggregated && aggregated.metrics) || {};
  // 유폴리오 화면의 "제출 건수" = 승인 + 승인대기 합(tot_cnt). RAW에는 미승인(submit_cnt)만 있으므로 여기서 합산한다.
  var approvedMetric = metrics["승인수"];
  var pendingValue = aggregated ? aggregated.pending : "";
  var submitTotal = case_isBlank_(approvedMetric) && case_isBlank_(pendingValue)
    ? ""
    : Number(approvedMetric || 0) + Number(pendingValue || 0);
  return {
    // 제출건수·승인수·미승인·환자수·점수를 모두 표시. 인증을 아예 안 보낸 학생은 전부 "미인증".
    submitDisplay: authenticated ? submitTotal : "미인증",
    approvedDisplay: authenticated ? (metrics["승인수"] == null ? "" : metrics["승인수"]) : "미인증",
    pendingDisplay: authenticated ? pendingValue : "미인증", // 미승인 = 제출건수 - 승인수 (submit_cnt)
    patientDisplay: authenticated ? (metrics["환자수"] == null ? "" : metrics["환자수"]) : "미인증",
    scoreDisplay: authenticated ? (metrics["점수"] == null ? "" : metrics["점수"]) : "미인증",
    attendanceNo: row.attendanceNo,
    studentId: row.studentId,
    name: row.name,
    department: row.department,
    label: row.label,
    measurement: row.measurement,
    sourceValue: row.sourceValue,
    ufolioValue: ufolioValue,
    ufolioDisplay: authenticated ? ufolioValue : "미인증",
    pendingWait: aggregated ? aggregated.pending : "",
    latestAuthAt: latestAuthAt || "",
    status: status,
    sourceKey: row.sourceKey,
    mappingKey: row.mappingKey,
    syncedAt: row.syncedAt,
  };
}

function case_snapshotSort_(left, right) {
  var leftNo = Number(left.attendanceNo);
  var rightNo = Number(right.attendanceNo);
  if (isFinite(leftNo) && isFinite(rightNo) && leftNo !== rightNo) return leftNo - rightNo;
  return [left.sourceKey, left.mappingKey].join("|").localeCompare([right.sourceKey, right.mappingKey].join("|"), "ko");
}

function case_comparisonSort_(left, right) {
  var leftNo = Number(left.attendanceNo);
  var rightNo = Number(right.attendanceNo);
  if (isFinite(leftNo) && isFinite(rightNo) && leftNo !== rightNo) return leftNo - rightNo;
  var byDepartment = String(left.department).localeCompare(String(right.department), "ko");
  if (byDepartment) return byDepartment;
  var byOrder = case_prosComparisonRank_(left) - case_prosComparisonRank_(right);
  return byOrder || String(left.label).localeCompare(String(right.label), "ko");
}

function case_prosComparisonRank_(row) {
  var rank = CASE_PROS_COMPARISON_ORDER.indexOf(row.mappingKey);
  return rank < 0 ? CASE_PROS_COMPARISON_ORDER.length : rank;
}

function case_parseSpreadsheetId_(urlOrId) {
  var text = String(urlOrId == null ? "" : urlOrId).trim();
  var match = /\/spreadsheets\/d\/([A-Za-z0-9_-]+)/.exec(text);
  if (match) return match[1];
  if (/^[A-Za-z0-9_-]{20,}$/.test(text)) return text;
  throw new Error("Google Sheets URL 또는 ID 형식이 올바르지 않습니다.");
}

function case_readSource_(connection, columns) {
  var source = SpreadsheetApp.openById(case_parseSpreadsheetId_(connection.url));
  var sheet = source.getSheetByName(connection.sheetName);
  if (!sheet) throw new Error("시트를 찾을 수 없습니다: " + connection.sheetName);
  var firstRow = Number(connection.firstDataRow);
  var lastRow = connection.lastDataRow === "" || connection.lastDataRow == null ? sheet.getLastRow() : Number(connection.lastDataRow);
  if (!isFinite(firstRow) || firstRow < 1 || !isFinite(lastRow) || lastRow < firstRow) return [];
  var rowCount = lastRow - firstRow + 1;
  var maxIndex = columns.reduce(function (max, column) { return Math.max(max, case_columnIndex_(column)); }, 0);
  var rows = Array.from({ length: rowCount }, function (_, index) {
    return { rowNumber: firstRow + index, values: Array(maxIndex + 1).fill("") };
  });
  columns.forEach(function (column) {
    var columnIndex = case_columnIndex_(column);
    var values = sheet.getRange(firstRow, columnIndex + 1, rowCount, 1).getValues();
    values.forEach(function (value, rowIndex) { rows[rowIndex].values[columnIndex] = value[0]; });
  });
  return rows;
}

function case_latestUfolioFromRows_(rows) {
  var latest = {};
  rows.forEach(function (row) {
    var key = case_ufolioKey_(row[3], [row[5], row[6], row[7], row[8]]);
    var timestamp = new Date(row[0]).getTime();
    var previous = latest[key];
    if (!previous || timestamp > previous.timestamp) {
      latest[key] = {
        timestamp: isFinite(timestamp) ? timestamp : 0,
        approvedCount: row[9],
        patientCount: row[10],
        score: row[11],
        scoreRaw: row[12],
        pendingCount: row[13],
        raw: row,
      };
    }
  });
  return latest;
}

function case_latestSubmissionFromRows_(rows) {
  var latest = {};
  rows.forEach(function (row) {
    var studentId = String(row[3] == null ? "" : row[3]).trim();
    if (!studentId || row[0] == null || row[0] === "") return;
    var timestamp = new Date(row[0]).getTime();
    if (!isFinite(timestamp)) return;
    var previous = latest[studentId];
    if (!previous || timestamp > previous.getTime()) latest[studentId] = new Date(timestamp);
  });
  return latest;
}

// 한국 날짜 경계는 UTC 15:00(한국 00:00)이다. 서버/스크립트 시간대에 의존하지 않는다.
function case_koreaDate_(date) {
  return new Date(date.getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

// 학생별 마지막 전송일의 최빈값을 기준일로 삼는다. 동률이면 최신 날짜를 선택한다.
// 이전 날짜는 조기 제출인지 지난 인증인지 단정하지 않고 별도 구분으로 표시한다.
function case_buildLateReport_(roster, latestSubmissionAt) {
  var counts = {};
  var students = roster.map(function (student) {
    var id = String(student.studentId == null ? "" : student.studentId).trim();
    var value = latestSubmissionAt[id];
    var at = value == null || value === "" ? null : new Date(value);
    if (at && !isFinite(at.getTime())) at = null;
    var day = at ? case_koreaDate_(at) : "";
    if (day) counts[day] = (counts[day] || 0) + 1;
    return { attendanceNo: student.attendanceNo, studentId: id, name: student.name, latestAt: at, day: day };
  });
  var days = Object.keys(counts).sort(function (left, right) {
    return counts[right] - counts[left] || right.localeCompare(left);
  });
  var referenceDate = days[0] || "";
  var rows = students.filter(function (student) { return !student.day || student.day !== referenceDate; }).map(function (student) {
    student.status = !student.day ? "미인증" : student.day < referenceDate ? "이전 날짜 인증" : "지각";
    student.daysFromReference = student.day && referenceDate
      ? Math.round((Date.parse(student.day + "T00:00:00Z") - Date.parse(referenceDate + "T00:00:00Z")) / 86400000)
      : "";
    return student;
  });
  var rank = { "미인증": 0, "이전 날짜 인증": 1, "지각": 2 };
  rows.sort(function (left, right) {
    var byStatus = rank[left.status] - rank[right.status];
    if (byStatus) return byStatus;
    if (left.latestAt && right.latestAt) {
      var byTime = left.latestAt.getTime() - right.latestAt.getTime();
      if (byTime) return left.status === "지각" ? -byTime : byTime;
    }
    return String(left.attendanceNo).localeCompare(String(right.attendanceNo), "ko", { numeric: true })
      || left.studentId.localeCompare(right.studentId);
  });
  return { referenceDate: referenceDate, referenceCount: counts[referenceDate] || 0, totalCount: students.length, rows: rows };
}

function case_rosterFromSheet_(spreadsheet) {
  return case_sheetRows_(spreadsheet.getSheetByName("학생명단"), 3)
    .filter(function (row) { return row[0] !== "" && row[1] !== ""; })
    .map(function (row) { return { attendanceNo: row[0], studentId: row[1], name: row[2] }; })
    .sort(function (left, right) { return Number(left.attendanceNo) - Number(right.attendanceNo); });
}

// 번호·이름은 동기화 때 명단에서 쓰고, 전송일시는 수식이라 학생이 전송하는 즉시 바뀐다.
function case_updateSubmissionCheckSheet_(spreadsheet) {
  var rows = case_rosterFromSheet_(spreadsheet).map(function (student, index) {
    var row = index + 2;
    return [
      student.attendanceNo,
      student.name,
      '=IF(COUNTIF(RAW!$D:$D,$D' + row + ')=0,"미인증",MAXIFS(RAW!$A:$A,RAW!$D:$D,$D' + row + '))',
      student.studentId,
    ];
  });
  var sheet = spreadsheet.getSheetByName(CASE_SUBMISSION_CHECK_SHEET) || spreadsheet.insertSheet(CASE_SUBMISSION_CHECK_SHEET);
  var width = CASE_SUBMISSION_CHECK_HEADERS.length;
  var bodyRows = Math.max(1, sheet.getLastRow() - 1, rows.length);
  if (sheet.getMaxRows() < bodyRows + 1) sheet.insertRowsAfter(sheet.getMaxRows(), bodyRows + 1 - sheet.getMaxRows());
  sheet.getRange(1, 1, 1, width).setValues([CASE_SUBMISSION_CHECK_HEADERS])
    .setBackground("#2F75B5").setFontColor("#FFFFFF").setFontWeight("bold").setHorizontalAlignment("center");
  sheet.getRange(2, 1, bodyRows, width).clearContent();
  sheet.getRange(2, 3, bodyRows, 1).setNumberFormat("yyyy-mm-dd hh:mm:ss");
  sheet.getRange(2, 4, bodyRows, 1).setNumberFormat("@");
  if (rows.length) sheet.getRange(2, 1, rows.length, width).setValues(rows);
  [70, 110, 210].forEach(function (pixels, index) { sheet.setColumnWidth(index + 1, pixels); });
  sheet.hideColumns(4);
  sheet.setFrozenRows(1);
  sheet.setHiddenGridlines(true);
  if (sheet.isSheetHidden()) sheet.showSheet();
}

// 학생용 파일의 IMPORTRANGE가 동기화 뒤 예전 값에 멈춘 적이 있어(2026-12-30), 동기화마다 새로 읽게 한다.
// 같은 범위를 다시 넣으면 캐시된 값이 나오므로 끝 행을 하나씩 늘려 매번 다른 범위로 바꾼다.
// 학생용 파일 문제로 전체 동기화가 실패하면 안 되므로 오류는 기록만 한다.
function case_refreshStudentFile_(spreadsheet) {
  try {
    var url = String(sys_getSettings_(spreadsheet).SUBMISSION_CHECK_URL || "").trim();
    if (!url) return;
    var source = spreadsheet.getSheetByName(CASE_SUBMISSION_CHECK_SHEET);
    var firstEnd = source.getLastRow();
    SpreadsheetApp.flush(); // 방금 쓴 전송확인이 반영된 뒤에 읽어 가게 한다.
    var cell = SpreadsheetApp.openById(case_parseSpreadsheetId_(url)).getSheetByName(CASE_SUBMISSION_CHECK_SHEET).getRange(1, 1);
    var formula = cell.getFormula();
    if (!/^=IMPORTRANGE\(/i.test(formula)) return;
    var previous = /!A1:C(\d+)"/.exec(formula);
    var end = previous ? Number(previous[1]) + 1 : firstEnd;
    if (end < firstEnd || end > source.getMaxRows()) end = firstEnd;
    cell.setFormula('=IMPORTRANGE("' + spreadsheet.getId() + '","' + CASE_SUBMISSION_CHECK_SHEET + "!A1:C" + end + '")');
  } catch (error) {
    console.warn("학생용 전송 확인 파일 갱신 실패: " + String(error.message || error));
  }
}

// 교정과 기공 메뉴의 모든 항목을 학생별로 합산한다(승인수·점수). 항목 목록은 마스터항목을 따른다.
function case_orthoLabRows_(roster, masterRows, latestByKey) {
  var targets = masterRows.filter(function (row) {
    return String(row[2]).trim() === "교정과" && String(row[3]).trim() === "기공";
  }).map(function (row) { return [row[1], row[2], row[3], row[4]].join("|"); }).join("\n");
  return roster.map(function (student) {
    var aggregated = case_aggregateUfolio_({ ufolioTargets: targets, measurement: "승인수", aggregation: "SUM" }, latestByKey, student.studentId);
    var score = aggregated.metrics["점수"];
    return {
      attendanceNo: student.attendanceNo,
      name: student.name,
      approved: aggregated.targetFound ? Number(aggregated.value || 0) : "미인증",
      score: !aggregated.targetFound ? "미인증" : score === "안받음" ? "안받음" : Number(score || 0),
    };
  });
}

// 승인수 N은 B2, 점수 N은 D2 한 칸에 직접 입력한다. 동기화는 3행 아래만 다시 쓰므로 N이 지워지지 않고,
// 색은 조건부서식이라 N을 바꾸는 즉시 다시 칠해진다.
function case_updateOrthoLabSheet_(spreadsheet) {
  var rows = case_orthoLabRows_(
    case_rosterFromSheet_(spreadsheet),
    case_sheetRows_(spreadsheet.getSheetByName("마스터항목"), 8),
    case_latestUfolioFromRows_(case_sheetRows_(spreadsheet.getSheetByName("RAW"), 14)),
  );
  var sheet = spreadsheet.getSheetByName(CASE_ORTHO_LAB_SHEET) || spreadsheet.insertSheet(CASE_ORTHO_LAB_SHEET);
  var width = CASE_ORTHO_LAB_HEADERS.length;
  var bodyRows = Math.max(1, sheet.getLastRow() - 3, rows.length);
  if (sheet.getMaxRows() < bodyRows + 3) sheet.insertRowsAfter(sheet.getMaxRows(), bodyRows + 3 - sheet.getMaxRows());
  sheet.getRange(1, 1, 1, width).breakApart().merge().setValue("교정 기공").setBackground("#17365D").setFontColor("#FFFFFF").setFontSize(16).setFontWeight("bold");
  sheet.getRange(2, 1).setValue("N 입력").setFontWeight("bold").setBackground("#D9EAF7");
  sheet.getRange(2, 2).setBackground("#FFF2CC").setDataValidation(
    SpreadsheetApp.newDataValidation().requireNumberGreaterThanOrEqualTo(0).setAllowInvalid(false).build(),
  );
  sheet.getRange(2, 3).setValue("점수 N 입력").setFontWeight("bold").setBackground("#D9EAF7");
  sheet.getRange(2, 4).setBackground("#FFF2CC").setDataValidation(
    SpreadsheetApp.newDataValidation().requireNumberGreaterThanOrEqualTo(0).setAllowInvalid(false).build(),
  );
  sheet.getRange(3, 1, 1, width).setValues([CASE_ORTHO_LAB_HEADERS]).setBackground("#2F75B5").setFontColor("#FFFFFF").setFontWeight("bold").setHorizontalAlignment("center");
  sheet.getRange(4, 1, bodyRows, width).clearContent();
  if (rows.length) {
    sheet.getRange(4, 1, rows.length, width).setValues(rows.map(function (row) { return [row.attendanceNo, row.name, row.approved, row.score]; }));
  }
  // 행 전체 한 색: 승인수가 N과 다르거나 점수가 점수 N 미만(미인증 포함)이면 노랑,
  // 둘 다 통과하면 초록. 비워 둔 N은 그 조건을 검사하지 않고, 둘 다 비면 색이 없다.
  var body = sheet.getRange(4, 1, Math.max(1, rows.length), width);
  sheet.setConditionalFormatRules([
    SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied('=OR(AND($B$2<>"",$C4<>$B$2),AND($D$2<>"",OR(NOT(ISNUMBER($D4)),$D4<$D$2)))').setBackground("#FFF2CC").setRanges([body]).build(),
    SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied('=AND(OR($B$2<>"",$D$2<>""),OR($B$2="",$C4=$B$2),OR($D$2="",AND(ISNUMBER($D4),$D4>=$D$2)))').setBackground("#E2F0D9").setRanges([body]).build(),
  ]);
  [90, 110, 190, 190].forEach(function (pixels, index) { sheet.setColumnWidth(index + 1, pixels); });
  sheet.setFrozenRows(3);
  sheet.setHiddenGridlines(true);
  if (sheet.isSheetHidden()) sheet.showSheet();
}

function case_updateLateSheet_(spreadsheet) {
  // 외부 현황 읽기 중 들어온 학생 제출도 포함하도록 쓰기 잠금 안에서 RAW를 다시 읽는다.
  var roster = case_rosterFromSheet_(spreadsheet);
  var latest = case_latestSubmissionFromRows_(case_sheetRows_(spreadsheet.getSheetByName("RAW"), 14));
  var report = case_buildLateReport_(roster, latest);
  var sheet = spreadsheet.getSheetByName(CASE_LATE_SHEET) || spreadsheet.insertSheet(CASE_LATE_SHEET);
  // 제목·설명 행을 A:F로 병합하므로 기존 열 고정을 먼저 해제한다.
  sheet.setFrozenColumns(0);
  spreadsheet.setSpreadsheetTimeZone("Asia/Seoul");
  var width = CASE_LATE_HEADERS.length;
  var rowCount = Math.max(5, sheet.getLastRow(), report.rows.length + 4);
  if (sheet.getMaxRows() < rowCount) sheet.insertRowsAfter(sheet.getMaxRows(), rowCount - sheet.getMaxRows());
  if (sheet.getFilter()) sheet.getFilter().remove();
  sheet.getRange(1, 1, rowCount, width).breakApart().clearContent().setBackground("#FFFFFF");
  sheet.getRange(1, 1, 1, width).merge().setValue("지각자").setBackground("#17365D").setFontColor("#FFFFFF").setFontSize(16).setFontWeight("bold");
  var summary = report.referenceDate
    ? "기준일: " + report.referenceDate + " (최다 제출일, " + report.referenceCount + "/" + report.totalCount + "명)"
    : "기준일 없음: 아직 인증 전송 기록이 없습니다.";
  sheet.getRange(2, 1, 1, width).merge().setValue(summary).setBackground("#D9EAF7").setWrap(true);
  sheet.getRange(3, 1, 1, width).merge().setValue("한국 시간 자정 기준 · 동률이면 최신 날짜 · 미인증 → 이전 날짜 인증 → 지각 순. 마지막 전송 기준으로 매 동기화 시 다시 판단합니다.").setWrap(true);
  sheet.getRange(4, 1, 1, width).setValues([CASE_LATE_HEADERS]).setBackground("#2F75B5").setFontColor("#FFFFFF").setFontWeight("bold").setWrap(true);
  var body = sheet.getRange(5, 1, rowCount - 4, width);
  body.setFontColor("#1F2937").setFontSize(10).setFontWeight("normal").setNumberFormat("General");
  sheet.getRange(5, 2, rowCount - 4, 1).setNumberFormat("@");
  sheet.getRange(5, 5, rowCount - 4, 1).setNumberFormat("yyyy-mm-dd hh:mm:ss");
  if (report.rows.length) {
    sheet.getRange(5, 1, report.rows.length, width).setValues(report.rows.map(function (row) {
      return [row.attendanceNo, row.studentId, row.name, row.status, row.latestAt || "미인증", row.daysFromReference];
    })).setBackgrounds(report.rows.map(function (row) {
      return Array(width).fill(row.status === "미인증" ? "#FCE4D6" : "#FFF2CC");
    }));
  } else {
    sheet.getRange(5, 1).setValue(report.totalCount ? "해당 학생 없음" : "학생명단이 비어 있습니다.");
  }
  [80, 120, 110, 145, 220, 135].forEach(function (pixels, index) { sheet.setColumnWidth(index + 1, pixels); });
  sheet.setRowHeight(1, 34);
  sheet.setRowHeight(2, 30);
  sheet.setRowHeight(3, 42);
  sheet.setRowHeight(4, 36);
  sheet.getRange(4, 1, Math.max(2, report.rows.length + 1), width).createFilter();
  sheet.setFrozenRows(4);
  sheet.setHiddenGridlines(true);
  sheet.setTabColor("#F4B183");
  if (sheet.isSheetHidden()) sheet.showSheet();
  return report;
}

function case_connectionObject_(row) {
  return {
    sourceKey: row[0], active: row[1], department: row[2], displayName: row[3], url: row[4], sheetName: row[5],
    attendanceColumn: row[6], nameColumn: row[7], firstDataRow: row[8], lastDataRow: row[9], priority: row[10], adapter: row[11],
  };
}

function case_mappingObject_(row, departmentBySource) {
  return {
    mappingKey: row[0], active: row[1], reviewStatus: row[2], sourceKey: row[3], department: departmentBySource[row[3]] || "",
    label: row[4], completedExpression: row[5], plannedExpression: row[6], certificationExpression: row[7],
    ufolioTargets: row[8], measurement: row[9], aggregation: row[10], priority: row[11], note: row[12],
  };
}

function case_measurementSettingsFromRows_(rows) {
  var settings = {};
  rows.forEach(function (row) {
    var key = case_itemKey_(row[0], row[1], row[2], row[3]);
    var choice = String(row[4] == null ? "" : row[4]).replace(/\s+/g, "");
    if (!row[0] || !choice) return;
    if (CASE_MEASUREMENT_CHOICES.indexOf(choice) < 0) return;
    settings[key] = choice;
  });
  return settings;
}

function case_snapshotArray_(row) {
  return [row.syncedAt, row.sourceKey, row.mappingKey, row.attendanceNo, row.studentId, row.name, row.department, row.label,
    row.completedValue, row.plannedValue, row.sourceValue, row.reviewStatus, row.measurement, row.ufolioTargets, row.aggregation,
    row.priority, row.status, row.stale ? "Y" : "N"];
}

function case_snapshotObject_(row) {
  return {
    syncedAt: row[0], sourceKey: row[1], mappingKey: row[2], attendanceNo: row[3], studentId: row[4], name: row[5],
    department: row[6], label: row[7], completedValue: row[8], plannedValue: row[9], sourceValue: row[10], reviewStatus: row[11],
    measurement: row[12], ufolioTargets: row[13], aggregation: row[14], priority: row[15], status: row[16], stale: row[17] === "Y",
  };
}

function case_sheetRows_(sheet, width) {
  if (!sheet || sheet.getLastRow() < 2) return [];
  return sheet.getRange(2, 1, sheet.getLastRow() - 1, width).getValues();
}

function case_replaceOutput_(sheet, headers, rows) {
  if (!sheet) throw new Error("관리자 시트가 없습니다: " + headers[0]);
  var lastRow = sheet.getLastRow();
  if (lastRow > 1) sheet.getRange(2, 1, lastRow - 1, Math.max(sheet.getLastColumn(), headers.length)).clearContent();
  sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  if (rows.length > 0) sheet.getRange(2, 1, rows.length, headers.length).setValues(rows);
  sheet.setFrozenRows(1);
}

function case_liveServices_(spreadsheet) {
  var connectionRows = case_sheetRows_(spreadsheet.getSheetByName(CASE_CONNECTION_SHEET), CASE_CONNECTION_HEADERS.length);
  var connections = connectionRows.map(case_connectionObject_);
  var departmentBySource = {};
  connections.forEach(function (row) { departmentBySource[row.sourceKey] = row.department; });
  var mappingRows = case_sheetRows_(spreadsheet.getSheetByName(CASE_MAPPING_SHEET), CASE_MAPPING_HEADERS.length);
  var measurementRows = case_sheetRows_(spreadsheet.getSheetByName(CASE_MEASUREMENT_SHEET), CASE_MEASUREMENT_HEADERS.length);
  var rosterRows = case_sheetRows_(spreadsheet.getSheetByName("학생명단"), 3);
  var rawRows = case_sheetRows_(spreadsheet.getSheetByName("RAW"), 14);
  return {
    now: function () { return new Date(); },
    getConnections: function () { return connections; },
    getMappings: function () { return mappingRows.map(function (row) { return case_mappingObject_(row, departmentBySource); }); },
    getMeasurementSettings: function () { return case_measurementSettingsFromRows_(measurementRows); },
    getRoster: function () { return rosterRows.filter(function (row) { return row[0] !== ""; }).map(function (row) { return { attendanceNo: row[0], studentId: String(row[1]), name: row[2] }; }); },
    getPreviousSnapshot: function () { return case_sheetRows_(spreadsheet.getSheetByName(CASE_SNAPSHOT_SHEET), CASE_SNAPSHOT_HEADERS.length).map(case_snapshotObject_); },
    getLatestUfolio: function () { return case_latestUfolioFromRows_(rawRows); },
    getLatestSubmissionAt: function () { return case_latestSubmissionFromRows_(rawRows); },
    readSource: case_readSource_,
  };
}

// 필터로 숨은 행에는 배경색과 날짜 값이 쓰이지 않아, 값은 최신인데 색은 예전 그대로 남는다.
// 쓰는 동안만 모든 시트의 필터 조건을 풀고, 돌려준 함수를 부르면 원래 조건을 되돌린다.
function case_suspendFilters_(spreadsheet) {
  var saved = [];
  spreadsheet.getSheets().forEach(function (sheet) {
    var filter = sheet.getFilter();
    if (!filter) return;
    var first = filter.getRange().getColumn();
    for (var column = first; column < first + filter.getRange().getNumColumns(); column += 1) {
      var criteria = filter.getColumnFilterCriteria(column);
      if (!criteria) continue;
      saved.push({ sheet: sheet, column: column, criteria: criteria });
      filter.removeColumnFilterCriteria(column);
    }
  });
  if (saved.length) SpreadsheetApp.flush();
  return function () {
    if (saved.length) SpreadsheetApp.flush();
    saved.forEach(function (entry) {
      var filter = entry.sheet.getFilter(); // 쓰는 도중 필터를 새로 만드는 시트가 있어 다시 찾는다.
      if (filter) filter.setColumnFilterCriteria(entry.column, entry.criteria);
    });
  };
}

function refreshIntegratedData() {
  // 1단계(잠금 없음): 로컬 시트를 읽고 외부 원본 14곳을 순회하며 비교 결과를 계산한다.
  // 이 구간이 몇 분씩 걸리므로 잠금을 잡지 않아야 학생 제출(doPost)이 막히지 않는다.
  var spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  var services = case_liveServices_(spreadsheet);
  var result = case_refreshAll_(services);
  var latest = services.getLatestUfolio();
  var latestRows = Object.keys(latest).map(function (key) { return latest[key].raw; }).sort(function (left, right) { return new Date(right[0]).getTime() - new Date(left[0]).getTime(); });
  // 2단계(잠금): 결과를 시트에 쓰는 짧은 구간만 잠근다. 제출 처리 뒤에 순서대로 실행된다.
  var lock = LockService.getScriptLock();
  lock.waitLock(120000);
  var restoreFilters = function () {};
  try {
    restoreFilters = case_suspendFilters_(spreadsheet);
    case_replaceOutput_(spreadsheet.getSheetByName(CASE_SNAPSHOT_SHEET), CASE_SNAPSHOT_HEADERS, result.snapshotRows.map(case_snapshotArray_));
    case_replaceOutput_(spreadsheet.getSheetByName(CASE_UFOLIO_LATEST_SHEET), RAW_HEADERS, latestRows);
    var comparisonSheet = spreadsheet.getSheetByName(CASE_COMPARISON_SHEET);
    case_replaceOutput_(comparisonSheet, CASE_COMPARISON_HEADERS, result.comparisonRows.map(function (row) {
      return [row.attendanceNo, row.studentId, row.name, row.department, row.label, row.measurement, row.sourceValue,
        row.submitDisplay, row.approvedDisplay, row.pendingDisplay, row.patientDisplay, row.scoreDisplay, row.latestAuthAt];
    }));
    case_paintComparison_(comparisonSheet, result.comparisonRows);
    var prosCrossSheet = spreadsheet.getSheetByName(CASE_PROS_CROSS_SHEET);
    if (prosCrossSheet) {
      case_replaceOutput_(prosCrossSheet, CASE_PROS_CROSS_HEADERS, result.prosCrossRows.map(function (row) {
        return [row.attendanceNo, row.studentId, row.name, row.label, row.leftValue, row.rightValue, row.ufolioValue, row.status];
      }));
      case_paintProsCross_(prosCrossSheet, result.prosCrossRows);
    }
    case_replaceOutput_(spreadsheet.getSheetByName(CASE_UNMAPPED_SHEET), CASE_UNMAPPED_HEADERS, result.unmappedRows.map(function (row) {
      return [row.mappingKey, row.sourceKey, row.label, row.reviewStatus, row.certificationExpression, row.ufolioTargets, row.note];
    }));
    case_replaceOutput_(spreadsheet.getSheetByName(CASE_DIAGNOSTIC_SHEET), CASE_DIAGNOSTIC_HEADERS, result.diagnostics.map(function (row) {
      return [row.at, row.sourceKey, row.rowNumber, row.status, row.detail];
    }));
    case_updateConnectionStatuses_(spreadsheet, result.connectionResults);
    var normalCount = result.connectionResults.filter(function (row) { return row.status === "정상"; }).length;
    var failedCount = result.connectionResults.length - normalCount;
    var log = spreadsheet.getSheetByName(CASE_SYNC_LOG_SHEET);
    log.getRange(log.getLastRow() + 1, 1, 1, CASE_SYNC_LOG_HEADERS.length).setValues([[
      new Date(), normalCount, failedCount, result.snapshotRows.length, result.comparisonRows.length, failedCount ? "일부실패" : "성공",
    ]]);
    case_updateLateSheet_(spreadsheet);
    case_updateOrthoLabSheet_(spreadsheet);
    case_updateSubmissionCheckSheet_(spreadsheet);
    dash_updateDashboard_(spreadsheet);
  } finally {
    try {
      restoreFilters();
    } finally {
      lock.releaseLock();
    }
  }
  // 다른 파일을 여는 작업이라 느릴 수 있어, 학생 제출을 막지 않도록 잠금을 푼 뒤에 한다.
  case_refreshStudentFile_(spreadsheet);
  return result;
}

// 비교결과 행 색: 미인증=연빨강, 측정값 기준 현황값과 불일치=노랑, 일치=연초록.
// 측정값 열이 승인수/제출건수/환자수/점수 중 동적으로 바뀌므로 조건부서식 대신 동기화 때 코드가 칠한다.
function case_comparisonRowColor_(row) {
  if (row.ufolioDisplay === "미인증") return "#FCE4D6";
  if (row.status === "일치") return "#E2F0D9";
  return "#FFF2CC";
}

function case_paintComparison_(sheet, rows) {
  if (!sheet) return;
  sheet.clearConditionalFormatRules(); // 구버전(G/H 고정열 기준) 조건부서식 제거
  var width = CASE_COMPARISON_HEADERS.length;
  var bodyRows = Math.max(1, sheet.getMaxRows() - 1);
  // 열이 10 → 12개로 늘면서 구버전 서식이 남는 문제 정리:
  // 새로 생긴 K·L 머리글도 파란 헤더로 칠하고, 옛 J열(최신 유폴 인증) 날짜서식이 환자수에 묻는 것을 되돌린다.
  sheet.getRange(1, 1, 1, width).setBackground("#2F75B5").setFontColor("#FFFFFF").setFontWeight("bold")
    .setHorizontalAlignment("center").setVerticalAlignment("middle").setWrap(true);
  sheet.getRange(2, 1, bodyRows, width - 1).setNumberFormat("General");
  sheet.getRange(2, width, bodyRows, 1).setNumberFormat("yyyy-mm-dd hh:mm"); // 최신 유폴 인증
  var filter = sheet.getFilter();
  if (filter && filter.getRange().getNumColumns() < width) {
    filter.remove();
    sheet.getRange(1, 1, Math.max(2, sheet.getMaxRows()), width).createFilter();
  }
  sheet.getRange(2, 1, bodyRows, width).setBackground(null);
  if (rows.length === 0) return;
  sheet.getRange(2, 1, rows.length, width).setBackgrounds(rows.map(function (row) {
    var color = case_comparisonRowColor_(row);
    return Array.from({ length: width }, function () { return color; });
  }));
}

// 보철비교 행 색: 두 현황시트 값이 일치=연초록, 불일치=노랑, 한쪽 원본 누락=연빨강.
function case_prosCrossRowColor_(row) {
  if (row.status === "일치") return "#E2F0D9";
  if (row.status === "불일치") return "#FFF2CC";
  return "#FCE4D6";
}

function case_paintProsCross_(sheet, rows) {
  if (!sheet) return;
  var width = CASE_PROS_CROSS_HEADERS.length;
  var bodyRows = Math.max(1, sheet.getMaxRows() - 1);
  sheet.getRange(1, 1, 1, width).setBackground("#2F75B5").setFontColor("#FFFFFF").setFontWeight("bold")
    .setHorizontalAlignment("center").setVerticalAlignment("middle").setWrap(true);
  sheet.getRange(2, 1, bodyRows, width).setBackground(null);
  if (rows.length === 0) return;
  sheet.getRange(2, 1, rows.length, width).setBackgrounds(rows.map(function (row) {
    var color = case_prosCrossRowColor_(row);
    return Array.from({ length: width }, function () { return color; });
  }));
}

// 측정값설정 시트를 바꾼 뒤 실행: 전체 동기화로 비교결과·대시보드에 반영한다.
function applyMeasurementSettings() {
  refreshIntegratedData();
  SpreadsheetApp.getActiveSpreadsheet().toast("측정값설정을 비교결과·대시보드에 반영했습니다.");
}

function case_updateConnectionStatuses_(spreadsheet, results) {
  var sheet = spreadsheet.getSheetByName(CASE_CONNECTION_SHEET);
  if (!sheet || sheet.getLastRow() < 2) return;
  var rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, CASE_CONNECTION_HEADERS.length).getValues();
  var byKey = {};
  results.forEach(function (result) { byKey[result.sourceKey] = result; });
  rows.forEach(function (row) {
    var result = byKey[row[0]];
    if (!result) return;
    if (result.lastSuccess) row[12] = result.lastSuccess;
    row[13] = result.status;
    row[14] = result.error;
  });
  sheet.getRange(2, 1, rows.length, CASE_CONNECTION_HEADERS.length).setValues(rows);
}

function validateCaseConnections() {
  var spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  var rows = case_sheetRows_(spreadsheet.getSheetByName(CASE_CONNECTION_SHEET), CASE_CONNECTION_HEADERS.length).map(case_connectionObject_);
  var results = [];
  var diagnostics = [];
  rows.filter(function (row) { return String(row.active).toUpperCase() === "Y"; }).forEach(function (connection) {
    try {
      var source = SpreadsheetApp.openById(case_parseSpreadsheetId_(connection.url));
      if (!source.getSheetByName(connection.sheetName)) throw new Error("시트를 찾을 수 없습니다: " + connection.sheetName);
      results.push({ sourceKey: connection.sourceKey, lastSuccess: "", status: "연결정상", error: "" });
    } catch (error) {
      var message = String(error.message || error);
      results.push({ sourceKey: connection.sourceKey, lastSuccess: "", status: "원본오류", error: message });
      diagnostics.push([new Date(), connection.sourceKey, "", "원본오류", message]);
    }
  });
  var restoreFilters = case_suspendFilters_(spreadsheet);
  try {
    case_updateConnectionStatuses_(spreadsheet, results);
    case_replaceOutput_(spreadsheet.getSheetByName(CASE_DIAGNOSTIC_SHEET), CASE_DIAGNOSTIC_HEADERS, diagnostics);
  } finally {
    restoreFilters();
  }
}
