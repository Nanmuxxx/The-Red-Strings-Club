# 资产来源与许可

**VERIFIED**　从初赛定稿解码的 9 份独立二进制素材与工程内文件逐字节一致。初赛页面两处引用了同一张 Isack 待机图。以下路径均相对 `app/src/assets/`。

| 文件 | 规格与用途 | SHA-256 |
| --- | --- | --- |
| `audio/bar-afterglow.m4a` | 54.857 秒，AAC，32 kHz，立体声；《吧台余灯》 | `40bd80f543d6a6e29cb0e35e14c2ef6e172811c3adf6d7d1142c877d67cd1307` |
| `fonts/fusion-zh-hans.woff2` | Fusion Pixel，12px 简体中文比例字 | `36af87a9bfee40173d7eff551558f02258a98304b1ec74dab4773e9931682fc7` |
| `fonts/vt323.ttf` | VT323，英文与数字 | `cf4de751ada78ceac033dbe16a687742939995b77bc2a052ae17a4957958594d` |
| `fonts/yellowtail.ttf` | Yellowtail，品牌手写字 | `3e06841b13000975f3cc38aa84e326e601a4378a4c52d50b5e9fee3598c5d236` |
| `scene/club.png` | 640 × 230，酒馆静景 | `4bc117fa818bd8d7b8b20fbbc6e9932299b2182ab5442ec324f32f48f5a6e143` |
| `scene/isack-0.png` | 48 × 76，Isack 透明角色帧 | `3fddf7ee04df61f5de2f426c02be1163285b761ec1f4cee71d949deb5fed03cb` |
| `scene/isack-1.png` | 48 × 76，Isack 透明角色帧 | `4bb7de1ddd460cbeeb94f7aa0e837b8899ab47f792ebf6476b9958cab867fea0` |
| `scene/isack-2.png` | 48 × 76，Isack 透明角色帧 | `a1d9b15f864774a76e35970076f133df0d387ba1ea2aedbbcb0c7a0b3287100d` |
| `scene/isack-3.png` | 48 × 76，Isack 透明角色帧 | `baff54a9f063d3a8f8e0d17b71b2780d24a2578e99176b86cb6274c3cc784856` |

## 来源边界

| 类别 | 依据 | 维护状态 |
| --- | --- | --- |
| 本作原创声明 | 初赛 README、制作声明及《视觉对照与实测》将酒馆、Isack、酒具、调酒叙事和《吧台余灯》列为本作创作。四帧角色、酒馆原图与音轨均从定稿中提取。 | IMPLEMENTED · 保留定稿与记录。创作工具、分层工程、音轨分轨和权利转让凭据未见于原提交包。公开发行前由项目所有者确权。 |
| 运行时绘制 | `art/room.ts`、`art/painter.ts`、`art/glass.ts` 从原 Canvas 绘制程序迁移。瓶身、标签、酒杯、招牌、壁灯、吧椅以原生像素图元构成；琴与调酒近景由交互绘图模块补全。倒酒、碰杯、拨弦音效由 Web Audio 合成。 | IMPLEMENTED · 像素、音效按程序版本归档。|
| 开源字库 | Fusion Pixel 和 VT323 附 SIL OFL 1.1；Yellowtail 随附 Apache 2.0。Fusion 的组成字体另有 Ark Pixel、Galmuri 等随附版权及许可文本。 | VERIFIED · 工程入口中 `#fontLicenses` 的完整声明和定稿文本逐字相同，可在“制作与字库”查看。 |
| 第三方参考 | 初赛记录列出 Deconstructeam 同名游戏的 Steam 页面、itch.io 页面与预告片，用于研究场景构图。初赛交付使用同名致敬标题。 | BLOCKED · 正式品牌独立化和名称使用的最终审核由 Product Owner 决定。本轮沿用初赛名称。 |

字体来源可从 [Fusion Pixel](https://github.com/TakWolf/fusion-pixel-font)、[VT323](https://fonts.google.com/specimen/VT323) 与 [Yellowtail](https://fonts.google.com/specimen/Yellowtail) 追溯。登记基于随附文件与创作记录，未对比上游 release 二进制签名。

## 加载入口

场景和音乐在 HTML 中以模块资源路径声明，字体由本地 CSS 加载，四帧动画在 `registry.ts` 注册。初赛与工程构建各自保留嵌入资产的单文件模式。发布前更新任一登记文件时，重算 SHA-256，并在两种屏幕上复核裁切、中文字形、像素边缘与音乐播放。
