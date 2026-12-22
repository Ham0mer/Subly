# 部署与备份

[返回首页](../README.md) · [使用指南](guide.md) · [API 文档](api.md)

所有命令都在仓库根目录运行。同一个 `data/` 目录只能由一个实例使用，切换部署方式前请先停掉原实例。已有账本请先阅读[升级与回退](#升级与回退)。

## Linux 服务器与 NAS

[Compose 配置](../deploy/compose.yaml)使用 Linux 主机网络，默认只监听宿主机 `127.0.0.1:4319`，将仓库根目录的 `data/` 挂载到容器内的 `/app/data`。

默认容器 UID/GID 为 `1000:1000`，须对 `data/` 有读写权限。如果目录属于其他普通用户，可参照[环境变量示例](../deploy/.env.example)在根目录 `.env` 中设置 `SUBLY_UID` 和 `SUBLY_GID`，分别取该用户的 `id -u` 和 `id -g` 输出。使用默认值时无需创建 `.env`。

### 从源码构建

保持 `SUBLY_IMAGE` 为空，执行以下命令。

```sh
mkdir -p data
docker compose -f deploy/compose.yaml config --quiet
docker compose -f deploy/compose.yaml up -d --build
docker compose -f deploy/compose.yaml ps
```

### 使用已发布的镜像

预构建镜像仅适用于 **Linux AMD64**。将 `owner/repo` 替换为实际的小写路径。生产环境建议把 `latest` 换成已发布的版本标签，如 `v1.2.3`。可以把 `SUBLY_IMAGE` 写入根目录的 `.env`，供后续启动复用。ARM64 主机请[从源码构建](#从源码构建)。

```sh
mkdir -p data
export SUBLY_IMAGE=ghcr.io/owner/repo:latest
docker compose -f deploy/compose.yaml up -d --pull always --no-build
docker compose -f deploy/compose.yaml ps
```

发布新镜像不会自动更新运行中的实例。更新前请先做[整库备份](#整库备份与恢复)。

## 初始化与远程访问

**空账本允许首位访问者设置登录密码。** 在本机或受限网络完成初始化后，再对外开放服务。

1. 在宿主机打开 [127.0.0.1:4319](http://127.0.0.1:4319)，也可以使用 SSH 隧道或受限的 HTTPS 反向代理。输入两次相同的密码（10–128 个字符），选择「创建并进入」。密码以随机盐和 scrypt 派生值保存。
2. 在「系统设置 → 通知渠道」配置邮件和推送，在「服务与安全」配置自动汇率、API 密钥和访问安全。各组分别保存，立即生效。凭据留空会保留原值，选择「移除」并保存才会清除。已保存的凭据无法在网页查看。
3. 远程访问可用宿主机的 Caddy 或 NAS 反向代理指向 `127.0.0.1:4319`。独立桥接容器的回环地址指向容器自身。确认 HTTPS 可用后，在「访问安全」中开启「仅通过 HTTPS 发送 Cookie」。
4. 通过手机可以访问的地址打开网页，在「系统设置 → 数据与备份 → 手机访问」生成二维码。二维码只包含站点地址，手机扫码后需自行登录。

## 不使用 Docker

安装 Node.js 24.15+ 和 Bun 1.3.14，运行生产构建并保持服务常驻。默认由 Fastify 在 [127.0.0.1:4319](http://127.0.0.1:4319) 同时提供网页和 API。

```sh
bun install --frozen-lockfile
bun run build
bun run start
```

### 前后端独立部署

只运行后端时，使用 `bun run start:backend`，或在 `SUBLY_IMAGE` 为空时通过 Compose 构建 API 镜像。它沿用相同的服务名、端口和数据卷。

```sh
docker compose -f deploy/compose.yaml -f deploy/compose.api.yaml up -d --build
```

独立网页可通过 `bun run build:frontend` 或以下命令导出至 `frontend/dist/`。默认同源，跨域部署需设置允许来源和构建时的 `VITE_API_ORIGIN`，详见[独立前端](api.md#独立前端)。

```sh
docker build -f deploy/Dockerfile --target web --output type=local,dest=./frontend/dist .
```

## 接口与健康检查

原有网页无需 API 密钥。外部程序可在「服务与安全 → API 密钥」分别生成只读和读写密钥，保存前请复制。未配置的密钥默认关闭。请求示例与权限范围见 [API 文档](api.md)。

| 请求 | 用途 |
| --- | --- |
| `GET /api/health/live` | 检查服务进程 |
| `GET /api/health/ready` | 检查账本是否可用，Docker 内置探针使用此接口 |
| `GET /api/openapi.json` | 登录或携带密钥后读取 OpenAPI 3.0 接口说明 |

遇到 5xx 响应，可在 `docker compose -f deploy/compose.yaml logs subly` 的输出中查找与响应头 `X-Request-ID` 相同的 `reqId`。

## 网页加密迁移

适合换机，保留目标机的登录密码。请通过 HTTPS 或本机回环地址操作。

1. 在「系统设置 → 数据与备份 → 导出」输入当前登录密码，另设一个不同的备份口令（10–256 个字符），下载 `.backup.json`。单独保管口令，遗失后无法找回。
2. 在目标机先设密并登录，选择「导入」，提供备份文件、目标机登录密码和备份口令。预览请求上限为 32 MiB。核对项目、付款、通知、汇率、渠道、API 密钥和允许来源。
3. **确认后会整体替换目标账本和服务配置。** 只恢复可信备份，确认目标机适用其中的 HTTPS、Cookie 和来源配置。源账本的 API 密钥将在目标机生效。预览仅限原会话在五分钟内确认一次，数据变化后要重新预览。
4. 恢复内容还包括个人设置、通知投递状态、汇率缓存和服务凭据。语言与 iOS 图标偏好应用到当前浏览器。事务失败自动回滚，成功后全部会话失效，使用目标机原密码重新登录。

文件采用 scrypt 派生密钥和 AES-256-GCM 加密，包含 SMTP 授权码、推送令牌、汇率密钥及 API 密钥摘要，排除登录密码、密码散列和会话。`GET /api/export` 导出的脱敏业务 JSON 无法作为加密备份导入。

## 整库备份与恢复

SQLite 数据在 `data/subly.sqlite`。整库恢复会同时恢复原登录密码散列、服务配置和外部 API 密钥摘要。**SMTP 授权码、推送令牌和汇率密钥以明文保存在 SQLite 中。** 请限制数据目录和备份的访问权限，异地备份建议加密。

用 SQLite 在线备份创建一致副本，避免在运行时直接复制单个数据库文件。备份写入 `data/backups/`。

```sh
docker compose -f deploy/compose.yaml exec subly node backend/src/database/backup.ts
```

恢复前先停服，将下方文件名替换为实际备份名。恢复命令会检查数据库完整性，保留当前数据库副本，然后切换到备份。若仍有 WAL 或 SHM 文件，请重新启动并正常停止原应用后再试。

```sh
docker compose -f deploy/compose.yaml stop subly
docker compose -f deploy/compose.yaml run --rm --no-deps subly node backend/src/database/backup.ts /app/data/backups/备份名.sqlite
docker compose -f deploy/compose.yaml up -d
```

裸机部署使用 `bun run backup` 备份，停服后执行 `bun run backup data/backups/备份名.sqlite` 恢复。

## 升级与回退

1. 先备份账本。Compose 配置已移至 `deploy/compose.yaml`，仍挂载根目录的 `data/`。默认项目名为 `sub`。旧部署使用其他项目名时，在根目录 `.env` 中将 `COMPOSE_PROJECT_NAME` 设为原值，避免启动第二个实例。
2. 更新镜像或重新构建。已有账本继续用原密码登录，保留账目和个人偏好。旧版 `.env` 的初始密码、SMTP、汇率密钥、外部 API 密钥、前端来源和 Cookie 策略不会导入。程序不会修改原文件。
3. 通过内置网页或同域代理重新配置服务，确认 HTTPS、跨域和外部程序访问正常后再对外开放。

启动时自动按顺序迁移 SQLite。版本 1 接管已有的四张表，版本 2 为付款项目和通知时间建立索引。升级在一个事务中完成，失败自动回滚。程序拒绝打开比自身更新的数据库结构。回退旧版应用时，请一并恢复兼容的备份。

需要离线迁移时，停服后运行 `bun run migrate`，或使用新镜像执行 `docker compose -f deploy/compose.yaml run --rm subly node backend/src/database/store.ts`。该命令不启动网页、提醒和汇率任务。

## GitHub 容器镜像

[Docker 工作流](../.github/workflows/docker.yml) 每次只构建一个 `linux/amd64` 前后端一体镜像。通过代码检查、测试和[容器启动检查](../deploy/test-image.sh)后，符合发布条件的运行会把同一镜像推送到 `ghcr.io/<所有者>/<仓库名>`，路径全部小写。

| 触发方式 | 结果 |
| --- | --- |
| 向 `main` 提交拉取请求 | 仅构建和验证 |
| 推送到 `main` 或在 `main` 手动运行工作流 | 只发布 `latest` |
| 推送形如 `v1.2.3` 的 Git 标签 | 只发布同名标签 `v1.2.3`，保留现有 `latest` |
| 在其他分支或标签上手动运行工作流 | 仅构建和验证 |

如需在本机复查，构建后执行 `bash deploy/test-image.sh <镜像名>`。脚本使用临时数据目录，禁用外部网络，检查 SQLite、首页、静态脚本及未登录访问限制，退出时移除测试容器。

在 **Actions → Docker** 查看进度。仓库或组织需允许 Actions 写入 Packages。首次发布后请检查容器包可见性。需要匿名拉取时，在 **Packages → Package settings** 中调整。私有包的拉取方式见 [GitHub 容器仓库文档](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry)。

## 开发与验证

项目只有 `frontend/` 和 `backend/` 两个 Bun 工作区，通过 HTTP 通信。前端使用 React 19、TypeScript、Rsbuild 和 [animal-island-ui](https://github.com/guokaigdg/animal-island-ui)，后端使用 Fastify、Drizzle 与 SQLite。[项目结构](fastify-workspaces.md)和[前端规范](frontend-standards.md)说明了两端的职责与依赖。

| 根目录命令 | 用途 |
| --- | --- |
| `bun run dev` | 同时启动前后端，退出时一并关闭 |
| `bun run dev:backend` | 仅启动 Fastify，默认监听 `127.0.0.1:4319` |
| `bun run dev:frontend` | 仅启动 Rsbuild，监听 `127.0.0.1:5173`，将 `/api` 代理到后端 |
| `bun run build:frontend` | 单独检查并构建网页到 `frontend/dist/` |
| `bun run start:backend` | 仅运行生产 API 和后台任务，无需构建网页 |

分开开发时在两个终端分别运行两个开发命令。自定义后端端口请在根目录 `.env` 中设置 `PORT`。网页采用哈希路由，支持 `#/subs`、`#/assets`、`#/settings` 及旧书签，静态服务器无需额外配置路由回退。开发服务器仅用于本机调试。

```sh
bun run check
bun run lint
bun run format:check
bun run test
bun run test:tls
bun run build
```

`bun run test` 依次运行后端、跨端和前端测试。单独验证可用 `bun run test:backend` 或 `bun run test:ui`。常规测试使用内存或临时数据库和隔离的邮件发送器。TLS 集成测试需要 OpenSSL，并临时监听本机回环地址。`bun run build` 包含 TypeScript 类型检查。

- 新增迁移请在 `backend/src/database/migrations.ts` 的步骤列表末尾追加，并补充升级和回滚测试。
- 离线汇率测试用 `node --test backend/tests/exchangerate.test.ts backend/tests/rates.test.ts`。`bun run rates:usd` 会从 SQLite 读取密钥并实际请求一次汇率服务，只输出结果，不参与账本换算。
