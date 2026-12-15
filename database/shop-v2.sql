CREATE TABLE IF NOT EXISTS shop_cart (
 user_id INT UNSIGNED NOT NULL,
 product_id INT UNSIGNED NOT NULL,
 quantity SMALLINT UNSIGNED NOT NULL,
 PRIMARY KEY (user_id,product_id),
 FOREIGN KEY (user_id) REFERENCES users(id),
 FOREIGN KEY (product_id) REFERENCES shop_products(id)
);

CREATE TABLE IF NOT EXISTS shop_checkout_orders (
 id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 user_id INT UNSIGNED NOT NULL,
 request_key CHAR(36) NOT NULL,
 character_guid INT UNSIGNED NOT NULL,
 character_name VARCHAR(40) NOT NULL,
 total_cost INT UNSIGNED NOT NULL,
 state ENUM('pending','sending','sent','review') NOT NULL DEFAULT 'pending',
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 sent_at DATETIME NULL,
 UNIQUE (user_id,request_key),
 INDEX (user_id,id),
 FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS shop_checkout_lines (
 order_id INT UNSIGNED NOT NULL,
 product_id INT UNSIGNED NOT NULL,
 product_name VARCHAR(100) NOT NULL,
 unit_cost INT UNSIGNED NOT NULL,
 quantity SMALLINT UNSIGNED NOT NULL,
 game_item_id INT UNSIGNED NOT NULL,
 unit_item_count SMALLINT UNSIGNED NOT NULL,
 PRIMARY KEY (order_id,product_id),
 FOREIGN KEY (order_id) REFERENCES shop_checkout_orders(id),
 FOREIGN KEY (product_id) REFERENCES shop_products(id)
);
