import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildRegenerateSpotPrompt,
  buildAirportRule,
  buildLockedSpotsContext,
  buildRangeReplanContext,
  buildSelectedDayContext,
  generateItineraryWithTextGenerator,
  resolveTripDayWindow,
  stripMidTripAirportSpots,
  isDuplicateSpotTitle,
  placeQueryName,
  regenerateSpot,
} from './aiItineraryService';

test('buildRegenerateSpotPrompt includes scheduling context, neighbors, and travel facts', () => {
  const prompt = buildRegenerateSpotPrompt({
    destination: 'Tokyo',
    day: 2,
    currentDate: '2026-05-12',
    currentTime: '14:00',
    currentTitle: '秋葉原',
    currentCategory: 'shopping',
    notes: '希望不要太宅，改成更優雅的區域',
    preserveTimeWindow: true,
    previousNode: { time: '11:30', title: '上野公園', category: 'nature' },
    nextNode: { time: '18:00', title: '淺草晚餐', category: 'food' },
    travelFactsContext: '[ID: fact_1] stay - Shinjuku Hotel',
  });

  assert.match(prompt, /Tokyo/);
  assert.match(prompt, /2026-05-12/);
  assert.match(prompt, /上野公園/);
  assert.match(prompt, /淺草晚餐/);
  assert.match(prompt, /Shinjuku Hotel/);
  assert.match(prompt, /盡量保留原本時間窗/);
});

test('placeQueryName strips meal/stay labels and keeps the first alternative', () => {
  assert.equal(placeQueryName('晚餐：博多燒鹵飯 / 博多拉麵'), '博多燒鹵飯');
  assert.equal(placeQueryName('住宿：福岡早良區溫泉民宿'), '福岡早良區溫泉民宿');
  assert.equal(placeQueryName('晚餐：小筑 或 嘉麻'), '小筑');
  assert.equal(placeQueryName('午餐: 一蘭拉麵'), '一蘭拉麵');
  assert.equal(placeQueryName('桃園國際機場 / 中部國際機場出發'), '桃園國際機場');
  assert.equal(placeQueryName('警固八幡宮'), '警固八幡宮');
  assert.equal(placeQueryName('博多祇園山笠 Museum'), '博多祇園山笠 Museum');
});

test('buildRegenerateSpotPrompt carries the dislike reason and the exclusion list', () => {
  const prompt = buildRegenerateSpotPrompt({
    destination: 'Kyoto',
    day: 1,
    currentTime: '12:00',
    currentTitle: '錦市場',
    reason: '太遠太趕、想要室內',
    excludeTitles: ['清水寺', '伏見稻荷大社'],
  });
  assert.match(prompt, /使用者不滿意的原因: 太遠太趕、想要室內/);
  assert.match(prompt, /- 錦市場/);
  assert.match(prompt, /- 清水寺/);
  assert.doesNotMatch(prompt, /上一次的建議/);
  assert.match(buildRegenerateSpotPrompt({ destination: 'Kyoto', day: 1, currentTime: '12:00', currentTitle: 'x' }, { strict: true }), /上一次的建議/);
});

test('isDuplicateSpotTitle treats aliases of the same place as duplicates', () => {
  assert.equal(isDuplicateSpotTitle('清水寺 Kiyomizu-dera', ['清水寺']), true);
  assert.equal(isDuplicateSpotTitle('午餐：錦市場', ['錦市場']), true);
  assert.equal(isDuplicateSpotTitle('京都國立博物館', ['清水寺', '錦市場']), false);
});

test('buildSelectedDayContext keeps liked stops and bans the rejected ones', () => {
  const context = buildSelectedDayContext({
    mode: 'selected_day',
    selectedDay: 2,
    keepSpots: [{ time: '09:00', title: '清水寺' }],
    replaceSpots: [{ time: '12:00', title: '錦市場' }],
  });
  assert.match(context, /局部調整第 2 天/);
  assert.match(context, /必須保留.*\n.*09:00 清水寺/);
  assert.match(context, /不可再出現.*\n.*12:00 錦市場/);

  const full = buildSelectedDayContext({ mode: 'selected_day', selectedDay: 2 });
  assert.match(full, /重新規劃「第 2 天」/);
});

test('regenerateSpot retries once when AI repeats a place, then gives up as no_alternative', async () => {
  const replies = ['{"title":"清水寺","time":"12:00"}', '{"title":"京都國立博物館","time":"12:00"}'];
  const prompts: string[] = [];
  const ok = await regenerateSpot(
    { destination: 'Kyoto', day: 1, currentTime: '12:00', currentTitle: '錦市場', excludeTitles: ['清水寺'] },
    { generateText: async (p) => { prompts.push(p); return replies.shift()!; }, enrich: async () => ({}) },
  );
  assert.equal(ok.ok, true);
  assert.equal('spot' in ok && ok.spot.title, '京都國立博物館');
  assert.match(prompts[1], /上一次的建議/);

  const fail = await regenerateSpot(
    { destination: 'Kyoto', day: 1, currentTime: '12:00', currentTitle: '錦市場' },
    { generateText: async () => '{"title":"錦市場","time":"12:00"}', enrich: async () => ({}) },
  );
  assert.deepEqual(fail, { ok: false, error: 'no_alternative' });
});

test('resolveTripDayWindow places a re-planned day inside the whole trip', () => {
  assert.deepEqual(resolveTripDayWindow({ mode: 'selected_day', selectedDay: 3, tripTotalDays: 5 }, 1), { offset: 2, tripTotalDays: 5 });
  assert.deepEqual(resolveTripDayWindow({ mode: 'generate_for_selected_days', rangeStartDay: 2, rangeEndDay: 3, tripTotalDays: 5 }, 2), { offset: 1, tripTotalDays: 5 });
  assert.deepEqual(resolveTripDayWindow({ mode: 'overwrite_all' }, 4), { offset: 0, tripTotalDays: 4 });
  // Old clients that do not send tripTotalDays keep the previous behaviour.
  assert.deepEqual(resolveTripDayWindow(undefined, 3), { offset: 0, tripTotalDays: 3 });
});

test('buildAirportRule: airport only on the real first and last trip day', () => {
  const middle = buildAirportRule({ offset: 2, tripTotalDays: 5 }, 1, 1);
  assert.match(middle, /旅程中段/);
  assert.doesNotMatch(middle, /在目的地機場結束/);

  const last = buildAirportRule({ offset: 4, tripTotalDays: 5 }, 1, 1);
  assert.match(last, /旅程最後一天/);

  const whole = buildAirportRule({ offset: 0, tripTotalDays: 3 }, 1, 3);
  assert.match(whole, /旅程第 1 天/);
  assert.match(whole, /旅程最後一天/);
});

test('stripMidTripAirportSpots drops airport stops on middle days only', () => {
  const plan = {
    itinerary: [
      { day: 1, spots: [{ name: '嵐山' }, { name: '前往關西機場', category: 'transport' }] },
    ],
  };
  const middle = stripMidTripAirportSpots(plan, { offset: 2, tripTotalDays: 5 });
  assert.deepEqual(middle.itinerary[0].spots.map((s: any) => s.name), ['嵐山']);

  const last = stripMidTripAirportSpots(plan, { offset: 4, tripTotalDays: 5 });
  assert.equal(last.itinerary[0].spots.length, 2);

  const booked = stripMidTripAirportSpots(
    { itinerary: [{ day: 1, spots: [{ name: '伊丹機場（國內線）', linkedFactId: 'fact_9' }] }] },
    { offset: 2, tripTotalDays: 5 },
  );
  assert.equal(booked.itinerary[0].spots.length, 1);
});

test('re-planning a middle day tells AI it is not the departure day', async () => {
  let prompt = '';
  await generateItineraryWithTextGenerator(
    { destination: 'Kyoto', planner: { days: 1 }, aiMode: { mode: 'selected_day', selectedDay: 3, tripTotalDays: 5 } },
    async (p) => {
      prompt = p;
      throw new Error('stop after prompt');
    },
    { fetchDestinationContext: async () => '' },
  );
  assert.match(prompt, /整趟共 5 天/);
  assert.match(prompt, /全部位於旅程中段/);
  assert.match(prompt, /整趟旅程的第 3–3 天/);
});

test('buildRangeReplanContext maps kept and rejected stops to generated day numbers', () => {
  const context = buildRangeReplanContext(
    {
      rangeStartDay: 2,
      rangeEndDay: 3,
      keepSpots: [{ day: 2, time: '09:00', title: '清水寺' }],
      replaceSpots: [{ day: 3, time: '14:00', title: '金閣寺' }],
    },
    2,
  );
  assert.match(context, /局部調整第 2–3 天/);
  assert.match(context, /只輸出 day 2 的「新增景點」/);
  assert.match(context, /day 1（旅程第 2 天）09:00 清水寺/);
  assert.match(context, /day 2（旅程第 3 天）14:00 金閣寺/);
});

test('buildLockedSpotsContext lists locked stops for a full re-plan', () => {
  assert.equal(buildLockedSpotsContext(undefined), '');
  const context = buildLockedSpotsContext([{ day: 2, time: '09:00', title: '清水寺' }]);
  assert.match(context, /已被使用者鎖定/);
  assert.match(context, /day 2 09:00 清水寺/);
});
