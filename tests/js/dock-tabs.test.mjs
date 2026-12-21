import { test } from 'node:test';
import assert from 'node:assert/strict';
import { activeIndex, targetPath } from '../../www/floorplan/home/dock-card.js';
import { startTab } from '../../www/floorplan/home/tabs-card.js';

const items = [{ path: 'home' }, { path: 'kamera' }, { path: 'pilot' }, { path: '/dashboard-dom/niebo' }];

test('dock: which view is open', () => {
  assert.equal(activeIndex(items, '/dashboard-dom/home'), 0);
  assert.equal(activeIndex(items, '/lovelace/pilot/'), 2);
  assert.equal(activeIndex(items, '/dashboard-dom/niebo'), 3);
  assert.equal(activeIndex(items, '/dashboard-dom/plan'), -1);
});

test('dock: a bare path replaces the last part of the address', () => {
  assert.equal(targetPath('kamera', '/dashboard-dom/home'), '/dashboard-dom/kamera');
  assert.equal(targetPath('./pilot', '/lovelace/home/'), '/lovelace/pilot');
  assert.equal(targetPath('/lovelace/niebo', '/dashboard-dom/home'), '/lovelace/niebo');
});

test('tabs: start from the kept tab, else the default, else the first', () => {
  const tabs = [{ name: 'Salon' }, { name: 'Sypialnia' }];
  assert.equal(startTab(tabs, '1', 'Salon'), 1);
  assert.equal(startTab(tabs, null, 'Sypialnia'), 1);
  assert.equal(startTab(tabs, '7', undefined), 0);
  assert.equal(startTab(tabs, '', undefined), 0);
});
