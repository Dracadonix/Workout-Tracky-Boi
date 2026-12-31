// Pure data rules: dates, cleaning, and summaries. No DOM and no storage here.

export const MEAL_TYPES = ['Breakfast', 'Lunch', 'Dinner', 'Snack'];
export const MEAL_TAGS = ['Protein', 'Fruit or vegetables', 'Whole grains'];
export const EXERCISE_KINDS = [
  'Walk', 'Strength', 'Stretching or yoga', 'Balance', 'Bike', 'Swim', 'Dance', 'Class', 'Yard work', 'Other',
];
export const EFFORTS = ['Easy', 'Medium', 'Hard'];
export const SYMPTOMS = [
  'Headache', 'Dizziness', 'Joint pain', 'Back pain', 'Stomach trouble',
  'Short of breath', 'Swelling', 'Very tired', 'Cold or flu',
];
export const SCALES = {
  mood: ['Very low', 'Low', 'Okay', 'Good', 'Great'],
  energy: ['Very low', 'Low', 'Okay', 'Good', 'Great'],
  stress: ['None', 'A little', 'Some', 'High', 'Very high'],
  quality: ['Very poor', 'Poor', 'Okay', 'Good', 'Great'],
};
// Pounds to lose each week. The CDC describes 1 to 2 as a steady pace, so nothing faster is offered.
export const PACES = [0, 0.5, 1, 1.5, 2];
export const CALORIES_PER_POUND = 3500; // a common rule of thumb, so the scale has the last word
export const FEELS = { hard: 'Too much', right: 'About right', more: 'Ready for more', hurt: 'Something hurt' };
// Starting goals suit someone who already walks most days. The CDC minimum is 150 minutes and 2 strength days a week.
export const DEFAULT_GOALS = { steps: 10000, water: 8, sleep: 7, exercise: 210, strength: 2 };
export const GOAL_LIMITS = {
  steps: [500, 40000], water: [1, 20], sleep: [4, 12], exercise: [10, 1500], strength: [1, 7],
};

// ---------- dates (local time, safe across daylight saving) ----------

export function dateKey(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
export function parseKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}
export function addDays(key, n) {
  const d = parseKey(key);
  return dateKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n));
}
export function weekOf(key) {
  const back = (parseKey(key).getDay() + 6) % 7; // weeks start on Monday
  return Array.from({ length: 7 }, (_, i) => addDays(key, i - back));
}
export function lastDays(endKey, n) {
  return Array.from({ length: n }, (_, i) => addDays(endKey, i - n + 1));
}
export function isDateKey(k) {
  return typeof k === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(k) && dateKey(parseKey(k)) === k;
}

// ---------- sleep ----------

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
export function sleepMinutes(sleep) {
  if (!sleep || !TIME.test(sleep.bed) || !TIME.test(sleep.wake)) return null;
  const mins = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
  const diff = (mins(sleep.wake) - mins(sleep.bed) + 1440) % 1440;
  // The ring knows time really asleep, which is less than time in bed.
  if (sleep.asleep > 0 && sleep.asleep <= diff) return sleep.asleep;
  return diff || null;
}

// ---------- cleaning: every saved or imported value goes through here ----------

const num = (v, lo, hi, places = 0) => {
  if (v === '' || v === null || v === undefined || typeof v === 'boolean') return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n < lo || n > hi) return null;
  return Number(n.toFixed(places));
};
const text = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const pick = (v, list) => (list.includes(v) ? v : null);
const list = (v) => (Array.isArray(v) ? v : []);
const object = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const id = (v) => (typeof v === 'string' && /^[\w-]{1,40}$/.test(v) ? v : newId());

export function newId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

export function cleanBp(b) {
  b = object(b);
  const sys = num(b.sys, 50, 300);
  const dia = num(b.dia, 20, 200);
  if (sys === null || dia === null || dia >= sys) return null;
  return { id: id(b.id), sys, dia, pulse: num(b.pulse, 25, 250), time: TIME.test(b.time) ? b.time : null };
}

// Weight is null for bodyweight moves such as planks or push-ups.
export function cleanLift(l) {
  l = object(l);
  const name = text(l.name, 60), sets = num(l.sets, 1, 20), reps = num(l.reps, 1, 200);
  return name && sets && reps ? { name, sets, reps, lb: num(l.lb, 0.5, 1000, 1) } : null;
}

export function cleanDay(raw) {
  raw = object(raw);
  const day = {};
  const put = (k, v) => { if (v !== null && v !== '' && !(Array.isArray(v) && !v.length)) day[k] = v; };

  if (sleepMinutes(raw.sleep)) {
    day.sleep = { bed: raw.sleep.bed, wake: raw.sleep.wake, quality: num(raw.sleep.quality, 1, 5), asleep: num(raw.sleep.asleep, 1, 1439) };
  }
  put('steps', num(raw.steps, 0, 150000));
  put('water', num(raw.water, 1, 40));
  put('breaks', num(raw.breaks, 1, 60));
  put('weight', num(raw.weight, 50, 900, 1));
  put('glucose', num(raw.glucose, 20, 700));
  put('mood', num(raw.mood, 1, 5));
  put('energy', num(raw.energy, 1, 5));
  put('stress', num(raw.stress, 1, 5));
  put('note', text(raw.note, 2000));
  put('symptoms', SYMPTOMS.filter((s) => list(raw.symptoms).includes(s)));
  put('bp', list(raw.bp).map(cleanBp).filter(Boolean));
  put('meals', list(raw.meals).map((m) => {
    m = object(m);
    const what = text(m.what, 300);
    const type = pick(m.type, MEAL_TYPES);
    return what && type ? { id: id(m.id), type, what, tags: MEAL_TAGS.filter((t) => list(m.tags).includes(t)), calories: num(m.calories, 1, 5000), protein: num(m.protein, 0, 400) } : null;
  }).filter(Boolean));
  put('exercise', list(raw.exercise).map((x) => {
    x = object(x);
    const kind = pick(x.kind, EXERCISE_KINDS);
    const minutes = num(x.minutes, 1, 600);
    return kind && minutes
      ? { id: id(x.id), kind, minutes, effort: pick(x.effort, EFFORTS) || 'Medium', miles: num(x.miles, 0.1, 100, 2), note: text(x.note, 300), lifts: kind === 'Strength' ? list(x.lifts).map(cleanLift).filter(Boolean).slice(0, 20) : [] }
      : null;
  }).filter(Boolean));
  put('meds', list(raw.meds).filter((m) => typeof m === 'string' && /^[\w-]{1,40}$/.test(m)));
  return day;
}

// How to make a dish. Without both amounts and steps it is not worth opening.
function cleanRecipe(raw) {
  raw = object(raw);
  const lines = (v, length, most) => list(v).map((w) => text(w, length)).filter(Boolean).slice(0, most);
  const items = lines(raw.items, 200, 40);
  const steps = lines(raw.steps, 600, 30);
  return items.length && steps.length ? { serves: num(raw.serves, 1, 50), minutes: num(raw.minutes, 1, 1440), items, steps } : null;
}
// Dishes by meal, from the daily plan or its larger set.
function cleanDishes(raw, limit) {
  const meals = {};
  for (const type of MEAL_TYPES) {
    const dishes = list(object(raw)[type]).map((x) => {
      x = object(x);
      const name = text(x.name, 300);
      const ingredients = list(x.ingredients).map((w) => text(w, 60)).filter(Boolean).slice(0, 30);
      const recipe = cleanRecipe(x.recipe);
      return name ? { name, calories: num(x.calories, 1, 5000), protein: num(x.protein, 0, 400), ...(ingredients.length && { ingredients }), ...(recipe && { recipe }) } : null;
    }).filter(Boolean).slice(0, limit);
    if (dishes.length) meals[type] = dishes;
  }
  return meals;
}
// The dishes offered by the daily plan for one date.
export function cleanMenu(raw) {
  raw = object(raw);
  if (!isDateKey(raw.date)) return null;
  const meals = cleanDishes(raw.meals, 12);
  return Object.keys(meals).length ? { date: raw.date, meals, ...(raw.pasted === true && { pasted: true }) } : null;
}
// The larger set that Shuffle draws from. It has no date.
export const cleanMore = (raw) => cleanDishes(object(raw).meals, 80);

export const dishRisks = (avoid, dish) => avoidMatches(avoid, [dish.name, ...(dish.ingredients || []), ...(dish.recipe?.items || [])].join(', '));

function cleanShuffle(raw) {
  raw = object(raw);
  if (!isDateKey(raw.date)) return null;
  const names = (o) => Object.fromEntries(MEAL_TYPES.map((t) => [t, list(object(o)[t]).map((n) => text(n, 300)).filter(Boolean).slice(0, 100)]).filter(([, l]) => l.length));
  return { date: raw.date, shown: names(raw.shown), seen: names(raw.seen) };
}

const plannedFor = (state, key, type) => (state.menu?.date === key ? state.menu.meals[type] || [] : []);
// The plan's dishes for that day, or the ones Shuffle put in their place.
function offered(state, key, type) {
  const planned = plannedFor(state, key, type);
  const names = state.shuffle?.date === key ? state.shuffle.shown[type] : null;
  if (!names) return planned;
  const all = [...planned, ...(state.more[type] || [])];
  const shown = names.map((n) => all.find((x) => x.name === n)).filter(Boolean);
  return shown.length ? shown : planned;
}

// What she can tick for a meal: the offered dishes, then up to 3 she eats often.
export function mealChoices(state, key, type) {
  const dishes = offered(state, key, type);
  const have = new Set(dishes.map((x) => x.name.toLowerCase()));
  const usual = recentMeals(state, type, 12)
    .filter((w) => !have.has(w.toLowerCase()))
    .map((name) => ({ calories: null, protein: null, ...(state.more[type] || []).find((x) => x.name === name), name, usual: true }))
    .filter((x) => !dishRisks(state.avoid, x).length).slice(0, 3);
  return [...dishes, ...usual];
}

// Dishes Shuffle could bring in: not on show now, and without her foods to avoid.
export function shuffleOptions(state, key, type) {
  const taken = new Set(mealChoices(state, key, type).map((x) => x.name.toLowerCase()));
  return [...plannedFor(state, key, type), ...(state.more[type] || [])].filter((x) => {
    const name = x.name.toLowerCase();
    if (taken.has(name) || dishRisks(state.avoid, x).length) return false;
    return taken.add(name);
  });
}

// Swaps the dishes she has not ticked for others, going through the whole set before repeating.
export function shuffleMeal(state, key, type, random = Math.random) {
  const options = shuffleOptions(state, key, type);
  if (!options.length) return false;
  if (state.shuffle?.date !== key) state.shuffle = { date: key, shown: {}, seen: {} };
  const now = offered(state, key, type);
  const ticked = new Set((state.days[key]?.meals || []).filter((m) => m.type === type).map((m) => m.what));
  const seen = new Set([...(state.shuffle.seen[type] || []), ...now.map((x) => x.name)]);
  const order = options.map((x) => ({ x, old: seen.has(x.name), r: random() })).sort((a, b) => a.old - b.old || a.r - b.r).map((o) => o.x);
  const started = order.some((x) => seen.has(x.name)) && order.filter((x) => !seen.has(x.name)).length < now.filter((x) => !ticked.has(x.name)).length;
  const next = now.map((x) => (ticked.has(x.name) ? x : order.shift() || x));
  // With everything ticked there is nothing to swap, so add one more to look at.
  if (next.every((x, i) => x === now[i])) next.push(order.shift());
  state.shuffle.shown[type] = next.map((x) => x.name);
  state.shuffle.seen[type] = started ? next.map((x) => x.name) : [...new Set([...seen, ...next.map((x) => x.name)])];
  return true;
}

// Ticking a dish logs it. Unticking takes that one entry back.
export function toggleMeal(day, type, dish, on) {
  day.meals = (day.meals || []).filter((m) => !(m.type === type && m.what === dish.name));
  if (on) day.meals.push({ id: newId(), type, what: dish.name, tags: dish.protein >= 20 ? ['Protein'] : [], calories: dish.calories, protein: dish.protein });
}

export function emptyState() {
  return { version: 1, name: '', goals: { ...DEFAULT_GOALS }, meds: [], days: {}, lastBackup: null, welcomed: false, avoid: [], planLink: '', checkins: [], pace: 0, stepsChosen: false, oura: false, menu: null, more: {}, shuffle: null, useSafari: false };
}

export function cleanState(raw) {
  raw = object(raw);
  const s = emptyState();
  s.name = text(raw.name, 40);
  for (const k of Object.keys(DEFAULT_GOALS)) {
    const v = num(object(raw.goals)[k], ...GOAL_LIMITS[k], k === 'sleep' ? 1 : 0);
    if (v !== null) s.goals[k] = v;
  }
  s.meds = list(raw.meds).map((m) => {
    m = object(m);
    const name = text(m.name, 80);
    return name
      ? { id: id(m.id), name, from: isDateKey(m.from) ? m.from : '2000-01-01', until: isDateKey(m.until) ? m.until : null }
      : null;
  }).filter(Boolean);
  for (const [k, v] of Object.entries(object(raw.days))) {
    if (!isDateKey(k)) continue;
    const day = cleanDay(v);
    if (Object.keys(day).length) s.days[k] = day;
  }
  s.lastBackup = isDateKey(raw.lastBackup) ? raw.lastBackup : null;
  s.welcomed = raw.welcomed === true;
  s.avoid = [...new Set(list(raw.avoid).map((a) => text(a, 60)).filter(Boolean))];
  s.planLink = isPlanLink(raw.planLink) ? raw.planLink : '';
  s.pace = PACES.includes(raw.pace) ? raw.pace : 0;
  s.oura = raw.oura === true;
  s.useSafari = raw.useSafari === true;
  s.menu = cleanMenu(raw.menu);
  s.more = cleanMore({ meals: raw.more });
  s.shuffle = cleanShuffle(raw.shuffle);
  s.stepsChosen = raw.stepsChosen === true;
  s.checkins = list(raw.checkins).map((c) => {
    c = object(c);
    return isDateKey(c.date) ? { date: c.date, feel: pick(c.feel, Object.keys(FEELS)), change: text(c.change, 500) } : null;
  }).filter(Boolean);
  return s;
}

// A backup file must look like one before it may replace what is on the device.
export function readBackup(textContent) {
  let raw;
  try { raw = JSON.parse(textContent); } catch { return null; }
  if (!raw || raw.app !== 'daybook' || typeof raw.data !== 'object' || !raw.data || typeof raw.data.days !== 'object') return null;
  return cleanState(raw.data);
}

// ---------- reading the diary ----------

export function medsOn(state, key) {
  return state.meds.filter((m) => m.from <= key && (!m.until || key < m.until));
}

// Above 180 or above 120 is the American Heart Association's "severe" range.
export function isVeryHigh(bp) {
  return bp.sys > 180 || bp.dia > 120;
}

export function average(values) {
  const v = values.filter((x) => x !== null && x !== undefined);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
}

export function dayValue(state, key, metric) {
  const d = state.days[key] || {};
  switch (metric) {
    case 'sleep': { const m = sleepMinutes(d.sleep); return m === null ? null : m / 60; }
    case 'exercise': return d.exercise ? d.exercise.reduce((a, x) => a + x.minutes, 0) : null;
    case 'sys': return d.bp ? average(d.bp.map((b) => b.sys)) : null;
    case 'dia': return d.bp ? average(d.bp.map((b) => b.dia)) : null;
    case 'pulse': return d.bp ? average(d.bp.map((b) => b.pulse)) : null;
    default: return d[metric] ?? null;
  }
}

export function weekProgress(state, key) {
  const days = weekOf(key);
  return {
    miles: days.reduce((a, k) => a + (state.days[k]?.exercise || []).reduce((b, x) => b + (x.miles || 0), 0), 0),
    minutes: days.reduce((a, k) => a + (dayValue(state, k, 'exercise') || 0), 0),
    strengthDays: days.filter((k) => (state.days[k]?.exercise || []).some((x) => x.kind === 'Strength')).length,
  };
}

export function summarize(state, keys) {
  const avg = (m) => average(keys.map((k) => dayValue(state, k, m)));
  const count = (m) => keys.filter((k) => dayValue(state, k, m) !== null).length;
  const readings = keys.flatMap((k) => (state.days[k]?.bp || []).map((b) => ({ ...b, date: k })));
  const weights = keys.filter((k) => state.days[k]?.weight).map((k) => ({ date: k, value: state.days[k].weight }));
  const symptoms = {};
  for (const k of keys) for (const s of state.days[k]?.symptoms || []) symptoms[s] = (symptoms[s] || 0) + 1;
  const meds = state.meds.map((m) => {
    const due = keys.filter((k) => m.from <= k && (!m.until || k < m.until));
    return { name: m.name, due: due.length, taken: due.filter((k) => state.days[k]?.meds?.includes(m.id)).length };
  }).filter((m) => m.due);
  return {
    daysLogged: keys.filter((k) => state.days[k]).length,
    avg: Object.fromEntries(['sleep', 'steps', 'water', 'mood', 'energy', 'stress', 'glucose', 'breaks'].map((m) => [m, avg(m)])),
    count: Object.fromEntries(['sleep', 'steps', 'water', 'mood', 'energy', 'stress', 'glucose', 'breaks'].map((m) => [m, count(m)])),
    exerciseMinutes: keys.reduce((a, k) => a + (dayValue(state, k, 'exercise') || 0), 0),
    exerciseDays: count('exercise'),
    readings,
    bp: { sys: average(readings.map((r) => r.sys)), dia: average(readings.map((r) => r.dia)), pulse: average(readings.map((r) => r.pulse)) },
    weights,
    symptoms: Object.entries(symptoms).sort((a, b) => b[1] - a[1]),
    meds,
    notes: keys.filter((k) => state.days[k]?.note).map((k) => ({ date: k, text: state.days[k].note })),
  };
}

export function recentMeals(state, type, limit = 5) {
  const seen = new Set();
  for (const k of Object.keys(state.days).sort().reverse()) {
    for (const m of state.days[k].meals || []) {
      if (m.type === type) seen.add(m.what);
      if (seen.size >= limit) return [...seen];
    }
  }
  return [...seen];
}

export const isPlanLink = (v) => typeof v === 'string' && v.length < 400 && /^https:\/\/docs\.google\.com\/document\/[\w\-./?=&#]+$/.test(v);

// ---------- foods to avoid ----------

// Other names and common foods for frequent allergens. A reminder to check, never a guarantee.
const FOOD_WORDS = {
  sesame: ['tahini', 'hummus', 'halva', 'halvah', 'benne', 'gomasio', 'furikake', 'zaatar', "za'atar", 'baba ganoush', 'everything bagel', 'dukkah'],
  peanut: ['satay', 'pad thai', 'groundnut'],
  nut: ['almond', 'cashew', 'walnut', 'pecan', 'pistachio', 'hazelnut', 'macadamia', 'pesto', 'marzipan', 'praline'],
  milk: ['cheese', 'butter', 'cream', 'yogurt', 'custard', 'whey'],
  egg: ['omelet', 'omelette', 'quiche', 'mayonnaise', 'mayo', 'frittata', 'meringue'],
  wheat: ['bread', 'pasta', 'toast', 'bagel', 'cracker', 'flour', 'couscous', 'noodle'],
  soy: ['tofu', 'edamame', 'tempeh', 'miso', 'tamari'],
  shellfish: ['shrimp', 'prawn', 'crab', 'lobster', 'scampi'],
  fish: ['salmon', 'tuna', 'cod', 'tilapia', 'anchovy', 'sardine', 'halibut', 'trout'],
};
const ALSO = { dairy: 'milk', lactose: 'milk', gluten: 'wheat', soya: 'soy' };
const singular = (w) => w.toLowerCase().trim().replace(/\s+(seeds?|oil|products?)$/, '').replace(/^tree\s+/, '').replace(/s$/, '');

// Returns the foods on her list that a meal may contain.
export function avoidMatches(avoid, meal) {
  const words = ` ${meal.toLowerCase().replace(/[’]/g, "'").replace(/[^\p{L}\p{N}']+/gu, ' ')} `;
  const found = (w) => [w, `${w}s`, `${w}es`].some((x) => words.includes(` ${x} `));
  return avoid.filter((a) => {
    const base = singular(a);
    return [a.toLowerCase(), base, ...(FOOD_WORDS[ALSO[base] || base] || [])].some(found);
  });
}

// ---------- learning from her entries (all on the device) ----------

const median = (v) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)];

// What she usually does, used to fill in the forms ahead of her.
export function habits(state, today) {
  const kinds = {};
  const beds = [], wakes = [];
  const mins = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
  for (const k of lastDays(today, 60)) {
    const d = state.days[k];
    for (const x of d?.exercise || []) (kinds[x.kind] ||= []).push(x.minutes);
    if (d?.sleep) { beds.push((mins(d.sleep.bed) + 720) % 1440); wakes.push(mins(d.sleep.wake)); } // shifted so midnight is not an edge
  }
  const time = (m) => { const r = Math.round(m / 5) * 5 % 1440; return `${String(Math.floor(r / 60)).padStart(2, '0')}:${String(r % 60).padStart(2, '0')}`; };
  return {
    kinds: [...EXERCISE_KINDS].sort((a, b) => (kinds[b]?.length || 0) - (kinds[a]?.length || 0)),
    minutes: Object.fromEntries(Object.entries(kinds).map(([k, v]) => [k, median(v.slice(-7))])),
    bed: beds.length >= 3 ? time((median(beds.slice(-14)) + 720) % 1440) : '22:30',
    wake: wakes.length >= 3 ? time(median(wakes.slice(-14))) : '06:00',
  };
}

// Named walks and workouts she has logged before, newest first, to log again in one tap.
export function favorites(state, limit = 4) {
  const seen = new Map();
  for (const k of Object.keys(state.days).sort().reverse()) {
    for (const x of state.days[k].exercise || []) {
      const key = `${x.kind}|${x.note.toLowerCase()}`;
      if ((x.note || x.lifts.length) && !seen.has(key)) seen.set(key, x);
      if (seen.size >= limit) return [...seen.values()];
    }
  }
  return [...seen.values()];
}

// Patterns are only mentioned with at least 5 days on each side and a clear difference.
export function insights(state, today) {
  const keys = lastDays(today, 60).filter((k) => state.days[k]);
  const out = [];
  const compare = (split, value) => {
    const yes = [], no = [];
    for (const k of keys) {
      const side = split(k), v = value(k);
      if (side === null || v === null || v === undefined) continue;
      (side ? yes : no).push(v);
    }
    return yes.length >= 5 && no.length >= 5 ? average(yes) - average(no) : 0;
  };
  const moved = (k) => (state.days[k]?.exercise ? true : state.days[k] ? false : null);
  const get = (m) => (k) => dayValue(state, k, m);
  const restful = (k) => { const h = dayValue(state, k, 'sleep'); return h === null ? null : h >= state.goals.sleep; };

  if (compare(moved, get('mood')) >= 0.4) out.push('Your mood tends to be better on days you exercise.');
  if (compare(moved, get('stress')) <= -0.4) out.push('Your stress tends to be lower on days you exercise.');
  const extra = compare((k) => moved(addDays(k, -1)), get('sleep')) * 60;
  if (extra >= 20) out.push(`You tend to sleep about ${Math.round(extra / 5) * 5} minutes longer the night after you exercise.`);
  if (compare(restful, get('mood')) >= 0.4) out.push(`Your mood tends to be better after ${state.goals.sleep} or more hours of sleep.`);
  if (compare(restful, get('energy')) >= 0.4) out.push(`You tend to have more energy after ${state.goals.sleep} or more hours of sleep.`);

  const active = keys.filter(moved);
  if (active.length >= 8) {
    const byDay = Array(7).fill(0);
    for (const k of active) byDay[parseKey(k).getDay()]++;
    const top = Math.max(...byDay);
    if (top >= 3 && byDay.filter((n) => n === top).length === 1) {
      const name = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][byDay.indexOf(top)];
      out.push(`${name} is the day you exercise most often.`);
    }
  }
  return out;
}

// A steps goal that fits what she really does, or null when the current one fits.
export function suggestSteps(state, today) {
  const steps = lastDays(today, 15).slice(0, -1).map((k) => dayValue(state, k, 'steps')).filter((v) => v !== null);
  if (steps.length < 7) return null;
  const avg = average(steps), goal = state.goals.steps;
  const round = (n) => Math.max(1000, Math.min(15000, Math.round(n / 250) * 250));
  if (avg >= goal * 1.05 && round(avg * 1.1) > goal) return round(avg * 1.1);
  if (!state.stepsChosen && avg < goal * 0.65 && round(avg * 1.15) < goal) return round(avg * 1.15);
  return null;
}

// Once a week, after her first week of entries.
export function checkinDue(state, today) {
  const first = Object.keys(state.days).sort()[0];
  const last = state.checkins.at(-1)?.date;
  return Boolean(first) && (last || first) <= addDays(today, -7);
}
export function goalAfterCheckin(goal, feel) {
  const factor = { hard: 0.9, hurt: 0.9, more: 1.1 }[feel];
  if (!factor) return goal;
  const next = Math.round((goal * factor) / 5) * 5;
  return factor > 1 ? Math.max(goal, Math.min(450, Math.max(goal + 5, next))) : Math.min(goal, Math.max(30, next));
}

export function weekText(state, today) {
  const keys = lastDays(today, 7);
  const r = summarize(state, keys);
  const kinds = {};
  for (const k of keys) for (const x of state.days[k]?.exercise || []) kinds[x.kind] = (kinds[x.kind] || 0) + x.minutes;
  const meals = [...new Set(keys.flatMap((k) => (state.days[k]?.meals || []).map((m) => `${m.what} (${m.type.toLowerCase()})`)))];
  const lifts = [...new Set(keys.flatMap((k) => (state.days[k]?.exercise || []).flatMap((x) => x.lifts.map(liftText))))];
  const trend = weightTrend(state, today);
  const check = state.checkins.at(-1);
  const recent = check && check.date > addDays(today, -7) ? check : null;
  return [
    `My week from Daybook (${keys[0]} to ${today})`,
    `Exercise: ${Object.entries(kinds).map(([k, v]) => `${k} ${v} min`).join(', ') || 'none logged'}. Weekly goal: ${state.goals.exercise} min`,
    r.avg.steps !== null && `Steps: ${Math.round(r.avg.steps).toLocaleString('en-US')} a day on average`,
    r.avg.sleep !== null && `Sleep: ${r.avg.sleep.toFixed(1)} hours a night on average`,
    meals.length && `Meals: ${meals.join('; ')}`,
    state.avoid.length && `Foods I avoid: ${state.avoid.join(', ')}`,
    lifts.length && `Strength moves: ${lifts.join('; ')}`,
    state.pace && `Weight goal: lose ${state.pace} lb a week`,
    trend !== null && `Weight trend: ${trend <= 0 ? 'down' : 'up'} ${Math.abs(trend).toFixed(1)} lb a week over the last month`,
    recent?.feel && `How exercise felt: ${FEELS[recent.feel]}`,
    recent?.change && `I would like changed: ${recent.change}`,
  ].filter(Boolean).join('\n');
}

// ---------- strength ----------

export const liftText = (l) => `${l.name} ${l.sets} × ${l.reps}${l.lb ? ` at ${l.lb} lb` : ''}`;

// The most recent entry for each move she has logged, newest first.
export function lastLifts(state) {
  const seen = new Map();
  for (const k of Object.keys(state.days).sort().reverse()) {
    for (const x of [...(state.days[k].exercise || [])].reverse()) {
      for (const l of x.lifts) if (!seen.has(l.name.toLowerCase())) seen.set(l.name.toLowerCase(), l);
    }
  }
  return [...seen.values()];
}
// Muscle grows when the work grows: 12 or more reps in every set means it is time for a little more.
export const readyForMore = (l) => l.reps >= 12;

// ---------- weight ----------

// Pounds a week over the last 4 weeks (a fitted line, so one heavy morning does not matter).
// Null until there are 4 weigh-ins at least 10 days apart.
export function weightTrend(state, today) {
  const pts = lastDays(today, 28).map((k, i) => [i, dayValue(state, k, 'weight')]).filter((p) => p[1] !== null);
  if (pts.length < 4 || pts.at(-1)[0] - pts[0][0] < 10) return null;
  const mx = average(pts.map((p) => p[0])), my = average(pts.map((p) => p[1]));
  const slope = pts.reduce((a, [x, y]) => a + (x - mx) * (y - my), 0) / pts.reduce((a, [x]) => a + (x - mx) ** 2, 0);
  return Math.round(slope * 70) / 10;
}

// Rough effort levels (METs) for each kind of exercise. One is what the body burns at rest.
const METS = { Walk: 3.5, Strength: 3.5, 'Stretching or yoga': 2.5, Balance: 2.5, Bike: 6, Swim: 6, Dance: 5, Class: 5, 'Yard work': 4, Other: 3.5 };

// Calories above resting, as an estimate. Walks with miles use distance, which is more accurate than time.
export function exerciseCalories(x, lb) {
  const kg = lb * 0.4536;
  if (x.kind === 'Walk' && x.miles) return 0.8 * kg * x.miles;
  const met = METS[x.kind] * { Easy: 0.8, Medium: 1, Hard: 1.3 }[x.effort];
  return (met - 1) * kg * (x.minutes / 60);
}

// How this week's exercise and eating share the weekly calorie gap. Null without a goal or a weight.
export function caloriePlan(state, key) {
  const weighed = Object.keys(state.days).filter((k) => state.days[k].weight).sort();
  const at = weighed.filter((k) => k <= key).at(-1) || weighed[0];
  if (!state.pace || !at) return null;
  const goal = state.pace * CALORIES_PER_POUND;
  const burned = weekOf(key).flatMap((k) => state.days[k]?.exercise || []).reduce((a, x) => a + exerciseCalories(x, state.days[at].weight), 0);
  return { goal, burned: Math.round(burned / 10) * 10, food: Math.max(0, Math.round((goal - burned) / 7 / 10) * 10) };
}
