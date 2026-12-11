/**
 * 形象成片 · 通道14 Qwen-Image 2.1 白底四视图。
 * 用法: node deploy/gen-enterprise-ip-sheets.mjs <seriesId|all> [角色名]
 * 成片下载到 C:\lingjing\形象成片\待确认资产
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { Client } from 'ssh2'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const envText = fs.readFileSync(path.join(root, 'deploy', '.env')).toString('latin1')
for (const line of envText.split(/\r?\n/)) {
  const m = line.match(/^([^#=]+)=(.*)$/)
  if (m && !process.env[m[1].trim()]) process.env[m[1].trim()] = m[2].trim()
}

const APP_DIR = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'
const OUT_ROOT = String.raw`C:\lingjing\形象成片\待确认资产`
const SITE = 'https://ai.weikuaiche.cn'

const SHEET = [
  '16:9横幅，纯白底，没有地面，没有墙。这是四张实拍照片从左到右贴成一排，照片之间是干净的白缝，互不遮挡。',
  '第一张必须是胸像特写：裁到胸口，脸占满这一张，正面平视，闭唇，额头和鼻翼毛孔清楚。禁止第一张画成全身。',
  '第二张全身正面，第三张全身左侧面，第四张全身背面。这三张一样高，脚尖对齐，双手下垂，不拿东西。',
  '四张是同一个人、同一张脸、同一套衣服、同一个发型。人物是实心的，边缘干净。',
  '禁止重影，禁止半透明，禁止叠化，禁止残影，禁止第五个人，禁止四个都画成全身。',
  '超写实摄影，自然光，小麦色到浅棕皮肤，能看见毛孔和麻布经纬。不是插画，不是3D，不是卡通，不是牛仔布。',
  '禁止文字、水印、边框、色卡、戏曲脸谱、游戏盔甲。',
].join('')

const ANIMAL = [
  '16:9横幅，纯白底。四张实拍从左到右贴成一排，中间是白缝，互不遮挡。',
  '第一张必须是头部特写，毛发或鳞片根根可见。右边三张才是全身正面、左侧面、背面，一样大，四肢着地。',
  '禁止重影，禁止半透明，禁止四个都画成全身。不要文字，不要水印，不要边框，不要衣服，不是卡通。',
].join('')

const seriesList = [
  ['qujing', '01-取经班底', [
    ['孙悟空', '三十出头的男性。短而密的灰褐毛发盖住头皮和脸颊，眉骨高，琥珀色眼睛，鼻头和嘴唇的皮肤能看见毛孔。额上一圈没有花纹的细铁箍，四张照片的铁箍必须一样。靛蓝麻布短褐，深色绑腿，布靴。不要金箍棒，不要戏曲脸谱。'],
    ['唐僧', '三十二岁男子，四张都是光头，头皮毛孔可见，眉目清瘦。灰褐麻布僧袍，外罩深棕色直裰，布鞋。没有锦缎，没有念珠。'],
    ['猪八戒', '四十岁壮硕男子。第一张特写必须看清写实猪相：宽吻、大耳、浅棕皮肤上的毛孔和皱纹。不是粉红卡通猪。褐麻布短褂，大肚子，深色裤子，布鞋。'],
    ['沙僧', '三十六岁，肩宽，深棕色皮肤，络腮短须，厚唇，毛孔清楚。棕色麻布僧衣，布鞋。不是蓝脸，不挂骷髅。'],
    ['白龙马', '一匹真实白马。第一张必须是马头特写，右边才是全身正面、侧面、背面。毛流根根可见，浅灰蹄，简单素皮缰绳。这是马，不是人，没有龙角。', 'animal'],
    ['牛魔王', '四十五岁魁梧男子，两只短牛角是真实骨质，从黑发间伸出，四张照片的角位置一样。小麦色皮肤，络腮胡。深褐麻布宽袍，布靴。'],
    ['铁扇公主', '三十岁女子，鹅蛋脸，黑发低髻，眼型自然，毛孔可见。深青绿交领麻布裙，布鞋。不拿扇。'],
    ['红孩儿', '十二岁男孩，短发，不是女孩，不要双丫髻，不要红头绳。圆脸，小麦色皮肤。赤色麻布短衣，深色裤子，布鞋。不是红脸，不踩风火轮。'],
  ]],
  ['hanmo', '02-汉末幕僚', [
    ['诸葛亮', '二十八岁瘦长脸，眉目清，黑发束素布巾。灰蓝交领长袍，布鞋。不拿羽扇，不穿鹤氅。'],
    ['关羽', '四十岁，长脸，长髯是真实胡须，小麦色偏深，眉眼狭长。深绿色布长袍，布靴。不是神像，没有香火，没有靠旗。'],
    ['张飞', '三十五岁，额宽，眉粗，络腮，皮肤小麦色不是涂黑。黑布短褐，深色裤，布靴。'],
    ['刘备', '四十岁，耳大面长，短须，神情平静。灰布头巾，深色长袍，布鞋。'],
    ['曹操', '四十五岁，短须，颧骨清楚，目光稳。深色便袍，布鞋。不是戏曲白脸。'],
    ['赵云', '二十五岁，剑眉，肤色浅小麦，短须很淡。银灰色布袍，不是亮银甲，布靴。'],
    ['吕布', '二十八岁，五官端正但不是明星模板，束发。深红布袍，布靴。不拿画戟，不穿金甲。'],
    ['周瑜', '二十七岁，清瘦，下颌线清楚。青灰长袍，布巾，布鞋。'],
    ['司马懿', '五十岁，瘦，高颧骨，灰白短须，眼角有纹。深色直裰，布鞋。'],
    ['貂蝉', '二十岁女子，明眸，低髻，肤色小麦色。浅灰粉交领裙，布鞋。衣着完整，姿态端正。'],
  ]],
  ['liangshan', '03-梁山班底', [
    ['鲁智深', '三十八岁，胖大，光头，络腮短茬，脖子粗。褐布僧衣，布鞋。不要满身花绣。'],
    ['武松', '二十八岁，身长，眉目刚，下颌紧。褐布短打，绑腿，布鞋。'],
    ['宋江', '三十六岁，肤色深小麦不是涂黑，短须，眉眼平。深色圆领吏袍，布鞋。'],
    ['吴用', '四十岁，瘦，山羊胡，眼细。青布长袍，布巾，布鞋。'],
    ['林冲', '三十岁，眉浓，眼圆，浅小麦色，短须。深色教头短打，布靴。衣服完整干净。'],
    ['李逵', '三十岁，深棕色皮肤，短发略乱，身粗。褐布短打，布鞋。'],
  ]],
  ['daguan', '04-大观园', [
    ['王熙凤', '二十八岁女子，眉眼利落，高髻但只有少量木簪，没有凤冠珠翠。石青交领袄裙，布鞋。'],
    ['刘姥姥', '六十岁乡村老太太，皱纹和老年斑可见，褐布袄，头上包深色布巾。'],
    ['薛宝钗', '二十二岁女子，圆脸，肌肤细但仍有毛孔。低髻，浅杏布裙，颈间一条细链小锁。'],
    ['史湘云', '二十岁女子，圆脸，眉眼开朗，闭唇。红褐比甲，布鞋，发髻利落。'],
    ['贾宝玉', '十八岁男子，眉清，束发，没有女子发饰。石青箭袖布袍，布靴。'],
    ['林黛玉', '十八岁女子，瘦，眉尖，有血色不是惨白。浅青布裙，简单发髻。'],
  ]],
  ['fengshen', '05-封神班底', [
    ['哪吒', '十二岁男孩，小麦色，双髻扎红布。红布短衣，深色裤，布鞋。不踩风火轮，没有莲花，没有混天绫飘出画面。'],
    ['杨戬', '二十四岁男子，额心一条闭合的细痕，黑发高束。深色猎装布衣，布靴。不穿银甲，不拿三尖刀。'],
    ['姜子牙', '七十岁，白须，鱼尾纹清楚。灰布道袍，布鞋。不拿旗。'],
    ['雷震子', '十六岁少年，小麦色人脸，肩臂连着一双真实短羽翼，能看见羽轴。青布短衣。不是鸟嘴面具。'],
    ['敖丙', '二十岁男子，黑发，浅小麦色，鬓角有几片细鳞。青灰长袍，布鞋。不是白发，不是蓝皮肤。'],
  ]],
  ['yangjia', '06-天波府', [
    ['穆桂英', '二十六岁女子，眉眼英气，头发束成马尾。暗红窄袖布袍，布靴。不是戏曲头面。'],
    ['佘太君', '六十五岁女子，皱纹，银丝包髻。深色布袍，布鞋。不是戏服。'],
    ['杨六郎', '四十岁，方脸，短须。深色武人布袍，布靴。'],
    ['杨宗保', '二十岁，青年，眉目清。褐布劲装，布靴。'],
  ]],
  ['kaifeng', '07-开封府', [
    ['包拯', '四十五岁，深小麦色不是涂黑，额上没有月牙，短须。深色圆领布袍，简单绣边，不是蟒袍。'],
    ['公孙策', '五十岁，瘦，白须。灰布袍，布鞋，像幕僚。'],
    ['展昭', '二十八岁，清瘦，剑眉。深青布短打，布靴。不是粉衣。'],
  ]],
  ['wagang', '08-瓦岗寨', [
    ['程咬金', '四十岁，粗豪，短须，额宽。褐布战袍，布靴。不拿斧。'],
    ['秦琼', '三十五岁，浅小麦色，长眉，毛孔可见。深色布袍，布靴。不拿锏，身后没有神龛。'],
    ['尉迟恭', '四十岁，深棕色皮肤，虬须。铁灰色布袍，布靴。不是门神画像，没有香火。'],
    ['罗成', '二十二岁，青年，眉目清。未染白麻长袍，布靴。'],
  ]],
  ['chuhan', '09-楚汉', [
    ['张良', '三十岁，瘦，书生气。灰白长袍，布巾，布鞋。'],
    ['萧何', '四十五岁，文吏，短须。深色圆领袍，布鞋。'],
    ['韩信', '三十岁，瘦高，目光沉。洗旧的深色布袍，布鞋。'],
    ['刘邦', '四十岁，宽脸，短须。亭长式深色布袍，布鞋。'],
    ['项羽', '二十八岁，高大，短须，双眼清楚。深色布战袍，布靴。不穿亮金甲。'],
    ['虞姬', '二十二岁女子，柔和，低髻。浅色布裙，布鞋。不是戏曲行头。'],
  ]],
  ['baishe', '10-西湖传说', [
    ['白素贞', '二十五岁女子，浅小麦色，低髻，鬓边没有额饰。素白交领布裙，能看见织纹。鬓角可有极淡细鳞，脸仍是人脸。'],
    ['小青', '二十岁女子，眉眼利落，马尾。青布短袄，深色裤，布鞋。'],
    ['许仙', '二十四岁男子，眉目老实。深色圆领布衫，布鞋。'],
  ]],
  ['shanggu', '11-上古神话', [
    ['嫦娥', '二十四岁女子，低髻，没有大头冠。月白布裙，布鞋。'],
    ['后羿', '三十岁男子，晒过的小麦色，短须。褐布猎衣，布靴。不拿弓。'],
    ['女娲', '三十岁女子，人身，黑发半束。土黄色麻裙，布鞋。不是蛇尾，不是神像。'],
    ['夸父', '三十五岁，很高很壮，晒成深小麦色，毛孔和汗毛可见。赤褐布短衣，布鞋。'],
    ['精卫', '十八岁女子，身量小，小麦色，简单发髻里夹着几根真实羽毛。灰蓝麻衣。不是卡通鸟。'],
  ]],
  ['tianxian', '12-天仙配', [
    ['七仙女', '二十二岁女子，低髻，没有戏妆。浅藕色布裙，布鞋。'],
    ['董永', '二十五岁农民，老实，短发束起。褐布短打，布鞋。'],
  ]],
  ['qixi', '13-七夕', [
    ['织女', '二十二岁女子，更瘦，发间一根木簪。月白布裙，布鞋。'],
    ['牛郎', '二十四岁农民，短打褐衣，布鞋。不戴斗笠。'],
  ]],
  ['ligong', '14-骊宫', [
    ['杨贵妃', '三十岁女子，体态丰满，真实皮肤，不是锥子脸。牡丹髻但没有凤冠。浅红交领布裙。'],
    ['唐明皇', '五十岁，微胖，短须，眼角有纹。深色圆领袍，布鞋。不是戏曲老生。'],
  ]],
  ['wuyue', '15-吴越', [
    ['西施', '二十岁女子，清瘦，普通人的好看，毛孔可见。浅色麻裙，布鞋，溪边女子，不是宫装。'],
    ['范蠡', '三十五岁，短须，清瘦。青布袍，布鞋，像商人。'],
    ['勾践', '四十岁，瘦，风霜纹。深色布袍，布鞋。皮肤完整，没有伤口。'],
  ]],
  ['shengxiao', '16-十二生肖', [
    ['鼠', '一只写实家鼠，灰褐毛，胡须清楚。不是卡通老鼠。', 'animal'],
    ['牛', '一头写实黄牛，毛色均匀。', 'animal'],
    ['虎', '一只写实华南虎，条纹清楚，不是吉祥物。', 'animal'],
    ['兔', '一只写实灰兔。', 'animal'],
    ['龙', '一条独立设计的中国龙，四足，细鳞，鹿角，没有翅膀。不是西方龙，不是某一款游戏或电影里的龙。', 'animal'],
    ['蛇', '一条写实青蛇，鳞片清楚，口闭合。', 'animal'],
    ['马', '一匹写实枣红色马，没有鞍，没有缰绳。不是白马。', 'animal'],
    ['羊', '一只写实绵羊，毛卷清楚。', 'animal'],
    ['猴', '一只写实猕猴，没有衣服，没有铁箍，不是孙悟空。', 'animal'],
    ['鸡', '一只写实公鸡，羽毛清楚。', 'animal'],
    ['狗', '一只写实中华田园犬，黄毛。', 'animal'],
    ['猪', '一头写实黑猪，没有衣服，不是猪八戒。', 'animal'],
  ]],
]

function buildJobs(seriesArg, nameArg) {
  const jobs = []
  for (const [id, folder, cast] of seriesList) {
    if (seriesArg && seriesArg !== 'all' && seriesArg !== id) continue
    cast.forEach(([name, look, kind], index) => {
      if (nameArg && nameArg !== name) return
      const prompt = (kind === 'animal' ? ANIMAL : SHEET) + look + '四个视图必须是同一个主体。'
      jobs.push({
        id: `${id}-${name}`,
        seriesId: id,
        folder,
        index: index + 1,
        name,
        prompt,
      })
    })
  }
  return jobs
}

function connect() {
  return new Promise((resolve, reject) => {
    if (!process.env.DEPLOY_SSH_PASSWORD) return reject(new Error('missing deploy ssh password'))
    const conn = new Client()
    conn.on('ready', () => resolve(conn))
    conn.on('error', reject)
    conn.connect({
      host: process.env.DEPLOY_SSH_HOST || '8.160.163.57',
      port: Number(process.env.DEPLOY_SSH_PORT || 22),
      username: process.env.DEPLOY_SSH_USER || 'root',
      password: process.env.DEPLOY_SSH_PASSWORD,
      readyTimeout: 30000,
    })
  })
}

function upload(conn, localPath, remotePath) {
  return new Promise((resolve, reject) => {
    conn.sftp((err, sftp) => {
      if (err) return reject(err)
      sftp.fastPut(localPath, remotePath, (putErr) => {
        sftp.end()
        if (putErr) reject(putErr)
        else resolve()
      })
    })
  })
}

const remoteSource = `
import fs from 'node:fs'
import { sign } from 'hono/jwt'
import Database from 'better-sqlite3'

const envPath = ${JSON.stringify(APP_DIR + '/backend/.env')}
for (const line of fs.readFileSync(envPath, 'utf8').split(/\\n/)) {
  const m = line.match(/^([^#=]+)=(.*)$/)
  if (!m) continue
  const key = m[1].trim()
  if (process.env[key] == null || process.env[key] === '') {
    process.env[key] = m[2].trim().replace(/^['"]|['"]$/g, '')
  }
}
const db = new Database(process.env.DB_PATH || ${JSON.stringify(APP_DIR + '/data/huobao_drama.db')}, { readonly: true, fileMustExist: true })
const admin = db.prepare("select id from users where role = 'admin' and ifnull(is_active, 1) = 1 order by id asc limit 1").get()
db.close()
if (!admin) {
  console.log(JSON.stringify({ step: 'admin', ok: false }))
  process.exit(1)
}
const token = await sign(
  { sub: String(admin.id), username: 'admin', role: 'admin', display_name: 'admin', exp: Math.floor(Date.now() / 1000) + 60 * 60 * 6 },
  process.env.AUTH_SECRET || 'huobao-drama-dev-secret-change-me',
)
const jobs = JSON.parse(fs.readFileSync(${JSON.stringify(APP_DIR + '/backend/_tmp-ip-jobs.json')}, 'utf8'))
const API = 'http://127.0.0.1:5679/api/v1'
const negative = '插画，卡通，动漫，3D，戏曲脸谱，磨皮，塑料皮肤，猪肝色，暗红脸，文字，水印，金甲，游戏角色，色卡，边框，残影，重影，半透明，双重曝光'
for (const job of jobs) {
  const createRes = await fetch(API + '/images', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      prompt: job.prompt,
      negative_prompt: negative,
      model: 'qwen-image-2.1',
      aspect_ratio: '16:9',
      image_type: 'studio',
    }),
  })
  const createJson = await createRes.json().catch(() => ({}))
  const row = createJson.data || {}
  if (!createRes.ok || !row.id) {
    console.log(JSON.stringify({ step: 'fail', id: job.id, http: createRes.status, message: createJson.message || '' }))
    continue
  }
  console.log(JSON.stringify({ step: 'queued', id: job.id, imageId: row.id }))
  const deadline = Date.now() + 12 * 60 * 1000
  let done = null
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 8000))
    const res = await fetch(API + '/images/' + row.id, { headers: { Authorization: 'Bearer ' + token } })
    const json = await res.json().catch(() => ({}))
    const item = json.data || {}
    const status = String(item.status || '')
    if (status === 'completed' || status === 'failed') {
      done = item
      break
    }
  }
  const image = done ? (done.display_image_url || done.local_path || done.image_url || '') : ''
  console.log(JSON.stringify({
    step: done?.status === 'completed' ? 'done' : 'fail',
    id: job.id,
    imageId: row.id,
    status: done?.status || 'timeout',
    error: done?.error_msg || '',
    image,
  }))
}
`

const seriesArg = process.argv[2] || 'qujing'
const nameArg = process.argv[3] || ''
const jobs = buildJobs(seriesArg, nameArg).filter((job) => {
  const dest = path.join(OUT_ROOT, job.folder, String(job.index).padStart(2, '0') + '-' + job.name + '.png')
  if (fs.existsSync(dest) && fs.statSync(dest).size > 200000) {
    console.log(JSON.stringify({ step: 'skip', id: job.id, file: dest }))
    return false
  }
  return true
})
if (!jobs.length) {
  console.log(JSON.stringify({ step: 'empty' }))
  process.exit(0)
}

const tmpDir = path.join(root, 'data', 'tmp')
fs.mkdirSync(tmpDir, { recursive: true })
const localJobs = path.join(tmpDir, '_tmp-ip-jobs.json')
const localScript = path.join(tmpDir, '_tmp-ip-gen.mjs')
fs.writeFileSync(localJobs, JSON.stringify(jobs.map(({ id, prompt }) => ({ id, prompt }))))
fs.writeFileSync(localScript, remoteSource)
fs.mkdirSync(OUT_ROOT, { recursive: true })
const manifestPath = path.join(OUT_ROOT, '_manifest.jsonl')

const conn = await connect()
try {
  await upload(conn, localJobs, APP_DIR + '/backend/_tmp-ip-jobs.json')
  await upload(conn, localScript, APP_DIR + '/backend/_tmp-ip-gen.mjs')
  await new Promise((resolve, reject) => {
    const command = `cd ${APP_DIR}/backend && ./node_modules/.bin/tsx ./_tmp-ip-gen.mjs; rc=$?; rm -f ./_tmp-ip-gen.mjs ./_tmp-ip-jobs.json; exit $rc`
    conn.exec(command, (err, stream) => {
      if (err) return reject(err)
      let buf = ''
      const timer = setTimeout(() => {
        stream.close()
        reject(new Error('remote timeout'))
      }, Math.max(15 * 60 * 1000, jobs.length * 13 * 60 * 1000))
      const pending = new Map()
      function takeLine(line) {
        if (!line.trim()) return
        let msg
        try { msg = JSON.parse(line) } catch { process.stdout.write(line + '\n'); return }
        if (msg.step === 'done' && msg.image) {
          const job = jobs.find((item) => item.id === msg.id)
          const dest = path.join(OUT_ROOT, job.folder, String(job.index).padStart(2, '0') + '-' + job.name + '.png')
          fs.mkdirSync(path.dirname(dest), { recursive: true })
          const url = msg.image.startsWith('http') ? msg.image : SITE + (msg.image.startsWith('/') ? msg.image : '/' + msg.image)
          pending.set(msg.id, fetch(url).then(async (res) => {
            if (!res.ok) throw new Error('download ' + res.status)
            const data = Buffer.from(await res.arrayBuffer())
            fs.writeFileSync(dest, data)
            const row = { ...msg, file: dest, bytes: data.length, url }
            fs.appendFileSync(manifestPath, JSON.stringify(row) + '\n')
            console.log(JSON.stringify({ step: 'saved', id: msg.id, bytes: data.length, file: dest }))
          }).catch((error) => {
            console.log(JSON.stringify({ step: 'download-fail', id: msg.id, message: error.message, url }))
          }))
          return
        }
        console.log(line)
      }
      stream.on('data', (d) => {
        buf += d.toString()
        const parts = buf.split(/\n/)
        buf = parts.pop() || ''
        for (const line of parts) takeLine(line)
      })
      stream.stderr.on('data', (d) => process.stderr.write(d))
      stream.on('close', async (code) => {
        clearTimeout(timer)
        if (buf.trim()) takeLine(buf)
        await Promise.all([...pending.values()])
        if (code === 0) resolve()
        else reject(new Error('remote exit ' + code))
      })
    })
  })
} finally {
  conn.end()
  fs.rmSync(localJobs, { force: true })
  fs.rmSync(localScript, { force: true })
}
