<h1 align="center">Subly 续记</h1>

<p align="center">自托管的个人订阅与数字资产账本</p>

<p align="center">
  <a href="#快速开始">快速开始</a> ·
  <a href="docs/guide.md">使用指南</a> ·
  <a href="docs/deployment.md">部署与备份</a> ·
  <a href="docs/api.md">API</a>
</p>

<p align="center">
  <a href="docs/screenshots/subly-desktop.png"><img src="docs/screenshots/subly-desktop.png" width="73.5%" alt="桌面总览，显示未来 30 天的续费、支出趋势和分类占比"></a>
  <a href="docs/screenshots/subly-calendar.png"><img src="docs/screenshots/subly-calendar.png" width="24.5%" alt="手机续费日历，选中 12 月 24 日查看 GitHub Pro 的续费金额"></a>
</p>

## 核心功能

- **续费日历**　在电脑和手机上查看订阅扣款、试用结束和服务器续费日期。
- **到期监测**　自动查询域名和 HTTPS 证书的有效期，分开记录扣费日与到期日。
- **支出分析**　按原币记账，以人民币对比预计支出和实际付款。历史账单保留付款时的汇率。
- **到期提醒**　按账本时区发送站内提醒，也可启用邮件、Bark、Telegram 或 Server酱 Max。

界面支持简体中文、繁體中文和 English。续记不会代扣费用、取消订阅或续签证书。

## 快速开始

在仓库根目录选择一种方式启动。**首位访问者可以设置登录密码**，请在可信环境中完成首次设密。

### Docker Compose

适用于使用主机网络的 Linux 服务器和 NAS。默认容器用户为 `1000:1000`，需对 `data/` 有读写权限。

```sh
mkdir -p data
docker compose -f deploy/compose.yaml up -d --build
```

在宿主机打开 [127.0.0.1:4319](http://127.0.0.1:4319)。[远程访问](docs/deployment.md#初始化与远程访问)和[拉取预构建镜像](docs/deployment.md#使用已发布的镜像)的步骤见部署指南。

### 本地开发

需要 Node.js 24.15+ 和 Bun 1.3.14。

```sh
bun install --frozen-lockfile
bun run dev
```

打开 [127.0.0.1:5173](http://127.0.0.1:5173)。生产环境请改用 `bun run build` 和 `bun run start`。

## 数据与备份

默认数据库为 `data/subly.sqlite`。**同一数据目录只运行一个实例。** 邮件授权码、推送令牌和汇率密钥以明文保存，请限制数据目录和备份的访问权限。

换机时，可在「系统设置 → 数据与备份」[导出加密备份](docs/deployment.md#网页加密迁移)，导入后保留目标机的登录密码。升级前建议先做[整库备份](docs/deployment.md#整库备份与恢复)。

---

[项目结构](docs/fastify-workspaces.md) · [开发与验证](docs/deployment.md#开发与验证) · [镜像发布](docs/deployment.md#github-容器镜像) · [素材来源](docs/artwork.md)

代码采用 [MIT License](LICENSE)。第三方依赖、字体与品牌图标沿用各自的许可和商标条款。
