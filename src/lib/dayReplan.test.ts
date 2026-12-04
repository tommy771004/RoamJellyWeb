import test from 'node:test';
import assert from 'node:assert/strict';

import {
  dayReplanMode,
  dropLockedDuplicates,
  fitGeneratedIntoDay,
  mergePartialReplan,
  resolveReplaceIds,
  splitDayForReplan,
} from './dayReplan';

const day = [
  { node_id: 'a', time: '09:00', title: '清水寺', category: 'landmark' },
  { node_id: 'b', time: '12:00', title: '錦市場', category: 'food' },
  { node_id: 'c', time: '15:00', title: '伏見稻荷大社', category: 'landmark' },
];

test('splitDayForReplan keeps unmarked stops and replaces marked ones', () => {
  const { keep, replace } = splitDayForReplan(day, new Set(['b']));
  assert.deepEqual(keep.map((n) => n.node_id), ['a', 'c']);
  assert.deepEqual(replace.map((n) => n.node_id), ['b']);
});

test('dayReplanMode: none marked rebuilds the day, some marked is partial', () => {
  assert.equal(dayReplanMode(3, 0), 'full');
  assert.equal(dayReplanMode(3, 1), 'partial');
  assert.equal(dayReplanMode(3, 3), 'all_marked');
});

test('fitGeneratedIntoDay drops repeats and moves clashing times into freed slots', () => {
  const { keep, replace } = splitDayForReplan(day, new Set(['b']));
  const fitted = fitGeneratedIntoDay(
    [
      { time: '09:00', title: '清水寺' }, // kept stop, must not come back
      { time: '12:00', title: '錦市場' }, // the rejected stop
      { time: '15:00', title: '先斗町晚餐' }, // clashes with a kept stop
    ],
    keep,
    replace,
  );
  assert.deepEqual(fitted, [{ time: '12:00', title: '先斗町晚餐' }]);
});

test('mergePartialReplan swaps marked stops per day and keeps a day untouched when AI gave nothing', () => {
  const keep = [
    { node_id: 'a', day: 2, time: '09:00', title: '清水寺' },
    { node_id: 'c', day: 3, time: '10:00', title: '嵐山' },
  ];
  const replace = [
    { node_id: 'b', day: 2, time: '12:00', title: '錦市場' },
    { node_id: 'd', day: 3, time: '14:00', title: '金閣寺' },
  ];
  const { add, remove } = mergePartialReplan(
    [
      { day: 2, time: '12:00', title: '京都國立博物館' },
      { day: 3, time: '14:00', title: '清水寺' }, // kept on day 2, must not repeat on day 3
    ],
    keep,
    replace,
  );
  assert.deepEqual(add, [{ day: 2, time: '12:00', title: '京都國立博物館' }]);
  // Day 3 got nothing usable, so 金閣寺 stays.
  assert.deepEqual(remove.map((n) => n.node_id), ['b']);
});

test('resolveReplaceIds never replaces locked stops', () => {
  const nodes = [
    { node_id: 'a', title: '清水寺', is_locked: true },
    { node_id: 'b', title: '錦市場' },
    { node_id: 'c', title: '金閣寺' },
  ];
  // Marked stops win, a marked locked stop is ignored.
  assert.deepEqual([...resolveReplaceIds(nodes, new Set(['a', 'b']))], ['b']);
  // Nothing marked but something locked: replace everything unlocked.
  assert.deepEqual([...resolveReplaceIds(nodes, new Set())], ['b', 'c']);
  // Nothing marked, nothing locked: empty = rebuild all (previous behaviour).
  assert.deepEqual([...resolveReplaceIds(nodes.slice(1), new Set())], []);
});

test('dropLockedDuplicates removes AI stops that repeat a locked place', () => {
  assert.deepEqual(
    dropLockedDuplicates(
      [{ time: '10:00', title: '清水寺' }, { time: '13:00', title: '錦市場' }],
      [{ node_id: 'a', time: '09:00', title: '清水寺' }],
    ),
    [{ time: '13:00', title: '錦市場' }],
  );
});

test('mergePartialReplan adds exactly one stop per marked stop, closest in time, on the slot time', () => {
  const keep = [
    { node_id: 'a', day: 2, time: '09:00', title: '淺草寺' },
    { node_id: 'c', day: 2, time: '18:00', title: '新宿晚餐' },
  ];
  const replace = [{ node_id: 'b', day: 2, time: '13:00', title: '上野公園' }];
  // AI over-delivers 7 stops for 1 marked stop.
  const generated = ['08:00', '10:00', '12:30', '14:00', '16:00', '19:00', '21:00'].map((time, i) => ({
    day: 2,
    time,
    title: `候選${i}`,
  }));
  const { add, remove } = mergePartialReplan(generated, keep, replace);
  assert.deepEqual(add, [{ day: 2, time: '13:00', title: '候選2' }]);
  assert.deepEqual(remove.map((n) => n.node_id), ['b']);
});

test('mergePartialReplan fills two slots on one day with two different stops', () => {
  const replace = [
    { node_id: 'x', day: 1, time: '10:00', title: 'A' },
    { node_id: 'y', day: 1, time: '15:00', title: 'B' },
  ];
  const { add, remove } = mergePartialReplan(
    [
      { day: 1, time: '15:30', title: '午後茶' },
      { day: 1, time: '09:30', title: '早市' },
      { day: 1, time: '11:00', title: '多出來的' },
    ],
    [],
    replace,
  );
  assert.deepEqual(add, [
    { day: 1, time: '10:00', title: '早市' },
    { day: 1, time: '15:00', title: '午後茶' },
  ]);
  assert.deepEqual(remove.map((n) => n.node_id), ['x', 'y']);
});
