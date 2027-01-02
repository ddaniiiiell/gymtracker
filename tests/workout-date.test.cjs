const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { randomUUID } = require("node:crypto");

const script = fs.readFileSync(path.join(__dirname, "../model.js"), "utf8");
const journal = vm.runInNewContext(script + "\nJournal", { crypto: { randomUUID } });

test("a new workout uses the local day of saving with a 3 a.m. cutoff", () => {
  const draft = journal.newSession();
  for (const [time, day] of [
    ["2026-12-31T23:59:59", "2026-12-31"],
    ["2027-01-01T00:00:00", "2026-12-31"],
    ["2027-01-02T02:00:00", "2027-01-01"],
    ["2027-01-02T02:59:59", "2027-01-01"],
    ["2027-01-02T03:00:00", "2027-01-02"],
    ["2027-03-14T03:00:00", "2027-03-14"],
  ]) {
    assert.equal(journal.workoutDate(draft, new Date(time)), day, time);
  }
});

test("an explicit or previously stored workout date takes precedence", () => {
  const now = new Date("2027-01-02T02:00:00");
  for (const date of ["2027-01-02", "2026-12-29", ""]) {
    assert.equal(journal.workoutDate({ date }, now), date);
  }
});
