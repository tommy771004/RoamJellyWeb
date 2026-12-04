import type { FlightSearch } from '../../types/assistant';
import { KNOWN_ROUTES } from '../seo/cities';

/**
 * Deterministic parsing for the assistant's most common requests, so a plain
 * "幫我找明天飛福岡的機票" works even when the language model is slow or down.
 * Anything this cannot read with confidence is left to the model.
 */

const FLIGHT_WORD = /機票|航班|班機|飛機票/u;
/** Return legs need the model (return date wording varies too much). */
const RETURN_WORD = /回程|回來|返回|返台|回台/u;

const DEPARTURE_PLACES: Record<string, string> = {
  桃園: '桃園',
  松山: '松山',
  台北: '台北',
  臺北: '台北',
  高雄: '高雄',
  小港: '高雄',
  台中: '台中',
  臺中: '台中',
};

const DESTINATION_ALIASES: Array<[string, string]> = KNOWN_ROUTES.flatMap((route) =>
  route.toVariants.map((variant) => [variant, route.toDisplay] as [string, string]),
)
  // Longest first, so "東京羽田" wins over "東京".
  .sort((a, b) => b[0].length - a[0].length);

/** YYYY-MM-DD for `today` plus `days`. */
function addDays(today: string, days: number): string {
  const date = new Date(`${today}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

const pad = (value: number) => String(value).padStart(2, '0');

/** Resolve 今天/明天/後天/大後天, M/D, M月D日 and YYYY-MM-DD against Taiwan's `today`. */
export function parseTravelDate(query: string, today: string): string | undefined {
  const relative = query.match(/大後天|後天|明天|今天/u)?.[0];
  if (relative) return addDays(today, { 今天: 0, 明天: 1, 後天: 2, 大後天: 3 }[relative] ?? 0);

  const full = query.match(/(\d{4})[-/年](\d{1,2})[-/月](\d{1,2})/u);
  if (full) {
    const value = `${full[1]}-${pad(Number(full[2]))}-${pad(Number(full[3]))}`;
    return Number.isFinite(new Date(`${value}T00:00:00Z`).getTime()) ? value : undefined;
  }

  const short = query.match(/(?<!\d)(\d{1,2})(?:\/|月)(\d{1,2})(?:日|號)?(?!\d)/u);
  if (short) {
    const month = Number(short[1]);
    const day = Number(short[2]);
    if (month < 1 || month > 12 || day < 1 || day > 31) return undefined;
    let year = Number(today.slice(0, 4));
    let value = `${year}-${pad(month)}-${pad(day)}`;
    // A date already past this year means next year's trip.
    if (value < today) {
      year += 1;
      value = `${year}-${pad(month)}-${pad(day)}`;
    }
    return value;
  }
  return undefined;
}

function findDestination(query: string): string | undefined {
  // "飛福岡" / "去大阪" / "到首爾": the place after a travel verb.
  const afterVerb = query.match(/(?:飛往|飛去|飛到|飛|去|到|前往)\s*([\p{Script=Han}A-Za-z]{2,10}?)(?=的|來回|單程|機票|航班|班機|直飛|，|,|。|\s|$)/u)?.[1];
  const known = DESTINATION_ALIASES.find(([alias]) => query.includes(alias));
  if (afterVerb) {
    const alias = DESTINATION_ALIASES.find(([variant]) => afterVerb.includes(variant));
    if (alias) return alias[1];
    if (!DEPARTURE_PLACES[afterVerb] && !/哪|那裡|這裡/u.test(afterVerb)) return afterVerb;
  }
  return known?.[1];
}

function findDeparture(query: string): string | undefined {
  const explicit = query.match(/從\s*([\p{Script=Han}A-Za-z]{2,8}?)(?:機場)?\s*(?:出發|起飛|飛|到|去)/u)?.[1];
  if (explicit) return DEPARTURE_PLACES[explicit] ?? explicit;
  for (const [place, display] of Object.entries(DEPARTURE_PLACES)) {
    if (new RegExp(`${place}(?:機場)?\\s*(?:出發)?\\s*(?:飛|到|去|→|->)`, 'u').test(query)) return display;
  }
  return undefined;
}

/**
 * A complete, single-leg flight request such as "幫我找明天飛福岡的機票".
 * Returns undefined when the model should decide (no flight words, no
 * destination, or a return leg is mentioned).
 */
export function parseFlightQuery(query: string, today: string): Partial<FlightSearch> | undefined {
  if (!FLIGHT_WORD.test(query) || RETURN_WORD.test(query)) return undefined;
  const to = findDestination(query);
  if (!to) return undefined;
  const flight: Partial<FlightSearch> = { to };
  const from = findDeparture(query);
  if (from && from !== to) flight.from = from;
  const date = parseTravelDate(query, today);
  if (date) flight.date = date;
  if (/單程/u.test(query)) flight.tripType = 'oneway';
  else if (/來回/u.test(query)) flight.tripType = 'roundtrip';
  return flight;
}

/** Any message about flights, even an incomplete one ("幫我查機票"). */
export function mentionsFlights(query: string): boolean {
  return FLIGHT_WORD.test(query);
}

/**
 * "顯示列表" / "有哪些航班" / "最便宜的" right after a flight search: the user
 * wants the results of the search already in progress.
 */
export function asksForFlightResults(query: string): boolean {
  if (findDestination(query) && FLIGHT_WORD.test(query)) return false; // a new search instead
  if (OTHER_TOPIC.test(query)) return false; // "幫我查天氣" is about the weather
  return /列表|清單|列出|顯示|結果|有哪些|班次|報價|價格|多少錢|最便宜|比價|幫我查|查一下|搜尋/u.test(query);
}

const OTHER_TOPIC = /天氣|氣溫|下雨|降雨|行李|打包|行程|時差|幾點|當地時間|匯率|記帳|分帳|飯店|住宿|景點|交通|路線|地圖|餐廳|美食/u;

/** Today's date in Taiwan as YYYY-MM-DD. */
export function taipeiToday(now = new Date()): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Taipei' }).format(now);
}
