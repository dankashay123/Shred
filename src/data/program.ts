// The 6-week program, transcribed week by week from the plan PDF.
// Rep ranges differ per exercise in some weeks (abs, calves, curls), so every
// week is listed explicitly rather than derived from a pattern.

export interface Exercise {
  id: string; // stable slug — shared across weeks so history carries over
  name: string;
  sets: number;
  reps: [number, number];
  note?: string;
}

export interface Workout {
  index: number; // 1-6
  title: string;
  focus: string; // e.g. "Multi-joint"
  exercises: Exercise[];
}

export interface Week {
  week: number; // 1-6
  phase: 1 | 2;
  dropset: boolean; // Phase 2: cardio-accelerated rest-pause dropset on the last set
  workouts: Workout[];
}

export const slug = (name: string) =>
  name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

type Row = [name: string, sets: number, reps: string, note?: string];

const ex = ([name, sets, reps, note]: Row): Exercise => {
  const [lo, hi] = reps.split('-').map(Number);
  return { id: slug(name), name, sets, reps: [lo, hi], ...(note ? { note } : {}) };
};

const TITLES = [
  'Chest · Triceps · Abs',
  'Shoulders · Legs · Calves',
  'Back · Traps · Biceps',
  'Chest · Triceps · Abs',
  'Shoulders · Legs · Calves',
  'Back · Traps · Biceps',
];

const build = (week: number, rows: Row[][]): Week => ({
  week,
  phase: week <= 3 ? 1 : 2,
  dropset: week >= 4,
  workouts: rows.map((r, i) => ({
    index: i + 1,
    title: TITLES[i],
    focus: i < 3 ? 'Multi-joint' : 'Single-joint',
    exercises: r.map(ex),
  })),
});

// ---------- Phase 1 (weeks 1-3) ----------

const p1w1 = (a: string, b = a, c = a): Row[] => [
  ['Bench Press', 4, a],
  ['Incline Dumbbell Press', 3, a],
  ['Decline Smith Machine Press', 3, a],
  ['Dips', 4, a],
  ['Close-Grip Bench Press', 4, a],
  ['Cable Crunch', 3, b],
  ['Smith Machine Hip Thrust', 3, c],
];
const p1w2 = (a: string, b: string, c: string): Row[] => [
  ['Barbell Shoulder Press', 4, a],
  ['Alternating Dumbbell Shoulder Press (Standing)', 3, a],
  ['Smith Machine One-Arm Upright Row', 3, b],
  ['Squat', 4, a],
  ['Deadlift', 3, a],
  ['Walking Lunge', 3, b],
  ['Standing Calf Raise', 3, c],
  ['Seated Calf Raise', 3, c],
];
const p1w3 = (a: string, b: string): Row[] => [
  ['Barbell Bent-Over Row', 4, a],
  ['Dumbbell Bent-Over Row', 3, a],
  ['Seated Cable Row', 3, a],
  ['Barbell Shrug', 4, a],
  ['Barbell Curl', 3, a],
  ['Barbell or EZ-Bar Preacher Curl', 3, b],
  ['Reverse-Grip Barbell Curl', 3, b],
  ['Barbell Wrist Curl', 3, b],
];
const p1w4 = (r: string): Row[] => [
  ['Incline Dumbbell Flye', 3, r],
  ['Dumbbell Flye', 3, r],
  ['Cable Crossover', 3, r],
  ['Triceps Pressdown', 3, r],
  ['Overhead Dumbbell Extension', 3, r],
  ['Cable Lying Triceps Extension', 3, r],
  ['Crunch', 3, r],
  ['Standing Oblique Cable Crunch', 3, r],
];
const p1w5 = (r: string): Row[] => [
  ['Dumbbell Lateral Raise', 3, r],
  ['Barbell Front Raise', 3, r],
  ['Dumbbell Bent-Over Lateral Raise', 3, r],
  ['Leg Extension', 4, r],
  ['Leg Curl', 4, r],
  ['Seated Calf Raise', 3, r],
  ['Donkey or Leg Press Calf Raise', 3, r],
];
const p1w6 = (r: string): Row[] => [
  ['Lat Pulldown', 3, r],
  ['Reverse-Grip Pulldown', 3, r],
  ['Straight-Arm Pulldown', 3, r],
  ['Smith Machine Behind-the-Back Shrug', 4, r],
  ['Incline Dumbbell Curl', 3, r],
  ['High Cable Curl', 3, r],
  ['Rope Cable Curl', 3, r],
  ['Dumbbell Reverse Wrist Curl', 3, r],
];

// ---------- Phase 2 (weeks 4-6) ----------

const HLR_NOTE = 'Use ankle weights or hold a dumbbell between your feet if needed';

const p2w1 = (a: string, b = a, note?: string): Row[] => [
  ['Bench Press', 4, a],
  ['Incline Bench Press', 3, a],
  ['Decline Dumbbell Press', 3, a],
  ['Dips', 4, a],
  ['Close-Grip Bench Press', 4, a],
  ['Smith Machine Crunch', 3, b],
  ['Hanging Leg Raise', 3, b, note],
];
const p2w2 = (a: string, c = a): Row[] => [
  ['Barbell Shoulder Press', 4, a],
  ['Dumbbell Shoulder Press (Seated)', 3, a],
  ['Dumbbell Upright Row', 3, a],
  ['Squat', 4, a],
  ['Deadlift', 3, a],
  ['Leg Press', 3, a],
  ['Standing Calf Raise', 3, c],
  ['Seated Calf Raise', 3, c],
];
const p2w3 = (a: string, b = a): Row[] => [
  ['Barbell Bent-Over Row', 4, a],
  ['Incline Dumbbell Row', 3, a],
  ['Seated Cable Row', 3, a],
  ['Barbell Shrug', 4, a],
  ['Barbell Curl', 3, a],
  ['Seated Barbell Curl', 3, a],
  ['Reverse-Grip Barbell or EZ-Bar Curl', 3, b],
  ['Behind-the-Back Wrist Curl', 3, b],
];
const p2w4 = (r: string): Row[] => [
  ['Cable Crossover from Low Pulley', 4, r],
  ['Cable Crossover', 3, r],
  ['Dumbbell Flye', 3, r],
  ['Overhead Cable Triceps Extension', 3, r],
  ['Lying Triceps Extension', 3, r],
  ['Rope Triceps Pressdown', 3, r],
  ['Crossover Crunch', 3, r],
  ['Cable Woodchopper', 3, r],
];
const p2w5 = (r: string): Row[] => [
  ['Dumbbell Lateral Raise', 4, r],
  ['Cable Front Raise', 3, r],
  ['Lying Cable Rear Delt Flye', 3, r],
  ['Leg Extension', 4, r],
  ['Leg Curl', 4, r],
  ['Seated Calf Raise', 3, r],
  ['Donkey or Leg Press Calf Raise', 3, r],
];
const p2w6 = (r: string): Row[] => [
  ['Lat Pulldown', 4, r],
  ['Behind-the-Neck Pulldown', 3, r],
  ['Rope Straight-Arm Pulldown', 3, r],
  ['Dumbbell Shrug', 4, r],
  ['EZ-Bar Cable Curl', 3, r],
  ['Incline Dumbbell Curl', 3, r],
  ['Dumbbell Hammer Curl', 3, r],
  ['Dumbbell Reverse Wrist Curl', 3, r],
];

export const PROGRAM: Week[] = [
  build(1, [p1w1('9-11'), p1w2('9-11', '9-11', '9-11'), p1w3('9-11', '9-11'), p1w4('12-15'), p1w5('12-15'), p1w6('12-15')]),
  build(2, [p1w1('6-8', '7-8', '7-8'), p1w2('6-8', '6-8', '7-8'), p1w3('6-8', '6-8'), p1w4('16-20'), p1w5('16-20'), p1w6('16-20')]),
  build(3, [p1w1('2-5', '5-6', '5-6'), p1w2('2-5', '4-5', '5-6'), p1w3('2-5', '4-5'), p1w4('21-30'), p1w5('21-30'), p1w6('21-30')]),
  build(4, [p2w1('9-11'), p2w2('9-11'), p2w3('9-11'), p2w4('12-15'), p2w5('12-15'), p2w6('12-15')]),
  build(5, [p2w1('6-8', '7-8', HLR_NOTE), p2w2('6-8', '7-8'), p2w3('6-8'), p2w4('16-20'), p2w5('16-20'), p2w6('16-20')]),
  build(6, [p2w1('2-5', '4-5', HLR_NOTE), p2w2('2-5', '4-5'), p2w3('2-5', '4-5'), p2w4('21-30'), p2w5('21-30'), p2w6('21-30')]),
];

export const TOTAL_WORKOUTS = PROGRAM.length * 6;

export const getWorkout = (week: number, index: number) =>
  PROGRAM[week - 1].workouts[index - 1];

export const CARDIO_OPTIONS = [
  'KB Swing', 'Goblet Squat', 'Squat Jump', 'Box Jump', 'DB Step-up', 'BB Step-up',
  'Sprints', 'Running in Place', 'Medicine Ball Slam', 'Dumbbell Lunge', 'Lunge Jumps',
  'Side-to-Side Box Shuffle', 'Sledgehammer Swing', 'Battling Ropes', 'Rocket Jump',
  'Lateral Bound', 'Lateral Box Jump', 'Side Standing Long Jump', 'Mountain Climber',
  'Jump Rope', 'Knee Tuck Jump', 'Diagonal Bound', 'Tire Flip', 'Skipping (in place)',
  'Elliptical', 'DB Clean', 'Smith Machine Clean', 'Step-up with Knee Raise',
];

export const DROPSET_HOW =
  'Take the last set to failure. Rack it and run in place 15–20 s. Pick it back up and rep to failure again. ' +
  'Drop the weight 20–30% and go to failure one more time.';
