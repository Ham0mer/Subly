# 前端工具链迁移

> 本文记录早期迁移过程。当前构建、目录、国际化和测试方式见[前端规范落实记录](frontend-standards.md)。

原应用用 Vite 构建 React 页面，在七个哈希路由间切换。账本经会话接口加载到 Zustand，页面保存后刷新，后台定时更新。原日期函数以账本时区的日历日为输入，图表和列表从账目与付款记录计算。
本次按新技术栈统一包管理、请求、路由、表单和数据展示。保留 Node.js 24、REST 服务、SQLite、备份格式、业务规则、旧书签、海岛配色和移动端布局。

## 步骤与验证

1. 使用 Bun 生成锁文件，调整 package.json 和 Dockerfile，保留 Node 执行服务器及原测试。用 `bun install --frozen-lockfile`、`bun run test`、`bun run build` 验证。替换依赖时在对应步骤移除原库。
2. 前后端的日期工具使用 Day.js UTC 操作日历日。用 `node --test backend/tests/dates.test.ts backend/tests/subly.test.ts tools/tests/calendar.test.ts` 检查月末、闰年、夏令时和跨日界线。
3. `src/routes/` 定义 TanStack Router 文件路由，`src/main.tsx` 在完成会话检查后挂载路由。`src/client.ts` 与 `src/ledger.tsx` 接入 Axios、React Query 和原有 Zustand。验证旧书签、七个页面、手机导航、重载、抽屉和登录限制，检查旧响应不会覆盖新账本。
4. 使用 React Hook Form 与 Zod 管理录入和校验。在隔离账本验证首次设密、订阅与付款保存、昵称更新。
5. 列表使用 TanStack Table 和 Virtual，图表使用 VChart。验证筛选、排序、长列表滚动、空数据、金额、手机和桌面图表。
6. 手机二维码只在本地生成。检查格式、静态分析、生产构建和全量测试。回退时使用迁移前相应版本的前端、共享日期模块和依赖文件重新构建，不涉及数据库回退。

## 决策与记录

- 迁移前 npm 测试 45 项通过，生产构建成功。Bun 用作包管理器，Node.js 保留为服务端运行时，避免改变原生 SQLite 模块的执行环境。
- 保留 Vite。路由插件在构建或开发时从 `src/routes/` 生成 `src/routeTree.gen.ts`。新建或移动路由后先运行开发服务器或 `bun run test:ui` 更新路由树。路由树随源码保存，便于首次安装后直接运行类型检查。
- TanStack Router 使用哈希历史并兼容旧书签。页面标题和添加按钮取自已匹配路由。测试延迟加载数字资产页时，订阅列表在切换完成前保留对应的标题和操作。
- Axios 负责会话凭据、跨域、导出和错误消息。React Query 缓存域名、图标查询和脱敏的服务配置，取消过期查询，提交操作不自动重试。Zustand 保留原来的账本刷新顺序保护。未改变 REST 或 SQLite 结构。
- 首次设密、登录、项目、付款及偏好表单使用 React Hook Form 和 Zod。凭据只随对应的服务配置表单提交。界面沿用简体中文，导航和新增提示的翻译资源位于 `src/i18n/`。
- 列表沿用原卡片样式。现有行组件没有大列表的动态高度与可见范围测量能力，`src/virtual-list.tsx` 负责这一层。超过 50 行时使用 TanStack Virtual。支出分析和总览按需加载 VChart，渲染器及其底层依赖单独打包，避免图表与渲染器互相导入。
- 在“数据与备份”中复用设置页的折叠交互。项目原先没有二维码组件，使用 qrcode.react 在浏览器内生成站点入口，只包含协议、主机名和端口。回环地址显示访问说明。
- Bun 锁文件取代 npm 锁文件。Oxfmt 负责格式，Oxlint 负责静态检查。原 Node 测试保留，前端回归测试位于 `src/__tests__/`，由 Vitest 和 React Testing Library 运行。

## 验证结果

- 工作区与全新目录均通过锁文件安装、45 项 Node 测试、10 项 Vitest 测试、类型检查和生产构建。工作区另通过 `bun run lint`、`bun run format:check` 和 `bun run test:tls`。
- 浏览器使用隔离账本验证开发版和生产版。首次设密、密码不一致提示、空数据、退出和重登、七个页面、旧链接、浏览器历史、编辑抽屉、通知已读、昵称更新、订阅录入与付款刷新均已核对。
- 1440 × 960 下 201 个项目首批挂载 14 行，能滑至列表末尾，搜索、分类、状态和月均排序正常。示例账本预计支出与分类合计均为 173 元，390 × 844 手机宽度切换至实付后，图表与付款记录均为 26 元。
- 单独在临时目录执行生产依赖安装，并用 Node.js 对内存 SQLite 完成查询。验证环境没有 Docker，未构建或启动容器。实际账本和部署配置未参与测试。
