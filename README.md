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

初始化仅在指定社区库中创建新表，写入未存在的公告示例和论坛板块，不删除已有数据，不创建默认用户。公告、初始帖子、积分流水和商品等保存在 MySQL 中；目前未提供后台运营界面。

需要测试积分和商品时，在**仅供本机测试**的 `.env` 中填入自选的 `DEMO_USERNAME` 和 `DEMO_PASSWORD`，再运行 `npm run db:init -- --demo`。该命令为新的演示账号发放 200 测试积分并加入两件说明为测试用途的商品，不覆盖已有账号或重置余额、库存。不要在公网部署演示账号。注册的新账号余额默认为 0。

## 功能与接入范围

| 页面 | 当前能力 |
| --- | --- |
| 首页 | 服务器信息位置、最新公告、论坛精华、最近成就及在线玩家位置、新手指南 |
| 公告 | 更新、维护、开发日志、封号记录分类与详情 |
| 数据库 | 英雄榜、在线玩家、在线地图、DKP 页面入口；游戏数据尚未接入 |
| 论坛 | 四个分类、发帖、回复、分页；发帖/回复要求社区账号 |
| 积分商店 | 商品、余额、确认兑换、扣减库存与余额、积分流水、最近兑换记录；同一请求不会重复扣分 |
| 我的账户 | 社区注册、登录、退出、昵称修改、密码修改、最近积分流水、查看及解除已验证的角色关联 |

社区账号与游戏账号**不互通**。`server/utils/community-game.ts` 是预留的游戏数据适配器边界，目前不会读写游戏库，不显示虚构的在线人数、阶段或运行时间。可配置 `GAME_LAUNCH_URL`、`GAME_MAP_URL`、`GAME_DKP_URL` 连接真实的外部服务。自助角色绑定需先接入游戏账号验证。积分兑换目前记录社区订单，不自动发放游戏物品。资讯页面不在路由中。

## 构建和验证

```powershell
npm run typecheck
npm run build
npm start
```

公网部署应使用 HTTPS，设置 `SESSION_COOKIE_SECURE=true`，使用限定权限的数据库账号和长随机密码。反代需传递准确的 Content-Length 并保留 Cookie；限流默认使用直连地址，不信任默认的转发头。公网环境可额外在受信任的反代配置针对登录/注册的限流。

`test/smoke.mjs` 会创建用户、发帖、回复、修改密码和消费测试积分。只针对新初始化的、可丢弃的本地演示库运行，测试后记录会保留。先执行演示初始化，然后运行 `npm run test:smoke`，可选 `TEST_BASE_URL`（默认 `http://localhost:3000`）。测试环境应直接监听本机回环地址。
