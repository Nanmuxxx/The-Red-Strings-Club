// Records evidence for the food/form or technique only. House doses and sensory
// values have a separate provenance and never inherit a publisher's endorsement.
export const sourceRegister = {
  'tea-classics': ['Twinings · Classics', 'https://twiningsusa.com/collections/50ct', '红茶、绿茶和伯爵茶的品类'],
  'tea-herbs': ['Twinings · Herbal Tea Variety Pack', 'https://twiningsusa.com/products/herbal-tea-variety-pack', '单一薄荷或洋甘菊浸液、热泡后冷却'],
  'tea-rooibos': ['Twinings · Herbal teas', 'https://twiningsusa.com/collections/herbal-teas', '纯路易波士茶'],
  'tea-jasmine': ['Twinings · Jasmine Green Tea', 'https://twiningsusa.com/products/jasmine-green-tea', '用茉莉花窨制绿茶'],
  'tea-oolong': ['Twinings · Pure Oolong', 'https://twiningsusa.com/products/pure-oolong', '纯乌龙茶'],
  'tea-juice': ['Twinings · Four Ways to Incorporate Tea', 'https://twiningsusa.com/blogs/articles/four-ways-to-incorporate-tea-into-your-daily-routine', '冷茶与果汁配搭的做法'],
  'purees': ['The Perfect Purée · Beverage', 'https://perfectpuree.com/beverage/', '饮用果泥品类及其在无酒精调饮中的用途'],
  'apple': ['Juicy Juice · Apple', 'https://juicyjuice.com/products/apple/', '苹果汁形态；商品配方可能加酸'],
  'grape': ['Juicy Juice · Our Products', 'https://juicyjuice.com/products/', '葡萄果汁饮品；品牌或批次可能为混合果汁'],
  'mixers': ['Fever-Tree · What Are Adult Soft Drinks?', 'https://fever-tree.com/en-gb/blog/what-are-adult-soft-drinks', '苏打水、汤力水及姜味汽水种类'],
  'tonics': ['Fever-Tree · Tonics', 'https://fever-tree.com/index.php/en-us/range/tonics', '汤力水与接骨木花汤力水'],
  'florals': ['Monin · Floral Flavors', 'https://monin.us/collections/florals', '可食用接骨木花、薰衣草、玫瑰及蜂蜜糖浆'],
  'vanilla': ['Monin · Vanilla Syrup', 'https://monin.us/products/vanilla-syrup', '饮品用香草糖浆'],
  'spice-latte': ['Monin · Cin-Gin Iced Latte', 'https://monin.us/products/cin-gin-iced-latte', '肉桂、姜糖浆与冰拿铁的组合'],
  'coconut': ['Vita Coco · Original', 'https://global.vitacoco.com/products/coconut-water-original-330', '椰子水；商品配料可有差别'],
  'cold-brew': ['Starbucks · Cold Brew', 'https://about.starbucks.com/uploads/2019/01/Starbucks_Cold_Brew_Infographic-1.pdf', '冷萃黑咖啡的原料与冷水萃取'],
  'latte': ['Starbucks at Home · Iced Latte', 'https://www.starbucksathome.com/recipes/iced-latte', '浓缩咖啡与冷牛奶'],
  'oat': ['Starbucks at Home · Iced Honey Oat Coffee', 'https://www.starbucksathome.com/gb/recipes/iced-honey-oat-coffee-recipe', '燕麦饮、蜂蜜与咖啡的组合'],
  'coffee-tonic': ['Starbucks at Home · Iced Coffee Tonic', 'https://www.starbucksathome.com/recipe-iced-coffee-tonic', '咖啡和汤力水配搭'],
  'almond': ['Silk · Unsweet Almondmilk', 'https://www.silk.com/plant-based-products/almondmilk/unsweet-almondmilk/', '扁桃仁饮及其原料来源'],
  'soy': ['Silk · Unsweet Soymilk', 'https://www.silk.com/plant-based-products/soymilk/unsweet-soymilk', '豆饮及其大豆来源'],
  'spritz': ['American Heart Association · Warm Weather', 'https://www.heart.org/en/healthy-living/exercise-and-physical-activity/getting-active/how-to-stay-active-in-warm-weather', '气泡水配果汁或柑橘的一般做法'],
  'gin-fizz': ['IBA · Gin Fizz', 'https://iba-world.com/iba-cocktail/gin-fizz/', '金酒、柠檬汁、糖浆与苏打水的搭配'],
  'sea-breeze': ['IBA · Sea Breeze', 'https://iba-world.com/iba-cocktail/sea-breeze/', '伏特加、蔓越莓汁与葡萄柚汁'],
  'cuba-libre': ['IBA · Cuba Libre', 'https://iba-world.com/iba-cocktail/cuba-libre/', '白朗姆、可乐与青柠汁'],
  'sunrise': ['IBA · Tequila Sunrise', 'https://iba-world.com/iba-cocktail/tequila-sunrise/', '龙舌兰酒、鲜橙汁与红石榴糖浆'],
  'tiki': ['IBA · IBA Tiki', 'https://iba-world.com/iba-cocktail/iba-tiki/', '菠萝汁、青柠汁与果泥'],
  'allergy': ['FDA · Have Food Allergies? Read the Label', 'https://www.fda.gov/consumers/consumer-updates/have-food-allergies-read-label', '产品标签、已知致敏原与交叉接触的限制'],
} as const

export type SourceId = keyof typeof sourceRegister
