# Afilmory 全合一镜像 · 群晖 / NAS 一键部署

把 [Afilmory](https://github.com/Afilmory/afilmory) 摄影相册（前台 + 管理后台）、PostgreSQL、Redis、MinIO 打包进**一个容器**。
拉一个镜像、映射端口、打开浏览器跟着首次安装向导走，就能跑起自己的相册站；**全新部署不需要任何环境变量**，不需要另装数据库、不需要自备对象存储、不用改 `config.json`。

- 双架构：`linux/amd64` + `linux/arm64`（群晖 x86 / ARM 机型均可）
- 数据全部落在 `/data`，备份一个目录即可
- 内置服务由 s6-overlay 托管，任一进程退出自动重启

---

## 快速开始

### 方式一：docker run

```bash
docker run -d --name afilmory \
  --restart unless-stopped \
  -p 1841:1841 \
  -p 9000:9000 \
  -v /volume1/docker/Afilmory/data:/data \
  squarerootoft/afilmory:latest
```

### 方式二：docker compose

```yaml
services:
  afilmory:
    image: squarerootoft/afilmory:latest
    container_name: afilmory
    ports:
      - "1841:1841"
      # 图片直读端口，不可省略；9000 被占用时改成 "9001:9000"
      # 并设置 AFILMORY_MINIO_PUBLIC_ENDPOINT=http://你的IP:9001
      - "9000:9000"
    volumes:
      - ./data:/data
    restart: unless-stopped
```

启动后打开 `http://你的IP:1841/`，会自动进入首次安装向导 `/platform/setup`：设置管理员账号、站点名称、站点地址与时区，完成后自动登录后台。相册前台在 `http://你的IP:1841/`。

---

## 端口与路径映射

### 端口

| 宿主机端口 | 容器端口 | 必填 | 说明 |
|---|---|---|---|
| `1841` | `1841` | **是** | 网页与 API，左侧可改成任意空闲端口（如 `8080:1841`），右侧 `1841` 不可改 |
| `9000` | `9000` | **是** | MinIO 图片直读。浏览器要直接访问它加载缩略图与原图；左侧被占用时改成如 `9001:9000`，并设置 `AFILMORY_MINIO_PUBLIC_ENDPOINT=http://你的IP:9001` |

容器内的 5432（PostgreSQL）、6379（Redis）**不需要**映射出来，仅容器内部通信。

### 目录映射

| 宿主机路径（示例） | 容器路径 | 必填 | 说明 |
|---|---|---|---|
| `/volume1/docker/Afilmory/data` | `/data` | **是** | 全部持久化数据。**不挂载则重启即丢数据** |

`/data` 内部结构：

| 子目录 | 内容 | 能否删除 |
|---|---|---|
| `/data/postgres` | 数据库：站点配置、管理员账号、照片元数据 | 删了等于清空站点 |
| `/data/minio` | 照片原图与缩略图（默认本地存储） | 删了照片丢失 |
| `/data/redis` | 缓存与任务队列 | 可删，重启重建 |
| `/data/secret` | 自动生成的加密密钥与数据库密码 | **切勿删除**，删了已保存的第三方存储密钥无法解密 |

> 升级镜像时只删容器、不删这个目录，数据与账号全部保留。

---

## 环境变量

**全新部署无需任何环境变量。** 管理员账号、站点访问地址、站点时区都在首次打开的安装向导
`/platform/setup` 中设置，之后可在后台「站点设置 → 基础信息」修改。

| 可选变量 | 默认值 | 说明 |
|---|---|---|
| `AFILMORY_MINIO_BUCKET` | `photos` | 内置 MinIO 的桶名 |
| `AFILMORY_MINIO_PUBLIC_ENDPOINT` | 自动按站点地址推导 | 浏览器访问图片用的地址。默认取「站点地址的主机名 + 9000」；9000 映射到其他端口、或通过 HTTPS 独立入口访问图片时需要显式设置，如 `http://192.168.1.3:9001` |
| `AFILMORY_MINIO_PUBLIC_PORT` | `9000` | 自动推导图片地址时使用的端口 |
| `AFILMORY_TRUSTED_ORIGINS` | 无 | 还要从其他地址访问时填写，逗号分隔，如 `https://photo.example.com` |

### 旧版变量兼容

- `BETTER_AUTH_URL`（站点地址）与 `TZ`（时区）：首次启动时自动迁移为站点设置；数据库中已有设置时不覆盖
- `AFILMORY_ADMIN_EMAIL` / `AFILMORY_ADMIN_PASSWORD` / `AFILMORY_ADMIN_USERNAME`：已废弃并被忽略，已有账号不受影响；新安装请用安装向导

### 不要设置（设了无效，甚至有害）

| 变量 | 原因 |
|---|---|
| `BETTER_AUTH_SECRET` | 启动脚本会用 `/data/secret/better-auth-secret` **覆盖**你填的值，手动设置反而可能让已有会话全部失效 |
| `DATABASE_URL` / `REDIS_URL` | 由启动脚本按内置 PostgreSQL、Redis 自动拼接 |
| `AFILMORY_MINIO_ENDPOINT` / `_ACCESS_KEY` / `_SECRET_KEY` / `_REGION` | 内置 MinIO 自动注入 |
| `AFILMORY_SINGLE_TENANT` / `PORT` / `NODE_ENV` | 镜像内已固定为 `true` / `1841` / `production` |

> 忘记管理员密码不用删数据：`docker exec -it afilmory afilmory-reset-superadmin`
> （默认重置第一个 superadmin 并输出随机密码；可加 `--email you@example.com` 或 `--password 新密码`）。

---

## 群晖 Container Manager 部署

1. **注册表** → 搜索 `squarerootoft/afilmory` → 下载 `latest`
2. **映像** → 选中镜像 → **运行**
3. 端口：本地 `1841` → 容器 `1841`
4. 存储空间：选 `/volume1/docker/Afilmory/data` → 挂载路径 `/data`
5. 环境变量：**无需填写**，直接下一步
6. 打开 `http://NAS的IP:1841/`，按首次安装向导创建管理员并自动登录后台

或用 **项目（docker compose）** 方式：把上面的 compose 内容粘进去直接启动即可。

**升级镜像的正确姿势**：注册表里重新下载 `latest`（提示已存在选「覆盖」）→ **停止并删除旧容器（不要勾选删除数据）** → 用相同端口、相同 `/data` 映射、相同环境变量重新创建。
群晖的「停止 → 启动」不会更换镜像，容器创建时就锁定了当时的镜像 ID。

---

## 首次使用

1. 打开 `http://你的IP:1841/`，自动进入安装向导 `/platform/setup`
2. 填写管理员邮箱/用户名/密码、站点名称、站点访问地址（默认已填当前地址）、站点时区，点击「创建并进入后台」
3. 创建成功后会自动登录并进入后台；存储默认已是内置 MinIO，可直接上传照片
4. 前台地址 `http://你的IP:1841/`；之后可随时在后台「站点设置 → 基础信息」修改站点名称、地址、时区与图标

---

## 常见问题

| 现象 | 原因 | 处理 |
|---|---|---|
| 打开首页直接跳到 `/platform/setup` | 全新安装还没有账号，属于正常流程 | 按向导创建管理员即可 |
| 图片地址不对 / 分享链接用旧地址 | 站点访问地址与当前访问地址不一致 | 在后台「站点设置 → 基础信息」改成实际访问地址并保存，图片域名会自动同步 |
| 忘记管理员密码 | — | 容器内执行 `docker exec -it afilmory afilmory-reset-superadmin`（可加 `--email` / `--password`） |
| 登录接口返回 200，页面仍报 `An unexpected error occurred` | 通过 `http://内网IP` 访问，浏览器把该页面视为非安全上下文 | 升级到 `0.1.0-2026.12.06.3` 及以上（已修复）；临时可开 `chrome://flags/#unsafely-treat-insecure-origin-as-secure` |
| 打开前台 403「空间已被保留 / 该主机名被系统保留」 | 早期镜像把 `root` 空间当作保留空间，前台不放行 | 升级到 `0.1.0-2026.12.06.4` 及以上，IP 直连即可访问前台 |
| 日志出现 `Invalid password` | 密码不匹配（含全角括号、首尾空格） | 密码首尾空格会被 `trim()` 去掉；中文输入法的全角 `（）` 不是半角 `()` |
| 重启后照片和账号都没了 | 没有挂载 `/data`，或挂载路径写错 | 确认映射为 `<宿主机目录>:/data` |
| 下载了 `latest` 但功能没变 | 只重启了容器，没有替换镜像 | 删容器重建（保留 `/data`），见上面「升级镜像」 |

---

## 文档

- 群晖部署详细指南（中文）：https://github.com/EricJia1242887631/afilmory-docker/blob/main/docs/deploy-synology.zh-CN.md
- 项目说明与自行构建：https://github.com/EricJia1242887631/afilmory-docker
- 更新日志：https://github.com/EricJia1242887631/afilmory-docker/blob/main/CHANGELOG.md
- 上游项目：https://github.com/Afilmory/afilmory

## 许可证与署名

本项目基于 [Afilmory](https://github.com/Afilmory/afilmory)，遵循其 **Attribution Network License (ANL) v1.0**：
应用代码为 **AGPL-3.0-or-later**（含 UI 署名要求），可复用库代码为 MIT。
本仓库完整公开源代码并保留原作者署名；若你基于本镜像对外提供服务，请同样遵守 AGPL-3.0 的源码提供义务。
