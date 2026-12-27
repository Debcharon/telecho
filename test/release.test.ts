import assert from "node:assert/strict";
import { test } from "node:test";
import { nextVersion, releaseNotes } from "../scripts/release.js";

test("版本号用北京时间的日期，月和日不补零", () => {
  assert.equal(nextVersion(new Date("2026-12-27T04:00:00Z"), ["v2.0.0"]), "2026.12.27");
  assert.equal(nextVersion(new Date("2026-12-31T16:30:00Z"), []), "2027.1.1"); // UTC 还是前一天
});

test("同一天再次发版时加序号", () => {
  const now = new Date("2026-12-27T04:00:00Z");
  assert.equal(nextVersion(now, ["v2026.12.27"]), "2026.12.27-2");
  assert.equal(nextVersion(now, ["v2026.12.27", "v2026.12.27-2"]), "2026.12.27-3");
  assert.equal(nextVersion(now, ["v2026.12.2"]), "2026.12.27");
});

test("更新日志按类型归类，标出不兼容改动，忽略 ci 等内部提交", () => {
  const notes = releaseNotes([
    { hash: "a".repeat(40), subject: "fix(deps): bump x", body: "" },
    { hash: "b".repeat(40), subject: "feat!: require OWNER_ID", body: "Why.\n\nBREAKING CHANGE: OWNER_ID must be\nset.\n\nCo-Authored-By: x <x@y>" },
    { hash: "c".repeat(40), subject: "ci: tweak", body: "" },
    { hash: "d".repeat(40), subject: "随手提交", body: "" },
  ]);
  assert.match(notes, /^### ⚠ BREAKING CHANGES\n\n\* OWNER_ID must be set\.\n\n### Features\n\n\* require OWNER_ID \(\[bbbbbbb\]/);
  assert.match(notes, /### Bug Fixes\n\n\* \*\*deps:\*\* bump x \(\[aaaaaaa\]/);
  assert.doesNotMatch(notes, /tweak|随手/);
  assert.equal(releaseNotes([{ hash: "c".repeat(40), subject: "ci: tweak", body: "" }]), "Internal changes only.");
});
