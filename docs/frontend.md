# 前端状态与路由迁移（历史记录）

> 本文记录早期迁移过程。当前构建、目录、国际化和测试方式见[前端规范落实记录](frontend-standards.md)。

之后的路由和包管理迁移记录见[前端工具链迁移](stack.md)。

变更前，Vite 从 src/index.html 构建。应用读取 /api/session，再按登录状态加载 /api/state 和 /api/icons/catalog。
原来的 useLedger 通过 React Context 提供账本、账本时区的日期、图标目录、编辑抽屉和刷新方法。页面重获焦点、每分钟及保存后刷新数据。
原来的导航使用 URL 片段和 hashchange 在七个页面中切换，同时关闭编辑抽屉并归零滚动位置。未知地址展示总览。

目标是让 React Router DOM 统一管理页面与浏览器历史，Zustand 按组件需要提供共享数据。保留 Vite、部署方式、HTTP 接口、SQLite、导出格式和命令行参数。

## 1. 路由

调整 package.json、锁文件、src/main.tsx、src/pages.tsx 和 src/ledger.tsx。将导航、页面内容和标题放进同一份路由表，删除自行维护的页面索引、hashchange 和 go。选择 HashRouter，延续现有静态部署方式，无需服务器改写路径。
检查用 `npm run build`、`npm test` 和同一组 Playwright 浏览器操作，覆盖直接打开旧设置地址、订阅与资产切换、抽屉关闭、历史回退、刷新和手机导航。回退时还原本阶段的前端文件与依赖清单，重新构建。

## 2. 状态

将 src/main.tsx 和 src/ledger.tsx 中的共享状态迁到 Zustand，调用方按需订阅。页面筛选、未提交的草稿和凭据继续放在组件中。账本只保存在内存里，仍以服务端为准。
检查用 `npm run build`、`npm test`、上述浏览器操作和隔离账本写入后的刷新。回退时保留路由阶段的版本，恢复原共享状态实现与对应依赖，重新构建。

## 记录

- 迁移前 42 项测试和 Vite 生产构建通过。浏览器验证使用独立数据目录和本机回环地址。
- 路由阶段已移除手写页面状态。React Router DOM 生成 `#/settings` 等链接，旧书签 `#settings` 在浏览器中验证可正常进入。未知地址替换为总览，避免新增无效的历史记录。迁移前后七个页面、抽屉关闭、前进后退、刷新及手机导航均通过，构建及 42 项测试通过。
- 在接入 Zustand 前验证昵称保存后侧栏同步、订阅与资产列表的筛选互不影响、刷新后账本数据仍可用。保留两个列表各自的 React key，避免共用筛选状态。
- Zustand 实现在 `src/store.ts`，`src/ledger.tsx` 接入原来的请求方法。账本、图标和抽屉分别订阅，图标加载失败仍能查看账本。刷新按请求发出顺序记录已应用的结果，迟到的旧响应不会覆盖新结果。
- `node --test tools/tests/store.test.ts` 验证首次设密、未登录和恢复会话的加载顺序、刷新与并发响应、失败处理。完整测试共 45 项通过，`npm run build` 通过。桌面及手机宽度的 Edge Chromium 复查通过。退出后经旧书签 `#subs` 登录，添加测试订阅再刷新仍可见。验证使用临时 SQLite 与生产构建，未修改实际账本或部署环境。
