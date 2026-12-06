# Afilmory 群晖一键部署镜像（all-in-one）

> 面向群晖（Synology）NAS 的 [Afilmory](https://github.com/Afilmory/afilmory) 自托管封装：
> **拉取一个镜像 → 映射一个端口 → 填两个环境变量**，即可拥有自己的照片相册。
> 无需编辑 `config.json`、无需自备对象存储、无需另外安装数据库。

镜像地址：**`squarerootoft/afilmory`**（Docker Hub，支持 `linux/amd64` 与 `linux/arm64`）

---

## 这个镜像解决了什么

原版 Afilmory 的部署需要：PostgreSQL + Redis + 对象存储（S3/OSS/COS/B2）+ 编辑配置文件，
对只想在 NAS 上放个相册的用户门槛偏高。

本镜像把全部依赖打包进**一个容器**，用 [s6-overlay](https://github.com/just-containers/s6-overlay) 统一管理：

| 组件 | 作用 | 数据位置 |
|---|---|---|
| Afilmory core | 相册前台 + 管理后台（端口 1841） | — |
| PostgreSQL | 元数据、站点配置、管理员账号 | `/data/postgres` |
| Redis | 缓存、任务队列 | `/data/redis` |
| MinIO | 照片对象存储（S3 兼容） | `/data/minio` |

**你只需要：** 一个端口 `1841` + 一个挂载目录 `/data` + 管理员邮箱/密码。

---

## 镜像标签

只维护两个标签，页面上没有临时标签干扰：

| 标签 | 说明 | 适用场景 |
|---|---|---|
| `latest` | 最新**稳定版**，只在发布版本时更新 | 群晖日常使用 |
| `0.1.0-2026.12.06` | 精确版本，对应一个 GitHub Release | 需要锁定版本 |

版本号格式为 `{上游版本}-{发布日期}`，`0.1.0` 取自上游 `package.json`，完整变更见 [CHANGELOG.md](./CHANGELOG.md)。
打过 tag 才会构建镜像，日常提交不再产生 `edge` / `sha-xxxxxxx` 之类的临时标签。

> 同时发布在 Docker Hub 与 GitHub Packages：
> `docker pull squarerootoft/afilmory:latest`
> `docker pull ghcr.io/ericjia1242887631/afilmory:latest`

---

## 快速开始（群晖 Container Manager）

### 方式一：注册表拉取

1. Container Manager → **注册表** → 搜索 `squarerootoft/afilmory` → 下载 `latest`
2. **映像** → 选中镜像 → **运行**
3. 端口：本地 `1841` → 容器 `1841`
4. 存储空间：任选一个群晖文件夹 → 挂载路径 `/data`
5. 环境变量：
   - `AFILMORY_ADMIN_EMAIL` = 你的邮箱
   - `AFILMORY_ADMIN_PASSWORD` = 你的密码（≥ 8 位）
   - `BETTER_AUTH_URL` = `http://NAS的IP:1841`（你的实际访问地址）
   - `TZ` = `Asia/Shanghai`
6. 启动后打开 `http://NAS的IP:1841/platform/login` 登录

### 方式二：项目（docker-compose）

把 [`docker-compose.allinone.yml`](./docker-compose.allinone.yml) 的内容粘贴到 Container Manager → **项目** 中，修改管理员邮箱/密码后启动。

---

## 环境变量

| 变量 | 必填 | 默认值 | 说明 |
|---|---|---|---|
| `AFILMORY_ADMIN_EMAIL` | 是 | `root@local.host` | 管理员登录邮箱，首次启动时创建 |
| `AFILMORY_ADMIN_PASSWORD` | 是 | 随机生成（见日志） | 管理员密码，至少 8 位 |
| `AFILMORY_ADMIN_USERNAME` | 否 | `root` | 管理员用户名 |
| `BETTER_AUTH_URL` | **是** | 无 | 你的实际访问地址，如 `http://192.168.1.3:1841`，**不要以 `/` 结尾** |
| `AFILMORY_MINIO_BUCKET` | 否 | `photos` | 内置 MinIO 的存储桶名 |
| `TZ` | 否 | `UTC` | 时区，建议 `Asia/Shanghai` |

> 管理员账号只在**首次启动**时创建。设置之后修改环境变量不会改变已有账号密码。
>
> **`BETTER_AUTH_URL` 务必填写**：通过 HTTP（非 HTTPS）访问时，如果不设置，登录成功后会话
> Cookie 会被标记为 Secure，浏览器不会保存，表现为“输对了账号密码却还是登录不上”。
> 填成你浏览器里访问的那个地址即可（IP 或域名 + 端口）。

---

## 数据与备份

- 全部数据都在挂载的 `/data` 目录，直接备份该文件夹即可。
- 升级镜像：重新下载 `latest` → 停止并删除旧容器（**保留 `/data`**）→ 用相同配置重新运行。
- 加密密钥在首次启动时自动生成并保存于 `/data/secret`，请勿删除，否则已保存的第三方存储密钥将无法解密。

---

## 照片存储

- **默认**：内置 MinIO，照片保存在 `/data/minio`，完全本地化，不依赖任何云服务。
- **可选**：登录后台后，可在「存储」中添加阿里云 OSS / 腾讯云 COS / Backblaze B2 / GitHub 等外部存储，并切换为默认。

---

## 文档

- [群晖部署详细指南](./docs/deploy-synology.zh-CN.md)
- [上游项目文档](./docs/upstream-README.md)

---

## 自行构建

```bash
docker build -f Dockerfile.allinone -t yourname/afilmory:latest .
```

多架构构建与自动发布见 [`.github/workflows/allinone-image.yml`](./.github/workflows/allinone-image.yml)，
需要在仓库 Secrets 中配置 `DOCKERHUB_USERNAME` 与 `DOCKERHUB_TOKEN`。

国内网络构建时可指定基础镜像、apk 源与 npm 源加速（s6-overlay 已内置于 `vendor/s6/`，无需外网下载）：

```bash
docker build -f Dockerfile.allinone \
  --build-arg BASE_IMAGE=docker.1ms.run/library/node:26-alpine \
  --build-arg APK_MIRROR=mirrors.aliyun.com \
  --build-arg NPM_REGISTRY=https://registry.npmmirror.com \
  -t yourname/afilmory:latest .
```

三个参数都有默认值（官方源），GitHub Actions 中无需传参即可正常构建。

---

## 与上游的差异

本仓库基于 [Afilmory/afilmory](https://github.com/Afilmory/afilmory) 源码，仅做自托管所需的最小改动：

1. 新增 `Dockerfile.allinone` 与 `rootfs/`（s6-overlay 服务定义、首次启动初始化脚本）
2. 管理员账号支持通过 `AFILMORY_ADMIN_EMAIL` / `AFILMORY_ADMIN_PASSWORD` 环境变量预设
3. 首次启动自动注册内置 MinIO 为默认存储源
4. 新增 `AFILMORY_SINGLE_TENANT` 单租户模式：通过 IP / 裸域名访问时自动落到 root 租户，无需配置域名
5. 超管登录后直接进入相册管理后台（而非平台控制台）

---

## 许可证与署名

本项目基于 [Afilmory](https://github.com/Afilmory/afilmory)，遵循其 **Attribution Network License (ANL) v1.0**：

- 项目代码（应用/服务）采用 **AGPL-3.0-or-later**，并附带 GPLv3 §7 允许的 **UI 署名要求**；
- 可复用库代码采用 **MIT**。

因此本仓库**完整公开源代码**，并保留 Afilmory 的品牌与署名。若你基于本镜像对外提供服务，请同样遵守 AGPL-3.0 的源码提供义务。
