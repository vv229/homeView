import mysql from 'mysql2/promise'
import { readFile } from 'node:fs/promises'
import { randomBytes, scrypt as derive } from 'node:crypto'
import { promisify } from 'node:util'
const scrypt = promisify(derive)
const name = process.env.DB_NAME ?? 'azeroth_community'
if (!/^[a-zA-Z][a-zA-Z0-9_]{0,47}$/.test(name)) throw Error('Invalid DB_NAME')
const host = process.env.DB_HOST ?? '127.0.0.1'
const local = ['127.0.0.1','localhost','::1'].includes(host)
const caFile = process.env.DB_SSL_CA_FILE
if (!local && !caFile) throw Error('DB_SSL_CA_FILE is required for a remote host')
const db = await mysql.createConnection({
  host, allowPublicKeyRetrieval: local && !caFile,
  ssl: caFile ? { ca: await readFile(caFile), rejectUnauthorized:true, verifyIdentity:true } : undefined,
  port: Number(process.env.DB_PORT ?? 3306),
  user: process.env.DB_USER ?? 'acore', password: process.env.DB_PASSWORD ?? '',
})
try {
  await db.query("SET time_zone = '+00:00'")
  await db.query('CREATE DATABASE IF NOT EXISTS ?? CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci', [name])
  await db.query('USE ??', [name])
  for (const script of ['schema', 'admin', 'shop-v2', 'seed']) {
    const sql = await readFile(new URL('../database/' + script + '.sql', import.meta.url), 'utf8')
    for (const statement of sql.split(/;\s*(?:\r?\n|$)/).map(s => s.trim()).filter(Boolean)) await db.query(statement)
  }
  // Additive upgrade for installations created before email registration.
  const [columns] = await db.query("SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=? AND TABLE_NAME='users'", [name])
  const have = new Set(columns.map(row => row.COLUMN_NAME))
  if (!have.has('email')) await db.query("ALTER TABLE users ADD email VARCHAR(254) CHARACTER SET ascii COLLATE ascii_general_ci NULL, ADD UNIQUE KEY uq_users_email (email)")
  if (!have.has('email_verified_at')) await db.query("ALTER TABLE users ADD email_verified_at DATETIME NULL")
  if (!have.has('game_status')) await db.query("ALTER TABLE users ADD game_status ENUM('not_created','processing','created','needs_review') NOT NULL DEFAULT 'not_created'")
  if (!have.has('game_account_id')) await db.query("ALTER TABLE users ADD game_account_id INT UNSIGNED NULL, ADD UNIQUE KEY uq_users_game_id (game_account_id)")
  if (!have.has('game_account_joined')) await db.query("ALTER TABLE users ADD game_account_joined BIGINT UNSIGNED NULL")
  if (!have.has('game_confirmed_at')) await db.query("ALTER TABLE users ADD game_confirmed_at DATETIME NULL")
  const [productColumns] = await db.query("SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=? AND TABLE_NAME='shop_products'",[name])
  const productHave=new Set(productColumns.map(row=>row.COLUMN_NAME))
  if(!productHave.has('game_item_id')) await db.query("ALTER TABLE shop_products ADD game_item_id INT UNSIGNED NULL")
  if(!productHave.has('game_item_count')) await db.query("ALTER TABLE shop_products ADD game_item_count SMALLINT UNSIGNED NOT NULL DEFAULT 1")
  if(!productHave.has('category')) await db.query("ALTER TABLE shop_products ADD category VARCHAR(20) NOT NULL DEFAULT 'other'")
  if(!productHave.has('catalog_tag')) await db.query("ALTER TABLE shop_products ADD catalog_tag VARCHAR(40) NOT NULL DEFAULT ''")
  if(!productHave.has('catalog_image')) await db.query("ALTER TABLE shop_products ADD catalog_image VARCHAR(240) NOT NULL DEFAULT ''")
  if(!productHave.has('compare_cost')) await db.query("ALTER TABLE shop_products ADD compare_cost INT UNSIGNED NULL")
  if(!productHave.has('listed_at')) await db.query("ALTER TABLE shop_products ADD listed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP")
  if(!productHave.has('game_service')) await db.query("ALTER TABLE shop_products ADD game_service VARCHAR(20) NULL")
  const serviceSql=await readFile(new URL('../database/shop-services.sql',import.meta.url),'utf8')
  for(const statement of serviceSql.split(/;\s*(?:\r?\n|$)/).map(s=>s.trim()).filter(Boolean)) await db.query(statement)
  if (process.argv.includes('--demo')) {
    const username = process.env.DEMO_USERNAME
    const password = process.env.DEMO_PASSWORD
    if (!username || !/^[a-z0-9_]{3,32}$/.test(username) || !password || password.length < 6 || password.length > 128) {
      throw Error('Provide DEMO_USERNAME and DEMO_PASSWORD (6–128 chars; demo only)')
    }
    const salt = randomBytes(16).toString('hex')
    const hash = salt + ':' + (await scrypt(password, salt, 64)).toString('hex')
    await db.beginTransaction()
    try {
      const [result] = await db.execute('INSERT IGNORE INTO users (username, display_name, password_hash) VALUES (?, ?, ?)', [username, '测试冒险者', hash])
      if (result.affectedRows) {
        await db.execute('INSERT INTO points_accounts VALUES (?, 200)', [result.insertId])
        await db.execute('INSERT INTO points_records (user_id,delta,reason) VALUES (?,200,?)', [result.insertId, '本地测试积分'])
      }
      await db.query("INSERT IGNORE INTO shop_products (sku,name,description,cost,stock) VALUES ('demo-badge','先锋纪念徽章','本地测试商品，不发放任何游戏物品。',30,10), ('demo-banner','营地纪念旌旗','本地测试商品，不发放任何游戏物品。',80,5)")
      await db.commit()
    } catch (e) { await db.rollback(); throw e }
  }
  console.log('Database ready:', name)
} finally {
  await db.end()
}
