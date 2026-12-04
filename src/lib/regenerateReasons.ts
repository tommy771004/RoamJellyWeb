/**
 * Quick reasons offered when replacing one itinerary stop. Shared by the card
 * UI (chip labels via i18n `itinerary_regenerate.reason_<key>`) and the server,
 * which logs only these keys for usage stats.
 */
export const REGENERATE_REASON_KEYS = [
  "not_interested",
  "too_far",
  "indoor",
  "food",
  "cheaper",
  "relax",
] as const;

export type RegenerateReasonKey = (typeof REGENERATE_REASON_KEYS)[number];

/** Keep only known reason keys, deduplicated. */
export function sanitizeReasonKeys(value: unknown): RegenerateReasonKey[] {
  if (!Array.isArray(value)) return [];
  const known = new Set<string>(REGENERATE_REASON_KEYS);
  return Array.from(new Set(value.map(String).filter((key) => known.has(key)))) as RegenerateReasonKey[];
}
