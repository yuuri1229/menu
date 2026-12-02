"use client";

import { useState } from "react";
import clsx from "clsx";
import { Check } from "@/components/icons";
import { PrimaryButton } from "@/components/Form";
import { Sheet } from "@/components/ui";
import { ageOf, freshnessOf, summarizeFreshness } from "@/lib/freshness";
import type { InventoryItem, StockStatus } from "@/lib/types";

const TONE = { ok: "var(--ok)", warn: "var(--warn)", danger: "var(--danger)" } as const;
const MESSAGE = { ok: "献立づくりに使えます", warn: "あと少し確認すると安心です", danger: "在庫が古くなっています" } as const;

/** 在庫の新しさの半円ゲージ。何もしなくても、買い物・「作った」・編集で上がる */
export function FreshnessGauge({
  items,
  today,
  planDay,
  onCheck,
}: {
  items: InventoryItem[];
  today: string;
  /** 献立づくりの日（日曜）か */
  planDay: boolean;
  onCheck: () => void;
}) {
  const s = summarizeFreshness(items, today);
  const color = TONE[s.tone];
  const R = 80;
  const C = Math.PI * R;
  const order = [...items].sort((a, b) => (ageOf(a, today) ?? 999) - (ageOf(b, today) ?? 999));
  const minutes = Math.max(1, Math.ceil(s.stale * 0.15));
  return (
    <section aria-label="在庫の新しさ" className="card p-4">
      {planDay && s.stale > 0 && (
        <p className="mb-3 rounded-2xl bg-accent-soft p-3 text-[13px] leading-relaxed">
          <b className="text-accent-text">今日は献立づくりの日です。</b>
          夕方までに、古い{s.stale}品目だけ確認すると、献立が正確になります。
        </p>
      )}
      <h2 className="flex items-baseline justify-between text-[13px] font-bold text-ink-2">
        在庫の新しさ<span className="font-normal text-ink-3">最近確かめた割合</span>
      </h2>
      <svg viewBox="0 0 200 104" className="mx-auto mt-1 block w-full max-w-[260px]" role="img" aria-label={`在庫の新しさ ${s.percent}パーセント`}>
        <path d="M20 100 A80 80 0 0 1 180 100" fill="none" strokeWidth={16} strokeLinecap="round" style={{ stroke: "var(--surface-3)" }} />
        {s.percent > 0 && (
          <path d="M20 100 A80 80 0 0 1 180 100" fill="none" strokeWidth={16} strokeLinecap="round" strokeDasharray={`${(C * s.percent) / 100} ${C}`} style={{ stroke: color }} />
        )}
        <text x="100" y="92" textAnchor="middle" fontSize="40" fontWeight="700" style={{ fill: "var(--ink)" }}>
          {s.percent}
          <tspan fontSize="16">%</tspan>
        </text>
      </svg>
      <p className="-mt-1 text-center text-[14px] font-bold" style={{ color }}>
        {MESSAGE[s.tone]}
      </p>
      <p className="mt-0.5 text-center text-[12.5px] text-ink-2">{s.stale ? `点線の${s.stale}品目は、10日以上そのままです` : "すべて最近の記録です"}</p>
      <div className="mt-3 flex gap-[3px]" aria-hidden>
        {order.map((i) => {
          const f = freshnessOf(i, today);
          return <i key={i.id} className={clsx("block h-2.5 flex-1 rounded-[4px]", f === "fresh" && "bg-ok", f === "aging" && "bg-warn", f === "stale" && "border-[1.5px] border-dashed border-ink-3")} />;
        })}
      </div>
      <p className="mt-1 flex justify-between text-[11px] text-ink-3" aria-hidden>
        <span>最近</span>
        <span>古い</span>
      </p>
      {s.stale > 0 && (
        <button type="button" onClick={onCheck} className="tap mt-3 min-h-12 w-full rounded-2xl bg-accent px-4 text-[15px] font-bold text-accent-ink">
          {s.stale}品目を確認する（約{minutes}分）
        </button>
      )}
    </section>
  );
}

const CHOICES: [StockStatus, string][] = [
  ["十分", "ある"],
  ["残りわずか", "少ない"],
  ["切れた", "ない"],
];

/** 古い品目を1つずつ、ある・少ない・ないの1タップで確認する */
export function CheckSheet({
  open,
  stale,
  onAnswer,
  onClose,
}: {
  open: boolean;
  stale: InventoryItem[];
  onAnswer: (id: string, status: StockStatus) => void;
  onClose: () => void;
}) {
  // 開いた時点の一覧を覚える（答えた品は一覧から消えるので、進み具合を出すため）
  const [queue] = useState(() => stale.map((i) => i.id));
  const [done, setDone] = useState<Set<string>>(new Set());
  if (!open) return null;
  const rest = stale.filter((i) => queue.includes(i.id) && !done.has(i.id));
  const current = rest[0];
  const answered = queue.length - rest.length;
  return (
    <Sheet
      open
      onClose={onClose}
      title={
        <div>
          <p className="text-[13px] text-ink-3">献立づくりの前に</p>
          <h2 className="mt-1 font-display text-[20px] leading-snug font-bold">在庫の確認</h2>
        </div>
      }
      footer={
        current ? undefined : (
          <PrimaryButton onClick={onClose}>
            <Check className="size-5" />
            閉じる
          </PrimaryButton>
        )
      }
    >
      <div className="h-2 overflow-hidden rounded-full bg-surface-3" role="progressbar" aria-valuemin={0} aria-valuemax={queue.length} aria-valuenow={answered}>
        <i className="block h-full bg-accent transition-[width]" style={{ width: `${queue.length ? (answered / queue.length) * 100 : 100}%` }} />
      </div>
      {current ? (
        <div className="mt-4 space-y-4">
          <div>
            <p className="font-display text-[24px] font-bold">{current.name}</p>
            <p className="num mt-1 text-[13px] text-ink-3">
              {answered + 1} / {queue.length}　いまの記録：{current.status ?? "未設定"}
              {current.remaining ? `（${current.remaining}）` : ""}
            </p>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {CHOICES.map(([status, label]) => (
              <button
                key={status}
                type="button"
                onClick={() => {
                  onAnswer(current.id, status);
                  setDone((d) => new Set(d).add(current.id));
                }}
                className="tap min-h-16 rounded-2xl border-2 border-line bg-surface text-[16px] font-bold active:border-accent active:bg-accent-soft"
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <p className="mt-6 text-center text-[15px] font-medium">すべて確認しました。在庫が新しくなりました。</p>
      )}
    </Sheet>
  );
}
