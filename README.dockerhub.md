# Afilmory 全合一镜像 · 群晖 / NAS 一键部署

把 [Afilmory](https://github.com/Afilmory/afilmory) 摄影相册（前台 + 管理后台）、PostgreSQL、Redis、MinIO 打包进**一个容器**。
拉一个镜像、映射一个端口、填三个环境变量，就能跑起自己的相册站，不需要另装数据库、不需要自备对象存储、不用改 `config.json`。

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
  -v /volume1/docker/Afilmory/data:/data \
  -e BETTER_AUTH_URL=http://192.168.1.3:1841 \
  -e AFILMORY_ADMIN_EMAIL=you@example.com \
  -e AFILMORY_ADMIN_PASSWORD='your-password' \
  -e TZ=Asia/Shanghai \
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
    volumes:
      - ./data:/data
    environment:
      - BETTER_AUTH_URL=http://192.168.1.3:1841
      - AFILMORY_ADMIN_EMAIL=you@example.com
      - AFILMORY_ADMIN_PASSWORD=change-me-please
      - AFILMORY_ADMIN_USERNAME=root
      - AFILMORY_MINIO_BUCKET=photos
      - TZ=Asia/Shanghai
    restart: unless-stopped
```

启动后打开 `http://你的IP:1841/platform/login` 登录，前台在 `http://你的IP:1841/`。

---

## 端口与路径映射

### 端口

| 宿主机端口 | 容器端口 | 必填 | 说明 |
|---|---|---|---|
| `1841` | `1841` | **是** | 唯一需要暴露的端口，`1841:1841`。左侧可改成任意空闲端口（如 `8080:1841`），右侧 `1841` 不可改 |

容器内的 5432（PostgreSQL）、6379（Redis）、9000（MinIO）**不需要**映射出来，仅容器内部通信。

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

### 必填（3 条）

| 变量 | 示例值 | 说明 |
|---|---|---|
| `BETTER_AUTH_URL` | `http://192.168.1.3:1841` | 你浏览器里实际访问的地址：协议 + IP/域名 + 端口，**结尾不要加 `/`**。HTTP 直连时缺这项，登录 Cookie 会被标记 Secure 而存不住，表现为「密码正确却一直登不上」 |
| `AFILMORY_ADMIN_EMAIL` | `you@example.com` | 管理员登录邮箱，**首次启动时创建** |
| `AFILMORY_ADMIN_PASSWORD` | `your-password` | 管理员密码，至少 8 位，**首次启动时创建** |

### 建议填写

| 变量 | 默认值 | 说明 |
|---|---|---|
| `AFILMORY_ADMIN_USERNAME` | `root` | 管理员显示名 |
| `AFILMORY_MINIO_BUCKET` | `photos` | 内置 MinIO 的桶名 |
| `TZ` | `UTC` | 建议 `Asia/Shanghai`，影响日志与照片时间 |

### 可选

| 变量 | 说明 |
|---|---|
| `AFILMORY_TRUSTED_ORIGINS` | 还要从**其他地址**访问时填写，逗号分隔且必须带协议和端口，如 `https://photo.example.com,http://10.0.0.5:1841`。只用一个地址访问时留空即可 |

### 不要设置（设了无效，甚至有害）

| 变量 | 原因 |
|---|---|
| `BETTER_AUTH_SECRET` | 启动脚本会用 `/data/secret/better-auth-secret` **覆盖**你填的值，手动设置反而可能让已有会话全部失效 |
| `DATABASE_URL` / `REDIS_URL` | 由启动脚本按内置 PostgreSQL、Redis 自动拼接 |
| `AFILMORY_MINIO_ENDPOINT` / `_ACCESS_KEY` / `_SECRET_KEY` / `_REGION` | 内置 MinIO 自动注入 |
| `AFILMORY_SINGLE_TENANT` / `PORT` / `NODE_ENV` | 镜像内已固定为 `true` / `1841` / `production` |

> 管理员账号只在**首次启动**时创建。之后修改 `AFILMORY_ADMIN_EMAIL` / `AFILMORY_ADMIN_PASSWORD` 不会改变已有账号，需要用命令行重置或清空 `/data` 重新初始化。

---

## 群晖 Container Manager 部署

1. **注册表** → 搜索 `squarerootoft/afilmory` → 下载 `latest`
2. **映像** → 选中镜像 → **运行**
3. 端口：本地 `1841` → 容器 `1841`
4. 存储空间：选 `/volume1/docker/Afilmory/data` → 挂载路径 `/data`
5. 环境变量：填上面「必填」3 条 + `TZ`
6. 打开 `http://NAS的IP:1841/platform/login` 登录

或用 **项目（docker compose）** 方式：把上面的 compose 内容粘进去，改邮箱密码后点「构建」。

**升级镜像的正确姿势**：注册表里重新下载 `latest`（提示已存在选「覆盖」）→ **停止并删除旧容器（不要勾选删除数据）** → 用相同端口、相同 `/data` 映射、相同环境变量重新创建。
群晖的「停止 → 启动」不会更换镜像，容器创建时就锁定了当时的镜像 ID。

---

## 首次使用

1. 打开 `http://你的IP:1841/platform/login`，用 `AFILMORY_ADMIN_EMAIL` / `AFILMORY_ADMIN_PASSWORD` 登录
2. 进入后台 → 站点设置，把「站点地址」填成 `http://你的IP:1841`（用于生成分享链接与 OG 图）
3. 存储设置默认已是内置 MinIO，可直接上传照片
4. 前台地址 `http://你的IP:1841/`

---

## 常见问题

| 现象 | 原因 | 处理 |
|---|---|---|
| 密码正确但登录后又弹回登录页 | `BETTER_AUTH_URL` 没填或与地址栏不一致 | 填成与浏览器地址完全一致（含端口、无结尾斜杠），并清一次浏览器站点数据 |
| 登录接口返回 200，页面仍报 `An unexpected error occurred` | 通过 `http://内网IP` 访问，浏览器把该页面视为非安全上下文 | 升级到 `0.1.0-2026.12.06.3` 及以上（已修复）；临时可开 `chrome://flags/#unsafely-treat-insecure-origin-as-secure` |
| 打开前台 403「空间已被保留 / 该主机名被系统保留」 | 早期镜像把 `root` 空间当作保留空间，前台不放行 | 升级到 `0.1.0-2026.12.06.4` 及以上，IP 直连即可访问前台 |
| 日志出现 `Root account provisioned (root@local.host)` | `AFILMORY_ADMIN_EMAIL` 没传进容器，回落到默认邮箱 | 检查创建容器时的环境变量列表，重建容器 |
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
