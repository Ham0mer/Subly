<h1 align="center">Subly 续记</h1>

<p align="center">自托管的个人订阅与数字资产账本</p>

<p align="center">
  <a href="#快速开始">快速开始</a> ·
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

在已安装 Docker 和 Docker Compose 的 **Linux AMD64** 服务器上，直接使用预构建镜像部署，无需克隆仓库。

### 1. 创建部署目录

镜像默认以 `1000:1000` 运行，将数据目录的所有者设为该用户。

```sh
mkdir -p /opt/subly
cd /opt/subly
```

### 2. 创建 docker-compose.yml

创建`docker-compose.yml`写入以下内容并保存。

```yaml
services:
  subly:
    image: ghcr.io/ham0mer/subly:latest
    init: true
    network_mode: host
    restart: unless-stopped
    volumes:
      - ./data:/app/data
    security_opt:
      - no-new-privileges:true
    cap_drop:
      - ALL
    stop_grace_period: 60s
```

### 3. 启动并设置密码

```sh
##启动
docker compose up -d && docker compose logs -f

##更新
docker compose pull && docker compose down && docker compose up -d && docker compose logs -f
docker image prune
```

访问 [ip:4319](http://ip:4319)。**首位访问者可以设置登录密码**。

## 数据与备份

数据库保存在宿主机的 `/opt/subly/data/subly.sqlite`。**同一数据目录只运行一个实例。** 邮件授权码、推送令牌和汇率密钥以明文保存，请限制数据目录和备份的访问权限。

换机时，可在「系统设置 → 数据与备份」

---

[素材来源](docs/artwork.md)

代码采用 [MIT License](LICENSE)。第三方依赖、字体与品牌图标沿用各自的许可和商标条款。
