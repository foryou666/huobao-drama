/**
 * 补跑剩余卡通角色，并把已通过的定妆照入库。
 */
const API = process.env.API_BASE || 'http://localhost:5679/api/v1'

const REALISM = [
  '真实亚洲真人实拍照片，单反85mm棚拍，电影级写实摄影，自然皮肤毛孔、细纹和真实发丝，真实布料褶皱，眼睛大小符合真人比例。',
  '不要3D，不要CG，不要卡通，不要二次元，不要动漫，不要插画，不要洋娃娃，不要磨皮，不要塑料皮肤。',
].join('')

const SHEET = [
  '纯白色无缝背景，一张图左右构图。',
  '左侧：正面近身半身照（胸部以上），镜头完全正面平视，人物直视镜头，表情平静中性，闭嘴，五官清晰无遮挡。',
  '右侧：全身三视图，从左到右依次正面、左侧面、背面，站直，双臂自然垂于身侧，从头到脚完整入画，服装与左侧完全一致。',
  '不要手持道具，不要抱婴儿，不要帽子口罩墨镜挡脸，不要文字水印。',
].join('')

const ATTACH = [
  { id: 186, name: '周岚', image_id: 978 },
  { id: 190, name: '周晓', image_id: 979 },
  { id: 195, name: '苏然', image_id: 980 },
]

const TARGETS = [
  {
    id: 191,
    name: '方小雨',
    look: '30岁中国女性办公室职员，米色毛衣、深色长裤、低跟鞋，真实东亚面孔，日常淡妆。',
  },
  {
    id: 193,
    name: '林姐',
    look: '32岁中国女性乘客，休闲出行装，米色开衫、白T恤、灰色长裤、运动鞋。真实东亚面孔，素颜感。双手空着自然下垂。',
  },
  {
    id: 197,
    name: '陈棒',
    look: '26岁中国男性自媒体工作者，拉链卫衣、工装裤、球鞋。真实东亚男性面孔。不要帽子，不要口罩，不要墨镜。',
  },
]

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms))
}

async function api(token, method, path, body) {
  const headers = {}
  if (token) headers.Authorization = 'Bearer ' + token
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  const res = await fetch(API + path, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
  const json = await res.json().catch(() => ({}))
  if (!res.ok || (json.code && json.code >= 400)) {
    throw new Error(method + ' ' + path + ' -> ' + (json.message || res.status))
  }
  return json.data ?? json
}

async function poll(token, id) {
  for (let i = 0; i < 90; i++) {
    const row = await api(token, 'GET', '/images/' + id)
    if (row.status === 'completed') return row
    if (row.status === 'failed') throw new Error(row.error_msg || row.errorMsg || 'failed')
    await sleep(4000)
  }
  throw new Error('timeout ' + id)
}

const login = await api(null, 'POST', '/auth/login', { username: 'admin', password: 'admin123' })
const token = login.token

for (const t of ATTACH) {
  const attached = await api(token, 'POST', `/images/${t.image_id}/attach`, {
    entity_type: 'character',
    entity_id: t.id,
    drama_id: 14,
    group_label: '定妆照',
    set_as_default: true,
  })
  console.log('attached', t.name, attached.image_path || attached.entity_id)
}

const results = []
for (let i = 0; i < TARGETS.length; i++) {
  const t = TARGETS[i]
  const prompt = `${t.name}，${t.look}${REALISM}${SHEET}`
  if (i > 0) {
    const wait = 8000 + Math.floor(Math.random() * 10000)
    console.log('wait', wait, 'ms')
    await sleep(wait)
  }
  console.log('submit', t.name)
  const submitted = await api(token, 'POST', '/images', {
    image_type: 'studio',
    model: 'gpt-image-2',
    aspect_ratio: '16:9',
    resolution: '1k',
    drama_id: 14,
    character_id: t.id,
    prompt,
  })
  console.log('  id', submitted.id)
  const done = await poll(token, submitted.id)
  const path = done.local_path || done.image_url
  console.log('  done', done.status, path)
  results.push({ ...t, image_id: submitted.id, path })
}

console.log(JSON.stringify(results, null, 2))
