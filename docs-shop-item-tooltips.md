# 商城物品详情

电脑端悬停在物品图片上或用 Tab 聚焦即可预览，点击图片或按 Enter 可固定详情并滚动。手机上轻触图片展开。点击关闭按钮、按 Esc 或点击详情外可关闭固定详情。

网站只查询当前上架商品对应的游戏物品。如要显示完整游戏数据，请让 MySQL 管理员先确认既有的游戏库和商店只读授权，再执行 [详情只读授权](database/tooltip-readonly-grants.sql)。不必执行数据库迁移。可选语言表授权会优先使用简体中文名字、物品描述；缺少翻译就回退至原始数据。未连接游戏库、物品不存在或只读权限不足时显示商城原有介绍，不影响购买。

物品基础信息直接使用 [AzerothCore 3.3.5 物品模板](https://www.azerothcore.org/wiki/item_template)。绿色「装备」包含游戏物品模板的已知战斗属性，绿色「使用」优先使用游戏客户端的法术说明；没有文本时回退到法术名称或编号。使用冷却只显示游戏库中该物品明确设置的值，不估算公共冷却、插件评分或当前角色的百分比换算。

## 导入本地客户端的绿色效果文本与传家宝成长值

在 Windows 项目目录运行：

```powershell
# 已装过客户端图标工具的依赖，可跳过这行：
npm.cmd --prefix tools/game-icons ci --ignore-scripts
npm.cmd run tooltips:import -- 'D:\Game\wow335'
```

工具只读客户端的 MPQ，将兼容的 `Spell.dbc`、`SpellDuration.dbc`、`ScalingStatDistribution.dbc`、`ScalingStatValues.dbc` 放到本地 `data/dbc`，保留该处已有文件。它不复制图标、不改游戏库、不上传文本。已有服务端提取的 DBC 也可以直接将目录作为参数，或者通过本机 `.env` 的 `AC_TOOLTIP_DBC_DIR` 指向既有目录。读取已有 DBC 不需要额外 Node 依赖；从 MPQ 导入才需要。该目录不在网页公开目录和 Git 内，勿将游戏客户端文件加入公开发布包。

如使用按列授权的专用只读 MySQL 账号，另执行 [冷却和成长倍率只读授权](database/tooltip-effects-readonly-grants.sql)。重启网站后生效，不需重跑数据库初始化。传家宝成长以物品的等级上限作为预览等级；若要按图中 70 级预览，可在 `.env` 设置 `AC_TOOLTIP_REFERENCE_LEVEL=70` 后重启。这里不假定访问者的角色等级。对于这枚 44097 徽记，未导入数据时也保留已确认的效果文字，但不固定显示某一等级的韧性数值。
