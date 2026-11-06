const API = 'http://localhost:5679/api/v1'
const REF = 'static/images/85e04730-026c-4f3a-9c5d-08283c17f78d.png'

const STYLE = [
  '@图片1只作三维写实人物质感和五官比例参考，不要复制她的身份、年龄、发型、服装。',
  '三维CG动画电影角色定妆图，虚幻引擎电影渲染，成人写实比例，可见CG皮肤材质和轻微轮廓光，不是真人照片。',
  '眼睛按真人成年人大小，不要二次元大眼，不要洋娃娃，不要网红精修，不要2D卡通。',
].join('')

const SHEET = [
  '纯白色无缝背景，一张图左右构图。',
  '左侧正面近身半身照，镜头完全正面平视，表情平静中性，闭嘴。',
  '右侧全身三视图正面、左侧面、背面，站直双手自然下垂，从头到脚完整入画。',
  '不要帽子，不要围裙，不要手持道具。',
].join('')

const TARGETS = [
  {
    id: 186,
    name: '周岚',
    look: '33岁中国女乘务长，成熟干练有年龄感。藏青色乘务长马甲、肩章金扣、白色短袖衬衫、藏青色包臀裙、黑丝、黑色浅口皮鞋，盘发。',
  },
  {
    id: 190,
    name: '周晓',
    look: '23岁中国试用期空姐，高挑匀称，秀丽但不网红。藏青色短袖空乘制服、白色衬衫领、藏青色包臀裙、黑丝、黑色高跟鞋，盘发。',
  },
]

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)) }

async function api(token, method, path, body) {
  const headers = {}
  if (token) headers.Authorization = 'Bearer ' + token
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  const res = await fetch(API + path, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined })
  const json = await res.json().catch(() => ({}))
  if (!res.ok || (json.code && json.code >= 400)) throw new Error(method + ' ' + path + ' -> ' + (json.message || res.status))
  return json.data ?? json
}

async function poll(token, id) {
  for (let i = 0; i < 90; i++) {
    const row = await api(token, 'GET', '/images/' + id)
    if (row.status === 'completed') return row
    if (row.status === 'failed') throw new Error(row.error_msg || row.errorMsg || 'failed')
    await sleep(4000)
  }
  throw new Error('timeout')
}

const login = await api(null, 'POST', '/auth/login', { username: 'admin', password: 'admin123' })
const token = login.token
const out = []
for (const t of TARGETS) {
  const prompt = `${t.name}，${t.look}${STYLE}${SHEET}`
  console.log('submit', t.name)
  const submitted = await api(token, 'POST', '/images', {
    image_type: 'studio',
    model: 'gpt-image-2',
    aspect_ratio: '16:9',
    resolution: '1k',
    drama_id: 14,
    character_id: t.id,
    prompt,
    reference_images: [REF],
  })
  console.log('  id', submitted.id)
  const done = await poll(token, submitted.id)
  console.log('  done', done.local_path || done.image_url)
  out.push({ ...t, image_id: submitted.id, path: done.local_path || done.image_url })
  await sleep(8000 + Math.floor(Math.random() * 8000))
}
console.log(JSON.stringify(out, null, 2))
