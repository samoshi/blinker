/* Blinker Hub core. Pure data, links, save and scoring. No DOM. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.BlinkerCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var VERSION = 1;
  var STORE_KEY = 'blinker-hub-v1';
  var STORE_BACKUP = 'blinker-hub-v1:backup';
  var MAX_RES = 600000;
  var MIN_TIME = 500;

  var GAMES = [
    { id: 'egg', name: 'Egg Sprint', blurb: 'Hover or hold the egg. Buy upgrades. Most coins in 45 seconds wins.', length: '45 s', mode: 'score', duration: 45000, maxRes: 1000000000, price: 0, accent: '#ffc072' },
    { id: 'beat', name: 'Beat Blink', blurb: 'Four lanes, falling notes and five short songs. Hit the notes on the beat. Rebinds and touch taps welcome.', length: '10 to 15 s', mode: 'score', duration: 15000, maxRes: 1600, price: 0, accent: '#8af7ff' },
    { id: 'wisp', name: 'Wisp Catch', blurb: 'Tap drifting wisps before they fade. Gold ones are worth five.', length: '30 s', mode: 'score', duration: 30000, maxRes: 500, price: 0, accent: '#b79bff' },
    { id: 'frog', name: 'Frog & Palette', blurb: 'Catch fireflies and paint Catnap with one frog or two on this screen. Fastest finish wins.', length: '16 drops', mode: 'time', duration: 0, maxRes: MAX_RES, price: 0, accent: '#8affc1' },
    { id: 'echo', name: 'Echo', blurb: 'Watch the pads, repeat the growing echo. Three lives, eight rounds.', length: 'about 65 s', mode: 'score', duration: 90000, maxRes: 2000, price: 180, accent: '#ff9ecb' }
  ];

  var DARES = [
    { id: 'squats5', name: '5 squats', text: 'Do 5 squats before the blinker.', mode: 'time', price: 0, accent: '#ffd28a', stakePhrase: 'does 5 squats' },
    { id: 'jacks10', name: '10 jumping jacks', text: 'Do 10 jumping jacks before the blinker.', mode: 'time', price: 0, accent: '#8af7ff', stakePhrase: 'does 10 jumping jacks' },
    { id: 'hold5', name: 'Hold it up 5 s', text: 'Hold the blinker up for 5 seconds, then blink.', mode: 'hold', min: 5000, price: 0, accent: '#ff9ecb', stakePhrase: 'holds the blinker up for 5 seconds' },
    { id: 'balance10', name: 'Balance 10 s', text: 'Balance on one leg for 10 seconds, then blink.', mode: 'hold', min: 10000, price: 0, accent: '#b79bff', stakePhrase: 'balances on one leg for 10 seconds' },
    { id: 'pushups5', name: '5 push ups', text: 'Do 5 push ups before the blinker.', mode: 'time', price: 0, accent: '#ffd661', stakePhrase: 'does 5 push ups' },
    { id: 'lunges10', name: '10 lunges', text: 'Do 10 lunges, 5 on each leg, before the blinker.', mode: 'time', price: 70, accent: '#ffb39b', stakePhrase: 'does 10 lunges, 5 on each leg' },
    { id: 'wallsit20', name: 'Wall sit 20 s', text: 'Wall sit for 20 seconds, then blink.', mode: 'hold', min: 20000, price: 90, accent: '#ffd661', stakePhrase: 'does a 20 second wall sit' },
    { id: 'march20', name: '20 march steps', text: 'Do 20 marching steps before the blinker.', mode: 'time', price: 110, accent: '#c4a0ff', stakePhrase: 'does 20 marching steps' }
  ];

  var STAKES = [
    { id: 'first', label: 'Loser hits their blinker first', clause: 'hits the blinker first.' },
    { id: 'squats5', label: 'Loser does 5 squats before their blinker' },
    { id: 'jacks10', label: 'Loser does 10 jumping jacks before their blinker' },
    { id: 'pushups5', label: 'Loser does 5 push ups before their blinker' },
    { id: 'hold5', label: 'Loser holds the blinker up for 5 seconds' },
    { id: 'wheel', label: 'Wheel picks the loser\'s dare' }
  ];

  var THEMES = [
    { id: 'midnight', name: 'Midnight', price: 0, rarity: 'common', desc: 'The original deep blue night.' },
    { id: 'sunset', name: 'Sunset', price: 0, rarity: 'common', desc: 'Warm rose and amber on a dark room.' },
    { id: 'forest', name: 'Forest', price: 0, rarity: 'common', desc: 'Deep green and mint glow.' },
    { id: 'arcade', name: 'Arcade', price: 0, rarity: 'common', desc: 'Dark violet with bright cabinet colors.' },
    { id: 'ember', name: 'Ember', price: 60, rarity: 'common', desc: 'Copper, peach and low firelight.' },
    { id: 'tide', name: 'Tide', price: 80, rarity: 'rare', desc: 'Dark teal with sea-glass light.' },
    { id: 'heather', name: 'Heather', price: 100, rarity: 'rare', desc: 'Blackberry and soft lilac.' },
    { id: 'gilded', name: 'Gilded', price: 140, rarity: 'legendary', desc: 'Near-black with old gold.' }
  ];

  var LOOKS = [
    { id: 'classic', name: 'Classic', price: 0, desc: 'The bright open eye from the invitation.' },
    { id: 'sleepy', name: 'Sleepy Lash', price: 40, desc: 'Half closed, fully unbothered.' },
    { id: 'starstruck', name: 'Starstruck', price: 60, desc: 'A little star in the pupil.' },
    { id: 'goldlash', name: 'Gold Lash', price: 90, desc: 'Warm gold lids and a bright rim.' },
    { id: 'crescent', name: 'Crescent', price: 120, desc: 'A violet moon eye.' }
  ];

  var PINS = [
    { id: 'none', name: 'No pin', price: 0, desc: 'Keep the profile strip clean.' },
    { id: 'lucky', name: 'Lucky Star', price: 35, desc: 'A small gold star pin.' },
    { id: 'heart', name: 'Ember Heart', price: 55, desc: 'A warm pink heart pin.' },
    { id: 'crown', name: 'Gold Crown', price: 90, desc: 'For the person with the most bragging rights.' }
  ];

  var BACKGROUNDS = [
    { id: 'night', name: 'Night Stars', price: 0, rarity: 'common', desc: 'The default dark sky with drifting stars.' },
    { id: 'emberhaze', name: 'Ember Haze', price: 60, rarity: 'common', desc: 'Warm copper glow behind the dark sky.' },
    { id: 'aurora', name: 'Aurora Veil', price: 80, rarity: 'rare', desc: 'Slow ribbons of violet and teal light.' },
    { id: 'tideglass', name: 'Tide Glass', price: 120, rarity: 'epic', desc: 'Deep ocean glow with glassy blue light.' }
  ];

  var EGG_THEMES = [
    { id: 'sunny', name: 'Sunny Shell', price: 0, rarity: 'common', desc: 'The classic warm golden egg.' },
    { id: 'mint', name: 'Mint Shell', price: 60, rarity: 'rare', desc: 'Cool sea-glass green shell.' },
    { id: 'ember', name: 'Ember Shell', price: 100, rarity: 'epic', desc: 'Dark fire shell with a hot glow.' }
  ];

  var EGG_HATS = [
    { id: 'none', name: 'No hat', price: 0, rarity: 'common', desc: 'Keep the egg plain.' },
    { id: 'bow', name: 'Blink Bow', price: 40, rarity: 'common', desc: 'A small pink bow on top.' },
    { id: 'crown', name: 'Egg Crown', price: 80, rarity: 'rare', desc: 'A tiny gold crown for a very good egg.' },
    { id: 'halo', name: 'Golden Halo', price: 120, rarity: 'legendary', desc: 'A glowing ring above the shell.' }
  ];

  var GAME_THEMES = [
    { id: 'egg-sunny', game: 'egg', name: 'Sunny Shell', price: 0, rarity: 'common', desc: 'Default Egg Sprint look.' },
    { id: 'egg-ember', game: 'egg', name: 'Ember Hatch', price: 70, rarity: 'common', desc: 'Warm orange lights in Egg Sprint.' },
    { id: 'egg-royal', game: 'egg', name: 'Royal Hatch', price: 110, rarity: 'epic', desc: 'Amethyst and gold Egg Sprint.' },
    { id: 'beat-neon', game: 'beat', name: 'Neon Grid', price: 0, rarity: 'common', desc: 'Default Beat Blink look.' },
    { id: 'beat-violet', game: 'beat', name: 'Violet Pulse', price: 80, rarity: 'rare', desc: 'Purple lanes and pink notes.' },
    { id: 'beat-synth', game: 'beat', name: 'Synth Sunset', price: 110, rarity: 'epic', desc: 'Hot orange and magenta lanes.' },
    { id: 'wisp-moon', game: 'wisp', name: 'Moon Wisps', price: 0, rarity: 'common', desc: 'Default Wisp Catch look.' },
    { id: 'wisp-forest', game: 'wisp', name: 'Forest Wisps', price: 70, rarity: 'common', desc: 'Mint fireflies in a dark green night.' },
    { id: 'wisp-rose', game: 'wisp', name: 'Rose Wisps', price: 90, rarity: 'rare', desc: 'Pink and violet twilight.' },
    { id: 'frog-pond', game: 'frog', name: 'Pond Blue', price: 0, rarity: 'common', desc: 'Default Frog & Palette look.' },
    { id: 'frog-sunset', game: 'frog', name: 'Sunset Pond', price: 70, rarity: 'common', desc: 'Warm dusk around the pond.' },
    { id: 'frog-mint', game: 'frog', name: 'Mint Marsh', price: 90, rarity: 'rare', desc: 'Deep green reeds and mint water.' }
  ];
  var GAME_THEME_GAMES = ['egg', 'beat', 'wisp', 'frog'];
  var DEFAULT_GAME_THEMES = { egg: 'egg-sunny', beat: 'beat-neon', wisp: 'wisp-moon', frog: 'frog-pond' };
  var LOOT_BOX = { price: 100, refunds: { common: 15, rare: 30, epic: 55, legendary: 80 } };
  var MAX_AVATAR_BYTES = 200 * 1024;
  var DEFAULT_FAB = { x: 14, y: 84 };

  var PET_RARITIES = [
    { id: 'common', name: 'Common', odds: 0.55, color: '#b8b6cc' },
    { id: 'rare', name: 'Rare', odds: 0.30, color: '#8af7ff' },
    { id: 'epic', name: 'Epic', odds: 0.12, color: '#b79bff' },
    { id: 'legendary', name: 'Legendary', odds: 0.03, color: '#ffd28a' }
  ];
  var PET_SLOTS = [
    { id: 'companion', name: 'Companion', desc: 'Walks or floats beside your avatar.' },
    { id: 'hat', name: 'Hat or accessory', desc: 'Drawn on your avatar.' },
    { id: 'pfp', name: 'Profile buddy', desc: 'Sits next to your profile picture.' }
  ];
  var PETS = [
    { id: 'pip', name: 'Pip', rarity: 'common', slots: ['companion'], desc: 'A round pond blob who hops along beside you.' },
    { id: 'moth', name: 'Dusk Moth', rarity: 'common', slots: ['companion'], desc: 'A soft moth who flutters near your shoulder.' },
    { id: 'beanie', name: 'Cozy Beanie', rarity: 'common', slots: ['hat'], desc: 'A knitted cap with a tiny star.' },
    { id: 'dot', name: 'Dot', rarity: 'common', slots: ['pfp'], desc: 'A tiny star buddy who sits by your picture.' },
    { id: 'sable', name: 'Sable', rarity: 'rare', slots: ['companion'], desc: 'A small ghost cat who floats along.' },
    { id: 'sprout', name: 'Leaf Sprout', rarity: 'rare', slots: ['hat'], desc: 'A green sprout that grows on your head.' },
    { id: 'lantern', name: 'Little Lantern', rarity: 'rare', slots: ['pfp'], desc: 'A warm lantern that glows by your picture.' },
    { id: 'koi', name: 'Koi', rarity: 'rare', slots: ['companion'], desc: 'A bright koi who swims through the air.' },
    { id: 'nimbus', name: 'Nimbus', rarity: 'epic', slots: ['companion'], desc: 'A small cloud who drifts with you and rains sparkles.' },
    { id: 'astro', name: 'Astro', rarity: 'epic', slots: ['hat', 'pfp'], desc: 'A star helmet for your head and a tiny astronaut pal for your picture.' },
    { id: 'emberfox', name: 'Emberfox', rarity: 'epic', slots: ['companion'], desc: 'A copper fox with a tail like a flame.' },
    { id: 'celest', name: 'Celest', rarity: 'legendary', slots: ['companion', 'hat', 'pfp'], desc: 'A golden eye spirit who fits every slot.' }
  ];
  var GACHA = { single: 150, ten: 1200, refund: 40, maxLevel: 5 };

  var BADGES = [
    { id: 'firstRun', name: 'First Run', desc: 'Finish one run.', icon: 'play' },
    { id: 'firstWin', name: 'First Win', desc: 'Win one challenge.', icon: 'win' },
    { id: 'goldenEgg', name: 'Golden Egg', desc: 'Open a golden egg in Egg Sprint.', icon: 'egg' },
    { id: 'wheelie', name: 'Wheelie', desc: 'Finish a dare.', icon: 'wheel' },
    { id: 'duelist', name: 'Duelist', desc: 'Win five challenges.', icon: 'swords' }
  ];

  /* Short original 4K chiptune charts. No copyrighted audio: the notes and melodies are made in code. */
  var BEAT_NOTES = 40;
  var BEAT_LEADIN = 1400;
  var BEAT_ENDPAD = 900;
  var BEAT_DEFAULT_KEYS = ['d', 'f', 'j', 'k'];
  var BEAT_WINDOWS = { perfect: 60, great: 110, good: 160, miss: 160 };
  var BEAT_POINTS = { perfect: 40, great: 25, good: 10, miss: 0 };
  var BEAT_ACC = { perfect: 100, great: 70, good: 40, miss: 0 };
  var BEAT_SONGS = [
    { id: 'blinkmas', title: 'We Wish You a Merry Blinkmas', bpm: 138, pattern: '0123210301232102012103210123210210123210', melody: [76, 79, 84, 79, 76, 72, 74, 76, 79, 81, 79, 76, 74, 72, 74, 79], bass: [48, 48, 45, 43, 48, 48, 41, 43] },
    { id: 'jingle', title: 'Jingle Blinks', bpm: 146, pattern: '0011223322103321011223322101123232100123', melody: [72, 76, 79, 76, 72, 74, 76, 79, 81, 84, 81, 79, 76, 74, 72, 74], bass: [48, 43, 45, 41, 48, 43, 45, 41] },
    { id: 'silent', title: 'Silent Blink', bpm: 96, pattern: '0123321001122103022113320123321010232301', melody: [69, 72, 76, 81, 76, 72, 69, 71, 74, 79, 74, 71, 69, 72, 76, 79], bass: [45, 45, 41, 40, 45, 45, 41, 38] },
    { id: 'sleigh', title: 'Sleigh Bells Blink', bpm: 126, pattern: '0312203113200213301223011230032121033012', melody: [79, 76, 72, 76, 79, 84, 81, 79, 76, 74, 72, 74, 76, 79, 76, 72], bass: [43, 43, 48, 43, 45, 45, 41, 43] },
    { id: 'pudding', title: 'Figgy Blink Pudding', bpm: 112, pattern: '0102121323032101021213232010123201213210', melody: [74, 77, 81, 77, 74, 72, 69, 72, 74, 77, 79, 81, 79, 77, 74, 72], bass: [50, 50, 45, 47, 50, 50, 43, 45] }
  ];
  var DARE_BY_ID = {};
  DARES.forEach(function (d) { DARE_BY_ID[d.id] = d; });
  var BEAT_SONG_BY_ID = {};
  BEAT_SONGS.forEach(function (s) { BEAT_SONG_BY_ID[s.id] = s; });
  var GAME_BY_ID = {};
  GAMES.forEach(function (g) { GAME_BY_ID[g.id] = g; });
  var STAKE_BY_ID = {};
  STAKES.forEach(function (s) { STAKE_BY_ID[s.id] = s; });
  var THEME_BY_ID = {};
  THEMES.forEach(function (t) { THEME_BY_ID[t.id] = t; });
  var LOOK_BY_ID = {};
  LOOKS.forEach(function (l) { LOOK_BY_ID[l.id] = l; });
  var PIN_BY_ID = {};
  PINS.forEach(function (p) { PIN_BY_ID[p.id] = p; });
  var BACKGROUND_BY_ID = {};
  BACKGROUNDS.forEach(function (b) { BACKGROUND_BY_ID[b.id] = b; });
  var EGG_THEME_BY_ID = {};
  EGG_THEMES.forEach(function (t) { EGG_THEME_BY_ID[t.id] = t; });
  var EGG_HAT_BY_ID = {};
  EGG_HATS.forEach(function (h) { EGG_HAT_BY_ID[h.id] = h; });
  var GAME_THEME_BY_ID = {};
  GAME_THEMES.forEach(function (t) { GAME_THEME_BY_ID[t.id] = t; });
  var BADGE_BY_ID = {};
  BADGES.forEach(function (b) { BADGE_BY_ID[b.id] = b; });
  var PET_BY_ID = {};
  PETS.forEach(function (p) { PET_BY_ID[p.id] = p; });
  var PET_RARITY_BY_ID = {};
  PET_RARITIES.forEach(function (r) { PET_RARITY_BY_ID[r.id] = r; });
  var PET_SLOT_BY_ID = {};
  PET_SLOTS.forEach(function (s) { PET_SLOT_BY_ID[s.id] = s; });

  function cleanName(value, max) {
    var limit = max || 24;
    return String(value == null ? '' : value)
      .replace(/[\u0000-\u001f\u007f]/g, '')
      .trim()
      .slice(0, limit);
  }

  function isInt(n) {
    return typeof n === 'number' && isFinite(n) && Math.floor(n) === n;
  }

  function clampInt(n, lo, hi, fallback) {
    n = Number(n);
    if (!isFinite(n)) return fallback;
    n = Math.floor(n);
    return Math.min(hi, Math.max(lo, n));
  }

  function itemIdFor(kind, id) {
    if (kind === 'theme') return 'theme:' + id;
    if (kind === 'look') return 'look:' + id;
    if (kind === 'pin') return 'pin:' + id;
    if (kind === 'background') return 'background:' + id;
    if (kind === 'gameTheme') return 'gameTheme:' + id;
    if (kind === 'eggTheme') return 'eggTheme:' + id;
    if (kind === 'eggHat') return 'eggHat:' + id;
    if (kind === 'dare') return 'dare:' + id;
    if (kind === 'game') return 'game:' + id;
    return '';
  }

  function findItem(itemId) {
    var p = String(itemId || '').split(':');
    var list = p[0] === 'theme' ? THEMES : p[0] === 'look' ? LOOKS : p[0] === 'pin' ? PINS :
      p[0] === 'background' ? BACKGROUNDS : p[0] === 'gameTheme' ? GAME_THEMES :
      p[0] === 'eggTheme' ? EGG_THEMES : p[0] === 'eggHat' ? EGG_HATS :
      p[0] === 'dare' ? DARES : p[0] === 'game' ? GAMES : null;
    if (!list) return null;
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === p[1]) {
        return { kind: p[0], id: p[1], item: list[i], itemId: p[0] + ':' + p[1] };
      }
    }
    return null;
  }

  function defaultPets() {
    return { seed: 0, owned: {}, equipped: { companion: '', hat: '', pfp: '' }, freeDay: '', pulls: 0 };
  }

  function defaultLootBox() {
    return { seed: 0, pulls: 0 };
  }

  function defaultCosmetics() {
    return { background: 'night', eggTheme: 'sunny', eggHat: 'none', gameThemes: { egg: 'egg-sunny', beat: 'beat-neon', wisp: 'wisp-moon', frog: 'frog-pond' } };
  }

  function mergeLootBox(raw) {
    var out = defaultLootBox();
    if (!isObject(raw)) { out.seed = newSeed32(); return out; }
    var seed = Math.floor(Number(raw.seed));
    out.seed = (isFinite(seed) && seed > 0 && seed <= 4294967295) ? seed : newSeed32();
    out.pulls = Math.max(0, Math.floor(Number(raw.pulls) || 0));
    return out;
  }

  function newSeed32() {
    var a = new Uint32Array(randomBytes(4).buffer);
    return (a[0] >>> 0) || 1;
  }

  function mergePets(raw) {
    var out = defaultPets();
    if (!isObject(raw)) { out.seed = newSeed32(); return out; }
    var seed = Math.floor(Number(raw.seed));
    out.seed = (isFinite(seed) && seed > 0 && seed <= 4294967295) ? seed : newSeed32();
    if (isObject(raw.owned)) {
      Object.keys(raw.owned).forEach(function (id) {
        if (!PET_BY_ID[id]) return;
        var lv = Math.floor(Number(raw.owned[id]));
        out.owned[id] = Math.max(1, Math.min(GACHA.maxLevel, isFinite(lv) && lv > 0 ? lv : 1));
      });
    }
    if (isObject(raw.equipped)) {
      PET_SLOTS.forEach(function (s) {
        var id = String(raw.equipped[s.id] || '');
        if (PET_BY_ID[id] && out.owned[id] && PET_BY_ID[id].slots.indexOf(s.id) >= 0) out.equipped[s.id] = id;
      });
    }
    out.freeDay = /^\d{4}-\d{2}-\d{2}$/.test(String(raw.freeDay || '')) ? String(raw.freeDay) : '';
    out.pulls = Math.max(0, Math.floor(Number(raw.pulls) || 0));
    return out;
  }

  function defaultState() {
    return {
      v: VERSION,
      profile: { name: '' },
      tokens: 0,
      owned: [],
      equipped: { theme: 'midnight', look: 'classic', pin: 'none' },
      cosmetics: defaultCosmetics(),
      pets: defaultPets(),
      lootBox: defaultLootBox(),
      best: { egg: 0, beat: 0, wisp: 0, frog: 0, echo: 0 },
      beatBest: {},
      beatKeys: BEAT_DEFAULT_KEYS.slice(),
      stats: { runs: 0, dareRuns: 0, goldenEggs: 0, duels: 0, wins: 0, losses: 0, draws: 0, challengesSent: 0 },
      badges: [],
      ledger: {},
      outgoing: {},
      incoming: {},
      ui: { sound: false, youBtn: null }
    };
  }

  function isObject(v) {
    return !!v && typeof v === 'object' && !Array.isArray(v);
  }

  function mergeState(raw) {
    var base = defaultState();
    var out = {};
    var k;
    for (k in base) out[k] = base[k];
    for (k in raw) out[k] = raw[k];
    out.v = VERSION;
    out.profile = Object.assign({}, base.profile, isObject(raw.profile) ? raw.profile : {});
    out.profile.name = cleanName(out.profile.name);
    out.equipped = Object.assign({}, base.equipped, isObject(raw.equipped) ? raw.equipped : {});
    out.best = Object.assign({}, base.best, isObject(raw.best) ? raw.best : {});
    GAMES.forEach(function (g) { out.best[g.id] = Math.max(0, Math.floor(Number(out.best[g.id]) || 0)); });
    out.beatBest = {};
    if (isObject(raw.beatBest)) {
      BEAT_SONGS.forEach(function (song) {
        var v = Math.max(0, Math.floor(Number(raw.beatBest[song.id]) || 0));
        if (v > 0) out.beatBest[song.id] = Math.min(1600, v);
      });
    }
    var keySrc = Array.isArray(raw.beatKeys) ? raw.beatKeys : [];
    out.beatKeys = BEAT_DEFAULT_KEYS.map(function (def, i) {
      var k = typeof keySrc[i] === 'string' ? keySrc[i].trim().toLowerCase().slice(0, 12) : '';
      return k || def;
    });
    out.stats = Object.assign({}, base.stats, isObject(raw.stats) ? raw.stats : {});
    Object.keys(base.stats).forEach(function (s) { out.stats[s] = Math.max(0, Math.floor(Number(out.stats[s]) || 0)); });
    out.ui = Object.assign({}, base.ui, isObject(raw.ui) ? raw.ui : {});
    out.tokens = Math.max(0, Math.floor(Number(raw.tokens) || 0));
    out.owned = Array.isArray(raw.owned) ? raw.owned.filter(function (x) { return typeof x === 'string' && !!findItem(x); }) : [];
    out.owned = out.owned.filter(function (x, i) { return out.owned.indexOf(x) === i; });
    out.badges = Array.isArray(raw.badges) ? raw.badges.filter(function (x) { return typeof x === 'string'; }) : [];
    out.ledger = isObject(raw.ledger) ? raw.ledger : {};
    out.outgoing = isObject(raw.outgoing) ? raw.outgoing : {};
    out.incoming = isObject(raw.incoming) ? raw.incoming : {};
    if (!THEME_BY_ID[out.equipped.theme] || !itemOwned(out, 'theme:' + out.equipped.theme)) out.equipped.theme = 'midnight';
    if (!LOOK_BY_ID[out.equipped.look] || !itemOwned(out, 'look:' + out.equipped.look)) out.equipped.look = 'classic';
    if (!PIN_BY_ID[out.equipped.pin] || !itemOwned(out, 'pin:' + out.equipped.pin)) out.equipped.pin = 'none';
    var cosm = Object.assign({}, defaultCosmetics(), isObject(raw.cosmetics) ? raw.cosmetics : {});
    if (!BACKGROUND_BY_ID[cosm.background] || !itemOwned(out, 'background:' + cosm.background)) cosm.background = 'night';
    if (!EGG_THEME_BY_ID[cosm.eggTheme] || !itemOwned(out, 'eggTheme:' + cosm.eggTheme)) cosm.eggTheme = 'sunny';
    if (!EGG_HAT_BY_ID[cosm.eggHat] || !itemOwned(out, 'eggHat:' + cosm.eggHat)) cosm.eggHat = 'none';
    var gtRaw = isObject(cosm.gameThemes) ? cosm.gameThemes : {};
    cosm.gameThemes = {};
    GAME_THEME_GAMES.forEach(function (game) {
      var gtid = String(gtRaw[game] || '');
      var gt = GAME_THEME_BY_ID[gtid];
      if (!gt || gt.game !== game || !itemOwned(out, 'gameTheme:' + gtid)) gtid = DEFAULT_GAME_THEMES[game];
      cosm.gameThemes[game] = gtid;
    });
    out.cosmetics = cosm;
    out.pets = mergePets(raw.pets);
    out.lootBox = mergeLootBox(raw.lootBox);
    var yb = out.ui && out.ui.youBtn;
    if (isObject(yb) && isFinite(Number(yb.x)) && isFinite(Number(yb.y))) {
      out.ui.youBtn = { x: Math.max(0, Math.min(10000, Math.round(Number(yb.x)))), y: Math.max(0, Math.min(10000, Math.round(Number(yb.y)))) };
    } else {
      out.ui.youBtn = null;
    }
    return out;
  }

  function loadState(storage) {
    var result = { state: defaultState(), fresh: false, corrupt: false, backup: false, persistent: true };
    if (!storage) { result.persistent = false; return result; }
    var raw;
    try { raw = storage.getItem(STORE_KEY); }
    catch (e) { result.persistent = false; return result; }
    if (raw == null) { result.fresh = true; return result; }
    try {
      var parsed = JSON.parse(raw);
      if (!isObject(parsed)) throw new Error('save is not an object');
      result.state = mergeState(parsed);
    } catch (e) {
      result.corrupt = true;
      try { storage.setItem(STORE_BACKUP, raw); result.backup = true; } catch (e2) {}
      result.state = defaultState();
    }
    return result;
  }

  function saveState(storage, state) {
    if (!storage) return false;
    try { storage.setItem(STORE_KEY, JSON.stringify(state)); return true; }
    catch (e) { return false; }
  }

  function itemOwned(state, itemId) {
    var found = findItem(itemId);
    if (!found) return false;
    if (Number(found.item.price) === 0) return true;
    return Array.isArray(state.owned) && state.owned.indexOf(itemId) >= 0;
  }

  function buy(state, itemId) {
    var found = findItem(itemId);
    if (!found) return { ok: false, reason: 'unknown' };
    if (itemOwned(state, itemId)) return { ok: false, reason: 'owned', item: found };
    if (state.tokens < found.item.price) return { ok: false, reason: 'tokens', item: found, missing: found.item.price - state.tokens };
    state.tokens -= found.item.price;
    state.owned.push(itemId);
    return { ok: true, item: found, spent: found.item.price };
  }

  function equip(state, kind, id) {
    if (kind === 'theme' && !THEME_BY_ID[id]) return false;
    if (kind === 'look' && !LOOK_BY_ID[id]) return false;
    if (kind === 'pin' && !PIN_BY_ID[id]) return false;
    if (kind === 'background' && !BACKGROUND_BY_ID[id]) return false;
    if (kind === 'eggTheme' && !EGG_THEME_BY_ID[id]) return false;
    if (kind === 'eggHat' && !EGG_HAT_BY_ID[id]) return false;
    if (kind === 'gameTheme') {
      var gt = GAME_THEME_BY_ID[id];
      if (!gt) return false;
      if (!itemOwned(state, itemIdFor(kind, id))) return false;
      if (!isObject(state.cosmetics)) state.cosmetics = defaultCosmetics();
      if (!isObject(state.cosmetics.gameThemes)) state.cosmetics.gameThemes = {};
      state.cosmetics.gameThemes[gt.game] = id;
      return true;
    }
    if (kind === 'background' || kind === 'eggTheme' || kind === 'eggHat') {
      if (!itemOwned(state, itemIdFor(kind, id))) return false;
      if (!isObject(state.cosmetics)) state.cosmetics = defaultCosmetics();
      state.cosmetics[kind] = id;
      return true;
    }
    if (kind !== 'theme' && kind !== 'look' && kind !== 'pin') return false;
    if (!itemOwned(state, itemIdFor(kind, id))) return false;
    state.equipped[kind] = id;
    return true;
  }

  var DEFAULT_EQUIPPED = { theme: 'midnight', look: 'classic', pin: 'none' };
  var DEFAULT_COSMETIC_SLOTS = { background: 'night', eggTheme: 'sunny', eggHat: 'none' };
  function unequip(state, kind, id) {
    if (!state) return false;
    if (kind === 'gameTheme') {
      var gt = GAME_THEME_BY_ID[id];
      if (!gt || !isObject(state.cosmetics)) return false;
      if (!isObject(state.cosmetics.gameThemes)) state.cosmetics.gameThemes = {};
      if (state.cosmetics.gameThemes[gt.game] !== id) return false;
      state.cosmetics.gameThemes[gt.game] = DEFAULT_GAME_THEMES[gt.game];
      return true;
    }
    if (DEFAULT_COSMETIC_SLOTS[kind]) {
      if (!isObject(state.cosmetics)) return false;
      if (state.cosmetics[kind] === DEFAULT_COSMETIC_SLOTS[kind]) return false;
      state.cosmetics[kind] = DEFAULT_COSMETIC_SLOTS[kind];
      return true;
    }
    if (!DEFAULT_EQUIPPED[kind] || !isObject(state.equipped)) return false;
    if (state.equipped[kind] === DEFAULT_EQUIPPED[kind]) return false;
    state.equipped[kind] = DEFAULT_EQUIPPED[kind];
    return true;
  }

  function rarityOf(kind, item) {
    if (item && item.rarity) return item.rarity;
    if (!item || Number(item.price) === 0) return 'common';
    if (Number(item.price) >= 100) return 'epic';
    if (Number(item.price) >= 60) return 'rare';
    return 'common';
  }

  function lootPool() {
    var out = [];
    function add(kind, list) {
      list.forEach(function (it) {
        if (!(Number(it.price) > 0)) return;
        var rarity = rarityOf(kind, it);
        out.push({ kind: kind, id: it.id, itemId: itemIdFor(kind, it.id), name: it.name, desc: it.desc || '', rarity: rarity, price: Number(it.price) || 0, game: it.game || '', item: it });
      });
    }
    add('theme', THEMES);
    add('background', BACKGROUNDS);
    add('gameTheme', GAME_THEMES);
    add('eggTheme', EGG_THEMES);
    add('eggHat', EGG_HATS);
    return out;
  }

  function lootOdds() {
    var pool = lootPool();
    return PET_RARITIES.map(function (r) {
      var items = pool.filter(function (x) { return x.rarity === r.id; });
      return {
        id: r.id, name: r.name, odds: r.odds, color: r.color, count: items.length,
        items: items.map(function (x) { return { kind: x.kind, id: x.id, itemId: x.itemId, name: x.name, odds: items.length ? r.odds / items.length : 0 }; })
      };
    });
  }

  function pullLootBox(state, opts) {
    opts = opts || {};
    if (!state.lootBox || !isObject(state.lootBox)) state.lootBox = mergeLootBox(null);
    var cost = LOOT_BOX.price;
    if (state.tokens < cost) return { ok: false, reason: 'tokens', missing: cost - state.tokens, cost: cost };
    if (!state.lootBox.seed) state.lootBox.seed = newSeed32();
    var rng = mulberry32(state.lootBox.seed);
    var rarity = pickPetRarity(rng);
    var list = lootPool().filter(function (x) { return x.rarity === rarity.id; });
    if (!list.length) list = lootPool();
    var pick = list[Math.min(list.length - 1, Math.floor(rng() * list.length))];
    state.tokens -= cost;
    var duplicate = itemOwned(state, pick.itemId);
    var refund = 0;
    if (!duplicate) {
      if (!Array.isArray(state.owned)) state.owned = [];
      state.owned.push(pick.itemId);
    } else {
      refund = LOOT_BOX.refunds[rarity.id] || 0;
      state.tokens += refund;
    }
    state.lootBox.pulls += 1;
    state.lootBox.seed = Math.floor(rng() * 4294967296) >>> 0 || newSeed32();
    return { ok: true, item: pick, rarity: rarity.id, duplicate: duplicate, isNew: !duplicate, refund: refund, cost: cost, tokens: state.tokens };
  }

  function checkAvatarDataUrl(value) {
    if (typeof value !== 'string' || !/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(value)) {
      return { ok: false, error: 'Photo must be a PNG, JPG or WebP image.', bytes: 0 };
    }
    var b64 = value.slice(value.indexOf(',') + 1);
    var pad = /=+$/.test(b64) ? (b64.match(/=+$/) || [''])[0].length : 0;
    var bytes = Math.floor(b64.length * 3 / 4) - pad;
    if (bytes > MAX_AVATAR_BYTES) return { ok: false, error: 'Photo is too large. Keep it under 200 KB.', bytes: bytes, max: MAX_AVATAR_BYTES };
    return { ok: true, bytes: bytes };
  }

  function clampFabPos(pos, viewW, viewH, size) {
    var s = Math.max(24, Number(size) || 56);
    var w = Math.max(s, Number(viewW) || 390);
    var h = Math.max(s, Number(viewH) || 844);
    var x = pos && isFinite(Number(pos.x)) ? Number(pos.x) : DEFAULT_FAB.x;
    var y = pos && isFinite(Number(pos.y)) ? Number(pos.y) : DEFAULT_FAB.y;
    return { x: Math.max(0, Math.min(Math.round(w - s), Math.round(x))), y: Math.max(0, Math.min(Math.round(h - s), Math.round(y))) };
  }

  function gachaOdds() {
    var rarities = [], pets = [];
    PET_RARITIES.forEach(function (r) {
      var list = PETS.filter(function (p) { return p.rarity === r.id; });
      rarities.push({ id: r.id, name: r.name, odds: r.odds, color: r.color, count: list.length });
      list.forEach(function (p) {
        pets.push({ id: p.id, name: p.name, rarity: r.id, odds: r.odds / list.length, slots: p.slots.slice() });
      });
    });
    return { rarities: rarities, pets: pets };
  }

  function petsByRarity(rarityId) {
    return PETS.filter(function (p) { return p.rarity === rarityId; });
  }

  function petFreeAvailable(state, date) {
    var day = date || dateKey();
    return !state.pets || state.pets.freeDay !== day;
  }

  function pickPetRarity(rng) {
    var x = rng(), total = 0;
    for (var i = 0; i < PET_RARITIES.length; i++) {
      total += PET_RARITIES[i].odds;
      if (x < total) return PET_RARITIES[i];
    }
    return PET_RARITIES[PET_RARITIES.length - 1];
  }

  function pullGacha(state, opts) {
    opts = opts || {};
    if (!state.pets || !isObject(state.pets)) state.pets = mergePets(null);
    var day = opts.date || dateKey();
    var free = !!opts.free;
    var count = free ? 1 : (opts.count === 10 ? 10 : 1);
    if (free && state.pets.freeDay === day) return { ok: false, reason: 'free-used' };
    var cost = free ? 0 : (count === 10 ? GACHA.ten : GACHA.single);
    if (!free && state.tokens < cost) return { ok: false, reason: 'tokens', missing: cost - state.tokens, cost: cost };
    if (!state.pets.seed) state.pets.seed = newSeed32();
    var rng = mulberry32(state.pets.seed);
    if (!free) state.tokens -= cost;
    if (free) state.pets.freeDay = day;
    var results = [], refund = 0;
    for (var i = 0; i < count; i++) {
      var rarity = pickPetRarity(rng);
      var list = petsByRarity(rarity.id);
      var pet = list[Math.min(list.length - 1, Math.floor(rng() * list.length))];
      var item = { petId: pet.id, rarity: rarity.id, duplicate: false, isNew: true, level: 1, leveled: false, refund: 0 };
      if (state.pets.owned[pet.id]) {
        item.duplicate = true;
        item.isNew = false;
        var lv = state.pets.owned[pet.id];
        if (lv < GACHA.maxLevel) {
          lv += 1;
          state.pets.owned[pet.id] = lv;
          item.level = lv; item.leveled = true;
        } else {
          item.level = lv;
          item.refund = GACHA.refund;
          refund += GACHA.refund;
        }
      } else {
        state.pets.owned[pet.id] = 1;
      }
      results.push(item);
    }
    state.pets.pulls += count;
    if (refund) state.tokens += refund;
    state.pets.seed = Math.floor(rng() * 4294967296) >>> 0 || newSeed32();
    return { ok: true, results: results, cost: cost, refund: refund, free: free, tokens: state.tokens };
  }

  function equipPet(state, slot, petId) {
    if (PET_SLOTS.indexOf(PET_SLOT_BY_ID[slot]) < 0) return false;
    if (!state.pets || !isObject(state.pets.equipped)) return false;
    if (!petId) { state.pets.equipped[slot] = ''; return true; }
    var pet = PET_BY_ID[petId];
    if (!pet || !state.pets.owned[petId] || pet.slots.indexOf(slot) < 0) return false;
    state.pets.equipped[slot] = petId;
    return true;
  }

  function unlockedGames(state) {
    return GAMES.filter(function (g) { return itemOwned(state, 'game:' + g.id); });
  }

  function unlockedDares(state) {
    return DARES.filter(function (d) { return itemOwned(state, 'dare:' + d.id); });
  }

  function stakeInfo(stakeId) {
    if (stakeId === 'first') return { id: 'first', label: STAKE_BY_ID.first.label, clause: STAKE_BY_ID.first.clause };
    var d = DARE_BY_ID[stakeId];
    if (!d) return null;
    var clause = d.stakePhrase + ', then hits the blinker first.';
    return { id: d.id, label: 'Loser ' + d.stakePhrase + ', then hits the blinker first', clause: clause };
  }

  function stakeClause(stakeId) {
    var info = stakeInfo(stakeId);
    return info ? info.clause : '';
  }

  function resultModeForGame(gameId) {
    var g = GAME_BY_ID[gameId];
    return g ? g.mode : null;
  }

  function resultModeForDare(dareId) {
    var d = DARE_BY_ID[dareId];
    return d ? d.mode : null;
  }

  function resBounds(mode, dareId) {
    if (mode === 'score') return { lo: 0, hi: 1000000000 };
    if (mode === 'time') return { lo: MIN_TIME, hi: MAX_RES };
    if (mode === 'hold') {
      var d = DARE_BY_ID[dareId];
      return { lo: d ? d.min : 5000, hi: MAX_RES };
    }
    return null;
  }

  function gameBounds(gameId) {
    var g = GAME_BY_ID[gameId];
    if (!g) return null;
    if (g.mode === 'score') return { lo: 0, hi: g.maxRes };
    return resBounds(g.mode, null);
  }

  function randomBytes(n) {
    var a = new Uint8Array(n);
    var c = typeof globalThis !== 'undefined' ? globalThis.crypto : null;
    if (c && c.getRandomValues) c.getRandomValues(a);
    else for (var i = 0; i < n; i++) a[i] = Math.floor(Math.random() * 256);
    return a;
  }

  function bytesToB64url(bytes) {
    var s = '';
    for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  }

  function b64urlToBytes(str) {
    str = String(str).replace(/-/g, '+').replace(/_/g, '/');
    while (str.length % 4) str += '=';
    var bin = atob(str);
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function utf8Encode(s) {
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(s);
    var esc = unescape(encodeURIComponent(s));
    var a = new Uint8Array(esc.length);
    for (var i = 0; i < esc.length; i++) a[i] = esc.charCodeAt(i);
    return a;
  }

  function utf8Decode(bytes) {
    if (typeof TextDecoder !== 'undefined') return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    var s = '';
    for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return decodeURIComponent(escape(s));
  }

  function randomId() {
    return bytesToB64url(randomBytes(12));
  }

  function randomIndex(n) {
    if (!isInt(n) || n <= 0) return 0;
    var limit = Math.floor(0x100000000 / n) * n;
    var a = new Uint32Array(1);
    var c = typeof globalThis !== 'undefined' ? globalThis.crypto : null;
    var x;
    if (c && c.getRandomValues) {
      do { c.getRandomValues(a); x = a[0]; } while (x >= limit);
      return x % n;
    }
    return Math.floor(Math.random() * n);
  }

  function beatChart(songId) {
    var song = BEAT_SONG_BY_ID[songId];
    if (!song) return null;
    var stepMs = 30000 / song.bpm;
    var notes = [];
    for (var i = 0; i < BEAT_NOTES; i++) {
      var lane = parseInt(song.pattern.charAt(i), 10);
      notes.push({ i: i, lane: isInt(lane) && lane >= 0 && lane <= 3 ? lane : i % 4, timeMs: BEAT_LEADIN + i * stepMs });
    }
    var durationMs = Math.round(BEAT_LEADIN + (BEAT_NOTES - 1) * stepMs + BEAT_ENDPAD);
    return { song: song, notes: notes, stepMs: stepMs, durationMs: durationMs, total: BEAT_NOTES, maxScore: BEAT_NOTES * BEAT_POINTS.perfect };
  }

  function beatJudge(deltaMs) {
    var a = Math.abs(Number(deltaMs));
    if (!isFinite(a)) return null;
    if (a <= BEAT_WINDOWS.perfect) return { grade: 'perfect', points: BEAT_POINTS.perfect, accuracy: BEAT_ACC.perfect };
    if (a <= BEAT_WINDOWS.great) return { grade: 'great', points: BEAT_POINTS.great, accuracy: BEAT_ACC.great };
    if (a <= BEAT_WINDOWS.good) return { grade: 'good', points: BEAT_POINTS.good, accuracy: BEAT_ACC.good };
    return null;
  }

  function beatScore(judgments) {
    var counts = { perfect: 0, great: 0, good: 0, miss: 0 };
    var score = 0, combo = 0, maxCombo = 0, accSum = 0, total = 0;
    (judgments || []).forEach(function (j) {
      var g = typeof j === 'string' ? j : (j && j.grade);
      if (g !== 'perfect' && g !== 'great' && g !== 'good' && g !== 'miss') return;
      counts[g]++;
      total++;
      score += BEAT_POINTS[g];
      accSum += BEAT_ACC[g];
      if (g === 'miss') combo = 0;
      else { combo++; if (combo > maxCombo) maxCombo = combo; }
    });
    var accuracy = total ? Math.round((accSum / total) * 10) / 10 : 0;
    return { score: score, accuracy: accuracy, combo: maxCombo, maxCombo: maxCombo, counts: counts, hits: total - counts.miss, misses: counts.miss };
  }

  function beatBestUpdate(state, songId, score) {
    if (!BEAT_SONG_BY_ID[songId] || !state) return { ok: false, newBest: false, best: 0 };
    if (!isObject(state.beatBest)) state.beatBest = {};
    var val = clampInt(score, 0, 1600, 0);
    var prev = Math.max(0, Math.floor(Number(state.beatBest[songId]) || 0));
    if (val > prev) { state.beatBest[songId] = val; return { ok: true, newBest: true, best: val, prev: prev }; }
    return { ok: true, newBest: false, best: prev, prev: prev };
  }

  /* Tap once to start a hold dare timer, tap again to stop it. Pure state step for tests. */
  function dareTapAction(dare, tapState, clockMs) {
    var now = Math.max(0, Number(clockMs) || 0);
    if (!dare) return { action: 'none', running: false, startedAt: 0, elapsedMs: 0 };
    if (dare.mode !== 'hold') return { action: 'stop', running: false, startedAt: 0, elapsedMs: Math.floor(now) };
    if (!tapState || !tapState.running) {
      return { action: 'start', running: true, startedAt: now, elapsedMs: 0 };
    }
    var held = Math.max(0, Math.floor(now - (Number(tapState.startedAt) || 0)));
    if (held < dare.min) return { action: 'early', running: false, startedAt: 0, elapsedMs: held, min: dare.min };
    if (held > MAX_RES) return { action: 'long', running: false, startedAt: 0, elapsedMs: held, min: dare.min };
    return { action: 'finish', running: false, startedAt: 0, elapsedMs: held, min: dare.min };
  }

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function normalizeToken(raw) {
    if (!isObject(raw)) return { ok: false, error: 'This challenge link is not valid.' };
    if (raw.v !== 1) return { ok: false, error: 'This challenge link uses a version this page does not know.' };
    var kind = raw.kind;
    if (kind !== 'game' && kind !== 'dare') return { ok: false, error: 'This challenge link has no known game or dare.' };
    var key = String(raw.key || '');
    if (kind === 'game' && !GAME_BY_ID[key]) return { ok: false, error: 'This challenge link has no known game.' };
    if (kind === 'dare' && !DARE_BY_ID[key]) return { ok: false, error: 'This challenge link has no known dare.' };
    var id = String(raw.id || '');
    if (!/^[A-Za-z0-9_-]{16}$/.test(id)) return { ok: false, error: 'This challenge link has no valid id.' };
    var stake = String(raw.stake || 'first');
    if (stake === 'wheel' || !stakeInfo(stake)) return { ok: false, error: 'This challenge link has no known stake.' };
    var mode = kind === 'game' ? resultModeForGame(key) : resultModeForDare(key);
    var bounds = kind === 'game' ? gameBounds(key) : resBounds(mode, key);
    if (!isInt(raw.res) || raw.res < bounds.lo || raw.res > bounds.hi) return { ok: false, error: 'This challenge result is out of range.' };
    if (kind === 'game' && (!isInt(raw.seed) || raw.seed < 0 || raw.seed > 4294967295)) return { ok: false, error: 'This challenge link has no valid seed.' };
    var token = {
      v: 1,
      id: id,
      kind: kind,
      key: key,
      from: cleanName(raw.from) || 'a friend',
      to: cleanName(raw.to) || 'Someone',
      stake: stake,
      res: raw.res
    };
    if (kind === 'game') token.seed = raw.seed >>> 0;
    return { ok: true, token: token, mode: mode };
  }

  function encodeToken(raw) {
    var n = normalizeToken(raw);
    if (!n.ok) throw new Error(n.error);
    return bytesToB64url(utf8Encode(JSON.stringify(n.token)));
  }

  function decodeToken(str) {
    if (typeof str !== 'string' || !str || str.length > 2000 || !/^[A-Za-z0-9_-]+$/.test(str)) {
      return { ok: false, error: 'This challenge link is not valid.' };
    }
    var raw;
    try { raw = JSON.parse(utf8Decode(b64urlToBytes(str))); }
    catch (e) { return { ok: false, error: 'This challenge link is not valid.' }; }
    var n = normalizeToken(raw);
    if (!n.ok) return n;
    n.raw = str;
    return n;
  }

  function modeLabel(mode) {
    return mode === 'score' ? 'Higher score wins' : mode === 'time' ? 'Lower time wins' : 'Longer hold wins';
  }

  function titleFor(kind, key) {
    if (kind === 'game' && GAME_BY_ID[key]) return GAME_BY_ID[key].name;
    if (kind === 'dare' && DARE_BY_ID[key]) return DARE_BY_ID[key].name;
    return 'Challenge';
  }

  function promptFor(kind, key) {
    if (kind === 'game' && GAME_BY_ID[key]) return GAME_BY_ID[key].blurb;
    if (kind === 'dare' && DARE_BY_ID[key]) return DARE_BY_ID[key].text;
    return '';
  }

  function formatResultValue(mode, value, withUnit) {
    if (mode === 'score') return String(Math.round(value)) + (withUnit ? ' pts' : '');
    return (value / 1000).toFixed(2) + ' s';
  }

  function compareResults(token, b) {
    var mode = token.kind === 'game' ? resultModeForGame(token.key) : resultModeForDare(token.key);
    var bounds = token.kind === 'game' ? gameBounds(token.key) : resBounds(mode, token.key);
    if (!isInt(b) || b < bounds.lo || b > bounds.hi) return { ok: false, error: 'That result is out of range for this challenge.' };
    var a = token.res;
    var winner;
    if (a === b) winner = 't';
    else if (mode === 'time') winner = a < b ? 'a' : 'b';
    else winner = a > b ? 'a' : 'b';
    return { ok: true, winner: winner, a: a, b: b, mode: mode };
  }

  function resultText(token, winner, b) {
    var a = token.res;
    var mode = token.kind === 'game' ? resultModeForGame(token.key) : resultModeForDare(token.key);
    if (winner === 't') {
      return 'Draw, ' + formatResultValue(mode, a, false) +
        ' to ' + formatResultValue(mode, b, false) +
        '. Both hit the blinker at the same time.';
    }
    var aWon = winner === 'a';
    var winName = aWon ? token.from : token.to;
    var loseName = aWon ? token.to : token.from;
    var winVal = aWon ? a : b;
    var loseVal = aWon ? b : a;
    return winName + ' wins ' + formatResultValue(mode, winVal, false) + ' to ' + formatResultValue(mode, loseVal, false) + '. ' +
      loseName + ' ' + stakeClause(token.stake);
  }

  function resultTextKnownWinner(token, winner) {
    if (winner === 't') return token.from + ' and ' + token.to + ' drew. Both hit the blinker at the same time.';
    if (winner === 'a') return token.from + ' won. ' + token.to + ' ' + stakeClause(token.stake);
    return token.to + ' won. ' + token.from + ' ' + stakeClause(token.stake);
  }

  function makeManualResult(id, b) {
    return 'bcduel:1:' + id + ':' + Math.floor(b);
  }

  function parseManualResult(text) {
    var m = String(text || '').match(/bcduel:1:([A-Za-z0-9_-]{16}):(\d{1,9})/);
    if (!m) return null;
    var b = parseInt(m[2], 10);
    if (!isFinite(b)) return null;
    return { id: m[1], b: b };
  }

  function parseRoute(hash) {
    var raw = String(hash || '').replace(/^#\/?/, '').split('?')[0];
    var parts = raw.split('/').filter(function (p) { return p.length > 0; });
    try { parts = parts.map(function (p) { return decodeURIComponent(p); }); } catch (e) { return { name: 'home' }; }
    if (!parts.length || parts[0] === 'home') return { name: 'home' };
    if (parts[0] === 'checkpoint') return { name: 'checkpoint' };
    if (parts[0] === 'arcade') {
      if (!parts[1]) return { name: 'arcade' };
      var gameRoute = { name: 'game', param: parts[1] };
      var qi = String(hash || '').indexOf('?');
      if (qi >= 0) {
        var q = {};
        new URLSearchParams(String(hash).slice(qi + 1)).forEach(function (v, k) { q[k] = v; });
        gameRoute.query = q;
      }
      return gameRoute;
    }
    if (parts[0] === 'challenges') {
      if (parts[1] === 'new') {
        if ((parts[2] === 'game' || parts[2] === 'dare') && parts[3]) return { name: 'compose', kind: parts[2], param: parts[3] };
        return { name: 'compose', kind: '', param: '' };
      }
      return { name: 'challenges' };
    }
    if (parts[0] === 'c' && parts[1]) return { name: 'challenge', token: parts[1] };
    if (parts[0] === 'wheel') return { name: 'wheel' };
    if (parts[0] === 'dare' && parts[1]) return { name: 'dare', param: parts[1] };
    if (parts[0] === 'upgrades') return { name: 'upgrades' };
    if (parts[0] === 'gacha') return { name: 'gacha' };
    if (parts[0] === 'you') return { name: 'you' };
    if (parts[0] === 'login') return { name: 'login' };
    if (parts[0] === 'friends') return { name: 'friends' };
    if (parts[0] === 'u' && parts[1]) return { name: 'user', param: parts[1] };
    return { name: 'home', unknown: true };
  }

  function dateKey(date) {
    var d = date || new Date();
    function pad(n) { return n < 10 ? '0' + n : String(n); }
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  function addTokens(state, key, amount, reason, awards) {
    if (!key || state.ledger[key]) return 0;
    state.ledger[key] = amount;
    state.tokens += amount;
    awards.push({ key: key, reason: reason, amount: amount });
    return amount;
  }

  function recomputeBadges(state) {
    var s = state.stats;
    var checks = {
      firstRun: s.runs >= 1,
      firstWin: s.wins >= 1,
      goldenEgg: s.goldenEggs >= 1,
      wheelie: s.dareRuns >= 1,
      duelist: s.wins >= 5
    };
    var newly = [];
    BADGES.forEach(function (b) {
      if (checks[b.id] && state.badges.indexOf(b.id) < 0) {
        state.badges.push(b.id);
        newly.push(b.id);
      }
    });
    return newly;
  }

  function recordSoloGame(state, gameId, score, date, extra) {
    var game = GAME_BY_ID[gameId];
    if (!game) return { ok: false, error: 'Unknown game.' };
    var awards = [];
    var mode = game.mode;
    var bounds = gameBounds(gameId);
    score = Math.floor(Number(score));
    if (!isFinite(score) || score < bounds.lo || score > bounds.hi) return { ok: false, error: 'Score out of range.' };
    var day = date || dateKey();
    state.stats.runs++;
    extra = extra || {};
    if (gameId === 'egg') state.stats.goldenEggs += Math.max(0, Math.floor(Number(extra.golden) || 0));
    var firstKey = 'daily:' + day + ':game:' + gameId + ':first';
    if (!state.ledger[firstKey]) addTokens(state, firstKey, 8, 'first-run', awards);
    else addTokens(state, 'daily:' + day + ':game:' + gameId + ':later:' + state.stats.runs, 2, 'later-run', awards);
    var prevBest = state.best[gameId];
    var newBest = mode === 'time' ? (!prevBest || score < prevBest) : score > prevBest;
    if (newBest) {
      state.best[gameId] = score;
      addTokens(state, 'daily:' + day + ':pb:' + gameId, 5, 'new-best', awards);
    }
    var badges = recomputeBadges(state);
    return { ok: true, awards: awards, newBest: newBest, best: state.best[gameId], badges: badges };
  }

  function recordSoloDare(state, dareId, resultMs, date) {
    var dare = DARE_BY_ID[dareId];
    if (!dare) return { ok: false, error: 'Unknown dare.' };
    var bounds = resBounds(dare.mode, dareId);
    resultMs = Math.floor(Number(resultMs));
    if (!isFinite(resultMs) || resultMs < bounds.lo || resultMs > bounds.hi) return { ok: false, error: 'Dare result out of range.' };
    var day = date || dateKey();
    var awards = [];
    state.stats.dareRuns++;
    var firstKey = 'daily:' + day + ':dare:' + dareId + ':first';
    if (!state.ledger[firstKey]) addTokens(state, firstKey, 6, 'first-dare', awards);
    else addTokens(state, 'daily:' + day + ':dare:' + dareId + ':later:' + state.stats.dareRuns, 1, 'later-dare', awards);
    var badges = recomputeBadges(state);
    return { ok: true, awards: awards, badges: badges };
  }

  function sendCount(state, day) {
    var prefix = 'send:' + day + ':';
    var n = 0;
    Object.keys(state.ledger).forEach(function (k) { if (k.indexOf(prefix) === 0) n++; });
    return n;
  }

  function createChallengeAwards(state, id, date) {
    var day = date || dateKey();
    var awards = [];
    state.stats.runs++;
    state.stats.challengesSent++;
    addTokens(state, 'ch:' + id + ':sendbase', 8, 'challenge-run', awards);
    if (sendCount(state, day) < 3) addTokens(state, 'send:' + day + ':' + id, 5, 'send-bonus', awards);
    var badges = recomputeBadges(state);
    return { ok: true, awards: awards, badges: badges };
  }

  function incomingRecord(state, token, b, winner, nowMs) {
    return {
      v: 1,
      id: token.id,
      token: encodeToken(token),
      myRes: b,
      winner: winner,
      at: nowMs || Date.now(),
      ntfyPosted: false,
      abacusPosted: false
    };
  }

  function applyReceived(state, token, b, date, nowMs) {
    if (state.incoming[token.id] && state.incoming[token.id].at) {
      return { ok: true, already: true, record: state.incoming[token.id], awards: [], badges: [] };
    }
    var cmp = compareResults(token, b);
    if (!cmp.ok) return cmp;
    var day = date || dateKey();
    var awards = [];
    state.stats.duels++;
    if (cmp.winner === 'b') state.stats.wins++;
    else if (cmp.winner === 'a') state.stats.losses++;
    else state.stats.draws++;
    addTokens(state, 'ch:' + token.id + ':recv', 15, 'challenge-done', awards);
    if (cmp.winner === 'b') addTokens(state, 'ch:' + token.id + ':rwin', 10, 'challenge-win', awards);
    var record = incomingRecord(state, token, b, cmp.winner, nowMs);
    state.incoming[token.id] = record;
    var badges = recomputeBadges(state);
    return { ok: true, already: false, record: record, awards: awards, badges: badges, winner: cmp.winner };
  }

  function outgoingRecord(token, tokenString, nowMs) {
    return {
      v: 1,
      id: token.id,
      token: tokenString || encodeToken(token),
      kind: token.kind,
      key: token.key,
      title: titleFor(token.kind, token.key),
      opponent: token.to,
      from: token.from,
      myRes: token.res,
      createdAt: nowMs || Date.now(),
      status: 'waiting',
      result: null
    };
  }

  function noteSenderFinished(state, outgoing, winner, b, source, nowMs) {
    var first = outgoing.status !== 'done' || !outgoing.result;
    var awards = [];
    var badges = [];
    if (first) {
      state.stats.duels++;
      if (winner === 'a') state.stats.wins++;
      else if (winner === 'b') state.stats.losses++;
      else state.stats.draws++;
      if (winner === 'a') addTokens(state, 'ch:' + outgoing.id + ':swin', 20, 'sender-win', awards);
      outgoing.status = 'done';
      outgoing.result = { winner: winner, b: b, source: source, at: nowMs || Date.now() };
      badges = recomputeBadges(state);
    } else {
      if (outgoing.result.b == null && b != null && outgoing.result.winner === winner) {
        outgoing.result.b = b;
        outgoing.result.source = source;
      }
    }
    return { ok: true, already: !first, first: first, awards: awards, badges: badges, outgoing: outgoing };
  }

  function applySenderResult(state, id, b, source, nowMs) {
    var outgoing = state.outgoing[id];
    if (!outgoing) return { ok: false, error: 'That challenge was not sent from this browser.' };
    var dec = decodeToken(outgoing.token);
    if (!dec.ok) return { ok: false, error: dec.error };
    var cmp = compareResults(dec.token, b);
    if (!cmp.ok) return cmp;
    if (outgoing.status === 'done' && outgoing.result) {
      if (outgoing.result.winner !== cmp.winner) return { ok: false, error: 'That result does not match the recorded winner.' };
      return noteSenderFinished(state, outgoing, cmp.winner, b, source || 'ntfy', nowMs);
    }
    return noteSenderFinished(state, outgoing, cmp.winner, b, source || 'ntfy', nowMs);
  }

  function applySenderOutcome(state, id, winner, source, nowMs) {
    var outgoing = state.outgoing[id];
    if (!outgoing) return { ok: false, error: 'That challenge was not sent from this browser.' };
    if (winner !== 'a' && winner !== 'b' && winner !== 't') return { ok: false, error: 'That winner value is not valid.' };
    if (outgoing.status === 'done' && outgoing.result) {
      if (outgoing.result.winner !== winner) return { ok: false, error: 'That outcome does not match the recorded winner.' };
      return { ok: true, already: true, first: false, awards: [], badges: [], outgoing: outgoing };
    }
    return noteSenderFinished(state, outgoing, winner, null, source || 'abacus', nowMs);
  }

  function formatTokens(n) {
    n = Math.max(0, Math.floor(Number(n) || 0));
    return n >= 10000 ? (n / 1000).toFixed(1) + 'k' : String(n);
  }

  return {
    VERSION: VERSION, STORE_KEY: STORE_KEY, STORE_BACKUP: STORE_BACKUP, MAX_RES: MAX_RES, MIN_TIME: MIN_TIME,
    GAMES: GAMES, DARES: DARES, STAKES: STAKES, THEMES: THEMES, LOOKS: LOOKS, PINS: PINS, BADGES: BADGES,
    BACKGROUNDS: BACKGROUNDS, EGG_THEMES: EGG_THEMES, EGG_HATS: EGG_HATS, GAME_THEMES: GAME_THEMES, GAME_THEME_GAMES: GAME_THEME_GAMES,
    DEFAULT_GAME_THEMES: DEFAULT_GAME_THEMES, LOOT_BOX: LOOT_BOX, MAX_AVATAR_BYTES: MAX_AVATAR_BYTES, DEFAULT_FAB: DEFAULT_FAB,
    BEAT_SONGS: BEAT_SONGS, BEAT_SONG_BY_ID: BEAT_SONG_BY_ID, BEAT_WINDOWS: BEAT_WINDOWS, BEAT_POINTS: BEAT_POINTS,
    BEAT_NOTES: BEAT_NOTES, BEAT_DEFAULT_KEYS: BEAT_DEFAULT_KEYS, beatChart: beatChart, beatJudge: beatJudge, beatScore: beatScore, beatBestUpdate: beatBestUpdate,
    dareTapAction: dareTapAction,
    PET_RARITIES: PET_RARITIES, PET_SLOTS: PET_SLOTS, PETS: PETS, GACHA: GACHA,
    GAME_BY_ID: GAME_BY_ID, DARE_BY_ID: DARE_BY_ID, STAKE_BY_ID: STAKE_BY_ID, THEME_BY_ID: THEME_BY_ID,
    LOOK_BY_ID: LOOK_BY_ID, PIN_BY_ID: PIN_BY_ID, BADGE_BY_ID: BADGE_BY_ID,
    BACKGROUND_BY_ID: BACKGROUND_BY_ID, EGG_THEME_BY_ID: EGG_THEME_BY_ID, EGG_HAT_BY_ID: EGG_HAT_BY_ID, GAME_THEME_BY_ID: GAME_THEME_BY_ID,
    PET_BY_ID: PET_BY_ID, PET_RARITY_BY_ID: PET_RARITY_BY_ID, PET_SLOT_BY_ID: PET_SLOT_BY_ID,
    defaultPets: defaultPets, mergePets: mergePets, gachaOdds: gachaOdds, petFreeAvailable: petFreeAvailable,
    pullGacha: pullGacha, equipPet: equipPet, defaultLootBox: defaultLootBox, mergeLootBox: mergeLootBox,
    lootPool: lootPool, lootOdds: lootOdds, pullLootBox: pullLootBox, rarityOf: rarityOf, unequip: unequip,
    checkAvatarDataUrl: checkAvatarDataUrl, clampFabPos: clampFabPos,
    cleanName: cleanName, clampInt: clampInt, isInt: isInt,
    itemIdFor: itemIdFor, findItem: findItem, itemOwned: itemOwned, buy: buy, equip: equip,
    unlockedGames: unlockedGames, unlockedDares: unlockedDares, stakeInfo: stakeInfo, stakeClause: stakeClause,
    defaultState: defaultState, mergeState: mergeState, loadState: loadState, saveState: saveState,
    randomId: randomId, randomIndex: randomIndex, randomBytes: randomBytes, mulberry32: mulberry32,
    bytesToB64url: bytesToB64url, b64urlToBytes: b64urlToBytes, utf8Encode: utf8Encode, utf8Decode: utf8Decode,
    normalizeToken: normalizeToken, encodeToken: encodeToken, decodeToken: decodeToken,
    modeLabel: modeLabel, titleFor: titleFor, promptFor: promptFor, resultModeForDare: resultModeForDare, resultModeForGame: resultModeForGame,
    resBounds: resBounds, gameBounds: gameBounds, formatResultValue: formatResultValue, compareResults: compareResults, resultText: resultText,
    resultTextKnownWinner: resultTextKnownWinner, makeManualResult: makeManualResult, parseManualResult: parseManualResult,
    parseRoute: parseRoute, dateKey: dateKey, recomputeBadges: recomputeBadges,
    recordSoloGame: recordSoloGame, recordSoloDare: recordSoloDare, createChallengeAwards: createChallengeAwards,
    sendCount: sendCount, incomingRecord: incomingRecord, applyReceived: applyReceived, outgoingRecord: outgoingRecord,
    applySenderResult: applySenderResult, applySenderOutcome: applySenderOutcome, formatTokens: formatTokens
  };
});
