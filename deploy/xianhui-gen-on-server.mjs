/**
 * 线上串行生成《我发誓做一个贤惠女人》3D 资产图（gpt-image-2 / 16:9 / 1k）。
 * 一次只提交一张，完成后随机等待再提交下一张。
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath, pathToFileURL } from 'url'
import { eq, and, isNull } from 'drizzle-orm'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const backendRoot = path.resolve(__dirname, '..')
const JOBS_PATH = process.env.XIANHUI_JOBS || '/opt/hongguoduanju/data/tmp/xianhui-jobs.json'
const STATE_PATH = process.env.XIANHUI_STATE || '/opt/hongguoduanju/data/tmp/xianhui-gen-state.json'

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

const GROUP_CODES = new Set(['C13', 'C49', 'C50', 'C51', 'C52', 'C53'])

function jobNeedsRun(job, prev) {
  if (GROUP_CODES.has(job.code)) {
    return !(prev?.status === 'ok' && prev.prompt_kind === 'group_v2')
  }
  return prev?.status !== 'ok'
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
  if (existing) {
    if (existing.imageAspectRatio !== '16:9') {
      db.update(schema.dramas)
        .set({ imageAspectRatio: '16:9', updatedAt: now() })
        .where(eq(schema.dramas.id, existing.id))
        .run()
    }
    log('reuse_drama', existing.id, title)
    return existing
  }
  const ts = now()
  const teamId = ensureUserInDefaultTeam(admin.id)
  const res = db.insert(schema.dramas).values({
    title,
    description: payload.description || '',
    genre: payload.genre || '古装',
    style: payload.style || 'cinematic',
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

async function generateOne(job, dramaId, admin, seenDefault) {
  const billed = chargeCredits(admin.id, CREDIT_ACTIONS.IMAGE_GENERATE_APIMART_1K, {
    dramaId,
    summary: `贤惠女人资产 ${job.code} ${job.entity_name}`,
    resourceType: 'image_studio',
    metadata: { code: job.code, model: 'gpt-image-2', resolution: '1k' },
  })
  if (!billed.ok) throw new Error(billed.message || '积分不足')

  const genId = await generateImage({
    dramaId,
    prompt: job.prompt,
    model: 'gpt-image-2',
    size: '1920x1080',
    resolution: '1k',
    imageType: 'studio',
    creditTransactionId: billed.transactionId,
  })
  log('submitted', job.code, 'gen', genId, 'cost', billed.cost, 'balance', billed.balance)
  const row = await waitGeneration(genId)

  const isFirst = !seenDefault.has(`${job.type}:${job.entity_name}`)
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
    setAsDefault: isFirst,
    user: admin,
  })
  if (isFirst) seenDefault.add(`${job.type}:${job.entity_name}`)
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
const state = loadState()
state.drama_id = drama.id
state.title = drama.title
state.started_at = state.started_at || new Date().toISOString()
saveState(state)

const seenDefault = new Set()
for (const job of payload.jobs) {
  const prev = state.items[job.code]
  if (prev?.status === 'ok' && !jobNeedsRun(job, prev)) {
    seenDefault.add(`${job.type}:${job.entity_name}`)
  }
}

let ok = 0
let fail = 0
for (const job of payload.jobs) {
  const prev = state.items[job.code]
  if (!jobNeedsRun(job, prev)) {
    ok++
    continue
  }

  const waitMs = randInt(16000, 48000)
  log('wait_before_submit', job.code, `${waitMs}ms`)
  await sleep(waitMs)

  let lastErr = null
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const genId = await generateOne(job, drama.id, admin, seenDefault)
      state.items[job.code] = {
        status: 'ok',
        type: job.type,
        entity_name: job.entity_name,
        generation_id: genId,
        prompt_kind: GROUP_CODES.has(job.code) ? 'group_v2' : 'sheet',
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
