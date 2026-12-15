import { readFileSync } from 'node:fs'
import mysql, { type ResultSetHeader, type RowDataPacket } from 'mysql2'
import type { Pool, PoolConnection } from 'mysql2/promise'

let pool: Pool | undefined
export function communityDb() {
  if (pool) return pool
  const host = process.env.DB_HOST ?? '127.0.0.1'
  const local = ['127.0.0.1', 'localhost', '::1'].includes(host)
  const caFile = process.env.DB_SSL_CA_FILE
  if (!local && !caFile) throw createError({ statusCode:503, data:{ message:'远程数据库连接需要配置 TLS。' } })
  const raw = mysql.createPool({
    host, allowPublicKeyRetrieval: local && !caFile,
    ssl: caFile ? { ca: readFileSync(caFile), rejectUnauthorized:true, verifyIdentity:true } : undefined,
    port: Number(process.env.DB_PORT ?? 3306),
    user: process.env.DB_USER ?? 'acore', password: process.env.DB_PASSWORD ?? '',
    database: process.env.DB_NAME ?? 'azeroth_community', connectionLimit: 8,
    queueLimit: 32, connectTimeout: 3000, timezone: 'Z',
  })
  // mysql2's timezone controls JavaScript conversion; the SQL session also needs UTC.
  raw.on('connection', connection => {
    connection.query("SET time_zone = '+00:00'", error => { if (error) connection.destroy() })
  })
  pool = raw.promise()
  return pool
}
export type Db = PoolConnection | ReturnType<typeof communityDb>
export function rows<T extends object>(sql: string, values: (string | number)[] = [], db: Db = communityDb()) {
  return db.execute<RowDataPacket[]>(sql, values).then(([result]) => result as T[])
}
export function change(sql: string, values: (string | number)[] = [], db: Db = communityDb()) {
  return db.execute<ResultSetHeader>(sql, values).then(([result]) => result)
}
export async function transaction<T>(work: (db: PoolConnection) => Promise<T>) {
  const db = await communityDb().getConnection()
  try {
    await db.beginTransaction()
    const result = await work(db)
    await db.commit()
    return result
  } catch (error) {
    await db.rollback()
    throw error
  } finally { db.release() }
}
