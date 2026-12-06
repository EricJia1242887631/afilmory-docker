# 更新日志

本项目是 [Afilmory](https://github.com/Afilmory/afilmory) 的群晖 NAS 集成封装，把主程序、PostgreSQL、Redis、MinIO 打包成单个 Docker 镜像。

## 版本号规则

```
v{上游版本}-{发布日期}[.{当日序号}]
     │            │            └─ 同一天再次发布时追加，如 .2
     │            └─ 镜像发布日期
     └─ 取自上游 package.json 的 version 字段
```

示例：`v0.1.0-2026.12.06`

| Docker 标签 | 含义 |
|---|---|
| `latest` | 最新**稳定版**，只在打版本标签时更新 |
| `0.1.0-2026.12.06` | 精确版本，与 GitHub Release 对应 |
| `0.1.0` | 该上游基线的最新一版 |
| `edge` | 跟随 `main` 分支的最新代码，可能不稳定 |
| `sha-3a16b12` | 对应某次提交，用于精确追溯 |

---

## v0.1.0-2026.12.06

首个公开发布版本。

**上游基线**：`Afilmory/afilmory@3a16b12`（2026-12-06）

### 新增

- **all-in-one 单镜像**：Afilmory 主程序 + PostgreSQL 17 + Redis 8 + MinIO 打包在一个容器内，拉取即用
- **s6-overlay 进程管理**：四个服务按依赖顺序启动（数据库 → 缓存 → 对象存储 → 主程序），任一进程退出自动重启
- **单卷持久化**：所有数据集中在 `/data`，内含 `postgres/` `redis/` `minio/` `secret/` 四个子目录
- **免配置文件**：管理员账号通过 `AFILMORY_ADMIN_EMAIL` / `AFILMORY_ADMIN_PASSWORD` 环境变量预设，无需编辑 `config.json`
- **密钥自动生成**：`CONFIG_ENCRYPTION_KEY`、PostgreSQL 密码、MinIO 密码首次启动随机生成并持久化到 `/data/secret`，重启复用
- **单租户模式**：新增 `AFILMORY_SINGLE_TENANT`，IP 或裸域名直连时自动回落到 root 租户，无需配置子域名
- **内置照片存储**：默认使用镜像内的 MinIO，照片落在 NAS 本地；同时保留 S3 / OSS / COS / B2 / GitHub 等外部存储选项
- **双架构**：`linux/amd64` + `linux/arm64`，群晖 x86 与 ARM 机型均可直接拉取
- **冒烟测试工作流**：每次发布前自动验证健康检查、四进程存活、数据目录结构、管理员登录、重启后数据复用

### 修复

- **postgres 无法启动**：`/run` 为 tmpfs，容器每次启动都是空的；Alpine 版 postgres 的 unix socket 目录在编译期固定为 `/run/postgresql`，缺目录会导致 `FATAL: could not create lock file`，postgres 无限重启。修复方式是在启动脚本中预先创建该目录并授权
- **core 无法启动**：s6-overlay v3 执行 service 的 `run` 脚本时工作目录是服务的 servicedir，而非镜像的 `WORKDIR`，导致 `node ./dist/main.js` 被解析到 `/run/s6-rc:.../servicedirs/core/dist/main.js` 并报 `MODULE_NOT_FOUND`。修复方式是显式 `cd /app` 并改用绝对路径

### 已知限制

- **不支持 RAW 格式**：上游 `SUPPORTED_FORMATS` 白名单仅包含 jpg/jpeg/png/webp/avif/bmp/tiff/tif/heic/heif/hif，且解码依赖 `sharp`（libvips 不含 libraw）。RAW 文件会在扫描阶段被过滤掉。建议使用机内 RAW+JPEG 双拍，或先用 `exiftool -b -PreviewImage` 提取内嵌预览图
- **iOS App 不可自建**：官方 App 为 SaaS 多租户架构，本镜像仅提供 Web 端与后台管理
