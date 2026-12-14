// Lantern Pond — species table, shop catalogue and weather.
// Every fish is drawn procedurally from these colours and proportions,
// so a bluegill never looks like a sturgeon even as a shadow.

export const RARITIES = [
  { name: 'Common',    color: '#b8c4c9', stars: 1 },
  { name: 'Uncommon',  color: '#7fd08a', stars: 2 },
  { name: 'Rare',      color: '#5fb6e8', stars: 3 },
  { name: 'Epic',      color: '#c792ea', stars: 4 },
  { name: 'Legendary', color: '#ffc857', stars: 5 },
];

// weight: [minKg, maxKg]; value: coins per kg; fight: 0..1 how hard it pulls;
// depth: preferred band 0 (surface) .. 1 (deep); body/tail/fin/pattern drive the drawing.
export const SPECIES = [
  { id:'minnow',   name:'Silver Minnow',   rarity:0, weight:[0.05,0.3],  value:14,  fight:0.08, depth:0.15, len:34,  deep:0.32, body:'#c9d6da', belly:'#eef4f2', fin:'#9fb6bd', pattern:'plain',  blurb:'Bait-sized and proud of it.' },
  { id:'bluegill', name:'Bluegill',        rarity:0, weight:[0.2,0.9],   value:22,  fight:0.22, depth:0.35, len:52,  deep:0.78, body:'#5f8f7b', belly:'#d9c98a', fin:'#3d6b8f', pattern:'bars',   blurb:'A round little panfish with a blue ear.' },
  { id:'perch',    name:'Yellow Perch',    rarity:0, weight:[0.3,1.4],   value:30,  fight:0.3,  depth:0.45, len:64,  deep:0.55, body:'#c9a83c', belly:'#f2e3ae', fin:'#d96f32', pattern:'bars',   blurb:'Striped, spiny, and good in a pan.' },
  { id:'crappie',  name:'Black Crappie',   rarity:1, weight:[0.4,1.8],   value:44,  fight:0.34, depth:0.5,  len:66,  deep:0.72, body:'#8fa39a', belly:'#e6ead9', fin:'#5c7268', pattern:'spots',  blurb:'Speckled like dusk on the water.' },
  { id:'bass',     name:'Largemouth Bass', rarity:1, weight:[0.8,4.2],   value:52,  fight:0.55, depth:0.4,  len:88,  deep:0.58, body:'#5d7d43', belly:'#e8e4c4', fin:'#42592e', pattern:'stripe', blurb:'The dockside bully. All mouth.' },
  { id:'trout',    name:'Rainbow Trout',   rarity:1, weight:[0.5,3.0],   value:68,  fight:0.6,  depth:0.3,  len:84,  deep:0.44, body:'#7fa3a8', belly:'#f4e8dd', fin:'#c96f7d', pattern:'rainbow',blurb:'A ribbon of pink along its flank.' },
  { id:'catfish',  name:'Channel Catfish', rarity:2, weight:[1.5,9.0],   value:58,  fight:0.72, depth:0.85, len:104, deep:0.5,  body:'#5a6b7a', belly:'#cfd4d6', fin:'#3f4f5e', pattern:'whiskers',blurb:'Whiskers first, questions later.' },
  { id:'pike',     name:'Northern Pike',   rarity:2, weight:[1.2,7.5],   value:84,  fight:0.78, depth:0.45, len:118, deep:0.36, body:'#6b7f3e', belly:'#e3e0b8', fin:'#8a5a33', pattern:'spots',  blurb:'A torpedo with teeth like pins.' },
  { id:'koi',      name:'Golden Koi',      rarity:3, weight:[0.8,4.5],   value:190, fight:0.5,  depth:0.35, len:82,  deep:0.52, body:'#e8a33d', belly:'#fbe3b0', fin:'#f6c86b', pattern:'patches',blurb:'Somebody’s escaped garden jewel.' },
  { id:'sturgeon', name:'Lake Sturgeon',   rarity:3, weight:[6,28],      value:120, fight:0.92, depth:0.95, len:140, deep:0.42, body:'#7a7f72', belly:'#d8d5c4', fin:'#565b4e', pattern:'plates', blurb:'Older than the dock. Older than the town.' },
  { id:'moonfish', name:'Moonfish',        rarity:4, weight:[0.6,2.2],   value:420, fight:0.66, depth:0.2,  len:72,  deep:0.95, body:'#b9c8e8', belly:'#f2f4ff', fin:'#8fa8d8', pattern:'glow',   blurb:'Only rises when the lanterns are lit.' },
  { id:'oldking',  name:'Old King Carp',   rarity:4, weight:[8,24],      value:260, fight:0.98, depth:0.7,  len:132, deep:0.62, body:'#a87b3f', belly:'#ecd9a8', fin:'#7d5626', pattern:'scales', blurb:'The pond’s monarch. Every angler lies about him.' },
];

export const UPGRADES = [
  { id:'rod',  name:'Rod',  icon:'🎣', tiers:['Willow Switch','Bamboo Rod','Carbon Rod','Split-Cane Master','Lanternwood Rod'],
    prices:[0,60,160,380,800], note:'Longer casts, faster reeling.' },
  { id:'lure', name:'Lure', icon:'🪱', tiers:['Bread Crumb','Garden Worm','Spinner Spoon','Firefly Jig','Moonmoth Fly'],
    prices:[0,50,140,340,720], note:'Quicker bites, rarer fish.' },
  { id:'line', name:'Line', icon:'🧵', tiers:['Cotton Thread','Nylon Line','Braided Line','Silk Leader','Spider-Silk Line'],
    prices:[0,45,130,300,650], note:'Wider safe tension, harder to snap.' },
];

export const WEATHERS = [
  { id:'clear', name:'Clear & calm',  icon:'☀', bite:1.0,  rare:1.0,  note:'Fish rise lazily to the surface.' },
  { id:'breeze',name:'Soft breeze',   icon:'🍃', bite:1.15, rare:1.05, note:'Ripples hide your line. Bites come quicker.' },
  { id:'rain',  name:'Gentle rain',   icon:'🌧', bite:1.35, rare:1.2,  note:'Rain rings everywhere — the pond is feeding.' },
  { id:'mist',  name:'Evening mist',  icon:'🌫', bite:0.9,  rare:1.45, note:'Strange shapes drift in the mist…' },
];

export const DAY_LENGTH = 210; // seconds from dawn to last light

export function pickSpecies(rng, opts) {
  // opts: { lureTier, distance01, dayT, weather }
  const rareBoost = (1 + opts.lureTier * 0.55) * opts.weather.rare *
    (0.7 + opts.distance01 * 0.9) * (opts.dayT > 0.78 ? 1.5 : 1);
  let total = 0;
  const weights = SPECIES.map((s) => {
    const base = [100, 55, 22, 7, 1.6][s.rarity];
    const w = base * Math.pow(rareBoost, s.rarity);
    total += w;
    return w;
  });
  let roll = rng() * total;
  for (let i = 0; i < SPECIES.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return SPECIES[i];
  }
  return SPECIES[0];
}

export function rollWeight(rng, species) {
  const [lo, hi] = species.weight;
  // Skew toward small fish; the monsters are earned.
  const t = Math.pow(rng(), 1.6);
  return +(lo + (hi - lo) * t).toFixed(2);
}

export function fishValue(species, kg) {
  return Math.max(2, Math.round(species.value * kg * (1 + species.rarity * 0.15)));
}
