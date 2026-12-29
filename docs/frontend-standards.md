# 续记前端规范落实记录

七个哈希路由共用会话、账本和编辑抽屉。浏览器经同源代理或独立 API 读写，业务金额以人民币汇总，日期按账本时区确定。原先 Vite 执行构建和开发代理，大部分页面固定显示中文。
按项目规范改用 Rsbuild，统一语言和地区格式、请求错误、表单反馈和交互组件。保持接口、账本、密钥处理、部署端口、旧链接、海岛界面和统计规则。原版 `bun run test:ui` 的 10 项测试通过。

## 计划与检查
1. 替换构建器与代理，更新依赖和容器。检查 `bun run build`、`bun run dev` 和前端测试。Vitest 保留为测试工具。
2. 整理组件、功能、工具、样式和状态目录。移动后执行 `bun run check` 和原有测试。
3. 三种界面语言复用英文原文键。地区格式集中转换，静态规则检查直接使用的非法语言参数。验证格式、语言切换与词条完整性。
4. 检查请求去重、异常提示、会话边界及字段反馈，验证异常和取消路径。使用隔离账本进行手机和桌面浏览器回归。
5. 交付前验证依赖还原、类型、lint、格式、测试和生产构建。回退时使用上一版前端、开发服务器入口和配套依赖重新构建，无需转换数据库。

## 当前实现

本节前端路径以 `frontend/` 为基准，命令和 `tools/` 路径以项目根目录为基准。

- `rsbuild.config.ts` 使用 Rspack 路由插件生成 `src/routeTree.gen.ts` 并拆分路由。修改路由文件后运行 `bun run dev` 或 `bun run build` 更新生成文件。新建或移动路由导致旧路由树无法通过类型检查时先运行 `bun run dev`。编辑抽屉和图表按需加载。
- 总览和支出分析共用 `src/features/analysis/Graphs.tsx`。按 `animal-island-ui-style` 技能使用 `Chart` 的平滑面积图和环形图。趋势支持近 6 个月、近 12 个月或选定年份。环形图的合计与占比随可见分类变化，数据表保留所选账期的全部分类。
- `animal-island-ui@4.1.1` 的图表内置文案固定为简体中文，且绘图区和表格共用金额格式。Bun 通过 `tools/patches/animal-island-ui@4.1.1.patch` 让 ESM 组件使用项目的 `react-i18next`，圆心文字按空间缩放。绘图区调用 `valueFormatter` 时额外传入 `'plot'`，提示、读屏文本与明细保留完整金额。升级前检查上游支持情况，移除已不需要的适配。容器构建须先复制补丁再安装依赖，安装后执行 `bun run test:ui features/analysis`。
- 开发时 `tools/dev.mjs` 分别启动 Fastify 和 Rsbuild。前端入口 `dev.ts` 监听 `127.0.0.1:5173`，代理到同机 API。生产环境仍由 Node.js 提供 `dist/`，支持独立 API。公开的 `VITE_API_ORIGIN` 在构建时注入。服务器凭据不进入前端。
- `src/i18n/` 以英文原文为键。简中和繁中分别使用扁平 JSON。登录页、设置页共用语言选择器。语言与 iOS 图标搜索偏好在当前设备保存。语言改变后，货币、日期、图表、排序和内置分类的显示随之更新。用户填写的分类、备注、已有通知及外部服务原始消息保留原文。
- `src/lib/format.ts` 统一日期和货币展示。纯日历日期按 UTC 格式化，避免设备时区改变账期。金额保留两位小数，汇率另按有效数字显示。每次计算地区格式先调用 `toIntlLocale`。测试覆盖简中、繁中、英语、日语、韩语、法语、德语及非法代码回退。后四种仅验证地区格式。
- `src/lib/client.ts` 统一 Axios、React Query 和错误处理。相同 GET 合并，写入、账本刷新、带调用方取消信号的查询独立处理。账本由 Zustand 按响应版本更新。退出登录后缓存、图标和抽屉一并清理，过期响应不能恢复前一会话。
- `src/features/` 包含登录、总览、订阅和资产、日历、图表、通知、设置。功能专用校验放在对应的 `lib/`。`src/lib/ledger/schema.ts` 校验账本和偏好，`model.ts` 按项目和账期索引付款记录，供列表、日历和报表预览复用。后端独立校验并执行记账。
- `items/hooks/useItemForm.ts` 管理周期切换、补记预览和保存。新增付款需要项目和账期，更正付款直接使用原付款的账期与汇率。
- `useTask` 提交前检查 TanStack Query 的待处理操作。同一表单连续触发时只提交一次。服务配置各组共用保存状态，按组提交，不将密钥作为浏览器偏好保存。

## 组件复用与交互

- 通过包根导入 `animal-island-ui` 和 `naive-icons`，在入口引入一次样式。卡片与背景使用组件自带配色和图案，业务布局复用主题变量。品牌图片和二维码保留数据来源。
- 登录、编辑、配置表单复用 `src/components/Ledger.tsx` 中的 Field、Select、OffsetInput、TextArea、Brand。币种和时区走可搜索的 Select。TimePicker 在 Field 的 group 模式下使用，避免外层标签误触小时选项。登录凭据提示和表单传值可以使用隐藏字段。
- EditorDrawer 统一开启 Drawer 的 pushBackground，减少动态效果时交给库跳过景深。删除、修改密码、移除凭据和修改访问策略复用 ConfirmDialog。DateField 组合 Modal、Input、Button，支持账本时区、键盘跨月、最晚日期和手动输入。
- 续费日历使用 Calendar。日历事件、账本和虚拟列表复用行组件与金额格式。见[组件适配和验证记录](island-ui.md)。

## 验证结果

- 常规工作区与独立安装目录均通过类型、Oxlint、格式、46 项 Node 测试、35 项 Vitest 测试和 Rsbuild 生产构建。额外通过 1 项 TLS 回环集成测试。独立安装使用 `bun install --frozen-lockfile --ignore-scripts`，以示例 `VITE_API_ORIGIN` 构建并核对产物。当前机器没有 Docker，尚未构建或启动容器。
- 浏览器使用临时 SQLite 账本。检查首次设密、密码不一致、旧书签和未知地址、七个页面、后退与前进、登录退出、修改偏好、访问来源的校验及确认。测试订阅录入、确认付款、刷新恢复、续费推进和删除。日期键盘选中后按 Enter 生效。确认框独占 Tab 和 Esc，取消删除保留详情并恢复焦点。
- 生产构建检查了 1440 × 960 桌面、390 × 844 与 320 × 720 浏览器模拟视口。三种界面的总览均无横向溢出。以下为示例账本的实际截图，金额为测试数据。

[简体中文桌面](screenshots/desktop-cn.png) · [繁體中文桌面](screenshots/desktop-tw.png) · [英文手机](screenshots/mobile-en.png)
