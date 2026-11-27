# 更新记录

## 0.4.0 · Emotional Mixology Engine

- 新增六维连续风味、52 种原料、33 张配方及确定性候选搜索。保留 LEGACY MODE、初赛六方与旧收藏。
- 调酒台提供可选的临时原料柜、硬约束、合法换料和随实量变化的刻度。DrinkSpec 2.0 记录推荐与实倒，出杯后可授权线上题名。
- 美术、私人酒柜与收藏馆的只读适配协议、构建注意事项和建议合并顺序见[接入契约](docs/architecture/PHASE3_INTEGRATION.md)。[V0.4 验收](docs/qa/EMOTIONAL_MIXOLOGY.md)

## 0.3.0 · Intelligent Bartender

- 增加双语 Isack 人格、有限轮次的故事对白、逐字播放和可拒绝的六弦建议。保留四幕游戏和手动入口。
- 接入同源千问服务端代理。发送前征求同意，遇到错误可取消、重试或回到本地。对白协议独立版本化，DrinkSpec 继续使用 1.0。
- 新增代理与协议契约测试、桌面和模拟触屏交互测试，以及须单独授权运行的真实模型验收。实测范围见 [V0.3 验收](docs/qa/INTELLIGENT_BARTENDER.md)。

## 0.2.0 · Engineering Foundation

- 将定稿 DOM、Canvas、九项唯一媒体与字体许可移入可独立构建的工程，保留单文件运行。
- 分出六弦、配方、DrinkSpec 1.0、Isack 本地 Provider、调酒台、酒单和收藏模块。
- 确认后才持久化酒单。支持选择附带原文、单项删除、旧酒单读取、两页同时收藏和写入失败时会话保留。含酒精配方新增会话年龄确认。
- 六根弦、长按慢倒、点瓶、建议量捷径、返回、音轨、最终 PNG 均有实际浏览器回归；桌面和手机成对截图与初赛指纹进入版本管理。

## 0.1 · Competition

v0.1-competition 封存最终 Isack 版本。原始公开仓库的两个提交保留在历史中；main 增加一份归档提交。见 competition/v0.1。
