// 在庫の「新しさ」：最後に確かめた（自動で更新した）日からの経過日数で、どれだけ最近の記録かを見る。
// 買い物・「作った」・在庫の編集・買い物前の確認で checkedAt が今日になるので、何もしなくても上がる。

import { diffDays } from "./date.ts";
import type { InventoryItem } from "./types";

/** この日数までは「最近」 */
export const FRESH_DAYS = 3;
/** この日数以上たった（または記録がない）品は「古い」＝確認してほしい */
export const STALE_DAYS = 10;

export type Freshness = "fresh" | "aging" | "stale";

export function ageOf(item: Pick<InventoryItem, "checkedAt">, today: string): number | null {
  return item.checkedAt ? Math.max(0, diffDays(today, item.checkedAt)) : null;
}

export function freshnessOf(item: Pick<InventoryItem, "checkedAt">, today: string): Freshness {
  const age = ageOf(item, today);
  if (age == null || age >= STALE_DAYS) return "stale";
  return age <= FRESH_DAYS ? "fresh" : "aging";
}

export interface FreshnessSummary {
  total: number;
  fresh: number;
  aging: number;
  stale: number;
  /** 0〜100。最近=1、少し前=0.5、古い=0 で数えた割合 */
  percent: number;
  tone: "ok" | "warn" | "danger";
}

export function summarizeFreshness(items: Pick<InventoryItem, "checkedAt">[], today: string): FreshnessSummary {
  const kinds = items.map((i) => freshnessOf(i, today));
  const fresh = kinds.filter((k) => k === "fresh").length;
  const aging = kinds.filter((k) => k === "aging").length;
  const stale = kinds.length - fresh - aging;
  const percent = kinds.length ? Math.round(((fresh + aging * 0.5) / kinds.length) * 100) : 100;
  return { total: kinds.length, fresh, aging, stale, percent, tone: percent >= 75 ? "ok" : percent >= 45 ? "warn" : "danger" };
}
