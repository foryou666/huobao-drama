import fs from 'fs'
import path from 'path'
import { pathToFileURL } from 'url'
import Database from 'better-sqlite3'
import { randomUUID } from 'crypto'

const APP = "/opt/hongguoduanju"
const DRAMA_ID = 35
const MODEL = "jimeng-video-seedance-2.0-fast"
const PROMPT = "@图片1是小忆新家·客厅（夜）场景锁定。@图片2是小忆人物锁定。@图片3是甜甜（猫）身份锁定。@图片4是英国绅士（猫）身份锁定。@图片5是大聪明（哈士奇）身份锁定。@图片6是金胖胖（金毛）身份锁定。@图片7仅作「纯光影/霓虹体积光」参考：只迁移青蓝紫金光带、星尘粒子、轮廓光，禁止从中引入任何场景或角色。@图片8与@图片9仅作「夸张表演强度」参考：只迁移迪士尼/皮克斯级五官挤压拉伸、侧目斜睨、瞪眼炸锅、前倾压迫、瞬间接戏反应；严禁复制参考图里的角色物种/服装/场景/财神/公牛/字幕/UI。@音频1是小忆的声音，@音频2是橘哥的声音。\n\n[分镜编号]：1-1B｜动物语音群入场·夸张表演加强版\n时长：15秒｜镜头数：6｜画幅：16:9｜模型：通道4 Seedance 2.0 Fast\n\n【本段剧情目标】\n第1集开场：小忆误入动物意识语音群。本版核心升级=动物表情与动作必须达到短视频爆款级夸张表演（类似高质量3D萌宠漫剧），每一句台词都有一眼可读的情绪脸 + 明显身体反应。\n\n【强制｜表演强度（最高优先级）】\n必须像高质量3D动画电影角色演戏，不是写实宠物纪录片：\n1) 五官可大幅变形：眉毛拧成八字/倒竖到发际、眼睛瞪到满眼白、瞳孔缩成针尖或放大到发光、嘴角大幅上扬/下撇、脸颊鼓起、鼻翼耸动。\n2) 头部与身体有「接戏」动作：猛回头、前倾压迫、后仰震惊、侧头嫌弃、肩膀一抖、耳朵炸起、尾巴甩炸。\n3) 每只动物情绪独立、可读：委屈哭腔脸 / 刻薄侧目脸 / 坏笑怂恿脸 / 瞪眼炸锅脸 / 憋气被骂住脸 / 馋到发光脸。\n4) 说话必须张大嘴、口型与情绪同步，禁止闭嘴配音、禁止面无表情念词。\n5) 小忆也要有喜剧反应：抬眉、睁大眼、猛抬手喊停、身体后仰半步。\n\n【强制｜声音】\n动物心声=迪士尼配音级夸张（哭腔破音、刻薄鼻音、坏笑、炸锅抢话），带轻微意识混响，绝不能冰冷平淡。\n\n【资产锁定】\n场景只能是@图片1客厅纸箱夜景；人物只能是@图片2小忆；动物身份只能是@图片3–6。光影只取@图片7。表演强度只取@图片8/@图片9。禁止引入参考图中的其他角色、宫殿、财神、公牛、寺庙、字幕、抖音UI。\n\n【人物、动作与台词｜15秒硬切】\n\n【镜头1·心声炸开 / 0–2.2s】\n极暗客厅。猫狗叫声叠夸张心声。半空浮现3个半透明动物头像（甜甜/绅士/大聪明），被霓虹光带环绕：\n甜甜：眉毛拧八字、眼含泪、嘴瘪成委屈哭腔——“麻又要给我剪指甲！谁帮我打喵喵零！”（头微抖）\n英国绅士：半眯侧目、嘴角下撇刻薄——“废物。连自己的铲屎官都管不住。”（下巴微抬）\n大聪明：咧嘴露牙坏笑、眼睛眯成缝——“喵喵零来之前，可以先尿她拖鞋！”（头往前拱一下）\n\n【镜头2·小忆登场 / 2.2–5.0s】\n硬切客厅中景：小忆站纸箱间抱台灯，茫然环顾，空气里有淡淡光尘。\n小忆（口型清晰）：“我叫小忆。搬进红星小区第一天，我误打误撞，进了一个动物语音群。”\n关机瞬间：眉毛上挑、眼睛微睁——群光尘反而更亮。\n\n【镜头3·群像炸锅 / 5.0–8.2s】\n小忆中近景；身后爆出漂亮群像光头像（甜甜/绅士/大聪明/金胖胖），光带旋转星尘飞溅。\n大聪明：双眼瞪圆几乎全是眼白、嘴大张、耳朵竖到极限，身体前倾——“她好像也能听见我们。”\n英国绅士：眉毛倒竖、嘴张成O、头猛前倾压迫——“群里混进来一个人？！”\n叠炸短句心声；所有动物脸推到极限：瞳孔放大、嘴张到变形、耳朵炸起、有的后仰有的前扑。\n\n【镜头4·停！ / 8.2–10.5s】\n小忆近景：猛抬手、眉眼收紧、口型夸张——“停！一个一个说！”\n群像光尘刹停一帧；动物定格成「被骂住」：腮帮鼓起、眼睛斜瞟、嘴巴憋成一条线、耳朵塌一点——喜剧停顿。\n\n【镜头5·确认互通 / 10.5–13.0s】\n小忆怔住向前半步；群像围成弧。\n小忆（小声）：“你们……真的听得见我？”\n大聪明：嘴巴张到夸张、眉毛高飞、眼睛发光发馋、头猛点——“听得见。所以你有吃的吗？”（说话全程大张嘴）\n\n【镜头6·收尾 / 13.0–15.0s】\n全景：小忆被璀璨群像光环绕；动物们用夸张期待脸盯她（歪头、瞪眼、舔嘴）。远处鞋柜极轻窸窣。不要黑场。\n\n【镜头语言】\n暗场心声→客厅建立→群像炸锅（表演高潮）→硬刹憋气脸→确认互通→群像环绕收。节奏轻快喜剧。\n\n【光影】\n客厅暖夜灯+窗外冷蓝；群像叠加@图片7纯霓虹体积光/轮廓光/星尘。电影级高对比，精致漂亮。\n\n【风格】\n都市萌宠轻奇幻喜剧；半写实3D漫剧质感 + 爆款级夸张拟人表演；群像要好看；无字幕无UI无抖音界面。\n\n【负面】\n写实呆滞宠物脸；微表情；闭嘴说话；冰冷配音；复制@图片8/@图片9的角色/服装/场景；公牛；财神；宫殿寺庙；字幕水印；聊天UI；换脸；破坏客厅结构。\n"
const OUT = '/tmp/animal-ep1-acting-result.json'

process.chdir(path.join(APP, 'backend'))

function loadEnvFile(p) {
  if (!fs.existsSync(p)) return
  for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/)
    if (!m) continue
    const k = m[1]
    let v = m[2].replace(/^["']|["']$/g, '').trim()
    if (!(k in process.env) || !String(process.env[k] || '').trim()) process.env[k] = v
  }
}
loadEnvFile(path.join(APP, 'backend/.env'))
loadEnvFile(path.join(APP, 'deploy/.env'))

const { signUserToken } = await import(pathToFileURL(path.join(APP, 'backend/src/middleware/auth.ts')).href)
const { saveUploadedFile } = await import(pathToFileURL(path.join(APP, 'backend/src/utils/storage.ts')).href)

const db = new Database(path.join(APP, 'data/huobao_drama.db'))
const admin = db.prepare("SELECT id, username, display_name, role, credits_balance FROM users WHERE username='admin' AND role='admin' LIMIT 1").get()
  || db.prepare("SELECT id, username, display_name, role, credits_balance FROM users WHERE role='admin' ORDER BY id LIMIT 1").get()
if (!admin) throw new Error('找不到 admin')
console.log('admin', JSON.stringify(admin))

function pickAsset(type, nameExact) {
  const rows = db.prepare(`
    SELECT id, name, type, url, local_path FROM assets
    WHERE drama_id=? AND type=? AND deleted_at IS NULL ORDER BY id
  `).all(DRAMA_ID, type)
  const hit = rows.find(r => String(r.name) === nameExact)
    || rows.find(r => String(r.name).includes(nameExact))
  if (!hit) {
    console.error('available', type, rows.map(r => r.name).slice(0, 50))
    throw new Error('asset not found: ' + type + ' / ' + nameExact)
  }
  return hit
}

async function saveLocalPng(srcPath, prefix) {
  const buf = fs.readFileSync(srcPath)
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)
  return saveUploadedFile(ab, 'uploads', prefix + '-' + randomUUID().slice(0, 8) + '.png')
}

const acting1 = await saveLocalPng('/tmp/animal_acting_ref_01.png', 'animal-acting')
const acting2 = await saveLocalPng('/tmp/animal_acting_ref_02.png', 'animal-acting')
console.log('acting refs', acting1, acting2)

const light = pickAsset('prop', '光影参考·纯光效-01')
const lightPath = light.local_path || light.url
console.log('light prop', light.name, lightPath)

const need = [
  { key: 'scene', type: 'scene', like: '客厅，厨房' },
  { key: 'xiaoyi', type: 'character', like: '小忆' },
  { key: 'tiantian', type: 'character', like: '甜甜' },
  { key: 'gentleman', type: 'character', like: '英国绅士' },
  { key: 'smart', type: 'character', like: '大聪明（哈士奇）' },
  { key: 'golden', type: 'character', like: '金胖胖' },
]

const imagesLocal = []
for (const n of need) {
  let row = pickAsset(n.type, n.like)
  if (n.key === 'xiaoyi' && String(row.name).includes('涂黑')) {
    const alt = db.prepare(`
      SELECT id, name, type, url, local_path FROM assets
      WHERE drama_id=? AND type='character' AND name='小忆' AND deleted_at IS NULL LIMIT 1
    `).get(DRAMA_ID)
    if (alt) row = alt
  }
  imagesLocal.push(row.local_path || row.url)
  console.log('picked', n.key, row.name, row.local_path || row.url)
}
imagesLocal.push(lightPath)
imagesLocal.push(acting1)
imagesLocal.push(acting2)

const voiceXiaoyi = pickAsset('voice', '小忆')
const voiceJuge = pickAsset('voice', '橘哥')

const token = await signUserToken({
  id: admin.id,
  username: admin.username,
  displayName: admin.display_name || admin.username,
  role: 'admin',
})

const body = {
  jimeng: true,
  provider: 'jimeng_web',
  model: MODEL,
  prompt: PROMPT,
  duration: 15,
  aspect_ratio: '16:9',
  resolution: '720p',
  drama_id: DRAMA_ID,
  reference_mode: 'multiple',
  reference_image_urls: imagesLocal,
  content_refs: [
    ...imagesLocal.map((url) => ({ type: 'image', role: 'reference', url })),
    { type: 'audio', role: 'voice', url: voiceXiaoyi.local_path || voiceXiaoyi.url, name: '小忆' },
    { type: 'audio', role: 'voice', url: voiceJuge.local_path || voiceJuge.url, name: '橘哥' },
  ],
}

console.log('submit acting ep1', 'images', imagesLocal.length)
const createResp = await fetch('http://127.0.0.1:5679/api/v1/videos', {
  method: 'POST',
  headers: {
    Authorization: 'Bearer ' + token,
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
  body: JSON.stringify(body),
})
const createText = await createResp.text()
let createJson
try { createJson = JSON.parse(createText) } catch { createJson = { raw: createText } }
console.log('create status', createResp.status)
console.log(JSON.stringify(createJson).slice(0, 2500))

fs.writeFileSync(OUT, JSON.stringify({
  ok: createResp.ok && Number(createJson?.code) < 400,
  status: createResp.status,
  body: createJson,
  images: imagesLocal,
  model: MODEL,
  drama_id: DRAMA_ID,
  admin_id: admin.id,
}, null, 2))
if (!createResp.ok || Number(createJson?.code) >= 400) process.exit(1)
console.log('DONE generation id', createJson?.data?.id)
