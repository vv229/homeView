CREATE TABLE IF NOT EXISTS shop_service_locks (
 character_guid INT UNSIGNED PRIMARY KEY
);
CREATE TABLE IF NOT EXISTS shop_checkout_services (
 order_id INT UNSIGNED PRIMARY KEY,
 product_id INT UNSIGNED NOT NULL,
 character_guid INT UNSIGNED NOT NULL,
 service_code VARCHAR(20) NOT NULL,
 INDEX (character_guid,order_id),
 FOREIGN KEY (order_id) REFERENCES shop_checkout_orders(id),
 FOREIGN KEY (product_id) REFERENCES shop_products(id)
);
INSERT IGNORE INTO shop_products
 (sku,name,description,cost,stock,active,category,catalog_tag,compare_cost,game_service) VALUES
 ('native-service-customize','角色外观重置','下次登录时重新设置角色外观。',50,1000,TRUE,'service','角色服务',100,'customize'),
 ('native-service-race','改变角色种族','下次登录时可在当前阵营内选择兼容种族。',75,1000,TRUE,'service','角色服务',150,'race'),
 ('native-service-faction','改变角色阵营','下次登录时按游戏规则选择新阵营及兼容种族。',100,1000,TRUE,'service','角色服务',200,'faction'),
 ('native-service-rename','改变角色名字','下次登录时在游戏角色选择界面选择新名字。',50,1000,TRUE,'service','角色服务',100,'rename');
