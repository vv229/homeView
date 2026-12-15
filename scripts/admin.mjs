import mysql from 'mysql2/promise'
import {readFile} from 'node:fs/promises'
const username=process.argv[2]?.trim().toLowerCase()
if (!username || !/^[a-z0-9_]{3,32}$/.test(username)) throw Error('Usage: npm run admin:bootstrap -- <verified-community-username>')
const host=process.env.DB_HOST ?? '127.0.0.1'
const local=['127.0.0.1','localhost','::1'].includes(host)
const ca=process.env.DB_SSL_CA_FILE
if (!local && !ca) throw Error('Remote database access requires TLS')
const db=await mysql.createConnection({
 host, port:Number(process.env.DB_PORT ?? 3306), database:process.env.DB_NAME ?? 'azeroth_community',
 user:process.env.DB_USER ?? 'acore', password:process.env.DB_PASSWORD ?? '',
 allowPublicKeyRetrieval:local && !ca,
 ssl:ca ? {ca:await readFile(ca),rejectUnauthorized:true,verifyIdentity:true} : undefined,
})
try {
 const [r]=await db.execute('SELECT id FROM users WHERE username=? AND email_verified_at IS NOT NULL',[username])
 if (!r.length) throw Error('No verified community user; verify email first')
 const [old]=await db.execute('SELECT user_id FROM sysadmin_role WHERE slot=1')
 if (old.length && old[0].user_id!==r[0].id) throw Error('SysAdmin is already assigned; refusing replacement')
 if (!old.length) await db.execute('INSERT INTO sysadmin_role (slot,user_id) VALUES (1,?)',[r[0].id])
 console.log('SysAdmin assigned to '+username)
} finally { await db.end() }
