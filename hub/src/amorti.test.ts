import assert from 'node:assert/strict';
import test from 'node:test';
import { Amorti } from './amorti.ts';

test('un choc monte en quelques images, sans sauter ni dépasser', () => {
  const a = new Amorti(); let avant = 0, plus = 0;
  for (let i = 0; i < 30; i++) { const x = a.suivre(1, 1 / 60, 45); plus = Math.max(plus, x - avant); assert.ok(x >= avant && x <= 1); avant = x; }
  assert.ok(plus < 0.35 && avant > 0.99);
});
test('même chemin à 30 ou à 120 images par seconde', () => {
  const lent = new Amorti(), vite = new Amorti();
  for (let i = 0; i < 6; i++) lent.suivre(1, 1 / 30, 45);
  for (let i = 0; i < 24; i++) vite.suivre(1, 1 / 120, 45);
  assert.ok(Math.abs(lent.x - vite.x) < 1e-9);
});
