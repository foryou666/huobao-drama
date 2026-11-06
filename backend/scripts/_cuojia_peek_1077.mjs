const API = 'http://localhost:5679/api/v1'
const login = await fetch(API + '/auth/login', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ username: 'admin', password: 'admin123' }),
}).then((r) => r.json())
const token = login.data.token
const row = await fetch(API + '/images/1077', { headers: { Authorization: 'Bearer ' + token } }).then((r) => r.json())
console.log(JSON.stringify({ status: row.data?.status, path: row.data?.local_path || row.data?.image_url, err: row.data?.error_msg || row.data?.errorMsg }, null, 2))
