// Reads the "Choose today's food" list copied from the daily plan.
// Group names stand alone on a line, with one dish per line under them:
//   Berry overnight oats, 420 calories, 27 g protein
const GROUPS = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snack: 'Snack', snacks: 'Snack' };

export function parseMenu(text) {
  const meals = {};
  let group = null;
  for (const raw of String(text).slice(0, 50000).split(/\r?\n/)) {
    // Drop bullets and checkbox marks that come along with a copy.
    const line = raw.normalize('NFKC').replace(/^[\s\-*•●○☐☑☒✓✔✅\[\]]+(?:x\]\s*)?/i, '').replace(/\s+/g, ' ').trim();
    const heading = GROUPS[line.replace(/:$/, '').toLowerCase()];
    if (heading) { group = heading; continue; }
    const m = group && line.match(/^(.+?)[,:;(–-]?\s*(?:about )?(\d[\d,]*)\s*(?:k?cal(?:ories|s)?)\b(.*)$/i);
    if (!m) continue;
    const grams = m[3].match(/(\d+)\s*g(?:rams?)?\s*(?:of )?protein/i);
    const name = m[1].replace(/[\s,:;(–-]+$/, '');
    if (name) (meals[group] ||= []).push({ name, calories: Number(m[2].replace(/,/g, '')), protein: grams ? Number(grams[1]) : null });
  }
  return meals;
}
