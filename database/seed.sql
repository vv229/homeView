INSERT IGNORE INTO announcements (slug, category, title, summary, body) VALUES
 ('welcome','update','欢迎来到艾泽拉斯社区','新门户上线指南：了解各板块和账户入口。','欢迎来到艾泽拉斯社区！这里集中提供服务器公告、玩家讨论和积分兑换。\n\n首次访问可从右上角注册社区账号。社区账号独立于游戏账号，暂不支持游戏内登录。'),
 ('community-dev','dev','社区开发日志 · 第 01 期','公告、论坛、积分商店和账户中心已归到同一个入口。','本期开放社区板块。游戏服务状态、英雄榜、在线地图和 DKP 仍需连接相应数据源。'),
 ('service-notices','maintenance','维护公告发布说明','维护窗口和恢复进度以此板块发布为准。','目前没有已发布的维护窗口。这是一条说明，不代表游戏服务器在线。');
INSERT IGNORE INTO forum_categories (slug,name,description,sort_order) VALUES
 ('general','综合讨论','聊版本、组队和社区活动。',10),
 ('classes','职业攻略','分享配装、天赋和手法。',20),
 ('raids','副本攻略','整理路线、首领机制和开荒心得。',30),
 ('feedback','问题反馈','报告问题或提出改进建议。',40);
INSERT IGNORE INTO forum_posts (seed_key,category_id,title,body,featured)
 SELECT 'welcome-thread',id,'新成员报到：聊聊你的第一个角色','你第一次踏入艾泽拉斯选了什么职业？欢迎在这里分享。',TRUE FROM forum_categories WHERE slug='general';
INSERT IGNORE INTO forum_posts (seed_key,category_id,title,body,featured)
 SELECT 'guide-thread',id,'攻略投稿：推荐说明版本与适用阶段','分享攻略时，建议注明版本、团本阶段、装备条件和实测结果，方便其他玩家参考。',TRUE FROM forum_categories WHERE slug='classes';
