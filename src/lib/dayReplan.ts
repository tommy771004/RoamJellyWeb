/**
 * Partial day re-planning: the user marks the stops they dislike, AI only
 * replaces those and the rest of the day stays untouched.
 */

export const FALLBACK_ITINERARY_TITLE = "系統繁忙: 這是一筆備用資料";

export type DayReplanNode = {
  node_id: string;
  day?: number;
  time?: string;
  title: string;
  category?: string;
};

export type DaySpotRef = { day?: number; time?: string; title: string; category?: string };

export function toSpotRef(node: DayReplanNode): DaySpotRef {
  return { day: node.day, time: node.time, title: node.title, category: node.category };
}

/** Split a day's stops into the ones to keep and the ones AI should replace. */
export function splitDayForReplan<T extends DayReplanNode>(
  dayNodes: T[],
  replaceIds: ReadonlySet<string>,
): { keep: T[]; replace: T[] } {
  const keep: T[] = [];
  const replace: T[] = [];
  for (const node of dayNodes) {
    (replaceIds.has(node.node_id) ? replace : keep).push(node);
  }
  return { keep, replace };
}

/**
 * - "full": nothing marked, rebuild the whole day (previous behaviour).
 * - "partial": some stops marked, keep the others.
 * - "all_marked": every stop marked; rebuild the day but avoid the marked stops.
 */
export function dayReplanMode(dayNodeCount: number, replaceCount: number): "full" | "partial" | "all_marked" {
  if (replaceCount === 0) return "full";
  if (replaceCount >= dayNodeCount) return "all_marked";
  return "partial";
}

function normalizeTitle(title: string): string {
  return String(title ?? "")
    .toLowerCase()
    .replace(/[\s\-_·・,，.。()（）「」『』'"]/g, "");
}

/**
 * Fit AI's new stops into the freed slots: drop any that repeat a kept or
 * rejected stop, and move a new stop off a kept stop's time onto a freed one.
 */
export function fitGeneratedIntoDay<T extends { time?: string; title: string }>(
  generated: T[],
  keep: DayReplanNode[],
  replace: DayReplanNode[],
): T[] {
  const blockedTitles = new Set([...keep, ...replace].map((n) => normalizeTitle(n.title)).filter(Boolean));
  const keptTimes = new Set(keep.map((n) => n.time).filter(Boolean) as string[]);
  const freeTimes = replace.map((n) => n.time).filter((t): t is string => Boolean(t) && !keptTimes.has(t!));

  const seen = new Set<string>();
  const result: T[] = [];
  for (const spot of generated) {
    const key = normalizeTitle(spot.title);
    if (!key || blockedTitles.has(key) || seen.has(key)) continue;
    seen.add(key);
    let time = spot.time;
    if (!time || keptTimes.has(time)) {
      time = freeTimes.shift() ?? time;
    } else {
      const idx = freeTimes.indexOf(time);
      if (idx >= 0) freeTimes.splice(idx, 1);
    }
    result.push({ ...spot, time });
  }
  return result;
}

function toMinutes(time?: string): number {
  const match = /^(\d{1,2}):(\d{2})/.exec(time ?? "");
  return match ? Number(match[1]) * 60 + Number(match[2]) : Number.NaN;
}

/**
 * Partial re-plan over one or more days, one new stop per marked stop.
 * Each marked stop (a slot) takes the eligible AI stop closest to its time,
 * moved onto the slot's time; extra AI stops are dropped. A slot with no
 * eligible AI stop keeps its old stop. `generated` must carry trip-absolute
 * day numbers.
 */
export function mergePartialReplan<
  G extends { day: number; time?: string; title: string },
  N extends DayReplanNode & { day: number },
>(generated: G[], keep: N[], replace: N[]): { add: G[]; remove: N[] } {
  const add: G[] = [];
  const remove: N[] = [];
  const replaceDays = Array.from(new Set(replace.map((n) => n.day))).sort((a, b) => a - b);
  for (const day of replaceDays) {
    const slots = replace
      .filter((n) => n.day === day)
      .sort((a, b) => (toMinutes(a.time) || 0) - (toMinutes(b.time) || 0));
    const keepDay = keep.filter((n) => n.day === day);
    const pool = fitGeneratedIntoDay(
      generated.filter((n) => n.day === day),
      // Titles kept on other days must not come back either.
      [...keepDay, ...keep.filter((n) => n.day !== day).map((n) => ({ ...n, time: undefined }))],
      slots,
    );
    for (const slot of slots) {
      if (pool.length === 0) break;
      const slotMinutes = toMinutes(slot.time);
      let best = 0;
      let bestGap = Number.POSITIVE_INFINITY;
      pool.forEach((spot, index) => {
        const gap = Math.abs(toMinutes(spot.time) - slotMinutes);
        if (gap < bestGap) {
          best = index;
          bestGap = gap;
        }
      });
      const [picked] = pool.splice(best, 1);
      add.push({ ...picked, time: slot.time || picked.time });
      remove.push(slot);
    }
  }
  return { add, remove };
}

/**
 * Which candidates AI should replace. Locked stops are never replaced. With
 * nothing marked, an area that has locked stops replaces only the unlocked
 * ones; without locked stops it stays empty (= rebuild everything).
 */
export function resolveReplaceIds<T extends DayReplanNode & { is_locked?: boolean }>(
  candidates: T[],
  marked: ReadonlySet<string>,
): Set<string> {
  const unlocked = candidates.filter((n) => !n.is_locked);
  const picked = new Set(unlocked.filter((n) => marked.has(n.node_id)).map((n) => n.node_id));
  if (picked.size > 0) return picked;
  if (unlocked.length < candidates.length) return new Set(unlocked.map((n) => n.node_id));
  return picked;
}

/** Drop generated stops that repeat a locked stop's place. */
export function dropLockedDuplicates<T extends { time?: string; title: string }>(
  generated: T[],
  locked: DayReplanNode[],
): T[] {
  return fitGeneratedIntoDay(generated, locked.map((n) => ({ ...n, time: undefined })), []);
}
