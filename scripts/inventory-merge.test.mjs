import { test } from "node:test";
import assert from "node:assert/strict";
import { planInventoryMerge, splitName, sumRemaining } from "./inventory-merge.mjs";

const inv = (id, name, o = {}) => ({ id, name, status: "十分", remaining: "", memo: "", bestBefore: null, purchasedAt: null, checkedAt: null, seafood: null, ...o });

test("名前の後ろの括弧を外す", () => {
  assert.deepEqual(splitName("卵（ミックスたまご）"), { base: "卵", note: "ミックスたまご" });
  assert.deepEqual(splitName("豚切落し"), { base: "豚切落し", note: "" });
  assert.deepEqual(splitName("（秘）"), { base: "（秘）", note: "" });
});

test("同じ単位なら数を足し、読めなければ null", () => {
  assert.equal(sumRemaining(["6枚", "6枚"]), "12枚");
  assert.equal(sumRemaining(["187g", "170g"]), "357g");
  assert.equal(sumRemaining(["3個", "200g"]), null);
  assert.equal(sumRemaining(["", "3個"]), null);
});

test("括弧だけ違う品は1行にまとめ、期限は一番近い日・括弧の中はメモへ", () => {
  const snap = {
    inventory: [
      inv("a", "食パン（超熟6枚切）", { remaining: "6枚", bestBefore: "2026-12-05", checkedAt: "2026-11-30" }),
      inv("b", "食パン（ロイヤルブレッド6枚）", { remaining: "6枚", bestBefore: "2026-12-02", checkedAt: "2026-11-28" }),
      inv("c", "卵（ミックスたまご）", { remaining: "6個" }),
    ],
    receipts: [{ id: "r1", items: [{ name: "食パン", inventoryId: "b" }, { name: "卵", inventoryId: "c" }] }],
    meals: [{ id: "m1", consumed: [{ name: "食パン", inventoryId: "b" }] }],
  };
  const p = planInventoryMerge(snap);
  const keep = p.writes.find((w) => w.id === "a");
  assert.equal(keep.data.name, "食パン");
  assert.equal(keep.data.remaining, "12枚");
  assert.equal(keep.data.bestBefore, "2026-12-02");
  assert.match(keep.data.memo, /超熟6枚切.*ロイヤルブレッド6枚/);
  assert.deepEqual(p.deletes, ["b"]);
  assert.equal(p.receipts[0].items[0].inventoryId, "a");
  assert.equal(p.receipts[0].items[1].inventoryId, "c");
  assert.equal(p.meals[0].consumed[0].inventoryId, "a");
  assert.equal(p.writes.find((w) => w.id === "c").data.name, "卵");
});

test("groups で指定した別名の品もまとめる。切れた品の期限は使わない", () => {
  const snap = {
    inventory: [
      inv("x", "豚切落し", { remaining: "187g", bestBefore: "2026-12-01" }),
      inv("y", "豚ロースとんかつ用", { remaining: "170g", bestBefore: "2026-12-03" }),
      inv("z", "豚バラ", { status: "切れた", bestBefore: "2026-11-01" }),
    ],
  };
  const p = planInventoryMerge(snap, { 豚肉: ["豚切落し", "豚ロースとんかつ用", "豚バラ"] });
  const w = p.writes[0].data;
  assert.equal(w.name, "豚肉");
  assert.equal(w.remaining, "357g");
  assert.equal(w.bestBefore, "2026-12-01");
  assert.equal(p.deletes.length, 2);
});

test("変えるところがない品は計画に出ない", () => {
  assert.deepEqual(planInventoryMerge({ inventory: [inv("a", "納豆")] }).writes, []);
});
