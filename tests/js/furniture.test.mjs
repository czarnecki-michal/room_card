import { test } from 'node:test';
import assert from 'node:assert/strict';
import { furnitureKind, furnitureSvg, furnitureBoxes, isTiny } from '../../www/floorplan/furniture.js';
import { extractPlan } from '../../www/floorplan/sh3d.js';

test('furnitureKind reads Polish and English names and catalog ids', () => {
  assert.equal(furnitureKind({ name: 'Łóżko 140x190' }), 'bed');
  assert.equal(furnitureKind({ name: 'COR+CANAPE' }), 'sofa');
  assert.equal(furnitureKind({ name: 'Fotel biurowy' }), 'chair');
  assert.equal(furnitureKind({ name: 'Fotel' }), 'armchair');
  assert.equal(furnitureKind({ name: 'Wiszący sedes' }), 'toilet');
  assert.equal(furnitureKind({ name: 'x', catalog: 'eTeks#wardrobe' }), 'storage');
  assert.equal(furnitureKind({ name: 'Salon', light: true }), 'lamp');
  assert.equal(furnitureKind({ name: '19909' }), 'other');
});

test('furnitureSvg draws a symbol per piece and skips tiny ones', () => {
  const svg = furnitureSvg({ furniture: [
    { name: 'Łóżko', x: 100, y: 100, width: 160, depth: 200, angle: Math.PI / 2 },
    { name: 'Myszka', x: 0, y: 0, width: 6, depth: 10 },
    { name: 'Szafka', x: 0, y: 0, width: 60, depth: 30, elevation: 170 },
  ] });
  assert.match(svg, /class="furn k-bed" transform="translate\(100 100\) rotate\(90\)"/);
  assert.equal((svg.match(/f-line/g) || []).length >= 3, true, 'bed has pillows');
  assert.doesNotMatch(svg, /Myszka|k-other/);
  assert.match(svg, /class="furn k-storage high"/);
  assert.ok(isTiny({ width: 6, depth: 10 }));
});

test('furnitureBoxes cuts at the wall level and drops hanging lamps', () => {
  const plan = { furniture: [
    { name: 'Szafa', x: 0, y: 0, width: 100, depth: 60, height: 250 },
    { name: 'Lampa', light: true, x: 0, y: 0, width: 40, depth: 40, height: 80, elevation: 170 },
    { name: 'Szafka', x: 0, y: 0, width: 80, depth: 60, height: 80, elevation: 170 },
    { name: 'Stół', x: 0, y: 0, width: 120, depth: 80 },
  ] };
  const boxes = furnitureBoxes(plan, 95);
  assert.deepEqual(boxes.map((b) => [b.kind, b.z0, b.z1]), [['storage', 0, 95], ['table', 0, 75]]);
});

test('Sweet Home lights and furniture keep height, elevation, colour', () => {
  const xml = `<home wallHeight="250">
    <pieceOfFurniture name="Krzesło" catalogId="eTeks#chair2" x="10" y="20" width="48" depth="50" height="80" color="FF5B5B5B"/>
    <light name="Lampa" x="5" y="5" width="30" depth="30" height="30" elevation="130" power="0.2"/>
    <pieceOfFurniture name="Ukryty" visible="false" x="0" y="0" width="1" depth="1"/>
  </home>`;
  const plan = extractPlan(xml);
  assert.deepEqual(plan.furniture, [
    { name: 'Krzesło', x: 10, y: 20, width: 48, depth: 50, height: 80, elevation: 0, angle: 0, catalog: 'eTeks#chair2', color: '#5b5b5b' },
    { name: 'Lampa', x: 5, y: 5, width: 30, depth: 30, height: 30, elevation: 130, angle: 0, light: true },
  ]);
});
