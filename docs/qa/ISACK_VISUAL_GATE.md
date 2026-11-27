# V0.3 实页视觉门禁

最终集成构建由 design-taste-frontend 在本地 Chromium 实测。GATE: OPEN 16，三项已登记豁免。每项保留的影响如下。

| 检查 | 所在位置 | 视口宽度 | 保留原因 |
| --- | --- | --- | --- |
| hero-screen | section#club | 1440 | 酒馆画面按原画比例展示，余下高度供 HUD 与对白使用。 |
| hero-screen | div.world > footer.legal | 1440 | 酒馆画面按原画比例展示，余下高度供 HUD 与对白使用。 |
| section-height | div.world > footer.legal | 1440 | 对白随轮次和语言自然增长，页脚只占署名与许可需要的高度。 |
| section-height | section#club | 1440 | 对白随轮次和语言自然增长，页脚只占署名与许可需要的高度。 |
| one-section | div.world > footer.legal | 1440 | HUD、角色场景和对白是同一幕的多个游戏部件。 |
| one-section | div#talk | 1440 | HUD、角色场景和对白是同一幕的多个游戏部件。 |
| container-edges | div.world > footer.legal | 1440 | 场景、HUD、对白内边框和操作区各有原定对齐线。 |
| container-edges | div.world > header.hud | 1440 | 场景、HUD、对白内边框和操作区各有原定对齐线。 |
| container-edges | a.skip | 1440 | 场景、HUD、对白内边框和操作区各有原定对齐线。 |
| container-edges | div.world | 1440 | 场景、HUD、对白内边框和操作区各有原定对齐线。 |
| container-edges | section#club | 1440 | 场景、HUD、对白内边框和操作区各有原定对齐线。 |
| container-edges | span#count | 1440 | 场景、HUD、对白内边框和操作区各有原定对齐线。 |
| container-edges | label#storyLabel | 1440 | 场景、HUD、对白内边框和操作区各有原定对齐线。 |
| container-edges | div#talk | 1440 | 场景、HUD、对白内边框和操作区各有原定对齐线。 |
| off-grid | div#storyExamples > button.word:nth-of-type(1) | 390 | 故事选项和手动拨弦保留可辨识的操作缩进与触摸面积。 |
| container | page | 1440, 390 | 保留游戏的 world / chapter / talk 层次及现有 Canvas 触点。 |

三项豁免对应手写墙面招牌与读屏标题、640 × 230 像素背景的最近邻放大、以及由四幕操作承担的叙事动效。项目继续使用原有深紫阴影和像素字体。

工具另列四个 WARN：静态 HTTP 检查时 /api/bartender/status 不存在、标题尺度、跳转链接和分享元信息。静态托管或 file 入口可使用本地规则；真正的代理状态由 Vite 同源服务返回。

六弦预览在窄屏使用两排，每排三根。长英文弦名在 320、390、768、820 宽度复核；真实键盘弹出、读屏顺序的主观体验及设备音响仍待实机。
