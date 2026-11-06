/**
 * 重做 C08 林惠贞·素衣头巾。禁止用错成林父的 3D/真人图。
 * 五官锁定 C05 掌柜 + C07 姨娘。
 * cd /opt/hongguoduanju/backend && npx tsx scripts/xianhui-fix-c08-outfit.mjs
 */
import fs from 'fs'
import path from 'path'
import { pathToFileURL } from 'url'
import { eq } from 'drizzle-orm'

const APP = process.env.XIANHUI_APP || '/opt/hongguoduanju'
const STATE_PATH = path.join(APP, 'data/tmp/xianhui-live-gen-state.json')
const JOBS_PATH = path.join(APP, 'data/tmp/xianhui-live-jobs.json')
const C05 = 'static/images/90de2f95-5664-4c98-83fc-d74e59c38b2a.png'
const C07 = 'static/images/041df006-5096-4ad4-82af-a248922c02c4.png'
const DRAMA_ID = 46
const CHAR_NAME = '林惠贞'
const CODE = 'C08'
const LABEL = '素衣头巾'

process.chdir(path.join(APP, 'backend'))

const { db, schema } = await import(pathToFileURL(path.join(APP, 'backend/src/db/index.ts')).href)
const { generateImage } = await import(pathToFileURL(path.join(APP, 'backend/src/services/image-generation.ts')).href)
const { attachGeneratedImageToEntity } = await import(pathToFileURL(path.join(APP, 'backend/src/services/image-entity-attach.ts')).href)
const { chargeCredits } = await import(pathToFileURL(path.join(APP, 'backend/src/services/credits.ts')).href)
const { CREDIT_ACTIONS } = await import(pathToFileURL(path.join(APP, 'backend/src/constants/credit-actions.ts')).href)
function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms))
}

function log(...args) {
  console.log(`[${new Date().toISOString()}]`, ...args)
}

const adminRow = db.select().from(schema.users).where(eq(schema.users.username, 'admin')).all()[0]
  || db.select().from(schema.users).where(eq(schema.users.role, 'admin')).all()[0]
if (!adminRow) throw new Error('找不到 admin')
const admin = {
  id: adminRow.id,
  username: adminRow.username,
  displayName: adminRow.displayName || adminRow.username,
  role: 'admin',
}
log('admin', admin.username, 'id', admin.id, 'credits', adminRow.creditsBalance)

const jobs = JSON.parse(fs.readFileSync(JOBS_PATH, 'utf8'))
const c08Job = (jobs.jobs || []).find((j) => j.code === CODE)
if (!c08Job) throw new Error('jobs 里没有 C08')

const prompt = [
  '图片1是林惠贞已确认的真人定妆（三年后掌柜），年轻女子。',
  '图片2是同一人另一套已确认定妆（十八姨娘），用来锁五官。',
  '必须保持图片1的年轻女子五官、骨相、年龄感与气质，不要换成另一个人。',
  '只改服装与发型：新做青灰素衣，几乎无绣；头巾压低只挡住发饰，绝不能挡住五官与面部；布靴。',
  '千岁府客席与城楼放榜共用此套。',
  '必须是年轻女子。禁止男性、禁止胡须、禁止中年男人、禁止林父、禁止换成林父的脸。',
  '白色纯背景。左侧面部特写必须正面平视镜头、直视镜头、面部完全无遮挡；右侧全身三视图（正面、侧面、背面）。',
  '自然站姿，双手自然垂放于身侧，不持任何物品。表情中性平静，闭唇不笑。',
  '真人电影写实摄影，真实皮肤纹理与毛孔，自然影棚光。',
  '禁止3D、CG、动漫、卡通、塑料感，禁止文字水印。',
  c08Job.prompt,
].join('')

const billed = chargeCredits(admin.id, CREDIT_ACTIONS.IMAGE_GENERATE_APIMART_1K, {
  dramaId: DRAMA_ID,
  summary: '重做林惠贞·素衣头巾 C08（纠正林父错图）',
  resourceType: 'image_studio',
  metadata: { code: CODE, reason: 'c08_was_father', refs: [C05, C07] },
})
if (!billed.ok) throw new Error(billed.message || '积分不足')

const genId = await generateImage({
  dramaId: DRAMA_ID,
  characterId: 844,
  prompt,
  model: 'gpt-image-2',
  size: '1920x1080',
  resolution: '1k',
  imageType: 'studio',
  referenceImages: [C05, C07],
  creditTransactionId: billed.transactionId,
})
log('submitted', 'gen', genId, 'cost', billed.cost, 'balance', billed.balance)

async function waitGeneration(id, timeoutMs = 8 * 60 * 1000) {
  const started = Date.now()
  while (Date.now() - started < timeoutMs) {
    const [row] = db.select().from(schema.imageGenerations).where(eq(schema.imageGenerations.id, id)).all()
    if (!row) throw new Error(`generation ${id} missing`)
    if (row.status === 'completed' && (row.localPath || row.imageUrl)) return row
    if (row.status === 'failed') throw new Error(row.errorMsg || 'generation failed')
    log('poll', id, row.status)
    await sleep(4000)
  }
  throw new Error(`generation ${id} timeout`)
}

const row = await waitGeneration(genId)
const imagePath = String(row.localPath || row.imageUrl || '')
log('completed', imagePath)

const attached = attachGeneratedImageToEntity({
  generationId: genId,
  entityType: 'character',
  entityId: 844,
  dramaId: DRAMA_ID,
  groupId: CODE,
  groupLabel: LABEL,
  setAsDefault: true,
  user: admin,
})
log('attached', JSON.stringify({
  entity_id: attached.entity_id,
  group_id: attached.group_id,
  group_label: attached.group_label,
}))

const state = fs.existsSync(STATE_PATH) ? JSON.parse(fs.readFileSync(STATE_PATH, 'utf8')) : { items: {} }
state.items = state.items || {}
state.items[CODE] = {
  status: 'ok',
  type: 'character',
  entity_name: CHAR_NAME,
  generation_id: genId,
  prompt_kind: 'c08_fix_from_c05_c07',
  ref: [C05, C07],
  at: new Date().toISOString(),
}
fs.writeFileSync(STATE_PATH, JSON.stringify(state, null, 2), 'utf8')
log('state_updated', STATE_PATH)
log('DONE_WAIT_REVIEW', { genId, imagePath })
log('看图确认是女主后再认证 Spark。路径', imagePath)
