import {
  MEAL_TYPES, MEAL_TAGS, EXERCISE_KINDS, EFFORTS, SYMPTOMS, SCALES, GOAL_LIMITS,
  dateKey, parseKey, addDays, weekOf, lastDays, sleepMinutes, cleanBp, newId, medsOn, isVeryHigh,
  dayValue, weekProgress, summarize, recentMeals, readBackup, emptyState,
  FEELS, cleanMenu, isPlanLink, avoidMatches, habits, favorites, insights, suggestSteps, checkinDue, goalAfterCheckin, weekText,
  PACES, mealChoices, toggleMeal, shuffleOptions, shuffleMeal, dishRisks, cleanMore, liftText, lastLifts, readyForMore, weightTrend, caloriePlan,
} from './model.js';
import { parseOura, applyOura } from './oura.js';
import { parseMenu } from './menu.js';
import { PLAN_LINK, RECIPES_LINK, MENU_URL, MORE_URL } from './config.js';
import * as store from './store.js';
import { drawChart, shortDate } from './charts.js';

const $ = (sel, root = document) => root.querySelector(sel);
const main = $('#main');
const sheet = $('#sheet');
const toastBox = $('#toast');

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const plural = (n, one, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
const fmt = (n, places = 0) => (n === null || n === undefined ? 'None' : n.toLocaleString('en-US', { maximumFractionDigits: places }));
const hours = (h) => { const m = Math.round(h * 60); return m % 60 ? `${Math.floor(m / 60)} hr ${m % 60} min` : `${m / 60} hr`; };
const clock = (t) => { const [h, m] = t.split(':'); return `${h % 12 || 12}:${m} ${h < 12 ? 'AM' : 'PM'}`; };
const longDate = (k) => parseKey(k).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });

const ICONS = {
  shuffle: '<path d="M4 7h3l9 10h4M4 17h3l2.500-2.800M13.500 9.800 16 7h4M17.500 4.500 20 7l-2.500 2.500M17.500 14.500 20 17l-2.500 2.500"/>',
  today: '<path d="M5 5h14v15H5zM5 10h14M9 3v4M15 3v4"/>',
  trends: '<path d="M4 20h16M7 16v-5M12 16V6M17 16v-8"/>',
  summary: '<path d="M7 3h7l4 4v14H7zM10 12h5M10 16h5"/>',
  settings: '<path d="M4 8h9M17 8h3M4 16h3M11 16h9"/><circle cx="15" cy="8" r="2"/><circle cx="9" cy="16" r="2"/>',
  sleep: '<path d="M19 14.5A8 8 0 0 1 9.5 5 8 8 0 1 0 19 14.500z"/>',
  bp: '<path d="M12 20s-7.5-4.6-7.5-10A4 4 0 0 1 12 7.5 4 4 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z"/>',
  body: '<path d="M4 6h16v14H4zM8.5 10a5 5 0 0 1 7 0L13 12.500h-2z"/>',
  meds: '<rect x="3.5" y="8.5" width="17" height="7" rx="3.5" transform="rotate(-45 12 12)"/><path d="M9.5 9.500l5 5"/>',
  meals: '<path d="M7 3v18M4 3v5a3 3 0 0 0 6 0V3M17 21v-8M17 13c-2 0-3-2-3-5s1.5-5 3-5z"/>',
  water: '<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>',
  steps: '<path d="M3 17v-6l4 2 3-6 4 5 7 2v3zM3 20h18"/>',
  breaks: '<circle cx="12" cy="4.5" r="1.8"/><path d="M12 9v6M5 6l7 3 7-3M8 21l4-6 4 6"/>',
  exercise: '<path d="M8 12h8M5 8v8M8 6v12M16 6v12M19 8v8M3 11v2M21 11v2"/>',
  mood: '<circle cx="12" cy="12" r="8.5"/><path d="M8.5 14a4 4 0 0 0 7 0M9 9.500v.1M15 9.500v.1"/>',
  note: '<path d="M4 20l1-4L16 5l3 3L8 19zM13 8l3 3"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>',
  back: '<path d="M15 5l-7 7 7 7"/>', next: '<path d="M9 5l7 7-7 7"/>', close: '<path d="M6 6l12 12M18 6L6 18"/>',
};
const icon = (n) => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`;

const TABS = { today: 'Today', trends: 'Trends', summary: 'For doctor', settings: 'Settings' };
let tab = 'today';
let today = dateKey();
let selected = today;
let trendDays = 7;
let summaryDays = 30;
let includeNotes = false;
let installPrompt = null;
const fromPlan = new URLSearchParams(location.search).get('from') === 'plan';

const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isApple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

// ---------- toast and saving ----------

let toastTimer;
function toast(message, undo) {
  clearTimeout(toastTimer);
  toastBox.replaceChildren(Object.assign(document.createElement('span'), { textContent: message }));
  if (undo) {
    const b = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Undo' });
    b.onclick = () => { toastBox.replaceChildren(); undo(); };
    toastBox.append(b);
  }
  toastTimer = setTimeout(() => toastBox.replaceChildren(), undo ? 8000 : 3500);
}
const FULL = 'That could not be saved. This device may be out of storage.';
function saveDay(change, key = selected) {
  toastBox.replaceChildren(); // An older Undo would also take back this newer entry.
  const ok = store.updateDay(key, change);
  if (!ok) toast(FULL);
  render();
  return ok;
}
function withUndo(message, change) {
  const before = store.snapshot();
  if (!change()) return;
  toast(message, () => { store.replaceAll(before); render(); });
}

// ---------- today ----------

function row({ kind, name, value, done, open = true, right = '', below = '' }) {
  const inner = `${icon(kind)}<span><span class="row-name">${name}</span><span class="row-value muted">${value}</span></span>`;
  return `<div class="row ${done ? 'done' : ''}">
    ${open ? `<button type="button" class="row-main" data-open="${kind}" data-fid="open-${kind}">${inner}</button>` : `<div class="row-main">${inner}</div>`}
    ${right || (open ? `<button type="button" class="round" data-open="${kind}" tabindex="-1" aria-hidden="true">${icon(done && !['meals', 'exercise', 'bp'].includes(kind) ? 'next' : 'plus')}</button>` : '')}
    ${below}</div>`;
}
const stepper = (field, value, label) => `<div class="stepper">
  <button type="button" class="round" data-step="-1" data-field="${field}" data-fid="${field}-less" aria-label="One less ${label}" ${value ? '' : 'disabled'}>${icon('minus')}</button>
  <button type="button" class="round" data-step="1" data-field="${field}" data-fid="${field}-more" aria-label="One more ${label}">${icon('plus')}</button></div>`;
const items = (kind, list, line) => (list?.length
  ? `<ul class="items">${list.map((x) => `<li><button type="button" class="item" data-open="${kind}" data-id="${esc(x.id)}" data-fid="${esc(x.id)}">${line(x)}</button></li>`).join('')}</ul>` : '');

function welcomeCard() {
  const s = store.state;
  if (s.welcomed) return '';
  const install = standalone() ? '' : isApple
    ? '<p><strong>First, add Daybook to your Home Screen.</strong> In Safari, tap Share, then “Add to Home Screen,” and open it from there. The Home Screen copy keeps its own entries, so do this before you start.</p>'
    : installPrompt ? '<button type="button" class="btn" data-act="install">Add Daybook to this device</button>' : '';
  return `<section class="notice"><h2>Welcome to your Daybook</h2>
    <p>Tap anything below to log it. Fill in as much or as little as you like. What you enter stays on this device.</p>
    ${install}<div class="actions"><button type="button" class="btn main" data-act="welcomed">Got it</button><a class="btn plain" href="#settings">Set goals and medicines</a></div></section>`;
}
function backupCard() {
  const s = store.state;
  const logged = Object.keys(s.days).sort();
  const since = s.lastBackup || logged[0];
  if (!s.welcomed || logged.length < 14 || since > addDays(today, -30)) return '';
  return '<section class="notice"><h2>Time to save a backup</h2><p>Your entries live only on this device. A backup keeps them safe if it is lost or replaced.</p><div class="actions"><button type="button" class="btn main" data-act="backup">Save a backup</button></div></section>';
}

function checkinCard() {
  const s = store.state;
  if (!s.welcomed || selected !== today) return '';
  if (checkinDue(s, today)) {
    return '<section class="notice"><h2>Weekly check-in</h2><p>How is it going? Your answer adjusts your exercise goal for you.</p><div class="actions"><button type="button" class="btn main" data-act="checkin">Check in</button><button type="button" class="btn plain" data-act="skipCheckin">Not this week</button></div></section>';
  }
  return '';
}

function weightCard() {
  const s = store.state;
  if (!s.pace) return '';
  const plan = caloriePlan(s, selected);
  const trend = weightTrend(s, today);
  const amount = trend === null ? '' : `${fmt(Math.abs(trend), 1)} lb a week`;
  const status = trend === null ? 'Weigh in once or twice a week to see your trend. It takes about two weeks.'
    : trend < -2 ? `You are losing about ${amount}. That is faster than the 1 to 2 lb the CDC calls steady, so eat a little more and check with your doctor.`
      : trend <= -0.1 ? `You are losing about ${amount}.${trend <= -s.pace * 0.8 ? ' Right on track.' : ''}`
        : trend < 0.1 ? 'Your weight is holding steady.' : `Your weight is up about ${amount}. Building muscle and water can both do that.`;
  return `<section class="notice"><h2>Lose ${s.pace} lb a week</h2><p>${status}</p>
    ${plan ? `<p>Exercise ${weekOf(selected).includes(today) ? 'this week' : 'that week'} burned about <strong>${fmt(plan.burned)}</strong> of ${fmt(plan.goal)} calories. ${plan.food ? `Eating about <strong>${fmt(plan.food)}</strong> fewer a day over the week covers the rest.` : 'That covers the week without eating less.'}</p><p class="muted">These are estimates. Your weight trend is the better guide.</p>` : '<p>Log your weight once to see how exercise and food add up.</p>'}</section>`;
}
const again = () => {
  const list = selected <= today ? favorites(store.state) : [];
  return list.length ? `<div class="items"><p class="muted">Log again in one tap</p><div class="chips">${list.map((x, i) => `<button type="button" class="chip" data-again="${i}" data-fid="again-${i}">${esc(x.note || x.kind)}, ${x.miles ? `${fmt(x.miles, 2)} mi` : `${x.minutes} min`}</button>`).join('')}</div></div>` : '';
};

function safariCard() {
  if (!isApple || standalone() || store.state.useSafari || (!store.state.welcomed && !fromPlan)) return '';
  return `<section class="notice"><h2>Open Daybook from your Home Screen</h2><p>You are in Safari. If Daybook is on your Home Screen, open it there, because your entries are saved in that copy and not in this one.</p>
    <div><button type="button" class="btn" data-act="useSafari">I use it in Safari</button></div></section>`;
}
const total = (list, k) => list.reduce((a, m) => a + (m[k] || 0), 0);
const facts = (m) => [m.calories && `${fmt(m.calories)} calories`, m.protein && `${m.protein}\u00a0g protein`].filter(Boolean).join(' · ');
const pickOpen = {};
function mealPicks(d) {
  const s = store.state;
  const hour = new Date().getHours();
  const next = hour < 10 ? 'Breakfast' : hour < 15 ? 'Lunch' : 'Dinner';
  const groups = MEAL_TYPES.map((type) => [type, mealChoices(s, selected, type)]).filter(([, list]) => list.length);
  if (selected !== today && s.menu?.date !== selected) return '';
  return `<div class="items picks">${groups.map(([type, list]) => `<details data-group="${type}" ${pickOpen[type] ?? type === next ? 'open' : ''}><summary>${type} choices</summary><div class="stack">${list.map((x, i) => {
    const risky = dishRisks(s.avoid, x);
    return `<div class="dish"><label class="check"><input type="checkbox" data-pick="${type}" data-index="${i}" data-fid="pick-${type}-${i}" ${d.meals?.some((m) => m.type === type && m.what === x.name) ? 'checked' : ''}><span>${esc(x.name)}<small>${x.usual ? 'You had this before' : facts(x)}</small>${x.ingredients && !x.recipe ? `<small>Made with ${esc(x.ingredients.join(', '))}</small>` : ''}${risky.length ? `<small class="error">May contain ${esc(risky.join(' and '))}</small>` : ''}</span></label>${x.recipe ? `<button type="button" class="btn" data-recipe="${type}" data-index="${i}" data-fid="recipe-${type}-${i}" aria-label="Recipe for ${esc(x.name)}">Recipe</button>` : ''}</div>`;
  }).join('')}${selected === today && shuffleOptions(s, selected, type).length ? `<button type="button" class="btn" data-shuffle="${type}" data-fid="shuffle-${type}" aria-label="Shuffle ${type.toLowerCase()} choices">${icon('shuffle')}Shuffle</button>` : ''}
    ${selected === today && s.shuffle?.date === today && s.shuffle.shown[type] && list.some((x) => !x.usual && !x.recipe) ? `<p class="muted">For the steps, open <a href="${esc(s.planLink || RECIPES_LINK)}" target="_blank" rel="noopener">your plan</a> at the “More recipes” tab.</p>` : ''}</div></details>`).join('')}
    ${selected === today ? `<div><button type="button" class="btn" data-act="menuPaste" data-fid="menu">Paste today’s menu</button></div>` : ''}</div>`;
}

function viewToday() {
  const s = store.state;
  const d = s.days[selected] || {};
  const g = s.goals;
  const week = weekOf(selected);
  const slept = sleepMinutes(d.sleep);
  const meds = medsOn(s, selected);
  const p = weekProgress(s, selected);
  const thisWeek = week.includes(today);
  const hour = new Date().getHours();
  const hello = `Good ${hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening'}${s.name ? `, ${esc(s.name)}` : ''}`;
  const body = [d.weight && `${fmt(d.weight, 1)} lb`, d.glucose && `${d.glucose} mg/dL`, d.symptoms?.map((x) => x.toLowerCase()).join(', ')].filter(Boolean).join(' · ');
  const feel = ['mood', 'energy', 'stress'].filter((k) => d[k]).map((k) => `${k[0].toUpperCase() + k.slice(1)}: ${SCALES[k][d[k] - 1].toLowerCase()}`).join(' · ');

  return `<div class="today">
    <header><p class="muted">${selected === today ? hello : selected === addDays(today, -1) ? 'Yesterday' : 'Looking back'}</p><h1>${longDate(selected)}</h1></header>
    ${selected === today ? `<a class="btn main plan" href="${esc(s.planLink || PLAN_LINK)}" target="_blank" rel="noopener">Open today’s workout and meal plan</a>` : ''}
    <div class="side">
      <section aria-label="Choose a day">
        <div class="week-row"><button type="button" class="round" data-week="-7" data-fid="wk-back" aria-label="Week before">${icon('back')}</button>
          ${selected === today ? `<span class="muted">${shortDate(week[0])} to ${shortDate(week[6])}</span>` : '<button type="button" class="btn" data-day="today">Go to today</button>'}
          <button type="button" class="round" data-week="7" data-fid="wk-next" aria-label="Week after" ${thisWeek ? 'disabled' : ''}>${icon('next')}</button></div>
        <div class="week">${week.map((k) => `<button type="button" data-day="${k}" data-fid="day-${k}" class="${s.days[k] ? 'logged' : ''}" aria-pressed="${k === selected}" aria-label="${longDate(k)}${s.days[k] ? ', has entries' : ''}" ${k > today ? 'disabled' : ''}>${parseKey(k).toLocaleDateString('en-US', { weekday: 'short' })}<b>${parseKey(k).getDate()}</b></button>`).join('')}</div>
      </section>
      <section class="goalbox"><h2>Exercise ${thisWeek ? 'this week' : 'that week'}</h2>
        <progress max="${g.exercise}" value="${Math.min(p.minutes, g.exercise)}" aria-label="Exercise minutes"></progress>
        <p><span><strong>${fmt(p.minutes)}</strong> of ${fmt(g.exercise)} minutes</span><span><strong>${p.strengthDays}</strong> of ${plural(g.strength, 'strength day')}</span>${p.miles ? `<span><strong>${fmt(p.miles, 1)}</strong> miles</span>` : ''}</p></section>
      ${weightCard()}
    </div>
    ${safariCard()}
    ${welcomeCard() || checkinCard() || backupCard()}
    ${s.oura && selected === today ? `<section class="notice"><h2>Sleep and steps from Oura</h2>${ouraButtons}</section>` : ''}
    <section class="part"><h2>Morning</h2>
      ${row({ kind: 'sleep', name: 'Sleep', done: slept, value: slept ? `${hours(slept / 60)}${d.sleep.quality ? ` · ${SCALES.quality[d.sleep.quality - 1].toLowerCase()}` : ''}` : 'How did you sleep last night?' })}
      ${meds.length ? row({
    kind: 'meds', name: 'Medicines', open: false, done: meds.every((m) => d.meds?.includes(m.id)),
    value: `${meds.filter((m) => d.meds?.includes(m.id)).length} of ${meds.length} taken`,
    below: `<div class="items">${meds.map((m) => `<label class="check"><input type="checkbox" data-med="${esc(m.id)}" data-fid="med-${esc(m.id)}" ${d.meds?.includes(m.id) ? 'checked' : ''}><span>${esc(m.name)}</span></label>`).join('')}</div>`,
  }) : ''}
      ${row({ kind: 'bp', name: 'Blood pressure', done: d.bp, value: d.bp ? plural(d.bp.length, 'reading') : 'Add a reading', below: items('bp', d.bp, (b) => `${b.sys}/${b.dia}${isVeryHigh(b) ? ' <strong class="error">Very high</strong>' : ''}<small>${[b.time && clock(b.time), b.pulse && `pulse ${b.pulse}`].filter(Boolean).join(' · ')}</small>`) })}
      ${row({ kind: 'body', name: 'Weight and symptoms', done: body, value: body || 'Weight, blood sugar, aches' })}
    </section>
    <section class="part"><h2>During the day</h2>
      ${row({ kind: 'meals', name: 'Meals', done: d.meals, value: d.meals ? [plural(d.meals.length, 'meal'), facts({ calories: total(d.meals, 'calories'), protein: total(d.meals, 'protein') })].filter(Boolean).join(' · ') : 'What did you eat?', below: items('meals', d.meals && [...d.meals].sort((a, b) => MEAL_TYPES.indexOf(a.type) - MEAL_TYPES.indexOf(b.type)), (m) => `${esc(m.what)}<small>${[m.type, ...(m.calories ? [facts(m)] : m.tags.map((t) => t.toLowerCase()))].join(' · ')}</small>`) + mealPicks(d) })}
      ${row({ kind: 'water', name: 'Water', open: false, done: d.water >= g.water, value: `${d.water || 0} of ${plural(g.water, 'glass', 'glasses')}`, right: stepper('water', d.water, 'glass of water') })}
      ${row({ kind: 'steps', name: 'Steps', done: d.steps !== undefined, value: d.steps !== undefined ? `${fmt(d.steps)} of ${fmt(g.steps)}` : 'Copy from your phone or watch' })}
      ${row({ kind: 'breaks', name: 'Movement breaks', open: false, done: d.breaks, value: d.breaks ? `Got up and moved ${plural(d.breaks, 'time')}` : 'Stood, stretched, walked the halls', right: stepper('breaks', d.breaks, 'movement break') })}
    </section>
    <section class="part"><h2>Evening</h2>
      ${row({ kind: 'exercise', name: 'Exercise', done: d.exercise, value: d.exercise ? plural(dayValue(s, selected, 'exercise'), 'minute') : 'Add a walk or workout', below: items('exercise', d.exercise, (x) => `${x.kind}, ${x.minutes} min<small>${[x.miles && `${fmt(x.miles, 2)} mi`, x.effort, esc(x.note), ...x.lifts.map((l) => esc(liftText(l)))].filter(Boolean).join(' · ')}</small>`) + again() })}
      ${row({ kind: 'mood', name: 'How you feel', done: feel, value: feel || 'Mood, energy and stress' })}
      ${row({ kind: 'note', name: 'Note', done: d.note, value: d.note ? esc(d.note) : 'Anything worth remembering' })}
    </section></div>`;
}

// ---------- entry sheets ----------

const chips = (name, options, value, type = 'radio') => `<div class="chips">${options.map((o) => `<label class="chip"><input type="${type}" name="${name}" value="${esc(o)}" ${(type === 'radio' ? o === value : value?.includes(o)) ? 'checked' : ''}><span>${esc(o)}</span></label>`).join('')}</div>`;
const scale = (name, label, value) => `<fieldset><legend>${label}</legend><div class="scale">${SCALES[name].map((o, i) => `<label class="chip"><input type="radio" name="${name}" value="${i + 1}" ${value === i + 1 ? 'checked' : ''}><span>${o}</span></label>`).join('')}</div></fieldset>`;
const field = (name, label, attrs, value = '') => `<label><span class="label">${label}</span><input name="${name}" value="${esc(value)}" autocomplete="off" ${attrs}></label>`;
const whole = 'inputmode="numeric" maxlength="6"';

// A typed number: null when empty, NaN when it is not a sensible value.
function typed(f, name, lo, hi) {
  const raw = (f.get(name) || '').replace(/[,\s]/g, '');
  if (!raw) return null;
  const n = Number(raw);
  return Number.isFinite(n) && n >= lo && n <= hi ? n : NaN;
}
const now = () => new Date().toTimeString().slice(0, 5);
const upsert = (list = [], entry) => (list.some((x) => x.id === entry.id) ? list.map((x) => (x.id === entry.id ? entry : x)) : [...list, entry]);

const liftRow = (l = {}) => `<div class="lift">${field('lift', 'Move', 'maxlength="60" list="moves"', l.name)}
  <div class="three">${field('lb', 'Pounds', 'inputmode="decimal" maxlength="6"', l.lb)}${field('sets', 'Sets', whole, l.sets || 3)}${field('reps', 'Reps', whole, l.reps || 10)}</div><p class="muted lift-hint"></p></div>`;
// Picking a move she has done before fills in last time's numbers.
function liftHint(rowEl) {
  const last = lastLifts(store.state).find((l) => l.name.toLowerCase() === $('[name=lift]', rowEl).value.trim().toLowerCase());
  $('.lift-hint', rowEl).textContent = last ? `Last time: ${last.sets} × ${last.reps}${last.lb ? ` at ${last.lb} lb` : ''}.${readyForMore(last) ? ` You are ready to try ${last.lb ? 'a little more weight' : 'a harder version'}.` : ' Add a rep or two when it feels easy.'}` : '';
  if (last) for (const k of ['lb', 'sets', 'reps']) $(`[name=${k}]`, rowEl).value = last[k] ?? '';
}
function readLifts() {
  const out = [];
  for (const r of sheet.querySelectorAll('.lift')) {
    const f = new Map(['lift', 'lb', 'sets', 'reps'].map((k) => [k, $(`[name=${k}]`, r).value]));
    const name = f.get('lift').trim();
    if (!name) continue;
    const [lb, sets, reps] = [typed(f, 'lb', 0.5, 1000), typed(f, 'sets', 1, 20), typed(f, 'reps', 1, 200)];
    if (Number.isNaN(lb) || !sets || !reps) return `Check the numbers for ${name}.`;
    out.push({ name, lb, sets, reps });
  }
  return out;
}

// Each sheet has a body, and a save that returns an error message or changes the day.
const SHEETS = {
  sleep: {
    title: 'Sleep',
    body: (d, x, h) => `<div class="pair">${field('bed', 'Went to bed', 'type="time" required', d.sleep?.bed || h.bed)}${field('wake', 'Woke up', 'type="time" required', d.sleep?.wake || h.wake)}</div>${scale('quality', 'How well did you sleep?', d.sleep?.quality)}`,
    save: (f, _, x) => {
      const sleep = { bed: f.get('bed'), wake: f.get('wake'), quality: f.get('quality') };
      if (x && x.bed === sleep.bed && x.wake === sleep.wake) sleep.asleep = x.asleep;
      return sleepMinutes(sleep) ? (d) => { d.sleep = sleep; } : 'Check the two times. They need to be different.';
    },
    clear: (d) => { delete d.sleep; }, has: (d) => d.sleep,
  },
  bp: {
    title: 'Blood pressure', list: 'bp',
    body: (d, x) => `<div class="pair">${field('sys', 'Top number', `${whole} required`, x?.sys)}${field('dia', 'Bottom number', `${whole} required`, x?.dia)}</div><div class="pair">${field('pulse', 'Pulse (optional)', whole, x?.pulse)}${field('time', 'Time', 'type="time"', x ? x.time : now())}</div>`,
    save: (f, x) => {
      const bp = cleanBp({ id: x?.id || newId(), sys: typed(f, 'sys', 50, 300), dia: typed(f, 'dia', 20, 200), pulse: typed(f, 'pulse', 25, 250), time: f.get('time') });
      if (!bp) return 'Check the two numbers. The top one should be larger, like 120 over 80.';
      if (Number.isNaN(typed(f, 'pulse', 25, 250))) return 'Check the pulse. It should be between 25 and 250.';
      return Object.assign((d) => { d.bp = upsert(d.bp, bp); }, { veryHigh: isVeryHigh(bp) && bp });
    },
  },
  body: {
    title: 'Weight and symptoms',
    body: (d) => `<div class="pair">${field('weight', 'Weight', 'inputmode="decimal" maxlength="6" placeholder="lb"', d.weight)}${field('glucose', 'Blood sugar', `${whole} placeholder="mg/dL"`, d.glucose)}</div><fieldset><legend>Anything bothering you?</legend>${chips('symptoms', SYMPTOMS, d.symptoms, 'checkbox')}</fieldset>`,
    save: (f) => {
      const weight = typed(f, 'weight', 50, 900);
      const glucose = typed(f, 'glucose', 20, 700);
      if (Number.isNaN(weight)) return 'Check the weight. It should be between 50 and 900 pounds.';
      if (Number.isNaN(glucose)) return 'Check the blood sugar. It should be between 20 and 700.';
      return (d) => { Object.assign(d, { weight, glucose, symptoms: f.getAll('symptoms') }); };
    },
    clear: (d) => { delete d.weight; delete d.glucose; delete d.symptoms; }, has: (d) => d.weight || d.glucose || d.symptoms,
  },
  meals: {
    title: 'Meal', list: 'meals',
    body: (d, x) => {
      const h = new Date().getHours();
      const type = x?.type || (h < 10 ? 'Breakfast' : h < 15 ? 'Lunch' : h < 17 ? 'Snack' : 'Dinner');
      return `<fieldset><legend>Which meal?</legend>${chips('type', MEAL_TYPES, type)}</fieldset>
        <label><span class="label">What did you have?</span><input name="what" maxlength="300" required autocomplete="off" value="${esc(x?.what)}"></label>
        <p class="error" id="avoid" role="alert"></p><div id="recent"></div>
        <fieldset><legend>Did it include</legend>${chips('tags', MEAL_TAGS, x?.tags, 'checkbox')}</fieldset>`;
    },
    ready: () => {
      const form = $('form', sheet);
      const fill = () => {
        const recent = recentMeals(store.state, new FormData(form).get('type')).filter((m) => !avoidMatches(store.state.avoid, m).length);
        $('#recent').innerHTML = recent.length ? `<p class="label">Had before</p><div class="chips">${recent.map((m) => `<button type="button" class="chip" data-recent="${esc(m)}">${esc(m)}</button>`).join('')}</div>` : '';
      };
      const check = () => {
        const hits = avoidMatches(store.state.avoid, form.elements.what.value);
        $('#avoid').textContent = hits.length ? `This may contain ${hits.join(' and ')}, which is on your list of foods to avoid.` : '';
      };
      form.addEventListener('change', (e) => e.target.name === 'type' && fill());
      form.elements.what.addEventListener('input', check);
      check();
      fill();
    },
    save: (f, x) => {
      const what = f.get('what').trim();
      return what ? (d) => { d.meals = upsert(d.meals, { id: x?.id || newId(), type: f.get('type'), what, tags: f.getAll('tags'), ...(x?.what === what && { calories: x.calories, protein: x.protein }) }); } : 'Type what you had.';
    },
  },
  steps: {
    title: 'Steps',
    body: (d) => `${field('steps', 'Steps for the day', `${whole} required`, d.steps)}<p class="muted">Your phone’s Health or Fitness app shows this number. Daybook cannot read it on its own.</p>`,
    save: (f) => {
      const steps = typed(f, 'steps', 0, 150000);
      return steps === null || Number.isNaN(steps) ? 'Type a number of steps, like 5400.' : (d) => { d.steps = steps; };
    },
    clear: (d) => { delete d.steps; }, has: (d) => d.steps !== undefined,
  },
  exercise: {
    title: 'Exercise', list: 'exercise',
    body: (d, x, h) => `<fieldset><legend>What did you do?</legend>${chips('kind', h.kinds, x?.kind || h.kinds[0])}</fieldset>
      <div>${field('minutes', 'How many minutes?', `${whole} required`, x?.minutes || h.minutes[h.kinds[0]])}<div class="chips quick">${[10, 20, 30, 45, 60].map((n) => `<button type="button" class="chip" data-minutes="${n}" aria-label="${n} minutes">${n}</button>`).join('')}</div></div>
      <fieldset><legend>How hard was it?</legend>${chips('effort', EFFORTS, x?.effort || 'Medium')}</fieldset>
      ${field('note', 'Route or details', 'maxlength="300" placeholder="Optional"', x?.note)}${field('miles', 'Miles', 'inputmode="decimal" maxlength="6" placeholder="Optional"', x?.miles)}
      <fieldset id="lifts" hidden><legend>Strength moves (optional)</legend><p class="muted">Leave the weight empty for moves like planks.</p>
        <datalist id="moves">${lastLifts(store.state).map((l) => `<option value="${esc(l.name)}"></option>`).join('')}</datalist>
        <div id="lift-rows">${(x?.lifts || []).map(liftRow).join('')}</div><button type="button" class="btn" data-act="addLift">Add a move</button></fieldset>`,
    ready: (item) => {
      const form = $('form', sheet);
      const showLifts = () => { $('#lifts').hidden = form.elements.kind.value !== 'Strength'; };
      showLifts();
      form.addEventListener('change', (e) => {
        if (e.target.name === 'kind') showLifts();
        if (e.target.name === 'lift') liftHint(e.target.closest('.lift'));
      });
      // Offer her usual length for each kind of exercise until she types her own.
      const usual = habits(store.state, today).minutes;
      const box = $('[name=minutes]', sheet);
      let own = Boolean(item);
      box.addEventListener('input', () => { own = true; });
      $('.quick', sheet).addEventListener('click', () => { own = true; });
      $('form', sheet).addEventListener('change', (e) => { if (e.target.name === 'kind' && !own) box.value = usual[e.target.value] || ''; });
    },
    save: (f, x) => {
      const minutes = typed(f, 'minutes', 1, 600);
      if (!minutes) return 'Type the minutes, from 1 to 600.';
      const miles = typed(f, 'miles', 0.1, 100);
      if (Number.isNaN(miles)) return 'Check the miles. They should be between 0.1 and 100.';
      const lifts = f.get('kind') === 'Strength' ? readLifts() : [];
      if (typeof lifts === 'string') return lifts;
      return (d) => { d.exercise = upsert(d.exercise, { id: x?.id || newId(), kind: f.get('kind'), minutes, effort: f.get('effort'), miles, note: f.get('note'), lifts }); };
    },
  },
  mood: {
    title: 'How you feel',
    body: (d) => scale('mood', 'Mood', d.mood) + scale('energy', 'Energy', d.energy) + scale('stress', 'Stress', d.stress),
    save: (f) => (['mood', 'energy', 'stress'].some((k) => f.get(k))
      ? (d) => { for (const k of ['mood', 'energy', 'stress']) d[k] = f.get(k); } : 'Pick at least one.'),
    clear: (d) => { delete d.mood; delete d.energy; delete d.stress; }, has: (d) => d.mood || d.energy || d.stress,
  },
  note: {
    title: 'Note',
    body: (d) => `<label><span class="label">Anything worth remembering</span><textarea name="note" maxlength="2000">${esc(d.note)}</textarea></label>`,
    save: (f) => (d) => { d.note = f.get('note'); },
    clear: (d) => { delete d.note; }, has: (d) => d.note,
  },
};

let open = null;
const sheetHead = (title) => `<div class="sheet-head"><h2 id="sheet-title">${title}</h2><button type="button" class="round" data-act="close" aria-label="Close">${icon('close')}</button></div>`;

function openSheet(kind, itemId) {
  const def = SHEETS[kind];
  const d = store.state.days[selected] || {};
  const item = itemId ? d[def.list]?.find((x) => x.id === itemId) : null;
  open = { kind, item, key: selected };
  const removable = item || def.has?.(d);
  sheet.innerHTML = `<form novalidate>${sheetHead(def.title)}
    ${selected === today ? '' : `<p class="muted">For ${longDate(selected)}</p>`}
    ${def.body(d, item, habits(store.state, today))}
    <div class="sheet-foot"><p class="error" role="alert"></p><button class="btn main">Save</button>${removable ? '<button type="button" class="btn plain" data-act="remove">Remove this entry</button>' : ''}</div></form>`;
  sheet.showModal();
  sheet.scrollTop = 0;
  def.ready?.(item);
}

function showVeryHigh(bp) {
  sheet.innerHTML = `<form>${sheetHead('Please check this reading')}<div class="alert" role="alert"><strong>${bp.sys}/${bp.dia} is very high</strong>
    <p><b>Call 911 now</b> if you have chest pain, shortness of breath, back pain, numbness, weakness, a change in vision or trouble speaking.</p>
    <p>If you feel fine, sit quietly and take it again. If it is still above 180 on top or 120 on the bottom, call your doctor right away.</p></div>
    <div class="actions"><a class="btn danger" href="tel:911">Call 911</a><button type="button" class="btn main" data-act="close">I understand</button></div></form>`;
  if (!sheet.open) sheet.showModal();
}

sheet.addEventListener('submit', (e) => {
  e.preventDefault();
  if (e.target.id === 'checkin') return saveCheckin(new FormData(e.target));
  if (e.target.id === 'paste') {
    const text = new FormData(e.target).get('text');
    const menu = e.target.dataset.kind === 'menu';
    if (menu ? importMenu(text) : importOura(text)) sheet.close();
    else $('.error', sheet).textContent = menu ? 'No dishes were found. Copy the list with its Breakfast, Lunch and Dinner titles.' : 'No Oura sleep or steps were found in that text.';
    return;
  }
  if (!open) return;
  const result = SHEETS[open.kind].save(new FormData(e.target), open.item, store.state.days[open.key]?.sleep);
  if (typeof result === 'string') { $('.error', sheet).textContent = result; return; }
  if (!saveDay(result, open.key)) { $('.error', sheet).textContent = FULL; return; }
  open = null;
  if (result.veryHigh) return showVeryHigh(result.veryHigh);
  sheet.close();
  toast('Saved');
});
sheet.addEventListener('close', () => { open = null; sheet.replaceChildren(); });
sheet.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.act === 'close') sheet.close();
  if (b.dataset.minutes) sheet.querySelector('[name=minutes]').value = b.dataset.minutes;
  if (b.dataset.act === 'addLift') { $('#lift-rows').insertAdjacentHTML('beforeend', liftRow()); $('.lift:last-child [name=lift]', sheet).focus(); }
  if (b.dataset.recent) {
    const box = sheet.querySelector('[name=what]');
    box.value = b.dataset.recent;
    box.dispatchEvent(new Event('input'));
  }
  if (b.dataset.act === 'remove') {
    const { kind, item, key } = open;
    const def = SHEETS[kind];
    sheet.close();
    withUndo('Removed', () => saveDay(item ? (d) => { d[def.list] = d[def.list].filter((x) => x.id !== item.id); } : def.clear, key));
  }
});

// ---------- weekly check-in ----------

function openCheckin() {
  const s = store.state;
  const r = summarize(s, lastDays(today, 7));
  sheet.innerHTML = `<form id="checkin">${sheetHead('Weekly check-in')}
    <p>In the last 7 days you exercised for <strong>${plural(r.exerciseMinutes, 'minute')}</strong>${r.avg.sleep !== null ? ` and slept about <strong>${hours(r.avg.sleep)}</strong> a night` : ''}.</p>
    <fieldset><legend>How did your exercise feel?</legend><div class="chips">${Object.entries(FEELS).map(([k, v]) => `<label class="chip"><input type="radio" name="feel" value="${k}"><span>${v}</span></label>`).join('')}</div></fieldset>
    <label><span class="label">Anything you would like changed? (optional)</span><textarea name="change" maxlength="500"></textarea></label>
    <div class="sheet-foot"><p class="error" role="alert"></p><button class="btn main">Done</button></div></form>`;
  sheet.showModal();
}
function saveCheckin(f) {
  const feel = f.get('feel');
  if (!feel) { $('.error', sheet).textContent = 'Pick how your exercise felt.'; return; }
  const goal = store.state.goals.exercise;
  const next = goalAfterCheckin(goal, feel);
  sheet.close();
  const change = next === goal ? `Your goal stays at ${goal} minutes a week` : `Your goal is now ${next} minutes a week`;
  withUndo(feel === 'hurt' ? `Go easy, and call your doctor if it still hurts. ${change}.` : `Thank you. ${change}.`, () => {
    const ok = store.update((s) => { s.checkins.push({ date: today, feel, change: f.get('change') }); s.goals.exercise = next; });
    render();
    return ok;
  });
}

// ---------- Oura ----------

const RUN_SHORTCUT = 'shortcuts://run-shortcut?name=Daybook';
const ouraButtons = '<div class="actions"><a class="btn" href="' + RUN_SHORTCUT + '">1. Get Oura data</a><button type="button" class="btn main" data-act="ouraPaste" data-fid="oura">2. Paste it here</button></div>';
function importOura(text) {
  const found = parseOura(text);
  if (!Object.keys(found.sleep).length && !Object.keys(found.steps).length) return false;
  let n;
  withUndo('Up to date with Oura', () => {
    const ok = store.update((s) => { n = applyOura(s, found, today); s.oura = true; });
    render();
    return ok;
  });
  if (n.nights || n.days) $('span', toastBox).textContent = `Added ${[n.nights && plural(n.nights, 'night'), n.days && `steps for ${plural(n.days, 'day')}`].filter(Boolean).join(' and ')}`;
  else toast('Already up to date with Oura');
  return true;
}
function recipeSheet(dish) {
  const r = dish.recipe;
  const risky = dishRisks(store.state.avoid, dish);
  const about = [r.serves && `Serves ${r.serves}`, r.minutes && (r.minutes < 60 ? `${r.minutes} min` : hours(r.minutes / 60)), facts(dish) && `${facts(dish)}${r.serves > 1 ? ' per serving' : ''}`].filter(Boolean).join(' · ');
  sheet.innerHTML = `<form class="recipe">${sheetHead(esc(dish.name))}${about ? `<p class="muted">${about}</p>` : ''}
    ${risky.length ? `<div class="alert" role="alert"><strong>May contain ${esc(risky.join(' and '))}</strong><p>This is on your list of foods to avoid.</p></div>` : ''}
    <p class="label-note"><strong>Check the labels</strong> on packaged foods${store.state.avoid.length ? ` for ${esc(store.state.avoid.join(', '))}` : ' for anything you avoid'}.</p>
    <h3>What you need</h3><ul>${r.items.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
    <h3>What to do</h3><ol>${r.steps.map((x) => `<li>${esc(x)}</li>`).join('')}</ol></form>`;
  sheet.showModal();
  sheet.scrollTop = 0;
}
function pasteSheet(kind, title, help) {
  sheet.innerHTML = `<form id="paste" data-kind="${kind}">${sheetHead(title)}<p>${help}</p>
    <label><span class="sr">Pasted text</span><textarea name="text"></textarea></label><div class="sheet-foot"><p class="error" role="alert"></p><button class="btn main">Add to Daybook</button></div></form>`;
  if (!sheet.open) sheet.showModal();
}
async function ouraPaste() {
  let text = '';
  try { text = await navigator.clipboard.readText(); } catch { /* She can paste into the box instead. */ }
  if (text && importOura(text)) return;
  pasteSheet('oura', 'Paste your Oura data', text ? 'The copied text was not from the Daybook shortcut. Run the shortcut, then come back.' : 'Run the shortcut first. Then press and hold in the box and tap Paste.');
}

function importMenu(text) {
  const meals = parseMenu(text);
  const n = Object.values(meals).flat().length;
  if (!n) return false;
  withUndo(`Added ${plural(n, 'choice')} for today`, () => { const ok = store.update((s) => { s.menu = { date: today, meals, pasted: true }; }); render(); return ok; });
  return true;
}
// Picks up today's dishes when the plan has published them. A menu she pasted is left alone.
async function fetchMenu() {
  const kept = () => store.state.menu?.date === today && store.state.menu.pasted;
  if (kept()) return;
  try {
    const answer = await fetch(MENU_URL, { credentials: 'omit', referrerPolicy: 'no-referrer' });
    const menu = answer.ok ? cleanMenu(await answer.json()) : null;
    if (menu?.date !== today || kept() || JSON.stringify(menu) === JSON.stringify(store.state.menu)) return;
    store.update((s) => { s.menu = menu; });
    if (tab === 'today' && !sheet.open) render();
  } catch { /* Offline or nothing published. She can still paste the list. */ }
}
// The larger set that Shuffle draws from. The last good copy stays if this fails.
let moreRead = '';
async function fetchMore() {
  if (moreRead === today) return;
  try {
    const answer = await fetch(MORE_URL, { credentials: 'omit', referrerPolicy: 'no-referrer' });
    const more = answer.ok ? cleanMore(await answer.json()) : {};
    if (!Object.keys(more).length) return;
    moreRead = today;
    if (JSON.stringify(more) === JSON.stringify(store.state.more)) return;
    store.update((s) => { s.more = more; });
    if (tab === 'today' && !sheet.open) render();
  } catch { /* Offline or nothing published. */ }
}
async function menuPaste() {
  let text = '';
  try { text = await navigator.clipboard.readText(); } catch { /* She can paste into the box instead. */ }
  if (text && importMenu(text)) return;
  pasteSheet('menu', 'Paste today’s menu', 'In your plan, copy the list under “Choose today’s food,” from Breakfast down to the last dish. Then press and hold in the box and tap Paste.');
}
const OURA_GUIDE = `<details><summary>Set it up once (about 10 minutes)</summary><ol>
  <li>In the Oura app, open the menu, then Settings, Data sharing, Apple Health. Turn on “Connect to Health” and allow Sleep and Steps.</li>
  <li>Open the Shortcuts app, tap +, and name the new shortcut <b>Daybook</b>.</li>
  <li>Add the action <b>Find Health Samples</b>. Set Type to Steps, Start Date to the last 7 days, Source to Oura, and Group By to Day.</li>
  <li>Add <b>Repeat with Each</b> for those samples. Inside it add a <b>Text</b> action: type <code>Steps |</code>, insert the Repeat Item’s Start Date, type <code>|</code>, and insert its Value.</li>
  <li>After End Repeat, add <b>Find Health Samples</b> again. Set Type to Sleep, Start Date to the last 7 days, and Source to Oura. Do not group it.</li>
  <li>Add <b>Repeat with Each</b> for those. Inside it add a <b>Text</b> action: <code>Sleep |</code> Start Date <code>|</code> End Date <code>|</code> Value.</li>
  <li>After End Repeat, add one more <b>Text</b> action. Insert the first Repeat Results, start a new line, and insert the second.</li>
  <li>Add <b>Copy to Clipboard</b>. Run it once and allow it to read Health.</li></ol>
  <p class="muted">Names can differ a little between iPhone versions. Dates need to include the time.</p></details>`;

// ---------- trends ----------

function trendCharts() {
  const s = store.state;
  const keys = lastDays(today, trendDays);
  const r = summarize(s, keys);
  const vals = (m) => keys.map((k) => dayValue(s, k, m));
  const g = s.goals;
  const perDay = (m) => `average, from ${plural(r.count[m], 'day')} logged`;
  const last = (m) => vals(m).filter((v) => v !== null).at(-1);
  const defs = [
    { title: 'Sleep', type: 'bar', m: ['sleep'], big: () => hours(r.avg.sleep), sub: perDay('sleep'), format: hours, goal: g.sleep, goalLabel: `Goal ${g.sleep} hr` },
    { title: 'Exercise', type: 'bar', m: ['exercise'], big: () => plural(r.exerciseMinutes, 'minute'), sub: `in total, over ${plural(r.exerciseDays, 'day')}`, format: (v) => `${fmt(v)} min` },
    { title: 'Steps', type: 'bar', m: ['steps'], big: () => fmt(r.avg.steps), sub: perDay('steps'), format: (v) => `${fmt(v)} steps`, goal: g.steps, goalLabel: `Goal ${fmt(g.steps)}` },
    { title: 'Water', type: 'bar', m: ['water'], big: () => `${fmt(r.avg.water, 1)} glasses`, sub: perDay('water'), format: (v) => plural(v, 'glass', 'glasses'), goal: g.water, goalLabel: `Goal ${g.water}` },
    { title: 'Blood pressure', type: 'line', m: ['sys', 'dia'], names: ['Top number', 'Bottom number'], big: () => `${fmt(r.bp.sys)}/${fmt(r.bp.dia)}`, sub: `average, from ${plural(r.readings.length, 'reading')}`, format: (v) => fmt(v) },
    { title: 'Weight', type: 'line', m: ['weight'], big: () => `${fmt(last('weight'), 1)} lb`, sub: 'most recent', format: (v) => `${fmt(v, 1)} lb` },
    { title: 'Mood', type: 'line', m: ['mood'], big: () => SCALES.mood[Math.round(r.avg.mood) - 1], sub: perDay('mood'), format: (v) => SCALES.mood[v - 1], range: [1, 5], tickFormat: (v) => SCALES.mood[v - 1] },
    { title: 'Stress', type: 'line', m: ['stress'], big: () => SCALES.stress[Math.round(r.avg.stress) - 1], sub: perDay('stress'), format: (v) => SCALES.stress[v - 1], range: [1, 5], tickFormat: (v) => SCALES.stress[v - 1] },
  ];
  return defs.map((c) => ({ ...c, keys, series: c.m.map((m, i) => ({ name: c.names?.[i] || c.title, values: vals(m) })) }))
    .filter((c) => c.series[0].values.some((v) => v !== null));
}
const rangePicker = (act, options, value) => `<fieldset class="no-print"><legend class="sr">Time range</legend><div class="seg">${options.map((n) => `<label class="chip"><input type="radio" name="${act}" value="${n}" data-fid="${act}-${n}" ${n === value ? 'checked' : ''}><span>${n} days</span></label>`).join('')}</div></fieldset>`;

function noticed() {
  const s = store.state;
  const found = insights(s, today);
  const steps = suggestSteps(s, today);
  if (!found.length && !steps) return Object.keys(s.days).length ? '<section class="notice"><h2>What Daybook has noticed</h2><p>Nothing clear yet. Patterns show up here after a few weeks of entries.</p></section>' : '';
  return `<section class="notice"><h2>What Daybook has noticed</h2>
    ${found.map((x) => `<p>${x}</p>`).join('')}
    ${steps ? `<p>Based on your last two weeks, ${fmt(steps)} steps a day would fit you better than ${fmt(s.goals.steps)}.</p><div><button type="button" class="btn" data-steps="${steps}">Change my goal to ${fmt(steps)}</button></div>` : ''}
    ${found.length ? '<p class="muted">These are patterns in your own entries, not medical advice.</p>' : ''}</section>`;
}

function viewTrends() {
  const charts = trendCharts();
  return `<h1>Trends</h1>${noticed()}${rangePicker('trendDays', [7, 30, 90], trendDays)}
    ${charts.length ? `<div class="charts">${charts.map((c, i) => `<section class="chart"><h2>${c.title}</h2><p><span class="big">${c.big()}</span> <span class="muted">${c.sub}</span></p>
      ${c.series.length > 1 ? `<div class="legend">${c.series.map((s, j) => `<span class="s${j + 1}"><span class="key"></span>${s.name}</span>`).join('')}</div>` : ''}
      <div data-chart="${i}"></div><p class="tip muted" data-tip="${i}" aria-live="polite">Tap the chart to see a day</p>
      <details><summary>Show as a table</summary><div class="scroll"><table><thead><tr><th>Day</th>${c.series.map((s) => `<th>${s.name}</th>`).join('')}</tr></thead><tbody>${c.keys.map((k, n) => (c.series[0].values[n] === null ? '' : `<tr><td>${shortDate(k)}</td>${c.series.map((s) => `<td>${c.format(s.values[n])}</td>`).join('')}</tr>`)).reverse().join('')}</tbody></table></div></details></section>`).join('')}</div>`
    : '<section class="notice"><h2>Nothing logged in these days yet</h2><p>Charts appear here once you log sleep, steps, exercise or a health reading.</p><div class="actions"><a class="btn main" href="#today">Log something today</a></div></section>'}`;
}
function drawCharts() {
  if (tab !== 'trends') return;
  trendCharts().forEach((c, i) => drawChart($(`[data-chart="${i}"]`), $(`[data-tip="${i}"]`), c));
}

// ---------- doctor summary ----------

function viewSummary() {
  const s = store.state;
  const keys = lastDays(today, summaryDays);
  const r = summarize(s, keys);
  const lines = [
    ['Sleep', r.avg.sleep !== null && `${hours(r.avg.sleep)} a night`, r.count.sleep],
    ['Exercise', r.exerciseDays && `${plural(r.exerciseMinutes, 'minute')} in total`, r.exerciseDays],
    ['Steps', r.avg.steps !== null && `${fmt(r.avg.steps)} a day`, r.count.steps],
    ['Water', r.avg.water !== null && `${fmt(r.avg.water, 1)} glasses a day`, r.count.water],
    ['Blood sugar', r.avg.glucose !== null && `${fmt(r.avg.glucose)} mg/dL`, r.count.glucose],
    ['Weight', r.weights.length && (r.weights.length > 1 ? `${fmt(r.weights[0].value, 1)} lb to ${fmt(r.weights.at(-1).value, 1)} lb` : `${fmt(r.weights[0].value, 1)} lb`), r.weights.length],
    ...['mood', 'energy', 'stress'].map((k) => [k[0].toUpperCase() + k.slice(1), r.avg[k] !== null && SCALES[k][Math.round(r.avg[k]) - 1], r.count[k]]),
  ].filter((x) => x[1]);
  return `<header><h1>Summary for the doctor</h1><p class="muted">${s.name ? `${esc(s.name)} · ` : ''}${parseKey(keys[0]).toLocaleDateString('en-US', { dateStyle: 'medium' })} to ${parseKey(today).toLocaleDateString('en-US', { dateStyle: 'medium' })}</p></header>
    ${rangePicker('summaryDays', [30, 90, 180], summaryDays)}
    ${r.daysLogged ? `
    <div class="actions no-print"><button type="button" class="btn main" data-act="print">Print or save as PDF</button></div>
    ${s.avoid.length ? `<p><strong>Foods avoided:</strong> ${esc(s.avoid.join(', '))}</p>` : ''}
    ${r.readings.length ? `<section class="block"><h2>Blood pressure</h2><p>Average <strong>${fmt(r.bp.sys)}/${fmt(r.bp.dia)}</strong>${r.bp.pulse ? `, pulse ${fmt(r.bp.pulse)}` : ''}, from ${plural(r.readings.length, 'reading')}</p>
      <div class="scroll"><table><thead><tr><th>Day</th><th>Time</th><th>Reading</th><th>Pulse</th></tr></thead><tbody>${[...r.readings].reverse().map((b) => `<tr><td>${shortDate(b.date)}</td><td>${b.time ? clock(b.time) : ''}</td><td>${b.sys}/${b.dia}</td><td>${b.pulse || ''}</td></tr>`).join('')}</tbody></table></div></section>` : ''}
    ${lines.length ? `<section class="block"><h2>Daily habits and measurements</h2><table><thead><tr><th>What</th><th>Average or change</th><th>Days logged</th></tr></thead><tbody>${lines.map(([a, b, c]) => `<tr><td>${a}</td><td><strong>${b}</strong></td><td>${c}</td></tr>`).join('')}</tbody></table></section>` : ''}
    ${r.meds.length ? `<section class="block"><h2>Medicines</h2><table><thead><tr><th>Medicine</th><th>Days marked taken</th></tr></thead><tbody>${r.meds.map((m) => `<tr><td>${esc(m.name)}</td><td>${m.taken} of ${m.due}</td></tr>`).join('')}</tbody></table></section>` : ''}
    ${r.symptoms.length ? `<section class="block"><h2>Symptoms</h2><table><thead><tr><th>Symptom</th><th>Days</th></tr></thead><tbody>${r.symptoms.map(([n, c]) => `<tr><td>${n}</td><td>${c}</td></tr>`).join('')}</tbody></table></section>` : ''}
    ${r.notes.length ? `<label class="check no-print"><input type="checkbox" data-act="notes" data-fid="notes" ${includeNotes ? 'checked' : ''}><span>Include my notes</span></label>` : ''}
    ${includeNotes && r.notes.length ? `<section class="block"><h2>Notes</h2><table><tbody>${[...r.notes].reverse().map((n) => `<tr><td>${shortDate(n.date)}</td><td>${esc(n.text)}</td></tr>`).join('')}</tbody></table></section>` : ''}
    <p class="print-only">Self-reported entries from Daybook.</p>`
    : '<section class="notice"><h2>Nothing to summarize yet</h2><p>Once you have logged a few days, this page gathers them for a doctor visit.</p></section>'}`;
}

// ---------- settings ----------

function viewSettings() {
  const s = store.state;
  const meds = medsOn(s, today);
  const goal = (k, label) => field(k, label, `inputmode="decimal" maxlength="6" data-goal="${k}" data-fid="goal-${k}"`, fmt(s.goals[k], 1));
  return `<h1>Settings</h1>
    <section class="block"><h2>Your name</h2><label><span class="sr">Your name</span><input data-name data-fid="name" maxlength="40" autocomplete="off" value="${esc(s.name)}"></label></section>
    <section class="block"><h2>Medicines and vitamins</h2><p class="muted">These become a daily checklist on the Today page.</p>
      ${meds.map((m) => `<div class="med"><span>${esc(m.name)}</span><button type="button" class="btn" data-unmed="${esc(m.id)}" aria-label="Remove ${esc(m.name)}">Remove</button></div>`).join('')}
      <form class="inline" data-form="med"><label><span class="label">Add one</span><input name="med" data-fid="med-add" maxlength="80" autocomplete="off"></label><button class="btn main">Add</button></form></section>
    <section class="block"><h2>Foods to avoid</h2><p class="muted">Daybook warns you when a meal you type may contain one of these. It only knows common foods, so always check the label.</p>
      ${s.avoid.map((a, i) => `<div class="med"><span>${esc(a)}</span><button type="button" class="btn" data-unavoid="${i}" aria-label="Remove ${esc(a)}">Remove</button></div>`).join('')}
      <form class="inline" data-form="avoid"><label><span class="label">Add one</span><input name="avoid" data-fid="avoid-add" maxlength="60" autocomplete="off"></label><button class="btn main">Add</button></form></section>
    <section class="block"><h2>Check-ins on your iPhone</h2><p>Add a daily reminder to your calendar. Tap one, then tap Add. You can change the time in Calendar.</p>
      <div class="actions"><a class="btn" href="reminders/morning.ics" target="_blank">Morning, 7:00</a><a class="btn" href="reminders/midday.ics" target="_blank">School days, 12:30</a><a class="btn" href="reminders/evening.ics" target="_blank">Evening, 8:00</a></div></section>
    <section class="block"><h2>Oura Ring</h2><p>Bring in sleep and steps from the last 7 days. Anything you typed yourself is kept.</p>${ouraButtons}${OURA_GUIDE}</section>
    <section class="block"><h2>Daily workout and meal plan</h2>
      <p>The button on the Today page opens your plan in Google Docs. You need to be signed in with the email it was shared with.</p>
      <label><span class="label">Use a different link (optional)</span><input data-plan data-fid="plan" type="url" maxlength="399" autocomplete="off" value="${esc(s.planLink)}"></label>
      <p class="muted">The plan cannot see what you log here. Share your week, then paste it into the box at the top of the plan so the next one can fit you better.</p>
      <div><button type="button" class="btn" data-act="shareWeek">Share my week</button></div></section>
    <section class="block"><h2>Weight goal</h2><fieldset><legend>Pounds to lose each week</legend><div class="chips">${PACES.map((n) => `<label class="chip"><input type="radio" name="pace" value="${n}" data-fid="pace-${n}" ${n === s.pace ? 'checked' : ''}><span>${n || 'No goal'}</span></label>`).join('')}</div></fieldset>
      <p class="muted">Losing 1 lb takes a gap of roughly 3,500 calories, from eating less, moving more or both. Protein and strength training help keep muscle. Talk with a doctor first if you take medicine or have a health condition.</p></section>
    <section class="block"><h2>Goals</h2>
      <div class="pair">${goal('exercise', 'Exercise minutes a week')}${goal('strength', 'Strength days a week')}${goal('steps', 'Steps a day')}${goal('sleep', 'Hours of sleep')}${goal('water', 'Glasses of water a day')}</div>
      <p class="muted">These start at a level for someone already active. The CDC’s minimum for adults is 150 minutes and 2 strength days a week. Check with a doctor before a big change.</p></section>
    <section class="block"><h2>Keep your entries safe</h2><p>Everything is stored on this device only. Save a backup now and then, and use it to move to a new phone.</p>
      <p class="muted">${s.lastBackup ? `Last backup: ${longDate(s.lastBackup)}` : 'No backup saved yet'}</p>
      <div class="actions"><button type="button" class="btn main" data-act="backup">Save a backup</button><button type="button" class="btn" data-act="restore">Restore a backup</button></div>
      <input type="file" id="restore" accept=".json,application/json" hidden></section>
    ${standalone() ? '' : `<section class="block"><h2>Put Daybook on your Home Screen</h2>${installPrompt ? '<div><button type="button" class="btn" data-act="install">Add Daybook to this device</button></div>' : '<p><b>iPhone or iPad:</b> in Safari, tap Share, then “Add to Home Screen.” The Home Screen copy keeps its own entries, so save a backup first and restore it there.</p><p><b>Android:</b> in Chrome, open the menu, then tap “Add to Home screen.”</p>'}</section>`}
    <section class="block"><h2>Start over</h2><div><button type="button" class="btn danger" data-act="erase">Erase everything</button></div></section>`;
}

async function shareWeek() {
  const text = weekText(store.state, today);
  if (matchMedia('(pointer: coarse)').matches && navigator.share) {
    try { await navigator.share({ text }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText(text); toast('Copied. Paste it into your plan’s notes.'); } catch { toast('This device would not copy the text'); }
}
async function backup() {
  const name = `daybook-backup-${today}.json`;
  const file = new File([JSON.stringify({ app: 'daybook', saved: today, data: store.state }, null, 1)], name, { type: 'application/json' });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); } catch (e) {
      if (e.name === 'AbortError') return;
      download(file);
    }
  } else download(file);
  store.update((s) => { s.lastBackup = today; });
  render();
  toast('Backup saved');
}
function download(file) {
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(file), download: file.name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
function confirmSheet(title, text, button, onYes) {
  sheet.innerHTML = `<form>${sheetHead(title)}<p>${text}</p><div class="actions"><button type="button" class="btn danger" id="yes">${button}</button><button type="button" class="btn" data-act="close">Cancel</button></div></form>`;
  $('#yes').onclick = () => { sheet.close(); onYes(); };
  sheet.showModal();
}

// ---------- drawing the page and handling taps ----------

const VIEWS = { today: viewToday, trends: viewTrends, summary: viewSummary, settings: viewSettings };
function render() {
  const fid = document.activeElement?.dataset?.fid;
  main.innerHTML = VIEWS[tab]();
  for (const a of document.querySelectorAll('[data-tab]')) {
    a.innerHTML = `${icon(a.dataset.tab)}<span>${TABS[a.dataset.tab]}</span>`;
    if (a.dataset.tab === tab) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
  document.title = `${TABS[tab]} · Daybook`;
  if (fid && !sheet.open) main.querySelector(`[data-fid="${CSS.escape(fid)}"]`)?.focus({ preventScroll: true });
  drawCharts();
}
function route() {
  const next = location.hash.slice(1);
  if (next === 'main') return;
  tab = VIEWS[next] ? next : 'today';
  if (sheet.open) sheet.close();
  render();
  scrollTo(0, 0);
}

const ACTIONS = {
  welcomed: () => { store.update((s) => { s.welcomed = true; }); navigator.storage?.persist?.(); render(); },
  install: async () => { await installPrompt?.prompt(); installPrompt = null; render(); },
  print: () => window.print(),
  notes: () => { includeNotes = !includeNotes; render(); },
  backup,
  shareWeek,
  ouraPaste,
  menuPaste,
  useSafari: () => { store.update((s) => { s.useSafari = true; }); render(); },
  checkin: openCheckin,
  skipCheckin: () => { store.update((s) => { s.checkins.push({ date: today }); }); render(); },
  restore: () => $('#restore').click(),
  erase: () => confirmSheet('Erase everything?', 'This removes every entry, goal and medicine from this device. Save a backup first if you may want them again.', 'Erase everything',
    () => withUndo('Everything was erased', () => { const ok = store.replaceAll(emptyState()); render(); return ok; })),
};

main.addEventListener('click', (e) => {
  const b = e.target.closest('button, input[data-act]');
  if (!b) return;
  const d = b.dataset;
  if (d.open) {
    if (b.classList.contains('round')) main.querySelector(`[data-fid="open-${d.open}"]`)?.focus({ preventScroll: true });
    openSheet(d.open, d.id);
  } else if (d.step) saveDay((day) => { day[d.field] = (day[d.field] || 0) + Number(d.step); });
  else if (d.again) {
    const x = favorites(store.state)[d.again];
    withUndo(`${x.note || x.kind} logged`, () => saveDay((day) => { day.exercise = [...(day.exercise || []), { ...x, id: newId() }]; }));
  } else if (d.recipe) {
    const dish = mealChoices(store.state, selected, d.recipe)[d.index];
    if (dish?.recipe) recipeSheet(dish);
  } else if (d.shuffle) {
    pickOpen[d.shuffle] = true;
    const ok = store.update((s) => { shuffleMeal(s, today, d.shuffle); });
    render();
    toast(ok ? `New ${d.shuffle.toLowerCase()} choices` : FULL);
  } else if (d.day) { selected = d.day === 'today' ? today : d.day; render(); }
  else if (d.week) { const k = addDays(selected, Number(d.week)); selected = k > today ? today : k; render(); }
  else if (d.steps) withUndo('Goal changed', () => { const ok = store.update((s) => { s.goals.steps = Number(d.steps); }); render(); return ok; });
  else if (d.unavoid) withUndo('Food removed', () => { const ok = store.update((s) => { s.avoid.splice(Number(d.unavoid), 1); }); render(); return ok; });
  else if (d.unmed) {
    withUndo('Medicine removed', () => {
      const ok = store.update((s) => {
        // Past days keep their record. One added today by mistake disappears completely.
        s.meds = s.meds.flatMap((m) => (m.id !== d.unmed ? [m] : m.from === today ? [] : [{ ...m, until: today }]));
      });
      render();
      return ok;
    });
  } else if (d.act) ACTIONS[d.act]?.();
});
main.addEventListener('change', async (e) => {
  const t = e.target;
  if (t.dataset.med) saveDay((d) => { d.meds = t.checked ? [...(d.meds || []), t.dataset.med] : (d.meds || []).filter((m) => m !== t.dataset.med); });
  else if (t.dataset.pick) {
    const dish = mealChoices(store.state, selected, t.dataset.pick)[t.dataset.index];
    pickOpen[t.dataset.pick] = true;
    if (dish) saveDay((d) => toggleMeal(d, t.dataset.pick, dish, t.checked));
  } else if (t.name === 'trendDays') { trendDays = Number(t.value); render(); }
  else if (t.name === 'pace') { const ok = store.update((s) => { s.pace = Number(t.value); }); render(); toast(ok ? 'Saved' : FULL); }
  else if (t.name === 'summaryDays') { summaryDays = Number(t.value); render(); }
  else if (t.matches('[data-name]')) toast(store.update((s) => { s.name = t.value; }) ? 'Saved' : FULL);
  else if (t.matches('[data-plan]')) {
    const link = t.value.trim();
    if (link && !isPlanLink(link)) return toast('That is not a Google Docs link');
    toast(store.update((s) => { s.planLink = link; }) ? 'Saved' : FULL);
  } else if (t.dataset.goal) {
    const k = t.dataset.goal;
    const [lo, hi] = GOAL_LIMITS[k];
    const n = Number(t.value.replace(/[,\s]/g, ''));
    if (n >= lo && n <= hi) toast(store.update((s) => { s.goals[k] = n; if (k === 'steps') s.stepsChosen = true; }) ? 'Saved' : FULL);
    else toast(`That goal can be from ${fmt(lo)} to ${fmt(hi)}`);
    t.value = fmt(store.state.goals[k], 1);
  } else if (t.id === 'restore' && t.files[0]) {
    const next = readBackup(await t.files[0].text());
    t.value = '';
    if (!next) return toast('That file is not a Daybook backup');
    confirmSheet('Restore this backup?', `It has ${plural(Object.keys(next.days).length, 'day')} of entries. It replaces what is on this device now.`, 'Replace and restore',
      () => withUndo('Backup restored', () => { const ok = store.replaceAll({ ...next, welcomed: true }); render(); return ok; }));
  }
});
main.addEventListener('submit', (e) => {
  e.preventDefault();
  const isFood = e.target.dataset.form === 'avoid';
  const name = new FormData(e.target).get(isFood ? 'avoid' : 'med').trim();
  if (!name) return;
  const ok = store.update((s) => { if (isFood) s.avoid.push(name); else s.meds.push({ id: newId(), name, from: today }); });
  render();
  toast(ok ? `${isFood ? 'Food' : 'Medicine'} added` : FULL);
});

main.addEventListener('toggle', (e) => { if (e.target.dataset.group) pickOpen[e.target.dataset.group] = e.target.open; }, true);
addEventListener('hashchange', route);
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installPrompt = e; if (!sheet.open) render(); });
addEventListener('storage', (e) => { if (e.key === store.storageKey || e.key === null) { store.load(); render(); } });
let resizeTimer;
addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(drawCharts, 150); });
// When the app is opened again on a new day, move to the new day.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  if (dateKey() === today) { fetchMenu(); fetchMore(); return; }
  const wasToday = selected === today;
  today = dateKey();
  if (wasToday && !sheet.open) selected = today;
  if (!sheet.open) render();
  fetchMenu();
  fetchMore();
});

const readable = store.load();
route();
fetchMenu();
fetchMore();
if (readable === false) toast('Earlier entries could not be read. Restore a backup if you have one.');
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
