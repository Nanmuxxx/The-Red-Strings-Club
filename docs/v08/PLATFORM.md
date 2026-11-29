# 会员身份、同步与部署

## ADR 008 · 已采纳

会员资料是一行名字，只有会话所有者可以读取。浏览器在同源 API 使用 HttpOnly Cookie。生产模板仅在会员主动进入 `/api/club/access-login` 时使用 Cloudflare Access 及 Owner 选定的身份提供方。Worker 通过 jose 的远程 JWKS 校验 RS256 签名、固定发行方、应用 AUD、有效时限、subject 和人类用户邮箱声明；只持久化经验证的 subject。本项目不收集密码，身份提供方负责其账户登录、注册策略和恢复。Access 允许哪些外部访客成为用户，仍需在公网试点确定。[Access JWT 校验](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/)

初次登录生成随机会员 ID，签发由 jose 管理的 HS256 应用设备会话，8 小时到期。每次私有请求均校验签名、时限和服务端有效设备。Cookie 为 HttpOnly、SameSite=Strict，生产还要求 Secure 及 __Host- 前缀。登出撤销当前设备记录，另一设备可单独撤销。再次明确选择登录可复用身份提供方的 SSO。删除会员级联清理本应用数据，外部 IdP 的用户及上游登录会话由 IdP 管理。同一主体再次注册将取得新会员 ID。

本地 Vite 适配器只接受直连环回地址和环回 Host，明确使用固定的 amber 与 indigo 合成身份，同一个别名在不同设备指向同一会员。该适配器不进入 Worker bundle。此模式没有密码，适用于隔离测试和本机演示。真实个人资料不应导入本地测试账号。

## 数据及一致性

D1 的 SQLite 语义可复用本地迁移，采用一组关系表维护归属、唯一键、设备和操作顺序。保留成员、设备、按所有者索引的当前记录、只含操作指纹的去重表和分钟限流计数。方案未使用 R2。酒柜记录沿用 PantryProfile（含口味偏好），收藏记录接收 Archive V3 的严格投影及保存时的 DrinkSpec。云端仅保留当前值，清空或删除写入 tombstone，避免设备离线后恢复旧值。

写入由两段组成。应用从已验证的设备获得 owner，所有 SQL 绑定该 owner，客户端的期望会员 ID 仅作为一致性检查。D1 batch 将基于当前版本的条件插入、当前值更新和回执读取作为一个事务；重复 opId 携带相同内容取得原确认版本，不同内容被拒绝。每批最多 32 项，每项独立提交，断线时按原 opId 重试。增量读取按全局递增序号排序、按会员过滤，每页最多 50 行。在一次 pull 期间再次编辑可作为较新序号出现在后页。跨设备冲突返回目前的版本和记录，客户端保留待处理的本地版本。[D1 事务批处理](https://developers.cloudflare.com/d1/worker-api/d1-database/#batch)

## 环境与操作

- 本地开发与 Web 预览使用 Node 24（node:sqlite）、npm ci 及 Vite。可设置 CLUB_LOCAL_DIR 为仅当前用户有权限、位于项目和静态资源目录之外的绝对路径。默认值是 OS 临时目录中的工作树路径散列子目录。目录内存放 SQLite 数据库及本地测试会话签名材料。重启可恢复，OS 清理临时目录后丢失。不要将此处文件提交到 Git。
- 本地回归使用全新的临时 CLUB_LOCAL_DIR，单测使用独立内存数据库。浏览器从同一环回端口加载应用和 API。只在此环境使用合成身份。
- 隔离云测试准备以 platform/connected/wrangler.template.toml 默认环境为基础。生产使用同文件的 production 环境，两者使用各自的 Worker、D1、Access 应用、AUD、签名密钥及路由。在批准的私有配置副本中填入已创建的绑定、团队地址及数据库 ID。将 CLUB_SESSION_SECRET 作为 Worker Secret 注入，至少 32 随机字节的 base64url 编码。轮换此密钥会使现有设备 Cookie 失效。所有环境均避免在命令行参数或日志输出密钥。
- Owner 批准后，先在私有测试域绑定同源路径 /api/club/* 到 Worker，精确保护 /api/club/access-login。游戏 HTML、静态资源、游客路径公开可读。通过 Web 工件供应前端，原 V0.7 bartender 路径路由到单独服务，另行配额和授权。生产使用 HTTPS，禁止对本地测试适配器反向代理。关闭 Worker 预览地址，保留 API 的 private, no-store 和静态资源白名单缓存。
- 发布顺序是记录当前 Worker 和静态版本、备份、应用向后兼容迁移、部署并验证私有 API、最后切换静态 Web 版本。Portable 使用独立本地工件。冒烟覆盖两个 IdP 用户、不同设备、撤销、删号、恢复、离线游客。生产开放前需要 Owner 确认授权、数据保留、法律文案、真实成本和限流策略。
- 本地 SQLite 备份使用 `sqlite3 "$db" ".backup '$snapshot'"` 写入新的受控文件。保护快照并分开保管测试签名密钥。恢复到独立路径，运行 PRAGMA integrity_check 和 PRAGMA foreign_key_check，用合成记录复核后切换 CLUB_LOCAL_DIR；保持原路径至复核完成。单测实际用 SQLite VACUUM INTO 生成快照，重新打开并检查 schema 版本、完整性和保存值。首迁移创建新库，遇到未来 schema 版本会拒绝打开。
- D1 迁移由 Wrangler 维护 d1_migrations 账本。将模版复制到同目录后可基于隔离绑定运行 `wrangler d1 migrations apply CLUB_DB --local --config <配置>`。公网操作需 Owner 批准，先用 `wrangler d1 time-travel info` 记录迁移前 bookmark，并按保留策略导出备份。故障时先停写，回切前端与 Worker 版本；仅在独立恢复验证及 Owner 确认后，以 bookmark 执行恢复。数据库时间回退会丢失 bookmark 后所有成员的新写入，先导出、核对期间操作并处理删除请求后才能重新开放。首迁移的隔离空库可切回部署前空库，禁止用删表替代在线回滚。[D1 Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/)
- 默认不输出请求正文、令牌、subject、收藏或故事，Worker observability 模板禁用。建议隔离试点统计状态码、分钟级请求总数、D1 读写量、拒绝率和容量告警。限制为每分钟登录 40 次（当前全实例共享数据库窗口）、每会员经预期账号检查的请求 240 次、每请求 256 KiB、每行 64 KiB、每会员至多 2000 个记录标识、50000 个常规操作。达到容量时停止新写入，既有数据可读取、删除及导出。删除云端数据保留墓碑和操作指纹，删除账户才清理两者。D1 分钟窗口属于应用级限流，公网边缘流量防护、全站硬预算和告警通知仍需账号侧配置验收。

## 验证边界

本地 API 套件以合成会话检验认证失败、跨账号 UUID 复用、过期与撤销、CSRF 来源及 JSON 检查、额度、按键参数化、内容准入、并发、幂等、墓碑、删除级联及备份。没有调用真实模型或导入真实会员数据。公网身份提供方回调、D1 跨地域行为、备份保留窗口、云账单和生产回滚仍需隔离试点及 Owner 授权。
