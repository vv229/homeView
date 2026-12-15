# 艾泽拉斯社区 · homeView

基于原仓库的 Nuxt 3、Vue 3、Tailwind CSS 和 TypeScript，保留自动路由及 Landing 布局。服务端使用 Nuxt/Nitro 和 MySQL 8.4。这个站点需要 Node.js 服务，不能以“纯静态导出”方式部署。

## 本地启动（Windows PowerShell）

```powershell
npm ci
Copy-Item .env.example .env
```

编辑 `.env`，填写本机 MySQL 密码。默认地址 `127.0.0.1:3306`、用户 `acore`、独立库 `azeroth_community`。不要把 `DB_NAME` 指向现有的 AzerothCore 游戏数据库。MySQL 用户需有该社区库的创建和读写权限；若由管理员预建社区库，请把应用授权范围限定在此库。密码不进入 Git。

```powershell
npm run db:init
npm run dev
# 打开 http://localhost:3000/
```

初始化仅在指定社区库中创建或补充表结构，写入未存在的公告示例和论坛板块，不删除原有数据，不创建默认用户。从旧版更新后也要运行一次 `npm run db:init`；原有无邮箱账号仍可用用户名登录。公告、初始帖子、积分流水和商品等保存在 MySQL 中；目前未提供后台运营界面。

需要测试积分和商品时，在**仅供本机测试**的 `.env` 中填入自选的 `DEMO_USERNAME` 和 `DEMO_PASSWORD`，再运行 `npm run db:init -- --demo`。该命令为新的演示账号发放 200 测试积分并加入两件说明为测试用途的商品，不覆盖已有账号或重置余额、库存。不要在公网部署演示账号。注册的新账号余额默认为 0。

## 功能与接入范围

| 页面 | 当前能力 |
| --- | --- |
| 首页 | 服务器数据、最新公告、论坛精华、近期成就、在线玩家、新手指南 |
| 公告 | 更新、维护、开发日志、封号记录分类与详情 |
| 数据库 | 只读英雄榜、角色装备与在线玩家；地图和 DKP 可配置独立服务地址 |
| 论坛 | 四个分类、发帖、回复、分页；发帖/回复要求社区账号，SysAdmin 可隐藏/恢复帖子 |
| 积分商店 | 商品、购物车、选择已验证角色、确认扣积分、游戏邮件发货与订单状态；同一请求不会重复扣分或发送 |
| 我的账户 | 邮箱验证注册、邮箱或用户名登录、昵称及密码修改、积分流水；可选通过官方接口自动创建同名游戏账号 |

## 邮箱注册与验证

把 `.env.example` 中新增的邮件字段补到原有 `.env`，不要覆盖已有数据库配置。设置 `PUBLIC_SITE_URL`、`SMTP_HOST`、`SMTP_PORT`、`SMTP_FROM`、`SMTP_USER`、`SMTP_PASSWORD`。前两项分别是用户实际访问的网站地址和邮箱服务商的 SMTP 主机；需要时使用服务商签发的应用专用密码。不要把任何密码提交到 Git。公网部署的 `PUBLIC_SITE_URL` 应使用 HTTPS，且发件地址应经邮件服务商授权。回环网址只供同一台电脑测试。

如果已确认 SMTP 的 IPv6 路径可用，但站点发信报 DNS 错误（例如 163 的 `smtp.163.com:465`），可追加 `SMTP_IP_FAMILY=6`。若仅 IPv4 可用，则使用 `4`。留空保持默认解析。设置后仍保留域名作为 `SMTP_HOST`，不要填固定 IP，不跳过 TLS 证书验证。

邮箱和用户名分别唯一，不区分大小写；成功发送后邮件链接 30 分钟有效。打开链接后输入注册密码确认，未确认不能登录。注册信息相同可重新提交以发新链接。生产 SMTP 使用 TLS；本地 `SMTP_LOCAL_TEST=true` 仅允许连接回环地址的测试收件服务，不用于真实邮箱。

## AzerothCore 游戏数据与账号

### 读取数据（不用改标准库结构）

社区库不变。另建一个专用 MySQL 只读账号，禁止使用游戏库管理员账号给门户查询。管理员可在 DBeaver 中执行 [游戏库只读授权脚本](database/game-readonly-grants.sql)，它只创建独立的本机 MySQL 用户，并授予以下表的必要列 SELECT 权限。用脚本返回的一次性生成密码填写私有 `AC_DB_PASSWORD`，把 `AC_DB_USER` 填为 `homeview_game_ro`。如账号已存在，不重复执行 CREATE USER；请管理员核对现有权限。

| 库 | 允许读取 | 用途 |
| --- | --- | --- |
| `acore_characters` | `characters` | 角色名、职业、种族、等级、在线计数；只展示未删除的角色记录 |
| `acore_characters` | `character_inventory`、`item_instance` | 已装备栏位，不展示背包或银行 |
| `acore_characters` | `character_achievement`（可选） | 近期成就 ID 和获得日期；名称、说明及积分由成就资料补充 |
| `acore_world` | `item_template` | 装备名称和物品等级 |
| `acore_auth` | `uptime`（可选） | 最近一次区服上报的运行时间，不等于实时健康检查 |

不授予门户账号密码、SRP 验证材料的访问。仅在启用游戏邮件商店时，另授予 `acore_auth.account` 的账号 ID、用户名、创建日期等最少只读列。填写 `AC_DB_USER`、`AC_DB_PASSWORD`（以及非默认的本机端口、`AC_REALM_ID`），然后设 `AC_READ_ENABLED=true`，重启门户。当前查询连接只允许本机回环地址。在线人数以角色库标记为准，首页约 20 秒缓存，不把 MySQL 连通视为游戏服在线。地图和 DKP 不把数据库里的保存位置冒充实时地图，仍需配置 `GAME_MAP_URL`、`GAME_DKP_URL` 或接入专门的数据源。门户业务仍只写入 `azeroth_community`。

### 首页近期成就

成就面板固定高度，内部滚动查看最近最多 20 条。角色和日期来自 `acore_characters.character_achievement`；成就名称、说明和积分优先使用 [WotLK 3.3.5a 的 Achievement.dbc](https://www.azerothcore.org/wiki/achievement)。10 到 80 级的等级成就自带中文名称及徽记，不需要额外文件。其他成就若无资料则保留真实 ID，不猜测名称或积分。

要显示更多成就的完整资料，把 AzerothCore 游戏资料目录里的 `dbc/Achievement.dbc` 复制到门户的 `data/dbc/Achievement.dbc`，或者在 `.env` 设置绝对路径，例如 `AC_ACHIEVEMENT_DBC=D:/AzerothCore/Data/dbc/Achievement.dbc`（示例，请换成实际位置）。优先读取简体中文，其次繁体中文及英文；如文件本身没有中文，不能自动变出中文字幕，需使用带中文的数据文件。改路径或更换文件后重启门户。不要把 DBC 放进 `public` 或提交到 Git；此配置不需要写入游戏库。页面使用站内徽记，不需要下载游戏图标资源。

### 邮箱验证后自动创建游戏账号（可选，唯一写入例外）

使用 [AzerothCore 官方 worldserver SOAP](https://www.azerothcore.org/wiki/remote-access) 调用 [account create](https://www.azerothcore.org/wiki/creating-accounts)。门户不会执行任何游戏库 INSERT / UPDATE。启用时，由管理员在同一台机器的 worldserver 配置 `SOAP.Enabled = 1`、`SOAP.IP = "127.0.0.1"` 和端口；SOAP 通道拥有管理权限，绝不要对公网开放或反向代理。使用专门的 SOAP 凭据，不要复用日常游戏账号或在聊天中发送。将本机地址、用户名和密码放到 `.env` 的 `AC_SOAP_*` 字段，再设 `AC_SOAP_ENABLED=true` 并重启门户。只有这一固定的建号动作会被调用。

启用联动时，游戏用户名为 3–16 个字母、数字或下划线，与社区用户名相同。游戏密码为 1–16 个不含空格的英文半角可打印字符，不要求复杂度，允许纯数字短密码；社区密码规则不变。邮箱确认或补建时可以填一份独立游戏密码，留空且社区密码满足游戏协议时才复用社区密码。游戏账号创建后，门户不允许改名、重设游戏密码、删除或同名重建。密码不作明文持久化，不把邮箱发送到游戏库。建号如果超时或已有同名账号，不覆盖、不自动重试；网站账号仍注册成功，账户页提示交管理员核对。已经激活邮箱、但当时未建号的用户，在 SOAP 配置完成后可登录「我的账户」，输入当前社区密码并点击「创建游戏账号」。如果社区密码不符合游戏规则，可同页填写一个单独的游戏密码。无需重新注册、重新发验证邮件或迁移数据库。停在「待管理员核对」时，请按实际区服记录判断，不能通过修改社区状态冒认现有游戏账号。

## 15 秒刷新与自动补建

首页、数据库、公告列表、论坛列表和商城在可见时每 15 秒更新数据，不整页刷新。论坛发帖和确认结算时不会用轮询覆盖操作。游戏数据有短时服务器缓存。若建号时连接明确被拒绝、确定 SOAP 未收到请求，门户仅用当次刚验证的凭据在**进程内**间隔 15 秒最多重试两次（40 秒内清除，不写磁盘或数据库）。旧失败账号缺少该凭据、重启后队列已清除，或 SOAP 超时导致结果不明时，需要本人登录「我的账户」重新提交，先检查游戏账号是否已存在。不会重试结果不明的调用，也不会接管同名账号。

## SysAdmin 管理后台

先拉取更新并执行 `npm.cmd run db:init`，它只升级社区库。在本机终端将一个**已经验证邮箱**的社区账号设置为唯一 SysAdmin（建议独立管理账号；示例用户名为 `sysadmin`）：

```powershell
npm.cmd run admin:bootstrap -- sysadmin
```

命令不会设置默认密码，也不会替换已有的管理员。用该社区账号登录后访问 `http://127.0.0.1:3000/sysadmin`。可以查已验证的游戏账号绑定／建号状态、隐藏和恢复帖子、给社区账号增加或扣减积分、维护商品上架状态并查看发货订单。积分变动需填原因且写入流水，后台操作有审计记录。当前不开放游戏账号封禁、密码重置或删除，也不写游戏库。普通用户直接访问后台 API 会被拒绝。

## 游戏邮件商店

1. 用 MySQL 管理员执行 [商店只读授权补充脚本](database/shop-readonly-grants.sql)。它补到已存在的 `homeview_game_ro`，仅允许读取游戏账号 ID／用户名／创建时间、角色所属账号及物品堆叠数量。角色查询必须与已验证的游戏账号匹配，不能随意填别人的角色名字。网站通过官方 SOAP 成功建号后会记录该账号 ID；部分旧账号可用当前社区密码完成核对，不满足核对条件的旧账号不按名字认领。
2. 确认本机 `worldserver` 的 SOAP 已启用且只监听回环地址。配置三个服务要素：`AC_READ_ENABLED=true`、`AC_SOAP_ENABLED=true`、`AC_SHOP_DELIVERY_ENABLED=true`，连同原有只读账号及 SOAP 凭据后重启。真实发货默认关闭。
3. SysAdmin 登记 **游戏物品 ID、每份数量、积分价格、库存**，再上架。没有物品 ID 的旧演示商品仍标为演示，不发送游戏邮件。玩家先加入购物车，选择自己的角色，确认金额后结算。结算按钮始终显示；购物车为空或缺少发货条件时，按钮旁会显示原因。「我的账户」同样会显示补建按钮及暂不能使用的原因。
4. 网站在一个社区库事务中扣减积分和库存，然后只通过 [AzerothCore 的官方 SOAP `send items`](https://www.azerothcore.org/wiki/gm-commands) 把物品邮寄给该角色，一单最多 12 个附件栏位。发货成功可在角色的游戏内邮箱查找 `Community Order #订单号`。重放相同请求不会再次扣积分或发送。
5. 若只生成订单、还没发出请求，`待发货` 可点「继续发货」。若处理异常或结果未明，状态变为 `待核对`（或仍为 `正在发货`），不会自动重发、退款或补库存。先通过角色邮箱和 worldserver 记录核对该单，确认未送达后再由管理员线下处理。关闭发货开关不会动已有订单。

### 商城分类、商品图片与划线价

新版商城以分类和价格区间为侧栏，支持商品关键词、最新上架／积分／名称排序、总数和分页。SysAdmin 可给现有或新商品填写分类、副标签、积分原价和图片路径。原积分价仅在高于现价时显示，不影响结算和扣款。旧商品默认归「其他」，原库存、价格及记录不变；分类只是展示，不会更改游戏邮件的发货方式。

如需真实商品图片，把有权使用的 PNG、JPG、WebP 或 AVIF 放在本机项目的 `public/shop-art/`（首次需自行建目录），在后台填例如 `/shop-art/iron-sword.webp`。文件名使用字母、数字、下划线或连字符。未配置或加载失败会显示站内原创分类图案。不会加载外部商品图，也不要把本地素材提交到 Git；生产构建前请先放好图片。此次更新需执行一次 `db:init` 增加社区商品展示字段，不改游戏数据库。

### 游戏物品待上架与客户端图标

SysAdmin → **待上架游戏物品**使用 `acore_world.item_template` 只读分页搜索，不必向社区库复制全量物品。可以按名称或游戏物品 ID 找到物品；点「填写上架资料」会预填游戏 ID、名称、分类和图标地址，先填积分价格、库存和发放数量，再勾选上架并保存。已经登记的物品（含下架）到「商品管理」编辑，不重复新增。后台未上架物品不会出现在玩家商城。请给现有只读账号补跑 [商店只读授权](database/shop-readonly-grants.sql)，新增物品外观及类别两列；如需要优先按中文名搜索，可根据该脚本的可选说明授权 `item_template_locale`。

在 Windows 门户项目目录运行以下命令，安装**仅供本地导入**的工具，并从自己的 WotLK 3.3.5a 客户端读取图标：

```powershell
npm.cmd --prefix tools/game-icons ci --ignore-scripts
npm.cmd run icons:import -- 'D:\Game\wow335'
```

需要 64 位 Node.js（Windows x64 或 ARM64）。依赖独立于网站，不会在正常的 `npm ci` 中安装。导入时只读 `Data` 里的 MPQ：根据 `ItemDisplayInfo.dbc` 的物品外观编号和图标路径，解码已有 BLP2 为 `public/shop-art/game/<外观编号>.png`。不会更改客户端文件、上传数据、改动游戏数据库或覆盖已经导出的文件；不能找到图标时仍显示本网站的分类图案。请只部署你有权使用的素材，目录已加入 Git 忽略。开发环境导入后刷新；生产环境须在构建之前完成导入。导入器测试：`node tools/game-icons/import.test.mjs`。

## 渐进计划

公告页的「渐进计划」列出经典旧世、外域和诺森德的阶段，默认使用收到的开关：当前 **60 级·黑石塔**，下一阶段 **60 级·熔火之心**。未提供开放日期，因此页面不显示推测日期。可以在 `.env` 填 `AC_PROGRESSION_CONFIG`，值为本机 [AzerothCore 渐进模块配置文件](https://github.com/azerothcore/mod-progression-system/blob/main/conf/progression_system.conf.dist) 的真实路径；门户只读取支持的阶段开关，不改该文件、不调整游戏服。显式设置的 `AC_GAME_PHASE` 保持为首页阶段文案的手动覆盖，计划页仍以阶段开关为准。

## 构建和验证

```powershell
npm run typecheck
npm run build
npm start
```

公网部署应使用 HTTPS，设置 `SESSION_COOKIE_SECURE=true`，使用限定权限的数据库账号和长随机密码。反代需传递准确的 Content-Length 并保留 Cookie；限流默认使用直连地址，不信任默认的转发头。公网环境可额外在受信任的反代配置针对登录/注册的限流。

`test/smoke.mjs` 只对一次性测试库执行：先运行 `db:init -- --demo`，配置独立的测试 SMTP、SOAP 捕获文件（`TEST_MAIL_FILE`、`TEST_SOAP_FILE`），并在独立终端运行 `node test/local-services.mjs`。测试邮件和 SOAP 请求只发往本机夹具，不发送真实邮件、不连接实际游戏服。测试数据和私密捕获文件不得用于公网或真实账号。

### 网站与游戏同步改密

在「我的账户 → 账户安全」提交当前网站密码和新密码。已绑定的普通游戏账号会通过本机 AzerothCore SOAP 同步为同一个新密码，游戏账号名不变。新密码须同时满足网站及游戏校验：10–16 位英文可见字符，不含空格。只在注册或补建时设置独立游戏密码，仍可使用 1–16 位。没有已确认游戏账号时只修改网站密码。

- 同步使用原有的 `AC_SOAP_*` 配置及 `AC_READ_*` 游戏只读连接。若使用专用只读账户，运行 `database/password-sync-readonly-grants.sql` 补齐 GM 身份核验所需的列级 SELECT（其他账号按实际 MySQL 用户和主机调整）。不需要重跑社区库初始化；网站不写游戏数据库。
- 网站核对原绑定的账号 ID、用户名及创建时间；未绑定、同名替换账号或具有 GM 权限的账号不执行同步。不要在同步期间手动重建或改名。用于改密的 SOAP 账户须可执行官方 `account set password` 命令；不要把 SOAP 暴露到外网。
- **不要启用 WorldServer 的 SOAP Debug/Trace 日志或记录 SOAP 请求正文。** AzerothCore 的 SOAP 调试日志可能包含原始命令，即包含密码。
- 网站仅在 SOAP 给出成功响应后保存网站密码，成功时退出所有网站会话。若 SOAP 超时或回执丢失，不会自动重发；游戏端可能已处理。若 SOAP 已成功但网站保存结果不明，先测试用新密码登录网站；如果不能，再用原网站密码提交同一个新密码。两端无法作为同一个事务回滚。
