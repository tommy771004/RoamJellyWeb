import assert from 'node:assert/strict';
import { before, test, type TestContext } from 'node:test';

let generateChatResponse: typeof import('./aiService').generateChatResponse;

before(async () => {
  const previousKey = process.env.OPENROUTER_API_KEY;
  process.env.OPENROUTER_API_KEY = 'test-key';
  try {
    ({ generateChatResponse } = await import('./aiService'));
  } finally {
    if (previousKey === undefined) delete process.env.OPENROUTER_API_KEY;
    else process.env.OPENROUTER_API_KEY = previousKey;
  }
});

function stubModel(t: TestContext, reply: unknown) {
  return t.mock.method(globalThis, 'fetch', async (_input: Parameters<typeof fetch>[0], _init?: RequestInit) => Response.json({
    choices: [{ message: { content: JSON.stringify(reply) } }],
  }));
}

test('outside topics return guidance without the model’s answer or actions', async (t) => {
  stubModel(t, {
    scope: 'outside',
    text: '這是股票分析。',
    suggestedType: 'flights',
    flight: { to: '東京' },
  });

  const result = await generateChatResponse('東京明天天氣如何？另外幫我分析一隻股票。', []);
  assert.match(result.text, /Jelly 旅遊助理/);
  assert.equal(result.suggestedType, 'none');
  assert.equal(result.flight, undefined);
  assert.doesNotMatch(result.text, /股票分析/);
});

test('a short travel follow-up keeps the task and sends history with its original roles', async (t) => {
  const fetch = stubModel(t, { scope: 'travel', suggestedType: 'flights', flight: { to: '大阪' } });
  const history = [
    { role: 'user', content: '查桃園到東京的單程機票。' },
    { role: 'assistant', content: '你想哪一天出發？' },
  ] as const;
  const result = await generateChatResponse('改大阪', [...history], { flight: { from: '桃園', to: '東京', tripType: 'oneway' } });

  assert.deepEqual(result.flight, { from: '桃園', to: '大阪', tripType: 'oneway' });
  const body = JSON.parse(String(fetch.mock.calls[0].arguments[1]?.body));
  assert.equal(body.messages[0].role, 'system');
  assert.deepEqual(body.messages.slice(1), [...history, { role: 'user', content: '改大阪' }]);

  const difference = await generateChatResponse('東京跟台北的時差是多少？', [...history]);
  assert.equal(difference.text, '東京比台灣快 1 小時。');
  assert.equal(fetch.mock.callCount(), 1);
});

test('a full flight request works without calling the model', async (t) => {
  const fetch = stubModel(t, { scope: 'unclear' });
  const result = await generateChatResponse('幫我找明天飛福岡的機票', []);
  assert.equal(result.suggestedType, 'flights');
  assert.equal(result.flight?.to, '福岡');
  assert.match(result.flight?.date ?? '', /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(fetch.mock.callCount(), 0);
});

test('asking for the list after a flight search hands the same search to the price page', async (t) => {
  const fetch = stubModel(t, { scope: 'unclear' });
  const flight = { from: '台北', to: '福岡', date: '2026-12-05', tripType: 'oneway' as const };
  const result = await generateChatResponse('你幫我查顯示列表', [], { flight });
  assert.equal(result.suggestedType, 'flights');
  assert.deepEqual(result.flight, flight);
  assert.match(result.text, /到機票比價查詢/);
  assert.equal(fetch.mock.callCount(), 0);
});

test('a failed model call asks to retry instead of resetting to the introduction', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => new Response('oops', { status: 500 }));
  const result = await generateChatResponse('推薦福岡適合下雨天的地方', []);
  assert.doesNotMatch(result.text, /Jelly 旅遊助理/);
  assert.match(result.text, /再傳一次/);
});
