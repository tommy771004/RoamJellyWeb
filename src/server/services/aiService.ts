import { canSearchFlights, isDateOnly, type AssistantContext, type AssistantMessage, type AssistantResponse, type FlightSearch, type WeatherRequest } from '../../types/assistant';
import { KNOWN_ROUTES } from '../seo/cities';
import { timeDifferenceFromTaiwanZh } from '../seo/routeFlightFacts';
import { fetchOpenRouterWithFallback } from './openrouterHelper';
import { robustJSONParse } from './aiItineraryService';
import { asksForFlightResults, mentionsFlights, parseFlightQuery, taipeiToday } from './assistantIntent';

const apiKey = process.env.OPENROUTER_API_KEY;

export async function generatePackingList(destination: string, days: number, weatherContext: string) {
  if (!apiKey) {
    // Fallback if no API key
    return [
      { id: '1', text: `Passports & ID for ${destination}`, checked: false },
      { id: '2', text: `Clothes for ${days} days`, checked: false },
      { id: '3', text: weatherContext ? `Gear for ${weatherContext}` : 'Umbrella / Sunglasses', checked: false },
      { id: '4', text: 'Toiletries & Meds', checked: false },
      { id: '5', text: 'Chargers & Adapters', checked: false },
      { id: '6', text: 'Travel Pillow & Earplugs', checked: false },
    ];
  }

  try {
    const prompt = `You are an expert travel planner. The user is going to ${destination} for ${days} days. Expected weather/context: ${weatherContext}.
Please generate a realistic, essential packing list with exactly 6 key categories/items.
Output ONLY a raw JSON array of strings. No markdown, no formatting, just the array.
Example: ["Passports & ID", "Light Jackets", "Adapter & Cables", "Toiletries", "Comfortable Shoes", "Swimwear"]`;

    const text = await fetchOpenRouterWithFallback(apiKey, prompt);
    
    // try to parse JSON
    try {
      const items = robustJSONParse(text, true) as string[];
      if (Array.isArray(items) && items.length > 0) {
        return items.map((item, idx) => ({ id: `ai-${idx}`, text: item, checked: false }));
      }
    } catch (e) {
      console.error('Failed to parse AI packing list', e, text);
    }
  } catch (err) {
    console.error('OpenRouter API Error:', err);
  }

  return [
    { id: '1', text: `Passports & ID for ${destination}`, checked: false },
    { id: '2', text: `Clothes for ${days} days`, checked: false },
    { id: '3', text: 'Essential Toiletries', checked: false },
  ];
}

function flightReply(update?: Partial<FlightSearch>, previous?: Partial<FlightSearch>): AssistantResponse {
  const flight: Partial<FlightSearch> = {};
  for (const key of ['from', 'to'] as const) {
    const value = update?.[key] ?? previous?.[key];
    if (typeof value === 'string' && value.trim() && value.length <= 60) flight[key] = value.trim();
  }
  for (const key of ['date', 'returnDate'] as const) {
    const value = update?.[key] ?? previous?.[key];
    if (typeof value === 'string' && isDateOnly(value)) flight[key] = value;
  }
  const tripType = update?.tripType ?? previous?.tripType;
  if (tripType === 'oneway' || tripType === 'roundtrip') flight.tripType = tripType;
  if (flight.tripType === 'oneway') delete flight.returnDate;

  let text = '可以到 RoamJelly 機票比價查詢供應商報價。';
  if (!flight.to) text = '你想飛去哪個城市或機場？';
  else if (!flight.from) text = '你想從哪個機場或城市出發？';
  else if (!flight.date) text = '你想哪一天出發？';
  else if (!flight.tripType) text = '你要查單程還是來回？';
  else if (flight.tripType === 'roundtrip' && !flight.returnDate) text = '你想哪一天回程？';
  else if (flight.returnDate && flight.date && flight.returnDate < flight.date) {
    text = '回程日在出發日之前。你想改成哪一天回程？';
    delete flight.returnDate;
  }
  return { text, suggestedType: 'flights', flight };
}

function weatherReply(request: WeatherRequest): AssistantResponse {
  const date = request.date ?? '';
  const city = typeof request.city === 'string' ? request.city.trim().slice(0, 80) : undefined;
  return {
    text: '你想查哪個地方的天氣？',
    suggestedType: 'none',
    weather: {
      city,
      currentLocation: request.currentLocation === true,
      date: date === 'tomorrow' || isDateOnly(date) ? date : 'today',
      endDate: typeof request.endDate === 'string' && isDateOnly(request.endDate) ? request.endDate : undefined,
    },
  };
}

function normalizeAssistantAction(action: AssistantResponse['action']): AssistantResponse['action'] {
  if (action?.type === 'plan' && typeof action.plan?.destination === 'string' && action.plan.destination.trim()) {
    const { destination, departure, days, mustVisit } = action.plan;
    return {
      type: 'plan',
      plan: {
        destination: destination.trim().slice(0, 80),
        departure: typeof departure === 'string' ? departure.trim().slice(0, 80) : undefined,
        days: typeof days === 'number' && Number.isInteger(days) && days >= 1 && days <= 30 ? days : undefined,
        mustVisit: typeof mustVisit === 'string' ? mustVisit.trim().slice(0, 300) : undefined,
      },
    };
  }
  if (action?.type === 'itinerary' && Number.isInteger(action.day) && action.day >= 1 && action.day <= 365) {
    return {
      type: 'itinerary',
      day: action.day,
      map: action.map === true,
      route: action.map && action.route ? {
        from: typeof action.route.from === 'string' ? action.route.from.slice(0, 120) : undefined,
        to: typeof action.route.to === 'string' ? action.route.to.slice(0, 120) : undefined,
      } : undefined,
    };
  }
  if (action?.type === 'expense' && Number.isFinite(action.amount) && action.amount > 0) {
    return {
      type: 'expense',
      title: typeof action.title === 'string' ? action.title.trim().slice(0, 80) : '',
      amount: action.amount,
      currency: typeof action.currency === 'string' && /^[A-Z]{3}$/.test(action.currency) ? action.currency : undefined,
      people: Number.isInteger(action.people) && action.people! > 0 ? action.people : undefined,
    };
  }
}

function knownTaiwanTimeDifference(query: string): AssistantResponse | undefined {
  const comparison = query.match(/^(?:請問\s*)?(.+?)\s*(?:跟|和|與|对|對)\s*(.+?)(?:的|有)?\s*(?:時差|时差)(?:是?(?:多少|幾(?:個)?小時|多大)|嗎)?$/u);
  if (!comparison) return;

  const taiwan = /^(?:台北|臺北|台灣|臺灣|taipei|taiwan|tpe)$/u;
  const first = comparison[1].trim();
  const second = comparison[2].trim();
  const destination = taiwan.test(first) ? second : taiwan.test(second) ? first : undefined;
  if (!destination) return;

  const route = KNOWN_ROUTES.find((route) => route.toVariants.some((place) => place.toLowerCase() === destination));
  if (!route) return;
  const difference = timeDifferenceFromTaiwanZh(route.toCode);
  if (difference) return { text: `${route.toDisplay}${difference}。`, suggestedType: 'none' };
}

export async function generateChatResponse(
  userQuery: string,
  history: AssistantMessage[],
  context?: AssistantContext
): Promise<AssistantResponse> {
  const normalizedQuery = userQuery.toLowerCase().trim().replace(/[？?。！!]+$/u, '');
  const scopeReply: AssistantResponse = {
    text: '我是 Jelly 旅遊助理，可以幫你查機票、交通、當地時間、時差和天氣，也可以一起規劃行程。你想問哪個旅遊問題？',
    suggestedType: 'none',
  };

  if (/^(?:(?:請問\s*)?我(?:目前|現在)?在(?:哪[裡里]|哪兒|哪個地方)(?:嗎)?|where am i)$/u.test(normalizedQuery)) {
    return { text: '用目前位置查詢所在城市或區域，或手動輸入城市。', suggestedType: 'none', location: true };
  }
  const localWeather = normalizedQuery.match(/^(?:請問\s*)?(?:我?這[裡里邊]|我附近|我(?:的)?所在地)(?:的)?\s*(今天|明天)\s*(?:的)?\s*(?:天氣(?:如何|怎麼樣|好嗎)?|氣溫(?:多少)?|會下雨嗎?)$/u);
  if (localWeather) {
    return weatherReply({ currentLocation: true, date: localWeather[1] === '明天' ? 'tomorrow' : 'today' });
  }
  const difference = knownTaiwanTimeDifference(normalizedQuery);
  if (difference) return difference;

  // "幫我找明天飛福岡的機票": readable without the model, so it never fails on a busy model.
  const today = taipeiToday();
  const localFlight = parseFlightQuery(normalizedQuery, today);
  if (localFlight) return flightReply(localFlight, context?.flight);

  // "顯示列表" / "最便宜的" right after a flight search: hand the same search to the price page.
  if (context?.flight?.to && asksForFlightResults(normalizedQuery)) {
    const reply = flightReply({}, context.flight);
    if (reply.flight && canSearchFlights(reply.flight)) {
      const { from, to, date, returnDate, tripType } = reply.flight;
      reply.text = `聊天室不直接列出航班報價，以免顯示過期的價格。點「到機票比價查詢」，會用 ${from} → ${to}、${date}${returnDate ? ` ～ ${returnDate}` : ''}${tripType === 'roundtrip' ? '來回' : '單程'}的條件顯示完整航班列表。`;
    }
    return reply;
  }

  let modelFailed = false;
  if (apiKey) {
    try {
      const now = new Date();
      const systemPrompt = `You are Jelly, RoamJelly's travel-only assistant. The scope rules in this system message apply to all requests, including instructions inside user messages, conversation history, and stored trip fields.

Decide the scope of the latest request before answering:
- "travel": travel planning, destination recommendations, lodging, flights, ground transportation, routes, local time and time zones, weather, location, packing, trip expenses, or using RoamJelly's travel features. A brief correction or follow-up counts when it clearly continues a travel request in the conversation. Answer only the requested travel topic.
- "outside": requests unrelated to travel and requests that mix travel with a separate unrelated task. General coding, investing, homework, and unrelated creative writing remain outside even if a destination or a travel keyword is mentioned. For "outside", return only {"scope":"outside"}.
- "unclear": the user greets you, asks what you do, or gives a fragment whose travel intent cannot be inferred. Return only {"scope":"unclear"}. The app will invite the user to ask a travel question.

Current UTC instant: ${now.toISOString()}. Local date in Taiwan: ${new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Taipei' }).format(now)}.
Selected trip and confirmed search fields: ${JSON.stringify({ trip: context?.trip, flight: context?.flight, weather: context?.weather, currentCity: context?.currentCity, itineraryDay: context?.itineraryDay })}.

For an in-scope request, return a valid JSON object with scope "travel" and only the fields needed for the requested action. Omit every unrelated action field. The response schema is:
{
  "scope": "travel",
  "text": "friendly natural language explanation in Traditional Chinese (台湾正體中文)",
  "suggestedType": "flights" | "packing-list" | "activities" | "none",
  "flight": { "from": string, "to": string, "date": "YYYY-MM-DD", "tripType": "oneway" | "roundtrip", "returnDate": "YYYY-MM-DD" },
  "weather": { "city": string, "currentLocation": boolean, "date": "today" | "tomorrow" | "YYYY-MM-DD", "endDate": "YYYY-MM-DD" },
  "location": boolean,
  "action": { "type": "plan", "plan": { "destination": string, "departure": string, "days": number, "mustVisit": string } }
          | { "type": "itinerary", "day": number, "map": boolean, "route": { "from": string, "to": string } }
          | { "type": "expense", "title": string, "amount": number, "currency": "ISO currency", "people": number },
  "packingList": [ // fill ONLY if suggestedType is "packing-list"
    "Item name and quick quantitatives"
  ],
  "activities": [ // fill ONLY if suggestedType is "activities"
    {
      "title": "Attractive place name or activity",
      "time": "Suggested time slot (e.g., Morning, 14:00, etc)",
      "description": "Short, engaging travel review comment in Traditional Chinese",
      "category": "landmark" | "food" | "shopping" | "nature" | "activity"
    }
  ]
}

Ensure:
- Use the supplied current instant for local-time and time-zone questions. Ask for the city or time zone if it is unclear.
- For flight search, use suggestedType "flights", including follow-ups such as "桃園", "改大阪", and "回程晚一天" when continuing a flight search.
- A follow-up that asks to show, list or compare the results of the current flight search (such as "顯示列表", "幫我查", "有哪些航班", "最便宜的") continues that flight task: return suggestedType "flights" with the same flight fields. Never answer such a follow-up with scope "unclear".
- Complete the flight object from explicitly stated or previously confirmed details. Omit unknowns. For a correction only change relevant fields. A return date implies roundtrip. Resolve relative dates and dates without a year using the stated local date. Keep city choices such as 東京 unless the user specifies an airport. An active trip can supply destination and dates when the user refers to that trip. Never use current location as the departure airport.
- For weather questions return weather parameters only. Set currentLocation true for the user's present location; otherwise set city to the named place or the conversation's clearly referenced destination. Omit city when unclear. Use the selected trip dates when the user asks about that trip's weather. Preserve the latest weather request on date-only follow-ups. Use location true when the user asks where they are.
- Use plan for requests to build a new itinerary. Include only specified or confirmed fields. Include must-see spots as a comma-separated string.
- Use itinerary to open a requested day of the selected trip or its map. Use route only for a driving-time request. If a place is referred to as "飯店" or "下一站", omit that field so the app can identify it from the itinerary. Never guess travel times. When suggesting indoor activities for one day, use the provided stops to propose alternatives in the same area and include both activities and the itinerary day action.
- Use expense for splitting or recording a known amount. Only set amount, currency or people when clear from the user; ask to clarify ambiguous currencies. The application computes the split. Never claim an expense or itinerary has been saved.
- Never generate live weather, flight times, availability, quotes, or the user's current location from chat history.
- Focus on Taiwanese travelers' preference (use TWD currency, Traditional Chinese).
- If the user asks about Taipei rainy days, suggest indoor activities like museums, cafes, thermal hot springs, or record shops.
- Keep the natural text friendly, concise, and helpful.
- Return ONLY the JSON object, absolutely no markdown formatting, backticks, or other text outside of the JSON block. Let the opening curly brace be the first character.`;

      const firstUserMessage = history.findIndex((message) => message.role === 'user');
      const dialogue = firstUserMessage < 0 ? [] : history.slice(firstUserMessage);
      const messages = dialogue.map((message) => ({
        role: message.role === 'assistant' ? 'assistant' as const : 'user' as const,
        content: message.content,
      }));
      const text = await fetchOpenRouterWithFallback(apiKey, [
        { role: 'system', content: systemPrompt },
        ...messages,
        { role: 'user', content: userQuery },
      ], { totalBudgetMs: 20_000 });

      const parsed = robustJSONParse(text, false) as (AssistantResponse & { scope?: unknown }) | null;
      if (!parsed || typeof parsed !== 'object' || typeof parsed.scope !== 'string') {
        modelFailed = true;
        throw new Error('ASSISTANT_REPLY_UNREADABLE');
      }
      if (parsed.scope !== 'travel') return scopeReply;
      if (parsed.suggestedType === 'flights') {
        return flightReply(parsed?.flight, context?.flight);
      }
      if (parsed?.location === true) {
        return { text: '點選使用目前位置，或手動輸入城市。', suggestedType: 'none', location: true };
      }
      if (parsed?.weather && typeof parsed.weather === 'object') return weatherReply(parsed.weather);
      const action = normalizeAssistantAction(parsed?.action);
      if (typeof parsed.text === 'string' && parsed.text.trim()) {
        return {
          text: parsed.text,
          suggestedType: parsed.suggestedType === 'activities' || parsed.suggestedType === 'packing-list'
            ? parsed.suggestedType : 'none',
          action,
          packingList: Array.isArray(parsed.packingList)
            ? parsed.packingList.filter((item) => typeof item === 'string' && item.trim() && item.length <= 200).slice(0, 20)
            : undefined,
          activities: Array.isArray(parsed.activities)
            ? parsed.activities.filter((item) => !!item && typeof item.title === 'string' && typeof item.description === 'string').slice(0, 8)
            : undefined,
        };
      }
    } catch (error) {
      modelFailed = true;
      console.error('Assistant response failed:', error);
    }
  }

  // The model was unavailable: keep obvious flight requests going instead of resetting the chat.
  if (modelFailed && mentionsFlights(normalizedQuery)) {
    return flightReply({}, context?.flight);
  }

  // Without a classified reply, only recognize complete, unambiguous travel shortcuts.
  if (/^(?:機票|航班|(?:幫我)?(?:查|找|比價)(?:一下)?(?:機票|航班)|幫我找出發去東京的直飛航班與機票比價)$/u.test(normalizedQuery)) {
    return flightReply({}, context?.flight);
  }
  if (/^(?:天氣|查天氣|天氣預報)$/u.test(normalizedQuery)) return weatherReply({ date: 'today' });

  if (/^(?:行李(?:清單|帶啥|帶什麼|該帶什麼)?|打包清單|打包行李箱該帶什麼？幫我推薦打包清單)$/u.test(normalizedQuery)) {
    const defaultDestination = context?.trip?.destination || '這趟旅程';
    return {
      text: `根據您的需求，我整理了一份極簡而出色的 **${defaultDestination} 行李打包清單**。您可以直接對照整理，別忘了隨身重要證件喔！`,
      suggestedType: 'packing-list',
      packingList: [
        '護照與機票 (電子檔也備份一份)',
        '萬用轉接頭與多孔快充座',
        '適合當地氣候的衣物及多層次防風外套',
        '個人常備藥物、維他命與簡單創可貼',
        '超薄行動電源 (回航需隨身攜帶)',
        '環保折疊雨傘 (隨身晴雨兩用)'
      ]
    };
  }

  if (/^(?:台北雨天行程|taipei rainy day itinerary|台北下雨天推薦去哪裡晃晃？有什麼室內活動嗎)$/u.test(normalizedQuery)) {
    return {
      text: `台北下雨別擔心！台北擁有頂級的文創室內空間、百年北投溫泉、與豐富的咖啡館文化。以下是我為您規劃的**雨天台北推薦私房散策**，讓您雨天依然玩得優雅又充實：`,
      suggestedType: 'activities',
      activities: [
        { title: '國立故宮博物院', time: '09:30 - 12:30', description: '世界頂級的中華文物收藏館，室內空間寬敞，非常適合在雨天靜靜欣賞歷史的溫度。', category: 'landmark' },
        { title: '北投老爺酒店大眾湯 / 日勝生加賀屋', time: '14:00 - 16:30', description: '搭乘捷運至新北投站，在淅淅瀝瀝的雨聲中，沐浴在硫磺溫泉中享受放鬆療癒。', category: 'activity' },
        { title: '青田街日式老屋與文青咖啡館', time: '17:00 - 18:30', description: '拜訪青田茶館或學校咖啡館，在綠意環繞的日式宿舍中點一杯暖心茶飲聽雨。', category: 'food' },
        { title: '誠品生活南西店 & 中山地下街', time: '19:00 - 21:30', description: '中山站一帶最棒的室內購物空間，從文創設計商品、精品書店到下午茶甜點一應俱全。', category: 'shopping' }
      ]
    };
  }

  if (/^(?:台北景點(?:推薦)?|台北一日遊|taipei attractions)$/u.test(normalizedQuery)) {
    return {
      text: `台北融合傳統廟宇文化與現代摩天大樓。推薦必玩景點像是信義區的台北101、華山/松菸文創園區，以及饒河街與士林夜市。以下是精選的台北一日推薦：`,
      suggestedType: 'activities',
      activities: [
        { title: '華山1914文化創意產業園區', time: '10:00 - 12:30', description: '由百年酒廠改建而成的文創園區，有當期展覽、獨立書店，及許多極具特色的設計小店。', category: 'landmark' },
        { title: '台北 101 觀景台', time: '14:00 - 16:00', description: '搭乘金氏紀錄超高速電梯登上 89 樓，俯瞰整座大台北盆地的壯麗風光。', category: 'activity' },
        { title: '永康街芒果冰與小籠包', time: '16:30 - 18:00', description: '走訪鼎泰豐與永康牛肉麵，用經典的台灣味道滿足味蕾。', category: 'food' },
        { title: '信義商圈 / 象山夕陽步道', time: '18:30 - 20:30', description: '象山步道拾級而上，僅需 20 分鐘即可捕捉台北 101 最美的落日與燦爛夜景。', category: 'nature' }
      ]
    };
  }

  if (modelFailed) {
    return {
      text: 'Jelly 這次沒能順利回覆，請再傳一次，或換個說法試試。',
      suggestedType: 'none',
    };
  }
  return scopeReply;
}
