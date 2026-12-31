import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMenu } from '../js/menu.js';
import { cleanState, cleanMenu, mealChoices, toggleMeal, cleanDay } from '../js/model.js';

const COPIED = `Choose today's food
Breakfast
Berry overnight oats, 420 calories, 27 g protein
\u2610 Eggs, spinach and toast, 380 calories, 24 g protein
Lunch:
- Chicken-and-rice bowl, about 1,050 calories, 45g protein
Tap a box to choose.
Snacks
[ ] Apple with peanut butter (210 kcal)`;

test('a copied food list becomes dishes in their groups', () => {
  assert.deepEqual(parseMenu(COPIED), {
    Breakfast: [{ name: 'Berry overnight oats', calories: 420, protein: 27 }, { name: 'Eggs, spinach and toast', calories: 380, protein: 24 }],
    Lunch: [{ name: 'Chicken-and-rice bowl', calories: 1050, protein: 45 }],
    Snack: [{ name: 'Apple with peanut butter', calories: 210, protein: null }],
  });
  assert.deepEqual(parseMenu('Soup, 200 calories\nhello'), {});
});

test('choices come from that day\u2019s menu first, then usual meals without foods to avoid', () => {
  const s = cleanState({
    menu: { date: '2026-12-30', meals: parseMenu(COPIED) },
    avoid: ['peanuts'],
    days: { '2026-12-29': { meals: ['Berry overnight oats', 'Pancakes', 'Peanut toast'].map((what) => ({ type: 'Breakfast', what })) } },
  });
  assert.deepEqual(mealChoices(s, '2026-12-30', 'Breakfast').map((x) => x.name), ['Berry overnight oats', 'Eggs, spinach and toast', 'Pancakes']);
  assert.deepEqual(mealChoices(s, '2026-12-31', 'Lunch'), []);
  assert.equal(cleanMenu({ date: 'x', meals: {} }), null);
});

test('ticking logs once with its numbers, and unticking leaves other meals', () => {
  const day = { meals: [{ id: 'a', type: 'Lunch', what: 'Soup' }] };
  const dish = { name: 'Oats', calories: 420, protein: 27 };
  toggleMeal(day, 'Breakfast', dish, true);
  toggleMeal(day, 'Breakfast', dish, true);
  const saved = cleanDay(day);
  assert.equal(saved.meals.length, 2);
  assert.deepEqual([saved.meals[1].calories, saved.meals[1].protein, saved.meals[1].tags], [420, 27, ['Protein']]);
  toggleMeal(day, 'Breakfast', dish, false);
  assert.deepEqual(cleanDay(day).meals.map((m) => m.what), ['Soup']);
});
