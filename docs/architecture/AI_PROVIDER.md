# Isack 的模型接口

V0.3 在线模式使用千问，北京地域，默认模型 `qwen-flash`。该模型的北京能力表列有文本和结构化输出。服务端使用 Chat Completions 的 JSON Object 模式，关闭思考、搜索及流式传输。浏览器逐字显示通过校验的对白。[模型能力](https://help.aliyun.com/zh/model-studio/qwen-flash) · [结构化输出](https://help.aliyun.com/zh/model-studio/qwen-structured-output) · [Chat Completions](https://help.aliyun.com/zh/model-studio/qwen-api-via-openai-chat-completions/)

## 本地运行

在本分支根目录执行 `npm ci`。把 `.env.example` 复制为 `.env.local`，在本机填写 Owner 授权的北京百炼 `DASHSCOPE_API_KEY`，重启 `npm run dev`。无需配置 Key 即可使用本地酒馆。`npm run build` 生成 `dist/index.html`，直接打开即可离线游玩。`npm run preview` 是带同源代理的本机 HTTP 预览。Vite 的服务端适配器只接受 loopback Host，密钥没有 `VITE_` 前缀。

默认使用 `https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions`。可填写 `QWEN_BEIJING_WORKSPACE=llm-…` 切到同地域的业务空间域名，或填写支持非思考 JSON 模式的 `QWEN_MODEL`。每次切换型号均需重新验证实际输出。地点、路径和协议由代码确定，浏览器无法指定上游 URL。[北京接入域名](https://help.aliyun.com/zh/model-studio/beijing-access-information)

## 浏览器契约

| 请求 | 返回 |
|---|---|
| `GET /api/bartender/status` | `{"available":true,"provider":"qwen"}` 表示服务端已配置，未验证模型是否在线或余额是否可用。缺少有效配置时返回 `{"available":false,"provider":null}`。此请求不访问百炼。 |
| `POST /api/bartender` | 请求头为 `Content-Type: application/json`，请求和成功响应使用 [Bartender 协议](BARTENDER_RESPONSE.md)。错误体为 `{"error":{"code":"…"}}`。所有返回禁用缓存。 |
| 成功响应头 `X-Bartender-Source` | `qwen` 表示已收到并校验真实上游返回的对白。`local-safety` 表示显示固定安全回应。前置本地筛查命中时没有上游调用，模型识别出危机时也会采用固定安全措辞。 |

下表为客户端可识别的错误码。失败可回退至本地规则、保留输入，并由用户决定是否再次发送。显式重试生成新请求 ID，传输层不会自动重发网络错误。

| HTTP | error.code | 含义 |
|---|---|---|
| 400 / 413 / 415 | invalid_request / body_too_large / content_type | 参数、同意、字节或媒体类型不符 |
| 403 / 404 / 405 | origin_denied / not_found / method | 来源、路径或方法不符 |
| 409 / 429 | duplicate / rate_limited | 一分钟内重复的请求 ID，或本机代理额度已满 |
| 503 | unconfigured / provider_auth | 缺少配置，或服务端凭据未获上游授权 |
| 429 / 422 | provider_limit / provider_filtered | 上游限流或过滤 |
| 499 / 504 | cancelled / timeout | 连接已取消，或请求超时 |
| 502 | network / provider_error / invalid_output | 网络中断、其他上游错误、或两次输出均未通过验证 |

## 请求与计量

1. 同源来源检查后限制同时处理 4 个请求。每个受信客户端地址每分钟最多 12 次，全进程最多 48 次。代理只使用 socket 地址，不采用浏览器转发的 IP。请求 ID 在该地址范围内去重一分钟。计数均保存在进程内存，重启后清零。
2. 请求体以 UTF-8 流计数，上限 16 KiB。四次用户发言最多追问三次。服务端独立发送 system 人格与结构示例，将访客和 Isack 的有限历史编码为一个 JSON 数据段。该边界不验证叙事内容的真实性。
3. 客户端断开时中止同一条上游请求。一个 25 秒总期限覆盖请求体、上游及修复。每次生成最多 800 个输出 token，上游响应体最多 32 KiB，模型正文另限 6,000 个 UTF-16 码元，最终字段再按协议校验。只针对异常模型输出进行一次修复，重新发送原轮次与短格式指令。每次提交最多产生两次计量请求。取消前已发生的推理仍可能计费。
4. 在本机 `.env.local` 设置 `BARTENDER_USAGE_LOG=1` 后，服务器终端显示累计尝试数 `attempts`、已回传的输入输出 token 与缺少用量的尝试数 `unmeteredAttempts`。部分响应没有用量，实际结算以百炼账单为准。默认不输出该统计。无日志项包含故事、请求 ID、上游错误体或密钥。
5. `server/bartender.ts` 的 `createBartender(env).handle(request, trustedClient)` 使用 Fetch API 与 Web Streams。`server/vite.ts` 负责 Node 的连接和取消信号转换。未来 Worker 可复用 handler 并使用平台提供的可信客户端标识；跨实例共享配额、信誉、生产网关与真机 Worker 验证尚待部署阶段处理。

## 验证边界

`server/bartender.test.ts` 使用合成模型响应验证请求、修复、计量、限额、取消和错误契约。运行 `npm test` 即可重现，无需凭据。本轮另用项目授权的北京 Key 完成四组真实 Qwen 验收，见[实测样本、出杯与截图](../qa/INTELLIGENT_BARTENDER.md)。

## V0.4 出杯题签

同源 `POST /api/bartender/narrative` 使用既有北京配置、并发/限流与去重账本。一次题名最多一次上游请求、320 个输出 token。服务端按原料库与模板重新核验传入实量并计算风味；只把必要字段与单独授权的摘要交给模型。客户端只接收 `name / flavor / inscription / dialogue` 四项短文本，配方与制作步骤由本地引擎持有。失败保留本地题名，用户可以直接保存。真实响应和两次同源请求的记录见[本轮实测](../qa/mixology/live/README.md)。
