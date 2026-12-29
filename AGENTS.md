# Subly 开发规范

## 目标

维护自托管的个人订阅与数字资产账本。保持海岛界面、桌面和手机交互一致，保留原币精度、人民币换算、账本时区和既有接口契约。

## 项目上下文

- 用 Bun 管理依赖，服务端运行 Node.js 24.15+。执行 `bun install --frozen-lockfile`、`bun run dev`，访问 `http://127.0.0.1:5173`。生产构建用 `bun run build`，启动用 `bun run start`。同一数据目录只运行一个实例。
- Bun 工作区只有 `frontend` 和 `backend`。两端只通过 HTTP 通信，各自维护类型与校验，不建共享包，不跨工作区导入源码。`tools/tests/` 验证两端契约。开发入口、类型与代码检查配置放在 `tools/`。部署文件和环境示例放在 `deploy/`。`.github/workflows/docker.yml` 每次只构建一个 Linux AMD64 镜像，拉取请求只做检查，主分支与版本标签的发布方式见 `docs/deployment.md`。保留根目录 `data/`、`.env`，构建产物位于 `frontend/dist/`。分别开发用 `bun run dev:frontend` 和 `bun run dev:backend`，单独构建网页用 `bun run build:frontend`，单独启动 API 用 `bun run start:backend`。
- 后端在 `backend/src/`。`app.ts` 注册 Fastify 插件，`index.ts` 管理监听、定时任务和关闭。`modules/` 按业务拆分路由、服务、校验和仓储，`database/` 管理 Drizzle、SQLite 迁移与备份。路由用 `doc()` 描述输入与鉴权，沿用 `plugins/http.ts` 统一的权限和错误处理。新增接口同步更新 `docs/api.md` 和测试。
- 下文前端路径以 `frontend/` 为基准。React 19、TypeScript、Rsbuild。以 `frontend/package.json` 和 `frontend/rsbuild.config.ts` 为准。业务放 `src/features/<feature>/`，公共组件、工具、状态、样式分别放在 `src/components/`、`src/lib/`、`src/stores/`、`src/styles/`。账本校验见 `src/lib/ledger/schema.ts`，预览计算见 `src/lib/ledger/model.ts`。
- TanStack Router 文件路由在 `src/routes/`。使用 `createFileRoute`、`beforeLoad`、`Link` 或 `useNavigate`，搜索参数用 Zod 和 `validateSearch`，路由错误交给 `errorComponent`。保留旧哈希链接。通过开发或构建命令生成 `src/routeTree.gen.ts`。
- Zustand 按需订阅，设备偏好由 `src/stores/preferences.ts` 读写。保留 TanStack Table 与 Virtual 的筛选、排序和虚拟滚动，图表、编辑抽屉按需加载。
- 周期订阅的 `start` 是可选的首次付费开通日，`due` 是待续费计划的首日。后端在 `backend/src/domain/schema.ts` 校验输入，在 `backend/src/domain/model.ts` 计算最终账期，变更时更新前端预览与 `tools/tests/billing-contract.test.ts`。仅当本次请求明确开启 `backfill` 时补记，按项目和账期去重，保留已有付款和汇率快照。

- 通知配置只通过网页会话管理。邮件保留原有状态字段，Bark、Telegram、SCMax 使用各自的投递状态和重试时间。测试替换网络边界，禁止使用真实收件人。检查 `backend/tests/channels.test.ts`。
- 网页加密备份在 `backend/src/modules/backup/`。只迁移明确列出的数据。保留目标机登录密码，排除登录散列与会话。新字段同步核对出入校验、脱敏、单次预览确认和回滚测试。旧 `/api/export` 不得包含服务凭据。
- 两端各自维护 `currencies.ts`，按 ISO 4217 更新并运行 `tools/tests/currency-contract.test.ts`。原币精度由 `currencyDigits` 决定，手动值优先，人民币按分记账。货币检索复用 `Select` 的 searchable 模式和 `useCurrencyNames`。组件盘点见 `docs/settings.md`。

## 约束

- 只改任务相关文件，保护已有改动。未经明确授权不提交、部署、丢弃工作或执行破坏性操作。服务默认仅监听 `127.0.0.1`，禁止绑定 `0.0.0.0`，不终止他人进程。遇阻时在任务范围内换方法继续，只有缺少必要输入或授权时才停下询问。
- UI 改动先读 `animal-island-ui-style` 技能的 React 项目指南，按行为检索组件、功能与相关 hooks，核对已安装版本的类型、实现和用例。优先复用 `src/components/Ledger.tsx` 的 Field、Select、Brand、OffsetInput、TextArea，以及 ConfirmDialog、DateField 等交互封装。先评估组合或兼容扩展，再考虑库组件。禁止绕过封装重写同等控件。新增实现或特殊原生控件须说明候选路径和能力缺口。
- 全站使用 `animal-island-ui` 的控件与主题。共用 EditorDrawer 开启 Drawer 的 `pushBackground`，保留系统减少动态效果、焦点恢复和分层关闭。日期和时间保留账本时区。多行文本复用 TextArea，路由保留 Link。外层样式负责布局，避免覆盖组件配色、圆角及阴影。适配说明见 `docs/island-ui.md`。
- 首次读取与按需加载复用 `src/components/Skeletons.tsx` 和 `PageSkeleton.tsx` 中的海岛骨架。每个区域只播报一次加载状态，后台刷新保留已有内容，提交操作沿用按钮的加载反馈。
- 项目图表统一使用 `animal-island-ui` 包根导出的 `Chart` 和类型。先查技能的 `references/components/charts.md`、`chart-data.md` 和 `chart-interaction.md`。只在 `src/main.tsx` 引入一次 `animal-island-ui/style`，图标用 `naive-icons`，布局用 `--animal-*` 主题变量。保留组件的可交互图例、键盘操作、数据表和减少动态效果支持。
- 总览和支出分析按需加载 `src/features/analysis/Graphs.tsx`，趋势用平滑面积图 `area`，分类用环形图 `ring`。聚合逻辑集中在 `src/features/analysis/lib/chart-data.ts`，保留跨年范围、预计与实付口径、历史汇率和真实空态。复用 `useFormats` 和 `useLabels`，提示与明细显示完整金额。升级组件库时复核根目录 `tools/patches/` 的多语言、金额、时区与键盘适配，验证干净安装。
- 保持键盘、焦点、标签、ARIA 状态和 WCAG 2.1 AA 正文对比度。优先 Tailwind，动态类名用 `cn()`。仅类型导入用 `import type`，禁止嵌套三元表达式。新增依赖先检查维护、体积和许可，区分运行与开发依赖。
- 界面支持简中、繁中、英语。使用英文原文作扁平键，同步 `src/i18n/zh-CN.json` 和 `zh-TW.json`。常量保存键，组件用 `useTranslation()` 和 `t()` 渲染，包括选项和提示。登录与设置共用 LanguageSelect。
- 语言传给 Intl、toLocale 系列或格式化函数前，统一用 `src/i18n/languages.ts` 的 `toIntlLocale(i18n.resolvedLanguage || i18n.language)`。切换语言要即时更新。复用 `src/lib/format.ts` 的 `useFormats`、`formatNumber`、`formatCompactNumber`，不得另写映射或绕过 `project/intl-locale`。
- 表单用 React Hook Form 和 Zod，专用 schema 放功能模块的 `lib/`，复用前端本地校验。显示提交状态，用 `setError` 将服务端校验错误放在对应字段下。成功后按场景重置或关闭。
- 请求走 `src/lib/client.ts` 的 Axios 实例及 TanStack Query。查询键唯一，GET 默认去重，写操作成功后刷新相关数据。保留凭据、CSRF 校验和会话失效处理，禁止重放一次性授权。
- `success: false` 必须经 `requireServerSuccess` 或 `createServerError` 进入失败路径。直接请求处理拒绝。使用 `createAppQueryClient` 和 `handleServerError`，保留安全的具体原因，同一 cause 只提示一次，独立失败分别提示。拦截器、重试中、主动取消时不弹提示。自定义 `onError` 自行处理，`meta.errorToast: false` 关闭自动提示。
- 路由与接口均校验权限，前后端均校验输入，敏感操作二次确认。保留 React 转义、认证错误码和 `AuthOperationError` 安全消息。禁止硬编码密钥、在浏览器持久化凭据、记录完整 Axios 错误或暴露被屏蔽的详情。前端构建只注入公开的 `VITE_API_ORIGIN`。

## 完成条件

- 行为变更同步更新测试。修复缺陷先写能稳定复现的失败用例，再验证修复。后端测试放在 `backend/tests/`，运行 `bun run test:backend`。前端测试放对应模块的 `__tests__/`，用 Vitest 和 React Testing Library 验证可见结果、关键边界及失败路径。布局和交互改动覆盖相关尺寸、滚动、焦点、键盘及响应式行为。
- 等待明确状态或 Promise，清理测试状态。只模拟不可控的外部边界，不模拟被测模块，不用固定等待、内部状态、整页快照或复制实现代替行为断言，不削弱已有测试。
- 图表改动运行 `bun run test:ui features/analysis`，检查桌面和手机上的长金额、图例筛选、键盘锁定与解锁、语言切换和空账期。
- 改语言或数字格式时覆盖 `zhCN`、`zhTW`、`en`、`ja`、`ko`、`fr`、`de`、非法值回退及界面切换。改地区 lint 规则同时验证违规和合法输入。
- 运行受影响测试，如 `bun run test:ui drawer-layout`。TypeScript 改动执行 `bun run check`，代码改动执行 `bun run lint`。完整验证另跑 `bun run format:check`、`bun run test`、`bun run build`。发布前检查产物体积与公开配置。
- 复查组件复用、性能与安全，重大变更同步文档和本文件。报告实际结果、阻塞和未验证项，不宣称未执行的检查通过。
