// The daily workout and meal plan that the Today page opens. Only people the document is shared with can read it.
// A different link saved in Settings replaces this one on that phone.
export const PLAN_LINK = 'https://docs.google.com/document/d/1_FWcWva_m8HyCwiAn4ZZ24RnFaeAmHPu7tXj8jNenOs/edit';
// The tab with the recipes for shuffled dishes.
export const RECIPES_LINK = `${PLAN_LINK}?tab=t.3qbokvqupjch`;

// Where the daily plan may publish its dishes. If nothing is there, the app works the same without it.
export const MENU_URL = 'https://raw.githubusercontent.com/Dracadonix/Workout-Tracky-Boi/claude/project-thread-9p0kzv/daybook/plan.json';

// A larger set of dishes for the Shuffle button, published the same way.
export const MORE_URL = MENU_URL.replace('plan.json', 'more.json');
