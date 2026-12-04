import test from 'node:test';
import assert from 'node:assert/strict';

import { sanitizeReasonKeys } from './regenerateReasons';

test('sanitizeReasonKeys keeps known keys only, once each', () => {
  assert.deepEqual(sanitizeReasonKeys(['too_far', 'hack<script>', 'too_far', 'indoor']), ['too_far', 'indoor']);
  assert.deepEqual(sanitizeReasonKeys('too_far'), []);
});
