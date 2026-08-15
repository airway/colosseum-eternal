import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { hashIssue, normalizeIssueUrl, normalizeWorkUrl } from "./issue.ts";

test("normalizes mixed-case GitHub issue URLs the same way as the program", () => {
  const url = normalizeIssueUrl(
    "HTTPS://GitHub.com/Airway/Colosseum-Eternal/issues/1/?utm=1#section",
  );
  assert.equal(url, "https://github.com/airway/colosseum-eternal/issues/1");
  const expected = createHash("sha256").update(url).digest();
  assert.deepEqual(Buffer.from(hashIssue(url)), expected);
});

test("rejects non-issue paths", () => {
  assert.throws(() => normalizeIssueUrl("https://github.com/airway/colosseum-eternal"));
  assert.throws(() => normalizeIssueUrl("https://github.com/airway/colosseum-eternal/pull/1"));
  assert.throws(() => normalizeIssueUrl("https://gitlab.com/airway/repo/issues/1"));
});

test("normalizes pull request URLs", () => {
  assert.equal(
    normalizeWorkUrl("https://GitHub.com/Airway/Colosseum-Eternal/pull/12/"),
    "https://github.com/airway/colosseum-eternal/pull/12",
  );
});
