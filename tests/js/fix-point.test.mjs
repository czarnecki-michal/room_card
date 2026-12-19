import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fixPoint } from '../../www/floorplan/rooms.js';

test('fixPoint reads an unquoted YAML `y:` (boolean key) and numbers as text', () => {
  assert.deepEqual(fixPoint({ entity: 'light.a', x: 10, true: 20 }), { entity: 'light.a', x: 10, y: 20 });
  assert.deepEqual(fixPoint({ entity: 'light.a', x: '10.5', y: '20' }), { entity: 'light.a', x: 10.5, y: 20 });
  assert.deepEqual(fixPoint({ entity: 'light.a', x: 1, y: 2 }), { entity: 'light.a', x: 1, y: 2 });
  assert.equal(fixPoint(null), null);
});
