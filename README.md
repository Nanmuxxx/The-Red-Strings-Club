# 红弦俱乐部 · The Red Strings Club

> 「坐吧。今天，哪一刻还留在你心里？」—— 酒保 Isack

一间为调酒新手开门的像素酒馆。把今晚的经历讲给 Isack，再亲手决定想把哪种感受留在杯里。离开时，你可以带走一张在家也能照着做的酒单。

**[推门进店 · 在线试玩](https://p8hx0gx8m7tl.agentqw.com/)**

![游戏实机画面：暗酒红色的墙纸上亮着红色招牌，Isack 站在木吧台后等你开口。](docs/images/club.png)

## V0.2 Engineering Foundation · 本地工程版

Node.js 22.12 或更高版本。工程入口为 `app/index.html`，开发服务默认只监听本机。上方在线试玩指向初赛公开作品。

```sh
npm ci
npm run dev -- --port 5173
```

打开 [本机酒馆](http://127.0.0.1:5173/)。运行 `npm run build` 后，双击 `dist/index.html` 可离线制作、收藏和导出。浏览器本地收藏按站点或文件路径隔离。再次打开相同地址和相同的浏览器配置即可查看。

```sh
npm run typecheck
npm test
node scripts/verify-engine-parity.mjs
npx playwright install chromium
npm run build
npm run test:e2e
```

Isack 使用本地规则给出问题和六弦初值，默认使用无酒精配方。调酒途中可返回修改。原始经历只在当前页保留，收藏时可主动勾选附上故事。纸酒单和下载图片均取自出杯时确认的实际用量。“我的酒单”支持打开和删除。打开同一来源下的初赛收藏时，仍能查看原酒单中的故事。

[初赛封存](competition/v0.1/README.md) · [架构与数据流](docs/architecture/ARCHITECTURE.md) · [DrinkSpec](docs/architecture/DRINK_SPEC.md) · [隐私](docs/architecture/SECURITY_AND_PRIVACY.md) · [阶段验收](docs/qa/CHECKPOINT.md) · [后续路线](docs/roadmap/ROADMAP.md)

## 第一杯，试试「比赛散场」

1. **讲一件事。** 在吧台选「比赛散场」，或写下自己的经历。想听店里的原创配乐《吧台余灯》，可以打开放在右上角的留声机。
2. **拨动六根情绪弦。** 勇气、释然、亲近、喜悦、眷恋、好奇可以同时存在。上下拖动琴弦，看看哪根占得最多。最强的一根决定基础酒方，其余弦的比重会改变配料和用量，旁边的酒方会随之更新。
3. **亲手倒一杯。** 默认是无酒精特调，也可选鸡尾酒。点一下酒瓶取建议量，或长按慢倒，松手停下。杯中实际倒入的毫升数会写进酒单。
4. **带走酒方。** 出杯后可以翻看调制步骤、替代原料和量匙换算。收藏存在当前浏览器里，也可以把整张酒单下载为 PNG。

## Isack 的酒单 · 掌声还没散

选「比赛散场」，留下 **70% 勇气、30% 释然**。姜汁汽水带一点辛辣，像刚走下台时还没平复的呼吸。释然的那根弦给梨汁留了 20 mL，让最后一口柔和些。

| 一杯无酒精特调 | 用量 |
| --- | ---: |
| 冷乌龙茶 | 45 mL |
| 青柠汁 | 10 mL |
| 梨汁 | 20 mL |
| 姜汁汽水 | 70 mL |

普通玻璃杯装半杯冰，倒入冷茶、青柠汁和梨汁，最后沿杯壁加入姜汁汽水。用勺子从杯底轻提一下就好。手边只有标准量匙也能做，1 汤匙约 15 mL，1 茶匙约 5 mL。

想给同一段经历另一种味道？把「释然」调成主弦，Isack 会换上以乌龙和白梨为主的《雨停在门口》。

## 离线运行

下载仓库中的 [index.html](./index.html)，用浏览器直接打开即可。像素场景、字体、音乐和配方逻辑都在这一个文件里。故事匹配与调酒计算在浏览器本地完成。

## 创作与致谢

千问小应用挑战赛 · 浙大专场参赛作品。灵感来自 Deconstructeam 的同名叙事游戏，本项目为非官方独立创意作品。酒保 Isack、酒馆像素场景、配方叙事和配乐《吧台余灯》均为本作创作。[游戏原作](https://store.steampowered.com/app/589780/The_Red_Strings_Club/)

字库采用 Fusion Pixel、VT323 和 Yellowtail。各字体的许可证已内嵌在页面底部的「制作与字库」中。
