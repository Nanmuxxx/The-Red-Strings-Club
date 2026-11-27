# 红弦俱乐部协作约定

Product Owner 决定艺术方向、品牌、正式发布及最终验收。常规开发、构建、测试在本地 develop 或独立功能 worktree 进行。main 与 v0.1-competition 指向可独立运行的稳定初赛版。禁止覆盖根目录参赛 HTML、修改封存件、强推和改写历史。凭据、付费服务、破坏性操作、正式发布及重大方向变动先与 Owner 确认。

- 网页设计与布局审查先说明并读取 design-taste-frontend，结合 frontend-art-direction、历史截图和真实四幕游戏复核。保留酒红墙面、深紫阴影、像素缩放、真实字体、Isack、酒具和原谱。通用网站检查与本项目冲突的条目逐项披露。
- app/src/domain 与 engines 为严格类型、纯计算层。提供者输出候选情绪，用户确认，确定性代码生成酒方。推荐量、倒入量和已确认酒单有不同生命周期。改变配方时跑初赛对照，持久协议变更须设计版本升级。
- 最终酒单、PNG 与收藏共享同一 DrinkSpec。故事默认仅在内存，明示同意后可附入收藏。含酒精选项经过会话内成年确认，默认无酒精。线上建议必须经过发送同意和双端协议校验。DASHSCOPE_API_KEY 仅放本项目服务端。
- 新增素材记录二进制摘要、来源、授权与未知项。程序生成的像素美术同样受保护。核验采用本地 Chromium 桌面和模拟触屏，注明设备边界。日常运行 npm run typecheck、npm test、npm run build、npm run test:e2e，以及 scripts/verify-engine-parity.mjs。
- 多 Agent 按领域分配独立分支和目录。Supervisor 确认接口和合并顺序。禁止同时编辑同一核心文件。Phase 2 先集成协议与人格，再集成代理、场景与端到端证据。普通回归使用虚构数据。真实 Qwen 验收需要本项目授权配置，样本来源必须标明。
- 任务只使用 NOT STARTED、IN PROGRESS、IMPLEMENTED、VERIFIED、BLOCKED 五种状态。运行时的“已验证”需对应测试、截图或指纹，未来计划单列。涉及外部提交、发布和用户资料传输时以 Owner 实际授意为准。
