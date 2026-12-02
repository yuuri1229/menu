"use client";

import { Suspense, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import clsx from "clsx";
import { Check, ChevronRight, Fish, House, Minus, Plus, Refrigerator, Search, Snowflake, Trash, X, type AppIcon } from "@/components/icons";
import { Chips, Field, PrimaryButton, inputClass } from "@/components/Form";
import { PageHeader } from "@/components/PageHeader";
import { CheckSheet, FreshnessGauge } from "@/components/FreshnessGauge";
import { Empty, LoadingCards, Pill, Sheet, type Tone } from "@/components/ui";
import { useData } from "@/lib/data";
import { categoryOptions } from "@/lib/categories";
import { useNow } from "@/lib/now";
import { diffDays, mdw, weekday } from "@/lib/date";
import { freshnessOf } from "@/lib/freshness";
import { sameFood } from "@/lib/impact";
import { groupBy } from "@/lib/format";
import type { InventoryItem, StockStatus } from "@/lib/types";

const STATUS_TONE: Record<StockStatus, Tone> = { 十分: "ok", 残りわずか: "warn", 切れた: "danger", 要確認: "neutral" };
const STATUS_RANK: Record<string, number> = { 切れた: 0, 残りわずか: 1, 要確認: 2, 十分: 3 };
const STATUS_HELP: [StockStatus, string][] = [
  ["十分", "家にある。買わない"],
  ["残りわずか", "次の買い物で買う"],
  ["切れた", "すぐ買う"],
  ["要確認", "家で確かめてから決める"],
];
/** 状態を1タップで変える3択 */
const QUICK: [StockStatus, string, string][] = [
  ["切れた", "切れた", "bg-danger text-bg"],
  ["残りわずか", "少ない", "bg-warn text-white"],
  ["十分", "十分", "bg-ok text-white"],
];
const NEEDS_ACTION = (i: InventoryItem) => i.status === "切れた" || i.status === "残りわずか" || i.status === "要確認";

type Filter = "all" | "action" | "seafood";

export default function PantryPage() {
  return (
    <Suspense fallback={<LoadingCards />}>
      <Pantry />
    </Suspense>
  );
}

function Pantry() {
  const params = useSearchParams();
  const { inventory, status, setStock } = useData();
  const [checking, setChecking] = useState(false);
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [filter, setFilter] = useState<Filter>((params.get("filter") as Filter) ?? "all");
  const { today } = useNow();

  const counts = {
    all: inventory.length,
    action: inventory.filter(NEEDS_ACTION).length,
    seafood: inventory.filter((i) => i.seafood === "要確認" || i.seafood === "NG").length,
  };

  const list = useMemo(() => {
    const query = q.trim();
    return inventory
      .filter((i) => (filter === "action" ? NEEDS_ACTION(i) : filter === "seafood" ? i.seafood === "要確認" || i.seafood === "NG" : true))
      .filter((i) => !query || `${i.name}${i.memo}${i.remaining}${i.category ?? ""}`.includes(query))
      .sort((a, b) => (STATUS_RANK[a.status ?? ""] ?? 4) - (STATUS_RANK[b.status ?? ""] ?? 4) || a.name.localeCompare(b.name, "ja"));
  }, [inventory, q, filter]);

  const daysOf = (i: InventoryItem) => (i.bestBefore ? diffDays(i.bestBefore, today) : null);
  // 初期表示は「いま気にする物」だけを先に見せ、ほかは畳む
  const focus = filter === "all" && !q;
  const isAttention = (i: InventoryItem) => {
    const l = lookOf(i, daysOf(i));
    return l === "danger" || l === "warn";
  };
  const attention = list.filter(isAttention);
  const rest = list.filter((i) => !isAttention(i));
  const renderGroups = (items: InventoryItem[]) =>
    [...groupBy(items, (i) => i.storage ?? "場所未設定").entries()]
      .sort((a, b) => storageRank(a[0]) - storageRank(b[0]))
      .map(([storage, rows]) => (
        <section key={storage} aria-label={storage}>
          <h2 className="mb-2 flex items-baseline gap-2 px-1">
            <span className="text-[15px] font-bold">{storage}</span>
            <span className="num text-[12px] text-ink-3">{rows.length}件</span>
          </h2>
          <ul className="card divide-y divide-line overflow-hidden">
            {rows.map((i) => (
              <li key={i.id}>
                <StockRow item={i} days={daysOf(i)} stale={freshnessOf(i, today) === "stale"} onOpen={() => setEditing(i.id)} />
              </li>
            ))}
          </ul>
        </section>
      ));

  return (
    <>
      <PageHeader eyebrow="家の在庫" title="在庫">
        <div className="mt-4 flex items-center gap-2.5 rounded-2xl bg-surface px-3.5 shadow-card focus-within:ring-2 focus-within:ring-accent">
          <Search className="size-[18px] text-ink-3" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="品名で探す"
            aria-label="品名で探す"
            className="w-full bg-transparent py-3 text-[16px] outline-none placeholder:text-ink-3 [&::-webkit-search-cancel-button]:hidden"
          />
          {q && (
            <button type="button" onClick={() => setQ("")} aria-label="検索をクリア" className="text-ink-3">
              <X className="size-[18px]" />
            </button>
          )}
        </div>
        <div className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4">
          {(
            [
              ["all", "すべて"],
              ["action", "買い足し・確認"],
              ["seafood", "魚介の確認"],
            ] as [Filter, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              aria-pressed={filter === key}
              className={clsx(
                "tap flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] font-medium",
                filter === key ? "bg-ink text-bg" : "bg-surface text-ink-2 shadow-card",
              )}
            >
              {label}
              <span className={clsx("num text-[12px]", filter === key ? "opacity-70" : "text-ink-3")}>{counts[key]}</span>
            </button>
          ))}
        </div>
      </PageHeader>

      {status === "loading" ? (
        <LoadingCards count={5} />
      ) : list.length === 0 ? (
        <Empty icon={<Refrigerator className="size-6" />} title={q ? "見つかりませんでした" : "該当するものはありません"}>
          {filter === "action" && !q ? "買い足しや確認が必要な物はありません。" : null}
        </Empty>
      ) : (
        <div className="space-y-5">
          {focus && <FreshnessGauge items={inventory} today={today} planDay={weekday(today) === 0} onCheck={() => setChecking(true)} />}
          {focus && (
            <section aria-label="いま気にする物">
              <h2 className="mb-2 px-1 text-[18px] font-bold">いま気にする物</h2>
              {attention.length === 0 ? (
                <p className="card flex items-center gap-2 p-4 text-[16px] font-medium text-ok">
                  <Check className="size-5" strokeWidth={3} />
                  今すぐ気にする物はありません
                </p>
              ) : (
                <ul className="space-y-2">
                  {attention.map((i) => (
                    <li key={i.id} className="card overflow-hidden">
                      <StockRow item={i} days={daysOf(i)} stale={freshnessOf(i, today) === "stale"} onOpen={() => setEditing(i.id)} />
                      <div className="grid grid-cols-3 gap-2 px-3 pb-3" role="group" aria-label={`${i.name}の状態`}>
                        {QUICK.map(([st, label, cls]) => (
                          <button
                            key={st}
                            type="button"
                            aria-pressed={i.status === st}
                            onClick={() => setStock(i.id, st)}
                            className={clsx("tap min-h-12 rounded-2xl text-[16px] font-bold", i.status === st ? cls : "bg-surface-3 text-ink-2")}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
          {focus ? (
            <details className="group">
              <summary className="tap card flex min-h-14 cursor-pointer list-none items-center justify-between px-4 text-[16px] font-medium [&::-webkit-details-marker]:hidden">
                <span>だいじょうぶな物</span>
                <span className="num flex items-center gap-1 font-bold text-ok">
                  {rest.length}品
                  <ChevronRight className="size-5 transition-transform group-open:rotate-90" />
                </span>
              </summary>
              <div className="mt-3 space-y-5">
                <StorageOverview items={inventory} daysOf={daysOf} />
                {renderGroups(rest)}
              </div>
            </details>
          ) : (
            renderGroups(list)
          )}
        </div>
      )}
      <button
        type="button"
        onClick={() => setCreating(true)}
        className="tap fixed right-4 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-30 flex min-h-14 items-center gap-2 rounded-2xl bg-accent px-5 text-[15px] font-bold text-accent-ink shadow-float md:right-8 md:bottom-8"
      >
        <Plus className="size-6" />
        在庫を登録
      </button>
      {/* 右下の登録ボタンで最後の行が隠れないように */}
      <div className="h-20" aria-hidden />
      {checking && (
        <CheckSheet open stale={inventory.filter((i) => freshnessOf(i, today) === "stale")} onAnswer={setStock} onClose={() => setChecking(false)} />
      )}
      <StockSheet
        item={inventory.find((i) => i.id === editing) ?? null}
        creating={creating}
        onPick={(id) => {
          setCreating(false);
          setEditing(id);
        }}
        onClose={() => {
          setEditing(null);
          setCreating(false);
        }}
      />
    </>
  );
}

const STORAGE_ORDER = ["冷蔵", "冷凍", "常温"];
const storageRank = (s: string) => {
  const n = STORAGE_ORDER.indexOf(s);
  return n < 0 ? STORAGE_ORDER.length : n;
};
const STORAGE_ICON: Record<string, AppIcon> = { 冷蔵: Refrigerator, 冷凍: Snowflake, 常温: House };

/** 見た目の色分け：ok=十分、warn=少ない・期限が3日以内、danger=切れた・期限が明日まで、unknown=要確認 */
type Look = "ok" | "warn" | "danger" | "unknown";
function lookOf(i: InventoryItem, days: number | null): Look {
  if (i.status === "切れた" || (days != null && days <= 1)) return "danger";
  if (i.status === "残りわずか" || (days != null && days <= 3)) return "warn";
  if (i.status === "要確認" || !i.status) return "unknown";
  return "ok";
}
const LOOK_BG: Record<Look, string> = { ok: "bg-ok", warn: "bg-warn", danger: "bg-danger", unknown: "border-2 border-dashed border-ink-3" };
const LOOK_LEGEND: [Look, string][] = [
  ["ok", "十分"],
  ["warn", "少ない・期限が近い"],
  ["danger", "切れた・明日まで"],
  ["unknown", "要確認"],
];

/** 冷蔵・冷凍・常温ごとに、1品を丸1つで並べた在庫の見取り図 */
function StorageOverview({ items, daysOf }: { items: InventoryItem[]; daysOf: (i: InventoryItem) => number | null }) {
  const LOOK_RANK: Record<Look, number> = { danger: 0, warn: 1, unknown: 2, ok: 3 };
  const places = STORAGE_ORDER.map((s) => [s, items.filter((i) => i.storage === s)] as const);
  const other = items.filter((i) => !i.storage || !STORAGE_ORDER.includes(i.storage));
  const cols = other.length ? [...places, ["場所未設定", other] as const] : places;
  return (
    <section aria-label="在庫の見取り図">
      <div className={clsx("grid gap-2", cols.length > 3 ? "grid-cols-2" : "grid-cols-3")}>
        {cols.map(([place, list]) => {
          const looks = list.map((i) => lookOf(i, daysOf(i))).sort((a, b) => LOOK_RANK[a] - LOOK_RANK[b]);
          const need = looks.filter((l) => l === "danger" || l === "warn").length;
          return (
            <div key={place} className="card min-w-0 px-3 py-2.5" aria-label={`${place} ${list.length}品、うち${need}品は買い足しか期限に注意`}>
              <p className="flex items-baseline justify-between gap-1 text-[12px] font-medium text-ink-2">
                <span className="truncate">{place}</span>
                <span className="num text-ink-3">{list.length}</span>
              </p>
              <div className="mt-1.5 flex flex-wrap gap-[5px]" aria-hidden>
                {looks.length === 0 ? (
                  <span className="text-[12px] text-ink-3">なし</span>
                ) : (
                  looks.map((l, k) => <i key={k} className={clsx("block size-3.5 rounded-full", LOOK_BG[l])} />)
                )}
              </div>
            </div>
          );
        })}
      </div>
      <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 px-1 text-[11px] text-ink-3" aria-hidden>
        {LOOK_LEGEND.map(([l, label]) => (
          <span key={l} className="flex items-center gap-1">
            <i className={clsx("block size-2.5 rounded-full", l === "unknown" ? "border-[1.5px] border-dashed border-ink-3" : LOOK_BG[l])} />
            {label}
          </span>
        ))}
      </p>
    </section>
  );
}

/** 期限までの日数を、7日で一周するリングで見せる */
function ExpiryRing({ days }: { days: number }) {
  const size = 36;
  const r = size / 2 - 3;
  const c = 2 * Math.PI * r;
  const frac = days < 0 ? 1 : Math.min(1, (days + 0.5) / 7);
  const tone = days <= 1 ? "var(--danger)" : days <= 3 ? "var(--warn)" : "var(--ok)";
  const label = days < 0 ? "過ぎ" : days === 0 ? "今日" : days > 99 ? "99+" : String(days);
  return (
    <span className="relative grid size-9 shrink-0 place-items-center" aria-hidden>
      <svg width={size} height={size} className="absolute inset-0 -rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={3.5} style={{ stroke: "var(--surface-3)" }} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={3.5} strokeLinecap="round" strokeDasharray={`${c * frac} ${c}`} style={{ stroke: tone }} />
      </svg>
      <span className="num relative text-[11px] leading-none font-bold" style={{ color: days <= 3 ? tone : "var(--ink-2)" }}>
        {label}
      </span>
    </span>
  );
}

/** 残量の目安を3つのブロックで（十分=3、残りわずか=1、切れた=0、要確認=点線） */
const LEVEL: Record<StockStatus, number> = { 十分: 3, 残りわずか: 1, 切れた: 0, 要確認: -1 };
function LevelMeter({ status }: { status: StockStatus }) {
  const n = LEVEL[status];
  const fill = status === "残りわずか" ? "bg-warn" : "bg-ok";
  return (
    <span className="flex gap-[3px]" aria-hidden>
      {[0, 1, 2].map((k) => (
        <i
          key={k}
          className={clsx("block h-2 w-3.5 rounded-full", n < 0 ? "border-[1.5px] border-dashed border-ink-3" : k < n ? fill : status === "切れた" ? "border-[1.5px] border-danger" : "bg-surface-3")}
          style={status === "切れた" ? { backgroundImage: "repeating-linear-gradient(135deg, var(--danger) 0 2px, transparent 2px 5px)" } : undefined}
        />
      ))}
    </span>
  );
}

function StockRow({ item: i, days, stale, onOpen }: { item: InventoryItem; days: number | null; stale: boolean; onOpen: () => void }) {
  const Icon = STORAGE_ICON[i.storage ?? ""] ?? Refrigerator;
  const gone = i.status === "切れた";
  const parts: { text: string; tone: string }[] = [];
  if (gone) parts.push({ text: "切れた・次の買い物へ", tone: "font-medium text-danger" });
  else if (i.status === "残りわずか") parts.push({ text: "残りわずか", tone: "font-medium text-warn" });
  else if (i.status === "要確認") parts.push({ text: "家で確かめる", tone: "font-medium text-ink-2" });
  if (days != null && !gone) {
    const text = days < 0 ? "期限が過ぎています" : days === 0 ? "今日まで" : days <= 3 ? `あと${days}日（${mdw(i.bestBefore!)}）` : `期限 ${mdw(i.bestBefore!)}`;
    parts.push({ text, tone: days <= 1 ? "font-medium text-danger" : days <= 3 ? "font-medium text-warn" : "text-ink-3" });
  }
  if (stale && !gone) parts.push({ text: "しばらく確認していません", tone: "text-ink-3" });
  if (!parts.length) parts.push({ text: i.status ?? "状態未設定", tone: "text-ink-3" });
  if (i.category) parts.push({ text: i.category, tone: "text-ink-3" });
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`${i.name}の在庫を編集する`}
      className="tap flex w-full items-center gap-3 px-4 py-3 text-left active:bg-surface-2"
    >
      {days != null && !gone ? (
        <ExpiryRing days={days} />
      ) : (
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-surface-3 text-ink-2" aria-hidden>
          <Icon className="size-[18px]" />
        </span>
      )}
      <span className="block min-w-0 flex-1 basis-0 [overflow-wrap:anywhere]">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className={clsx("text-[16px] leading-snug font-medium", gone && "text-ink-3")}>{i.name}</span>
          {i.seafood === "NG" && (
            <Pill tone="danger">
              <Fish className="size-3" />
              魚介NG
            </Pill>
          )}
          {i.seafood === "要確認" && (
            <Pill tone="warn">
              <Fish className="size-3" />
              魚介を確認
            </Pill>
          )}
        </span>
        <span className="num mt-0.5 block text-[13px] leading-snug">
          {parts.map((p, k) => (
            <span key={k} className={p.tone}>
              {k > 0 && <span className="text-ink-3"> · </span>}
              {p.text}
            </span>
          ))}
        </span>
        {i.memo && <span className="mt-0.5 block text-[13px] leading-snug text-ink-3">{i.memo}</span>}
      </span>
      <span className="flex min-w-0 max-w-[40%] shrink flex-col items-end gap-1.5 text-right">
        {i.remaining && !gone && (
          <span
            className={clsx(
              "num leading-snug [overflow-wrap:anywhere]",
              i.remaining.length <= 8 ? "text-[15px] font-bold" : "text-[13px] text-ink-2",
            )}
          >
            {i.remaining}
          </span>
        )}
        {i.status && <LevelMeter status={i.status} />}
      </span>
      <ChevronRight className="size-4 shrink-0 text-ink-3" />
    </button>
  );
}

const UNITS = ["個", "g", "本", "袋", "パック", "枚", "ml"] as const;
type Unit = (typeof UNITS)[number];
const STORAGES = ["冷蔵", "冷凍", "常温"] as const;

/** 「200g」「3個」を数と単位に分ける。それ以外の書き方（「半分」など）は文字のまま扱う */
function parseRemaining(text: string): { num: string; unit: Unit | null; free: string } {
  const m = text.trim().match(/^(\d+(?:\.\d+)?)\s*(個|g|本|袋|パック|枚|ml)$/);
  return m ? { num: m[1], unit: m[2] as Unit, free: "" } : { num: "", unit: null, free: text };
}

/**
 * 在庫の登録・編集シート。状態はすぐ保存、それ以外は「保存」で Firestore に書く。
 * Claude の献立づくりも同じ在庫を読む（魚介の確認だけは Claude が付ける）。
 */
function StockSheet({ item, creating, onClose, onPick }: { item: InventoryItem | null; creating: boolean; onClose: () => void; onPick: (id: string) => void }) {
  if (!item && !creating) return null;
  return <StockForm key={item?.id ?? "new"} item={item} onClose={onClose} onPick={onPick} />;
}

function StockForm({ item, onClose, onPick }: { item: InventoryItem | null; onClose: () => void; onPick: (id: string) => void }) {
  const { saveInventory, removeInventory, inventory } = useData();
  const { today } = useNow();
  const parsed = parseRemaining(item?.remaining ?? "");
  const [name, setName] = useState(item?.name ?? "");
  const [category, setCategory] = useState<string | null>(item?.category ?? null);
  const [storage, setStorage] = useState<string | null>(item?.storage ?? null);
  const [status, setStatus] = useState<StockStatus | null>(item?.status ?? "十分");
  const [num, setNum] = useState(parsed.num);
  const [unit, setUnit] = useState<Unit | null>(parsed.unit ?? (item ? null : "個"));
  const [free, setFree] = useState(parsed.free);
  const [bestBefore, setBestBefore] = useState(item?.bestBefore ?? "");
  const [purchasedAt, setPurchasedAt] = useState(item?.purchasedAt ?? (item ? "" : today));
  const [memo, setMemo] = useState(item?.memo ?? "");

  const categories = categoryOptions(inventory.map((i) => i.category));
  const remaining = num && unit ? `${num}${unit}` : free.trim();
  const step = unit === "g" || unit === "ml" ? 50 : 1;
  const bump = (d: number) => {
    const n = Math.max(0, (Number(num) || 0) + d * step);
    setNum(String(n));
    setFree("");
    if (!unit) setUnit("個");
  };

  const save = () => {
    saveInventory(item?.id ?? null, {
      name: name.trim(),
      category,
      storage,
      status,
      remaining,
      memo: memo.trim(),
      bestBefore: bestBefore || null,
      purchasedAt: purchasedAt || null,
    });
    onClose();
  };

  return (
    <Sheet
      open
      onClose={onClose}
      title={
        <div>
          <p className="text-[13px] text-ink-3">{item ? "在庫を編集" : "在庫を登録"}</p>
          <h2 className="mt-1 font-display text-[20px] leading-snug font-bold">{item ? item.name : "新しい在庫"}</h2>
        </div>
      }
      footer={
        <PrimaryButton disabled={!name.trim()} onClick={save}>
          <Check className="size-5" />
          {item ? "保存する" : "登録する"}
        </PrimaryButton>
      }
    >
      <div className="space-y-5">
        {item?.seafood && item.seafood !== "問題なし" && (
          <p className="flex items-center gap-2 rounded-2xl bg-warn-soft p-3 text-[13px] text-warn">
            <Fish className="size-4 shrink-0" />
            魚介の確認：{item.seafood}（Claude が確かめて付けます）
          </p>
        )}
        <Field label="品名">
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="例：豚こま切れ" className={inputClass} />
        </Field>
        {/* 同じ物が在庫にあれば、新しい行を増やさずにそこへ足す */}
        {!item &&
          name.trim().length >= 2 &&
          inventory
            .filter((i) => sameFood(i.name, name))
            .slice(0, 3)
            .map((i) => (
              <button
                key={i.id}
                type="button"
                onClick={() => onPick(i.id)}
                className="tap block w-full rounded-2xl border-2 border-accent bg-accent-soft px-4 py-3 text-left"
              >
                <span className="block text-[15px] font-bold">「{i.name}」に足す{i.remaining ? `（いま${i.remaining}）` : ""}</span>
                <span className="mt-0.5 block text-[12.5px] text-ink-2">在庫にあります。選ぶと新しい行を作らず、この行を直します</span>
              </button>
            ))}

        <fieldset>
          <legend className="mb-2 text-[13px] font-bold text-ink-2">いまの状態</legend>
          <div className="grid grid-cols-2 gap-2">
            {STATUS_HELP.map(([value, help]) => {
              const active = status === value;
              return (
                <button
                  key={value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setStatus(value)}
                  className={clsx(
                    "tap relative rounded-2xl border-2 px-3.5 py-3 text-left",
                    active ? "border-accent bg-accent-soft" : "border-line bg-surface",
                  )}
                >
                  <Pill tone={STATUS_TONE[value]}>{value}</Pill>
                  <span className="mt-1.5 block text-[13px] leading-snug text-ink-2">{help}</span>
                  {active && <Check className="absolute top-3 right-3 size-4 text-accent-text" />}
                </button>
              );
            })}
          </div>
        </fieldset>

        <fieldset>
          <legend className="mb-2 text-[13px] font-bold text-ink-2">残っている量</legend>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => bump(-1)} aria-label="減らす" className="tap grid size-11 shrink-0 place-items-center rounded-full bg-surface-3 text-ink-2">
              <Minus className="size-5" />
            </button>
            <input
              inputMode="decimal"
              value={num}
              onChange={(e) => {
                setNum(e.target.value.replace(/[^\d.]/g, ""));
                setFree("");
                if (!unit) setUnit("個");
              }}
              placeholder="数"
              aria-label="数"
              className={clsx(inputClass, "num text-center")}
            />
            <button type="button" onClick={() => bump(1)} aria-label="増やす" className="tap grid size-11 shrink-0 place-items-center rounded-full bg-surface-3 text-ink-2">
              <Plus className="size-5" />
            </button>
          </div>
          <div className="mt-2">
            <Chips label="単位" value={unit} options={UNITS} allowEmpty={false} onChange={(u) => setUnit(u)} />
          </div>
          <input
            value={free}
            onChange={(e) => {
              setFree(e.target.value);
              setNum("");
              setUnit(null);
            }}
            maxLength={60}
            placeholder="数で書けないとき（例：半分くらい）"
            aria-label="量を文字で書く"
            className={clsx(inputClass, "mt-2")}
          />
        </fieldset>

        <div className="grid grid-cols-2 gap-3">
          <Field label="消費・賞味期限">
            <input type="date" value={bestBefore} onChange={(e) => setBestBefore(e.target.value)} className={inputClass} />
          </Field>
          <Field label="買った日">
            <input type="date" value={purchasedAt} onChange={(e) => setPurchasedAt(e.target.value)} className={inputClass} />
          </Field>
        </div>

        <Field label="保存場所">
          <Chips label="保存場所" value={storage as (typeof STORAGES)[number] | null} options={STORAGES} onChange={setStorage} />
        </Field>

        <Field label="分類">
          <Chips label="分類" value={category} options={categories} onChange={setCategory} />
        </Field>

        <Field label="メモ">
          <textarea value={memo} onChange={(e) => setMemo(e.target.value)} maxLength={300} rows={2} placeholder="例：半分は冷凍済み" className={inputClass} />
        </Field>

        {item && <StatusOrDelete />}

        {item && (
          <button
            type="button"
            onClick={() => {
              if (!window.confirm(`「${item.name}」を在庫から削除しますか？元に戻せません。`)) return;
              removeInventory(item.id);
              onClose();
            }}
            className="tap flex w-full min-h-12 items-center justify-center gap-2 rounded-2xl border border-danger/40 text-[15px] font-medium text-danger active:bg-danger-soft"
          >
            <Trash className="size-5" />
            この在庫を削除する
          </button>
        )}
      </div>
    </Sheet>
  );
}

/** 「切れた」にするか、削除するかの使い分け（迷ったら切れた） */
const STATUS_OR_DELETE: [label: string, when: string, examples: string, then: string][] = [
  ["切れた", "使い切ったが、また買う", "醤油・卵・米・千切りキャベツ・ラップ", "一覧に残り、Claude が買い物リストに入れる。使う献立を直す"],
  ["削除", "もう買う予定がない", "1つのレシピ用に買って使い切った物・お試しで合わなかった物・間違えた登録", "記録ごと消える。買い足しも献立の警告も出ない"],
];

function StatusOrDelete() {
  return (
    <section aria-label="切れたと削除の使い分け" className="overflow-hidden rounded-2xl border border-line">
      <h3 className="bg-surface-2 px-3.5 py-2.5 text-[13px] font-bold text-ink-2">「切れた」と「削除」の使い分け</h3>
      <table className="w-full text-left text-[13px] leading-snug">
        <thead className="text-[12px] text-ink-3">
          <tr className="border-t border-line">
            <th scope="col" className="w-16 px-3.5 py-2 font-medium"></th>
            <th scope="col" className="px-2 py-2 font-medium">こんなとき</th>
            <th scope="col" className="px-3.5 py-2 font-medium">どうなるか</th>
          </tr>
        </thead>
        <tbody>
          {STATUS_OR_DELETE.map(([label, when, examples, then]) => (
            <tr key={label} className="border-t border-line align-top">
              <th scope="row" className="px-3.5 py-2.5">
                <Pill tone={label === "切れた" ? "danger" : "neutral"}>{label}</Pill>
              </th>
              <td className="px-2 py-2.5">
                <span className="block font-medium">{when}</span>
                <span className="mt-0.5 block text-[12px] text-ink-3">例：{examples}</span>
              </td>
              <td className="px-3.5 py-2.5 text-ink-2">{then}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="border-t border-line px-3.5 py-2.5 text-[12px] leading-snug text-ink-3">
        迷ったら「切れた」に。魚介の確認（問題なし・NG）も在庫の記録に付くので、また使うかもしれない加工品は残しておくと安心です。
      </p>
    </section>
  );
}
