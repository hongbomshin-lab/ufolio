import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const GREEN = "#E2F0D9";
const YELLOW = "#FFF2CC";

// 운영 시트에서 관찰한 동작을 흉내 낸다: 필터로 숨은 행에는 배경색과 날짜 값이 쓰이지 않는다.
function filteredSheet(name, rows, hiddenDepartment) {
  const criteria = { 4: { hidden: hiddenDepartment } };
  const filter = {
    getRange: () => ({ getColumn: () => 1, getNumColumns: () => 13 }),
    getColumnFilterCriteria: (column) => criteria[column] || null,
    setColumnFilterCriteria(column, value) { criteria[column] = value; return filter; },
    removeColumnFilterCriteria(column) { delete criteria[column]; return filter; },
  };
  const sheet = {
    rows, criteria, colors: rows.map((row) => row.map(() => YELLOW)),
    getName: () => name, getFilter: () => filter, getLastRow: () => rows.length, getLastColumn: () => 13, getMaxRows: () => rows.length,
    clearConditionalFormatRules() {}, setFrozenRows() {},
  };
  const isHidden = (r) => r > 0 && criteria[4] && rows[r][3] === criteria[4].hidden;
  sheet.getRange = (row, column, height = 1, width = 1) => {
    const each = (write) => {
      for (let r = 0; r < height; r++) for (let c = 0; c < width; c++) write(row - 1 + r, column - 1 + c, r, c);
      return range;
    };
    const range = new Proxy({
      clearContent: () => each((r, c) => { if (c !== 3) rows[r][c] = ""; }), // 과(D열)는 필터 판정용으로 남긴다
      setValues: (values) => each((r, c, i, j) => { rows[r][c] = values[i][j] instanceof Date && isHidden(r) ? "" : values[i][j]; }),
      setBackground: (color) => each((r, c) => { if (!isHidden(r)) sheet.colors[r][c] = color; }),
      setBackgrounds: (colors) => each((r, c, i, j) => { if (!isHidden(r)) sheet.colors[r][c] = colors[i][j]; }),
    }, { get: (target, key) => target[key] || (() => range) });
    return range;
  };
  return sheet;
}

function setup() {
  const context = vm.createContext({ console, Date });
  for (const file of ["CaseSheetCore.gs", "CaseSheetSync.gs"]) vm.runInContext(readFileSync(`apps-script/${file}`, "utf8"), context);
  const at = new Date("2026-12-26T06:50:00Z");
  const row = (department) => ({
    attendanceNo: 75, studentId: "test-75", name: "학생", department, label: "항목", measurement: "점수", sourceValue: 9,
    submitDisplay: 4, approvedDisplay: 4, pendingDisplay: 0, patientDisplay: 4, scoreDisplay: 9, latestAuthAt: at, status: "일치",
  });
  const sheet = filteredSheet("비교결과", [Array(13).fill("header"), ...["보존과", "보철과"].map((department) => ["", "", "", department, ...Array(9).fill("")])], "보존과");
  const log = { getLastRow: () => 1, getRange: () => ({ setValues() {} }) };
  const spreadsheet = { getSheets: () => [sheet], getSheetByName: (name) => ({ 비교결과: sheet, 동기화로그: log })[name] };
  context.SpreadsheetApp = { getActiveSpreadsheet: () => spreadsheet, flush() {} };
  context.locked = false;
  context.LockService = { getScriptLock: () => ({ waitLock() { context.locked = true; }, releaseLock() { context.locked = false; } }) };
  context.RAW_HEADERS = [];
  context.case_liveServices_ = () => ({ getLatestUfolio: () => ({}) });
  context.case_refreshAll_ = () => ({
    snapshotRows: [], comparisonRows: [row("보존과"), row("보철과")], prosCrossRows: [], unmappedRows: [], diagnostics: [], connectionResults: [],
  });
  const replaceOutput = context.case_replaceOutput_;
  context.case_replaceOutput_ = (target, ...rest) => { if (target) replaceOutput(target, ...rest); };
  for (const name of ["case_updateConnectionStatuses_", "case_updateLateSheet_", "case_updateOrthoLabSheet_", "case_updateSubmissionCheckSheet_", "dash_updateDashboard_"]) context[name] = () => {};
  context.case_refreshStudentFile_ = () => { context.studentRefreshLocked = context.locked; };
  return { context, sheet, at };
}

test("sync repaints rows hidden by a filter and puts the filter back", () => {
  const { context, sheet, at } = setup();
  context.refreshIntegratedData();
  assert.deepEqual(sheet.colors.slice(1).map((row) => row[0]), [GREEN, GREEN]);
  assert.deepEqual(sheet.rows.slice(1).map((row) => row[12]), [at, at]);
  assert.deepEqual(sheet.criteria, { 4: { hidden: "보존과" } });
  assert.equal(context.studentRefreshLocked, false, "학생용 파일 갱신이 학생 전송을 막지 않는다");
});

test("a failed sync still restores the filter and releases the lock", () => {
  const { context, sheet } = setup();
  context.case_paintComparison_ = () => { throw new Error("쓰기 실패"); };
  assert.throws(() => context.refreshIntegratedData(), /쓰기 실패/);
  assert.deepEqual(sheet.criteria, { 4: { hidden: "보존과" } });
  assert.equal(context.locked, false);
});
