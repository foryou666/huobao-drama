/**
 * Production: create 神级裁缝_爆改版 and place ep1 video-prompt images
 * into 角色 / 场景 / 道具 (reuse existing static paths, no file copy).
 *
 *   cd /opt/hongguoduanju/backend && npx tsx /tmp/_create_tailor_baogai.mjs
 */
import fs from 'fs'
import path from 'path'
import { pathToFileURL } from 'url'

const APP = '/opt/hongguoduanju'
const EP_JSON = '/tmp/_tailor_episodes.json'
const TITLE = '神级裁缝_爆改版'
const TEAM_ID = 2
const CREATOR_ID = 7 // wangbing
const SRC_DRAMA_ID = 41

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

const { db, schema } = await import(pathToFileURL(path.join(APP, 'backend/src/db/index.ts')).href)
const { eq, and, isNull } = await import('drizzle-orm')
const { ensureBoardForDrama } = await import(pathToFileURL(path.join(APP, 'backend/src/services/canvas-boards.ts')).href)
const { syncCharacterAsset, syncSceneAsset, syncPropAsset } = await import(
  pathToFileURL(path.join(APP, 'backend/src/services/asset-library.ts')).href
)
const { linkCharacterToEpisode, linkSceneToEpisode } = await import(
  pathToFileURL(path.join(APP, 'backend/src/utils/episode-entity-links.ts')).href
)
const { now } = await import(pathToFileURL(path.join(APP, 'backend/src/utils/response.ts')).href)

const CHARACTERS = [
  {
    name: '林辰',
    role: '男主',
    description: '男主，28岁。江南林家唯一传人，爷爷林啸天是国家级非遗传承人。手艺冠绝同行，隐忍记账，从不用拳头回手。',
    appearance: '28岁青年男性，江南手艺人，干净利落，不张扬。',
    image: 'static/assets/47326a43-5fe4-44fc-81ef-3570bcad8589.png',
  },
  {
    name: '林辰的面部特写',
    role: '男主特写',
    description: '林辰面部特写参考，用于近景与对白镜头。',
    appearance: '林辰正面面部特写。',
    image: 'static/assets/1b7322fe-d144-4e8a-a77c-17c0385126c4.png',
  },
  {
    name: '苏婉清',
    role: '前未婚妻',
    description: '前未婚妻，26岁。嫌贫爱富，夺店后仍不许别人捡起她扔掉的东西。',
    appearance: '26岁都市女性，妆容精致，气场强。',
    image: 'static/assets/817a2646-3585-40af-8c54-3cac973bb7d5.png',
  },
  {
    name: '苏婉清（遮挡）',
    role: '前未婚妻',
    description: '苏婉清遮挡态参考，用于部分遮挡构图镜头。',
    appearance: '苏婉清，面部或身体部分遮挡。',
    image: 'static/uploads/e3c4c3ca-6ebf-4305-9d2c-d79ce3c65481.png',
  },
  {
    name: '赵磊',
    role: '反派',
    description: '前期核心反派，30岁。林辰曾当兄弟的白眼狼，夺店当晚踩爷爷遗像。',
    appearance: '30岁男性，市井气，眼神狠。',
    image: 'static/assets/916bc5d8-c4bf-4b76-8375-b9609dc6bd0e.png',
  },
  {
    name: '老周',
    role: '配角',
    description: '50岁。林辰被赶走后第一个收留他的人，后来为护摊子断了一条腿。',
    appearance: '50岁街坊男性，朴实，杂货店老板气质。',
    image: 'static/uploads/6bab82ba-bb2e-420b-8200-1b95dd49bcc1.png',
  },
]

const SCENES = [
  { location: '林记裁缝铺', time: '', image: 'static/uploads/e0e6df69-4693-4ab9-8169-c5105b7f95aa.png' },
  { location: '林记裁缝铺', time: '夜', image: 'static/uploads/1b9f2a55-ec5e-43f3-abba-666e0f61dd70.png' },
  { location: '建国服装批发店铺门面外景', time: '夜', image: 'static/uploads/75e1515e-0994-4be8-8bc0-fbc905df7101.png' },
  { location: '小隔间', time: '黄昏', image: 'static/uploads/9914f089-4b94-40e4-adae-a24415635978.png' },
  { location: '小隔间', time: '日', image: 'static/uploads/a25f2464-e5bf-4dea-8680-6bcc1c1da3b5.png' },
  { location: '小隔间', time: '夜', image: 'static/uploads/d0ad043f-cc00-4e3e-a2a8-bb3d6fa88865.png' },
  { location: '巷子口周记杂货店和小隔间', time: '', image: 'static/uploads/b2793155-532b-47a5-bba5-f11744c6a485.png' },
  { location: '巷子口周记杂货店和小隔间', time: '夜', image: 'static/uploads/ffc103bf-63e9-4a3f-8f8a-86599793bfea.png' },
]

const PROPS = [
  { name: '寒铁剪刀', description: '林家传下来的寒铁剪刀，林辰记账、裁衣都用它。', image: 'static/uploads/626fa9c1-ecad-4be3-b19c-5bc359d43825.png' },
  { name: '天衣谱', description: '天衣谱旧书，爷爷留下的手艺谱。', image: 'static/uploads/be06932b-20d3-40b5-bd18-7212fd38bde7.png' },
  { name: '店铺转让协议', description: '林记裁缝铺店铺转让协议。', image: 'static/uploads/d31c5f9f-768b-4ead-b360-77f797356833.png' },
  { name: '苏婉清的提包', description: '苏婉清随身提包。', image: 'static/uploads/358ac96d-2fce-4511-ba8c-644a22cc4cf9.png' },
  { name: '旧牌匾', description: '「林记裁缝」旧牌匾。', image: 'static/uploads/78f1c99c-1af2-4b00-83bd-c3ca635b51ea.png' },
  { name: '旧布包', description: '旧布包，装谱、装料。', image: 'static/uploads/c6cf8eb6-6dfa-44bd-8030-da64c33235c8.png' },
  { name: '口红', description: '苏婉清的口红。', image: 'static/uploads/4596007e-870d-4372-8b77-08cb15985307.png' },
  { name: '布料参考', description: '各色丝锦布料参考。', image: 'static/uploads/9f4ed489-8e55-4911-9343-ab14b2471b2d.png' },
]

function staticExists(rel) {
  const abs = path.join(APP, 'data', rel.replace(/^\/+/, ''))
  return fs.existsSync(abs)
}

const missing = [...CHARACTERS, ...SCENES, ...PROPS]
  .map((x) => x.image)
  .filter((p, i, a) => a.indexOf(p) === i)
  .filter((p) => !staticExists(p))
if (missing.length) {
  console.error('missing files', missing)
  process.exit(1)
}

const dup = db.select().from(schema.dramas)
  .where(eq(schema.dramas.title, TITLE))
  .all()
  .find((d) => !d.deletedAt)
if (dup) {
  console.error('already exists', { id: dup.id, title: dup.title, teamId: dup.teamId })
  process.exit(2)
}

const pack = JSON.parse(fs.readFileSync(EP_JSON, 'utf8'))
const episodes = Array.isArray(pack.episodes) ? pack.episodes : []
if (episodes.length !== 41) {
  console.error('expect 41 episodes, got', episodes.length)
  process.exit(1)
}

const src = db.select().from(schema.dramas).where(eq(schema.dramas.id, SRC_DRAMA_ID)).all()[0]
const ts = now()
const insertDrama = db.insert(schema.dramas).values({
  title: TITLE,
  description: '爆改版剧本（41集）。资产来自王斌第一集视频提示词已用图，按角色/场景/道具入库。',
  genre: src?.genre || '都市',
  style: src?.style || 'realistic',
  directorStyle: src?.directorStyle || 'hongguo_director',
  imageAspectRatio: src?.imageAspectRatio || '9:16',
  teamId: TEAM_ID,
  status: 'draft',
  totalEpisodes: 41,
  metadata: JSON.stringify({
    script_import: { stage: 'committed', total_episodes: 41, source: '神级裁缝_爆改版.docx', cloned_assets_from_drama: 41 },
  }),
  createdAt: ts,
  updatedAt: ts,
}).run()

const dramaId = Number(insertDrama.lastInsertRowid)
const [drama] = db.select().from(schema.dramas).where(eq(schema.dramas.id, dramaId)).all()
console.log('drama', dramaId, drama.title)

const epIds = {}
for (const ep of episodes) {
  const res = db.insert(schema.episodes).values({
    dramaId,
    episodeNumber: ep.episode_number,
    title: ep.title,
    content: ep.content,
    scriptContent: ep.content,
    status: 'draft',
    createdAt: ts,
    updatedAt: ts,
  }).run()
  epIds[ep.episode_number] = Number(res.lastInsertRowid)
}
const ep1Id = epIds[1]
console.log('episodes', Object.keys(epIds).length, 'ep1', ep1Id)

const createdChars = []
for (const ch of CHARACTERS) {
  const res = db.insert(schema.characters).values({
    dramaId,
    name: ch.name,
    role: ch.role,
    description: ch.description,
    appearance: ch.appearance,
    imageUrl: ch.image,
    localPath: ch.image,
    portraitType: 'ai',
    createdAt: ts,
    updatedAt: ts,
  }).run()
  const id = Number(res.lastInsertRowid)
  linkCharacterToEpisode(ep1Id, id)
  syncCharacterAsset(id)
  createdChars.push({ id, name: ch.name, image: ch.image })
}

const createdScenes = []
for (const sc of SCENES) {
  const prompt = sc.time ? `${sc.location}（${sc.time}）` : sc.location
  const res = db.insert(schema.scenes).values({
    dramaId,
    episodeId: ep1Id,
    location: sc.location,
    time: sc.time,
    prompt,
    imageUrl: sc.image,
    localPath: sc.image,
    status: 'completed',
    createdAt: ts,
    updatedAt: ts,
  }).run()
  const id = Number(res.lastInsertRowid)
  linkSceneToEpisode(ep1Id, id)
  syncSceneAsset(id)
  createdScenes.push({ id, name: prompt, image: sc.image })
}

const createdProps = []
for (const pr of PROPS) {
  const res = db.insert(schema.props).values({
    dramaId,
    name: pr.name,
    type: '日常',
    description: pr.description,
    prompt: pr.description,
    imageUrl: pr.image,
    localPath: pr.image,
    createdAt: ts,
    updatedAt: ts,
  }).run()
  const id = Number(res.lastInsertRowid)
  syncPropAsset(id)
  createdProps.push({ id, name: pr.name, image: pr.image })
}

ensureBoardForDrama(drama, CREATOR_ID, { syncNodes: true })

const assets = db.select().from(schema.assets)
  .where(and(eq(schema.assets.dramaId, dramaId), isNull(schema.assets.deletedAt)))
  .all()
const byType = {}
for (const a of assets) {
  byType[a.type] = (byType[a.type] || 0) + 1
}

const out = {
  drama_id: dramaId,
  title: TITLE,
  team_id: TEAM_ID,
  episode_count: Object.keys(epIds).length,
  episode1_id: ep1Id,
  characters: createdChars,
  scenes: createdScenes,
  props: createdProps,
  assets_by_type: byType,
}
fs.writeFileSync('/tmp/tailor_baogai_created.json', JSON.stringify(out, null, 2))
console.log(JSON.stringify(out, null, 2))
console.log('ok')
