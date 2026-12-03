// Ready-made swaps for when a station is taken. Exercises are grouped by movement
// pattern; `ratio` is a rough load relative to the group's first exercise, used to
// estimate a starting weight from what you lift on the original. null = bodyweight
// or too different to estimate.
import { slug } from './program';
import { GUIDES } from './guides';

export interface Alt { name: string; ratio: number | null; cues?: string[]; muscles?: string }
interface Pattern { label: string; alts: Alt[] }

const A = (name: string, ratio: number | null, cues?: string[], muscles?: string): Alt => ({ name, ratio, cues, muscles });

export const PATTERNS: Record<string, Pattern> = {
  press: { label: 'Flat press', alts: [
    A('Bench Press', 1),
    A('Dumbbell Bench Press', 0.4, ['Dumbbells over the lower chest, wrists stacked over elbows', 'Lower until the handles are level with your chest', 'Press up and slightly in without clanking the bells'], 'Chest, front delts, triceps'),
    A('Machine Chest Press', 0.9, ['Handles level with mid-chest', 'Shoulder blades back against the pad', 'Press without locking out hard; control the return'], 'Chest, front delts, triceps'),
    A('Smith Machine Bench Press', 0.9, ['Bar path straight down to mid-chest', 'Set the safety stops just above your chest', 'Elbows about 45° from your sides'], 'Chest, front delts, triceps'),
    A('Cable Chest Press', 0.6, ['Stand in a split stance, handles at chest height', 'Press forward and slightly together', 'Keep your ribs down; don’t lean into it'], 'Chest, triceps'),
    A('Push-Up', null, ['Hands just outside shoulder width, body in a straight line', 'Chest to an inch off the floor', 'Add a plate on your back or elevate your feet to make it harder'], 'Chest, triceps, core'),
  ] },
  incline: { label: 'Incline press', alts: [
    A('Incline Bench Press', 1),
    A('Incline Dumbbell Press', 0.4),
    A('Incline Smith Machine Press', 0.9, ['Bench at 30–45° under the Smith bar', 'Bar touches just below the collarbone', 'Shoulder blades pinned'], 'Upper chest, front delts, triceps'),
    A('Incline Machine Press', 0.85, ['Seat so the handles start at upper-chest height', 'Drive up and in', 'Slow on the way back'], 'Upper chest, front delts'),
    A('Low-to-High Cable Flye', 0.25, ['Pulleys at the bottom, slight bend in the elbows', 'Sweep up and together to chin height', 'Squeeze the upper chest at the top'], 'Upper chest'),
  ] },
  decline: { label: 'Decline press', alts: [
    A('Decline Smith Machine Press', 1),
    A('Decline Dumbbell Press', 0.42),
    A('Decline Bench Press', 1, ['Feet locked under the pads', 'Lower to the bottom of the chest', 'Use a spotter or safeties'], 'Lower chest, triceps'),
    A('Machine Chest Press', 0.9, ['Set the seat high so the handles line up with your lower chest', 'Press down-and-forward', 'Control the return'], 'Chest, triceps'),
    A('Dips', null),
  ] },
  fly: { label: 'Chest flye', alts: [
    A('Dumbbell Flye', 1),
    A('Incline Dumbbell Flye', 0.9),
    A('Cable Crossover', 0.8),
    A('Cable Crossover from Low Pulley', 0.7),
    A('Pec Deck', 2.4, ['Handles at chest height, slight bend in the elbows', 'Bring the pads together and squeeze', 'Let the stretch come back slowly'], 'Chest'),
  ] },
  dips: { label: 'Dips', alts: [
    A('Dips', null),
    A('Machine Dip', null, ['Sit tall, handles at your sides', 'Press down until your arms are straight', 'Slow back up to a deep stretch'], 'Triceps, lower chest'),
    A('Bench Dip', null, ['Hands on a bench behind you, feet out front', 'Lower until upper arms are parallel to the floor', 'Add a plate on your lap to make it harder'], 'Triceps'),
    A('Close-Grip Bench Press', null),
    A('Decline Dumbbell Press', null),
  ] },
  closegrip: { label: 'Close-grip press', alts: [
    A('Close-Grip Bench Press', 1),
    A('Smith Machine Close-Grip Press', 0.95, ['Hands about shoulder width on the Smith bar', 'Elbows tucked close to your sides', 'Touch the lower chest, press to lockout'], 'Triceps, inner chest'),
    A('Dips', null),
    A('Close-Grip Push-Up', null, ['Hands under your shoulders', 'Elbows brush your ribs on the way down', 'Full lockout at the top'], 'Triceps, chest'),
  ] },
  pushdown: { label: 'Triceps pushdown', alts: [
    A('Triceps Pressdown', 1),
    A('Rope Triceps Pressdown', 0.85),
    A('Reverse-Grip Pressdown', 0.7, ['Underhand grip on a straight bar', 'Elbows pinned to your sides', 'Lock out and squeeze'], 'Triceps (medial head)'),
    A('Single-Arm Cable Pressdown', 0.45, ['One handle, elbow at your side', 'Press down to full extension', 'Do both arms before the cardio'], 'Triceps'),
    A('Machine Triceps Extension', 1, ['Elbows on the pad, in line with the machine’s pivot', 'Extend fully', 'Control the return'], 'Triceps'),
  ] },
  overhead: { label: 'Overhead extension', alts: [
    A('Overhead Dumbbell Extension', 1),
    A('Overhead Cable Triceps Extension', 0.9),
    A('EZ-Bar Overhead Extension', 1.1, ['Seated, EZ bar overhead with a narrow grip', 'Lower behind your head, elbows pointing up', 'Extend without flaring the elbows'], 'Triceps (long head)'),
    A('Single-Arm Dumbbell Overhead Extension', 0.45, ['One dumbbell, elbow by your ear', 'Lower behind your head', 'Do both arms before the cardio'], 'Triceps (long head)'),
  ] },
  lyingext: { label: 'Lying extension', alts: [
    A('Lying Triceps Extension', 1),
    A('Cable Lying Triceps Extension', 0.9),
    A('Dumbbell Skull Crusher', 0.4, ['Neutral grip, a dumbbell in each hand', 'Lower beside your head by bending only the elbows', 'Extend back up'], 'Triceps'),
    A('Machine Triceps Extension', 1.1, ['Elbows on the pad, in line with the pivot', 'Extend fully', 'Control the return'], 'Triceps'),
  ] },
  crunch: { label: 'Crunch', alts: [
    A('Cable Crunch', null), A('Smith Machine Crunch', null), A('Crunch', null),
    A('Machine Crunch', null, ['Set the seat so the pads sit on your chest', 'Curl your ribs toward your hips', 'Pause and squeeze'], 'Abs'),
    A('Decline Crunch', null, ['Feet locked in, hold a plate on your chest to add load', 'Curl up, don’t yank your neck', 'Lower slowly'], 'Abs'),
    A('Ab Wheel Rollout', null, ['Kneel, hands on the wheel', 'Roll out with a braced, rounded back', 'Pull back with your abs'], 'Abs, core'),
  ] },
  legraise: { label: 'Leg raise', alts: [
    A('Hanging Leg Raise', null),
    A('Captain’s Chair Leg Raise', null, ['Back against the pad, forearms on the rests', 'Raise knees or straight legs to hip height or higher', 'No swinging'], 'Lower abs, hip flexors'),
    A('Lying Leg Raise', null, ['Hands under your hips, lower back pressed down', 'Raise straight legs to vertical', 'Lower without letting your back arch'], 'Lower abs'),
    A('Reverse Crunch', null, ['Knees bent, curl your hips up off the bench', 'Think “knees to chest”', 'Lower slowly'], 'Lower abs'),
  ] },
  oblique: { label: 'Obliques', alts: [
    A('Standing Oblique Cable Crunch', null), A('Crossover Crunch', null), A('Cable Woodchopper', null),
    A('Russian Twist', null, ['Sit back to about 45°, feet up or down', 'Rotate a plate side to side', 'Move from the ribs, not the arms'], 'Obliques'),
    A('Pallof Press', null, ['Stand side-on to a cable at chest height', 'Press the handle straight out and resist the twist', 'Hold 2 s each rep'], 'Obliques, core'),
  ] },
  thrust: { label: 'Hip thrust', alts: [
    A('Smith Machine Hip Thrust', 1),
    A('Barbell Hip Thrust', 1, ['Upper back on a bench, pad on the bar', 'Drive through your heels to full hip extension', 'Chin tucked, ribs down'], 'Glutes, hamstrings'),
    A('Hip Thrust Machine', 1, ['Belt or pad across your hips', 'Push up to full extension and pause', 'Control the way down'], 'Glutes'),
    A('Cable Pull-Through', 0.4, ['Face away from a low rope, hinge at the hips', 'Snap your hips forward to standing', 'Squeeze your glutes at the top'], 'Glutes, hamstrings'),
  ] },
  ohp: { label: 'Shoulder press', alts: [
    A('Barbell Shoulder Press', 1),
    A('Dumbbell Shoulder Press (Seated)', 0.4),
    A('Alternating Dumbbell Shoulder Press (Standing)', 0.38),
    A('Smith Machine Shoulder Press', 1, ['Seated, bar in front of your face', 'Lower to chin level', 'Press to just short of lockout'], 'Delts, triceps'),
    A('Machine Shoulder Press', 0.9, ['Handles at shoulder height', 'Press up without arching your back', 'Control the return'], 'Delts, triceps'),
    A('Arnold Press', 0.33, ['Start palms facing you at chin height', 'Rotate palms out as you press up', 'Reverse it on the way down'], 'Delts'),
  ] },
  upright: { label: 'Upright row', alts: [
    A('Smith Machine One-Arm Upright Row', 1),
    A('Dumbbell Upright Row', 1),
    A('Cable Upright Row', 1.6, ['Straight bar or rope on a low pulley', 'Pull to lower-chest height, elbows leading', 'Stop before your shoulders pinch'], 'Side delts, traps'),
    A('Barbell Upright Row', 1.8, ['Grip a little wider than shoulder width', 'Pull to lower-chest height', 'Elbows above your hands'], 'Side delts, traps'),
  ] },
  lateral: { label: 'Lateral raise', alts: [
    A('Dumbbell Lateral Raise', 1),
    A('Cable Lateral Raise', 0.6, ['Low pulley, handle in the far hand', 'Raise out to shoulder height', 'Keep tension all the way down'], 'Side delts'),
    A('Machine Lateral Raise', 2, ['Pads on the outside of your arms', 'Raise to shoulder height', 'Slow on the way down'], 'Side delts'),
  ] },
  front: { label: 'Front raise', alts: [
    A('Barbell Front Raise', 1),
    A('Cable Front Raise', 0.8),
    A('Dumbbell Front Raise', 0.45, ['One or both arms, slight elbow bend', 'Raise to eye level', 'No swinging'], 'Front delts'),
    A('Plate Front Raise', 0.9, ['Hold a plate at 3 and 9 o’clock', 'Raise to eye level', 'Lower slowly'], 'Front delts'),
  ] },
  rear: { label: 'Rear delt', alts: [
    A('Dumbbell Bent-Over Lateral Raise', 1),
    A('Lying Cable Rear Delt Flye', 0.6),
    A('Reverse Pec Deck', 2.4, ['Chest against the pad, handles at shoulder height', 'Sweep the arms back, slight elbow bend', 'Pause, then control the return'], 'Rear delts'),
    A('Face Pull', 2, ['Rope at upper-chest height', 'Pull toward your face, hands apart', 'Finish with your knuckles beside your ears'], 'Rear delts, upper back'),
  ] },
  squat: { label: 'Squat', alts: [
    A('Squat', 1),
    A('Smith Machine Squat', 0.9, ['Feet slightly in front of the bar', 'Sit down to parallel or below', 'Drive up through mid-foot'], 'Quads, glutes'),
    A('Hack Squat', 1.1, ['Shoulders under the pads, feet mid-platform', 'Lower to at least parallel', 'Don’t lock the knees hard at the top'], 'Quads, glutes'),
    A('Leg Press', 2.2),
    A('Front Squat', 0.8, ['Bar on the front delts, elbows high', 'Sit straight down between your heels', 'Stay upright'], 'Quads, glutes, core'),
    A('Goblet Squat', 0.3, ['Hold one dumbbell at your chest', 'Sit between your heels', 'Elbows inside your knees at the bottom'], 'Quads, glutes'),
  ] },
  hinge: { label: 'Hinge', alts: [
    A('Deadlift', 1),
    A('Trap Bar Deadlift', 1.05, ['Stand in the middle of the bar', 'Hips down, chest up, push the floor away', 'Lock out without leaning back'], 'Quads, hamstrings, glutes, back'),
    A('Romanian Deadlift', 0.7, ['Soft knees, push your hips back', 'Bar slides down your thighs to mid-shin', 'Drive the hips forward to stand'], 'Hamstrings, glutes'),
    A('Rack Pull', 1.15, ['Bar on the pins just below the knees', 'Brace, pull to lockout', 'Lower under control'], 'Back, glutes, hamstrings'),
    A('Dumbbell Romanian Deadlift', 0.3, ['A dumbbell in each hand', 'Hips back, slight knee bend', 'Stretch the hamstrings, then stand'], 'Hamstrings, glutes'),
  ] },
  lunge: { label: 'Lunge', alts: [
    A('Walking Lunge', 1),
    A('Reverse Lunge', 1, ['Step back and drop the back knee toward the floor', 'Front shin fairly vertical', 'Push through the front heel to return'], 'Quads, glutes'),
    A('Bulgarian Split Squat', 0.85, ['Back foot on a bench', 'Drop straight down', 'Most of the weight on the front leg'], 'Quads, glutes'),
    A('Dumbbell Step-Up', 0.9, ['Box at knee height', 'Drive through the top foot, don’t push off the floor', 'Lower slowly'], 'Quads, glutes'),
    A('Smith Machine Split Squat', 2, ['Staggered stance under the bar', 'Lower the back knee toward the floor', 'Drive up through the front foot'], 'Quads, glutes'),
  ] },
  legpress: { label: 'Leg press', alts: [
    A('Leg Press', 1),
    A('Hack Squat', 0.5, ['Shoulders under the pads, feet mid-platform', 'Lower to at least parallel', 'Don’t lock the knees hard'], 'Quads, glutes'),
    A('Smith Machine Squat', 0.4, ['Feet slightly in front of the bar', 'Sit to parallel or below', 'Drive up through mid-foot'], 'Quads, glutes'),
    A('Belt Squat', 0.5, ['Belt around your hips', 'Squat deep with an upright torso', 'Push through your whole foot'], 'Quads, glutes'),
  ] },
  legext: { label: 'Leg extension', alts: [
    A('Leg Extension', 1),
    A('Single-Leg Extension', 0.5, ['Same machine, one leg at a time', 'Pause and squeeze at the top', 'Do both legs before the cardio'], 'Quads'),
    A('Sissy Squat', null, ['Hold a support, rise onto your toes', 'Lean back as your knees travel forward', 'Go as low as you control'], 'Quads'),
    A('Goblet Squat', 0.35, ['Hold one dumbbell at your chest', 'Sit between your heels', 'Stay upright'], 'Quads, glutes'),
  ] },
  legcurl: { label: 'Leg curl', alts: [
    A('Leg Curl', 1),
    A('Seated Leg Curl', 1, ['Pad just above the ankles, thigh pad snug', 'Curl all the way back', 'Slow on the way up'], 'Hamstrings'),
    A('Single-Leg Curl', 0.5, ['One leg at a time on the curl machine', 'Full range', 'Do both legs before the cardio'], 'Hamstrings'),
    A('Stability Ball Leg Curl', null, ['Heels on the ball, hips up', 'Pull the ball in with your heels', 'Keep your hips high'], 'Hamstrings, glutes'),
  ] },
  calf: { label: 'Standing calf raise', alts: [
    A('Standing Calf Raise', 1),
    A('Donkey or Leg Press Calf Raise', 1.3),
    A('Smith Machine Calf Raise', 0.8, ['Balls of your feet on a plate or step', 'Full stretch at the bottom', 'Pause at the top'], 'Calves'),
    A('Single-Leg Dumbbell Calf Raise', 0.15, ['One foot on a step, dumbbell in the same-side hand', 'Full range, pause at the top', 'Do both legs before the cardio'], 'Calves'),
  ] },
  seatedcalf: { label: 'Seated calf raise', alts: [
    A('Seated Calf Raise', 1),
    A('Smith Machine Seated Calf Raise', 0.8, ['Seated, bar padded across your knees', 'Balls of the feet on a step', 'Full stretch, pause at the top'], 'Calves (soleus)'),
    A('Donkey or Leg Press Calf Raise', 1.6),
  ] },
  row: { label: 'Row', alts: [
    A('Barbell Bent-Over Row', 1),
    A('Dumbbell Bent-Over Row', 0.45),
    A('Seated Cable Row', 1),
    A('Incline Dumbbell Row', 0.4),
    A('T-Bar Row', 0.9, ['Chest up, hinge to about 45°', 'Pull the handle to your lower chest', 'Squeeze the shoulder blades'], 'Mid-back, lats'),
    A('Machine Row', 1, ['Chest on the pad', 'Pull elbows back past your ribs', 'Control the return'], 'Mid-back, lats'),
  ] },
  pulldown: { label: 'Pulldown', alts: [
    A('Lat Pulldown', 1),
    A('Reverse-Grip Pulldown', 1),
    A('Behind-the-Neck Pulldown', 0.85),
    A('Pull-Up', null, ['Grip a bit wider than shoulders', 'Pull your chest toward the bar', 'Use an assist machine or band if you need it'], 'Lats, biceps'),
    A('Chin-Up', null, ['Underhand grip, shoulder width', 'Chin over the bar', 'Full hang at the bottom'], 'Lats, biceps'),
    A('Single-Arm Cable Pulldown', 0.45, ['Kneel or sit under a high pulley', 'Pull the elbow down to your side', 'Do both arms before the cardio'], 'Lats'),
  ] },
  straightarm: { label: 'Straight-arm pulldown', alts: [
    A('Straight-Arm Pulldown', 1),
    A('Rope Straight-Arm Pulldown', 0.9),
    A('Dumbbell Pullover', 0.8, ['Upper back across a bench, one dumbbell over your chest', 'Lower behind your head with a slight elbow bend', 'Pull back over with your lats'], 'Lats, chest'),
    A('Machine Pullover', 1.3, ['Elbows on the pads', 'Sweep down to your sides', 'Control the stretch'], 'Lats'),
  ] },
  shrug: { label: 'Shrug', alts: [
    A('Barbell Shrug', 1),
    A('Dumbbell Shrug', 0.45),
    A('Smith Machine Behind-the-Back Shrug', 0.9),
    A('Smith Machine Shrug', 1, ['Bar in front, shoulder-width grip', 'Shrug straight up, pause', 'Lower slowly'], 'Upper traps'),
    A('Trap Bar Shrug', 1.1, ['Stand in the middle of the bar', 'Shrug straight up', 'Hold 1 s at the top'], 'Upper traps'),
  ] },
  curl: { label: 'Curl', alts: [
    A('Barbell Curl', 1),
    A('Barbell or EZ-Bar Preacher Curl', 0.8),
    A('Seated Barbell Curl', 1.05),
    A('EZ-Bar Cable Curl', 0.9),
    A('Incline Dumbbell Curl', 0.35),
    A('High Cable Curl', 0.4),
    A('Rope Cable Curl', 0.8),
    A('Dumbbell Curl', 0.42, ['Palms forward, elbows pinned', 'Curl to the shoulders and squeeze', 'Lower fully'], 'Biceps'),
    A('Machine Curl', 0.85, ['Elbows on the pad, lined up with the pivot', 'Curl all the way up', 'Slow on the way down'], 'Biceps'),
  ] },
  hammer: { label: 'Hammer / reverse curl', alts: [
    A('Dumbbell Hammer Curl', 1),
    A('Reverse-Grip Barbell Curl', 1.5),
    A('Reverse-Grip Barbell or EZ-Bar Curl', 1.5),
    A('Rope Hammer Curl', 1.7, ['Rope on a low pulley, thumbs up', 'Elbows pinned', 'Squeeze at the top'], 'Brachialis, forearms'),
    A('Cross-Body Hammer Curl', 1, ['Curl the dumbbell across your body toward the other shoulder', 'Thumbs up the whole time', 'Alternate arms'], 'Brachialis, forearms'),
  ] },
  wrist: { label: 'Wrist curl', alts: [
    A('Barbell Wrist Curl', 1),
    A('Behind-the-Back Wrist Curl', 1.2),
    A('Dumbbell Wrist Curl', 0.45, ['Forearms on your thighs, palms up', 'Let the dumbbell roll to your fingers', 'Curl it back up'], 'Forearm flexors'),
    A('Cable Wrist Curl', 0.8, ['Low pulley, straight bar, palms up', 'Full range', 'Slow and controlled'], 'Forearm flexors'),
  ] },
  revwrist: { label: 'Reverse wrist curl', alts: [
    A('Dumbbell Reverse Wrist Curl', 1),
    A('Barbell Reverse Wrist Curl', 2, ['Forearms on a bench, palms down', 'Raise the knuckles up', 'Lower slowly'], 'Forearm extensors'),
    A('Cable Reverse Wrist Curl', 1.6, ['Low pulley, straight bar, palms down', 'Lift the knuckles', 'Control the way down'], 'Forearm extensors'),
  ] },
};

// Program exercise → pattern.
const BY_ID: Record<string, string> = {};
for (const [key, p] of Object.entries(PATTERNS)) for (const a of p.alts) BY_ID[slug(a.name)] ??= key;
Object.assign(BY_ID, {
  'dips': 'dips', 'close-grip-bench-press': 'closegrip', 'leg-press': 'legpress', 'donkey-or-leg-press-calf-raise': 'calf',
  'crunch': 'crunch', 'cable-crunch': 'crunch', 'smith-machine-crunch': 'crunch', 'hanging-leg-raise': 'legraise',
  'standing-oblique-cable-crunch': 'oblique', 'crossover-crunch': 'oblique', 'cable-woodchopper': 'oblique',
  'cable-crossover': 'fly', 'cable-crossover-from-low-pulley': 'fly', 'incline-dumbbell-press': 'incline',
  'decline-dumbbell-press': 'decline', 'dumbbell-bent-over-row': 'row', 'seated-cable-row': 'row', 'incline-dumbbell-row': 'row',
});

// For exercises you added yourself: guess from the name.
const GUESS: [RegExp, string][] = [
  [/seated calf/, 'seatedcalf'], [/calf/, 'calf'], [/leg curl|hamstring curl/, 'legcurl'], [/leg ext/, 'legext'],
  [/hip thrust|glute bridge/, 'thrust'], [/leg press/, 'legpress'], [/deadlift|rdl|good morning/, 'hinge'],
  [/lunge|split squat|step.?up/, 'lunge'], [/squat/, 'squat'], [/reverse wrist/, 'revwrist'], [/wrist/, 'wrist'],
  [/hammer|reverse.*curl/, 'hammer'], [/curl/, 'curl'], [/shrug/, 'shrug'], [/upright row/, 'upright'],
  [/straight.?arm|pullover/, 'straightarm'], [/pull.?up|chin.?up|pulldown/, 'pulldown'], [/row/, 'row'],
  [/pressdown|push.?down/, 'pushdown'], [/overhead.*ext|french press/, 'overhead'], [/skull|lying.*ext/, 'lyingext'],
  [/lateral raise/, 'lateral'], [/front raise/, 'front'], [/rear delt|face pull|reverse fl/, 'rear'],
  [/shoulder press|overhead press|military|arnold/, 'ohp'], [/dip/, 'dips'], [/incline/, 'incline'], [/decline/, 'decline'],
  [/fly|flye|crossover|pec deck/, 'fly'], [/close.?grip/, 'closegrip'], [/bench|chest press|push.?up/, 'press'],
  [/leg raise|knee raise/, 'legraise'], [/oblique|wood.?chop|twist|pallof/, 'oblique'], [/crunch|ab |abs|rollout/, 'crunch'],
];

export function patternOf(id: string, name: string): string | null {
  if (BY_ID[id]) return BY_ID[id];
  const n = name.toLowerCase();
  return GUESS.find(([re]) => re.test(n))?.[1] ?? null;
}

export interface SwapOption extends Alt { id: string; cues: string[]; muscles: string }

/** Alternatives for an exercise, with cues filled in from the how-to guides where we have them. */
export function swapOptions(id: string, name: string): { pattern: string; label: string; ratio: number | null; options: SwapOption[] } | null {
  const key = patternOf(id, name);
  if (!key) return null;
  const p = PATTERNS[key];
  const self = p.alts.find((a) => slug(a.name) === id || slug(a.name) === slug(name));
  const options = p.alts
    .filter((a) => slug(a.name) !== id && slug(a.name) !== slug(name))
    .map((a) => {
      const g = GUIDES[slug(a.name)];
      return { ...a, id: slug(a.name), cues: a.cues ?? g?.cues ?? [], muscles: a.muscles ?? g?.muscles ?? '' };
    });
  return { pattern: key, label: p.label, ratio: self ? self.ratio : null, options };
}
