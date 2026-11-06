import Database from 'better-sqlite3'
import 'dotenv/config'
import { signUserToken } from '../src/middleware/auth.ts'

const API = 'http://127.0.0.1:5679/api/v1'
const raw = new Database('/opt/hongguoduanju/data/huobao_drama.db', { readonly: true })
const user = raw.prepare("SELECT id, username, display_name, role, credits_balance FROM users WHERE username='admin'").get()
const token = await signUserToken({
  id: user.id,
  username: user.username,
  displayName: user.display_name || user.username,
  role: user.role,
})
raw.close()
const headers = { Authorization: `Bearer ${token}`, 'X-Team-Id': '2' }
const res = await fetch(API + '/xyq/sessions', { headers })
const json = await res.json()
const data = json?.data || json
console.log('active_id', data.active_id)
for (const it of (data.items || [])) {
  console.log([
    it.is_active ? 'ACTIVE' : '      ',
    it.label,
    'id=' + it.id.slice(0, 8),
    'total=' + it.total_credit,
    'vip=' + it.vip_credit,
    'free=' + it.free_credit,
    'gift=' + it.gift_credit,
    'purchase=' + it.purchase_credit,
    'valid=' + it.valid,
  ].join('  '))
}
