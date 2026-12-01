import { test } from "node:test";
import assert from "node:assert/strict";
import { ageOf, freshnessOf, summarizeFreshness } from "./freshness.ts";

const today = "2026-12-06";
const at = (checkedAt: string | null) => ({ checkedAt });

test("経過日数で最近・少し前・古いに分ける", () => {
  assert.equal(freshnessOf(at("2026-12-06"), today), "fresh");
  assert.equal(freshnessOf(at("2026-12-03"), today), "fresh");
  assert.equal(freshnessOf(at("2026-12-02"), today), "aging");
  assert.equal(freshnessOf(at("2026-11-26"), today), "stale");
});

test("確かめた日がない品は古い扱い", () => {
  assert.equal(ageOf(at(null), today), null);
  assert.equal(freshnessOf(at(null), today), "stale");
});

test("割合と色（最近=1、少し前=0.5、古い=0）", () => {
  const s = summarizeFreshness([at("2026-12-06"), at("2026-12-06"), at("2026-12-01"), at(null)], today);
  assert.deepEqual([s.fresh, s.aging, s.stale, s.percent, s.tone], [2, 1, 1, 63, "warn"]);
  assert.equal(summarizeFreshness([], today).percent, 100);
  assert.equal(summarizeFreshness([at(null), at(null)], today).tone, "danger");
});
