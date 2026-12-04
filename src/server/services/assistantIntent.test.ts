import assert from 'node:assert/strict';
import test from 'node:test';

import { asksForFlightResults, parseFlightQuery, parseTravelDate } from './assistantIntent';

const TODAY = '2026-12-04';

test('parseFlightQuery reads a full request without the model', () => {
  assert.deepEqual(parseFlightQuery('幫我找明天飛福岡的機票', TODAY), { to: '福岡', date: '2026-12-05' });
  assert.deepEqual(parseFlightQuery('明天飛福岡的機票', TODAY), { to: '福岡', date: '2026-12-05' });
  assert.deepEqual(parseFlightQuery('從桃園飛大阪 12/20 單程機票', TODAY), {
    to: '大阪', from: '桃園', date: '2026-12-20', tripType: 'oneway',
  });
  assert.deepEqual(parseFlightQuery('松山飛東京羽田的來回機票', TODAY), {
    to: '東京羽田', from: '松山', tripType: 'roundtrip',
  });
});

test('parseFlightQuery leaves unclear or return-leg requests to the model', () => {
  assert.equal(parseFlightQuery('幫我查機票', TODAY), undefined); // no destination
  assert.equal(parseFlightQuery('明天飛福岡，12/10 回程的機票', TODAY), undefined);
  assert.equal(parseFlightQuery('福岡明天天氣如何', TODAY), undefined); // not about flights
});

test('parseTravelDate resolves relative and short dates in Taiwan time', () => {
  assert.equal(parseTravelDate('後天', TODAY), '2026-12-06');
  assert.equal(parseTravelDate('1/15 出發', TODAY), '2027-01-15'); // already past this year
  assert.equal(parseTravelDate('12月20日', TODAY), '2026-12-20');
  assert.equal(parseTravelDate('隨便', TODAY), undefined);
});

test('asksForFlightResults spots follow-ups about the current search only', () => {
  assert.equal(asksForFlightResults('你幫我查顯示列表'), true);
  assert.equal(asksForFlightResults('最便宜的是哪班'), true);
  assert.equal(asksForFlightResults('幫我查明天的天氣'), false);
  assert.equal(asksForFlightResults('幫我找明天飛大阪的機票'), false); // a new search
});
