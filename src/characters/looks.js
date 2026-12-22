const uniform = {
  hair: 'bun', top: 'vest_uniform', topColors: ['#1f4d3a'],
  bottomColor: '#303a37', accessories: ['lanyard'], height: 1.64, width: 0.95,
};

const roles = {
  teller: uniform,
  coworker: { ...uniform, expression: 'bored' },
  boss: {
    hair: 'short', top: 'suit', topColors: ['#30353f', '#383b48'],
    bottomColor: '#30323f', accessories: ['tie', 'glasses'], height: 1.77,
    width: 1.06, expression: 'forced_smile',
  },
  guard: {
    hair: 'cap', top: 'shirt', topColors: ['#23385a'],
    bottomColor: '#222c43', accessories: [], height: 1.75, width: 1.13,
  },
  police: {
    hair: 'cap', plainCapColor: '#192839', top: 'shirt', topColors: ['#22334a'],
    bottomColor: '#212a38', accessories: [], height: 1.74, width: 1.08,
  },
  delivery_drinks: {
    hair: 'cap', plainCapColor: '#446c63', top: 'polo', topColors: ['#638d7c', '#b97d56'],
    bottomColor: '#464344', accessories: ['tote'], height: 1.69, width: 1.00,
  },
  armored: {
    hair: 'cap', plainCapColor: '#4a4e53', top: 'shirt', topColors: ['#6b7076'],
    bottomColor: '#383c43', accessories: [], height: 1.77, width: 1.15,
  },
};

const customers = {
  grandma: {
    hair: 'perm', hairColors: ['#b9b6af', '#d9d4ca', '#8c8986'], top: 'cardigan',
    topColors: ['#845965', '#66715e', '#726683'], bottomColor: '#444148',
    accessories: ['tote'], optional: [['glasses', 0.55]],
    height: 1.50, width: 0.93, lean: 0.14, expression: 'happy',
  },
  auntie: {
    hair: 'perm', hairColors: ['#392824', '#5a3529', '#704832'], top: 'shirt',
    topColors: ['#b76c79', '#7b688d', '#497c79'], bottomColor: '#443e4b',
    accessories: ['bag'], optional: [['mask', 0.62]], height: 1.58,
    width: 1.02, expression: 'smug',
  },
  uncle: {
    hair: 'bald', hairColors: ['#342e2a', '#5c5750', '#837d74'], top: 'polo',
    topColors: ['#b87c44', '#737b59', '#637e91'], bottomColor: '#5b5b4b',
    accessories: [], bags: ['fannypack', 'bag'], optional: [['sunglasses', 0.25]],
    height: 1.68, width: 1.19, lean: 0.055, expression: 'angry',
  },
  office: {
    hair: 'ponytail', top: 'shirt', topColors: ['#8eafba', '#c5c2b7', '#899ab7'],
    bottomColor: '#414b5b', accessories: ['lanyard'],
    optional: [['glasses', 0.52], ['mask', 0.19], ['bag', 0.23]],
    height: 1.72, width: 0.96, expression: 'bored',
  },
  rich: {
    hair: 'short', top: 'polo', topColors: ['#2c4463', '#5d4149', '#43645e'],
    bottomColor: '#333643', accessories: ['watch'], height: 1.75, width: 1.06, lean: -0.035,
  },
  accountant: {
    hair: 'bun', top: 'cardigan', topColors: ['#77889b', '#796ba0', '#9b796d'],
    bottomColor: '#4d5360', accessories: ['glasses', 'files'], height: 1.62, width: 0.94,
  },
  rusher: {
    hair: 'flat', top: 'jacket', topColors: ['#ad5542', '#4f6877', '#547268'],
    bottomColor: '#3d4653', accessories: [], height: 1.74, width: 0.96, expression: 'shocked',
  },
  student: {
    hair: 'long', top: 'hoodie', topColors: ['#7a9880', '#a491aa', '#ad8a62'],
    bottomColor: '#4a5879', accessories: ['backpack', 'phone'],
    height: 1.70, width: 0.93, expression: 'sleepy',
  },
  delivery: {
    hair: 'helmet', top: 'jacket', topColors: ['#a49563', '#6d8596'],
    bottomColor: '#454952', accessories: [], height: 1.72, width: 1.04,
  },
  scam_victim: {
    hair: 'short', top: 'shirt', topColors: ['#a68e72', '#819186', '#a58b87'],
    bottomColor: '#505862', accessories: ['phone'], optional: [['fannypack', 0.34]],
    height: 1.65, width: 1.04, expression: 'sad',
  },
};

export const ARCHETYPES = Object.freeze(Object.keys(customers));

function randomFrom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), state | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export function resolveLook({ seed = 0, role = 'customer', archetype, look = {} }) {
  const random = randomFrom(seed);
  const choose = values => values[Math.floor(random() * values.length)];
  const employee = Object.hasOwn(roles, role);
  const kind = employee ? role : Object.hasOwn(customers, archetype) ? archetype : choose(ARCHETYPES);
  const preset = employee ? roles[kind] : customers[kind];
  const height = preset.height + (random() - 0.5) * 0.06;
  const accessories = new Set(preset.accessories);
  if (preset.bags) accessories.add(choose(preset.bags));
  for (const [item, chance] of preset.optional ?? []) {
    if (random() < chance) accessories.add(item);
  }
  const result = {
    skin: choose(['#efc1a5', '#dfa785', '#c79070', '#edb696', '#b57b5c', '#d39c77']),
    expression: 'neutral', lean: 0,
    ...preset,
    hairColor: choose(preset.hairColors ?? ['#282526', '#3a2c29', '#503830', '#674a3b']),
    topColor: choose(preset.topColors),
    height,
    width: preset.width + (random() - 0.5) * 0.08,
    accessories,
    ...look,
    kind,
  };
  result.height = Math.min(1.85, Math.max(1.45, result.height));
  result.width = Math.min(1.3, Math.max(0.8, result.width));
  result.accessories = new Set(result.accessories);
  return result;
}
