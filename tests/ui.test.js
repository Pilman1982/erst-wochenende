import test from 'node:test';
import assert from 'node:assert/strict';
import { zeitText } from '../js/ui.js';

test('zeitText: Minuten und Sekunden', () => {
  assert.equal(zeitText(0), '0:00');
  assert.equal(zeitText(61_000), '1:01');
  assert.equal(zeitText(59_999), '0:59');
  assert.equal(zeitText(3_600_000), '60:00');
  assert.equal(zeitText(-5000), '0:00');
  assert.equal(zeitText(null), '–');
});
