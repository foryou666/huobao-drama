import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const root = path.dirname(fileURLToPath(import.meta.url))
const BASE = 'http://localhost:5679/api/v1'

const ASSETS = {
  cabin: { url: 'static/images/5e6325f9-ee8f-4c29-bfb1-13f35ca47969.png', label: '飞机经济舱客舱' },
  suran: { url: 'static/images/b50f9442-e5f7-402b-a86a-df4d91f88d2b.png', label: '苏然' },
  zhouxiao: { url: 'static/images/358c83eb-be47-4d71-ba85-e891170963fe.png', label: '周晓' },
  coffee: { url: 'static/images/27fff57e-fb1f-4961-9911-55db1e1f90e7.png', label: '咖啡杯' },
  note: { url: 'static/images/d7d983cc-d505-4429-bf11-189bab5d06eb.png', label: '黄色便利贴' },
  pillow: { url: 'static/images/1268fe56-ccab-4860-84c1-25beb264a109.png', label: '充气颈枕' },
  mask: { url: 'static/images/80d1186c-3088-4d84-806f-5a023e2ebeee.png', label: '蒸汽眼罩' },
}

function refs(...keys) {
  return keys.map((key, i) => ({
    type: 'image',
    role: 'reference_image',
    label: ASSETS[key].label,
    url: ASSETS[key].url,
    index: i + 1,
  }))
}

const STYLE = `[视觉特效/UI]
无 UI、无字幕。无特效。无BGM。

[光影氛围]
客舱白天冷白顶灯，过道窄、餐车反光。周晓假笑高光发腻，苏然侧脸偏冷。

[风格]
三维CG动画电影、横屏16:9、皮克斯级五官挤压拉伸、短剧癫感、节奏极快、台词驱动。禁止真人实拍、禁止竖屏、禁止风景空镜、禁止无台词气氛镜头。每个镜头必须有台词或立刻接台词。角色五官身份锁定参考图，渲染成3D电影角色。`

const SHOTS = [
  {
    code: '1-1A',
    duration: 15,
    assets: ['cabin', 'suran', 'zhouxiao', 'coffee'],
    header: '@图片1是飞机经济舱客舱（3D场景锁定）。@图片2是苏然。@图片3是周晓。@图片4是热咖啡杯（只作泼溅道具）。',
    prompt: `[分镜编号]：1-1A｜泼咖啡·先看自己袖口
时长：约 14-15s｜镜头数：6 个｜画幅：16:9 横屏｜3D

[场景空间]
日，内景，H航经济舱过道。餐车卡在苏然座位旁。第一帧就泼咖啡，不许起飞空镜。

[人物站位与轴线]
苏然：靠窗坐，左袖被浇湿，不吼，眼神冷。
周晓：过道侧，空乘制服，职业假笑拉满，先看自己袖口。
轴线：托盘—袖口—两人正反打，硬切。

[人物、动作与台词]
【镜头1·托盘撞肘泼咖啡 / 近景】
【35mm｜侧机位｜常速硬切｜前景托盘，中景热咖啡浇上苏然左袖｜焦点锁袖口】
周晓（画外，尖、假惊讶）：“哎呀。”

【镜头2·苏然看袖管 / 近景】
【85mm｜正面偏侧拍苏然｜常速定机｜中景她没叫，抬手看袖管往下淌，眉眼像刀｜焦点锁苏然眼睛】

【镜头3·周晓先看自己袖口 / 近景】
【85mm｜俯侧拍周晓｜常速定机｜中景她先低头看自己制服袖口——干净，松一口气，假笑立刻挂上｜焦点锁袖口再锁假笑】

【镜头4·手滑了 / 中近景】
【50mm｜侧机位｜常速定机｜中景周晓抽纸巾递过去，声音又轻又甜｜焦点锁周晓嘴】
周晓（假笑，轻描淡写）：“不好意思啊，手滑了。”

【镜头5·苏然不接 / 近景】
【85mm｜拍苏然｜常速轻推｜前景纸巾虚化，她不接，目光钉周晓｜焦点锁苏然】
苏然（冷，字字清楚）：“你连看都没看我一眼。”

【镜头6·周晓反咬 / 近景收尾】
【85mm｜微仰拍周晓｜常速定机｜假笑更大，音量突然拔高｜焦点锁周晓】
周晓（拔高，理直气壮）：“看了呀。您袖子上，这不是擦着呢嘛。”

[镜头语言]
泼咖啡 → 看袖 → 周晓先看自己 → 手滑了 → 苏然冷刺 → 周晓反咬。

${STYLE}`,
  },
  {
    code: '1-1B',
    duration: 15,
    assets: ['cabin', 'suran', 'zhouxiao'],
    header: '@图片1是飞机经济舱客舱（3D场景锁定）。@图片2是苏然。@图片3是周晓。',
    prompt: `[分镜编号]：1-1B｜制服没脏·碾鞋尖·体面
时长：约 14-15s｜镜头数：7 个｜画幅：16:9 横屏｜3D

[场景空间]
同一客舱过道。苏然左袖仍湿。周晓推车要走。节奏继续癫快，禁止舷窗风景空镜。

[人物站位与轴线]
苏然坐着抬头刺她；周晓站过道，笑着推车碾过鞋尖后回头甩一句。
轴线：两人正反打，最后收在舱壁标语。

[人物、动作与台词]
【镜头1·苏然点破 / 近景】
【85mm｜正面偏侧拍苏然｜常速定机｜湿袖在画下沿，她语速稳｜焦点锁苏然】
苏然（冷）：“你先看的是你自己的袖子。你先确认，你的制服没脏。”

【镜头2·周晓找补 / 近景】
【85mm｜拍周晓｜常速定机｜假笑卡住半秒，眼睛乱飘｜焦点锁周晓】
周晓（心虚还要甜）：“……我这不是怕耽误您时间嘛。”

【镜头3·苏然再刺 / 近景】
【85mm｜拍苏然｜常速轻推｜一字一句往外捅｜焦点锁嘴与眼】
苏然：“我的袖子脏了，你不在乎。你的制服脏了，你要重洗。”

【镜头4·车碾鞋尖 / 中近景】
【50mm｜侧低机位｜常速硬切｜前景鞋尖，中景餐车轮碾过去，周晓笑着往前推｜焦点锁鞋与车轮】
周晓笑了一下，推着车走。

【镜头5·回头甩毯子 / 中景】
【50mm｜过道跟拍周晓回头｜常速定机｜她回头，音量又拔高，没等回答就转走｜焦点锁周晓】
周晓（回头，假关心）：“女士，要不要给您换条毯子？这样湿着，容易着凉。”

【镜头6·按灭郑主任来电 / 特写】
【100mm｜拍口袋手机｜常速快推｜屏幕亮着：通话中 郑主任｜她按灭塞回去｜焦点锁屏幕名字】

【镜头7·舱壁标语 / 近景收尾】
【85mm｜苏然抬头看舱壁｜常速定机｜舱壁大字：H航·让每一次抵达都体面｜焦点锁标语与苏然冷眼】
苏然（极低，对自己）：“体面。”

[镜头语言]
点破袖口 → 周晓找补 → 再刺 → 碾鞋 → 假关心毯子 → 按灭总部来电 → 标语收尾。

${STYLE}`,
  },
  {
    code: '1-2A',
    duration: 15,
    assets: ['cabin', 'suran', 'zhouxiao', 'note', 'pillow', 'mask'],
    header: '@图片1是飞机经济舱客舱（3D场景锁定）。@图片2是苏然。@图片3是周晓。@图片4是黄色便利贴（红字：发餐时不用叫醒我，谢谢）。@图片5是充气颈枕。@图片6是蒸汽眼罩。',
    prompt: `[分镜编号]：1-2A｜便签十个字·照烧汁叫醒
时长：约 14-15s｜镜头数：6 个｜画幅：16:9 横屏｜3D

[场景空间]
同一客舱座位。动作压缩成快剪：写、贴、戴枕、拉眼罩，立刻被敲醒。不许引擎空镜。

[人物站位与轴线]
苏然坐位完成拒绝仪式；周晓端餐盒弯腰，标准假笑贴脸。
轴线：便签—眼罩—周晓嘴。

[人物、动作与台词]
【镜头1·撕便签写十个字 / 特写】
【100mm｜俯拍手｜常速快切｜黄便签红字：发餐时不用叫醒我，谢谢｜焦点锁字】
苏然（低声，边写边说）：“发餐时不用叫醒我，谢谢。”

【镜头2·压进口袋戴枕拉眼罩 / 中近景】
【50mm｜侧机位｜常速快切｜她把便签压实进座椅袋，套上颈枕，眼罩拉死｜焦点锁苏然】

【镜头3·肩上三下 / 近景】
【85mm｜肩部特写接苏然睁一只眼｜常速硬切｜一只手在肩上敲三下｜焦点锁眼】

【镜头4·周晓贴脸推销 / 近景】
【85mm｜微俯拍周晓｜常速定机｜她端餐盒弯腰，假笑标准到发癫｜焦点锁周晓嘴】
周晓（拔高，热情过载）：“女士，请问您需要什么餐点？我们有牛肉饭，也有鸡肉饭。”

【镜头5·继续推销 / 近景】
【85mm｜继续拍周晓｜常速轻推｜她把餐盒往前送半寸｜焦点锁餐盒与笑】
周晓（更甜）：“今天牛肉饭是照烧汁的，很多客人都说好吃。”

【镜头6·苏然指便签 / 中近景收尾】
【50mm｜侧拍苏然伸手指座椅袋黄便签｜常速定机｜她不说话，只指｜焦点锁手指与便签】

[镜头语言]
写便签口述 → 戴枕拉罩 → 敲肩 → 周晓推销餐点 → 照烧汁 → 苏然指便签。

${STYLE}`,
  },
  {
    code: '1-2B',
    duration: 15,
    assets: ['cabin', 'suran', 'zhouxiao', 'note'],
    header: '@图片1是飞机经济舱客舱（3D场景锁定）。@图片2是苏然。@图片3是周晓。@图片4是黄色便利贴（贴在座椅袋上）。',
    prompt: `[分镜编号]：1-2B｜一会儿再过来·偷拍
时长：约 14-15s｜镜头数：6 个｜画幅：16:9 横屏｜3D

[场景空间]
过道与苏然座位。周晓看完便签，口头答应，转身就掏手机偷拍。癫在假笑和阴测之间切换。禁止无声空过道。

[人物站位与轴线]
周晓弯腰看便签→直起身答应→走两步回头→手机取景框锁苏然脸。
轴线：便签—周晓假笑—手机屏幕里的苏然。

[人物、动作与台词]
【镜头1·周晓看便签愣半秒 / 近景】
【85mm｜俯侧拍周晓低头看黄便签｜常速定机｜假笑裂开半秒｜焦点锁周晓眼】

【镜头2·口头答应 / 近景】
【85mm｜拍周晓｜常速定机｜笑又挂回去，点头过快｜焦点锁嘴】
周晓（连声，敷衍）：“好的好的。那您先歇着，我一会儿再过来。”

【镜头3·苏然闭眼 / 近景】
【85mm｜拍苏然拉回眼罩闭眼｜常速定机｜她一动不动｜焦点锁苏然】

【镜头4·走两步回头 / 中景】
【50mm｜过道侧拍周晓｜常速跟拍｜她直起身走两步，猛回头，眼神发阴｜焦点锁周晓】
周晓（低、咬牙，对自己）：“一会儿再过来。”

【镜头5·掏手机 / 近景】
【85mm｜拍手｜常速快切｜餐盒换左手，右手从围裙口袋掏出手机举起｜焦点锁手机】

【镜头6·取景框锁脸 / 特写收尾】
【100mm｜手机屏幕取景框把苏然脸框在正中｜常速慢推｜周晓嘴角抽一下｜焦点锁屏幕里的苏然】
周晓（极轻，阴笑）：“装睡是吧。”

[镜头语言]
看便签 → 好的好的 → 苏然闭眼 → 回头 → 掏手机 → 取景框锁脸。

${STYLE}`,
  },
]

async function req(pathname, { method = 'GET', token, body } = {}) {
  const headers = { 'Content-Type': 'application/json' }
  if (token) headers.Authorization = `Bearer ${token}`
  const res = await fetch(`${BASE}${pathname}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  })
  const text = await res.text()
  let json
  try {
    json = text ? JSON.parse(text) : {}
  } catch {
    throw new Error(`非JSON ${res.status} ${pathname}: ${text.slice(0, 180)}`)
  }
  if (!res.ok || (json.code && json.code >= 400)) {
    throw new Error(json.message || `${res.status} ${pathname}`)
  }
  return json.data ?? json
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms))
}

const ep1 = fs.readFileSync(path.join(root, '_kongcheng_script_ep1.txt'), 'utf8')
const login = await req('/auth/login', { method: 'POST', body: { username: 'admin', password: 'admin123' } })
const token = login.token
const drama = await req('/dramas/14?workbench=1', { token })
const ep = (drama.episodes || []).find((e) => Number(e.episode_number) === 1)
if (!ep) throw new Error('missing episode 1')
console.log('episode', ep.id, 'video_config', ep.video_config_id)

await req(`/episodes/${ep.id}`, {
  method: 'PUT',
  token,
  body: { content: ep1, script_content: ep1 },
})
console.log('updated ep1 script', ep1.length)

const opts = await req('/videos/spark-hub-options', { token })
const configId = opts.config_id
if (!configId) throw new Error('no spark hub config')
console.log('spark config', configId)

const submitted = []
for (const shot of SHOTS) {
  const contentRefs = refs(...shot.assets)
  const body = {
    prompt: `${shot.header}\n${shot.prompt}`,
    spark_hub: true,
    config_id: configId,
    model: 'doubao_seedance_2',
    resolution: '480p',
    duration: shot.duration,
    aspect_ratio: '16:9',
    drama_id: 14,
    episode_id: ep.id,
    episode_number: 1,
    reference_mode: 'multiple',
    reference_image_urls: contentRefs.map((r) => r.url),
    content_refs: contentRefs,
    studio_submit_grace: true,
    submit_grace_sec: 8,
  }
  const row = await req('/videos', { method: 'POST', token, body })
  submitted.push({ code: shot.code, id: row.id, status: row.status, provider: row.provider, config_id: row.config_id })
  console.log('submitted', shot.code, 'id', row.id, 'status', row.status, 'provider', row.provider, 'config', row.config_id, 'prompt_len', body.prompt.length)
  if (row.provider !== 'spark_hub') {
    throw new Error(`expected spark_hub, got ${row.provider} config=${row.config_id}`)
  }
  if (shot !== SHOTS[SHOTS.length - 1]) {
    console.log('wait 62s for submit throttle')
    await sleep(62000)
  }
}

fs.writeFileSync(path.join(root, '_kongcheng_ep1_jobs.json'), JSON.stringify(submitted, null, 2))
console.log('jobs', submitted)

const ids = submitted.map((s) => s.id)
const deadline = Date.now() + 18 * 60 * 1000
while (Date.now() < deadline) {
  await sleep(8000)
  const rows = []
  for (const id of ids) {
    rows.push(await req(`/videos/${id}`, { token }))
  }
  const line = rows.map((r) => `#${r.id}:${r.status}`).join(' ')
  console.log(new Date().toISOString(), line)
  if (rows.every((r) => r.status === 'completed' || r.status === 'failed' || r.status === 'cancelled')) {
    for (const r of rows) {
      console.log('FINAL', r.id, r.status, r.error_msg || r.video_url || '')
    }
    break
  }
}
