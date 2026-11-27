import type { FlavorVector, IngredientData } from './types'
import type { SourceId } from './sources'

/** Integer anchors are subjective house ratings. Dilution and brewing vary. */
type Ratings = [acidity: number, sweetness: number, bitterness: number, spice: number, freshness: number, body: number]
function profile([acid, sweet, bitter, spice, fresh, body]: Ratings): FlavorVector {
  return { acidity: acid / 10, sweetness: sweet / 10, bitterness: bitter / 10, spice: spice / 10, freshness: fresh / 10, body: body / 10 }
}

type Prep = Pick<IngredientData, 'role' | 'category' | 'preparation' | 'allergenStatus'>
const tea: Prep = { role: 'base', category: '茶与草本', preparation: '用饮用水按包装冲泡指定的无糖原料，滤去茶叶或花草，冷却后取茶汤。', allergenStatus: 'single-ingredient' }
const juice: Prep = { role: 'mixer', category: '果汁', preparation: '使用洗净的单一水果取汁，滤去籽与粗渣，只量取果汁。', allergenStatus: 'single-ingredient' }
const bottled: Prep = { ...juice, preparation: '选未发酵、可直接饮用的果汁，核对配料标签后冷藏备用。', allergenStatus: 'label-required' }
const puree: Prep = { role: 'accent', category: '水果', preparation: '选新鲜成熟的单一水果，去除不可食的皮、籽和核，压细过筛；量取可流动果泥。', allergenStatus: 'single-ingredient' }
const syrup: Prep = { role: 'sweetener', category: '糖浆与香料', preparation: '使用可食用、无酒精的饮品糖浆，核对瓶身标签后量取。', allergenStatus: 'label-required' }
const mixer: Prep = { role: 'mixer', category: '气泡饮品', preparation: '只用明确标为无酒精的冰镇汽水，开瓶后缓缓倒入。', allergenStatus: 'label-required' }
const coffee: Prep = { role: 'base', category: '咖啡', preparation: '备好未加奶或糖的黑咖啡，冷却后量取。', allergenStatus: 'single-ingredient' }
const milk: Prep = { role: 'base', category: '奶与植物饮', preparation: '使用可直接饮用的冷藏原味饮品，并核对实物配料及过敏原标签。', allergenStatus: 'label-required' }
const spirit: Prep = { role: 'spirit', category: '酒类', preparation: '经会话内成年确认，量取该类未调味基酒；实际酒精度以瓶身标签为准。', allergenStatus: 'label-required' }

interface Options {
  preparation?: string
  allergenStatus?: IngredientData['allergenStatus']
  allergens?: string[]
  dietaryTags?: string[]
}
function item(id: string, zh: string, en: string, kind: Prep, ratings: Ratings, source: SourceId, options: Options = {}): IngredientData {
  return {
    ...kind, id, nameZh: zh, nameEn: en, flavorProfile: profile(ratings), unit: 'mL',
    substitutions: [], carbonated: kind === mixer, alcoholic: kind === spirit,
    allergens: [], dietaryTags: [], sources: [source], ...options,
  }
}

export const catalog: IngredientData[] = [
  item('green-tea', '绿茶汤', 'Green tea', tea, [1,1,5,0,8,2], 'tea-classics'),
  item('black-tea', '红茶汤', 'Black tea', tea, [1,1,6,0,4,5], 'tea-classics'),
  item('oolong', '乌龙茶汤', 'Oolong tea', tea, [1,1,4,1,6,4], 'tea-oolong'),
  item('jasmine', '茉莉绿茶汤', 'Jasmine green tea', tea, [1,1,3,0,8,3], 'tea-jasmine', { allergenStatus: 'label-required' }),
  item('earl-grey', '伯爵茶汤', 'Earl Grey tea', tea, [2,1,5,1,6,4], 'tea-classics', { allergenStatus: 'label-required' }),
  item('peppermint', '薄荷浸液', 'Peppermint infusion', tea, [0,1,1,2,10,1], 'tea-herbs'),
  item('chamomile', '洋甘菊浸液', 'Camomile infusion', tea, [0,2,1,0,5,2], 'tea-herbs'),
  item('rooibos', '路易波士茶汤', 'Rooibos infusion', tea, [0,2,1,2,3,4], 'tea-rooibos'),
  item('lemon', '柠檬汁', 'Lemon juice', juice, [10,1,1,0,8,2], 'gin-fizz'),
  item('lime', '青柠汁', 'Lime juice', juice, [10,1,2,0,9,2], 'cuba-libre'),
  item('orange', '鲜橙汁', 'Orange juice', juice, [5,6,1,0,7,4], 'sunrise'),
  item('grapefruit', '葡萄柚汁', 'Grapefruit juice', juice, [6,3,5,0,8,3], 'sea-breeze'),
  item('pineapple', '菠萝汁', 'Pineapple juice', juice, [5,7,0,0,6,6], 'tiki'),
  item('cranberry', '蔓越莓果汁饮', 'Cranberry juice drink', bottled, [6,5,2,0,6,3], 'sea-breeze'),
  item('apple', '苹果汁', 'Apple juice', juice, [4,7,0,0,7,3], 'apple'),
  item('grape', '葡萄果汁饮', 'Grape juice drink', bottled, [3,8,1,0,4,5], 'grape'),
  item('peach', '桃泥', 'Peach purée', puree, [3,7,0,0,4,8], 'purees'),
  item('pear', '梨泥', 'Pear purée', puree, [2,6,0,0,6,7], 'purees'),
  item('mango', '芒果泥', 'Mango purée', puree, [3,8,0,0,3,9], 'purees'),
  item('banana', '香蕉泥', 'Banana purée', puree, [1,8,0,0,1,10], 'purees'),
  item('guava', '番石榴泥', 'Guava purée', puree, [4,6,1,0,5,8], 'purees'),
  item('lychee', '荔枝泥', 'Lychee purée', puree, [2,8,0,0,6,6], 'purees'),
  item('strawberry', '草莓泥', 'Strawberry purée', puree, [5,6,0,0,6,7], 'purees'),
  item('raspberry', '覆盆子泥', 'Raspberry purée', puree, [7,5,1,0,6,7], 'purees'),
  item('blackberry', '黑莓泥', 'Blackberry purée', puree, [5,5,2,0,4,8], 'purees'),
  item('simple-syrup', '原味糖浆', 'Simple syrup', syrup, [0,10,0,0,0,7], 'gin-fizz', { preparation: '把等重量白砂糖与饮用水混合，搅至溶解。冷却后量取糖液。' }),
  item('ginger-syrup', '姜糖浆', 'Ginger syrup', syrup, [1,9,0,10,3,6], 'spice-latte'),
  item('cinnamon-syrup', '肉桂糖浆', 'Cinnamon syrup', syrup, [0,9,0,8,1,7], 'spice-latte'),
  item('honey-syrup', '蜂蜜糖浆', 'Honey syrup', syrup, [1,9,0,1,1,7], 'florals', { dietaryTags: ['含蜂蜜'] }),
  item('rose-syrup', '玫瑰糖浆', 'Rose syrup', syrup, [1,9,0,1,4,6], 'florals'),
  item('elderflower-syrup', '接骨木花糖浆', 'Elderflower syrup', syrup, [2,9,0,0,6,5], 'florals'),
  item('lavender-syrup', '薰衣草糖浆', 'Lavender syrup', syrup, [0,9,1,2,4,6], 'florals'),
  item('vanilla-syrup', '香草糖浆', 'Vanilla syrup', syrup, [0,10,0,1,0,8], 'vanilla'),
  item('grenadine', '红石榴糖浆', 'Grenadine syrup', syrup, [3,9,0,0,4,6], 'sunrise'),
  item('soda', '无糖苏打水', 'Soda water', mixer, [1,0,0,0,10,0], 'mixers'),
  item('tonic', '汤力水', 'Tonic water', mixer, [2,5,7,0,8,2], 'tonics'),
  item('ginger-ale', '无酒精姜汁汽水', 'Ginger ale', mixer, [3,6,0,6,8,3], 'mixers'),
  item('ginger-beer', '无酒精浓姜汽水', 'Nonalcoholic ginger beer', mixer, [3,6,0,9,7,4], 'mixers'),
  item('cola', '可乐', 'Cola', mixer, [4,8,2,2,6,4], 'cuba-libre'),
  item('flower-tonic', '接骨木花汤力水', 'Elderflower tonic water', mixer, [2,6,5,0,8,3], 'tonics'),
  item('water', '凉饮用水', 'Drinking water', { role: 'base', category: '水', preparation: '量取可直接饮用的凉水。', allergenStatus: 'single-ingredient' }, [0,0,0,0,7,0], 'cold-brew'),
  item('coconut-water', '椰子水', 'Coconut water', milk, [1,4,0,0,8,3], 'coconut', { allergens: ['coconut'] }),
  item('milk', '冷牛奶', 'Chilled milk', milk, [0,3,0,0,2,8], 'latte', { allergens: ['milk'], dietaryTags: ['含乳'] }),
  item('oat', '无糖燕麦饮', 'Unsweetened oat drink', milk, [0,3,1,0,3,7], 'oat', { allergens: ['oat'], dietaryTags: ['植物基'] }),
  item('soy', '无糖豆饮', 'Unsweetened soy drink', milk, [0,2,2,0,3,7], 'soy', { allergens: ['soy'], dietaryTags: ['植物基'] }),
  item('almond', '无糖扁桃仁饮', 'Unsweetened almond drink', milk, [0,2,2,1,4,5], 'almond', { allergens: ['almond'], dietaryTags: ['植物基'] }),
  item('espresso', '冷却浓缩咖啡', 'Cooled espresso', coffee, [3,1,9,1,1,8], 'latte'),
  item('cold-brew', '即饮冷萃黑咖啡', 'Ready-to-drink cold brew', coffee, [2,1,7,1,4,6], 'cold-brew', { preparation: '取无糖、即饮浓度的冷萃黑咖啡；使用浓缩液时先按产品要求兑好。' }),
  item('gin', '金酒', 'Gin', spirit, [0,0,2,5,5,5], 'gin-fizz'),
  item('rum', '白朗姆酒', 'White rum', spirit, [0,1,1,2,3,6], 'cuba-libre'),
  item('vodka', '伏特加', 'Vodka', spirit, [0,0,1,1,3,4], 'sea-breeze'),
  item('tequila', '龙舌兰酒', 'Tequila', spirit, [1,1,2,4,4,5], 'sunrise'),
]
