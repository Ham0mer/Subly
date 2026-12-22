# 续记 API

所有业务接口位于 `/api`，接受 UTF-8 JSON。默认请求正文上限 64 KiB，加密备份预览的上限为 32 MiB。日期使用账本时区的 `YYYY-MM-DD`，时间戳为 ISO 8601 或说明中标出的毫秒值。ID 和通知 key 放在路径中时用 `encodeURIComponent` 编码。列表直接返回数组。

## 配置和认证

初次启动请在可信网络用内置网页设置管理员密码。网页通过密码登录，使用 HttpOnly 会话 Cookie。脚本或后端集成可在“系统设置 → 服务与安全 → API 密钥”中按需生成密钥。

| 密钥 | 允许的操作 |
|---|---|
| 只读 | 读取账本、通知、图标、个人偏好、汇率、报表和业务 JSON 导出 |
| 读写 | 上述读取和业务写入，包括删除、触发检测、刷新汇率和发送测试邮件 |

两种密钥都不能登录、登出、查看网页会话、修改登录密码或访问 `/api/admin/*`。只读权限仍能看到整本账本。各密钥使用不同的 32–256 个可见 ASCII 字符，不含空格。也可自行生成。请在保存前复制到密码管理器，服务端仅保存摘要。保存、替换和移除立即生效，未配置的密钥默认关闭。

客户端使用 `Authorization: Bearer <key>` 或 `X-API-Key: <key>`，每次请求选择一种。不能通过 URL 传入密钥。传错密钥时，即使同时有登录 Cookie 也会被拒绝。通过 HTTPS 或本地回环访问。不要将密钥写入前端、网址或提交到版本库。这两种密钥与 exchangerate.dev 的密钥相互独立。

下例假定客户端进程已经从密钥管理器获得只读环境变量。在服务所在机器运行，只输出使用中订阅的数量。

```sh
node --input-type=module <<'NODE'
const key = process.env.LEDGER_READ_KEY
if (!key) throw new Error('缺少只读密钥')
const r = await fetch('http://127.0.0.1:4319/api/items?kind=subscription&status=active', {
  headers: { Authorization: 'Bearer ' + key },
  redirect: 'error',
})
if (!r.ok) throw new Error('HTTP ' + r.status + ' / ' + r.headers.get('x-request-id'))
console.log((await r.json()).length)
NODE
```

## OpenAPI

`GET /api/openapi.json` 返回根据 Fastify 路由和后端 Zod 校验生成的 OpenAPI 3.0.3 文档，包含请求参数、认证方式和成功状态码。登录会话、只读密钥和读写密钥都可以读取，未认证时返回 401。文档不含账本数据和已保存的服务配置。响应字段含义、跨字段约束和错误码见下文。

## 独立前端

- 默认网页请求同域 `/api`。也可将 `frontend/dist/` 交给静态服务器，保留路径把 `/api/*` 反向代理至 `http://127.0.0.1:4319`。代理应保留原始 Host、Cookie、Authorization 和 X-Subly 头。
- 单独运行后端可执行 `bun run start:backend`，或设置 `API_ONLY=true` 后使用 `bun run start`。提醒、资产检测和汇率任务仍会运行。开发时可分别运行 `bun run dev:backend` 和 `bun run dev:frontend`，也可用 `bun run dev` 同时启动两个进程。`127.0.0.1:5173` 将 `/api` 代理到本机后端。
- 前端和 API 使用不同来源时，先通过内置网页或同域代理登录，在“服务与安全 → 访问安全”中添加前端来源（例如 `https://app.example.org`），每行一个。精确配置协议、主机和非默认端口，禁止通配符。在构建前端时运行 `VITE_API_ORIGIN=https://api.example.org bun run build:frontend`，为兼容原有部署，Rsbuild 继续读取该变量作为公开来源，不加 `/api`。重新发布所得 `frontend/dist/`。内置网页已为请求、图片和导出处理凭据。
- 确认 API 通过 HTTPS 可用后，在“访问安全”中勾选“仅通过 HTTPS 发送 Cookie”。同站点子域可保留 Strict。若两个域属于不同站点，还需选择 None 并显式放行可信前端。浏览器可能拦截第三方 Cookie，这种情况可用同域反向代理。参阅 [MDN 跨域请求与凭据](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS#requests_with_credentials)。
- 自建前端使用 `fetch` 时设置 `credentials: 'include'`，写请求加 `X-Subly: 1`，包括登录。后端脚本使用 API Key 时无须该头。

## 资源

下表路径省略 `/api` 前缀。

| 方法 | 路径 | 参数或结果 |
|---|---|---|
| GET | `/openapi.json` | 受保护的 OpenAPI 接口说明 |
| GET | `/state` | 完整账本，包含 items、payments、notices、settings、smtp 配置状态和 fx |
| GET | `/export` | 以 subly.json 下载同一份数据 |
| GET | `/items` | 可按 kind、status 筛选 |
| POST | `/items` | 新建项目，返回 201、Location 和已保存的项目 |
| GET、PUT、PATCH、DELETE | `/items/:id` | 读取、整项替换、部分修改、删除。删除保留历史付款 |
| GET | `/domains/lookup?host=example.com` | 登录后或使用只读、读写密钥预览注册信息和后缀报价，不写入账本 |
| POST | `/items/:id/check` | 执行域名或证书检查，返回项目。检查异常见项目的 error，保留上次到期日 |
| GET、POST | `/items/:id/payments` | 项目付款列表或记账。创建返回 201，同期重复返回 409 |
| POST | `/items/:id/pay` | 兼容旧客户端的付款路径，重复付款返回 400 |
| GET | `/payments` | 可按 itemId 筛选，可查已删除项目的历史 |
| GET、PUT、PATCH、DELETE | `/payments/:id` | 读取、更正金额和实付日期、删除。删除返回 204，会影响账期和统计 |
| GET | `/events?start=2026-01-01&end=2026-01-31` | 起止日均包含，最多 366 天，返回账单、试用与到期事件 |
| GET | `/reports/:year` | 例如 2026，返回人民币预计总额 expected、已付 paid 及逐笔 rows |
| GET | `/notices` | 可用 read=true 或 read=false 筛选 |
| GET、PATCH | `/notices/:key` | 读取一条通知，或传入 `{"read":true}` 标记已读，false 恢复未读 |
| POST | `/read` | 全部标记为已读 |
| GET、PUT、PATCH | `/settings` | 查看、整项替换、部分修改。PATCH 按顶层字段合并，rates 如提供必须是含 CNY=1 的完整手动汇率表 |
| GET | `/rates` | 基准 CNY、手动 manual、自动状态 automatic 和有效换算值 effective |
| PUT | `/rates` | 首次添加手动汇率，例如 `{"currency":"USD","rate":7.2}`，已存在时用设置接口 |
| POST | `/rates/refresh` | 立即同步，查看返回的 error、syncedAt 和 retryAt，后两者为毫秒时间戳 |
| POST | `/test-email` | 向已配置的收件人发送测试邮件 |
| GET | `/icons/catalog` | 本地品牌 ID 到名称的映射 |
| GET | `/icons/apps?q=QQ音乐&region=cn` | 按应用名、分享链接或 ID 查询。以 `region` 指定的商店为准，分享链接只提供应用 ID。地区 cn、us、hk、tw、jp、sg、gb |
| GET | `/icons/image/:id` | 获取指定的本地图标或 Apple 图标 |

### 域名检测和报价

`GET /api/domains/lookup` 的 `host` 只接受完整的注册域名，支持中文和多级后缀。请求以 `host` 和 `suffix` 标明查询对象。注册信息和价格独立查询，结果可能不完整。

- `registered` 为注册日期，`detected` 为注册局到期日，格式为 `YYYY-MM-DD`。带时刻的数据按账本时区换算。仅包含日期的记录保留原日期。`registrar` 为注册商名称，`issuer` 标明 RDAP、WHOIS 或两者。查不到到期日时见 `error`。
- `quotes` 为[哪煮米](https://www.nazhumi.com/llms.txt)各注册商标准价。每项含 `code`、`registrar`、`suffix`、`currency`、原币 `register` 和 `renew`、人民币参考值 `registerCny` 和 `renewCny`、北京时间 `updatedAt`。价格为 `null` 表示不适用或缺失，零元是有效报价。请求失败时返回 `quoteError`。
- 保存带 `host` 的域名、每日检测或手动检测会更新项目的注册信息和匹配的 `domainQuote`。手填的 `provider` 优先，可用品牌名或报价代码。未匹配时不会代选其他注册商。普通查询缓存 5 分钟，`POST /api/items/:id/check` 主动刷新。报价接口异常时，项目可能同时包含旧的 `domainQuote` 和 `quoteError`。
- 检测不会修改手动到期日、锁定状态、扣费日期、金额或付款记录。需要采用报价时，客户端应明确提交 `amount` 和 `currency`，并按实际情况指定 `due` 和周期。

### 写入示例

用读写密钥向 `POST /api/items` 发送以下 JSON。

```json
{
  "name": "影音会员",
  "category": "影音娱乐",
  "amount": 25,
  "currency": "CNY",
  "due": "2027-01-15",
  "every": 1,
  "unit": "month"
}
```

默认创建使用中的自动续费订阅。kind 可选 subscription、domain、cert、server，status 可选 active、paused、cancelled。mode 可选 auto、manual、none，none 仅用于资产监测。周期单位为 day、month、once。域名和证书需提供 host 或 expiry。金额非负。BHD、IQD、JOD、KWD、LYD、OMR、TND 最多三位小数，CLF、UYW 最多四位，其他最多两位。外币需要可用的换算率。

付费项目使用 `due` 指定待续费计划的首日，后续账期仍按付款记录推进。非试用的周期订阅可另传首次付费开通日 `start`，格式为 `YYYY-MM-DD`，必须早于 `due`，空字符串可清除。创建时若只传 `start`，服务端会按账本时区推算首个不早于今天的续费日，至少距开通日一个周期。更新时请一并提交调整后的 `due`。保留原有日期的旧请求无需新增字段。

例如账本日期为 2026-12-22 时，向 `POST /api/items` 发送 `{"name":"影音会员","amount":30,"mode":"manual","start":"2026-12-13","backfill":true}`，会生成 12 月 13 日的首期付款并将 `due` 设为 2027-01-13。

创建或更新时，只有显式传入布尔值 `backfill: true` 才会随该次保存补记。系统从 `start` 起按周期生成截至账本今天且严格早于 `due` 的付款，跳过同项目已有账期，限使用中且金额大于零的周期订阅。每笔以账期日作为实付日，采用保存时的单价和汇率，标记 `backfilled: true`。项目与付款在同一事务中写入。该开关不存入项目，后续续费仍按原有确认流程处理。

例如将项目暂停，向 `PATCH /api/items/:id` 发送 `{"status":"paused"}`。记录一笔已付款项时向 `POST /api/items/:id/payments` 发送 `{"due":"2025-01-15","paid":"2025-01-14","amount":25}`，替换成真实账期、实付日期和金额。实付日期不能在未来。只记账，不对外扣款。修改实付金额时沿用原汇率。

## 网页会话和探针

| 方法 | 路径 | 用途 |
|---|---|---|
| GET | `/api/session` | 返回 authenticated 与 setup |
| POST | `/api/login` | 提交 password，空账本首次创建时加 setup=true。网页先核对两次输入，新密码长度 10–128 个字符 |
| POST | `/api/logout` | 注销当前登录 |
| PUT | `/api/password` | 提交 current 和 password，成功后注销所有会话 |
| GET、PATCH | `/api/admin/config` | 仅网页会话可读取和更新下列服务配置 |
| POST | `/api/admin/notifications/test` | 测试已保存的配置。channel 取 mail、bark、telegram 或 scmax |
| POST | `/api/admin/backup/export` | 提交本机 password、独立 passphrase 和 device（language 和 ios），返回加密 JSON 文件 |
| POST | `/api/admin/backup/preview` | 提交目标机 password、原 passphrase 与 file（完整 JSON 对象），只预览不写入 |
| POST | `/api/admin/backup/restore` | 提交预览 token 与 `confirm: true`，整体替换账本，返回 device 并清空会话 |
| GET | `/api/health/live` | 进程存活 |
| GET | `/api/health/ready`、`/api/health` | 检查数据库版本、核心表可读性和 SQLite 只读标志。异常返回 503 |

探针免认证。成功仅返回 `{"status":"ok"}`，不查询第三方服务。`deploy/Dockerfile` 使用就绪检查。

### 服务与安全

`GET /api/admin/config` 和成功的 `PATCH` 返回非敏感字段和凭据是否已设置的布尔值。写入使用 JSON、会话 Cookie 和 `X-Subly: 1`。省略的字段保持不变。凭据字段写入时传新字符串，传 `null` 移除，不接受空字符串。配置在 SQLite 中单独保存，账本状态和旧版业务 JSON 导出只提供邮件、汇率可用状态和汇率数据。

| 分组 | 字段与限制 |
|---|---|
| 邮件 | `smtpHost` 与 `smtpFrom` 同时设置，`smtpPort` 为 1–65535 的整数，默认 465。使用 `smtpPass` 时须填 `smtpUser`。变更主机、端口或用户时须替换或清除原密码 |
| 通知渠道 | `mailEnabled`、`barkEnabled`、`telegramEnabled`、`scmaxEnabled` 分别控制投递，默认开启，缺少配置时不投递 |
| 推送凭据 | `barkKey` 是设备密钥，`telegramToken` 配合 `telegramChat`（数字 ID 或 @频道），`scmaxKey` 使用 `scx-<uid>-<token>` |
| 自动汇率 | `exchangeKey` 为 exchangerate.dev 密钥。更换后可恢复上次因 401 停止的更新 |
| API 密钥 | `readKey` 只读，`writeKey` 读写，密钥只存 SHA-256 摘要 |
| 访问安全 | `origins` 为最多 32 个前端来源的数组，默认空。布尔值 `secure` 默认 false。`sameSite` 默认 strict，设为 none 时须启用 secure 并填写来源。修改 Cookie 策略时重新签发当前 Cookie，退出其他会话 |

## 错误和日志

错误响应示例为 `{"code":"NOT_FOUND","error":"项目已不存在","requestId":"…"}`。凭据无效返回 401，权限或来源不符返回 403，校验错误返回 400，不存在返回 404，资源冲突返回 409，请求过大返回 413，限流返回 429。服务器内部错误返回 500，外部服务或就绪异常可返回 502、503。

根据响应头 `X-Request-ID` 在服务日志中查找对应的 `reqId`。日志使用 JSON 行，记录路由模板、方法、状态、耗时。LOG_LEVEL 可选 debug、info、warn、error、silent，默认 info。成功的探针不会写入访问日志。反向代理的访问日志需另行配置，避免记录敏感请求头和查询参数。

### 迁移和投递状态

所有 `/api/admin/` 路由仅接受网页会话，写请求须携带 `X-Subly: 1`。导出和预览还会复验登录密码。独立口令长度 10–256，导出时须与登录密码不同。device.language 取 zh-CN、zh-TW 或 en，device.ios 是布尔值。备份封装为 format=subly、version=1、salt、iv、tag、ciphertext。后四项使用 Base64。导入不接受旧版脱敏 JSON。

预览返回创建时间、项目、付款、通知、手动和自动汇率数量，以及渠道、API 密钥数量、HTTPS 要求和来源列表。仅最新 token 有效，五分钟过期，绑定原会话。预览后数据有变化或重复确认返回 409，需重新预览。服务端写入单个 SQLite 事务并保留目标登录密码。

通知保留原 mail、attempts 和 nextTry。可选的 push 字段以 bark、telegram、scmax 为键，各含 status、attempts 和 nextTry。status 可为 pending、sent、failed、off。nextTry 使用毫秒时间戳。外部服务响应正文和凭据不写入通知。

### 币种与换算

`settings.tracked` 是可选的不重复外币代码数组。添加扩展币种后保存设置，再调用 `POST /api/rates/refresh` 可获取服务商支持的报价。手动汇率优先。automatic.retained 标记因报价过期或缺失而沿用缓存的币种。代码目录见 [设置功能说明](settings.md)，历史付款保留原币、汇率和人民币值。
