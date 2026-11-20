/** Extracts the last 3-letter airport code from a free-text value, else a 3-char fallback. */
export function extractAirportCode(value?: string): string {
  const normalized = value?.trim().toUpperCase() ?? "";
  if (!normalized) return "";
  const matches = normalized.match(/[A-Z]{3}/g);
  if (matches?.length) return matches[matches.length - 1];
  return normalized.replace(/[^A-Z0-9]/g, "").slice(0, 3);
}

/**
 * City / region keywords (zh-TW, zh-CN, en) mapped to the main airport.
 * Order matters: cities come before their country, so "日本京都大阪" resolves
 * to KIX rather than the generic Japan entry, and a title naming two cities
 * takes the first listed one.
 */
const IATA_KEYWORDS: ReadonlyArray<readonly [readonly string[], string]> = [
  // Japan
  [["東京", "东京", "tokyo"], "NRT"],
  [["大阪", "京都", "osaka", "kyoto", "關西", "关西", "kansai"], "KIX"],
  [["北海道", "札幌", "hokkaido", "sapporo"], "CTS"],
  [["福岡", "福冈", "fukuoka"], "FUK"],
  [["沖繩", "冲绳", "okinawa", "那霸", "naha"], "OKA"],
  // Taiwan / HK
  [["台北", "臺北", "taipei"], "TPE"],
  [["高雄", "kaohsiung"], "KHH"],
  [["香港", "hong kong"], "HKG"],
  // Korea
  [["首爾", "首尔", "seoul"], "ICN"],
  [["釜山", "busan"], "PUS"],
  // Southeast Asia
  [["曼谷", "bangkok"], "BKK"],
  [["清邁", "清迈", "chiang mai"], "CNX"],
  [["新加坡", "singapore"], "SIN"],
  [["峇里島", "巴厘岛", "bali"], "DPS"],
  // Europe
  [["倫敦", "伦敦", "london", "英國", "英国"], "LHR"],
  [["巴黎", "paris", "法國", "法国"], "CDG"],
  [["羅馬", "罗马", "rome", "義大利", "意大利", "italy"], "FCO"],
  [["巴塞隆納", "巴塞罗那", "barcelona", "西班牙", "spain"], "BCN"],
  [["布拉格", "prague", "奧捷", "捷克", "czech"], "PRG"],
  [["琉森", "蘇黎世", "苏黎世", "zurich", "瑞士", "switzerland"], "ZRH"],
  [["挪威", "norway", "奧斯陸", "oslo"], "OSL"],
  [["冰島", "冰岛", "iceland", "雷克雅維克", "reykjavik"], "KEF"],
  [["阿姆斯特丹", "amsterdam"], "AMS"],
  // Americas / Oceania
  [["紐約", "纽约", "new york"], "JFK"],
  [["洛杉磯", "洛杉矶", "los angeles"], "LAX"],
  [["雪梨", "悉尼", "sydney"], "SYD"],
  [["皇后鎮", "皇后镇", "queenstown", "紐西蘭", "新西兰", "new zealand"], "ZQN"],
  // Elsewhere
  [["尼泊爾", "尼泊尔", "nepal", "加德滿都", "kathmandu"], "KTM"],
  // Country-level fallbacks, after every city above.
  [["日本", "japan"], "NRT"],
  [["韓國", "韩国", "korea"], "ICN"],
  [["泰國", "泰国", "thailand"], "BKK"],
  [["台灣", "臺灣", "taiwan"], "TPE"],
];

const LATIN = /^[a-z ]+$/;

function matchesKeyword(haystack: string, keyword: string): boolean {
  if (!LATIN.test(keyword)) return haystack.includes(keyword);
  // Latin keywords match whole words only ("ch" must not hit "chiang").
  return new RegExp(`(^|[^a-z])${keyword}($|[^a-z])`).test(haystack);
}

/**
 * Maps a city / trip title (zh or en) to a representative IATA code.
 * Returns "" when nothing matches, so callers can hide the label instead of
 * showing a wrong airport.
 */
export const getIataCode = (cityName: string = ""): string => {
  const name = cityName.toLowerCase();
  if (!name.trim()) return "";
  for (const [keywords, code] of IATA_KEYWORDS) {
    if (keywords.some((keyword) => matchesKeyword(name, keyword))) return code;
  }
  return "";
};
