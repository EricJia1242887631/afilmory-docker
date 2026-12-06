# Afilmory 群晖 NAS 部署指南（all-in-one 单镜像）

本镜像 `squarerootoft/afilmory` 将 Afilmory 相册所需的全部组件打包进**一个容器**，包括：

- Afilmory 主程序（相册前台 + 管理后台）
- PostgreSQL 数据库
- Redis 缓存
- MinIO 照片存储（照片默认保存在 NAS 本地）

**特点**：拉取即用，无需编辑 `config.json`，全程在群晖图形界面完成设置。

---

## 一、环境变量说明

| 环境变量 | 必填 | 说明 |
|---|---|---|
| `AFILMORY_ADMIN_EMAIL` | 是 | 管理员登录邮箱 |
| `AFILMORY_ADMIN_PASSWORD` | 是 | 管理员登录密码（至少 8 位） |
| `BETTER_AUTH_URL` | **是** | 你的实际访问地址，如 `http://192.168.1.3:1841`，**不要以 `/` 结尾** |
| `AFILMORY_ADMIN_USERNAME` | 否 | 管理员用户名，默认 `root` |
| `TZ` | 否 | 时区，建议 `Asia/Shanghai` |
| `AFILMORY_MINIO_BUCKET` | 否 | MinIO 存储桶名，默认 `photos` |

> 管理员账号只在**首次启动**时创建。之后修改环境变量不会覆盖已有账号，请务必在首次启动前填好邮箱和密码。
>
> **`BETTER_AUTH_URL` 务必填写**：通过 HTTP（非 HTTPS）访问时，如果不设置，登录成功后会话
> Cookie 会被标记为 Secure，浏览器不会保存，表现为“输对了账号密码却还是登录不上”。

---

## 二、部署步骤（Container Manager）

### 镜像标签怎么选

| 标签 | 含义 | 用在哪 |
|---|---|---|
| `latest` | 最新稳定版，只在发布新版本时更新 | **日常使用选这个** |
| `0.1.0-2026.12.06` | 精确版本，对应一个 [Release](https://github.com/EricJia1242887631/afilmory-docker/releases) | 想锁定版本、不随意变动 |

镜像只维护这两个标签，不会有 `edge`、`sha-xxxxxxx` 之类的临时标签干扰选择。

同一个镜像同时发布在 Docker Hub 和 GitHub Packages（`ghcr.io/ericjia1242887631/afilmory`），两者内容一致，拉不动其中一个时可换另一个。

### 方式一：注册表拉取（推荐）

1. 打开群晖 **Container Manager**，进入 **注册表**；
2. 搜索框输入 `squarerootoft/afilmory`，选中结果，点击 **下载**，标签选择 `latest`；
3. 下载完成后，进入 **映像**，选中该镜像，点击 **运行**；
4. 弹出向导，点击 **下一步**，配置如下：

**端口设置**

| 本地端口（可自定义） | 容器端口 |
|---|---|
| `1841`（或你喜欢的端口） | `1841` |

**存储空间设置**

| 群晖文件夹 | 挂载路径 |
|---|---|
| 自建一个文件夹，如 `docker/afilmory/data` | `/data` |

> `/data` 用于保存数据库、照片等全部数据，**请务必挂载**，否则容器重建后数据丢失。

**环境变量**

点击「新增」，添加：

| 名称 | 值 |
|---|---|
| `AFILMORY_ADMIN_EMAIL` | 你的邮箱，如 `admin@example.com` |
| `AFILMORY_ADMIN_PASSWORD` | 你的密码，至少 8 位 |
| `BETTER_AUTH_URL` | 你的实际访问地址，如 `http://192.168.1.3:1841` |
| `TZ` | `Asia/Shanghai` |

5. 点击 **完成**，容器开始启动。

### 方式二：docker-compose（项目）

在 Container Manager 的 **项目** 中新建项目，粘贴以下内容：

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
      - AFILMORY_ADMIN_EMAIL=admin@example.com
      - AFILMORY_ADMIN_PASSWORD=your-password-here
      - BETTER_AUTH_URL=http://192.168.1.3:1841  # 改成你的实际访问地址
      - TZ=Asia/Shanghai
    restart: unless-stopped
```

---

## 三、首次使用

1. 容器启动约 1-2 分钟（首次需初始化数据库）。
2. 浏览器打开管理后台：

   ```
   http://NAS的IP:1841/platform/login
   ```

3. 使用你设置的管理员邮箱和密码登录，登录后直接进入相册管理后台。
4. 在后台完成（后台界面为英文）：
   - **Settings → Site**：填写站点名称、主题色、头像等基本信息；
   - **Photos**：上传照片（照片会保存到内置 MinIO，即 NAS 本地 `/data/minio`）。
5. 相册前台地址：

   ```
   http://NAS的IP:1841/
   ```

---

## 四、照片存储说明

- **默认存储**：内置 MinIO，照片保存在挂载的 `/data/minio` 目录中，无需任何外部云服务。
- **外部存储**：如需使用阿里云 OSS / 腾讯云 COS / Backblaze B2 / GitHub，可在后台「存储」设置中自行添加，并切换为默认存储。

---

## 五、反向代理与 HTTPS（可选）

如需通过域名 + HTTPS 访问，使用群晖的「反向代理」将域名指向 `NAS_IP:1841` 即可。

Afilmory 会读取 `X-Forwarded-Host` 和 `X-Forwarded-Proto` 请求头来自动生成正确链接。若发现登录跳转或分享图片的地址不对，请在反向代理规则中确认这两个请求头已正确传递。

---

## 六、备份与升级

**备份**：直接备份群晖中挂载的 `/data` 文件夹（即 `docker/afilmory/data`）即可，包含全部数据库、照片和配置。

**升级**：

1. 在 Container Manager 的「映像」中重新下载 `latest` 标签（`latest` 只在发布新版本时更新，不会跟着开发分支变动）；
2. 停止并删除旧容器（**不要删除 `/data` 文件夹**）；
3. 用相同的端口、存储空间和环境变量重新运行新镜像。

数据会自动迁移保留。

> 想锁定版本可改用精确标签，如 `0.1.0-2026.12.06`，避免每次升级。完整版本列表见
> [Releases](https://github.com/EricJia1242887631/afilmory-docker/releases)。

---

## 七、常见问题

**Q1：打开页面提示无法访问？**
确认容器已启动且端口映射正确；首次启动需要初始化数据库并执行迁移，请等待 2-3 分钟。可通过容器日志观察进度，看到 `[core] Starting Afilmory...` 后即可访问。

**Q2：登录提示账号不存在或密码错误？**
管理员账号仅在首次启动时创建。若首次启动时未设置 `AFILMORY_ADMIN_EMAIL`/`AFILMORY_ADMIN_PASSWORD`，系统会使用默认账号并生成随机密码（可在容器日志中查看）。如需重新初始化，请删除 `/data` 文件夹后重建容器（会清空所有数据）。

> 请务必使用 `/platform/login` 登录，而不是 `/platform/root-login`（后者是平台多租户模式下的 root 子域入口，IP 直连时会被重定向）。

**Q2.5：账号密码都填对了，登录后却还是回到登录页（无法登录）？**
几乎都是因为没设置 `BETTER_AUTH_URL`。通过 HTTP 访问时，系统会把登录会话 Cookie 标记为
Secure，浏览器在 `http://` 下不会保存它，于是“登录成功但会话没留下”。解决：给容器新增环境变量
`BETTER_AUTH_URL`，值就是你浏览器地址栏里的地址（如 `http://192.168.1.3:1841`，不要带末尾 `/`），
然后重启容器。设置后日志里会打印 `[core] BETTER_AUTH_URL=...`。

**Q3：照片上传失败？**
检查 `/data` 文件夹是否有足够空间，且容器对该文件夹有写入权限。

**Q4：如何查看容器日志？**
Container Manager → 容器 → 选中 afilmory → 日志。

**Q5：忘记管理员密码了怎么办？**
无需删数据，可直接用容器内置的重置命令改密码。在 Container Manager 中打开该容器的「终端机」，执行：

```bash
export CONFIG_ENCRYPTION_KEY="$(cat /data/secret/config-encryption-key)"
export DATABASE_URL="postgresql://afilmory:$(cat /data/secret/pg-password)@127.0.0.1:5432/afilmory"
export REDIS_URL="redis://127.0.0.1:6379/0"
node /app/dist/main.js --reset-superadmin-password \
  --email you@example.com \
  --password 你的新密码（至少8位）
```

**Q6：想改管理员邮箱或密码？**
管理员账号只在首次启动时创建，之后修改环境变量不会覆盖已有账号。改邮箱/密码请用上面的 Q5 命令；或删除 `/data` 重新初始化（会清空全部数据）。

---

## 许可证

本项目基于 [Afilmory](https://github.com/Afilmory/afilmory)，遵循其 **Attribution Network License (ANL) v1.0**：
项目代码为 **AGPL-3.0-or-later**（含 UI 署名要求），库代码为 MIT。本仓库已完整公开源代码并保留原作者署名。
