// Lantern Vale — shared constants: world size, landmarks, the parcel chain and palette.
// DOM-free so the world generator and quest logic can be exercised headlessly in Node.

export const TITLE = 'Lantern Vale';
export const SUBTITLE = 'Courier of the Floating Isles';
export const WORLD = { w: 4200, h: 3200 };
export const PLAYER = { walk: 215, sprint: 345, cart: 470, radius: 16 };
export const TOTAL_DELIVERIES = 8;
export const BEST_KEY = 'lantern-vale-best-coins';

// Every named place in the vale. `kind` picks the building the renderer draws there;
// `keeper` is who receives parcels and speaks the delivery dialogue.
export const LANDMARKS = [
  { id: 'post',     name: 'Lantern Post Office', short: 'Post Office', x: 1500, y: 1400, kind: 'post',       keeper: 'Postmistress Wren',  color: '#e4572e', icon: '✉' },
  { id: 'market',   name: 'Market Square',       short: 'Market',      x: 1760, y: 1700, kind: 'market',     keeper: 'Baker Bram',         color: '#f2a541', icon: '◍' },
  { id: 'windmill', name: 'Windmill Hill',       short: 'Windmill',    x: 920,  y: 720,  kind: 'windmill',   keeper: 'Miller Fenwick',     color: '#7fb069', icon: '✿' },
  { id: 'oak',      name: 'Old Oak Shrine',      short: 'Old Oak',     x: 2070, y: 830,  kind: 'shrine',     keeper: 'Sister Lumen',       color: '#588157', icon: '♣' },
  { id: 'pine',     name: 'Pinewatch Cabin',     short: 'Pinewatch',   x: 3380, y: 680,  kind: 'cabin',      keeper: 'Ranger Holt',        color: '#386641', icon: '▲' },
  { id: 'mill',     name: 'Riverside Mill',      short: 'River Mill',  x: 2360, y: 1640, kind: 'mill',       keeper: 'Millwright Odette',  color: '#4d96ff', icon: '≈' },
  { id: 'farm',     name: 'Sunflower Farm',      short: 'Farm',        x: 880,  y: 2080, kind: 'farm',       keeper: 'Farmer Solace',      color: '#f6bd60', icon: '☀' },
  { id: 'harbor',   name: 'Harbor Dock',         short: 'Harbor',      x: 1180, y: 2760, kind: 'harbor',     keeper: 'Captain Marlow',     color: '#277da1', icon: '⚓' },
  { id: 'lighthouse', name: 'Lighthouse Point',  short: 'Lighthouse',  x: 540,  y: 2620, kind: 'lighthouse', keeper: 'Keeper Ines',        color: '#d1495b', icon: '✦' },
  { id: 'snowcap',  name: 'Snowcap Lookout',     short: 'Snowcap',     x: 3520, y: 2380, kind: 'lookout',    keeper: 'Astronomer Vale',    color: '#90e0ef', icon: '★' },
];
export const landmarkById = (id) => LANDMARKS.find((l) => l.id === id);

// The day's parcel chain: pick up at `from`, deliver to `to`. Eight legs criss-cross the
// whole vale — village, hills, across both bridges, down to the coast and up to Snowcap.
export const QUESTS = [
  { from: 'post',     to: 'market',     parcel: 'a crate of still-warm plum tarts',   reward: 30, line: 'Warm tarts! The market crowd will riot with joy.' },
  { from: 'market',   to: 'windmill',   parcel: 'a sack of golden wheat seed',        reward: 45, line: 'Seed before the rains — you have saved the harvest.' },
  { from: 'windmill', to: 'oak',        parcel: 'a bundle of beeswax candles',        reward: 50, line: 'Candles for the shrine lanterns. The old oak thanks you.' },
  { from: 'oak',      to: 'pine',       parcel: 'a carved wooden compass',            reward: 70, line: 'A compass that points home. Ranger Holt will treasure it.' },
  { from: 'pine',     to: 'mill',       parcel: 'a roll of pine-resin sailcloth',     reward: 65, line: 'Sailcloth at last — the mill wheel turns again tonight.' },
  { from: 'mill',     to: 'farm',       parcel: 'a jar of river-pearl preserves',     reward: 60, line: 'Preserves for the harvest table. Stay for supper, courier!' },
  { from: 'farm',     to: 'lighthouse', parcel: 'a basket of sunflowers & lamp oil',  reward: 80, line: 'Oil for the great lamp. Every ship tonight owes you thanks.' },
  { from: 'lighthouse', to: 'snowcap',  parcel: 'the Star Lantern, lit and humming',  reward: 120, line: 'The Star Lantern! Tonight the whole vale will see it shine.' },
];

export const VILLAGER_LINES = [
  'Fine day for the lanes, courier!',
  'Mind the sheep by Sunflower Farm.',
  'The river is singing today.',
  'Saw a deer up by Pinewatch at dawn.',
  'Lanterns up before dusk, that is the rule.',
  'Your cart could outrun the wind, I swear.',
  'Market tarts sell out by noon, hurry!',
  'Snow on Snowcap already — winter is plotting.',
];

export const PALETTE = {
  ink: '#21301f', paper: '#fff6e3', paperEdge: '#e8d5ae',
  grassA: '#79b657', grassB: '#5da24a', grassC: '#93c96b', meadow: '#a8d97c',
  pine: '#2e6b3e', pineDark: '#1f4d2c', leaf: '#4e9a51', leafLight: '#7cc46a',
  water: '#3d9db8', waterDeep: '#24708c', sand: '#ecd9a0', road: '#d9b77c', roadEdge: '#b98f56',
  roofRed: '#b8452c', roofBlue: '#3f6d8e', roofGold: '#d98e32', wall: '#f3e2c2', timber: '#7a4a2b',
  accent: '#e4572e', gold: '#f6bd60', red: '#c93b2e',
};
