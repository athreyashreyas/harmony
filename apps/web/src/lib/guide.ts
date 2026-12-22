// The in-app guide (Settings -> How Harmony works, and shown once after
// onboarding). Evergreen: keep this current as features land. The "What's new"
// strip at the top of the guide reads the latest release from changelog.ts, so
// that part updates itself; these sections are the lasting how-to.
//
// Each section may name one illustration, drawn by GuideScreen's GuideArt.

export type GuideArtKind = 'bloom' | 'habit' | 'areas' | 'weights' | 'weightsfine' | 'tug' | 'log' | 'sync' | 'guide' | 'reminder' | 'logo' | 'themes' | 'sort' | 'insights' | 'palette' | 'garden' | 'ritual' | 'confetti' | 'message' | 'darkthemes' | 'openworld' | 'statpop' | 'loot' | 'heat' | 'radar' | 'heist' | 'phone' | 'style' | 'city' | 'drive';

export interface GuideSection {
  id: string;
  title: string;
  /**
   * One line saying what is inside, shown on the folded row. It is all a reader
   * sees of a folded section, so it has to earn the tap on its own. The opening
   * sections are already open and need none.
   */
  summary?: string;
  body: string[];
  steps?: string[];
  art?: GuideArtKind;
  /** Part of the opening read, shown in full. See the note below. */
  essential?: boolean;
}

/**
 * The guide, in two parts.
 *
 * The first five sections are the opening read: the idea, the Bloom, tending a
 * habit, areas, and the Log. They are shown in full, and they are the whole of
 * what somebody needs before they start.
 *
 * Everything after them is folded away behind a one-line summary, opened only
 * by someone who wants it. **A new feature belongs there, not in the opening
 * read.** This screen is shown the moment onboarding ends, before anyone has
 * tended a single habit, and a wall of reading is the opposite of what Harmony
 * is for.
 *
 * Two paragraphs and three steps is the shape of a section. Anything needing
 * more than that is usually a sign the screen itself should be doing the
 * explaining.
 */
export const GUIDE: GuideSection[] = [
  {
    id: 'idea',
    title: 'The idea',
    essential: true,
    body: [
      'Harmony is built around the parts of life that matter to you, not a wall of streaks. You name those areas in your own words, tend small habits inside them, and watch a living Bloom reflect how your weeks are going.',
      'There is nothing to break and nothing to lose. A slow day is just a slow day.',
    ],
    art: 'logo',
  },
  {
    id: 'bloom',
    title: 'The Bloom',
    essential: true,
    body: [
      'Each petal is one area of life. A petal grows as you tend to that area and eases back when it goes untended. It reads your last two weeks, recalculated daily, so a single missed day never undoes things.',
      'Two things shape a petal: how much that area matters to you (areas you mark lower fill more readily, so your eye is drawn to what matters most), and how each habit is doing, by the weight you give it.',
    ],
    steps: [
      'Tap a petal, or an area chip, to focus the day on just that area.',
      'Press and hold a petal to lift the area out with the words you wrote for it.',
    ],
    art: 'bloom',
  },
  {
    id: 'tending',
    title: 'Tending habits',
    essential: true,
    body: [
      'Your habits for today sit under the Bloom. One tap marks a habit tended; tap again to undo. Press and hold a habit to leave a few words about the day.',
      'Switch between Today and All to see everything you keep, not only what is due today.',
    ],
    art: 'habit',
  },
  {
    id: 'areas',
    title: 'Areas',
    essential: true,
    body: [
      'Areas are the heart of Harmony. Give each one a colour, a note on why it matters, and a place in your priority order.',
      'Open an area to reorder the habits inside it, set how much each habit counts toward the area, and edit the area itself with the pencil.',
    ],
    steps: [
      'Drag the handle to reorder areas or habits.',
      'In an area, slide each habit to weight its share of the bloom. Equal by default.',
    ],
    art: 'weights',
  },
  {
    id: 'log',
    title: 'The Log',
    essential: true,
    body: [
      'The Log is a calm month view of what you tended to, with your notes alongside.',
      'Tap any past day to set the record straight: mark something you forgot, or unmark something you tapped by mistake.',
    ],
    art: 'log',
  },

  // Everything below is folded away by default. New features go here.
  {
    id: 'rituals',
    title: 'Rituals',
    summary: 'A few habits gathered into one flow you move through together.',
    body: [
      'A ritual gathers a few habits into a flow you move through together, like a morning routine. Name it, pick the habits in the order you do them, and it lives in the Rituals section on Home.',
      'Tap Begin and Harmony walks you through it, one calm step at a time, marking each done as you go. Rituals follow you across your devices.',
    ],
    steps: [
      'On Home, under Rituals, tap New to build one.',
      'Name it and tap habits to add them in order.',
      'Tap Begin to move through it, step by step.',
    ],
    art: 'ritual',
  },
  {
    id: 'tugs',
    title: 'Tugs',
    summary: 'The things you would like to ease off, counted honestly.',
    body: [
      'A tug is something you would like to ease off. It is never scheduled. You note it on the days it happens, and it gently pulls back that area of your bloom, so a week shows the lift and the drag, the whole honest picture.',
      'Tugs live in their own muted, outlined style so they always read as something apart, never an alarm. No shame, just truth.',
    ],
    steps: [
      'Add one with the Ease off option when creating a habit, and set how much it sets you back.',
      'Note a tug in one tap from the Tugs section on the home screen.',
    ],
    art: 'tug',
  },
  {
    id: 'insights',
    title: 'Insights',
    summary: 'A calm picture of how life is going, over any span you choose.',
    body: [
      'Your days come first, as pebbles you can tap, pinch and drag through. Below them are the hours you tend in, how each habit is taking root, the times you came back after a quiet spell, and habits that keep each other company.',
      'It is all framed around showing up, never around what was missed.',
    ],
    steps: [
      'Open Insights and tap a stack of pebbles, then "Open this day". Pinch to see weeks and months.',
      'Choose a range or an area at the top to narrow the page.',
      'Tap a habit under Taking root for its own story.',
    ],
    art: 'insights',
  },
  {
    id: 'garden',
    title: 'The Bloom garden',
    summary: 'Every week of your life, pressed and kept as its own small bloom.',
    body: [
      'Every week of your life is pressed and kept as its own small bloom. Over time they form a garden you can scroll, watching your weeks flower in the full seasons and rest in the quiet ones.',
      'It is drawn live from what you have done, so it is always honest, and it stores nothing extra as the years go by.',
    ],
    steps: [
      'Open Insights and tap Garden at the top.',
      'Scroll the grid of weeks, newest first.',
      'Tap any bloom to see which areas were flowering that week.',
    ],
    art: 'garden',
  },
  {
    id: 'reminders',
    title: 'Reminders',
    summary: 'A soft nudge at a time you choose, on the days it is due.',
    body: [
      'Give a habit a time and Harmony will send a soft nudge then, on the days it is due. There is also an optional evening note rounding up anything still unlogged.',
      'You set do-not-disturb hours, and you can mute any area. On iPhone, add Harmony to your home screen first, then turn reminders on for that device.',
    ],
  },
  {
    id: 'themes',
    title: 'Make it yours',
    summary: 'Twelve calm lights in six couples, plus Open World.',
    body: [
      'Harmony comes in twelve calm lights, arranged as six couples. Each theme has an opposite number holding the same colour at the other end of the day: Terracotta and Ember, Mango Sunshine and Lantern, Sage Grove and Forest Night, Lavender and Indigo Night, Barbie Pink and Afterparty, Eggshell and Graphite. One more couple, Golden Hour and Neon Nights, turns on Open World, which is explained below.',
      'A theme changes the colours around your habits, never the colours of your areas, so your bloom always means the same thing. Pick whichever you like and stay in it, or turn on Follow the sun and let the couple do the work: the day half from sunrise, the after-dark half once the sun goes down.',
    ],
    steps: [
      'Open Me, then Appearance, and tap any theme to switch instantly. Day on the left, after dark on the right, each pair on its own row.',
      'Terracotta is the default, and your choice is remembered across all devices, Follow the sun included.',
      'On a calm theme, turn on Little wins under Celebrations for a soft +1 as you tick a habit.',
    ],
  },
  {
    id: 'open-world',
    title: 'Open World',
    summary: 'Your real life, played as a game, with the reward the second you tick.',
    body: [
      'Open World changes how Harmony behaves, not only how it looks. Your real life is the game: you go and do a habit for real, tick it, and the reward lands that second. Nothing is played on screen. Every point comes from something you actually did.',
      'Your areas become stats and your habits become jobs, so you level up into the person your areas describe. It is all read from what you have already logged, so your history counts from day one, and going back to a calm theme leaves everything exactly as it was.',
    ],
    steps: [
      'Open Me, then Appearance, and pick Golden Hour or Neon Nights.',
      'Follow the sun works here too: Golden Hour by day, Neon Nights after dark.',
      'A short tour runs the first time. Replay it from Me, under Celebrations.',
    ],
    art: 'openworld',
  },
  {
    id: 'open-world-stats',
    title: 'XP, levels and stats',
    summary: 'What a tick earns, and how each area levels up as a stat.',
    body: [
      'Every habit you tick pays 10 XP and raises the stat for its area. A core area counts double, so a tick there is +2. Harmony gives a stat a game name when your area suggests one: reading grows Big Brain, a run grows Stamina, yoga grows Bendiness, money grows your Bag, friends grow your Squad. Anything else keeps your own word for it, and you can rename any stat from your player card.',
      'XP fills your level, and levels climb through ranks from New in Town to Main Character. XP never goes down for a missed day. Untick something by mistake and only what that tick earned comes back off.',
    ],
    art: 'statpop',
  },
  {
    id: 'open-world-city',
    title: 'Your city',
    summary: 'Every job adds a floor to a skyline that only ever grows.',
    body: [
      'The bay on your player card is built by you. Each area of life is a district, and every point its stat earns is one floor on the building going up there. Your past counts too, so the city already holds everything you have ever logged. A day off never takes a floor down. The only thing that does is unticking the job that built it.',
      'The light follows the clock: pink at dawn, bright at noon, neon after dark. Districts you have worked in today have their neon on. The buildings alternate between short and tall, so there is always a roof within reach, and when one goes on you get a postcard of it. When something good is a job or three away, your player card says so.',
    ],
    steps: [
      'Tap "Your city" on the player card, then drag along the shore.',
      'Tap a building for its name and the day it was finished, or slide the sun to change the hour.',
      'Press "Time-lapse" to watch it all go up, from your first job to today.',
    ],
    art: 'city',
  },
  {
    id: 'open-world-drive',
    title: 'The Drive',
    summary: 'A coast road and a radio to keep you company while you do the job.',
    body: [
      'Starting is usually the hard part, so the Drive makes starting small. Pick a job, pick two minutes, and set off along the coast with your own city on the horizon. The idea has a name, temptation bundling: keep something you enjoy for the times you are doing something worthwhile. Put the phone down and the road carries on without you. The clock is right even if the phone locks, though the bell can only ring while Harmony is open.',
      'Finish early, keep going, or pull over. None of it is counted and none of it costs anything. The Drive never ticks a job for you either: only you know whether it got done. The radio has four stations, all written for Harmony and played live on your phone, so no two drives sound quite the same and none of it uses data. It plays while the Drive is open.',
    ],
    steps: [
      'Tap "Drive" on the player card, then choose a job and a length.',
      'Turn the dial for another station. Slide a finger across the road to steer.',
      'Press "Job done" when you have done it.',
    ],
    art: 'drive',
  },
  {
    id: 'open-world-bonuses',
    title: 'Combos, bounties, loot and sweeps',
    summary: 'The bonuses that stack on top of a tick.',
    body: [
      'Tick habits within three minutes of each other for a combo, 5 XP extra for each. Tick each one when it is really done: there is no prize for saving them up. One habit a day carries a bounty and pays double, ringed in gold. It goes to whatever you have let slide longest, counted in the days it was due and not done, so the things you keep putting off pay the most. When everything is on time, it moves around. Now and then a tick drops loot, a crate of bonus XP that opens by itself.',
      'Clear every job on the day for a clean sweep and 50 XP, and finish every step of a ritual in a day for 25 more. Combos and loot only come from ticks made on the day itself, so filling in the Log afterwards still counts, just without those two.',
    ],
    art: 'loot',
  },
  {
    id: 'open-world-heist',
    title: 'The weekly heist and city events',
    summary: 'One big job a week, and a twist on every day.',
    body: [
      'Each Sunday a heist is planned around the habits you already have: a share of the week\'s jobs, never more than you have really been doing lately, in four stages. Every habit you tick moves it on, filled in later or not, and each stage pays, with the big score at the end. A habit added mid-week joins next week\'s plan, and one archived mid-week still counts until Saturday, so adding or archiving a habit never moves the goal. Come back after some days away and it is redrawn around the days that are left.',
      'Every day the city has an event. Rush hour pays extra for the first habit done before 9am, the night shift for the first one from 7pm, Payday tops up your first habit of the day, and lucky streets drop loot twice as often. Events only catch habits ticked on the day itself. Your player card shows today\'s.',
    ],
    art: 'heist',
  },
  {
    id: 'open-world-phone',
    title: 'Your phone, paint jobs and titles',
    summary: 'Texts about your real day, and a card that shows how far you have come.',
    body: [
      'Tap the phone on your player card for texts from the city: Radio Rani with the day\'s event and bounty, Bunty with the heist, Coach Dhillon on your week, and Future You, who quotes the reason you gave for an area back to you. Every text is written from what you actually did.',
      'Every new rank unlocks a paint job for your card, and every trophy a title to wear under your name. Pick them under Style on the player card. To call a stat something else, tap its name under Becoming: the points stay exactly where they are.',
    ],
    art: 'phone',
  },
  {
    id: 'open-world-heat',
    title: 'Rested, heat and trophies',
    summary: 'Coming back pays, tugs turn the heat up, and trophies mark the milestones.',
    body: [
      'Back after a couple of days away? The first one brings the sun up over your city, and your first three pay a rested bonus, because returning is the hard part. Noting a tug turns the heat up, shown as stars on your card. Heat cools off by itself over a week and never touches your XP.',
      'Trophies mark the milestones, over thirty of them: a first clean sweep, a bounty on something you had left for a week, an eight habit combo, a month without a tug, a thousand habits done. Locked ones show how close you are.',
    ],
    art: 'heat',
  },
  {
    id: 'open-world-radar',
    title: 'The radar and your player card',
    summary: 'Home redrawn as a map of your life, and a card of who you are becoming.',
    body: [
      "In Open World the Bloom becomes a radar. Each district is an area of your life, filling as you tend it, and today's jobs sit as blips on the rim, with the bounty as a gold diamond. Tap a district to focus the day on it, or hold it to see its stat and the reason you gave for it.",
      'Tap the card at the top of Home for your player card: each stat beside your own reason for that area, your record, and your trophies. Reminders talk the same way while you are in Open World.',
    ],
    art: 'radar',
  },
  {
    id: 'sync',
    title: 'Across your devices',
    summary: 'Works offline, and is the same on every device you sign in on.',
    body: [
      'Sign in anywhere and your areas, habits, and history are simply there, staying in sync as you go. It works offline too, and catches up when you reconnect.',
      'The dot at the top right shows where things stand. Tap it any time to sync on the spot or pick up a new version.',
    ],
    steps: [
      'Red means offline, your changes are safe on the device.',
      'Gold means syncing. Green means everything is up to date.',
    ],
    art: 'sync',
  },
  {
    id: 'yours',
    title: 'Making Harmony yours',
    summary: 'A direct line to the person who makes it.',
    body: [
      'One person makes Harmony, and Me has a direct line to them. Say so if something is broken. Say so too if the app ought to do something it does not yet. There is no need to be sure of yourself, and none to phrase it carefully.',
      'The message carries your version and the device you are holding, so you can describe what you saw and leave the rest alone. It all gets read, bugs first, and where there is an answer worth giving it comes to the email you signed up with. Writing it offline is fine: it waits on your device and goes out by itself the next time you have a connection.',
    ],
    steps: [
      'Open Me and scroll to "Make Harmony Yours".',
      'Pick whether it is something broken or an idea, then write as much or as little as you like.',
    ],
    art: 'message',
  },
];

/** The opening read: shown in full, and kept short on purpose. */
export const GUIDE_ESSENTIALS = GUIDE.filter((s) => s.essential);

/** The rest, folded behind their summaries until somebody wants them. */
export const GUIDE_MORE = GUIDE.filter((s) => !s.essential);
