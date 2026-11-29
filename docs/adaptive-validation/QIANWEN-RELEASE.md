# 千问正式网页发布

2026-11-29，原「制作红弦俱乐部网页作品」项目新建永久公开网页。产品版本来自 `2881f8109a6962cc086b13dad6aea19edd5baf1d`，已合入 main。[正式网页](https://d6bl5jxzacs0.agentqw.com/) · [原比赛网页](https://p8hx0gx8m7tl.agentqw.com/)

**网页发布 VERIFIED。** `npm run build:qianwen` 生成单文件 `dist/qianwen/index.html`。此次产物 2,820,444 字节，SHA-256 为 `78906d5d19b8afc91b808ab44ea50033a2d1d3fb59c2dc2685798e8e04d80721`。已确认百炼密钥不在产物中。千问客户端确认公开发布，匿名 GET 返回 200。平台附加网页外壳后为 2,827,579 字节，正式网页内的游戏 JavaScript 与本地发布包逐字节相同。

**公网 AI 和会员服务 BLOCKED。** 发布时，正式域名的 `/api/bartender/status` 与 `/api/club/session?guest=1` 返回首页 HTML，两个响应的 SHA-256 与首页一致。当前作品空间提供静态网页卡片。游戏会进入可编辑故事弦，本地调酒、浏览器收藏和复做可用。没有把本机的测试会员服务暴露到公网。

## 正式 AI 授权与绑定

Owner 已授权正式客户端的北京 qwen-flash 不设应用累计调用次数上限；对验证脚本的单次授权与此独立。部署包使用真实的 Isack 适配器、发送同意、状态和结构校验、超时及短时限流。供应商自己的限流、余额和账单仍适用。当前项目尚缺可持有密钥且可对外服务的生产托管绑定。

1. `npm run build:bartender` 生成 `dist/bartender/production-bartender.js`，暴露标准 Fetch 处理器。可绑定三个路径 `/api/bartender/status`、`/api/bartender`、`/api/bartender/narrative`。若平台使用其他调用约定，需用该平台的服务端 HTTP 适配层转发。
2. 在该服务端的环境绑定中设置 `APP_ORIGIN` 为实际发布的千问网页 origin，`DASHSCOPE_API_KEY` 为百炼服务端密钥，`QWEN_PRODUCTION_ATTEMPTS=unlimited`；项目使用独立北京工作空间时再设置 `QWEN_BEIJING_WORKSPACE`。默认关闭。当服务端有自己的 HTTPS 域名时，另设 `API_ORIGIN` 为该域名 origin。
3. 同源托管时沿用当前前端包。跨域托管时在构建网页时设置 `VITE_BARTENDER_API_ORIGIN` 为后端 HTTPS origin，再在千问发布该包。若新卡片获得新域名，更新服务端 `APP_ORIGIN`。前端只包含服务地址；服务端仅允许绑定的来源发起跨域请求。
4. 生产验收须从公开网页验证状态接口的 JSON 与能力响应头，再经发送同意，用虚构故事确认真实候选能进入调弦流程。会员、酒柜跨设备同步另需绑定原有 `/api/club/*`、身份及数据库。[会员服务说明](../v08/PLATFORM.md)
