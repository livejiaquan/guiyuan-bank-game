const bankGreen = '#1f4d3a';

const roles = {
  coworker: {
    hair: 'bun', hairColor: '#35262d', top: 'vest_uniform', topColor: bankGreen,
    bottomColor: '#303a37', accessories: ['lanyard', 'phone'], height: 1.64,
    width: 0.96, expression: 'bored',
  },
  boss: {
    hair: 'short', hairColor: '#2f2831', top: 'suit', topColor: '#383b48',
    bottomColor: '#30323f', accessories: ['tie', 'glasses'], height: 1.77,
    width: 1.06, expression: 'forced_smile',
  },
  guard: {
    hair: 'cap', hairColor: '#302823', top: 'shirt', topColor: '#23385a',
    bottomColor: '#222c43', accessories: [], height: 1.75, width: 1.17,
  },
};

const customers = {
  grandma: {
    hair: 'perm', hairColor: '#a5a4b9', top: 'jacket', topColor: '#9855a0',
    bottomColor: '#504070', accessories: ['fannypack', 'pearls'],
    height: 1.49, width: 0.9, expression: 'happy',
  },
  uncle: {
    hair: 'bald', hairColor: '#524440', top: 'polo', topColor: '#f39a41',
    bottomColor: '#56615b', accessories: ['sunglasses'], height: 1.65,
    width: 1.27, expression: 'angry',
  },
  auntie: {
    hair: 'ponytail', hairColor: '#672b35', top: 'shirt', topColor: '#ed567e',
    bottomColor: '#383354', accessories: ['bag'], height: 1.61,
    width: 1.09, expression: 'smug',
  },
  rusher: {
    hair: 'spiky', hairColor: '#362930', top: 'tshirt', topColor: '#e95038',
    bottomColor: '#33465e', accessories: [], height: 1.78,
    width: 0.9, expression: 'shocked',
  },
  accountant: {
    hair: 'bun', hairColor: '#31252c', top: 'shirt', topColor: '#b3d3ee',
    bottomColor: '#50617e', accessories: ['glasses', 'lanyard', 'bag'],
    height: 1.66, width: 0.95,
  },
  rich: {
    hair: 'short', hairColor: '#444358', top: 'suit', topColor: '#304b77',
    bottomColor: '#263653', accessories: ['tie', 'pearls'], height: 1.81,
    width: 1.06, expression: 'neutral',
  },
  student: {
    hair: 'long', hairColor: '#513637', top: 'hoodie', topColor: '#79b98e',
    bottomColor: '#46578e', accessories: ['bag', 'phone'], height: 1.61,
    width: 0.92, expression: 'sleepy',
  },
  delivery: {
    hair: 'helmet', hairColor: '#352d33', top: 'jacket', topColor: '#85d34a',
    bottomColor: '#394254', accessories: [], height: 1.71, width: 1.03,
  },
  scam_victim: {
    hair: 'short', hairColor: '#46352c', top: 'jacket', topColor: '#d59c52',
    bottomColor: '#4c5963', accessories: ['fannypack'], height: 1.72,
    width: 1.15, expression: 'sad',
  },
  office: {
    hair: 'ponytail', hairColor: '#483842', top: 'shirt', topColor: '#62b5bc',
    bottomColor: '#414c68', accessories: ['mask', 'lanyard'], height: 1.68,
    width: 0.95, expression: 'bored',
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
  const preset = Object.hasOwn(roles, role) ? roles[role]
    : Object.hasOwn(customers, archetype) ? customers[archetype]
    : customers[choose(ARCHETYPES)];
  const variation = (random() - 0.5) * 0.07;
  const result = {
    skin: choose(['#f4bc95', '#e8a47a', '#ce8f68', '#ffd0a6', '#da9b74', '#efb18b']),
    expression: 'neutral',
    ...preset,
    height: preset.height + variation,
    width: preset.width + (random() - 0.5) * 0.1,
    ...look,
  };
  result.height = Math.min(1.85, Math.max(1.45, result.height));
  result.width = Math.min(1.3, Math.max(0.8, result.width));
  result.accessories = new Set(result.accessories);
  return result;
}
