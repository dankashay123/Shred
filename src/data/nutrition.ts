// Nutrition plan, transcribed from the plan PDF.
// Nutrition phases don't line up with training phases:
//   Phase I = week 1, Phase II = weeks 2-3, Phase III = weeks 4-6.

export type NutriPhase = 1 | 2 | 3;
export type DayType = 'workout' | 'rest';

export const nutriPhase = (week: number): NutriPhase => (week <= 1 ? 1 : week <= 3 ? 2 : 3);

export type SwapGroup = 'meat' | 'dairy' | 'egg' | 'veg' | 'fruit' | 'oatmeal' | 'bread' | 'sweetpotato';

export interface Item {
  text: string;
  swap?: SwapGroup;
  supp?: boolean; // supplement, hidden unless supplements are turned on
  caffeineMg?: number;
}

export interface Meal {
  key: string;
  title: string;
  when?: string;
  items: Item[];
  supp?: boolean; // whole meal is a supplement dose
  workoutOnly?: boolean; // skipped on Phase I-II rest days
}

/** grams per pound of bodyweight */
export const MACROS: Record<NutriPhase, Record<DayType, { p: number; c: number; f: number; cMin?: boolean }>> = {
  1: { workout: { p: 1.5, c: 1.5, f: 0.5 }, rest: { p: 1.5, c: 1.5, f: 0.5 } },
  2: { workout: { p: 1.5, c: 1.0, f: 0.5 }, rest: { p: 1.5, c: 1.0, f: 0.5 } },
  3: { workout: { p: 1.5, c: 0.5, f: 0.5 }, rest: { p: 1.5, c: 2.0, f: 0.5, cMin: true } },
};

export function targets(bodyweight: number, phase: NutriPhase, day: DayType) {
  const m = MACROS[phase][day];
  const p = Math.round(bodyweight * m.p);
  const c = Math.round(bodyweight * m.c);
  const f = Math.round(bodyweight * m.f);
  return { p, c, f, kcal: p * 4 + c * 4 + f * 9, cMin: !!m.cMin };
}

// ---------- building blocks ----------

const stack = (): Item[] => [
  { text: '200 mg caffeine', supp: true, caffeineMg: 200 },
  { text: '500–1,000 mg green tea extract', supp: true },
  { text: '500–2,000 mg yohimbe', supp: true },
  { text: '2 g acetyl-L-carnitine', supp: true },
];
const fishCla = (): Item[] => [{ text: '2–3 g fish oil', supp: true }, { text: '2–3 g CLA', supp: true }];

const wakeUp: Meal = { key: 'wake', title: 'Wake-up supplements', items: stack(), supp: true };
const lateSupps: Meal = { key: 'late-supps', title: 'Late-morning supplements', items: stack(), supp: true };
const preSupps: Meal = { key: 'pre', title: 'Pre-workout supplements', when: '30–60 min before workout', items: stack(), supp: true, workoutOnly: true };
const workoutMeal: Meal = {
  key: 'during', title: 'Workout shake', when: 'Sip throughout the workout', workoutOnly: true,
  items: [
    { text: '½ scoop whey' }, { text: '½ scoop casein' },
    { text: '1.5–5 g creatine', supp: true }, { text: '1.5–2 g beta-alanine', supp: true },
  ],
};
const postMeal: Meal = {
  key: 'post', title: 'Post-workout', when: 'Within 30 min after the workout', workoutOnly: true,
  items: [
    { text: '1 scoop whey' }, { text: '1 scoop casein' },
    { text: '14 small Pixy Stix or 1 giant Pixy Stix (fast carbs)' },
    { text: '5 g BCAAs', supp: true }, { text: '1.5–5 g creatine', supp: true },
    { text: '1.5–2 g beta-alanine', supp: true }, { text: '2 g carnitine', supp: true },
  ],
};

// ---------- plans ----------

const phase1: Meal[] = [
  wakeUp,
  {
    key: 'breakfast', title: 'Breakfast', when: '30–60 min after wake-up supplements',
    items: [
      { text: '3 whole eggs', swap: 'egg' }, { text: '3 egg whites', swap: 'egg' },
      { text: '1 cup cooked oatmeal', swap: 'oatmeal' }, { text: '1 tbsp honey' },
      { text: '½ large grapefruit', swap: 'fruit' },
    ],
  },
  {
    key: 'snack1', title: 'Late-morning snack',
    items: [{ text: '8 oz reduced-fat Greek yogurt', swap: 'dairy' }, { text: '1 tbsp honey' }, { text: '½ oz walnuts (7 halves), crushed' }],
  },
  lateSupps,
  {
    key: 'lunch', title: 'Lunch',
    items: [
      { text: '5 oz canned tuna', swap: 'meat' }, { text: '2 slices whole-wheat bread', swap: 'bread' },
      { text: '1 tbsp light mayonnaise' }, { text: '½ large grapefruit', swap: 'fruit' },
    ],
  },
  {
    key: 'snack2', title: 'Mid-day snack',
    items: [{ text: '3 sticks light mozzarella string cheese', swap: 'dairy' }, { text: '1 medium apple', swap: 'fruit' }, { text: '1 oz mixed nuts' }],
  },
  preSupps,
  workoutMeal,
  postMeal,
  {
    key: 'dinner', title: 'Dinner',
    items: [
      { text: '8 oz top sirloin steak', swap: 'meat' }, { text: '1 large sweet potato', swap: 'sweetpotato' },
      { text: '2 cups mixed green salad', swap: 'veg' }, { text: '1 tbsp olive oil' }, { text: '1 tbsp vinegar' }, ...fishCla(),
    ],
  },
  {
    key: 'night', title: 'Nighttime snack',
    items: [{ text: '8 oz low-fat cottage cheese', swap: 'dairy' }, { text: '1 cup sliced pineapple', swap: 'fruit' }, ...fishCla()],
  },
];

const phase2: Meal[] = [
  wakeUp,
  {
    key: 'breakfast', title: 'Breakfast', when: '30–60 min after wake-up supplements',
    items: [
      { text: '1 scoop whey protein (sip while you make breakfast)' },
      { text: '3 whole eggs', swap: 'egg' }, { text: '3 egg whites', swap: 'egg' },
      { text: '1 cup cooked oatmeal', swap: 'oatmeal' }, { text: '1 tbsp honey' },
      { text: '½ large grapefruit', swap: 'fruit' }, ...fishCla(),
    ],
  },
  {
    key: 'snack1', title: 'Late-morning snack',
    items: [{ text: '8 oz reduced-fat Greek yogurt', swap: 'dairy' }, { text: '1 tsp honey' }, { text: '½ oz walnuts (7 halves), crushed' }],
  },
  lateSupps,
  {
    key: 'lunch', title: 'Lunch',
    items: [
      { text: '5 oz canned tuna', swap: 'meat' }, { text: '2 cups mixed green salad', swap: 'veg' },
      { text: '1 tbsp olive oil' }, { text: '1 tbsp vinegar' }, { text: '½ large grapefruit', swap: 'fruit' },
    ],
  },
  { key: 'snack2', title: 'Mid-day snack', items: [{ text: '3 sticks light mozzarella string cheese', swap: 'dairy' }, { text: '1 oz mixed nuts' }] },
  preSupps,
  workoutMeal,
  postMeal,
  {
    key: 'dinner', title: 'Dinner',
    items: [
      { text: '8 oz top sirloin steak', swap: 'meat' }, { text: '1 large sweet potato', swap: 'sweetpotato' },
      { text: '1 cup chopped broccoli', swap: 'veg' }, ...fishCla(),
    ],
  },
  { key: 'night', title: 'Nighttime snack', items: [{ text: '1 cup low-fat cottage cheese', swap: 'dairy' }, ...fishCla()] },
];

const phase3Workout: Meal[] = [
  wakeUp,
  {
    key: 'breakfast', title: 'Breakfast', when: '30–60 min after wake-up supplements',
    items: [
      { text: '1 scoop whey protein (sip while you make breakfast)' },
      { text: '3 whole eggs', swap: 'egg' }, { text: '3 egg whites', swap: 'egg' }, ...fishCla(),
    ],
  },
  { key: 'snack1', title: 'Late-morning snack', items: [{ text: 'Turkey, Swiss and avocado roll-ups', swap: 'meat' }] },
  lateSupps,
  {
    key: 'lunch', title: 'Lunch',
    items: [{ text: '5 oz canned tuna', swap: 'meat' }, { text: '2 cups mixed green salad', swap: 'veg' }, { text: '1 tbsp olive oil' }, { text: '1 tbsp vinegar' }],
  },
  { key: 'snack2', title: 'Mid-day snack', items: [{ text: '3 sticks light mozzarella string cheese', swap: 'dairy' }, { text: '1 oz mixed nuts' }] },
  preSupps,
  workoutMeal,
  postMeal,
  { key: 'dinner', title: 'Dinner', items: [{ text: '8 oz top sirloin steak', swap: 'meat' }, { text: '1 cup chopped broccoli', swap: 'veg' }, ...fishCla()] },
  { key: 'night', title: 'Nighttime snack', items: [{ text: '8 oz low-fat cottage cheese', swap: 'dairy' }, ...fishCla()] },
];

const phase3Rest: Meal[] = [
  wakeUp,
  {
    key: 'breakfast', title: 'Breakfast', when: '30–60 min after wake-up supplements',
    items: [
      { text: '1 scoop whey protein (sip while you make breakfast)' },
      { text: '5 g BCAAs', supp: true }, { text: '1.5–5 g creatine', supp: true },
      { text: '1.5–2 g beta-alanine', supp: true }, { text: '2 g carnitine', supp: true },
      { text: '3 whole eggs', swap: 'egg' }, { text: '3 egg whites', swap: 'egg' },
      { text: '3 four-inch pancakes' }, { text: '2 tbsp maple syrup' }, ...fishCla(),
    ],
  },
  {
    key: 'snack1', title: 'Late-morning snack',
    items: [
      { text: '1 scoop whey protein (sip while the pizza bakes)' },
      { text: 'Quick pizza: ¼ whole-wheat pizza crust, ¼ cup marinara, ¼ cup light mozzarella. Bake about 15 min, until the cheese melts' },
    ],
  },
  lateSupps,
  {
    key: 'lunch', title: 'Lunch',
    items: [{ text: '6-inch turkey and ham sub (double meat) on wheat' }, { text: '1 oz bag baked chips' }, { text: '1 large diet soda' }],
  },
  {
    key: 'snack2', title: 'Mid-day snack',
    items: [
      { text: '3 sticks light mozzarella string cheese', swap: 'dairy' },
      { text: '6 cups air-popped popcorn or 1 bag low-fat microwave popcorn' },
      { text: '½ medium cantaloupe', swap: 'fruit' },
    ],
  },
  {
    key: 'dinner', title: 'Dinner',
    items: [
      { text: '8 oz chicken breast', swap: 'meat' }, { text: '1 cup cooked brown rice' }, { text: '1 cup cooked black beans' },
      { text: '1 cup chopped broccoli', swap: 'veg' }, ...fishCla(),
    ],
  },
  {
    key: 'night', title: 'Nighttime snack',
    items: [{ text: '1 cup reduced-fat Greek yogurt', swap: 'dairy' }, { text: '1 tbsp honey' }, { text: '½ oz walnuts (7 halves), crushed' }, ...fishCla()],
  },
];

export function mealPlan(phase: NutriPhase, day: DayType): Meal[] {
  if (phase === 3) return day === 'rest' ? phase3Rest : phase3Workout;
  const plan = phase === 1 ? phase1 : phase2;
  // Phases I-II rest day: same day minus the pre-workout, workout and post-workout meals.
  return day === 'rest' ? plan.filter((m) => !m.workoutOnly) : plan;
}

/** Totals printed in the PDF for its sample days (written for one specific body weight). */
export const SAMPLE_TOTALS: Record<string, { kcal: number; p: number; c: number; f: number }> = {
  '1-workout': { kcal: 3000, p: 285, c: 270, f: 90 },
  '2-workout': { kcal: 2600, p: 280, c: 180, f: 80 },
  '3-workout': { kcal: 2200, p: 280, c: 80, f: 80 },
  '3-rest': { kcal: 3100, p: 260, c: 360, f: 70 },
};

export const PHASE_NOTES: Record<NutriPhase, Record<DayType, string>> = {
  1: {
    workout: 'Week 1. Highest-carb phase.',
    rest: 'Rest day: same formula, but skip the pre-workout supplements, workout shake and post-workout meal, so you land a bit lower. You can have the pre-workout shake as a snack if you’re hungry.',
  },
  2: {
    workout: 'Weeks 2–3. Carbs drop to 1 g per pound; protein and fat stay the same.',
    rest: 'Rest day: skip the workout shake and post-workout meal, so you land a bit lower. You can have the pre-workout shake as a snack if you’re hungry.',
  },
  3: {
    workout: 'Weeks 4–6. Carbs drop to 0.5 g per pound on training days.',
    rest: 'High-carb rest day. At least 2 g of carbs per pound to keep your metabolism up. Favor low-fat carbs, with faster carbs and fruit early in the day and slow-digesting carbs later. It’s a high-carb day, not a cheat day.',
  },
};

export const SWAPS: Record<SwapGroup, { title: string; note?: string; options: string[] }> = {
  meat: {
    title: 'Meat & fish',
    note: 'Any of these works for any meal. You can also replace a meat with about 2 servings of the dairy options or 2 scoops of whey/mixed protein.',
    options: [
      'chicken breast', 'chicken thighs', 'chicken drumstick', 'turkey breast', 'turkey leg', 'lean ground turkey', 'lean ground beef',
      'tri-tip steak', 'flank steak', 'pork tenderloin', 'bison', 'venison', 'ostrich', 'lamb', 'goat', 'salmon', 'sardines', 'herring',
      'trout', 'tilapia', 'cod', 'halibut', 'sole or flounder', 'arctic char', 'shrimp', 'crab', 'scallop', 'clams', 'mussels', 'oysters',
      'lobster', 'squid', 'octopus', 'lean deli turkey breast', 'lean deli chicken breast', 'lean deli ham', 'lean deli roast beef',
    ],
  },
  dairy: {
    title: 'Dairy',
    note: 'Greek yogurt, cottage cheese and string cheese can replace each other, or use any of these:',
    options: ['4–6 oz of any meat on the meat list', '2 oz beef jerky', '3 slices or oz of low-fat cheese', '1 scoop whey or mixed protein', '1 scoop casein or mixed protein'],
  },
  egg: {
    title: 'Eggs',
    note: 'The plan strongly recommends keeping the eggs. If you can’t:',
    options: ['1–2 scoops egg protein', '1–2 scoops whey or mixed protein', '1 serving of a dairy option', '6 oz of any meat on the meat list'],
  },
  veg: {
    title: 'Vegetables',
    note: 'Low in carbs. You can add ½–1 cup of these to almost any meal.',
    options: ['asparagus', 'green beans', 'broccoli', 'cauliflower', 'onion', 'bell peppers', 'Brussels sprouts', 'zucchini', 'eggplant', 'bok choy', 'mushrooms', 'spinach', 'cucumber', 'okra'],
  },
  fruit: {
    title: 'Fruit',
    options: ['orange', 'peach', 'nectarine', 'banana', 'pear', 'Asian pear', 'strawberries', 'blueberries', 'raspberries', 'blackberries', 'cherries', 'grapes', 'kiwifruit'],
  },
  oatmeal: {
    title: 'Oatmeal',
    options: ['whole-grain cold cereal', 'granola', 'whole-wheat waffle', 'Ezekiel bread', 'whole-wheat bread', 'whole-wheat English muffin', 'whole-wheat pita bread', 'whole-wheat bagel'],
  },
  bread: {
    title: 'Whole-wheat bread',
    options: ['Ezekiel bread', 'rye bread', 'sourdough bread', 'whole-wheat English muffin', 'whole-wheat pita bread', 'whole-wheat bagel', 'whole-wheat tortilla'],
  },
  sweetpotato: {
    title: 'Sweet potato',
    options: ['1 cup brown rice', '1 cup whole-wheat pasta (small amount of marinara)', '1 cup beans', '1 cup quinoa'],
  },
};

export const SUPPLEMENT_NOTE =
  'The plan’s full stack is 200 mg of caffeine three times on training days (600 mg or more), plus yohimbe. ' +
  'That’s well above the roughly 400 mg/day of caffeine generally considered safe for healthy adults, and yohimbe can raise heart rate and blood pressure. ' +
  'Check with a doctor before taking it, especially if you have any heart, blood-pressure or anxiety issues.';
