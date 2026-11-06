/**
 * 重做 C22 高瘦书生：路人同窗，禁止长成杜林。
 * 旧图保留为候选。gpt-image-2 出定妆，后续视频仍用 Seedance 2.0。
 * cd /opt/hongguoduanju/backend && npx tsx scripts/xianhui-fix-c22-passerby.mjs
 */
import fs from 'fs'
import path from 'path'
import { pathToFileURL } from 'url'
import { eq } from 'drizzle-orm'

const APP = process.env.XIANHUI_APP || '/opt/hongguoduanju'
const STATE_PATH = path.join(APP, 'data/tmp/xianhui-live-gen-state.json')
const OUT = path.join(APP, 'data/tmp/xianhui-c22-passerby.json')
const DULIN_C16 = 'static/images/54da1166-290a-40c2-a396-1bb7a0d347d9.png'
const DRAMA_ID = 46
const CHAR_ID = 853
const CHAR_NAME = '高瘦书生'
const CODE = 'C22'
const LABEL = '定妆'
const OLD_FILE = '41f753c1-4c79-4fc4-addd-e05f1d2a3c0e'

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

const prompt = [
  '图片1是男主杜林的真人定妆，只用来对照“不要长成他”。',
  '新角色是县学门口的路人同窗高瘦书生，不是杜林，不是男主。',
  '禁止复制图片1的五官、剑眉星目、俊美容颜、白皙皮肤、青灰竹纹长袍、同一顶深色儒巾。',
  '新角色：二十五岁左右成年男子，瘦高，长条脸，颧骨略高，眼窝略深，眉眼普通甚至有点土，薄唇，肤色偏麦色，气质温和犹豫、像路人不是帅哥。',
  '服装必须完全不同：洗旧的土黄灰布青衿，无竹叶绣、无暗纹；褐灰旧儒巾；旧布鞋。衣料发旧发皱。',
  '白色纯背景。左侧面部特写必须正面平视镜头、直视镜头、面部完全无遮挡；右侧全身三视图（正面、侧面、背面）。',
  '自然站姿，双手自然垂放于身侧，不持任何物品。表情中性平静，闭唇不笑。',
  '真人电影写实摄影，真实皮肤纹理与毛孔，自然影棚光。',
  '禁止3D、CG、动漫、卡通、塑料感，禁止文字水印。禁止儿童、禁止未成年人。',
].join('')

const billed = chargeCredits(admin.id, CREDIT_ACTIONS.IMAGE_GENERATE_APIMART_1K, {
  dramaId: DRAMA_ID,
  summary: '重做高瘦书生 C22（路人，纠正杜林错脸）',
  resourceType: 'image_studio',
  metadata: { code: CODE, reason: 'c22_looked_like_dulin', anti_ref: DULIN_C16 },
})
if (!billed.ok) throw new Error(billed.message || '积分不足')

const genId = await generateImage({
  dramaId: DRAMA_ID,
  characterId: CHAR_ID,
  prompt,
  model: 'gpt-image-2',
  size: '1920x1080',
  resolution: '1k',
  imageType: 'studio',
  referenceImages: [DULIN_C16],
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
if (!imagePath || imagePath.includes(OLD_FILE)) throw new Error('新图路径异常 ' + imagePath)
log('completed', imagePath)

const attached = attachGeneratedImageToEntity({
  generationId: genId,
  entityType: 'character',
  entityId: CHAR_ID,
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
  prompt_kind: 'c22_passerby_not_dulin',
  ref: DULIN_C16,
  at: new Date().toISOString(),
}
fs.writeFileSync(STATE_PATH, JSON.stringify(state, null, 2), 'utf8')

const meta = {
  drama_id: DRAMA_ID,
  character_id: CHAR_ID,
  code: CODE,
  generation_id: genId,
  image_path: imagePath,
  old_file: OLD_FILE,
}
fs.writeFileSync(OUT, JSON.stringify(meta, null, 2), 'utf8')
log('DONE_WAIT_REVIEW', meta)
