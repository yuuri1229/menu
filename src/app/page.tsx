"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import clsx from "clsx";
import { Check, ChevronRight, Lightbulb } from "@/components/icons";
import { MealHero, MealRow, MealSheet } from "@/components/Meal";
import { ImpactCard, useImpact } from "@/components/Impact";
import { hasImpact } from "@/lib/impact";
import { ReceiptBanner } from "@/components/ReceiptBanner";
import { InstallHint } from "@/components/InstallHint";
import { PageHeader } from "@/components/PageHeader";
import { LoadingCards, Ring } from "@/components/ui";
import { useData } from "@/lib/data";
import { useNow } from "@/lib/now";
import { addDays, mdJa, mdw, relativeDay, wd, weekStart } from "@/lib/date";
import { sum, yen } from "@/lib/format";
import { currentSlot, mealsOn, prepTips, SLOT_META } from "@/lib/meals";
import { budgetTone, paceBudget, spendByWeek, WEEKLY_BUDGET } from "@/lib/spending";
import { splitTitle } from "@/lib/meals";
import { SLOTS, type Meal, type Slot } from "@/lib/types";

/** 今日の3食の進み具合：作った＝緑、外食・不在＝青、次の食事＝朱の枠 */
function DayProgress({ meals, heroSlot, planAt }: { meals: Meal[]; heroSlot: Slot | null; planAt: (slot: Slot) => unknown }) {
  return (
    <section className="rise card p-4" aria-label="今日の進み具合">
      <div className="flex gap-2">
        {SLOTS.map((s) => {
          const meal = meals.find((m) => m.slot === s);
          const state = meal?.done ? "done" : !meal && planAt(s) ? "away" : s === heroSlot ? "next" : "todo";
          const label = { done: "済", away: "外", next: "次", todo: "これから" }[state];
          return (
            <div key={s} className="min-w-0 flex-1">
              <div
                className={clsx(
                  "h-2 rounded-full",
                  state === "done" ? "bg-ok" : state === "away" ? "bg-night" : state === "next" ? "bg-accent" : "bg-surface-3",
                )}
              />
              <p className="mt-1.5 text-[12px] text-ink-2">
                <span className={clsx("font-bold", { 朝食: "text-morning", 昼食: "text-noon", 夕食: "text-night" }[s])}>{SLOT_META[s].short}</span>{" "}
                <span className={clsx(state === "next" && "font-bold text-accent-text")}>{label}</span>
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
}

/** 見出し1行だけ見せて、開くと中身が出る折りたたみ */
function Fold({ title, hint, tone, children }: { title: string; hint?: string; tone?: "warn" | "ok"; children: React.ReactNode }) {
  return (
    <details className="group">
      <summary className="tap card flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-4 text-[16px] font-medium [&::-webkit-details-marker]:hidden">
        <span>{title}</span>
        <span className={clsx("num flex items-center gap-1 text-[15px] font-bold", tone === "warn" ? "text-warn" : tone === "ok" ? "text-ok" : "text-ink-2")}>
          {hint}
          <ChevronRight className="size-5 transition-transform group-open:rotate-90" />
        </span>
      </summary>
      <div className="mt-2">{children}</div>
    </details>
  );
}

function greeting(hour: number) {
  if (hour < 5) return "おつかれさまです";
  if (hour < 11) return "おはようございます";
  if (hour < 17) return "こんにちは";
  return "こんばんは";
}

export default function TodayPage() {
  const { meals, ingredients, inventory, purchases, status, planAt, setMealDone } = useData();
  const [open, setOpen] = useState<Meal | null>(null);

  const { today, hour } = useNow();
  const tomorrow = addDays(today, 1);

  const todayMeals = useMemo(() => mealsOn(meals, today), [meals, today]);
  const tomorrowMeals = useMemo(() => mealsOn(meals, tomorrow), [meals, tomorrow]);
  const bySlot = (list: Meal[], s: Slot) => list.find((m) => m.slot === s);

  // 21時を過ぎたら「明日の朝」を主役にする
  const late = hour >= 21;
  const heroSlot: Slot = late ? "朝食" : currentSlot(hour);
  const heroMeal = bySlot(late ? tomorrowMeals : todayMeals, heroSlot);
  const heroLabel = late ? "明日の朝" : `次は${SLOT_META[heroSlot].label}`;

  // 段取り：これからの今日の献立と、明日の朝・昼のメモから拾う
  const tips = useMemo(() => {
    const idx = SLOTS.indexOf(currentSlot(hour));
    const upcoming = [
      ...todayMeals.filter((m) => m.slot && SLOTS.indexOf(m.slot) >= idx && !late),
      ...tomorrowMeals.filter((m) => m.slot !== "夕食"),
    ];
    // 外食・不在の食事の段取りは出さない
    return upcoming.filter((m) => !planAt(m.date, m.slot)).flatMap((m) => prepTips(m.memo).map((text) => ({ meal: m, text })));
  }, [todayMeals, tomorrowMeals, hour, late, planAt]);

  const nextTrip = useMemo(() => {
    const upcoming = ingredients.filter((i) => i.tripDate && i.tripDate >= today && i.trip);
    if (!upcoming.length) return null;
    const date = upcoming.map((i) => i.tripDate!).sort()[0];
    const items = upcoming.filter((i) => i.tripDate === date);
    return { date, label: items[0].trip!, items, estimate: sum(items.map((i) => i.estimate)), left: items.filter((i) => !i.bought).length };
  }, [ingredients, today]);

  const alerts = inventory.filter((i) => i.status === "切れた" || i.status === "残りわずか" || i.status === "要確認");
  const spent = spendByWeek(purchases).get(weekStart(today))?.food ?? 0;
  const tone = budgetTone(spent);
  const impact = useImpact();
  const impactCount = impact.dontBuy.length + impact.useUp.length + impact.missing.length;
  const dayDone = todayMeals.length > 0 && todayMeals.every((m) => m.done || planAt(today, m.slot));
  const heroPending = heroMeal && !heroMeal.done && !planAt(late ? tomorrow : today, heroSlot);

  return (
    <>
      <PageHeader eyebrow={greeting(hour)} title={`${mdJa(today)}（${wd(today)}）`} />
      <ReceiptBanner />
      <div className="-mt-1 mb-3 empty:hidden">
        <InstallHint />
      </div>

      {status === "loading" ? (
        <LoadingCards />
      ) : (
        <div className="space-y-3">
          <DayProgress meals={todayMeals} heroSlot={late ? null : heroSlot} planAt={(slot) => planAt(today, slot)} />

          <div className="rise">
            <MealHero meal={heroMeal} slot={heroSlot} date={late ? tomorrow : today} onOpen={setOpen} label={heroLabel} />
          </div>

          {heroPending && heroMeal && (
            <button
              type="button"
              onClick={() => setMealDone(heroMeal.id, true)}
              className="tap rise flex min-h-16 w-full items-center justify-center gap-2 rounded-2xl bg-accent text-[22px] font-bold text-accent-ink shadow-float"
            >
              <Check className="size-7" strokeWidth={3} />
              作った
            </button>
          )}
          {dayDone && !late && (
            <p className="rise card flex items-center gap-2 p-4 text-[18px] font-bold text-ok">
              <Check className="size-6" strokeWidth={3} />
              今日はおしまい。おつかれさま
            </p>
          )}

          {tips.length > 0 && (
            <section className="rise card p-4" style={{ animationDelay: "60ms" }} aria-label="段取り">
              <h2 className="mb-2 flex items-center gap-1.5 text-[13px] font-bold text-warn">
                <Lightbulb className="size-4" />
                段取りメモ
              </h2>
              <ul className="space-y-2">
                {tips.slice(0, 2).map(({ meal, text }, i) => (
                  <li key={i} className="flex gap-2.5 text-[14px] leading-relaxed">
                    <span
                      className={clsx(
                        "mt-0.5 shrink-0 rounded-md px-1.5 text-[11px] font-bold leading-5",
                        meal.date === today ? "bg-surface-3 text-ink-2" : "bg-accent-soft text-accent-text",
                      )}
                    >
                      {meal.date === today ? "今日" : "明日"}
                      {meal.slot ? SLOT_META[meal.slot].short : ""}
                    </span>
                    <span>{text}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}

      {status !== "loading" && (
        <>
          <div className="mt-3 space-y-2">
            <Fold title="今日の献立" hint={`${todayMeals.filter((m) => m.done).length} / ${todayMeals.length} 済`}>
              <div className="card divide-y divide-line overflow-hidden">
                {SLOTS.map((s) => (
                  <MealRow key={s} slot={s} date={today} meal={bySlot(todayMeals, s)} onOpen={setOpen} />
                ))}
              </div>
              <Link href="/week" className="tap mt-2 block px-1 text-[14px] text-accent-text">
                1週間を見る
              </Link>
            </Fold>

            {hasImpact(impact) && (
              <Fold title="気にしておく物" hint={`${impactCount}件`} tone="warn">
                <ImpactCard />
              </Fold>
            )}

            {alerts.length > 0 && (
              <Fold title="在庫の確認" hint={`${alerts.length}件`} tone="warn">
                <Link href="/pantry" className="tap card flex flex-wrap gap-1.5 p-4">
                  {alerts.slice(0, 8).map((i) => (
                    <span key={i.id} className="rounded-full bg-surface-3 px-3 py-1.5 text-[14px] font-medium">
                      {i.name}
                    </span>
                  ))}
                </Link>
              </Fold>
            )}

            {nextTrip && (
              <Fold title={`次の買い物 ${mdw(nextTrip.date)}`} hint={`${nextTrip.left}品`}>
                <Link href={`/shopping?trip=${encodeURIComponent(nextTrip.label)}`} className="tap card block p-4 text-[16px]">
                  <span className="num">{relativeDay(nextTrip.date, today) ?? mdw(nextTrip.date)}・目安 {yen(nextTrip.estimate)}</span>
                  <span className="ml-2 text-accent-text">買い物リストを開く</span>
                </Link>
              </Fold>
            )}

            <Fold title="今週の食費" hint={spent > WEEKLY_BUDGET ? `${yen(spent - WEEKLY_BUDGET)} 超過` : `残り ${yen(WEEKLY_BUDGET - spent)}`} tone={tone === "danger" ? "warn" : "ok"}>
              <Link href="/spending" className="tap card flex items-center gap-3 p-4">
                <Ring value={spent} max={WEEKLY_BUDGET} tone={tone} size={48}>
                  {Math.round((spent / WEEKLY_BUDGET) * 100)}
                </Ring>
                <span className="num text-[16px] font-bold">
                  {yen(spent)}
                  <span className="ml-1.5 text-sm font-medium text-ink-3">/ {yen(WEEKLY_BUDGET)}</span>
                  <span className="block text-[13px] font-normal text-ink-3">{spent <= paceBudget(today) ? "今日までの目安内" : "今日までの目安より多め"}</span>
                </span>
              </Link>
            </Fold>

            <Fold title="明日の献立" hint={tomorrowMeals[0] ? splitTitle(tomorrowMeals[0].title).head : ""}>
              <div className="card divide-y divide-line overflow-hidden">
                {SLOTS.map((s) => (
                  <MealRow key={s} slot={s} date={tomorrow} meal={bySlot(tomorrowMeals, s)} onOpen={setOpen} compact />
                ))}
              </div>
            </Fold>
          </div>
        </>
      )}

      <MealSheet meal={open} onClose={() => setOpen(null)} />
    </>
  );
}
