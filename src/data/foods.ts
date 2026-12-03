// Approximate macros (USDA-style averages) for the plan's foods and common extras.
// Good enough to steer a day; labels on what you actually buy will differ a bit.

export interface Macros { p: number; c: number; f: number }
export interface Food extends Macros { name: string; kcal?: number }

export const kcalOf = (m: Macros & { kcal?: number }) => m.kcal ?? Math.round(m.p * 4 + m.c * 4 + m.f * 9);

const M = (p: number, c: number, f: number): Macros => ({ p, c, f });

/** Macros for each food line in the meal plan (keyed by its exact text). Swaps count as the original. */
export const PLAN_ITEM_MACROS: Record<string, Macros> = {
  '3 whole eggs': M(19, 1, 15),
  '3 egg whites': M(11, 1, 0),
  '½ large grapefruit': M(1, 13, 0),
  '3 sticks light mozzarella string cheese': M(18, 3, 8),
  '1 tbsp honey': M(0, 17, 0),
  '1 tsp honey': M(0, 6, 0),
  '½ oz walnuts (7 halves), crushed': M(2, 2, 9),
  '8 oz top sirloin steak': M(56, 0, 16),
  '5 oz canned tuna': M(35, 0, 2),
  '2 cups mixed green salad': M(1, 4, 0),
  '1 tbsp vinegar': M(0, 0, 0),
  '1 tbsp olive oil': M(0, 0, 14),
  '1 scoop whey protein (sip while you make breakfast)': M(24, 3, 2),
  '1 scoop whey protein (sip while the pizza bakes)': M(24, 3, 2),
  '1 scoop whey': M(24, 3, 2),
  '½ scoop whey': M(12, 1.5, 1),
  '1 scoop casein': M(24, 3, 1),
  '½ scoop casein': M(12, 1.5, 0.5),
  '1 oz mixed nuts': M(5, 6, 15),
  '1 cup chopped broccoli': M(2.5, 6, 0),
  '8 oz reduced-fat Greek yogurt': M(23, 9, 4),
  '1 cup reduced-fat Greek yogurt': M(23, 9, 4),
  '8 oz low-fat cottage cheese': M(28, 6, 5),
  '1 cup low-fat cottage cheese': M(28, 6, 5),
  '1 large sweet potato': M(4, 41, 0),
  '1 cup cooked oatmeal': M(6, 27, 3.5),
  '½ medium cantaloupe': M(2, 22, 0.5),
  'Turkey, Swiss and avocado roll-ups': M(30, 6, 20),
  'Quick pizza: ¼ whole-wheat pizza crust, ¼ cup marinara, ¼ cup light mozzarella. Bake about 15 min, until the cheese melts': M(14, 38, 6),
  '8 oz chicken breast': M(70, 0, 8),
  '6-inch turkey and ham sub (double meat) on wheat': M(32, 46, 6),
  '6 cups air-popped popcorn or 1 bag low-fat microwave popcorn': M(6, 37, 2),
  '3 four-inch pancakes': M(6, 40, 7),
  '2 tbsp maple syrup': M(0, 27, 0),
  '2 slices whole-wheat bread': M(8, 24, 2),
  '14 small Pixy Stix or 1 giant Pixy Stix (fast carbs)': M(0, 60, 0),
  '1 tbsp light mayonnaise': M(0, 1, 5),
  '1 oz bag baked chips': M(2, 23, 3),
  '1 medium apple': M(0.5, 25, 0.3),
  '1 large diet soda': M(0, 0, 0),
  '1 cup sliced pineapple': M(1, 22, 0),
  '1 cup cooked brown rice': M(5, 45, 2),
  '1 cup cooked black beans': M(15, 41, 1),
};

/** Quick-add list. Your own saved foods show above these. */
export const COMMON_FOODS: Food[] = [
  { name: 'Chicken breast, 6 oz cooked', ...M(53, 0, 6) },
  { name: 'Lean ground beef 93%, 6 oz cooked', ...M(46, 0, 14) },
  { name: 'Salmon, 6 oz cooked', ...M(38, 0, 18) },
  { name: 'Tilapia / cod, 6 oz cooked', ...M(39, 0, 3) },
  { name: 'Turkey breast deli, 4 oz', ...M(20, 3, 1) },
  { name: 'Shrimp, 6 oz cooked', ...M(41, 0, 2) },
  { name: 'Whole egg', ...M(6, 0.5, 5) },
  { name: 'Egg whites, ½ cup', ...M(13, 1, 0) },
  { name: 'Whey protein, 1 scoop', ...M(24, 3, 2) },
  { name: 'Casein protein, 1 scoop', ...M(24, 3, 1) },
  { name: 'Greek yogurt nonfat, 1 cup', ...M(23, 9, 0) },
  { name: 'Cottage cheese low-fat, 1 cup', ...M(28, 6, 5) },
  { name: 'String cheese, light, 1 stick', ...M(6, 1, 2.5) },
  { name: 'Milk 2%, 1 cup', ...M(8, 12, 5) },
  { name: 'Protein bar', ...M(20, 23, 8) },
  { name: 'Beef jerky, 1 oz', ...M(9, 3, 1) },
  { name: 'White rice, 1 cup cooked', ...M(4, 45, 0.5) },
  { name: 'Brown rice, 1 cup cooked', ...M(5, 45, 2) },
  { name: 'Oatmeal, 1 cup cooked', ...M(6, 27, 3.5) },
  { name: 'Sweet potato, medium', ...M(2, 24, 0) },
  { name: 'Potato, medium', ...M(4, 37, 0) },
  { name: 'Whole-wheat pasta, 1 cup cooked', ...M(7, 37, 1) },
  { name: 'Quinoa, 1 cup cooked', ...M(8, 39, 4) },
  { name: 'Whole-wheat bread, 1 slice', ...M(4, 12, 1) },
  { name: 'Bagel, whole-wheat', ...M(11, 55, 2) },
  { name: 'Tortilla, whole-wheat', ...M(4, 22, 3) },
  { name: 'Black beans, ½ cup', ...M(7.5, 20, 0.5) },
  { name: 'Banana, medium', ...M(1, 27, 0.4) },
  { name: 'Apple, medium', ...M(0.5, 25, 0.3) },
  { name: 'Orange, medium', ...M(1, 15, 0) },
  { name: 'Blueberries, 1 cup', ...M(1, 21, 0.5) },
  { name: 'Strawberries, 1 cup', ...M(1, 12, 0.5) },
  { name: 'Broccoli, 1 cup', ...M(2.5, 6, 0) },
  { name: 'Mixed salad, 2 cups', ...M(1, 4, 0) },
  { name: 'Green beans, 1 cup', ...M(2, 7, 0) },
  { name: 'Avocado, ½', ...M(2, 9, 15) },
  { name: 'Almonds, 1 oz', ...M(6, 6, 14) },
  { name: 'Peanut butter, 2 tbsp', ...M(7, 7, 16) },
  { name: 'Olive oil, 1 tbsp', ...M(0, 0, 14) },
  { name: 'Butter, 1 tbsp', ...M(0, 0, 11.5) },
  { name: 'Honey, 1 tbsp', ...M(0, 17, 0) },
  { name: 'Dark chocolate, 1 oz', ...M(2, 13, 12) },
  { name: 'Sports drink, 20 oz', ...M(0, 34, 0) },
  { name: 'Beer, 12 oz', ...M(1.5, 13, 0), kcal: 150 },
  { name: 'Pizza, 1 slice', ...M(12, 36, 10) },
  { name: 'Burrito bowl (chicken, rice, beans)', ...M(48, 70, 18) },
];

export interface Totals { p: number; c: number; f: number; kcal: number }
export function sumMacros(list: (Macros & { kcal?: number; n?: number })[]): Totals {
  return list.reduce<Totals>(
    (t, x) => {
      const n = x.n ?? 1;
      return { p: t.p + x.p * n, c: t.c + x.c * n, f: t.f + x.f * n, kcal: t.kcal + kcalOf(x) * n };
    },
    { p: 0, c: 0, f: 0, kcal: 0 },
  );
}
