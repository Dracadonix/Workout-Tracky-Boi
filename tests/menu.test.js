import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMenu } from '../js/menu.js';
import { cleanState, cleanMenu, cleanMore, shuffleMeal, shuffleOptions, dishRisks, mealChoices, toggleMeal, cleanDay } from '../js/model.js';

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

const dish = (name, ...ingredients) => ({ name, calories: 300, protein: 20, ingredients });
const pool = (avoid = []) => cleanState({
  avoid,
  menu: { date: '2026-12-30', meals: { Dinner: [dish('A', 'rice'), dish('B', 'rice'), dish('C', 'rice')] } },
  more: { Dinner: [dish('D', 'rice'), dish('E', 'tahini'), dish('F', 'rice'), dish('G', 'rice'), dish('H', 'rice')] },
});
const names = (s) => mealChoices(s, '2026-12-30', 'Dinner').filter((x) => !x.usual).map((x) => x.name);

test('shuffle swaps in new dishes and keeps the ticked one in its place', () => {
  const s = pool();
  s.days['2026-12-30'] = { meals: [{ id: 'a', type: 'Dinner', what: 'B' }] };
  assert.equal(shuffleMeal(s, '2026-12-30', 'Dinner'), true);
  const after = names(s);
  assert.equal(after.length, 3);
  assert.equal(after[1], 'B');
  assert.ok(!after.includes('A') && !after.includes('C'));
  assert.deepEqual(names(cleanState(JSON.parse(JSON.stringify(s)))), after);
});

test('shuffle goes through every dish before repeating, and never offers a food to avoid', () => {
  const s = pool(['sesame']);
  const seen = new Set(names(s));
  shuffleMeal(s, '2026-12-30', 'Dinner'); names(s).forEach((n) => seen.add(n));
  shuffleMeal(s, '2026-12-30', 'Dinner'); names(s).forEach((n) => seen.add(n));
  assert.deepEqual([...seen].sort(), ['A', 'B', 'C', 'D', 'F', 'G', 'H']);
  for (let i = 0; i < 40; i++) {
    const before = names(s);
    shuffleMeal(s, '2026-12-30', 'Dinner');
    const now = names(s);
    assert.equal(new Set(now).size, 3);
    assert.ok(!now.includes('E') && now.every((n) => !before.includes(n)));
  }
});

test('with everything ticked shuffle adds one, and with no other dishes it does nothing', () => {
  const s = pool();
  s.days['2026-12-30'] = { meals: ['A', 'B', 'C'].map((what) => ({ id: what, type: 'Dinner', what })) };
  shuffleMeal(s, '2026-12-30', 'Dinner');
  assert.equal(names(s).length, 4);
  s.more = {}; s.shuffle = null;
  assert.deepEqual(shuffleOptions(s, '2026-12-30', 'Dinner'), []);
  assert.equal(shuffleMeal(s, '2026-12-30', 'Dinner'), false);
  assert.deepEqual(cleanMore('junk'), {});
});

test('recipes need amounts and steps, and their amounts count as ingredients', () => {
  const raw = (recipe) => ({ date: '2026-12-31', meals: { Lunch: [{ name: 'Bowl', ingredients: ['rice'], recipe }] } });
  const good = cleanMenu(raw({ serves: 2, minutes: 15, items: ['1 cup rice', '1 tbsp tahini'], steps: ['Cook.', 7, 'Serve.'] })).meals.Lunch[0];
  assert.deepEqual(good.recipe, { serves: 2, minutes: 15, items: ['1 cup rice', '1 tbsp tahini'], steps: ['Cook.', 'Serve.'] });
  assert.deepEqual(dishRisks(['sesame'], good), ['sesame']);
  assert.equal(cleanMenu(raw({ items: ['rice'] })).meals.Lunch[0].recipe, undefined);
  assert.equal(cleanMenu(raw('x')).meals.Lunch[0].recipe, undefined);
});

test('a usual meal from the larger set keeps its recipe, and a pasted menu stays marked', () => {
  const recipe = { items: ['1 cod fillet'], steps: ['Bake.'] };
  const s = cleanState({
    menu: { date: '2026-12-31', pasted: true, meals: { Dinner: [{ name: 'Soup' }] } },
    more: { Dinner: [{ name: 'Baked cod', calories: 380, recipe }] },
    days: { '2026-12-30': { meals: [{ type: 'Dinner', what: 'Baked cod' }] } },
  });
  assert.equal(s.menu.pasted, true);
  const usual = mealChoices(s, '2026-12-31', 'Dinner')[1];
  assert.equal(usual.usual, true);
  assert.deepEqual(usual.recipe.steps, ['Bake.']);
});
