/**
 * 请别叫醒我 / 空乘：角色定妆照统一为电影级写实3D（非二次元卡通，也非真人实拍）。
 * 用法: node scripts/_regen_kongcheng_3d_chars.mjs
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const API = process.env.API_BASE || 'http://localhost:5679/api/v1'
const DRAMA_ID = 14
const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../deploy/_kongcheng_3d_chars_result.json')

const STYLE = [
  '电影级写实三维CG人物渲染，虚幻引擎5，高精度数字人，真实人体比例和五官比例，次表面散射皮肤，真实布料褶皱。',
  '这是3D角色定妆设定图，不是真人照片。',
  '不要二次元，不要动漫大眼，不要Q版，不要洋娃娃，不要2D插画。',
].join('')

const SHEET = [
  '纯白色无缝背景，一张图左右构图。',
  '左侧：正面近身半身照（胸部以上），镜头完全正面平视，人物直视镜头，表情平静中性，闭嘴，五官清晰无遮挡。',
  '右侧：全身三视图，从左到右依次正面、左侧面、背面，站直，双臂自然垂于身侧，从头到脚完整入画，服装与左侧完全一致。',
  '不要手持道具，不要抱婴儿，不要帽子口罩墨镜挡脸，不要文字水印，不要彩色背景。',
].join('')

const TARGETS = [
  { id: 186, name: '周岚', look: '33岁中国女乘务长，成熟干练，有年龄感。中国国内航空公司乘务长制服：藏青色修身马甲（金色纽扣、肩章），白色短袖衬衫，藏青色包臀裙，黑丝，黑色浅口皮鞋。盘发。不要帽子，不要围裙。' },
  { id: 187, name: '李广发', look: '46岁中国航空公司经理，商务衬衫配西裤，微胖真实中年男性面孔。' },
  { id: 188, name: '何主管', look: '40岁中国培训基地行政，深灰西装、白衬衫、蓝领带，干练中年男性。' },
  { id: 189, name: '刘总', look: '50岁中国客户方老总，深色西装、眼镜、白衬衫、深色领带，沉稳。' },
  { id: 190, name: '周晓', look: '23岁中国试用期空姐，高挑匀称。中国国内航空公司空乘制服：藏青色短袖制服上衣配白色衬衫领，藏青色包臀裙，黑丝，黑色高跟鞋。盘发。不要帽子，不要围裙，不要服务员装，眼睛比例按真人。' },
  { id: 191, name: '方小雨', look: '30岁中国都市女性，时尚休闲装：米色毛衣、深色长裤、低跟鞋，日常淡妆。' },
  { id: 192, name: '明昇', look: '45岁中国公司老板，深灰夹克配白衬衫西裤，中年男性。' },
  { id: 193, name: '林姐', look: '32岁中国女性乘客，休闲出行装：米色开衫、白T恤、灰色长裤、运动鞋。双手空着自然下垂。' },
  { id: 194, name: '王翠兰', look: '55岁中国邻座大姐，朴素出行装：花衬衫、紫色开衫、深色长裤、平底鞋，戴眼镜，卷发。' },
  { id: 195, name: '苏然', look: '26岁中国职场女性，干练白领，浅灰衬衫、深色西装外套、直筒西裤、低跟鞋，淡妆。' },
  { id: 196, name: '郑主任', look: '50岁中国对接人，深色西装、眼镜、条纹领带，职业装中年男性。' },
  { id: 197, name: '陈棒', look: '26岁中国短视频博主，潮流休闲装：拉链卫衣、工装裤、球鞋。不要帽子，不要口罩。' },
  { id: 198, name: '顾明远', look: '48岁中国航空总部总监，深蓝西装、白衬衫、深色领带，沉稳精英。' },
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

function loadPrev() {
  try {
    return JSON.parse(fs.readFileSync(OUT, 'utf8'))
  } catch {
    return []
  }
}

const login = await api(null, 'POST', '/auth/login', { username: 'admin', password: 'admin123' })
const token = login.token
const results = loadPrev()
const doneNames = new Set(results.filter((r) => r.path).map((r) => r.name))

for (let i = 0; i < TARGETS.length; i++) {
  const t = TARGETS[i]
  if (doneNames.has(t.name)) {
    console.log('skip', t.name)
    continue
  }
  const prompt = `${t.name}，${t.look}${STYLE}${SHEET}`
  if (results.length) {
    const wait = 8000 + Math.floor(Math.random() * 10000)
    console.log('wait', wait, 'ms')
    await sleep(wait)
  }
  console.log('submit', t.name)
  try {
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
    const imgPath = done.local_path || done.image_url
    console.log('  done', done.status, imgPath)
    results.push({ ...t, image_id: submitted.id, path: imgPath, prompt })
    fs.writeFileSync(OUT, JSON.stringify(results, null, 2))
  } catch (err) {
    console.error('  FAIL', t.name, err.message)
    results.push({ ...t, error: err.message })
    fs.writeFileSync(OUT, JSON.stringify(results, null, 2))
  }
}

console.log('finished', results.filter((r) => r.path).length, '/', TARGETS.length)
