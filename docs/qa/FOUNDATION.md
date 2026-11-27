# V0.2 工程版验收

**VERIFIED · Chromium 桌面与模拟触屏。** 2026-11-27 运行 `npm run test:e2e`，24 passed（18.4 秒，无重试）。随后以 CSS 布局视口宽度加强窄屏横向溢出断言，重跑带截图套件，24 passed（23.6 秒）。最终整合了单文件图标与移动对白高度修正之后再次执行 CAPTURE_EVIDENCE=1，24 passed（23.5 秒）。同一套操作对比初赛与工程版，并对新版收藏夹补测。构建后的应用从本地文件直接打开。

| 版本与范围 | 桌面 | 手机 |
| --- | ---: | ---: |
| 初赛 · 完整离线流程、六个主弦、响应式长文本、常规动效 | 4/4 | 4/4 |
| V0.2 · 同上，含年龄确认与中途查看酒单夹 | 4/4 | 4/4 |
| V0.2 · 旧收藏与损坏数据共存、故事同意与删除、写入失败、双标签保存 | 4/4 | 4/4 |

## 配方与状态

- 勇气主弦预览《掌声还没散》。提高释然权重会改变推荐量，设为主弦后预览《雨停在门口》。原文和确认后的弦值在返回改写或重进调酒台后可读。
- 补充手势复测于 390×844 断网触屏下发送 touchStart → touchMove → touchEnd 拖动第二根弦。初赛与工程版均得到释然 59%、勇气 41%，预览切换为《雨停在门口》。
- 默认无酒精。点击鸡尾酒有年龄确认，取消后仍是茶基底，确认后可切换为金酒。
- 鼠标与模拟触屏各完成一次慢倒，第一瓶停在小于标准值的实量。其他瓶短按取满。调酒台打开酒单夹再返回，实量保留。纸单、导出 PNG 绘制时的用量、刷新后重新打开的收藏逐项一致。
- 验证酒馆原图已解码、招牌画布有像素、全部三种字体已加载。开启《吧台余灯》后，音频时间推进，普通切幕不中断，按钮可暂停。常规动效下观察到 Isack 更换姿态、对白逐字呈现、按 Enter 可完成定量倒入。
- 默认收藏保存最终配方。立即刷新仍可打开，默认存储内容没有故事原文。主动勾选后可连同原文打开。删除先取消再确认，刷新检查记录已清除。
- 同一来源的两个标签并行保存不同配方，两张都可读取。读取 v1 手工配比时保留原用量与故事；损坏的 v2 记录不改写。模拟存储配额用尽时，提示会话存储，刷新前仍可打开。
- 完整主流程在进入页面之前先断网，包含下载与刷新，捕获 0 个 HTTP(S) 请求和 0 个脚本异常。

## 截图对照

每张都是实机 Chromium 全页截图，图内长酒单可放大阅读。视口为桌面 1440×900、模拟触屏 390×844。测试另外在 320、390、768、820、1024 像素宽度使用 180 字故事实测四幕无横向滚动。

| 幕 | 桌面初赛 / V0.2 | 手机初赛 / V0.2 |
| --- | --- | --- |
| 酒馆 | [初赛](screenshots/baseline-desktop-club.png) / [V0.2](screenshots/foundation-desktop-club.png) | [初赛](screenshots/baseline-mobile-club.png) / [V0.2](screenshots/foundation-mobile-club.png) |
| 调弦 | [初赛](screenshots/baseline-desktop-tune.png) / [V0.2](screenshots/foundation-desktop-tune.png) | [初赛](screenshots/baseline-mobile-tune.png) / [V0.2](screenshots/foundation-mobile-tune.png) |
| 调酒 | [初赛](screenshots/baseline-desktop-mix.png) / [V0.2](screenshots/foundation-desktop-mix.png) | [初赛](screenshots/baseline-mobile-mix.png) / [V0.2](screenshots/foundation-mobile-mix.png) |
| 酒单 | [初赛](screenshots/baseline-desktop-receipt.png) / [V0.2](screenshots/foundation-desktop-receipt.png) | [初赛](screenshots/baseline-mobile-receipt.png) / [V0.2](screenshots/foundation-mobile-receipt.png) |

逐张查看后，对酒馆画面区域再次作逐像素比较。桌面区域从 (80, 68) 起取 1280×460，手机从 (0, 51) 起取 390×224，两个区域的 RGB 像素均完全相同。两端均保留实心像素边缘、招牌、人物姿态与对话的阅读顺序。调弦新增故事对应的本地问句，手机内容增加 10 像素。纸单增加过敏原提示及收藏时附故事的选择，桌面全页从 972 增至 1077 像素，手机从 1329 增至 1443 像素。长按由浏览器帧时间驱动，截图重跑时实量可能相差数毫升，测试按当次实量验证。

## 复验

```sh
npm ci
npx playwright install chromium
npm run build
npm run test:e2e
CAPTURE_EVIDENCE=1 npm run test:e2e
```

构建产物 `dist/index.html` 是独立文件。离线验证从本地文件运行，普通 HTTP 部署的首次断网访问、PWA 缓存、iOS / Android 真机、Firefox、Safari、系统输出设备及音响听感未实测。视觉技能的检查结果另见设计文档。
