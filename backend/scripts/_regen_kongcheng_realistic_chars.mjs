/**
 * 重出偏卡通的角色定妆照：真人实拍，白底 正面近身 + 全身三视图。
 * 用法: node scripts/_regen_kongcheng_realistic_chars.mjs
 */
const API = process.env.API_BASE || 'http://localhost:5679/api/v1'
const USERNAME = process.env.ADMIN_USER || 'admin'
const PASSWORD = process.env.ADMIN_PASSWORD || 'admin123'
const DRAMA_ID = 14

const REALISM = [
  '真实亚洲真人实拍照片，单反85mm棚拍，电影级写实摄影，自然皮肤毛孔、细纹和真实发丝，真实布料褶皱与纹理，眼睛大小符合真人比例。',
  '禁止3D渲染，禁止CG，禁止虚幻引擎，禁止卡通，禁止二次元，禁止动漫，禁止插画，禁止洋娃娃，禁止瓷娃娃，禁止磨皮美颜，禁止塑料感皮肤，禁止过大眼睛，禁止发光皮肤，禁止游戏角色，禁止数字人。',
].join('')

const SHEET = [
  '纯白色无缝背景，一张图左右构图。',
  '左侧：正面近身半身照（胸部以上），镜头完全正面平视，人物直视镜头，表情平静中性，闭嘴，不要微笑、不要皱眉、不要夸张表情，五官清晰无遮挡。',
  '右侧：全身三视图，从左到右依次正面、左侧面、背面，站直，双臂自然垂于身侧，从头到脚完整入画，服装与左侧完全一致。',
  '禁止手持任何道具，禁止抱婴儿，禁止多余物品遮挡身体，禁止墨镜口罩帽子挡脸，禁止文字水印，禁止彩色背景，禁止漫画分镜框。',
].join('')

const TARGETS = [
  {
    id: 186,
    name: '周岚',
    look: '33岁中国女乘务长，成熟干练的真实东亚面孔，有真实年龄感，不是少女网红脸。中国国内航空公司乘务长制服：藏青色修身马甲（金色纽扣、肩章），白色短袖衬衫，藏青色包臀裙，黑丝，黑色浅口皮鞋。盘发丸子头。不要帽子，不要围裙，不要服务员装。',
  },
  {
    id: 190,
    name: '周晓',
    look: '23岁中国试用期空姐，高挑匀称的真实东亚女性，秀丽但不网红。中国国内航空公司空乘制服：藏青色短袖制服上衣配白色衬衫领，藏青色包臀裙，黑丝，黑色高跟鞋。盘发。不要帽子，不要围裙，不要工牌挡住脸，不要服务员装，不要漫画大眼。',
  },
  {
    id: 195,
    name: '苏然',
    look: '26岁中国职场女性，干练白领，真实东亚面孔。出差商务休闲装：浅灰色衬衫、深色西装外套、直筒西裤、黑色低跟鞋，淡妆，形象好但不网红滤镜。',
  },
  {
    id: 191,
    name: '方小雨',
    look: '30岁中国都市女性，时尚休闲装，真实东亚面孔。米色针织衫配深色直筒裤和低跟鞋，短发利落，日常淡妆，不是动漫脸，不是精修封面。',
  },
  {
    id: 193,
    name: '林姐',
    look: '32岁中国带娃乘客，休闲出行装，真实东亚妈妈面孔，素颜感。米色针织开衫、白T恤、灰色阔腿裤、白色运动鞋。双手空着自然下垂，不要抱婴儿，不要包挡住身体。',
  },
  {
    id: 197,
    name: '陈棒',
    look: '26岁中国短视频博主，潮流休闲装，真实东亚男性面孔，不是韩流精修，不是游戏角色。拉链卫衣、工装裤、球鞋。不要帽子，不要口罩，不要墨镜，刘海不要挡眼。',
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

const login = await api(null, 'POST', '/auth/login', { username: USERNAME, password: PASSWORD })
const token = login.token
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
    drama_id: DRAMA_ID,
    character_id: t.id,
    prompt,
  })
  console.log('  id', submitted.id)
  const done = await poll(token, submitted.id)
  const path = done.local_path || done.image_url
  console.log('  done', done.status, path)
  results.push({ ...t, image_id: submitted.id, path, prompt })
}

console.log(JSON.stringify(results, null, 2))
