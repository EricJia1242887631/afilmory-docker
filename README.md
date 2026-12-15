# Afilmory 群晖一键部署镜像（all-in-one）

> 面向群晖（Synology）NAS 的 [Afilmory](https://github.com/Afilmory/afilmory) 自托管封装：
> **拉取一个镜像 → 映射端口 → 打开浏览器跟着首次安装向导走**，即可拥有自己的照片相册。
> 全新部署**不需要填写任何环境变量**：管理员账号、站点名称、站点地址、时区都在安装向导里设置。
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

**你只需要：** 两个端口（`1841` 网页、`9000` 图片直读）+ 一个挂载目录 `/data`，其余全部在浏览器里完成。

---

## 镜像标签

只维护两个标签，页面上没有临时标签干扰：

| 标签 | 说明 | 适用场景 |
|---|---|---|
| `latest` | 最新**稳定版**，只在发布版本时更新 | 群晖日常使用 |
| `0.1.0-2026.12.15.13` | 精确版本，对应一个 GitHub Release | 需要锁定版本 |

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
3. 端口：本地 `1841` → 容器 `1841`；再添加一条 本地 `9000` → 容器 `9000`（图片直读，**不能省**）
4. 存储空间：任选一个群晖文件夹 → 挂载路径 `/data`
5. 环境变量：**全新部署无需填写任何环境变量**，直接下一步
6. 启动后打开 `http://NAS的IP:1841/`，会自动进入首次安装向导 `/platform/setup`：
   设置管理员邮箱/用户名/密码、站点名称、站点访问地址（默认已填当前地址）、站点时区；
   点击「创建并进入后台」后会**自动登录并进入后台**

### 方式二：项目（docker-compose）

把 [`docker-compose.allinone.yml`](./docker-compose.allinone.yml) 的内容粘贴到 Container Manager → **项目** 中直接启动即可（无需改任何环境变量）。

---

## 环境变量

**全新部署无需任何环境变量。** 管理员账号、站点访问地址、站点时区都在首次打开的安装向导
`/platform/setup` 中填写，之后可在后台「站点设置 → 基础信息」修改。

| 可选变量 | 默认值 | 说明 |
|---|---|---|
| `AFILMORY_MINIO_BUCKET` | `photos` | 内置 MinIO 的存储桶名 |
| `AFILMORY_MINIO_PUBLIC_ENDPOINT` | 自动按站点访问地址推导 | 浏览器访问图片用的地址。默认取「站点地址的主机名 + 9000」；9000 映射到其他端口、或通过 HTTPS 独立入口访问图片时需要显式设置，如 `http://192.168.1.3:9001` |
| `AFILMORY_MINIO_PUBLIC_PORT` | `9000` | 自动推导图片地址时使用的端口（未显式设置 `AFILMORY_MINIO_PUBLIC_ENDPOINT` 时生效） |
| `AFILMORY_TRUSTED_ORIGINS` | 无 | 还需从其他地址访问时填写，逗号分隔；通常不需要 |

> **从旧版升级**：旧环境变量 `BETTER_AUTH_URL`（站点地址）与 `TZ`（时区）会在首次启动时自动迁移到站点设置；
> 如果数据库里已有对应设置则不会覆盖。`AFILMORY_ADMIN_EMAIL` / `AFILMORY_ADMIN_PASSWORD` /
> `AFILMORY_ADMIN_USERNAME` 已废弃并被忽略（已有账号不受影响，新库请走安装向导）。
>
> **忘记管理员密码**：无需删数据，容器内执行
> `docker exec -it afilmory afilmory-reset-superadmin`（默认重置第一个 superadmin，输出随机新密码；
> 也可加 `--email you@example.com` 指定账号、加 `--password 新密码` 自定义密码）。重置后旧会话会全部失效。

---

## 端口与路径映射

### 端口

| 宿主机端口 | 容器端口 | 必填 | 说明 |
|---|---|---|---|
| `1841` | `1841` | **是** | 网页与 API。左侧可改成任意空闲端口（如 `8080:1841`），右侧 `1841` 不可改 |
| `9000` | `9000` | **是** | MinIO 图片直读。浏览器直接从这里加载缩略图、原图与直方图，不映射会导致图片全部裂开、缩略图 404。左侧被占用时改成如 `9001:9000`，并设置 `AFILMORY_MINIO_PUBLIC_ENDPOINT=http://NAS的IP:9001` |

容器内的 `5432`（PostgreSQL）、`6379`（Redis）**不需要**映射，仅容器内部通信；`9000`（MinIO）需要映射，因为浏览器要直接读取图片对象。

### 目录映射

| 宿主机路径（示例） | 容器路径 | 必填 | 说明 |
|---|---|---|---|
| `/volume1/docker/Afilmory/data` | `/data` | **是** | 全部持久化数据。不挂载则容器重启后数据全丢 |

`/data` 内部结构：

| 子目录 | 内容 | 能否删除 |
|---|---|---|
| `postgres/` | 数据库：站点配置、管理员账号、照片元数据 | 删了等于清空站点 |
| `minio/` | 照片原图与缩略图（默认本地存储） | 删了照片丢失 |
| `redis/` | 缓存与任务队列 | 可删，重启重建 |
| `secret/` | 自动生成的加密密钥与数据库密码 | **切勿删除**，删了已保存的第三方存储密钥无法解密 |

> 升级镜像时只删容器、保留这个目录，数据与账号全部保留。

---

## 数据与备份

- 全部数据都在挂载的 `/data` 目录，直接备份该文件夹即可。
- 升级镜像：重新下载 `latest` → 停止并删除旧容器（**保留 `/data`**）→ 用相同配置重新运行。
- 加密密钥在首次启动时自动生成并保存于 `/data/secret`，请勿删除，否则已保存的第三方存储密钥将无法解密。
- 忘记管理员密码：`docker exec -it afilmory afilmory-reset-superadmin`（见上方环境变量说明）。

---

## 照片存储

- **默认**：内置 MinIO，照片保存在 `/data/minio`，完全本地化，不依赖任何云服务。
- **可选**：登录后台后，可在「存储」中添加阿里云 OSS / 腾讯云 COS / Backblaze B2 / GitHub 等外部存储，并切换为默认。

---

## 家人账号（邀请制）

不需要把密码告诉任何人：**你生成链接，对方自己设密码**。

1. 后台 → 设置 → **成员** → 「邀请成员」
2. 填对方邮箱、选角色（成员 / 管理员）→ 生成链接
3. 复制链接发过去（微信、短信都可以）
4. 对方打开 → 设置密码 → **自动登录并直接进入相册前台**

| 角色 | 能做什么 |
|---|---|
| **所有者** | 一切（含站点设置、存储、计费） |
| **管理员** | 进入后台、邀请/移除成员、管理照片 |
| **成员** | 只浏览相册、评论；进不了后台 |

- 链接 **7 天有效、只能用一次**；重新生成会让旧链接立即失效
- 对方邮箱若已有账号，**不会改动原密码**，页面会引导他用原密码登录
- 移除成员会同时踢掉他的在线会话，旧 cookie 立刻失效
- 所有者转让暂无界面入口（避免误操作），需要时可联系维护者改库

---

## 常见故障速查

| 现象 | 原因 | 处理 |
|---|---|---|
| 全新安装打开首页直接跳到 `/platform/setup` | 还没有任何账号，属于正常的首次安装流程 | 按向导创建管理员即可；完成后不会再出现 |
| 登录后图片地址不对 / 分享链接用旧地址 | 后台「站点设置 → 基础信息」里的站点访问地址与当前访问地址不一致 | 改成浏览器实际访问的地址（协议 + IP/域名 + 端口，无结尾斜杠），保存后自动同步 MinIO 图片域名 |
| 忘记管理员密码 | — | 容器内执行 `docker exec -it afilmory afilmory-reset-superadmin`（可加 `--email` / `--password`） |
| 修改时区后数据库时间仍旧 | 旧版没有站点时区设置，或未保存 | 在安装向导 / 后台「站点设置 → 基础信息 → 站点时区」切换并保存，会同时应用到服务进程与 PostgreSQL |
| 登录接口 200，页面仍报 `An unexpected error occurred` | `http://内网IP` 属非安全上下文，旧版前端调用 `crypto.randomUUID()` 抛异常 | 升级到 `0.1.0-2026.12.06.3` 及以上；临时可在 `chrome://flags/#unsafely-treat-insecure-origin-as-secure` 里把该地址标记为安全 |
| 前台 403「空间已被保留 / 该主机名被系统保留」 | 旧版把 `root` 空间当作保留空间，前台不放行 | 升级到 `0.1.0-2026.12.06.4` 及以上，IP 直连即可访问前台 |
| 日志反复 `Invalid password` | 密码不匹配：首尾空格被 `trim()` 去掉，或中文输入法打出全角 `（）` | 用半角 `()` 重新输入，或改成纯字母数字密码 |
| 重启后照片、账号全没了 | 没有挂载 `/data`，或映射路径写错 | 确认 `<宿主机目录>:/data` |
| 下载了 `latest` 但功能没变 | 只重启容器，没有替换镜像 | 删容器重建（保留 `/data`） |
| 站点图标上传成功，但「图片地址」显示 `false`、前台图标没了 | .10 的输入框取值 bug，把任何地址都写成了布尔值 | 升级到 `0.1.0-2026.12.06.10.1` 及以上，重新上传一次并保存 |
| 换了图标，标签页还是旧图 | 浏览器把 favicon 缓存得极狠，与服务器无关 | `Ctrl/Cmd + Shift + R` 强刷，或关掉该标签页重开；手机主屏图标需要先删除再重新「添加到主屏幕」 |
| 保存到书签的图标是默认相机 | 书签抓取时间早于图标上传 | 删掉书签重新收藏（`favicon.ico` 自 .11 起随图标一起生成） |
| 打开邀请链接却看到登录页 | 旧的 `.11` 镜像还没有首登页路由 | 升级到 `0.1.0-2026.12.06.11.2` 及以上 |
| 安装向导打不开 / 所有 API 返回 503「站点尚未完成初始化」 | 这是未初始化阶段的保护闸门 | 直接打开 `/platform/setup` 创建管理员；若已初始化仍报 503，请检查日志与数据库连接 |
| 邀请链接提示「已过期」 | 超过 7 天，或管理员重新生成过链接（旧链接立即失效） | 在「成员」页重新生成一条 |
| 家人登录后被丢到「无权限」页 | 他是**成员**角色，成员只能看相册前台 | 需要管理后台的话，在成员页把他改成**管理员** |

---

## 文档

- [群晖部署详细指南](./docs/deploy-synology.zh-CN.md)
- [上游项目文档](./docs/upstream-README.md)
- [Docker Hub 页面描述（源文件）](./README.dockerhub.md)
- [更新日志](./CHANGELOG.md)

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
2. **零环境变量部署**：首次启动打开 `/platform/setup` 在界面中创建首个管理员，同时设置站点名称、站点访问地址与时区并自动登录；未初始化前其余 API（含自助注册）全部返回 503，防止抢注。`AFILMORY_ADMIN_*` 已废弃，旧版 `BETTER_AUTH_URL` / `TZ` 自动迁移
3. 首次启动自动注册内置 MinIO 为默认存储源
4. 新增 `AFILMORY_SINGLE_TENANT` 单租户模式：通过 IP / 裸域名访问时自动落到 root 租户，无需配置域名
5. 超管登录后直接进入相册管理后台（而非平台控制台）
6. 新增「站点图标」上传（`/platform/settings/site`），服务端用 sharp 生成 16/32/48/180/192/512
   与 maskable-512 全套尺寸，同时接管浏览器 favicon 与 PWA manifest
7. 修复登录入口：前台页头/评论区的登录下拉补上「使用邮箱密码登录」，`/platform/login`
   不再因三级域名隐藏密码表单，后台「返回相册」改用原生跳转
8. 新增「邀请制账号」：`/platform/settings/members` 生成一次性邀请链接，对方在
   `/platform/invite/<token>` 自行设置密码；含 `workspace_invitation` 表（迁移 0030）
9. 修复 `admin` / `member` 角色进入后台被 `/api/billing/*` 的 403 弹到 `/no-access`
10. 修复全新安装卡在迁移 0016（同事务内使用刚新增的枚举值）
11. 新增站点时区设置（`site.timezone`）：后台与安装向导可切换，保存后同步 Node 进程与 PostgreSQL（`ALTER SYSTEM` 持久化）
12. 新增忘记密码重置命令 `afilmory-reset-superadmin`（容器内可直接执行，支持 `--email` / `--password`）

---

## 许可证与署名

本项目基于 [Afilmory](https://github.com/Afilmory/afilmory)，遵循其 **Attribution Network License (ANL) v1.0**：

- 项目代码（应用/服务）采用 **AGPL-3.0-or-later**，并附带 GPLv3 §7 允许的 **UI 署名要求**；
- 可复用库代码采用 **MIT**。

因此本仓库**完整公开源代码**，并保留 Afilmory 的品牌与署名。若你基于本镜像对外提供服务，请同样遵守 AGPL-3.0 的源码提供义务。
