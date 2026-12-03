// Short form guides for every exercise and cardio move in the program.
// Keyed by the exercise slug (see slug() in program.ts).

export interface Guide {
  muscles: string;
  cues: string[];
  caution?: string;
}

export const GUIDES: Record<string, Guide> = {
  // ---------- chest ----------
  'bench-press': { muscles: 'Chest, front delts, triceps', cues: ['Shoulder blades pinched and down, slight arch, feet planted', 'Lower to mid-chest with elbows about 45° from your sides', 'Drive up and slightly back toward the rack'] },
  'incline-bench-press': { muscles: 'Upper chest, front delts, triceps', cues: ['Bench at 30–45°', 'Bar touches just below the collarbone', 'Keep your shoulder blades pinned; don’t let shoulders roll forward'] },
  'close-grip-bench-press': { muscles: 'Triceps, inner chest', cues: ['Hands about shoulder-width, not touching', 'Elbows tucked close to your sides', 'Touch lower chest, press by straightening the elbows'] },
  'incline-dumbbell-press': { muscles: 'Upper chest, front delts', cues: ['Bench at 30–45°, dumbbells start at chest level', 'Press up and slightly in; don’t clang them together', 'Control the lowering for 2 seconds'] },
  'decline-smith-machine-press': { muscles: 'Lower chest, triceps', cues: ['Set the bench to a slight decline under the bar path', 'Lower to the bottom of your chest', 'Press without locking out hard'] },
  'decline-dumbbell-press': { muscles: 'Lower chest, triceps', cues: ['Hook your legs securely before taking the weights', 'Lower to the sides of your lower chest', 'Press up in a slight arc'] },
  dips: { muscles: 'Lower chest, triceps', cues: ['Lean forward slightly to bias the chest', 'Lower until upper arms are about parallel to the floor', 'Press up without fully locking the elbows'], caution: 'Stop short of the bottom if your shoulders complain.' },
  'incline-dumbbell-flye': { muscles: 'Upper chest', cues: ['Bench at 30°, slight fixed bend in the elbows', 'Open wide until you feel a stretch across the chest', 'Hug a big tree back to the top'] },
  'dumbbell-flye': { muscles: 'Chest', cues: ['Lie flat, slight bend in the elbows the whole time', 'Lower in a wide arc to chest level', 'Squeeze the chest to bring them together'] },
  'cable-crossover': { muscles: 'Chest (inner/lower)', cues: ['Pulleys high, step forward into a split stance', 'Sweep the handles down and together in front of your hips', 'Squeeze for a beat, return slowly'] },
  'cable-crossover-from-low-pulley': { muscles: 'Upper chest', cues: ['Pulleys at the bottom, palms facing up', 'Sweep up and together to about chin height', 'Keep the elbows soft and fixed'] },

  // ---------- triceps ----------
  'triceps-pressdown': { muscles: 'Triceps', cues: ['Elbows pinned to your sides', 'Push down until arms are straight, squeeze', 'Let the bar rise only to about chest height'] },
  'rope-triceps-pressdown': { muscles: 'Triceps (lateral head)', cues: ['Elbows pinned to your sides', 'Spread the rope ends apart at the bottom', 'Control the return'] },
  'overhead-dumbbell-extension': { muscles: 'Triceps (long head)', cues: ['Hold one dumbbell overhead with both hands', 'Lower behind your head, elbows pointing up', 'Extend fully without flaring the elbows'] },
  'overhead-cable-triceps-extension': { muscles: 'Triceps (long head)', cues: ['Face away from the low or mid pulley, rope behind your head', 'Elbows point forward and stay still', 'Extend until arms are straight'] },
  'cable-lying-triceps-extension': { muscles: 'Triceps', cues: ['Lie on a bench with your head toward a low pulley', 'Upper arms angled slightly back and fixed', 'Extend the bar from forehead to over your face'] },
  'lying-triceps-extension': { muscles: 'Triceps', cues: ['EZ-bar or dumbbells, upper arms angled slightly back', 'Lower toward your forehead by bending only the elbows', 'Extend without letting the elbows flare'] },

  // ---------- abs ----------
  'cable-crunch': { muscles: 'Abs', cues: ['Kneel facing a high pulley, rope beside your head', 'Curl your ribs toward your hips; hips stay still', 'Round your spine; don’t just hinge forward'] },
  'smith-machine-hip-thrust': { muscles: 'Glutes, hamstrings', cues: ['Upper back on a bench, bar padded across your hips', 'Drive through your heels to full hip extension', 'Squeeze glutes at the top, chin tucked'] },
  crunch: { muscles: 'Abs', cues: ['Lower back stays on the floor', 'Curl shoulders up by contracting the abs', 'Don’t pull on your neck'] },
  'standing-oblique-cable-crunch': { muscles: 'Obliques', cues: ['Stand side-on to a high pulley, handle by your ear', 'Crunch sideways, bringing ribs toward hip', 'Return slowly; do both sides'] },
  'smith-machine-crunch': { muscles: 'Abs', cues: ['Lie under the bar, hands pushing it at upper chest', 'Crunch up, moving the bar by curling your torso', 'Keep the motion short and controlled'] },
  'hanging-leg-raise': { muscles: 'Lower abs, hip flexors', cues: ['Hang still, no swinging', 'Raise your legs by curling the pelvis up', 'Lower slowly under control'] },
  'crossover-crunch': { muscles: 'Abs, obliques', cues: ['Lie with knees bent, one ankle over the other knee', 'Crunch the opposite elbow toward that knee', 'Twist through the ribs, not the neck'] },
  'cable-woodchopper': { muscles: 'Obliques, core', cues: ['Stand side-on to a high pulley, arms long', 'Rotate and pull diagonally down across your body', 'Pivot your back foot; the power comes from the trunk'] },

  // ---------- shoulders ----------
  'barbell-shoulder-press': { muscles: 'Delts, triceps', cues: ['Bar at the collarbones, forearms vertical', 'Press straight up, moving your head back then through', 'Brace glutes and abs; don’t lean back'] },
  'alternating-dumbbell-shoulder-press-standing': { muscles: 'Delts, triceps, core', cues: ['Stand tall, dumbbells at shoulder height', 'Press one up while the other stays racked', 'Stay square; don’t lean to the side'] },
  'dumbbell-shoulder-press-seated': { muscles: 'Delts, triceps', cues: ['Upright bench, back against the pad', 'Press up and slightly in', 'Lower to about ear level'] },
  'smith-machine-one-arm-upright-row': { muscles: 'Side delts, traps', cues: ['Stand side-on, grip the bar with one hand', 'Pull up with the elbow leading', 'Stop at about chest height'], caution: 'Stop lower if you feel a pinch in the shoulder.' },
  'dumbbell-upright-row': { muscles: 'Side delts, traps', cues: ['Dumbbells in front of your thighs', 'Lead with the elbows, pull to chest height', 'Lower slowly'], caution: 'Stop lower if you feel a pinch in the shoulder.' },
  'dumbbell-lateral-raise': { muscles: 'Side delts', cues: ['Slight bend in the elbows, slight forward lean', 'Raise out to the sides to shoulder height', 'Pinkies slightly up; lower slowly'] },
  'barbell-front-raise': { muscles: 'Front delts', cues: ['Overhand grip, shoulder-width', 'Raise with straight arms to eye level', 'No swinging; control the way down'] },
  'cable-front-raise': { muscles: 'Front delts', cues: ['Face away from a low pulley, handle between your legs', 'Raise to eye level with straight arms', 'Lower slowly against the cable'] },
  'dumbbell-bent-over-lateral-raise': { muscles: 'Rear delts', cues: ['Hinge until your chest is nearly parallel to the floor', 'Raise the dumbbells out to the sides', 'Lead with the elbows; don’t row'] },
  'lying-cable-rear-delt-flye': { muscles: 'Rear delts', cues: ['Lie on a bench between two low pulleys, cables crossed', 'Open your arms wide to shoulder level', 'Keep a fixed bend in the elbows'] },

  // ---------- legs ----------
  squat: { muscles: 'Quads, glutes, adductors', cues: ['Bar on upper back, feet shoulder-width, toes slightly out', 'Sit down between your hips until thighs are at least parallel', 'Knees track over toes; drive up through mid-foot'] },
  deadlift: { muscles: 'Hamstrings, glutes, back', cues: ['Bar over mid-foot, shins close to the bar', 'Flat back, chest up; push the floor away', 'Lock out with your hips; don’t lean back'], caution: 'On 2–5 rep weeks, keep perfect form and don’t grind to true failure.' },
  'walking-lunge': { muscles: 'Quads, glutes', cues: ['Long step, back knee drops toward the floor', 'Front knee over the ankle, torso upright', 'Drive off the front heel into the next step'] },
  'leg-press': { muscles: 'Quads, glutes', cues: ['Feet shoulder-width, mid-platform', 'Lower until knees are near 90° without your lower back rounding off the pad', 'Press through the heels; don’t lock the knees'] },
  'leg-extension': { muscles: 'Quads', cues: ['Pad on your lower shins, knee in line with the pivot', 'Extend fully and squeeze for a beat', 'Lower slowly'] },
  'leg-curl': { muscles: 'Hamstrings', cues: ['Pad just above your heels', 'Curl all the way, hips stay down', 'Lower slowly'] },
  'standing-calf-raise': { muscles: 'Calves (gastrocnemius)', cues: ['Balls of your feet on the edge, knees straight', 'Drop the heels for a full stretch', 'Rise as high as you can, pause at the top'] },
  'seated-calf-raise': { muscles: 'Calves (soleus)', cues: ['Pad on your lower thighs, knees bent', 'Full stretch at the bottom', 'Push up high and pause'] },
  'donkey-or-leg-press-calf-raise': { muscles: 'Calves', cues: ['Hips bent (donkey machine or leg press), knees straight', 'Push through the balls of the feet', 'Full stretch and full squeeze every rep'] },

  // ---------- back & traps ----------
  'barbell-bent-over-row': { muscles: 'Lats, mid-back', cues: ['Hinge to about 45°, flat back', 'Row the bar to your lower ribs', 'Squeeze shoulder blades together; no body English'] },
  'dumbbell-bent-over-row': { muscles: 'Lats, mid-back', cues: ['One hand and knee on a bench, back flat', 'Row the dumbbell to your hip', 'Elbow close to your body'] },
  'incline-dumbbell-row': { muscles: 'Mid-back, lats', cues: ['Chest on an incline bench', 'Row both dumbbells, elbows back', 'Squeeze at the top; no bouncing off the pad'] },
  'seated-cable-row': { muscles: 'Mid-back, lats', cues: ['Sit tall, slight knee bend', 'Pull the handle to your stomach', 'Shoulders back and down; don’t rock'] },
  'barbell-shrug': { muscles: 'Upper traps', cues: ['Hold the bar at arm’s length', 'Shrug straight up toward your ears', 'Pause at the top; no rolling'] },
  'dumbbell-shrug': { muscles: 'Upper traps', cues: ['Dumbbells at your sides', 'Shrug straight up, pause', 'Lower to a full stretch'] },
  'smith-machine-behind-the-back-shrug': { muscles: 'Upper and mid traps', cues: ['Stand in front of the bar, grip it behind your back', 'Shrug up and slightly back', 'Pause, then lower fully'] },
  'lat-pulldown': { muscles: 'Lats', cues: ['Wide overhand grip, chest up', 'Pull the bar to your upper chest', 'Lead with the elbows; control the return'] },
  'reverse-grip-pulldown': { muscles: 'Lower lats, biceps', cues: ['Underhand grip, shoulder-width', 'Pull to your upper chest, elbows down and back', 'Full stretch at the top'] },
  'behind-the-neck-pulldown': { muscles: 'Lats, upper back', cues: ['Wide grip, lean forward slightly', 'Pull down behind your head to about the base of the neck', 'Move slowly and stay in a comfortable range'], caution: 'Needs good shoulder mobility. If it hurts, pull to the front instead.' },
  'straight-arm-pulldown': { muscles: 'Lats', cues: ['Face a high pulley, arms nearly straight', 'Sweep the bar down to your thighs', 'Feel it in the lats, not the triceps'] },
  'rope-straight-arm-pulldown': { muscles: 'Lats', cues: ['Rope on a high pulley, arms nearly straight', 'Sweep down and spread the rope past your hips', 'Return slowly to a full stretch'] },

  // ---------- biceps & forearms ----------
  'barbell-curl': { muscles: 'Biceps', cues: ['Elbows at your sides', 'Curl without swinging your hips', 'Lower all the way under control'] },
  'barbell-or-ez-bar-preacher-curl': { muscles: 'Biceps (short head)', cues: ['Armpits snug over the pad', 'Curl up, squeeze', 'Lower to almost straight; don’t bounce'] },
  'reverse-grip-barbell-curl': { muscles: 'Brachialis, forearms', cues: ['Overhand grip, shoulder-width', 'Curl with your elbows fixed', 'Keep the wrists straight'] },
  'reverse-grip-barbell-or-ez-bar-curl': { muscles: 'Brachialis, forearms', cues: ['Overhand grip on a barbell or EZ-bar', 'Curl with your elbows fixed', 'Keep the wrists straight'] },
  'seated-barbell-curl': { muscles: 'Biceps (top range)', cues: ['Sit on the end of a bench, bar on your thighs', 'Curl up from the thighs, squeeze hard', 'A short range is normal here'] },
  'incline-dumbbell-curl': { muscles: 'Biceps (long head)', cues: ['Bench at 45°, arms hanging straight down', 'Curl without moving your elbows forward', 'Full stretch at the bottom'] },
  'high-cable-curl': { muscles: 'Biceps (peak)', cues: ['Stand between two high pulleys, arms out to the sides', 'Curl the handles toward your ears', 'Upper arms stay level'] },
  'rope-cable-curl': { muscles: 'Biceps, brachialis', cues: ['Rope on a low pulley, neutral grip', 'Curl up with your elbows pinned', 'Squeeze and lower slowly'] },
  'ez-bar-cable-curl': { muscles: 'Biceps', cues: ['EZ-bar on a low pulley', 'Curl with your elbows at your sides', 'Constant tension; don’t rest at the bottom'] },
  'dumbbell-hammer-curl': { muscles: 'Brachialis, forearms', cues: ['Palms facing each other', 'Curl without twisting', 'Elbows stay at your sides'] },
  'barbell-wrist-curl': { muscles: 'Forearm flexors', cues: ['Forearms on your thighs or a bench, palms up', 'Let the bar roll to your fingers, then curl it up', 'Move only the wrists'] },
  'behind-the-back-wrist-curl': { muscles: 'Forearm flexors', cues: ['Stand holding a barbell behind you, palms back', 'Curl the bar up using only the wrists', 'Let it roll to the fingertips at the bottom'] },
  'dumbbell-reverse-wrist-curl': { muscles: 'Forearm extensors', cues: ['Forearms supported, palms down', 'Raise the backs of your hands', 'Light weight, full range'] },
};

export const CARDIO_GUIDES: Record<string, string[]> = {
  'KB Swing': ['Hinge at the hips, not a squat', 'Snap your hips to float the bell to chest height', 'Arms are just ropes'],
  'Goblet Squat': ['Hold a dumbbell or kettlebell at your chest', 'Squat deep, elbows inside the knees', 'Light weight, steady pace'],
  'Squat Jump': ['Quarter to half squat, then jump', 'Land softly and go straight into the next rep', 'Swing your arms for height'],
  'Box Jump': ['Pick a box you can land on softly', 'Land in a quiet half squat', 'Step down; don’t jump down'],
  'DB Step-up': ['Light dumbbells, knee-height box', 'Drive through the top foot', 'Alternate legs'],
  'BB Step-up': ['Light bar on your back, knee-height box', 'Drive through the top foot', 'Alternate legs'],
  Sprints: ['Short all-out bursts, in the gym or on a treadmill', 'Pump your arms', 'Stay tall'],
  'Running in Place': ['High knees, quick feet', 'Pump your arms', 'The simplest option when the gym is packed'],
  'Medicine Ball Slam': ['Reach the ball overhead, slam it down hard', 'Hinge to pick it up', 'Use a non-bouncing slam ball'],
  'Dumbbell Lunge': ['Light dumbbells, alternate legs', 'Back knee toward the floor', 'Keep a steady rhythm'],
  'Lunge Jumps': ['Lunge, then explode up and switch legs in the air', 'Land softly in the opposite lunge', 'Scale to alternating lunges if needed'],
  'Side-to-Side Box Shuffle': ['One foot on a low box', 'Hop across, switching feet on top', 'Stay light and quick'],
  'Sledgehammer Swing': ['Swing a sledgehammer onto a tire', 'Slide your top hand down as it falls', 'Alternate sides'],
  'Battling Ropes': ['Athletic stance, slight squat', 'Fast alternating waves', 'Keep the waves going to the anchor'],
  'Rocket Jump': ['Squat down, touch the floor', 'Explode up reaching both arms overhead', 'Land softly and repeat'],
  'Lateral Bound': ['Bound sideways off one leg', 'Land on the other leg and stick it', 'Bound back'],
  'Lateral Box Jump': ['Stand beside a low box', 'Jump sideways onto it, step off the other side', 'Repeat back and forth'],
  'Side Standing Long Jump': ['Stand side-on, jump as far sideways as you can', 'Land on both feet', 'Jump back'],
  'Mountain Climber': ['Push-up position, hips level', 'Drive the knees to your chest fast', 'Don’t pike your hips up'],
  'Jump Rope': ['Small hops on the balls of your feet', 'Turn the rope with your wrists', 'Stay relaxed'],
  'Knee Tuck Jump': ['Jump and pull both knees to your chest', 'Land softly', 'Reset briefly between reps if needed'],
  'Diagonal Bound': ['Bound forward at an angle off one leg', 'Land on the opposite leg', 'Zig-zag across the floor'],
  'Tire Flip': ['Squat low, chest against the tire', 'Drive with your legs and hips, not your back', 'Push it over'],
  'Skipping (in place)': ['Skip in place with high knees', 'Swing opposite arm and leg', 'Light and rhythmic'],
  Elliptical: ['Highest resistance you can keep up for the full minute', 'Use the handles', 'Go hard'],
  'DB Clean': ['Light dumbbells at your knees', 'Explode with your hips, catch at the shoulders', 'Lower and repeat'],
  'Smith Machine Clean': ['Light load on the Smith bar', 'Explode with your hips, flip your elbows up to catch', 'Lower under control'],
  'Step-up with Knee Raise': ['Step up onto a box', 'Drive the other knee up high at the top', 'Alternate legs'],
};
