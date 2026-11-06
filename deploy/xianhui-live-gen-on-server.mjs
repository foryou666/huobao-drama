/**
 * 线上串行重生《我发誓做一个贤惠女人》真人资产图（gpt-image-2 / 16:9 / 1k）。
 * 挂到已有实体，并把每套服装/场景/道具的定稿换成新图；旧 3D 图保留为备选。
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath, pathToFileURL } from 'url'
import { eq, and, isNull } from 'drizzle-orm'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const backendRoot = path.resolve(__dirname, '..')
const JOBS_PATH = process.env.XIANHUI_JOBS || '/opt/hongguoduanju/data/tmp/xianhui-live-jobs.json'
const STATE_PATH = process.env.XIANHUI_STATE || '/opt/hongguoduanju/data/tmp/xianhui-live-gen-state.json'
const THREE_D_STATE_PATH = process.env.XIANHUI_3D_STATE || '/opt/hongguoduanju/data/tmp/xianhui-gen-state.json'
const PROMPT_KIND = 'live_ref_v1'

process.chdir(backendRoot)

const { db, schema } = await import(pathToFileURL(path.join(backendRoot, 'src/db/index.ts')).href)
const { now } = await import(pathToFileURL(path.join(backendRoot, 'src/utils/response.ts')).href)
const { ensureUserInDefaultTeam } = await import(pathToFileURL(path.join(backendRoot, 'src/services/teams.ts')).href)
const { ensureBoardForDrama } = await import(pathToFileURL(path.join(backendRoot, 'src/services/canvas-boards.ts')).href)
const { generateImage } = await import(pathToFileURL(path.join(backendRoot, 'src/services/image-generation.ts')).href)
const { attachGeneratedImageToEntity } = await import(pathToFileURL(path.join(backendRoot, 'src/services/image-entity-attach.ts')).href)
const { chargeCredits } = await import(pathToFileURL(path.join(backendRoot, 'src/services/credits.ts')).href)
const { CREDIT_ACTIONS } = await import(pathToFileURL(path.join(backendRoot, 'src/constants/credit-actions.ts')).href)

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms))
}

function randInt(min, max) {
  return min + Math.floor(Math.random() * (max - min + 1))
}

function log(...args) {
  const line = `[${new Date().toISOString()}] ${args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' ')}`
  console.log(line)
}

function loadJobs() {
  return JSON.parse(fs.readFileSync(JOBS_PATH, 'utf8'))
}

function loadState() {
  if (!fs.existsSync(STATE_PATH)) return { drama_id: null, items: {} }
  try {
    return JSON.parse(fs.readFileSync(STATE_PATH, 'utf8'))
  } catch {
    return { drama_id: null, items: {} }
  }
}

function saveState(state) {
  fs.mkdirSync(path.dirname(STATE_PATH), { recursive: true })
  fs.writeFileSync(STATE_PATH, JSON.stringify(state, null, 2), 'utf8')
}

function asUser(row) {
  return {
    id: row.id,
    username: row.username,
    displayName: row.displayName || row.username,
    role: row.role === 'admin' ? 'admin' : 'user',
  }
}

async function waitGeneration(id, timeoutMs = 8 * 60 * 1000) {
  const started = Date.now()
  while (Date.now() - started < timeoutMs) {
    const [row] = db.select().from(schema.imageGenerations).where(eq(schema.imageGenerations.id, id)).all()
    if (!row) throw new Error(`generation ${id} missing`)
    if (row.status === 'completed' && (row.localPath || row.imageUrl)) return row
    if (row.status === 'failed') throw new Error(row.errorMsg || 'generation failed')
    await sleep(4000)
  }
  throw new Error(`generation ${id} timeout`)
}

async function ensureDrama(payload, admin) {
  const title = payload.title
  const existing = db.select().from(schema.dramas)
    .where(and(eq(schema.dramas.title, title), isNull(schema.dramas.deletedAt)))
    .all()[0]
  const patch = {
    style: payload.style || 'realistic',
    description: payload.description || existing?.description || '',
    imageAspectRatio: '16:9',
    updatedAt: now(),
  }
  if (existing) {
    db.update(schema.dramas).set(patch).where(eq(schema.dramas.id, existing.id)).run()
    log('reuse_drama', existing.id, title, 'style', patch.style)
    return db.select().from(schema.dramas).where(eq(schema.dramas.id, existing.id)).all()[0]
  }
  const ts = now()
  const teamId = ensureUserInDefaultTeam(admin.id)
  const res = db.insert(schema.dramas).values({
    title,
    description: payload.description || '',
    genre: payload.genre || '古装',
    style: payload.style || 'realistic',
    imageAspectRatio: '16:9',
    status: 'draft',
    teamId,
    createdAt: ts,
    updatedAt: ts,
  }).run()
  const dramaId = Number(res.lastInsertRowid)
  db.insert(schema.episodes).values({
    dramaId,
    episodeNumber: 1,
    title: '第1集',
    status: 'draft',
    createdAt: ts,
    updatedAt: ts,
  }).run()
  const drama = db.select().from(schema.dramas).where(eq(schema.dramas.id, dramaId)).all()[0]
  ensureBoardForDrama(drama, admin.id, { syncNodes: true })
  log('created_drama', drama.id, drama.title)
  return drama
}

function load3dRefMap() {
  const map = {}
  if (!fs.existsSync(THREE_D_STATE_PATH)) return map
  let items = {}
  try {
    items = JSON.parse(fs.readFileSync(THREE_D_STATE_PATH, 'utf8')).items || {}
  } catch {
    return map
  }
  for (const [code, item] of Object.entries(items)) {
    const genId = Number(item?.generation_id)
    if (item?.status !== 'ok' || !Number.isFinite(genId) || genId <= 0) continue
    const [row] = db.select().from(schema.imageGenerations).where(eq(schema.imageGenerations.id, genId)).all()
    if (!row) continue
    const local = String(row.localPath || '').trim()
    const remote = String(row.imageUrl || '').trim()
    const ref = (local.startsWith('static/') || local.startsWith('/static/'))
      ? local.replace(/^\/+/, '')
      : (remote.startsWith('http') ? remote : local)
    if (ref) map[code] = ref
  }
  return map
}

function siblingRef(job, jobs, refMap) {
  const hit = jobs.find((item) => item.type === job.type && item.entity_name === job.entity_name && refMap[item.code])
  return hit ? refMap[hit.code] : null
}

function wrapPromptWithRef(job, hasRef) {
  if (!hasRef) return job.prompt
  if (job.type === 'character') {
    return [
      '图片1是现有三维CG定妆参考图。请转绘为真人电影写实摄影。',
      '必须保持参考图中的同一人物、年龄感、五官、发型、体态、服装、站姿与构图（左侧面部特写 + 右侧全身三视图），不要换成另一个人。',
      '只改画风：真实皮肤纹理与毛孔，自然影棚光。禁止继续输出3D、CG、动漫、卡通、塑料感。',
      '双手自然垂放于身侧，不持扇不持帕，面部完全无遮挡，正面平视镜头，表情中性平静闭唇。',
      job.prompt,
    ].join('')
  }
  if (job.type === 'scene') {
    return [
      '图片1是现有三维CG场景参考图。请转绘为真人实拍场景设定图。',
      '保持同一空间、同一构图（上正打下反打）、同一陈设，只改画风为电影级写实摄影。禁止3D、CG、动漫。不出现人物与动物。',
      job.prompt,
    ].join('')
  }
  return [
    '图片1是现有三维CG道具参考图。请转绘为真人实拍道具设定图，白色纯净背景，保持同一物体结构与构图，只改材质为真实摄影。禁止3D、CG、动漫。',
    job.prompt,
  ].join('')
}

function updateEntityPrompt(job, dramaId) {
  const ts = now()
  if (job.type === 'character') {
    const row = db.select().from(schema.characters)
      .where(and(eq(schema.characters.dramaId, dramaId), isNull(schema.characters.deletedAt)))
      .all()
      .find((item) => item.name === job.entity_name)
    if (row) {
      db.update(schema.characters)
        .set({ imagePrompt: job.prompt, updatedAt: ts })
        .where(eq(schema.characters.id, row.id))
        .run()
    }
    return
  }
  if (job.type === 'scene') {
    const row = db.select().from(schema.scenes)
      .where(and(eq(schema.scenes.dramaId, dramaId), isNull(schema.scenes.deletedAt)))
      .all()
      .find((item) => item.location === job.entity_name)
    if (row) {
      db.update(schema.scenes)
        .set({ prompt: job.prompt, updatedAt: ts })
        .where(eq(schema.scenes.id, row.id))
        .run()
    }
    return
  }
  const row = db.select().from(schema.props)
    .where(and(eq(schema.props.dramaId, dramaId), isNull(schema.props.deletedAt)))
    .all()
    .find((item) => item.name === job.entity_name)
  if (row) {
    db.update(schema.props)
      .set({ prompt: job.prompt, updatedAt: ts })
      .where(eq(schema.props.id, row.id))
      .run()
  }
}

async function generateOne(job, dramaId, admin, refPath) {
  const billed = chargeCredits(admin.id, CREDIT_ACTIONS.IMAGE_GENERATE_APIMART_1K, {
    dramaId,
    summary: `贤惠女人真人资产 ${job.code} ${job.entity_name}`,
    resourceType: 'image_studio',
    metadata: { code: job.code, model: 'gpt-image-2', resolution: '1k', style: 'realistic', ref: !!refPath },
  })
  if (!billed.ok) throw new Error(billed.message || '积分不足')

  const prompt = wrapPromptWithRef(job, !!refPath)
  const genId = await generateImage({
    dramaId,
    prompt,
    model: 'gpt-image-2',
    size: '1920x1080',
    resolution: '1k',
    imageType: 'studio',
    referenceImages: refPath ? [refPath] : undefined,
    creditTransactionId: billed.transactionId,
  })
  log('submitted', job.code, 'gen', genId, 'cost', billed.cost, 'balance', billed.balance, 'ref', refPath || 'none')
  const row = await waitGeneration(genId)

  attachGeneratedImageToEntity({
    generationId: genId,
    entityType: job.type,
    dramaId,
    createEntity: {
      name: job.entity_name,
      location: job.type === 'scene' ? job.entity_name : undefined,
      description: job.group_label,
      prompt: job.prompt,
    },
    groupId: job.code,
    groupLabel: job.group_label,
    setAsDefault: true,
    user: admin,
  })
  try {
    updateEntityPrompt(job, dramaId)
  } catch (err) {
    log('prompt_update_fail', job.code, err?.message || String(err))
  }
  log('attached', job.code, job.type, job.entity_name, job.group_label, 'path', row.localPath || row.imageUrl)
  return genId
}

const payload = loadJobs()
const adminRow = db.select().from(schema.users).where(eq(schema.users.username, 'admin')).all()[0]
  || db.select().from(schema.users).where(eq(schema.users.role, 'admin')).all()[0]
if (!adminRow) throw new Error('线上找不到 admin 账户')
if (adminRow.role !== 'admin') throw new Error(`账户 ${adminRow.username} 不是管理员`)
const admin = asUser(adminRow)
log('using_account', admin.username, 'id', admin.id, 'role', admin.role)

const drama = await ensureDrama(payload, admin)
const refMap = load3dRefMap()
log('3d_refs', Object.keys(refMap).length)
const state = loadState()
state.drama_id = drama.id
state.title = drama.title
state.style = payload.style
state.started_at = state.started_at || new Date().toISOString()
saveState(state)

let ok = 0
let fail = 0
for (const job of payload.jobs) {
  const prev = state.items[job.code]
  const refPath = refMap[job.code] || siblingRef(job, payload.jobs, refMap)
  if (prev?.status === 'ok' && prev.prompt_kind === PROMPT_KIND && (!refPath || prev.ref)) {
    ok++
    continue
  }

  const waitMs = randInt(16000, 48000)
  log('wait_before_submit', job.code, `${waitMs}ms`, 'ref', refPath || 'none', refMap[job.code] ? 'self' : (refPath ? 'sibling' : 'text'))
  await sleep(waitMs)

  let lastErr = null
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const genId = await generateOne(job, drama.id, admin, refPath)
      state.items[job.code] = {
        status: 'ok',
        type: job.type,
        entity_name: job.entity_name,
        generation_id: genId,
        prompt_kind: PROMPT_KIND,
        ref: refPath || null,
        attempt,
        at: new Date().toISOString(),
      }
      saveState(state)
      ok++
      lastErr = null
      break
    } catch (err) {
      lastErr = err
      log('attempt_fail', job.code, `try ${attempt}`, err?.message || String(err))
      if (String(err?.message || '').includes('积分不足')) {
        state.error = err.message
        saveState(state)
        throw err
      }
      await sleep(randInt(20000, 45000))
    }
  }
  if (lastErr) {
    fail++
    state.items[job.code] = {
      status: 'failed',
      type: job.type,
      entity_name: job.entity_name,
      error: lastErr.message || String(lastErr),
      at: new Date().toISOString(),
    }
    saveState(state)
  }
}

state.finished_at = new Date().toISOString()
state.ok = ok
state.fail = fail
state.total = payload.jobs.length
saveState(state)
log('DONE', { drama_id: drama.id, ok, fail, total: payload.jobs.length })
