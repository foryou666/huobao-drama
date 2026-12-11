const http = require('http')
const fs = require('fs')
const config = require('./config.js')
const scriptWriter = require('../utils/script-writer.js')

const DEMO_VIDEO = 'http://8.160.163.57:5679/static/videos/aeac201c-d91d-4b82-a756-2df06b55d0eb.mp4'

const QUESTIONS = [
  { id: 'era', title: '您最想讲的是哪一段时光？', hint: '选一段就好，不用想得太完整', options: ['童年', '求学', '年轻工作', '成家育儿', '退休以后'] },
  { id: 'place', title: '那时候，您生活在哪儿？', hint: '一个地名就够了', placeholder: '例如：苏州老巷、厦门海边、东北工厂' },
  { id: 'sound', title: '记忆里最清楚的一个声音是什么？', hint: '声音比画面更容易把人带回去', placeholder: '例如：评弹的三弦、机器的轰鸣、海浪' },
  { id: 'craft', title: '那时候，您最常做的一件事是什么？', hint: '做过的、融进日子里的那件事', placeholder: '例如：拉三弦、修钢琴、绣花、掌勺' },
  { id: 'person', title: '现在最想对谁说句话？', hint: '这个人会留在最后三秒', options: ['女儿', '儿子', '老伴', '师父', '弟弟', '其他'] },
  { id: 'detail', title: '关于他/她，您还记得哪件小事？', hint: '越具体越好，一个小动作也行', placeholder: '例如：他站在门口等我下班，手里还拿着伞' },
  { id: 'line', title: '如果只能留一句话给他/她，您会说什么？', hint: '这句会作为整条片子的落点', placeholder: '例如：她不知道，我在这门口站了三十年' },
  { id: 'accent', title: '想用哪种口音讲这段回忆？', hint: '慢一点、软一点的口音，更有回忆的味道', options: ['闽南口音', '苏州话口音', '上海话口音', '广普', '北方普通话'] }
]

const PACKAGES = [
  { id: 'single', name: '单条体验', vouchers: 1, price: 49, note: '新用户首单 19.9 元', firstPrice: 19.9 },
  { id: 'five', name: '记忆片段', vouchers: 5, price: 199, note: '39.8 元 / 条' },
  { id: 'twelve', name: '一部回忆录', vouchers: 12, price: 439, note: '36.6 元 / 条' },
  { id: 'twentyfour', name: '完整人生', vouchers: 24, price: 799, note: '33.3 元 / 条' }
]

const state = {
  users: {},
  tasks: {},
  orders: [],
  works: [
    { id: '14032', title: '一把三弦两台人生', subtitle: '江苏苏州 · 老评弹艺人', duration: 25, videoUrl: DEMO_VIDEO, status: 'completed' },
    { id: '14033', title: '海边的琴声', subtitle: '福建厦门 · 老钢琴调律师', duration: 25, videoUrl: 'http://8.160.163.57:5679/static/videos/c57cccba-c249-42f1-a6ba-89b0dcf5f6f6.mp4', status: 'completed' }
  ]
}

function loadState() {
  if (!config.storeFile || !fs.existsSync(config.storeFile)) return
  try {
    const saved = JSON.parse(fs.readFileSync(config.storeFile, 'utf8'))
    Object.assign(state, saved)
  } catch (e) {
    console.error('store load failed:', e.message)
  }
}

function saveState() {
  if (!config.storeFile) return
  try {
    fs.writeFileSync(config.storeFile, JSON.stringify(state, null, 2), 'utf8')
  } catch (e) {
    console.error('store save failed:', e.message)
  }
}

function defaultUser() {
  return { vouchers: 2, nickname: '回忆录作者', createdAt: Date.now() }
}

function getUser(id) {
  if (!state.users[id]) state.users[id] = defaultUser()
  return state.users[id]
}

function buildPrompt(script) {
  const shots = (script.shots || []).map(function (shot, index) {
    return '【镜头' + (index + 1) + '｜画面】' + shot
  }).join('\n')
  const lines = (script.lines || []).map(function (line, index) {
    return '【镜头' + (index + 1) + '｜说话人：现在的老人｜台词】' + line
  }).join('\n')
  return [
    '写实人生回忆录短片，' + (script.ratio || config.aspectRatio) + ' 竖屏。' + (script.title || '') + '。',
    '声线：' + (script.voice || '普通话，语速慢') + '。',
    '',
    shots,
    '',
    lines,
    '',
    'Hard rule — 只有现在的老人开口说话，回忆里的年轻人、家人、孙辈一律不分配台词，只做动作或演唱。',
    'Hard rule — ZERO on-screen text. No subtitles, captions, dates, logos, or watermarks.',
    'Hard rule — ALWAYS a real location background. No blank background.',
    'Hard rule — AGE LOCK: no elderly face or white hair inside the memory, including close-up hands.',
    'Hard rule — 现在与回忆里的讲述者必须是同一位老人，口音一致，眉眼能对上。',
    '总时长 ' + config.duration + ' 秒，口型与台词一致。'
  ].join('\n')
}

async function submitToExisting(prompt) {
  if (!config.existingApiBase || !config.existingToken) return null
  const body = {
    xyq: true,
    provider: 'xyq_web',
    model: config.model,
    prompt: prompt,
    duration: config.duration,
    aspect_ratio: config.aspectRatio,
    resolution: config.resolution
  }
  if (config.xyqSessionId) body.xyq_session_id = config.xyqSessionId
  const res = await fetch(config.existingApiBase.replace(/\/$/, '') + '/api/v1/videos', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + config.existingToken,
      'Content-Type': 'application/json',
      Accept: 'application/json'
    },
    body: JSON.stringify(body)
  })
  const json = await res.json().catch(function () { return {} })
  if (!res.ok || !json || !json.data || !json.data.id) {
    throw new Error((json && json.message) || ('upstream submit failed: ' + res.status))
  }
  return json.data
}

async function statusFromExisting(remoteId) {
  if (!config.existingApiBase || !config.existingToken || !remoteId) return null
  const res = await fetch(config.existingApiBase.replace(/\/$/, '') + '/api/v1/videos/' + encodeURIComponent(remoteId), {
    headers: { Authorization: 'Bearer ' + config.existingToken, Accept: 'application/json' }
  })
  const json = await res.json().catch(function () { return {} })
  if (!res.ok || !json || !json.data) return null
  return json.data
}

function readBody(req) {
  return new Promise(function (resolve, reject) {
    let raw = ''
    req.on('data', function (chunk) {
      raw += chunk
      if (raw.length > 2 * 1024 * 1024) reject(new Error('body too large'))
    })
    req.on('end', function () {
      if (!raw) return resolve({})
      try {
        resolve(JSON.parse(raw))
      } catch (e) {
        reject(new Error('invalid JSON'))
      }
    })
    req.on('error', reject)
  })
}

function json(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify(data))
}

loadState()

const server = http.createServer(async function (req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization')
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
  if (req.method === 'OPTIONS') {
    res.writeHead(204)
    res.end()
    return
  }

  const url = new URL(req.url, 'http://localhost')
  const pathname = url.pathname
  const method = req.method
  let body = {}
  if (method === 'POST') {
    try {
      body = await readBody(req)
    } catch (e) {
      return json(res, 400, { message: e.message })
    }
  }

  try {
    const openid = body.openid || url.searchParams.get('openid') || 'demo-openid'

    if (method === 'POST' && pathname === '/api/login') {
      getUser(openid)
      return json(res, 200, { openid: openid, nickname: state.users[openid].nickname })
    }

    if (method === 'GET' && pathname === '/api/profile') {
      const user = getUser(openid)
      return json(res, 200, {
        vouchers: user.vouchers,
        nickname: user.nickname,
        workCount: state.works.length
      })
    }

    if (method === 'GET' && pathname === '/api/interview/questions') {
      return json(res, 200, { questions: QUESTIONS })
    }

    if (method === 'POST' && pathname === '/api/script/rewrite') {
      return json(res, 200, scriptWriter.buildScript(body))
    }

    if (method === 'POST' && pathname === '/api/videos/submit') {
      const script = body.script || {}
      const user = getUser(openid)
      if (user.vouchers < 1) return json(res, 400, { message: '没有出片券' })
      user.vouchers -= 1
      try {
        const remote = await submitToExisting(buildPrompt(script))
        const id = remote ? String(remote.id) : 'task_' + Date.now()
        state.tasks[id] = {
          id: id,
          userId: openid,
          remoteId: remote ? String(remote.id) : null,
          title: script.title || '一段回忆短片',
          subtitle: script.subtitle || '',
          status: remote && remote.status ? remote.status : 'processing',
          createdAt: Date.now(),
          videoUrl: ''
        }
        saveState()
        return json(res, 200, { taskId: id, status: state.tasks[id].status, estimateSeconds: 180 })
      } catch (e) {
        user.vouchers += 1
        throw e
      }
    }

    if (method === 'GET' && pathname === '/api/videos/status') {
      const id = url.searchParams.get('taskId') || ''
      const task = state.tasks[id]
      if (!task) return json(res, 404, { message: '任务不存在' })
      const remote = await statusFromExisting(task.remoteId)
      if (remote) {
        task.status = remote.status || task.status
        task.videoUrl = remote.video_url || remote.videoUrl || task.videoUrl
      } else if (task.status === 'processing' && Date.now() - task.createdAt > 5000) {
        task.status = 'completed'
        task.videoUrl = task.videoUrl || DEMO_VIDEO
      }
      return json(res, 200, {
        taskId: id,
        status: task.status,
        progress: task.status === 'completed' ? 100 : 45,
        videoUrl: task.videoUrl
      })
    }

    if (method === 'GET' && pathname === '/api/works') {
      const works = state.works.slice()
      Object.keys(state.tasks).forEach(function (id) {
        const task = state.tasks[id]
        if (task.status !== 'completed' || task.userId !== openid) return
        works.unshift({
          id: id,
          title: task.title,
          subtitle: task.subtitle,
          duration: config.duration,
          videoUrl: task.videoUrl,
          status: 'completed'
        })
      })
      return json(res, 200, { works: works })
    }

    if (method === 'GET' && pathname === '/api/packages') {
      return json(res, 200, { packages: PACKAGES })
    }

    if (method === 'POST' && pathname === '/api/orders') {
      const pkg = PACKAGES.find(function (item) { return item.id === body.packageId })
      if (!pkg) return json(res, 400, { message: '券包不存在' })
      const order = {
        id: 'order_' + Date.now(),
        openid: openid,
        packageId: pkg.id,
        vouchers: pkg.vouchers,
        price: body.packageId === 'single' ? pkg.firstPrice : pkg.price,
        status: 'created',
        createdAt: Date.now()
      }
      state.orders.push(order)
      if (!config.wechatAppId || !config.wechatMchId) {
        order.status = 'paid'
        getUser(openid).vouchers += pkg.vouchers
      }
      saveState()
      return json(res, 200, { orderId: order.id, status: order.status, payParams: null, vouchers: pkg.vouchers })
    }

    if (method === 'POST' && pathname === '/api/voice/transcribe') {
      return json(res, 200, { text: body.hint || '记起来了，那时候的日子很慢' })
    }

    return json(res, 404, { message: 'not found' })
  } catch (e) {
    console.error(e)
    return json(res, 500, { message: e.message || 'server error' })
  }
})

server.listen(config.port, function () {
  console.log('人生传记独立后端已启动：http://localhost:' + config.port)
  console.log(config.existingApiBase ? '出片将转发到现有产品 API' : '当前为 mock 出片模式，未连接现有产品')
})
