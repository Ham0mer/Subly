# Subly 前后端拆分

原项目已使用 Fastify。此前根目录统一安装依赖，开发时由后端启动 Rsbuild。现在只有两个 Bun 工作区，前端和后端独立运行，通过 `/api` 通信。根目录保留工作区清单和锁文件，开发工具与跨端测试统一放在 `tools/`。

## 工作区和进程

| 位置 | 职责 |
|---|---|
| `frontend/src/` | React 页面、请求、表单校验、账单预览和本地统计 |
| `frontend/dev.ts` | 启动 Rsbuild，默认将 `/api` 转给 `127.0.0.1:4319` |
| `backend/src/app.ts` | 创建 Fastify 实例，注册权限、错误处理、文档和业务路由 |
| `backend/src/index.ts` | 打开 SQLite，启动 HTTP 和定时任务，退出时关闭资源 |
| `backend/src/modules/` | 认证、订阅、付款、资产、汇率、通知、统计、设置和图标 |
| `backend/src/database/` | Drizzle 连接、迁移与备份，数据表访问由对应业务模块的仓储实现 |
| `deploy/` | Dockerfile、构建排除规则、Compose 配置与环境变量示例 |
| `tools/tests/` | 跨端契约测试及其 TypeScript 配置 |
| `tools/` | TypeScript 基础配置、Oxlint、Oxfmt 和地区格式检查插件 |
| `tools/dev.mjs` | 等待后端就绪后启动前端，一个进程退出时关闭另一个 |

`bun run dev` 一起启动两端。分开启动可用 `bun run dev:frontend` 和 `bun run dev:backend`。数据库和环境配置仍位于根目录的 `data/` 和 `.env`。只有生产构建清理 `frontend/dist/`，开发服务器使用内存产物。

## 账本与接口

两端各自声明所需类型和校验规则，不建立共享包。Oxlint 限制跨工作区源码导入。浏览器读取 `/api/state`，按原有接口提交变更。`frontend/src/lib/ledger/model.ts` 负责即时预览，后端根据账本时区、真实付款和汇率重新计算。服务端不会采信客户端计算的补记总额。`tools/tests/billing-contract.test.ts` 通过真实 Fastify 请求检验预览、付款、日历与报表是否一致。调整任何一端的账期规则时同时检查另一端。

`modules/subscription/service.ts` 在同一 SQLite 事务内保存项目并补记付款。`backfill` 只对当前请求生效，已记录的账期与历史汇率快照保持不变。`modules/payment/service.ts` 负责实际付款、金额更正和删除。所有模块沿用既有 HTTP 路径、Cookie、API 密钥范围、CSRF 校验与错误码。

在路由上使用 `doc()` 关联参数和说明。`@fastify/swagger` 根据已注册路由生成 `GET /api/openapi.json`，只在生成文档时将 Zod 输入转为 JSON Schema。执行校验、鉴权和序列化的流程保持独立。详情见 [API 说明](api.md)。

## 部署和回退

| 方式 | 构建与运行 |
|---|---|
| 仅后端 | 在干净的项目目录运行 `bun install --production --frozen-lockfile --ignore-scripts --filter @subly/backend` 和 `bun run start:backend`。Node.js 24.15+ 直接运行 TypeScript |
| 仅前端 | `bun install --frozen-lockfile --ignore-scripts --filter @subly/frontend` 和 `bun run build:frontend`，静态服务器托管 `frontend/dist/` |
| 一起部署 | 完整安装后运行 `bun run build` 和 `bun run start`。Fastify 额外提供构建好的静态文件 |

`deploy/Dockerfile` 的 `api` 目标只复制后端源码和生产依赖，`web` 目标导出网页文件，默认 `combined` 目标在 API 镜像上添加网页。从根目录运行 `docker compose -f deploy/compose.yaml config --quiet` 检查配置。`deploy/compose.api.yaml` 覆盖默认服务的构建目标。开发、生产和容器实例请勿同时打开同一账本。

本次调整没有新增表或迁移步骤。如需回退，先正常停服并备份，再恢复同一版本的源码、依赖清单、锁文件、启动和部署配置，重新构建。保留现有数据目录。

## 验证

拆分前 54 项 Node 测试和 44 项前端测试通过。完整验证用 `bun install --frozen-lockfile`、`bun run check`、`bun run lint`、`bun run format:check`、`bun run test`、`bun run test:tls` 和 `bun run build`。联调时将 `DATA_DIR` 指向独立的临时目录，验证初次登录、订阅补记、权限、API 文档和重启。纯 API 模式下 `/` 返回 404，`/api/health/ready` 返回 200。

## 根目录整理记录

2026 年 12 月 22 日，根目录从 22 项收至 12 项，包含本地账本和安装产生的依赖目录。整理前 100 项测试通过。保留 Bun 命令、HTTP 接口、端口、环境文件、账本路径和备份格式。

1. `tools/` 集中存放启动脚本、检查配置和跨端测试，避免两端相互导入。移动后通过类型检查、10 项跨端测试和地区规则测试。两端违规导入样例均被 Oxlint 拦截。
2. 构建结果改由 `frontend/dist/` 承载，Fastify 仅在同域生产模式下读取该目录。迁移前后的产物逐文件一致，独立及联合启动均使用临时账本验证。
3. 部署文件移入 `deploy/`，构建上下文和账本挂载仍指向原位置。保留本项目原 Compose 名称 `sub`，其他名称的已有部署沿用各自的 `COMPOSE_PROJECT_NAME`。已按构建阶段分别核对所需文件并完成隔离构建。本机缺少 Docker，尚未在容器中运行。

回退时同时还原脚本、配置、测试路径和部署文件，重新构建网页，账本与环境文件保持原位。
