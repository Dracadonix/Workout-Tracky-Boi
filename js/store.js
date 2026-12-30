// Everything stays in this browser, on this device. Nothing is ever sent anywhere.
import { cleanState, emptyState, cleanDay } from './model.js';

const KEY = 'daybook.v1';
export let state = emptyState();

// Returns false when saved entries exist but cannot be read.
export function load() {
  const raw = localStorage.getItem(KEY);
  if (!raw) { state = emptyState(); return true; }
  try {
    state = cleanState(JSON.parse(raw));
    return true;
  } catch {
    // Keep the unreadable copy so it is not lost when the next entry is saved.
    localStorage.setItem(`${KEY}.unreadable`, raw);
    state = emptyState();
    return false;
  }
}

// Applies a change and saves it. If saving fails, the change is undone and false is returned.
export function update(change) {
  const before = JSON.stringify(state);
  change(state);
  state = cleanState(state);
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    return true;
  } catch {
    state = cleanState(JSON.parse(before));
    return false;
  }
}

export function updateDay(key, change) {
  return update((s) => {
    const day = s.days[key] || {};
    change(day);
    s.days[key] = cleanDay(day);
  });
}

export function replaceAll(next) {
  return update((s) => { Object.assign(s, next); });
}

export function snapshot() { return JSON.parse(JSON.stringify(state)); }
export const storageKey = KEY;
