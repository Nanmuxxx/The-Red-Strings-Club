# 红弦俱乐部 · The Red Strings Club

> 「坐吧。今天，哪一刻还留在你心里？」—— 酒保 Isack

一间为调酒新手开门的像素酒馆。把今晚的经历讲给 Isack，再亲手决定想把哪种感受留在杯里。离开时，你可以带走一张在家也能照着做的酒单。

**[千问正式网页版 · 自适应情绪弦](https://d6bl5jxzacs0.agentqw.com/)** · [初赛历史版](https://p8hx0gx8m7tl.agentqw.com/)

正式网页现可手动定弦、调酒和保存本机酒单。当前千问作品托管仅发布 HTML，公网 AI 酒保和会员同步尚未接入。[发布及服务端配置](docs/adaptive-validation/QIANWEN-RELEASE.md)

![游戏实机画面：暗酒红色的墙纸上亮着红色招牌，Isack 站在木吧台后等你开口。](docs/images/club.png)

## Adaptive Emotional Strings · 本地集成验收

[进入酒馆](http://127.0.0.1:8886/) · [经典六弦](http://127.0.0.1:8886/?strings=classic) · [真实千问六案、录像与质量结论](docs/adaptive-validation/live/REVIEW.md) · [前一阶段集成验收记录](docs/adaptive-validation/ACCEPTANCE.md) · [上一阶段检查点](docs/adaptive/ACCEPTANCE.md)

Web 从故事弦开始。听完 Isack 对故事的理解，你可以决定这杯要留下什么。模型不可用时，可以直接命名、定味、拨弦和出杯。便携版从经典六弦开始，也可以手动选择故事弦。

## V0.8 Connected Experience · 本机体验

可以直接作为旅客调酒。打开「房间 → 会员卡」可使用本地合成会员查看同步预览。收藏、酒柜和口味在你确认后才开始同步。隐私中心管理 Isack 记忆、设备及删除操作。便携版可直接双击离线运行。

```sh
npm ci
npm run build
CLUB_LOCAL_DIR="$HOME/Library/Application Support/RedStringsClub/v08-local-test" npm run preview:web -- --port 8798 --strictPort
```

本地验收使用 Node 24.22.0。真实模型预算由服务端 `BARTENDER_V08_SESSION_ATTEMPTS` 单独设置，默认 0。[本机 Web](http://127.0.0.1:8798/) · [Portable 单文件](dist/portable/index.html) · [V0.8 验收与证据](docs/v08/ACCEPTANCE.md) · [部署与恢复](docs/v08/PLATFORM.md)

## V0.7 Integrated Alpha · 历史工作树

在集成工作树运行下列命令，然后打开 [本机 Web Edition](http://127.0.0.1:8797/)。无服务端配置时可以完成本地酒保、调酒与收藏的全流程。Portable Edition 双击打开 [单文件](dist/portable/index.html)。

```sh
npm ci
npm run build
npm run preview:web -- --port 8797 --strictPort
```

「房间」通往六弦、调酒台、收藏馆、私人酒柜与设置。在设置切换三套酒馆布景或初版机位。在调弦页勾选「这杯用我的酒柜与口味」后，酒方按已登记原料、工具和口味筛选。明确排除和过敏限制一直生效。收藏馆可切换纸本档案与记忆陈列柜，按保存时的实量逐项复做。

[集成验收与实机画面](docs/v07/ACCEPTANCE.md) · [三次额度内的真实千问演示](docs/v07/evidence/live/walkthrough.webm) · [私人存储与恢复](docs/architecture/ARCHIVE_V07.md) · [双构建运维](docs/integration/PLATFORM.md) · [首批无酒精实饮计划](docs/v07/SENSORY.md)

## V0.4 Emotional Mixology Engine · 本地验收版

Node.js 22.12 或更高版本。工程入口为 `app/index.html`，开发服务默认只监听本机。上方在线试玩指向初赛公开作品。

```sh
npm ci
npm run dev -- --port 5184 --strictPort
```

打开 [本机酒馆](http://127.0.0.1:5184/)。运行 `npm run build` 后，双击 `dist/index.html` 可离线制作、收藏和导出。浏览器本地收藏按站点或文件路径隔离。再次打开相同地址和相同的浏览器配置即可查看。

```sh
npm run typecheck
npm test
node scripts/verify-engine-parity.mjs
npx playwright install chromium
npm run build
npm run test:e2e
```

在线体验使用千问代理。将仓库根目录的 `.env.example` 复制为 `.env.local`，填入本项目获授权的百炼配置，再重启开发服务。密钥位于服务端。未配置时，直接进店即可使用本地规则。

讲完故事后，你可以授权将本桌对话发给 Isack、继续在本地制作，或跳过故事从零拨弦。Isack 最多追问三次。建议先显示在吧台，接下后仍可改弦。断线时可重试或改走本地路径。完整模型回复通过校验后才逐字显示。默认使用无酒精配方。调酒途中可返回修改。原始经历只在当前页保留，收藏时可主动勾选附上故事。纸酒单和下载图片均取自出杯时确认的实际用量。“我的酒单”支持打开和删除。打开同一来源下的初赛收藏时，仍能查看原酒单中的故事。

[初赛封存](competition/v0.1/README.md) · [架构与数据流](docs/architecture/ARCHITECTURE.md) · [DrinkSpec](docs/architecture/DRINK_SPEC.md) · [隐私](docs/architecture/SECURITY_AND_PRIVACY.md) · [V0.3 验收与截图](docs/qa/INTELLIGENT_BARTENDER.md) · [V0.2 基线](docs/qa/CHECKPOINT.md) · [后续路线](docs/roadmap/ROADMAP.md)

真实千问验收单独运行。在获得调用授权并启动 5183 端口的服务后执行 `npm run test:ai:live`。四组中英文虚构故事会经过实际代理与酒馆界面，成功后样本和截图位于 `output/playwright/live/`。普通测试使用合成响应和离线规则。

## Phase 3 试玩与验收

默认「风味调配」有 52 种备好可量取的原料和 33 张单杯模板。直接拨弦即可入场。「口味与手边原料」可选少甜、偏酸等倾向，限制库存、工具或排除原料。「配方依据」可查看推荐理由及候选，调酒时杯旁刻度同时显示目标与实倒估计。需要回看初赛六方时，从调弦页选「初赛原方」。已设硬约束须由玩家主动清空后才能切换。

真实千问可在出杯后应邀题名。另勾选可用摘要后，题记可引用该段摘要。按下发送前，酒单可直接保存或导出。感官风味来自原创估计，尚待真实制作。

[本轮验收、三组对比与桌面/手机截图](docs/qa/EMOTIONAL_MIXOLOGY.md) · [配方引擎](docs/architecture/RECIPE_ENGINE.md) · [实验室接入与合并顺序](docs/architecture/PHASE3_INTEGRATION.md)

## 第一杯，试试「比赛散场」

1. **讲一件事。** 在吧台选「比赛散场」，或写下自己的经历。想听店里的原创配乐《吧台余灯》，可以打开放在右上角的留声机。
2. **拨动六根情绪弦。** 勇气、释然、亲近、喜悦、眷恋、好奇可以同时存在。上下拖动琴弦，看看哪根占得最多。六根弦共同决定目标风味，旁边的候选酒方随口味与原料条件更新。
3. **亲手倒一杯。** 默认是无酒精特调，也可选鸡尾酒。点一下酒瓶取建议量，或长按慢倒，松手停下。杯中实际倒入的毫升数会写进酒单。
4. **带走酒方。** 出杯后可以翻看调制步骤、替代原料和量匙换算。收藏存在当前浏览器里，也可以把整张酒单下载为 PNG。

## 初赛原方回放 · 掌声还没散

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

V0.4 运行 `npm run build` 后打开 `dist/index.html`。根目录的 [index.html](./index.html) 是封存的初赛入口。像素场景、字体、音乐和配方逻辑都在这一个文件里。故事匹配与调酒计算在浏览器本地完成。

## 创作与致谢

千问小应用挑战赛 · 浙大专场参赛作品。灵感来自 Deconstructeam 的同名叙事游戏，本项目为非官方独立创意作品。酒保 Isack、酒馆像素场景、配方叙事和配乐《吧台余灯》均为本作创作。[游戏原作](https://store.steampowered.com/app/589780/The_Red_Strings_Club/)

字库采用 Fusion Pixel、VT323 和 Yellowtail。各字体的许可证已内嵌在页面底部的「制作与字库」中。
