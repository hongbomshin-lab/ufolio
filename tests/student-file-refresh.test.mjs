import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const URL = "https://docs.google.com/spreadsheets/d/STUDENT_FILE_ID_1234567890/edit";

function setup({ formula = '=IMPORTRANGE("ADMIN_ID","전송확인!A:C")', url = URL, openById } = {}) {
  const context = vm.createContext({ console: { warn() {} } });
  vm.runInContext(readFileSync("apps-script/CaseSheetSync.gs", "utf8"), context);
  const cell = { formula, writes: 0, getFormula: () => cell.formula, setFormula(value) { cell.formula = value; cell.writes += 1; } };
  const order = [];
  context.sys_getSettings_ = () => ({ SUBMISSION_CHECK_URL: url });
  context.SpreadsheetApp = {
    flush: () => order.push("flush"),
    openById: openById || ((id) => { order.push(id); return { getSheetByName: () => ({ getRange: () => cell }) }; }),
  };
  const spreadsheet = { getId: () => "ADMIN_ID", getSheetByName: () => ({ getLastRow: () => 92, getMaxRows: () => 1000 }) };
  return { context, spreadsheet, cell, order };
}

test("each sync re-imports the student file with a new range that still covers every student and only A:C", () => {
  const { context, spreadsheet, cell, order } = setup();
  const seen = new Set();
  for (let i = 0; i < 2000; i++) {
    const before = cell.formula;
    context.case_refreshStudentFile_(spreadsheet);
    assert.notEqual(cell.formula, before);
    const end = Number(/^=IMPORTRANGE\("ADMIN_ID","전송확인!A1:C(\d+)"\)$/.exec(cell.formula)[1]);
    assert.ok(end >= 92 && end <= 1000);
    seen.add(end);
  }
  assert.equal(seen.size, 909, "예전 캐시가 남은 범위로 곧바로 돌아가지 않는다");
  assert.deepEqual(order.slice(0, 2), ["flush", "STUDENT_FILE_ID_1234567890"]);
});

test("a missing, unreachable or hand-edited student file never breaks the sync", () => {
  const missing = setup({ url: "" });
  missing.context.case_refreshStudentFile_(missing.spreadsheet);
  assert.equal(missing.cell.writes, 0);
  const edited = setup({ formula: "" });
  edited.context.case_refreshStudentFile_(edited.spreadsheet);
  assert.equal(edited.cell.writes, 0);
  const denied = setup({ openById: () => { throw new Error("권한 없음"); } });
  assert.doesNotThrow(() => denied.context.case_refreshStudentFile_(denied.spreadsheet));
});
