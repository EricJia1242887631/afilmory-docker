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

只有推送 `v*` 标签才会构建并发布，日常提交不产生临时标签。

---

## v0.1.0-2026.12.16.14

**品牌与界面统一**：默认 Logo 统一为作者指定头像，站点图标保存后同时作用于前台、后台与超管；
页面标题与语言、登录点击框、设置页与全系统卡片（box）样式统一；后台与超管文案补齐本地化，无缺键。
**无数据结构变更，可直接升级。**

### 默认 Logo 与全系统 Favicon

- 前台左上角默认图标使用 `<img class="size-7 rounded-lg object-contain lg:size-8" alt="相册" src="https://cdn.jsdelivr.net/gh/Innei/static@master/avatar.png">`；
  加载失败按「自定义 Logo → 作者头像 → 默认头像」逐级回退，全部失败显示占位
- 后端默认配置、前台 `site.config.ts`、后台品牌组件与设置页图标字段统一默认值；首次安装向导（setup）完成即为默认头像，无需再保存
- 站点图标保存后同时更新前台、`/platform` 后台与 `/platform/superadmin/settings` 的 favicon、apple-touch-icon、manifest 与 PWA meta，无需刷新即时生效
- 修复后台静态资源路径被误改写为 `/platform/site-assets/...` 导致图标 404；`tenant-missing/restricted/suspended` 独立入口同步品牌图标与标题

### 标题与语言统一

- 后台、超管与前台统一为「当前界面语言的路由标题 · 站点标题」，`<html lang>` 跟随界面语言
- 后台/超管日期格式不再写死 `zh-CN`，按当前语言输出
- 修复 Lucide 1.x 移除品牌图标（github/twitter/progress）导致控制台报错

### 登录点击框与设置页合并

- 前台登录/用户菜单触发框与后台、超管 `UserMenu` 统一为 `h-8 rounded-lg px-2`，登录与已登录状态形态一致并统一下拉箭头
- `/platform/settings/user` 与 `/platform/settings/account` 合并为「账号与资料」：公开资料、修改密码、第三方账号绑定在同一页面；旧地址自动重定向

### 全系统 Box 样式统一

- 以 `/platform/settings/members` 为基准：外层卡片 `border-fill-tertiary/40 bg-background-tertiary rounded-xl border`，
  内部子卡片 / 提示 / 表格容器 `border-fill-tertiary/30 bg-background rounded-lg border`
- 覆盖后台概览、图库、评论、分析、站点设置、域名、成员、数据管理、同步面板、存储服务商、弹窗、错误页，
  以及超管设置、套餐、租户、用户、审计等页面

### i18n 缺键清理

- 语言包扩充至 1488 个键，中英文键集合完全一致并排序；静态扫描后台 768 处引用零缺键，实测 18 个路由中英文无原始 key 泄漏
- 上传流程、图库操作与删除确认、错误边界、租户状态页、超管面板文案全部本地化

## v0.1.0-2026.12.15.13

**小屏 UI 适配 + 站点配置实时生效**：针对 iPhone SE3（375×667）修复左右溢出、底部滑不到底、
设置与上传弹窗高度挤压三类问题；站点链接 / 首页标题 / 站点描述默认不再是空值，后台修改后前台立即生效。
**无数据结构变更，可直接升级。**

### 移动端布局（375×667 / iPhone SE3）

- **修复左右宽度溢出**
  - 全局 ScrollArea 视口内的 `display: table` 包裹层改为块级布局，宽表格 / 固定宽度控件不再撑破整页
  - 登录、无权限、租户缺失、root 登录、邀请首登、安装向导、注册向导等固定宽度页面改为 `w-full max-w-*` 响应式
  - 后台顶部导航：移动端标签页独占第二行并可横向滚动，品牌名与右侧操作不再挤压 / 裁切；超管用户名在小屏隐藏
  - `MainPageLayout` 头部操作按钮由绝对定位改为正常文档流，不再遮挡页面标题或溢出视口
  - 超管用户 / 租户页的负边距仅在桌面端生效；筛选下拉、搜索框、成员邀请输入框在小屏换行铺满
  - 照片库选择操作栏与排序按钮改为正常文档流，不再与页面标签重叠或溢出到视口外
- **修复底部滑动不全**
  - 主布局与超管布局由 `h-screen` 改为 `h-dvh`，内容区补齐 `min-h-0`，底部增加 `env(safe-area-inset-bottom)` 安全区留白
  - 全站滚动容器高度约束修正，长页面（站点设置、套餐管理等）可稳定滑到底部
- **修复设置 / 上传界面高度挤压**
  - ScrollArea 根节点改为纵向弹性布局，弹窗内部滚动区域真正生效
  - 上传确认弹窗：`max-h` 改用 `dvh` 并限制在视口内，标题与底部按钮固定，中间文件列表 / 标签区独立滚动；
    列表不再固定 240px 高度，上传 / 处理 / 完成 / 失败步骤统一为弹性滚动布局
  - 存储服务商编辑 / 新增弹窗：清理重复的弹窗配置，高度约束为 `100dvh - 1rem`，表单区内部滚动、底部按钮固定，
    移动端内边距收窄；托管存储套餐弹窗、EXIF 详情、清理弹窗、租户详情、标签编辑、升级提示等弹窗统一适配
  - 数据分析图表保留横向滚动，页面本身不再溢出

### 站点配置默认值与实时读取

- 后台「站点设置 → 基础信息」对尚未写入数据库的字段回填**实际生效的默认值**：站点名称、首页标题、
  站点描述、站点 URL（缺失时使用当前访问地址兜底）、站点时区、主题色，打开设置栏不再是空输入框
- 首次安装向导初始化时一并写入站点描述与默认主题色；默认站点描述不再显示 `Default Site`，
  改为可读的 `A modern photo gallery website.`
- 保存站点名称 / 站点描述 / 站点 URL / 主题色后，前台首页与照片页的 `<title>`、`meta description`、
  启动屏文案、运行时 `window.__SITE_CONFIG__`、OG 分享信息与 Feed 立即使用最新值，无需重启
- 修复 IP / HTTP 直连部署时 OG `og:url` / `og:image` 误用 `https://` 的问题，按实际请求协议生成

## v0.1.0-2026.12.15.12

**零环境变量全新部署**：移除通过环境变量预置管理员的做法，改为首次打开浏览器在安装向导
`/platform/setup` 里创建管理员，同时设置站点名称、站点访问地址与时区，创建成功后自动登录后台。
**无数据结构变更，可直接升级；旧环境变量会自动迁移。**

### 新增：首次安装向导（`/platform/setup`）

- 全新安装第一次访问 `/`（或任意后台页面）会自动进入安装向导；填写管理员邮箱、用户名、密码、
  站点名称、站点访问地址（默认当前浏览器地址）、站点时区即可完成初始化，**自动登录并进入后台**
- **先到先得，防止抢注**：还没有任何账号时，安装向导与健康检查之外的所有 `/api/*` 请求
  统一返回 503（包括默认开放的自助注册 `/api/auth/sign-up/email`）；前台首页与照片页也会
  302 到安装向导。避免管理员还没创建就被别人注册账号占据站点
- **并发安全**：初始化在事务内使用 PostgreSQL advisory lock 串行化并再次检查用户表，
  同一时刻多个提交只有一个成功，其余返回 409
- 已有用户的旧库启动时自动视为已完成初始化，向导永久关闭；向导提交后重复访问返回 409

### 新增：零环境变量与站点运行时设置

- **废除 `AFILMORY_ADMIN_EMAIL` / `AFILMORY_ADMIN_PASSWORD` / `AFILMORY_ADMIN_USERNAME`**：
  删除启动时自动建号逻辑，检测到这些变量时只在日志打印废弃提示，不会再创建账号
- **`BETTER_AUTH_URL` 降级为旧版兼容变量**：better-auth 的 `baseURL` 与信任来源
  改为按当前请求的协议 + Host（支持 `X-Forwarded-Host`/`X-Forwarded-Proto`）动态生成，
  HTTP 直连时 Cookie 不再被误标为 Secure，HTTPS 反代下仍保持 `__Secure-` 前缀与 Secure；
  旧部署首次启动时把 `BETTER_AUTH_URL` 自动迁移到 `site.url`（已有值不覆盖）
- **`TZ` 降级为旧版兼容变量**：新增站点设置 `site.timezone`，启动时把旧 `TZ` 迁移到数据库
  （已有值不覆盖）；保存时同时更新 Node 进程时区并执行
  `ALTER SYSTEM SET timezone` + `pg_reload_conf()`，PostgreSQL 与容器重启后仍保持
- 后台「站点设置 → 基础信息」新增**站点时区**下拉（22 个常用 IANA 时区，服务端校验非法值返回 400），
  「站点访问地址」复用 `site.url` 且与安装向导共用同一套设置
- **MinIO 图片对外地址**改为按站点地址推导（也可用 `AFILMORY_MINIO_PUBLIC_ENDPOINT` 显式覆盖），
  站点地址在后台修改后自动同步内置存储提供者的自定义域名，无需重启

### 新增：忘记管理员密码命令行救援

- 容器内新增命令 `afilmory-reset-superadmin`：
  - `afilmory-reset-superadmin` 重置第一个 superadmin 并打印随机新密码
  - `--email you@example.com` 指定账号；`--password 新密码` 自定义密码（至少 8 位）
- 重置后立即撤销该账号的全部旧会话；不再依赖 `DEFAULT_SUPERADMIN_EMAIL` 环境变量
- 邮箱找回密码需要邮件服务，当前版本暂未启用，后续补充

### 其他修复

- 设置接口校验失败（如非法时区）之前会返回 500，现在统一返回 400 + 中文错误提示
- 修复站点设置保存时 `ALTER SYSTEM` 被卷入请求事务导致事务中止、整批保存失败的问题
- 启动日志不再输出默认账号密码，改为提示打开 `/platform/setup` 创建管理员
- 未知时区 / 非 http(s) 站点地址在向导提交前即由前后端分别校验

---
---

## v0.1.0-2026.12.06.11.2

邀请制账号：管理员生成一次性链接，家人/朋友打开后自己设密码，密码全程不经手。**含数据结构变更（新增一张表），启动时自动迁移。**

> 上一版 `.11` 是站点图标，这一版按原定开发计划补齐「邀请制账号 + 首登页」。

### 新增：成员与邀请

- **成员管理页** `/platform/settings/members`：成员列表（头像 / 昵称 / 邮箱 / 角色 / 加入时间）、
  角色调整、移除成员，以及待接受邀请列表（可撤销）
- **邀请链接**：填邮箱 + 选角色 → 生成 `…/platform/invite/<token>` 一次性链接，
  复制发给对方即可。链接 **7 天有效、只能用一次**；重新生成会让旧链接立即失效
- **首登页** `/platform/invite/<token>`：显示站点名、邀请人、被邀请邮箱（锁定不可改），
  对方设置密码后**直接登录并进入相册前台**，不需要再多登一次
- 邮箱已有账号时**不会覆盖原密码**：页面提示「用原密码登录」，接受后跳到登录页并预填邮箱
- 移除成员时**同时踢掉其在线会话**，避免旧 cookie 继续可用

### 安全与边界

- 数据库只存 token 的 `sha256`，即使库被拖走也无法直接使用链接
- 邀请链接跳过注册闸门：即使 `allowRegistration=false` 或注册名额已满，被邀请人依然能加入
  （这是刻意的——邀请本身就是管理员的显式授权）
- 不能邀请自己、不能邀请已是成员的人、不能修改/移除空间所有者
- 同租户同邮箱只允许一条待接受邀请（部分唯一索引保证），并发点同一个链接只有一个能成功

### 修复

- **admin / member 无法进入后台**：顶部栏与存储检查会请求 `/api/billing/*`，而计费接口
  只对 owner 开放，403 会被当成「无权限」直接弹到 `/no-access`。现在只在有权限时才请求
- **全新安装会卡在 0016 迁移**：`0013` 在同一事务里 `ADD VALUE 'pending'`，紧接着 `0016`
  直接使用该枚举值，PostgreSQL 报 `unsafe use of new enum value`。改为先转 text 再转回，
  已升级过的库不受影响
- `/invite/:token` 加入公开路由（前缀匹配），否则未登录访客会被守卫弹回登录页，链接永远打不开

### 说明

- 角色含义：**所有者**可管理一切；**管理员**可邀请/移除成员并进入后台；**成员**只能浏览相册与评论。
  所有者转让暂未提供界面入口（需改数据库），这是为避免误操作刻意保留的限制
- 首次部署或换域名后，邀请链接里的地址取自**当前浏览器正在访问的地址**，不需要额外配置

---

## v0.1.0-2026.12.06.11

把站点图标接入完整的一套消费场景（标签页 / 书签 / iOS 主屏 / PWA / Windows 磁贴），并让「默认图标」直接可见、可预览。**无数据结构变更，可直接升级。**

### 改进

- **未设置图标时输入框直接显示默认地址**：以前是一段空白，用户看不出「现在到底用的哪张图」。
  现在把「作者资料」里的头像地址回填到输入框并实时预览，右侧标注「来自作者资料」。
  这段地址只是展示，**不会写入配置**——所以作者换头像后站点图标会自动跟随，不会变成旧图快照
- 点「恢复默认图标」后输入框回到默认地址（而不是留一个空框），语义从「删掉」变成「用回默认」
- 字段下方写明这套图标会用在哪些地方，以及保存后自动生成哪些尺寸

### 新增能力

- **favicon.ico**：上传图标时一并生成 16/32/48 三档的 ICO 容器，覆盖只认 `/favicon.ico` 的
  老客户端（Windows 收藏夹、旧抓取器、部分 RSS 阅读器）
- **PWA manifest 改为固定地址** `/site-assets/site.webmanifest`，内容随配置实时生成：
  `id` / `scope` / `display_override` / `orientation` 齐全，图标给出 192、512 与
  `maskable` 三档；手填外链时退化为 `sizes: "any"`，仍然可以「安装到主屏」
- **主题色注入**：`theme-color`（Android Chrome 地址栏、PWA 状态栏）与
  `msapplication-TileColor` / `msapplication-TileImage`（Windows「固定到开始屏幕」）跟随品牌主题色
- 图标注入逻辑抽成共享模块，**后台 `/platform` 的标签页与书签也使用站点图标**，
  不再是默认的 Afilmory 图标
- 旧版本已生成的图标目录没有 `favicon.ico`：首次被请求时用现成的 16/32/48 现场合成并落盘，
  不需要重新上传

### 说明

- 浏览器对 favicon 的缓存非常顽固，换图后强刷（`Ctrl/Cmd + Shift + R`）仍然是最省事的办法；
  Chrome 有时要关闭该标签页重开才更新

---

## v0.1.0-2026.12.06.10.1

修复 .10 里「上传图标成功但地址变成 `false`」的回归，并把「默认图标（作者头像）」显式显示在设置界面。**无数据结构变更，可直接升级。**

### 修复

- **上传后图片地址变成 `false`**：.10 为对齐代码风格，把
  `value == null ? (isSwitch ? false : '') : value` 改写成 `value ?? isSwitch ? false : ''`。
  由于 `??` 的优先级高于三元运算符，实际语义变成 `(value ?? isSwitch) ? false : ''`——
  任何非空字符串都会被替换成布尔值 `false`。表现为上传成功、缩略图为空、输入框里写着 `false`，
  保存后前台图标与 favicon 全部失效
- **历史脏数据兜底**：`site.logoUrl` 在读取侧统一走 `normalizeSiteLogoUrl()`，只有
  「站内相对路径 / http(s) / 协议相对」三类算有效，`false` 之类的值按「未配置」处理，
  不再注入 `href="false"` 的 favicon
- **保存侧校验**改用同一套规则：`ftp:`、`javascript:`、`file:`、`data:` 等协议直接拒绝，
  避免存进配置却用不出来
- 前台左上角图标加载失败时回落到作者头像（之前直接掉到相机占位）

### 改进

- 设置界面在未上传图标时，直接显示**当前生效的默认图标**（作者头像），右上角打「默认」角标，
  并给出「去作者资料更换」的直达链接
- 已设置自定义图标时，按钮改为「恢复默认图标」，点击后清空地址、预览立刻回落作者头像
- 手填地址不是有效 URL 时输入框标红并说明原因，同时提供「清除无效地址」按钮（用于清理残留脏值）

### 升级提示

若在 .10 上点过「保存更改」，配置里可能已经写入 `false`。升级后打开 `/platform/settings/site`
会显示为「未设置 + 默认头像」，重新上传一次并保存即可，不需要手工改数据库。

---

## v0.1.0-2026.12.06.10

新增「站点图标」管理，并修掉后台「返回相册」点了没反应的死循环。**无数据结构变更，可直接升级。**

### 新增

- **站点设置 → 基础信息 → 站点图标**：支持上传（PNG/JPEG/WebP/AVIF，≤4 MB）或手填外链
- 上传后服务端用 sharp 自动生成全套尺寸：`16 / 32 / 48 / 180 / 192 / 512` 与 `maskable-512`
  - `180` 为 iOS 主屏图标，已压平底色（iOS 会把透明区域渲染成黑色）
  - `maskable-512` 内容收进中间 80%，避免被 Android 系统裁切
- 图标同时接管浏览器标签页 favicon 与 PWA manifest，manifest 随站点名称、主题色动态生成
- 相册页左上角改用站点图标，未配置时回落到作者头像，加载失败再回落占位图标

### 修复

- **后台「返回相册」无效**：`/platform/login` 与超管菜单里的入口用的是 react-router 的 `<Link to="/">`，
  在 basename `/platform` 下会被解析成 `/platform/`（仍在 SPA 内），随即被未登录守卫拦回登录页。
  改为原生 `<a href="/">` 触发整页导航
- **改了图标但浏览器不变**：原 `injectFaviconLinks()` 只在「rel 与 href 完全一致」时跳过，而构建产物
  `index.html` 自带默认 favicon，导致自定义图标被追加为第二条 link、浏览器仍取第一条。
  改为先移除同族 `link` 再注入，并从首页渲染路径补齐调用
- 外链图标加载失败时显示占位与提示，不会出现空白方块

### 升级提示

上传图标后需点右上角「保存更改」才会写入配置；保存后请 **Ctrl+Shift+R** 强刷，
favicon 的浏览器缓存极其顽固，部分浏览器需关闭标签页重新打开。

---

## v0.1.0-2026.12.06.9

修复「退出登录后无处可登」「密码改不了」「评论时间显示成『几秒钟后』」三组体验缺陷。**不涉及数据结构变更，可直接升级。**

### 修复

- **前台登录只有第三方、下拉框空白**：相册页右上角与评论区底部的登录入口由 `PageHeaderRight.tsx` / `SignInPanel.tsx` 渲染，两处都只调用 `signInSocial`，未配置 OAuth 时 `providers` 是空数组，`map` 出 0 项，于是下拉框里只剩「选择登录方式」一行标题。现在两处都追加「使用邮箱密码登录」，整页跳转到后台登录页；`providers` 为空时还会显示「未配置第三方登录」而不是留白
- **登录页隐藏邮箱表单**：`/platform/login` 原判断 `showEmailLogin = !getTenantSlugFromHost(hostname)`，任何三级域名（包括群晖 DDNS）都会把密码表单藏起来，只剩第三方按钮。改为邮箱密码表单**始终渲染**，SSO 作为附加选项；页面文案接入 i18n
- **登录后不回原页面**：前台跳转登录时带上 `?redirect=<当前路径>`，登录成功后整页跳回。只接受以 `/` 开头的站内相对路径，`//host` 与含反斜杠的写法一律拒绝，避免变成开放重定向
- **`/platform/root-login` 在 IP 部署下死循环**：原逻辑无条件把 `192.168.1.3` 之类的主机名截成 `1.3`，拼出 `http://root.1.3:1841/root-login` 并 `location.replace` 过去，DNS 解析失败直接白屏。现在先判断「当前地址是否真的存在 root 子域」（IP / 裸域名一律判定为否），不成立时**就地渲染表单**；仍保留跳转分支，但增加了「在当前地址继续登录」逃生按钮（写入 `?inline=1`）
- **改密码页缺失**：`/platform/settings/account` 此前只有第三方绑定面板，全站搜不到 `changePassword`。新增「修改密码」面板，直接调用 better-auth 的 `/api/auth/change-password`（无需新增后端接口），含当前密码校验、新密码至少 8 位、二次确认、以及「退出其它设备」开关
- **评论时间显示成「2 秒后」**：`formatRelativeTime` 用 `Date.now() - 服务器时间` 得到微秒级负数时，`Intl.RelativeTimeFormat` 会老实输出「in 2 seconds」。服务端与访客时钟差 1–3 秒是常态（NTP 同步间隔 + 请求往返），现在一分钟以内的偏差统一显示「刚刚 / just now」
- **登录错误提示本地化**：401 / 403 / 429 等分支改为 i18n 文案；403 会额外提示「常见原因是当前访问地址与 BETTER_AUTH_URL 不一致」，这条以前只会显示 `Access denied`，几乎无法自行定位

### 升级

```text
1. 在群晖 Docker 中重新下载 squarerootoft/afilmory:latest
2. 停止并删除旧容器（保留 /data 卷）
3. 按原端口、卷、环境变量重建
4. 浏览器 Ctrl+Shift+R 强刷，避免旧的前端 bundle 缓存
```

本次不含数据库迁移，`/data` 无需备份也能回滚到 `.8`。

---

## v0.1.0-2026.12.06.8

修复上传照片后缩略图、原图、直方图全部加载失败，以及中文文件名变成乱码。

### 根因

浏览器拿到的照片地址是 `http://127.0.0.1:9000/photos/xxx.jpg`。`127.0.0.1` 指向用户自己的电脑，而不是 NAS，因此必然连接失败。这是四个问题叠加的结果：

1. MinIO 只监听 `127.0.0.1:9000`，即使做了端口映射，外部也连不上；
2. compose 只映射了 `1841`，`9000` 没有暴露到宿主机；
3. 存储配置里只有内部 `endpoint`，它同时被用来拼接照片公网 URL，导致内部地址泄漏到浏览器；
4. MinIO 桶默认私有，直接 GET 会返回 403。

### 修复

- **MinIO 监听地址改为 `0.0.0.0:9000`**，管理控制台仍保留在回环地址，不对外暴露
- **新增对外访问地址推导**：按 `BETTER_AUTH_URL` 的主机名 + `9000` 生成 `AFILMORY_MINIO_PUBLIC_ENDPOINT`，写入存储配置的 `customDomain`
- **自动修正历史照片**：启动时把 `photo_asset.manifest` 中残留的 `http://127.0.0.1:9000` 一次性替换为对外地址，已上传的照片无需重新上传
- **桶策略改为匿名可读**（只读，不含写入/删除），避免缩略图请求 403
- **中文文件名乱码**：busboy 默认按 latin1 解析 `Content-Disposition` 的 filename，中文被逐字节误解，存成 `æ¨å»ºèé` 之类的对象名。改为 `defParamCharset: 'utf8'`
- compose 增加 `9000:9000` 端口映射，镜像 `EXPOSE 1841 9000`

### 升级（必须删容器重建）

```yaml
ports:
  - "1841:1841"
  - "9000:9000"
```

1. 重新下载 `latest`
2. **删除旧容器**（保留 `/data`）——仅重启不会应用新的端口映射
3. 用原环境变量重建

若群晖上 `9000` 已被占用，改为 `"9001:9000"` 并设置：

```
AFILMORY_MINIO_PUBLIC_ENDPOINT=http://你的NAS的IP:9001
```

---

## v0.1.0-2026.12.06.7

修复超管账号被永久锁在「系统设置」页、无法进入相册后台的问题。

### 修复

- **超管被锁死在 `/platform/superadmin/settings`**
  前端登录守卫沿用上游 SaaS 语义：只要账号 `role === 'superadmin'`，任何不在 `/superadmin` 下的路径都会被 `replace` 回设置页。
  自托管单租户部署里，root 同时是唯一相册空间的 owner，于是「概览 / 照片 / 分析 / 设置」全部无法停留，点一下就弹回。
  现在改为：超管若自身拥有可管理的空间（active 的 admin/owner 成员关系），允许自由进出相册后台；只有当超管不属于任何空间时，才保持原来的锁死行为。

- **补充双向入口**
  相册后台右上角账号菜单新增「平台管理」，超管后台右上角新增「相册后台」，不再需要手输 URL 切换。

### 升级

重新下载 `latest` → 删除旧容器（保留 `/data`）→ 按原端口/卷/环境变量重建。

---

## v0.1.0-2026.12.06.6

修复管理后台「用户管理」页 500 —— 打开就提示“无法加载平台用户，请检查核心服务后重试”。

### 修复

- **`GET /api/super-admin/users` 报 42702 `column reference "id" is ambiguous`**：用户列表的相关子查询里用了裸列名 `"id"`。drizzle 在 select 列表里会把外层列渲染成不带表名的 `"id"`，而子查询内部 `tenant_membership`、`apns_device` 也有 `id` 列，PostgreSQL 无法判断指向哪张表，直接报错；紧随其后的 `select count(*) from "auth_user"` 因为同一连接的事务已被中断，继续报 `current transaction is aborted`
- 修复方式：为外层用户主键构造全限定引用 `"auth_user"."id"`，替换 14 处子查询引用（列表统计、移动端活跃时间、App 版本、商业状态筛选）

### 影响范围

只影响管理后台的用户列表/统计查询，不涉及相册数据。升级后用户管理、成员列表、移动端信息列恢复正常。

---

## v0.1.0-2026.12.06.5

文档收尾与发布流程修复：镜像内容与 `.4` 一致，重点是让 Docker Hub 页面能自动带上群晖部署说明。

### 修复

- **Docker Hub 描述同步失败**：原用 `peter-evans/dockerhub-description` 并传入 `squarerootoft/afilmory` 全名，该动作会把 `repository` 直接拼进 API 路径，变成 `/repositories/squarerootoft/squarerootoft/afilmory/` 而返回非 200，导致整个 `merge` job 变红、连带跳过 GitHub Release。改为直接用 Docker Hub REST API（`POST /v2/users/login` 取 JWT → `PATCH /v2/repositories/{user}/{repo}/`），打印 HTTP 状态码与错误消息，并设为 `continue-on-error`
- **发布顺序**：`Create GitHub Release` 提前到描述同步之前，文档动作即使失败也不影响版本发布
- **补建 `v0.1.0-2026.12.06.5` 的 GitHub Release**（原流程被上一条问题跳过）

### 新增

- `.github/workflows/dockerhub-description.yml`：手动触发的描述同步入口，改文档后无需重新构建镜像即可刷新 Docker Hub 首页

---

## v0.1.0-2026.12.06.4

修复单租户自托管模式下前台首页被判定为「保留空间」的问题。

### 修复

- **前台 403「空间已被保留」**：`AFILMORY_SINGLE_TENANT=true` 时，通过 IP / 裸域名访问会回落到 `root` 租户，但 `root` 属于 `RESERVED_SLUGS`（系统保留空间），前台 `/` 与 `/share/iframe` 仍按保留空间拦截，返回 403 `tenant-restricted`，用户被迫配置域名或子域才能看到相册。现于单租户模式下放行 `root` 的前台渲染（管理后台判定不受影响），IP 直连即可访问前台

### 变更

- 新增 `README.dockerhub.md`，Docker Hub 页面描述由构建工作流在发布时自动同步
- 部署文档补齐端口映射、目录映射、环境变量「必须 / 建议 / 可选 / 不要设置」四档说明与 403 排障条目

---

## v0.1.0-2026.12.06.3

修复 HTTP 内网 IP 访问下前端所有 API 请求失败的问题。

### 修复

- **`crypto.randomUUID is not a function`**：`crypto.randomUUID()` 仅在安全上下文（HTTPS 或 `http://localhost`）可用，通过 `http://192.168.x.x:1841` 访问时它是 `undefined`，而 dashboard 的 `api-client` 在 `onRequest` 中直接调用它，导致**每个请求在发出前就抛 TypeError**，页面统一报 `An unexpected error occurred`。虽然登录接口实际返回 200，前端仍拿不到任何数据。改为 `randomUUID → getRandomValues → 时间戳` 三级回落

---

## v0.1.0-2026.12.06.2

修复自托管地址的会话与跨域校验问题，至此 HTTP 直连可零配置登录。

### 修复

- **`BETTER_AUTH_URL` 未透传给 Node**：启动脚本未将变量导出，better-auth 在 `NODE_ENV=production` 且无 baseURL 时给会话 Cookie 加 `Secure` 前缀，浏览器在 `http://` 下直接丢弃 → 登录后仍是未登录。现在启动脚本显式透传，并在未设置时打印中文告警
- **`403 INVALID_ORIGIN`**：better-auth 的 `validateOrigin` 对携带 Cookie 的请求强制校验来源，而 `trustedOrigins` 默认只包含 `*.afilmory.art`，IP 直连不在白名单，导致 `get-session` 被拒。现在把 `BETTER_AUTH_URL` 与 `AFILMORY_TRUSTED_ORIGINS` 归一化后并入信任列表

---

## v0.1.0-2026.12.06

首个公开发布版本。

**上游基线**：`Afilmory/afilmory@3a16b12`（2026-12-06）

### 新增

- **all-in-one 单镜像**：Afilmory 主程序 + PostgreSQL 17 + Redis 8 + MinIO 打包在一个容器内，拉取即用
- **s6-overlay 进程管理**：四个服务按依赖顺序启动（数据库 → 缓存 → 对象存储 → 主程序），任一进程退出自动重启
- **单卷持久化**：所有数据集中在 `/data`，内含 `postgres/` `redis/` `minio/` `secret/` 四个子目录
- **免配置文件**：管理员账号通过 `AFILMORY_ADMIN_EMAIL` / `AFILMORY_ADMIN_PASSWORD` 环境变量预设，无需编辑 `config.json`
- **登录会话地址**：新增 `BETTER_AUTH_URL` 环境变量，指定访问地址后登录会话 Cookie 才能正确保存（HTTP 直连时尤其必需）
- **密钥自动生成**：`CONFIG_ENCRYPTION_KEY`、PostgreSQL 密码、MinIO 密码首次启动随机生成并持久化到 `/data/secret`，重启复用
- **单租户模式**：新增 `AFILMORY_SINGLE_TENANT`，IP 或裸域名直连时自动回落到 root 租户，无需配置子域名
- **内置照片存储**：默认使用镜像内的 MinIO，照片落在 NAS 本地；同时保留 S3 / OSS / COS / B2 / GitHub 等外部存储选项
- **双架构**：`linux/amd64` + `linux/arm64`，群晖 x86 与 ARM 机型均可直接拉取
- **冒烟测试工作流**：每次发布前自动验证健康检查、四进程存活、数据目录结构、管理员登录、重启后数据复用

### 修复

- **postgres 无法启动**：`/run` 为 tmpfs，容器每次启动都是空的；Alpine 版 postgres 的 unix socket 目录在编译期固定为 `/run/postgresql`，缺目录会导致 `FATAL: could not create lock file`，postgres 无限重启。修复方式是在启动脚本中预先创建该目录并授权
- **core 无法启动**：s6-overlay v3 执行 service 的 `run` 脚本时工作目录是服务的 servicedir，而非镜像的 `WORKDIR`，导致 `node ./dist/main.js` 被解析到 `/run/s6-rc:.../servicedirs/core/dist/main.js` 并报 `MODULE_NOT_FOUND`。修复方式是显式 `cd /app` 并改用绝对路径
- **登录后仍无法登录（HTTP 直连）**：better-auth 在 `NODE_ENV=production` 且未设置 `baseURL` 时，会把会话 Cookie 标记为 Secure，浏览器在 `http://` 下不保存 → 表现为“输对了账号密码却登录不上”。修复：通过 `BETTER_AUTH_URL` 指定访问地址（`http://IP:1841`），并在启动脚本中给出明确告警提示

### 已知限制

- **不支持 RAW 格式**：上游 `SUPPORTED_FORMATS` 白名单仅包含 jpg/jpeg/png/webp/avif/bmp/tiff/tif/heic/heif/hif，且解码依赖 `sharp`（libvips 不含 libraw）。RAW 文件会在扫描阶段被过滤掉。建议使用机内 RAW+JPEG 双拍，或先用 `exiftool -b -PreviewImage` 提取内嵌预览图
- **iOS App 不可自建**：官方 App 为 SaaS 多租户架构，本镜像仅提供 Web 端与后台管理
