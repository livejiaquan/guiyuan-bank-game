// 每種人長什麼樣。欄位：
//   build 體型（m、f、belly、elder）　hair 髮型　top 上衣款式　fabric 布料花樣（貼圖集裡的橫帶）
//   pants 褲子（slacks、denim、cloth、shorts）　shoes 鞋（leather、sneaker、slipper、flat、boot）
//   feature 臉上的特徵（elder、stubble、blush、tired、makeup）　gait 走路的樣子（motion.js 的 GAITS）
const uniform = {
  build: 'f', hair: 'bun', top: 'vest_uniform', topColors: ['#1f4d3a'], innerColor: '#f3f0e6',
  bottomColor: '#2b3331', accessories: ['lanyard'], height: 1.64, width: 0.95, shoes: 'flat', feature: 'blush',
};

const roles = {
  teller: uniform,
  coworker: { ...uniform, expression: 'bored', feature: 'makeup', gait: 'lazy' },
  boss: {
    build: 'belly', hair: 'combover', hairColors: ['#2c292b'], top: 'suit', topColors: ['#30353f', '#383b48'],
    bottomColor: '#30323f', accessories: ['tie', 'glasses'], height: 1.74,
    width: 1.04, expression: 'forced_smile', feature: 'tired', gait: 'manager', wig: true,
  },
  guard: {
    build: 'm', hair: 'cap', top: 'shirt', topColors: ['#23385a'], tucked: true,
    bottomColor: '#222c43', accessories: [], height: 1.75, width: 1.13, feature: 'stubble', gait: 'steady',
  },
  police: {
    build: 'm', hair: 'cap', plainCapColor: '#192839', top: 'shirt', topColors: ['#22334a'], tucked: true,
    bottomColor: '#212a38', accessories: [], height: 1.74, width: 1.08, gait: 'heavy',
  },
  delivery_drinks: {
    build: 'm', hair: 'cap', plainCapColor: '#446c63', top: 'polo', topColors: ['#638d7c', '#b97d56'], tucked: false,
    bottomColor: '#464344', accessories: ['tote'], height: 1.69, width: 1.00, shoes: 'sneaker', pants: 'denim', gait: 'hurry',
  },
  armored: {
    build: 'm', hair: 'cap', plainCapColor: '#4a4e53', top: 'shirt', topColors: ['#6b7076'], tucked: true,
    bottomColor: '#383c43', accessories: [], height: 1.77, width: 1.15, shoes: 'boot', shoeColor: '#2b2a2c', gait: 'heavy',
  },
};

const customers = {
  grandma: {
    build: 'elder', hair: 'perm', hairColors: ['#b9b6af', '#d9d4ca', '#8c8986'], top: 'vest',
    topColors: ['#7a3b52', '#4f5f7c', '#5d6b4a'], fabric: 'knit', innerColor: '#ffffff', innerFabric: 'floralA',
    bottomColor: '#444148', pants: 'cloth', shoes: 'flat', feature: 'elder',
    accessories: ['tote'], optional: [['glasses', 0.55]],
    height: 1.50, width: 0.95, lean: 0.14, expression: 'happy', gait: 'elder',
  },
  auntie: {
    build: 'f', hair: 'perm', hairColors: ['#392824', '#5a3529', '#704832'], top: 'shirt',
    topColors: ['#ffffff'], fabric: 'floralB', trim: '#4a4270', bottomColor: '#443e4b', pants: 'cloth', shoes: 'flat',
    feature: 'makeup', accessories: ['bag'], optional: [['mask', 0.4]], height: 1.57,
    width: 1.03, expression: 'smug', gait: 'stroll',
  },
  uncle: {
    build: 'belly', hair: 'bald', hairColors: ['#342e2a', '#5c5750', '#837d74'], top: 'polo',
    topColors: ['#c98a4c', '#7f8a5f', '#6c8aa0', '#a8505a'], fabric: 'stripe', bottomColor: '#5b5b4b', feature: 'stubble',
    accessories: [], bags: ['fannypack', 'bag'], optional: [['sunglasses', 0.2]],
    height: 1.67, width: 1.16, lean: 0.04, expression: 'angry', gait: 'swagger',
  },
  office: {
    hair: 'short', top: 'shirt', topColors: ['#a9c3cc', '#d6d3c8', '#9daac6', '#d9b7b3'], tucked: true,
    fabrics: ['cloth', 'plaid', 'cloth'], bottomColor: '#39424f', accessories: ['lanyard'],
    optional: [['glasses', 0.5], ['mask', 0.15], ['bag', 0.25]], feature: 'tired',
    height: 1.70, width: 0.96, expression: 'bored', gait: 'hurry',
  },
  rich: {
    build: 'm', hair: 'short', hairColors: ['#3b3836', '#6f6a66'], top: 'polo', topColors: ['#2c4463', '#5d4149', '#43645e'],
    bottomColor: '#333643', accessories: ['watch'], height: 1.74, width: 1.05, lean: -0.035, gait: 'boss',
  },
  accountant: {
    build: 'f', hair: 'bun', top: 'cardigan', topColors: ['#77889b', '#796ba0', '#9b796d'],
    bottomColor: '#4d5360', accessories: ['glasses', 'files'], height: 1.62, width: 0.94, shoes: 'flat', gait: 'hurry',
  },
  rusher: {
    hair: 'flat', top: 'jacket', topColors: ['#ad5542', '#4f6877', '#547268'],
    bottomColor: '#3d4653', accessories: [], height: 1.74, width: 0.96, expression: 'shocked',
    shoes: 'sneaker', gait: 'hurry',
  },
  student: {
    hair: 'flat', top: 'hoodie', topColors: ['#7a9880', '#a491aa', '#ad8a62', '#d9d2c0'],
    bottomColor: '#4a5879', pants: 'denim', shoes: 'sneaker', accessories: ['backpack', 'phone'],
    height: 1.70, width: 0.93, expression: 'sleepy', gait: 'slouch',
  },
  delivery: {
    build: 'm', hair: 'helmet', helmetColors: ['#a69864', '#657682', '#b9b9b0'], top: 'jacket', topColors: ['#a49563', '#6d8596', '#6f7f5a'],
    bottomColor: '#454952', pants: 'denim', shoes: 'sneaker', accessories: ['backpack'], gearColor: '#4a5560',
    height: 1.70, width: 1.02,
  },
  scam_victim: {
    hair: 'short', top: 'shirt', topColors: ['#a68e72', '#819186', '#a58b87'], fabrics: ['plaid', 'cloth'],
    bottomColor: '#505862', accessories: ['phone'], optional: [['fannypack', 0.34]],
    height: 1.65, width: 1.04, expression: 'sad',
  },
};

// 事件庫裡的稱呼再細分一層：同樣是阿北，開計程車的和穿拖鞋的不一樣
const WHO = {
  常客阿嬤: {},
  講台語的阿姨: { fabric: 'floralA', trim: '#8f2234' },
  市場攤商老闆娘: { accessories: ['apron', 'sleevelets'], shoes: 'boot', topColors: ['#c9b9a2', '#b8c4b0'], fabric: 'cloth', trim: null, pants: 'cloth' },
  抱小孩的媽媽: { hair: 'ponytail', top: 'tshirt', topColors: ['#e0c9b8', '#b9c9d4', '#d7c7dc'], fabric: 'stripe', trim: null, feature: 'tired', accessories: ['backpack'], gearColor: '#c7a3a0' },
  聲音很大的大叔: { hair: 'short', feature: 'stubble', wig: true },
  餘額幾百卻氣勢很強的客人: { top: 'shirt', fabric: 'floralB', topColors: ['#ffffff'], trim: '#4a4270', accessories: ['sunglasses'], tucked: false, wig: true },
  開計程車的大哥: { top: 'vest', topColors: ['#6b6a52', '#4e5a66'], fabric: 'cloth', innerColor: '#d9d5c8', innerFabric: 'plaid', hair: 'short', shoes: 'sneaker' },
  穿拖鞋的大哥: { top: 'tank', topColors: ['#f0efe9', '#d8d6cf'], fabric: 'knit', pants: 'shorts', bottomColor: '#4b5a73', shoes: 'slipper', tucked: false },
  退休阿伯: { hair: 'cap', plainCapColor: '#8a2f35', top: 'vest', topColors: ['#7b7459', '#5f6b5a'], fabric: 'cloth', innerColor: '#e6e0d0', innerFabric: 'plaid', feature: 'elder', gait: 'elder', shoes: 'sneaker' },
  西裝筆挺的業務: { female: false, top: 'suit', topColors: ['#2e3644', '#3a3a44'], bottomColor: '#2e3644', accessories: ['tie'], feature: null, hair: 'short' },
  房仲業務: { top: 'shirt', topColors: ['#f1eee6'], fabric: 'cloth', accessories: ['tie', 'lanyard'], feature: null },
  退休老師: { top: 'cardigan', topColors: ['#7d8a6e', '#8a7460'], accessories: ['glasses'], feature: 'elder', gait: 'elder', hairColors: ['#9b9792', '#6f6b68'], tucked: false },
  剛下夜班的護理師: { female: true, hair: 'bun', top: 'tshirt', topColors: ['#c9dfe0', '#e3cfd6'], fabric: 'cloth', bottomColor: '#c9dfe0', pants: 'cloth', accessories: ['lanyard', 'mask'], shoes: 'sneaker', tucked: false, gait: 'slouch' },
  '真・大戶': { top: 'tank', topColors: ['#eceae2'], fabric: 'knit', pants: 'shorts', shoes: 'slipper', hair: 'bald', build: 'belly', tucked: false, gait: 'swagger' },
  帶一疊文件的老闆: { top: 'suit', topColors: ['#4a4038', '#3b4250'], accessories: ['watch', 'files'], build: 'belly' },
  公司會計姐: {},
  趕時間的上班族: {},
  準備出國的旅客: { top: 'jacket', accessories: ['backpack', 'cap'], gearColor: '#b5562f' },
  第一次開戶的學生: { top: 'shirt', topColors: ['#f2f1ea'], fabric: 'cloth', tucked: true, bottomColor: '#28314a', pants: 'slacks', accessories: ['backpack'], feature: 'blush', hairF: 'bob' },
  剛畢業的新鮮人: { top: 'shirt', topColors: ['#e9e6dc', '#c7d3df'], tucked: true, pants: 'slacks', bottomColor: '#32343c', accessories: ['bag'], shoes: 'leather', gait: 'hurry' },
  滑手機的年輕人: { gait: 'phone' },
  大學生: {},
  自由接案者: { top: 'tshirt', topColors: ['#3b3f45', '#6b5a7a'], accessories: ['bag', 'glasses'], pants: 'shorts', bottomColor: '#6b6557' },
  外籍移工: {},
  // 不是事件庫裡的人：由一般業務改扮的外送員，背著保溫箱
  外送員: { top: 'jacket', topColors: ['#e2672c'], accessories: ['box'], gearColor: '#e2672c', helmetColors: ['#e2672c'], print: 'delivery', reflective: true, gait: 'hurry' },
};

export const ARCHETYPES = Object.freeze(Object.keys(customers));
const FEMALE_HAIR = ['long', 'bob', 'ponytail', 'bun'];
const MALE_HAIR = ['short', 'flat', 'spiky', 'short'];

function randomFrom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), state | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export function resolveLook({ seed = 0, role = 'customer', archetype, who, look = {} }) {
  const random = randomFrom(seed);
  const choose = values => values[Math.floor(random() * values.length)];
  const employee = Object.hasOwn(roles, role);
  const kind = employee ? role : Object.hasOwn(customers, archetype) ? archetype : choose(ARCHETYPES);
  const preset = { ...(employee ? roles[kind] : customers[kind]), ...(employee ? null : WHO[who]) };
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
    fabric: preset.fabric ?? (preset.fabrics && choose(preset.fabrics)),
    helmetColor: preset.helmetColors && choose(preset.helmetColors),
    height,
    width: preset.width + (random() - 0.5) * 0.08,
    accessories,
    ...look,
    kind,
  };
  // 沒指定性別的類型（上班族、學生…）男女都有：體型和髮型跟著換
  const female = result.female ?? result.build === 'f';
  result.build ??= female ? 'f' : 'm';
  if (female && result.feature === 'stubble') result.feature = null;
  if (result.female !== undefined && !look.hair && !WHO[who]?.hair && !employee) {
    const fits = (female ? FEMALE_HAIR : [...MALE_HAIR, 'bald', 'cap', 'helmet', 'combover']).includes(result.hair) || result.hair === 'perm';
    if (!fits) result.hair = female ? preset.hairF ?? choose(FEMALE_HAIR) : choose(MALE_HAIR);
  }
  if (result.female === true && !preset.build) { result.height -= 0.07; result.width *= 0.97; }
  result.height = Math.min(1.85, Math.max(1.45, result.height));
  result.width = Math.min(1.3, Math.max(0.8, result.width));
  result.accessories = new Set(result.accessories);
  // 頭上可以被打飛的那一頂（person.detachHeadwear()）。大叔類有一半戴假髮（林襄理一定戴）：平常看起來有頭髮，
  // 底下是地中海。女生、長輩和需要保護的客人（crowd.js 傳 wig: false）不戴。用掉的是種子最後一個亂數，別的長相不受影響
  const hat = ['helmet', 'cap'].find(item => result.hair === item || result.accessories.has(item));
  const wig = !hat && !female && result.feature !== 'elder' && (result.wig ?? (/uncle|rich/.test(kind) && random() < 0.5));
  if (wig && result.hair !== 'flat') result.hair = 'short';
  result.headwear = hat ?? (wig ? 'wig' : null);
  return result;
}
