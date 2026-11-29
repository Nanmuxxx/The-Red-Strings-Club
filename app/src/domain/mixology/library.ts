import { catalog } from './ingredients'
import type { SourceId } from './sources'
import type { IngredientData, RecipeSlot, RecipeTemplate } from './types'

export const INGREDIENT_DATABASE_VERSION = '2026.11.1'
export const PREVIOUS_RECIPE_LIBRARY_VERSION = '2026.11.1'
export const RECIPE_LIBRARY_VERSION = '2026.11.2'

/** These are house guides for one serving, measured before ice. Each slot
 * explicitly permits its own substitutions; the same ingredient may have
 * different alternatives in a latte and in a fruit cooler. */
function pour(ingredientId: string, ml: number, ...substitutes: string[]): RecipeSlot {
  // Tighter bounds for concentrated seasonings. A 5 mL dose never becomes zero.
  const tolerance = ml <= 15 ? 3 : ml <= 45 ? 8 : ml <= 75 ? 15 : 25
  return { ingredientId, ml, minMl: Math.max(1, ml - tolerance), maxMl: ml + tolerance, substitutes }
}
function fixed(ingredientId: string): RecipeSlot {
  return { ingredientId, ml: 25, minMl: 25, maxMl: 25, substitutes: [] }
}
export const toolLabels: Record<string, string> = { glass: '杯子', measure: '量杯', spoon: '长勺', shaker: '带盖摇杯' }
type Method = 'build' | 'stir' | 'shake'
const assemblyTools: Record<Method, string[]> = {
  build: ['glass', 'measure'],
  stir: ['glass', 'measure', 'spoon'],
  shake: ['glass', 'measure', 'shaker'],
}
function recipe(id: string, name: string, method: Method, sources: SourceId[], slots: RecipeSlot[], category: RecipeTemplate['category'] = 'zero-proof'): RecipeTemplate {
  return { id, version: '1', name, category, method, sources, tools: [...assemblyTools[method]], slots }
}

const initialRecipes: RecipeTemplate[] = [
  recipe('green-apple', '青苹茶信', 'stir', ['tea-juice'], [
    pour('green-tea', 105, 'oolong'), pour('apple', 65, 'orange'), pour('lemon', 10, 'lime'),
  ]),
  recipe('peach-oolong', '桃园午后', 'stir', ['tea-juice', 'purees'], [
    pour('oolong', 120, 'black-tea'), pour('peach', 40, 'pear'), pour('apple', 20),
  ]),
  recipe('jasmine-lychee', '茉莉窗纱', 'stir', ['tea-juice', 'purees'], [
    pour('jasmine', 135, 'green-tea'), pour('lychee', 35, 'pear'), pour('lime', 10, 'lemon'),
  ]),
  recipe('earl-berry', '红茶的紫边', 'stir', ['tea-juice', 'purees'], [
    pour('earl-grey', 110, 'black-tea'), pour('grape', 45, 'apple'), pour('blackberry', 25, 'raspberry'),
  ]),
  recipe('black-orange', '橘皮书签', 'stir', ['tea-juice'], [
    pour('black-tea', 115, 'earl-grey'), pour('orange', 55), pour('honey-syrup', 10, 'simple-syrup'),
  ]),
  recipe('chamomile-pear', '梨花熄灯', 'stir', ['tea-juice', 'purees'], [
    pour('chamomile', 115, 'rooibos'), pour('pear', 45, 'peach'), pour('apple', 20),
  ]),
  recipe('mint-lemon', '薄荷拂弦', 'stir', ['tea-herbs', 'gin-fizz'], [
    pour('peppermint', 155, 'green-tea'), pour('lemon', 15, 'lime'), pour('simple-syrup', 10, 'honey-syrup'),
  ]),
  recipe('spiced-rooibos', '肉桂木盒', 'stir', ['tea-rooibos', 'spice-latte'], [
    pour('rooibos', 120, 'black-tea'), pour('apple', 50), pour('cinnamon-syrup', 10, 'ginger-syrup'),
  ]),
  recipe('rose-green', '玫瑰落在茶面', 'stir', ['tea-juice', 'florals'], [
    pour('green-tea', 130, 'jasmine'), pour('grapefruit', 40, 'orange'), pour('rose-syrup', 10, 'elderflower-syrup'),
  ]),
  recipe('orange-soda', '橘色潮汐', 'build', ['spritz'], [
    pour('orange', 75, 'apple'), pour('soda', 105),
  ]),
  recipe('grapefruit-spritz', '西柚泡影', 'build', ['spritz', 'florals'], [
    pour('grapefruit', 65, 'orange'), pour('elderflower-syrup', 10, 'simple-syrup'), pour('soda', 105),
  ]),
  recipe('sparkling-lemon', '窗边柠檬汽水', 'build', ['gin-fizz', 'spritz'], [
    pour('lemon', 20, 'lime'), pour('simple-syrup', 15, 'honey-syrup'), pour('soda', 145),
  ]),
  recipe('tonic-green', '青茶刻度', 'build', ['tea-juice', 'tonics'], [
    pour('green-tea', 75, 'oolong'), pour('lime', 10, 'lemon'), pour('tonic', 95, 'flower-tonic'),
  ]),
  recipe('cranberry-ginger', '姜红唱片', 'build', ['spritz', 'mixers'], [
    pour('cranberry', 65, 'grape'), pour('lime', 10, 'lemon'), pour('ginger-ale', 105, 'ginger-beer'),
  ]),
  recipe('pineapple-mule', '金姜火花', 'build', ['tiki', 'mixers'], [
    pour('pineapple', 70, 'orange'), pour('lime', 10, 'lemon'), pour('ginger-beer', 100, 'ginger-ale'),
  ]),
  recipe('orchard-ginger', '果园铃响', 'build', ['spritz', 'mixers'], [
    pour('apple', 70), pour('ginger-syrup', 10, 'cinnamon-syrup'), pour('soda', 100),
  ]),
  recipe('floral-tonic', '花房气泡', 'build', ['tonics', 'tea-herbs'], [
    pour('chamomile', 75, 'jasmine'), pour('lemon', 10, 'lime'), pour('flower-tonic', 95, 'tonic'),
  ]),
  recipe('berry-soda', '莓色玻璃', 'build', ['purees', 'spritz'], [
    pour('raspberry', 25, 'strawberry'), pour('apple', 55), pour('soda', 100),
  ]),
  recipe('mango-coconut', '椰影黄昏', 'shake', ['purees', 'coconut', 'tiki'], [
    pour('coconut-water', 120), pour('mango', 45, 'guava'), pour('lime', 15, 'lemon'),
  ]),
  recipe('guava-cooler', '番石榴晚风', 'shake', ['purees', 'tiki'], [
    pour('pineapple', 80, 'orange'), pour('water', 55, 'coconut-water'), pour('guava', 35, 'mango'), pour('lime', 10, 'lemon'),
  ]),
  recipe('berry-cup', '野莓双重奏', 'shake', ['purees', 'tea-juice'], [
    pour('black-tea', 90, 'rooibos'), pour('cranberry', 50, 'apple'), pour('strawberry', 40, 'blackberry'),
  ]),
  recipe('pear-water', '梨园清泉', 'shake', ['purees', 'spritz'], [
    pour('water', 100, 'chamomile'), pour('pear', 50, 'peach'), pour('apple', 30),
  ]),
  recipe('banana-oat', '香蕉月牙', 'shake', ['purees', 'oat'], [
    pour('oat', 135, 'milk', 'soy'), pour('banana', 40, 'pear'), pour('cinnamon-syrup', 5, 'vanilla-syrup'),
  ]),
  recipe('espresso-tonic', '苦橙电台', 'build', ['coffee-tonic'], [
    pour('espresso', 35), pour('orange', 20), pour('tonic', 125, 'flower-tonic'),
  ]),
  recipe('coldbrew-oat', '燕麦夜班', 'stir', ['oat', 'cold-brew'], [
    pour('cold-brew', 85), pour('oat', 85, 'milk', 'soy'), pour('honey-syrup', 10, 'simple-syrup'),
  ]),
  recipe('classic-latte', '牛奶留白', 'stir', ['latte'], [
    pour('milk', 145, 'oat', 'almond'), pour('espresso', 35),
  ]),
  recipe('almond-vanilla', '杏色底片', 'stir', ['latte', 'almond', 'vanilla'], [
    pour('almond', 135, 'oat', 'soy'), pour('espresso', 35), pour('vanilla-syrup', 10, 'simple-syrup'),
  ]),
  recipe('ginger-soy', '豆香与姜', 'stir', ['spice-latte', 'soy'], [
    pour('soy', 130, 'oat', 'milk'), pour('espresso', 40), pour('ginger-syrup', 10, 'cinnamon-syrup'),
  ]),
  recipe('lavender-milk-tea', '薰衣草帘幕', 'stir', ['florals', 'tea-classics', 'latte'], [
    pour('earl-grey', 95, 'black-tea'), pour('milk', 75, 'oat', 'soy'), pour('lavender-syrup', 10, 'vanilla-syrup'),
  ]),
  recipe('night-gin', '夜航金酒汽水', 'build', ['gin-fizz'], [
    fixed('gin'), pour('lemon', 20, 'lime'), pour('simple-syrup', 10, 'elderflower-syrup'), pour('soda', 125),
  ], 'cocktail'),
  recipe('red-harbor', '红港风', 'stir', ['sea-breeze'], [
    fixed('vodka'), pour('cranberry', 100), pour('grapefruit', 55, 'orange'),
  ], 'cocktail'),
  recipe('lime-rum', '青柠船坞', 'build', ['cuba-libre'], [
    fixed('rum'), pour('lime', 15, 'lemon'), pour('cola', 140),
  ], 'cocktail'),
  recipe('orange-agave', '石榴暮光', 'stir', ['sunrise'], [
    fixed('tequila'), pour('orange', 145), pour('grenadine', 10),
  ], 'cocktail'),
]

export const initialRecipeIds = new Set(initialRecipes.map(row => row.id))

// House long drinks, measured before ice. These additions share the
// existing 25:155 spirit-to-mixers envelope; only mixers trade volume.
export const recipes: RecipeTemplate[] = [...initialRecipes,
  recipe('pear-jasmine-gin', '梨花未眠', 'stir', ['tea-jasmine', 'purees'], [
    fixed('gin'), pour('jasmine', 95), pour('pear', 50), pour('elderflower-syrup', 10),
  ], 'cocktail'),
  recipe('gin-garden', '薄荷露台', 'build', ['tea-herbs', 'gin-fizz'], [
    fixed('gin'), pour('peppermint', 70), pour('lime', 10), pour('soda', 75),
  ], 'cocktail'),
  recipe('gin-peel', '黄昏橘皮', 'build', ['tonics', 'sea-breeze'], [
    fixed('gin'), pour('grapefruit', 50), pour('tonic', 105),
  ], 'cocktail'),
  recipe('gin-ginger-tea', '姜柚雨线', 'build', ['rum-ginger', 'tea-classics', 'sea-breeze'], [
    fixed('gin'), pour('earl-grey', 60), pour('grapefruit', 55), pour('ginger-beer', 40),
  ], 'cocktail'),
  recipe('gin-ginger-lemon', '柠姜电台', 'build', ['gin-fizz', 'rum-ginger'], [
    fixed('gin'), pour('lemon', 25), pour('ginger-beer', 115), pour('ginger-syrup', 15),
  ], 'cocktail'),
  recipe('rum-mango', '金色倒影', 'shake', ['tiki', 'purees'], [
    fixed('rum'), pour('mango', 50), pour('pineapple', 95), pour('lime', 10),
  ], 'cocktail'),
  recipe('rum-coconut', '海边旧信', 'shake', ['pina', 'coconut'], [
    fixed('rum'), pour('coconut-water', 95), pour('banana', 35), pour('pineapple', 25),
  ], 'cocktail'),
  recipe('rum-storm', '风暴前沿', 'build', ['rum-ginger', 'mixers'], [
    fixed('rum'), pour('ginger-beer', 115), pour('grapefruit', 25), pour('lime', 15),
  ], 'cocktail'),
  recipe('rum-vanilla', '香草月台', 'shake', ['latte', 'vanilla', 'espresso-martini'], [
    fixed('rum'), pour('oat', 100), pour('espresso', 40), pour('vanilla-syrup', 15),
  ], 'cocktail'),
  recipe('vodka-coffee', '深夜黑胶', 'stir', ['cold-brew', 'espresso-martini'], [
    fixed('vodka'), pour('cold-brew', 120), pour('espresso', 25), pour('simple-syrup', 10),
  ], 'cocktail'),
  recipe('vodka-rose', '荔枝玫瑰窗', 'shake', ['purees', 'florals'], [
    fixed('vodka'), pour('lychee', 55), pour('grape', 75), pour('lemon', 15), pour('rose-syrup', 10),
  ], 'cocktail'),
  recipe('vodka-apple', '苹果绿光', 'build', ['apple', 'gin-fizz'], [
    fixed('vodka'), pour('apple', 90), pour('lemon', 15), pour('soda', 50),
  ], 'cocktail'),
  recipe('vodka-berry-tea', '莓色墨水', 'shake', ['tea-classics', 'purees'], [
    fixed('vodka'), pour('earl-grey', 85), pour('blackberry', 40), pour('cranberry', 30),
  ], 'cocktail'),
  recipe('agave-paloma', '青柚午后', 'build', ['paloma'], [
    fixed('tequila'), pour('grapefruit', 85), pour('lime', 15), pour('soda', 55),
  ], 'cocktail'),
  recipe('agave-ginger', '沙丘余火', 'stir', ['tea-rooibos', 'spice-latte'], [
    fixed('tequila'), pour('rooibos', 80), pour('apple', 55), pour('ginger-syrup', 20),
  ], 'cocktail'),
  recipe('agave-passion', '橙光低音', 'shake', ['tiki', 'sunrise'], [
    fixed('tequila'), pour('orange', 85), pour('guava', 50), pour('lime', 20),
  ], 'cocktail'),
  recipe('agave-tea-tonic', '茶岭远雷', 'build', ['tea-oolong', 'tonics'], [
    fixed('tequila'), pour('oolong', 70), pour('tonic', 65), pour('ginger-syrup', 20),
  ], 'cocktail'),
]

// The ingredient view indexes the narrower, hand-curated per-slot permissions.
// Never grant a slot a new substitution from this aggregate index.
const substitutions = new Map<string, Set<string>>()
for (const recipe of recipes) {
  for (const slot of recipe.slots) {
    const ids = substitutions.get(slot.ingredientId) ?? new Set<string>()
    for (const id of slot.substitutes) ids.add(id)
    substitutions.set(slot.ingredientId, ids)
  }
}
export const ingredients: IngredientData[] = catalog.map(row => ({
  ...row, substitutions: [...(substitutions.get(row.id) ?? [])],
}))
