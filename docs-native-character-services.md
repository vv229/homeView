# 积分商店：原生角色服务

更新代码后在门户项目执行 `npm.cmd run db:init`，只变更社区库并幂等上架四项内置服务，不覆盖已有售价或上下架状态。SysAdmin 可上下架这些固定商品。价格是 外观 50/100、种族 75/150、阵营 100/200、改名 50/100（兑换价/划线价）。

若游戏只读账号已配置标准商城权限，请用 MySQL 管理员执行 `database/shop-service-readonly-grants.sql` 补充 `at_login` 列的只读权限；必须保留既有角色归属校验授权。重启门户即可。延用 `AC_SHOP_DELIVERY_ENABLED=true` 与本机官方 SOAP；不要公开管理端口，不要把 SOAP 凭据提交到仓库。

玩家选择自己的**离线**角色，一次单独兑换一项服务。网站使用 [官方 character 命令](https://www.azerothcore.org/wiki/gm-commands) 标记角色；本功能要求支持数字角色 GUID 参数的 AzerothCore 版本。网站不写游戏库、不寄物品，玩家下次登录时在角色选择界面完成操作，游戏本身决定可选种族、阵营及名字。网站要重新读到 [at_login 标志](https://www.azerothcore.org/wiki/characters) 才显示已激活。

已有角色服务标志不能再下单；扣积分但结果不明的订单保持「待管理员核对」并阻止该角色继续购买服务。不要手工重复执行命令或在核实前退款。待核对订单没有自动重发；请运营方查验区服日志和目标角色标志，必要时通过独立的受审计运维流程处理。
