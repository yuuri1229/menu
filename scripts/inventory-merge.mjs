// 在庫を「品目1行」にまとめる計画（読み書きは scripts/db.mjs の inventory:merge）。
// データを受け取って計画を返すだけなので、テストできる。
//  - 名前の後ろの括弧（メーカー・商品名）は、名前から外してメモの先頭へ移す
//  - 外したあとの名前が同じ品、または groups で指定した品は1行にまとめる
//  - まとめるとき、数は同じ単位なら足し、期限は一番近い日、状態は一番余裕のあるものにする
//  - 消す在庫を指していたレシートの明細・「作った」の記録は、残す在庫に付け替える

const STATUS_RANK = { 十分: 3, 残りわずか: 2, 要確認: 1, 切れた: 0 };
const SEAFOOD_RANK = { NG: 3, 要確認: 2, 問題なし: 1 };
const UNIT = /^(\d+(?:\.\d+)?)\s*(個|g|本|袋|パック|枚|ml)$/;

/** 「豚切落し」「米（福島県産）」→ { base, note } 。括弧がなければ note は空 */
export function splitName(name) {
  const m = name.match(/^(.+?)[（(]([^）)]*)[）)]\s*$/);
  return m && m[1].trim() ? { base: m[1].trim(), note: m[2].trim() } : { base: name.trim(), note: "" };
}

/** 同じ単位の「3個」「200g」なら足す。読めない物が混じれば null */
export function sumRemaining(list) {
  let unit = null;
  let total = 0;
  for (const text of list) {
    const m = String(text ?? "").trim().match(UNIT);
    if (!m || (unit && unit !== m[2])) return null;
    unit = m[2];
    total += Number(m[1]);
  }
  return unit ? `${Math.round(total * 100) / 100}${unit}` : null;
}

const earliest = (dates) => dates.filter(Boolean).sort()[0] ?? null;
const latest = (dates) => dates.filter(Boolean).sort().at(-1) ?? null;
const cap = (s, n) => (s.length <= n ? s : s.slice(0, n - 1) + "…");

/**
 * @param snap  { inventory, receipts, meals }
 * @param extra { 品目名: [今の名前（括弧の前）...] } 名前が違っても同じ品目にしたい組
 */
export function planInventoryMerge(snap, extra = {}) {
  const inv = snap.inventory ?? [];
  const alias = new Map();
  for (const [target, names] of Object.entries(extra)) for (const n of names) alias.set(splitName(n).base, target);

  // 品目名ごとの組
  const groups = new Map();
  for (const item of inv) {
    const { base, note } = splitName(item.name);
    const key = alias.get(base) ?? base;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({ item, note });
  }

  const writes = []; // { id, data }
  const deletes = []; // id
  const remap = new Map(); // 消す在庫の id → 残す在庫の id
  const lines = [];

  for (const [name, members] of groups) {
    const items = members.map((m) => m.item);
    const keeper = [...items].sort((a, b) => (b.checkedAt ?? b.purchasedAt ?? "").localeCompare(a.checkedAt ?? a.purchasedAt ?? "") || a.id.localeCompare(b.id))[0];
    const notes = members.map((m) => m.note).filter(Boolean);
    const oldMemo = items.map((i) => i.memo).filter(Boolean);
    const alive = items.filter((i) => i.status !== "切れた");
    const dated = (alive.length ? alive : items).map((i) => i.bestBefore);
    const data = {};

    if (members.length === 1) {
      const m = members[0];
      if (m.item.name === name) continue;
      data.name = name;
      data.memo = cap([m.note, m.item.memo].filter(Boolean).join("。"), 300);
      writes.push({ id: keeper.id, data });
      lines.push(`名前  ${m.item.name} → ${name}${m.note ? `（${m.note}はメモへ）` : ""}`);
      continue;
    }

    data.name = name;
    const sum = sumRemaining((alive.length ? alive : items).map((i) => i.remaining));
    if (sum) data.remaining = sum;
    data.status = items.map((i) => i.status).filter(Boolean).sort((a, b) => STATUS_RANK[b] - STATUS_RANK[a])[0] ?? null;
    data.bestBefore = earliest(dated);
    data.purchasedAt = latest(items.map((i) => i.purchasedAt));
    data.checkedAt = latest(items.map((i) => i.checkedAt));
    const sea = items.map((i) => i.seafood).filter(Boolean).sort((a, b) => SEAFOOD_RANK[b] - SEAFOOD_RANK[a])[0];
    if (sea) data.seafood = sea;
    data.memo = cap([...notes, ...oldMemo.filter((m) => !notes.includes(m))].join(" ／ "), 300);
    writes.push({ id: keeper.id, data });
    for (const i of items) if (i.id !== keeper.id) {
      deletes.push(i.id);
      remap.set(i.id, keeper.id);
    }
    lines.push(`統合  ${items.map((i) => i.name).join(" ＋ ")} → ${name}（数：${sum ?? "足せないので1行目の値のまま"}、期限：${data.bestBefore ?? "なし"}）`);
  }

  // 付け替え
  const receipts = [];
  for (const r of snap.receipts ?? []) {
    if (!(r.items ?? []).some((it) => remap.has(it.inventoryId))) continue;
    receipts.push({ id: r.id, items: r.items.map((it) => (remap.has(it.inventoryId) ? { ...it, inventoryId: remap.get(it.inventoryId) } : it)) });
  }
  const meals = [];
  for (const m of snap.meals ?? []) {
    if (!(m.consumed ?? []).some((e) => remap.has(e.inventoryId))) continue;
    meals.push({ id: m.id, consumed: m.consumed.map((e) => (remap.has(e.inventoryId) ? { ...e, inventoryId: remap.get(e.inventoryId) } : e)) });
  }
  return { writes, deletes, receipts, meals, lines };
}
