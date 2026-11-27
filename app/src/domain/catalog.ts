import type { BaseRecipe, EmotionString, Ingredient } from './model'

export const examples = [
  '刚结束比赛，走出会场时，我的手还在发抖。',
  '在站台和朋友道别。车开了，我还站在原地。',
  '凌晨收到录取通知，我把那句话读了三遍。'
];
export const menu: Record<EmotionString, BaseRecipe> = {
  spark: {name:'掌声还没散', feeling:'再勇敢一点', flavor:'青柠 · 姜香 · 气泡', english:'ENCORE', color:'#ef9e53', garnish:'lime',
    reason:'姜的辛辣先抬起舌尖，青柠紧跟着冒出来。把那股还没用完的劲留给第一口。',
    base:['冷乌龙茶','白朗姆酒'], extras:[['青柠汁',10],['姜汁汽水',90]], swap:'青柠可换等量柠檬汁。想要更有冲劲，选姜味更浓的汽水。'},
  rain: {name:'雨停在门口', feeling:'松一口气', flavor:'乌龙 · 白梨 · 清甜', english:'AFTER RAIN', color:'#b6c889', garnish:'pear',
    reason:'梨汁把茶的涩味放轻，最后一点气泡慢慢散开。给紧绷过的这一晚留一个轻轻的收尾。',
    base:['冷乌龙茶','金酒'], extras:[['梨汁',60],['苏打水',60]], swap:'没有梨汁可以换苹果汁。想再清淡一点，多加 15 mL 苏打水。'},
  warm: {name:'下一班月台', feeling:'再靠近一点', flavor:'红茶 · 苹果 · 暖香', english:'NEXT PLATFORM', color:'#d28761', garnish:'apple',
    reason:'苹果的甜从红茶里慢慢透出来。熟悉的味道适合把道别时来不及说完的话多留一会儿。',
    base:['冷红茶','威士忌'], extras:[['苹果汁',75],['冷红茶',45]], swap:'苹果汁可换梨汁。喜欢果香的话，切一薄片苹果放进杯里。'},
  bright: {name:'凌晨来信', feeling:'把快乐放大', flavor:'橙香 · 柠檬 · 气泡', english:'GOOD TIDINGS', color:'#edb54d', garnish:'orange',
    reason:'橙汁亮在最前面，细小的气泡把香气带上来。每一口都像把那个好消息重新读一遍。',
    base:['苏打水','白朗姆酒'], extras:[['橙汁',75],['柠檬味汽水',45]], swap:'橙汁可换橘子汁。觉得偏甜，把柠檬味汽水换成等量苏打水。'},
  quiet: {name:'留一盏灯', feeling:'好好回味', flavor:'茉莉 · 白桃 · 回甘', english:'ONE LIGHT ON', color:'#d8a6a1', garnish:'pear',
    reason:'白桃的甜先到，茉莉茶香留到最后。给那些舍不得一下子说完的事，留一点余味。',
    base:['冷茉莉茶','伏特加'], extras:[['白桃汁',60],['冷茉莉茶',45]], swap:'白桃汁可换白葡萄汁。茶用常温水泡好再冷藏，入口更柔和。'},
  fresh: {name:'沿河吹风', feeling:'换个心情', flavor:'柠檬 · 青茶 · 清爽', english:'RIVER WALK', color:'#94bdb5', garnish:'lime',
    reason:'柠檬把第一口提亮，后面是清茶的回甘。就像临时换条路回家，熟悉的一晚也有新鲜的一面。',
    base:['冷绿茶','金酒'], extras:[['柠檬汁',10],['无糖气泡茶',90]], swap:'没有气泡茶，可用 45 mL 苏打水加 45 mL 冷茶替代。'}
};
export const voices = {
 spark:{label:'勇气',note:'姜汁汽水',color:'#e97d86',dose:35},
 rain:{label:'释然',note:'梨汁',color:'#92bec2',dose:65},
 warm:{label:'亲近',note:'苹果汁',color:'#ce9982',dose:60},
 bright:{label:'喜悦',note:'橙汁',color:'#e4b878',dose:55},
 quiet:{label:'眷恋',note:'冷茉莉茶',color:'#c19eb9',dose:50},
 fresh:{label:'好奇',note:'无糖气泡茶',color:'#9bb29b',dose:40}
};

/** IDs remain stable if the bar renames an ingredient on its menu. */
const ingredientNames = {
  'oolong-tea': '冷乌龙茶',
  'white-rum': '白朗姆酒',
  'lime-juice': '青柠汁',
  'ginger-soda': '姜汁汽水',
  gin: '金酒',
  'pear-juice': '梨汁',
  soda: '苏打水',
  'black-tea': '冷红茶',
  whisky: '威士忌',
  'apple-juice': '苹果汁',
  'orange-juice': '橙汁',
  'lemon-soda': '柠檬味汽水',
  'jasmine-tea': '冷茉莉茶',
  vodka: '伏特加',
  'peach-juice': '白桃汁',
  'green-tea': '冷绿茶',
  'lemon-juice': '柠檬汁',
  'sparkling-tea': '无糖气泡茶',
}
export const ingredientCatalog: Ingredient[] = Object.entries(ingredientNames).map(([id, name]) => ({
  id, name, carbonated: /汽水|苏打水|气泡/.test(name),
}))
export function ingredientFor(name: string): Ingredient {
  const ingredient = ingredientCatalog.find(item => item.name === name)
  if (!ingredient) throw new RangeError('配方包含未登记的原料')
  return ingredient
}
