const config = require('./config.js')
const scriptWriter = require('./script-writer.js')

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

const DEMO_VIDEO = 'http://8.160.163.57:5679/static/videos/aeac201c-d91d-4b82-a756-2df06b55d0eb.mp4'

const WORKS = [
  { id: '14032', title: '一把三弦两台人生', subtitle: '江苏苏州 · 老评弹艺人', duration: 25, videoUrl: DEMO_VIDEO, status: 'completed' },
  { id: '14033', title: '海边的琴声', subtitle: '福建厦门 · 老钢琴调律师', duration: 25, videoUrl: 'http://8.160.163.57:5679/static/videos/c57cccba-c249-42f1-a6ba-89b0dcf5f6f6.mp4', status: 'completed' }
]

function mockRequest(path, method, data) {
  switch (path) {
    case '/api/profile':
      return Promise.resolve({ vouchers: 2, nickname: '回忆录作者', workCount: WORKS.length })
    case '/api/interview/questions':
      return Promise.resolve({ questions: QUESTIONS })
    case '/api/script/rewrite':
      return Promise.resolve(scriptWriter.buildScript(data))
    case '/api/videos/submit':
      return Promise.resolve({ taskId: 'task_' + Date.now(), status: 'processing', estimateSeconds: 180 })
    case '/api/videos/status':
      return Promise.resolve({
        taskId: data.taskId,
        status: 'completed',
        progress: 100,
        videoUrl: DEMO_VIDEO
      })
    case '/api/works':
      return Promise.resolve({ works: WORKS })
    case '/api/packages':
      return Promise.resolve({ packages: PACKAGES })
    case '/api/orders':
      return Promise.resolve({ orderId: 'order_' + Date.now(), status: 'paid', vouchers: data.vouchers })
    case '/api/voice/transcribe':
      return Promise.resolve({ text: data.hint || '记起来了，那时候的日子很慢' })
    default:
      return Promise.reject(new Error('未知接口：' + path))
  }
}

function request(path, method, data) {
  if (config.useMock || !config.apiBaseUrl) {
    return mockRequest(path, method || 'GET', data || {})
  }
  return new Promise(function (resolve, reject) {
    wx.request({
      url: config.apiBaseUrl.replace(/\/$/, '') + path,
      method: method || 'GET',
      data: data || {},
      header: { 'content-type': 'application/json' },
      success: function (res) {
        if (res.statusCode >= 200 && res.statusCode < 300) resolve(res.data)
        else reject(new Error('请求失败：' + res.statusCode))
      },
      fail: reject
    })
  })
}

module.exports = {
  getProfile: function () { return request('/api/profile', 'GET') },
  getQuestions: function () { return request('/api/interview/questions', 'GET') },
  rewriteScript: function (answers, mode, nonce) { return request('/api/script/rewrite', 'POST', { answers: answers, mode: mode, nonce: nonce }) },
  submitVideo: function (script) { return request('/api/videos/submit', 'POST', { script: script }) },
  getTaskStatus: function (taskId) { return request('/api/videos/status', 'GET', { taskId: taskId }) },
  getWorks: function () { return request('/api/works', 'GET') },
  getPackages: function () { return request('/api/packages', 'GET') },
  createOrder: function (packageId, vouchers) { return request('/api/orders', 'POST', { packageId: packageId, vouchers: vouchers }) },
  transcribeVoice: function (filePath, hint) { return request('/api/voice/transcribe', 'POST', { filePath: filePath, hint: hint }) },
  config: config
}
