"use client";

import Link from "next/link";
import { Suspense, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import clsx from "clsx";
import { Check, ChevronLeft, ChevronRight, NotebookText, Pencil, Plus, ShoppingBasket, Snowflake, Trash } from "@/components/icons";
import { Chips, Field, PrimaryButton, inputClass } from "@/components/Form";
import { useImpact } from "@/components/Impact";
import { ReceiptBanner } from "@/components/ReceiptBanner";
import { PageHeader } from "@/components/PageHeader";
import { Empty, LoadingCards, Pill, Progress, Segmented, Sheet } from "@/components/ui";
import { useData } from "@/lib/data";
import { categoryOptions } from "@/lib/categories";
import { useNow } from "@/lib/now";
import { md, mdw, relativeDay, wd, weekStart } from "@/lib/date";
import { SLOT_META } from "@/lib/meals";
import { groupBy, sum, yen } from "@/lib/format";
import type { Ingredient } from "@/lib/types";

/** 店の棚の順：常温（野菜・乾物）→冷蔵→冷凍 */
const STORAGE_ORDER = ["常温", "冷蔵", "冷凍"];
export default function ShoppingPage() {
  return (
    <Suspense fallback={<LoadingCards />}>
      <Shopping />
    </Suspense>
  );
}

interface Trip {
  label: string;
  date: string;
  week: string;
  items: Ingredient[];
}

function Shopping() {
  const params = useSearchParams();
  const { ingredients, notes, purchases, status, setBought, removeIngredient, mealById } = useData();
  // 外食・不在の予定で作らなくなった献立にしか使わない食材（組み直しは Claude が毎日7時・12時・21時）
  const dontBuy = new Set(useImpact().dontBuy.map((i) => i.id));
  const [hideDone, setHideDone] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [adding, setAdding] = useState(false);
  const { today } = useNow();

  const trips = useMemo<Trip[]>(() => {
    const byLabel = groupBy(
      ingredients.filter((i) => i.trip && i.tripDate && !/取りやめ/.test(i.name)),
      (i) => i.trip!,
    );
    return [...byLabel.entries()]
      .map(([label, items]) => ({ label, date: items[0].tripDate!, week: weekStart(items[0].tripDate!), items }))
      .sort((a, b) => a.date.localeCompare(b.date) || a.label.localeCompare(b.label));
  }, [ingredients]);

  const defaultTrip = trips.find((t) => t.date >= today) ?? trips[trips.length - 1];
  const tripDone = (t: Trip) => t.items.every((i) => i.bought);
  const nextTrip = trips.find((t) => t.date >= today && !tripDone(t));
  const [selected, setSelected] = useState<string | null>(params.get("trip"));
  const trip = trips.find((t) => t.label === selected) ?? defaultTrip;

  const select = (label: string) => {
    setSelected(label);
    const url = new URL(window.location.href);
    url.searchParams.set("trip", label);
    window.history.replaceState(null, "", url);
  };

  if (status === "loading") {
    return (
      <>
        <PageHeader eyebrow="買い物" title="買い物リスト" />
        <LoadingCards count={5} />
      </>
    );
  }

  if (!trip) {
    return (
      <>
        <PageHeader eyebrow="買い物" title="買い物リスト" />
        <Empty icon={<ShoppingBasket className="size-6" />} title="買い物リストがありません">
          献立づくりで食材に買い物回が入ると、ここに表示されます。
        </Empty>
      </>
    );
  }

  const weekTrips = trips.filter((t) => t.week === trip.week);
  const weeks = [...new Set(trips.map((t) => t.week))];
  const wi = weeks.indexOf(trip.week);
  // チェックは「買った」として保存され、Claude もほかの端末も同じ状態を見る
  const isChecked = (i: Ingredient) => i.bought;
  const toggle = (i: Ingredient) => setBought(i.id, !i.bought);
  // 献立や買い物明細が指している食材は消さない（Claude の CLI と同じ決まり）
  const usedBy = (i: Ingredient) =>
    i.mealIds.length ? "献立で使う食材" : purchases.some((p) => p.ingredientIds?.includes(i.id)) ? "明細に記録済み" : null;
  const remove = (i: Ingredient) => {
    if (window.confirm(`「${i.name}」を買い物リストから消しますか？`)) removeIngredient(i.id);
  };

  const done = trip.items.filter(isChecked).length;
  const estimate = sum(trip.items.map((i) => i.estimate));
  const actual = sum(trip.items.map((i) => i.actual));
  const leftEstimate = sum(trip.items.filter((i) => !isChecked(i)).map((i) => i.estimate));
  const rank = (st: string) => (STORAGE_ORDER.includes(st) ? STORAGE_ORDER.indexOf(st) : STORAGE_ORDER.length);
  const groups = [...groupBy(trip.items, (i) => i.storage ?? "その他").entries()].sort((a, b) => rank(a[0]) - rank(b[0]));
  // いつ使うか：この食材を使う献立の日と食事（近い順に2つ）
  const usedOn = (i: Ingredient) =>
    i.mealIds
      .map((id) => mealById.get(id))
      .filter((m): m is NonNullable<typeof m> => !!m?.date)
      .sort((a, b) => a.date!.localeCompare(b.date!))
      .slice(0, 2)
      .map((m) => `${wd(m.date!)}${m.slot ? SLOT_META[m.slot].short : ""}`)
      .join("・");
  const note = notes.find((n) => n.kind === "week" && n.start && n.end && n.start <= trip.date && trip.date <= n.end);
  const rel = relativeDay(trip.date, today);

  return (
    <>
      <PageHeader eyebrow={rel ? `${rel}の買い物` : trip.date < today ? "済んだ買い物" : "これからの買い物"} title={mdw(trip.date)}>
        <div className="mt-4 flex items-center gap-2">
          <button
            type="button"
            aria-label="前の週"
            disabled={wi <= 0}
            onClick={() => select(trips.find((t) => t.week === weeks[wi - 1])!.label)}
            className="tap grid size-10 shrink-0 place-items-center rounded-full bg-surface shadow-card disabled:opacity-40"
          >
            <ChevronLeft className="size-5" />
          </button>
          <div className="min-w-0 flex-1">
            <Segmented
              label="買い物回"
              value={trip.label}
              onChange={select}
              options={weekTrips.map((t) => ({
                value: t.label,
                label: t.label.replace(/\s*\d{1,2}\/\d{1,2}.*/, "") + " " + md(t.date),
                sub: tripDone(t) ? "済" : (relativeDay(t.date, today) ?? `${t.items.length}品`),
                mark: tripDone(t) ? ("done" as const) : t === nextTrip ? ("next" as const) : undefined,
              }))}
            />
          </div>
          <button
            type="button"
            aria-label="次の週"
            disabled={wi >= weeks.length - 1}
            onClick={() => select(trips.find((t) => t.week === weeks[wi + 1])!.label)}
            className="tap grid size-10 shrink-0 place-items-center rounded-full bg-surface shadow-card disabled:opacity-40"
          >
            <ChevronRight className="size-5" />
          </button>
        </div>
      </PageHeader>
      <ReceiptBanner />

      <section className="card p-5" aria-label="この回のまとめ">
        {done === trip.items.length ? (
          <p className="flex items-center gap-2 font-display text-[28px] leading-tight font-bold text-ok">
            <Check className="size-8" strokeWidth={3} />
            ぜんぶ買えた
          </p>
        ) : (
          <p className="num font-display text-[32px] leading-tight font-bold">
            あと {trip.items.length - done} つ
            <span className="ml-2 text-base font-medium text-ink-3">
              {done} / {trip.items.length}品
            </span>
          </p>
        )}
        <Progress value={done} max={trip.items.length} tone={done === trip.items.length ? "ok" : "accent"} className="mt-3" />
        <div className="num mt-3 flex flex-wrap gap-x-4 text-[14px] text-ink-2">
          <span>{done < trip.items.length ? `残りの目安 ${yen(leftEstimate)}` : `目安 ${yen(estimate)}`}</span>
          {actual > 0 && (
            <span className={actual > estimate ? "text-danger" : "text-ok"}>
              実績 {yen(actual)}（{actual > estimate ? "+" : ""}
              {yen(actual - estimate)}）
            </span>
          )}
        </div>
      </section>

      <div className="mt-4 flex items-center gap-2">
        <button
          type="button"
          onClick={() => setHideDone((h) => !h)}
          aria-pressed={hideDone}
          className={clsx(
            "tap rounded-full px-3.5 py-1.5 text-[13px] font-medium",
            hideDone ? "bg-ink text-bg" : "bg-surface text-ink-2 shadow-card",
          )}
        >
          チェック済みを隠す
        </button>
        <button
          type="button"
          onClick={() => setEditMode((m) => !m)}
          aria-pressed={editMode}
          className={clsx(
            "tap flex items-center gap-1 rounded-full px-3.5 py-1.5 text-[13px] font-medium",
            editMode ? "bg-ink text-bg" : "bg-surface text-ink-2 shadow-card",
          )}
        >
          <Pencil className="size-4" />
          {editMode ? "編集を終える" : "編集"}
        </button>
        {note && (
          <Link href={`/notes?id=${note.id}`} className="tap ml-auto flex items-center gap-1 rounded-full px-3 py-1.5 text-[13px] text-accent-text">
            <NotebookText className="size-4" />
            予算メモ
          </Link>
        )}
      </div>

      <div className="mt-3 space-y-4">
        {groups.map(([category, items]) => {
          const visible = hideDone ? items.filter((i) => !isChecked(i)) : items;
          if (!visible.length) return null;
          return (
            <section key={category} aria-label={category}>
              <h2 className="mb-1.5 flex items-baseline justify-between px-1 text-[13px] font-bold text-ink-2">
                {category}
                <span className="num font-normal text-ink-3">{yen(sum(items.map((i) => i.estimate)))}</span>
              </h2>
              <ul className="card divide-y divide-line overflow-hidden">
                {visible.map((i) => {
                  const checked = isChecked(i);
                  return (
                    <li key={i.id} className="flex items-center">
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={checked}
                        onClick={() => toggle(i)}
                        className="tap flex min-h-16 min-w-0 flex-1 items-center gap-3 px-4 py-3.5 text-left active:bg-surface-2"
                      >
                        <span
                          className={clsx(
                            "grid size-9 shrink-0 place-items-center rounded-full border-[3px] transition-all duration-200",
                            checked ? "scale-95 border-ok bg-ok text-white" : "border-line",
                          )}
                        >
                          <Check className={clsx("size-5 transition-transform", checked ? "scale-100" : "scale-0")} strokeWidth={3} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className={clsx("block text-[20px] leading-snug font-semibold transition-colors", checked && "text-ink-3 line-through decoration-ink-3/60")}>
                            {i.name}
                            {i.amount && <span className="ml-2 text-[15px] font-normal text-ink-2">{i.amount}</span>}
                          </span>
                          {dontBuy.has(i.id) && !checked && (
                            <Pill tone="night" className="mt-1">
                              予定で使わなくなった物。買わなくてよさそう
                            </Pill>
                          )}
                          {(i.category || usedOn(i) || i.memo) && (
                            <span className="block text-[13px] leading-snug text-ink-3">
                              {[i.category, usedOn(i) && `${usedOn(i)}に使う`, i.memo].filter(Boolean).join("・")}
                            </span>
                          )}
                        </span>
                        <span className="flex shrink-0 flex-col items-end gap-0.5">
                          <span className={clsx("num text-[14px]", checked ? "text-ink-3" : "text-ink-2")}>{yen(i.actual ?? i.estimate)}</span>
                          {i.storage === "冷凍" && <Snowflake className="size-3.5 text-night" aria-label="冷凍" />}
                        </span>
                      </button>
                      {editMode &&
                        (usedBy(i) ? (
                          <span className="w-16 shrink-0 pr-3 text-right text-[11px] leading-tight text-ink-3">{usedBy(i)}</span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => remove(i)}
                            aria-label={`${i.name}を買い物リストから消す`}
                            className="tap mr-2 grid size-11 shrink-0 place-items-center rounded-full text-danger active:bg-danger-soft"
                          >
                            <Trash className="size-5" />
                          </button>
                        ))}
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>

      {done === trip.items.length && (
        <Link href="/" className="tap mt-5 flex min-h-16 items-center justify-center rounded-2xl bg-accent text-[20px] font-bold text-accent-ink shadow-float">
          買い物おわり
        </Link>
      )}

      <button
        type="button"
        onClick={() => setAdding(true)}
        className="tap fixed right-4 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-30 flex min-h-14 items-center gap-2 rounded-2xl bg-accent px-5 text-[15px] font-bold text-accent-ink shadow-float md:right-8 md:bottom-8"
      >
        <Plus className="size-6" />
        買う物を足す
      </button>
      {adding && <AddSheet trip={trip} onClose={() => setAdding(false)} />}

      <p className="mt-6 mb-20 text-center text-[12px] leading-relaxed text-ink-3">
        チェックすると「買った」として保存され、ほかの端末や Claude にもすぐ伝わります。
        <br />
        電波がない店内でも押せます（つながったときに送られます）。
      </p>
    </>
  );
}

const STORAGES = ["冷蔵", "冷凍", "常温"] as const;

/** 買い物回に食材を足す。献立には結び付かない「ついで買い」として保存され、Claude も次に読んだときに見る */
function AddSheet({ trip, onClose }: { trip: Trip; onClose: () => void }) {
  const { addIngredient, ingredients } = useData();
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [estimate, setEstimate] = useState("");
  const [category, setCategory] = useState<string | null>(null);
  const [storage, setStorage] = useState<string | null>(null);
  const [memo, setMemo] = useState("");
  const categories = categoryOptions(ingredients.map((i) => i.category));

  const save = () => {
    addIngredient({
      name: name.trim(),
      category: category ?? "その他",
      storage,
      trip: trip.label,
      tripDate: trip.date,
      amount: amount.trim(),
      estimate: estimate ? Number(estimate) : null,
      bought: false,
      memo: memo.trim(),
    });
    onClose();
  };

  return (
    <Sheet
      open
      onClose={onClose}
      title={
        <div>
          <p className="text-[13px] text-ink-3">{trip.label}</p>
          <h2 className="mt-1 font-display text-[20px] leading-snug font-bold">買う物を足す</h2>
        </div>
      }
      footer={
        <PrimaryButton disabled={!name.trim()} onClick={save}>
          <Plus className="size-5" />
          リストに足す
        </PrimaryButton>
      }
    >
      <div className="space-y-5">
        <Field label="品名">
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="例：牛乳" className={inputClass} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="量">
            <input value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="例：1本" className={inputClass} />
          </Field>
          <Field label="目安の金額（円）">
            <input
              inputMode="numeric"
              value={estimate}
              onChange={(e) => setEstimate(e.target.value.replace(/\D/g, ""))}
              placeholder="例：200"
              className={clsx(inputClass, "num")}
            />
          </Field>
        </div>
        <Field label="分類">
          <Chips label="分類" value={category} options={categories} onChange={setCategory} />
        </Field>
        <Field label="保存場所">
          <Chips label="保存場所" value={storage as (typeof STORAGES)[number] | null} options={STORAGES} onChange={setStorage} />
        </Field>
        <Field label="メモ">
          <input value={memo} onChange={(e) => setMemo(e.target.value)} maxLength={200} placeholder="例：安ければ2本" className={inputClass} />
        </Field>
      </div>
    </Sheet>
  );
}
