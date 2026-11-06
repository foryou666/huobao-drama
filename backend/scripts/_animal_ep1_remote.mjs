import fs from 'fs'
import path from 'path'
import { pathToFileURL } from 'url'
import Database from 'better-sqlite3'
import { randomUUID } from 'crypto'

const APP = "/opt/hongguoduanju"
const DRAMA_ID = 35
const MODEL = "jimeng-video-seedance-2.0-fast"
const PROMPT = "@图片1是小忆新家·客厅（夜），@图片2是小忆，@图片3是甜甜（猫），@图片4是英国绅士（猫），@图片5是大聪明（哈士奇），@图片6是金胖胖（金毛），@图片7是橘哥（橘猫）。@图片8与@图片9仅作「动物群光影/群像呈现」风格参考：半空悬浮的拟人化动物头像被青蓝紫金霓虹光带与星尘粒子环绕，电影级体积光、轮廓光、暖冷对比；不要复制参考图构图里的人物姿势，只迁移光影与群像美感。@音频1是小忆的声音，@音频2是橘哥的声音。\n\n[分镜编号]：1-1A｜动物语音群入场·群里混进一个人\n时长：15秒｜镜头数：6｜画幅：16:9｜模型：通道4 Seedance 2.0 Fast\n\n【本段剧情目标】\n完成第1集开场：小忆刚搬进新家，误入动物意识语音群；动物群心声从冰冷变成夸张拟人化情感爆发；视觉上用「漂亮动物群光效」呈现群像，而不是干巴巴的旁白。\n\n【强制风格升级｜声音】\n- 所有动物群内心声必须超级夸张、感情饱满，像迪士尼/皮克斯动画电影配音，绝不能冰冷、平淡、机械、播音腔。\n- 每句台词都要有明显情绪起伏：委屈哭腔、刻薄嫌弃、坏笑怂恿、惊讶炸锅、急促抢话。\n- 音色带轻微空间混响（意识语音感），但情绪要热、要活、要夸张。\n- 小忆现实对白自然、带慌乱与惊讶；动物说话时同步张嘴/龇牙/眉毛眼型变化，不可闭嘴配音。\n\n【强制风格升级｜表情】\n- 动物表情必须极端拟人化、迪士尼级夸张：五官全开——眉毛上下挑、眼白可见、瞳孔放大缩小、嘴角大幅变形、鼻翼耸动、耳朵/尾巴配合情绪。\n- 禁止呆滞写实猫狗脸；要「能演戏的卡通动物五官」，但仍保持各自毛色与品种可识别。\n- 群像瞬间：每只动物都有独立情绪（惊、馋、嫌弃、兴奋），不要同一张冷脸复制。\n\n【强制风格升级｜动物群画面】\n- 「动物群」出现时，必须漂亮：参考@图片8/@图片9光影——悬浮半透明动物头像、霓虹光带（青蓝/紫金/暖橙）、细碎星尘粒子、体积光与轮廓光、对客厅与小忆面部形成染色。\n- 群像要有电影级美感与层次，不要廉价UI聊天框；不出现字幕、弹幕、手机聊天界面。\n- 现实客厅保持可辨：搬家纸箱、暖色夜灯、窗外城市夜景；魔法光效叠在真实家居之上（轻奇幻）。\n\n【资产锁定】\n场景：@图片1 夜间开放式客厅+厨房，刚搬家纸箱堆在中央。\n人物：@图片2 小忆（白T+浅蓝牛仔裤+白运动鞋，长发）。\n群像动物头像：@图片3甜甜、@图片4英国绅士、@图片5大聪明、@图片6金胖胖；橘哥@图片7本段尾声低沉入场（可先只闻声）。\n光影风格：@图片8/@图片9。\n\n【人物、动作与台词｜15秒内硬切推进】\n\n【镜头1·黑场心声炸开 / 0–2.2s】\n近黑场或极暗客厅剪影。先听到真实猫叫狗叫此起彼伏，随即叠上夸张拟人化群内心声（带混响）：\n甜甜（哭腔、委屈到破音）：“麻又要给我剪指甲！谁帮我打喵喵零！”\n英国绅士（刻薄、鼻音嫌弃到夸张）：“废物。连自己的铲屎官都管不住。”\n大聪明（坏笑、怂恿、得意）：“喵喵零来之前，可以先尿她拖鞋！”\n画面：半空浮现3–4个半透明动物头像，被青蓝紫金光带环绕，表情超级夸张（甜甜眼含泪花眉毛拧成八字；绅士眉毛挑到天上嘴角鄙夷；大聪明咧嘴坏笑露牙）。\n\n【镜头2·画面亮起·小忆登场 / 2.2–5.0s】\n硬切客厅全景→中景。灯光亮起：小忆站在搬家纸箱中间，怀里抱着台灯，茫然环顾；屋里没有实体猫狗，但空气中仍残留淡淡群像光尘。\n小忆（对镜头/自语，口型清晰）：“我叫小忆。搬进红星小区第一天，我误打误撞，进了一个动物语音群。”\n她掏出手机直接关机；群内心声却没有消失——光尘反而更亮一点。\n\n【镜头3·群像炸锅 / 5.0–8.2s】\n中近景：小忆正面；她身后与两侧爆出漂亮的动物群光像（甜甜/绅士/大聪明/金胖胖），霓虹光带旋转、星尘飞溅，染亮她头发与白T轮廓光。\n大聪明（震惊又兴奋，眼睛瞪圆）：“她好像也能听见我们。”\n英国绅士（夸张惊愕，眉毛倒竖）：“群里混进来一个人？！”\n瞬间十几道心声叠炸（短促抢话，情绪炸裂）：“人？！”“她有罐罐吗？！”“她会不会抓猫？！”\n动物头像表情全部推到极限：瞳孔放大、嘴大张、耳朵竖起。\n\n【镜头4·停！ / 8.2–10.5s】\n小忆近景：她猛地抬手，表情又慌又硬。\n小忆（大声、口型夸张）：“停！一个一个说！”\n所有动物心声与光带同时“刹停”一帧——光尘静止、动物表情定格成“被骂住”的夸张憋气脸。\n\n【镜头5·确认互通 / 10.5–13.0s】\n双人关系中景：小忆怔住，向前半步；群像光头像缓缓围成弧形漂在她周围，光影更柔但更美。\n小忆（小声、难以置信）：“你们……真的听得见我？”\n大聪明（哈士奇头像，嘴巴大张、眉毛上扬、眼神发亮到发馋）：“听得见。所以你有吃的吗？”\n说台词时必须有清晰夸张张嘴与五官表演。\n\n【镜头6·收尾悬念 / 13.0–15.0s】\n全景收：小忆被漂亮的动物群光像环绕，客厅纸箱与夜景清晰；群像光效璀璨但不刺眼。远处鞋柜方向传来极轻窸窣（为老鼠埋线，不完整露鼠）。尾帧停在：小忆茫然看向空中群像，动物们夸张期待地盯着她——为下一段抓鼠铺垫。不要黑场淡出。\n\n【镜头语言】\n黑场心声 → 客厅建立+小忆自我介绍 → 群像光效炸锅 → 「停」硬刹 → 确认互通 → 群像环绕收尾。\n景别：暗场/全景 → 中景 → 中近景群像 → 近景命令 → 中近景对话 → 全景收。\n节奏轻快喜剧，不拖沓；每镜一个动作重点。\n\n【光影氛围】\n室内暖色家居夜灯 + 窗外冷蓝夜景；动物群出现时叠加@图片8/@图片9式青蓝紫金霓虹体积光、轮廓光、星尘粒子与玻璃茶几微弱反射。高对比电影感，精致、漂亮、贵气，禁止廉价滤镜。\n\n【风格】\n都市萌宠治愈轻喜剧、轻奇幻、半写实3D漫剧质感 + 迪士尼级夸张拟人表情与配音情绪；群像呈现要“好看到想截图”；无字幕、无UI聊天框、无背景音乐压过人声。\n\n【负面】\n冰冷无感情的动物配音；呆滞写实动物脸；闭嘴说话；廉价聊天UI；字幕水印；恐怖血腥；换脸；破坏客厅空间结构；复制参考图姿势。\n"
const OUT = '/tmp/animal-ep1-admin-result.json'
const LIGHT1 = '/tmp/animal_group_light_ref.png'
const LIGHT2 = '/tmp/animal_group_light_ref2.png'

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
if (!admin) throw new Error('线上找不到 admin 用户')
console.log('admin', JSON.stringify(admin))

function pickAsset(type, nameExact) {
  const rows = db.prepare(`
    SELECT id, name, type, url, local_path FROM assets
    WHERE drama_id=? AND type=? AND deleted_at IS NULL ORDER BY id
  `).all(DRAMA_ID, type)
  const hit = rows.find(r => String(r.name) === nameExact)
    || rows.find(r => String(r.name).includes(nameExact))
  if (!hit) {
    console.error('available', type, rows.map(r => r.name).slice(0, 40))
    throw new Error('asset not found: ' + type + ' / ' + nameExact)
  }
  return hit
}

async function saveLocalPng(srcPath, prefix) {
  const buf = fs.readFileSync(srcPath)
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)
  const local = await saveUploadedFile(ab, 'uploads', prefix + '-' + randomUUID().slice(0, 8) + '.png')
  return local
}

const light1 = await saveLocalPng(LIGHT1, 'animal-group-light')
const light2 = await saveLocalPng(LIGHT2, 'animal-group-light2')
console.log('light refs saved', light1, light2)

const need = [
  { key: 'scene', type: 'scene', like: '客厅，厨房' },
  { key: 'xiaoyi', type: 'character', like: '小忆' },
  { key: 'tiantian', type: 'character', like: '甜甜' },
  { key: 'gentleman', type: 'character', like: '英国绅士' },
  { key: 'smart', type: 'character', like: '大聪明（哈士奇）' },
  { key: 'golden', type: 'character', like: '金胖胖' },
  { key: 'juge', type: 'character', like: '橘哥（长寿）' },
]

const imagesLocal = []
for (const n of need) {
  const row = pickAsset(n.type, n.like)
  // skip face-black xiaoyi if exact match failed to wrong one
  if (n.key === 'xiaoyi' && String(row.name).includes('涂黑')) {
    const alt = db.prepare(`
      SELECT id, name, type, url, local_path FROM assets
      WHERE drama_id=? AND type='character' AND name='小忆' AND deleted_at IS NULL LIMIT 1
    `).get(DRAMA_ID)
    if (alt) {
      imagesLocal.push(alt.local_path || alt.url)
      console.log('picked', n.key, alt.name, alt.local_path || alt.url)
      continue
    }
  }
  imagesLocal.push(row.local_path || row.url)
  console.log('picked', n.key, row.name, row.local_path || row.url)
}
imagesLocal.push(light1)
imagesLocal.push(light2)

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

console.log('submit ep1 as', admin.username, 'drama', DRAMA_ID, 'images', imagesLocal.length)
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
console.log(JSON.stringify(createJson).slice(0, 2000))

fs.writeFileSync(OUT, JSON.stringify({
  ok: createResp.ok && createJson?.success !== false,
  status: createResp.status,
  body: createJson,
  images: imagesLocal,
  model: MODEL,
  drama_id: DRAMA_ID,
  admin_id: admin.id,
}, null, 2))
if (!createResp.ok || createJson?.success === false) process.exit(1)
console.log('DONE generation id', createJson?.data?.id || createJson?.id)
