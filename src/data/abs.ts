// "Abs Extra Credit": the Core Destroyer 8-week at-home ab program (Muscle & Strength),
// done on its own, outside the main workouts. Two sessions a week, alternating.

export type AbKind = 1 | 2;

export interface AbExercise {
  id: string;
  name: string;
  reps: [number, number] | null; // null = timed hold
  hold?: number; // seconds, for timed holds
  perSide?: boolean;
  weighted?: boolean; // log a weight (dumbbell or plate)
  muscles: string;
  cues: string[];
}

export const AB_EXERCISES: AbExercise[] = [
  {
    id: 'weighted-crunch', name: 'Weighted Crunch', reps: [10, 12], weighted: true, muscles: 'Abs',
    cues: ['Hold a dumbbell or plate on your chest', 'Curl your ribs toward your hips; lower back stays down', 'Squeeze for a second at the top, lower slowly'],
  },
  {
    id: 'rotating-mountain-climber', name: 'Rotating Mountain Climber', reps: [10, 12], perSide: true, muscles: 'Obliques, abs',
    cues: ['Start in a high plank, hands under shoulders', 'Drive each knee toward the opposite elbow', 'Keep your hips level, no piking'],
  },
  {
    id: 'seated-twist', name: 'Seated Twist', reps: [10, 12], perSide: true, weighted: true, muscles: 'Obliques',
    cues: ['Sit, lean back about 45°, feet up or lightly down', 'Rotate your chest, not just your arms', 'Hold a dumbbell to make it harder (optional)'],
  },
  {
    id: 'lying-leg-raise', name: 'Lying Leg Raise', reps: [10, 12], muscles: 'Lower abs',
    cues: ['Hands under your hips, lower back pressed down', 'Raise straight legs to vertical', 'Lower slowly and stop just above the floor'],
  },
  {
    id: 'plank', name: 'Plank', reps: null, hold: 60, muscles: 'Core',
    cues: ['Forearms under shoulders, body in one straight line', 'Squeeze glutes and brace like you’re about to be punched', 'Breathe; don’t let your hips sag'],
  },
];

export const exOf = (id: string) => AB_EXERCISES.find((e) => e.id === id)!;

export const AB_WORKOUTS = {
  1: { kind: 1 as const, title: 'Straight Sets', blurb: '3 sets of each, 60 s rest between sets', sets: 3, rest: 60 },
  2: { kind: 2 as const, title: 'Ab Blasting Circuit', blurb: 'Back-to-back, no rest. 2 min between rounds, 3 rounds', rounds: 3, roundRest: 120, work: 30 },
};

export const AB_WEEKS = 8;
export const AB_PER_WEEK = 2;
export const AB_TOTAL = AB_WEEKS * AB_PER_WEEK;

/** Circuit work time per exercise (plank gets twice as long). */
export const circuitTime = (base: number, exId: string) => (exId === 'plank' ? base * 2 : base);

export const AB_SOURCE = 'Core Destroyer: 8 Week At Home Ab Workout, by Roger “Rock” Rockridge (Muscle & Strength)';

/** Things to say on the card. Rotates by session number. */
export const AB_QUIPS = [
  'Optional. Your abs won’t tell anyone if you skip. (They will.)',
  'Bonus points. No grade, just a six-pack.',
  '10–20 minutes. Couch-adjacent.',
  'The homework nobody assigned. Do it anyway.',
  'Hidden under there somewhere. Let’s go dig.',
];
