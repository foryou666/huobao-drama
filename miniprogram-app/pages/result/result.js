const api = require('../../utils/api.js')
const app = getApp()

Page({
  data: {
    taskId: '',
    title: '一段回忆短片',
    status: 'processing',
    statusText: '正在准备',
    progress: 10,
    steps: [],
    videoUrl: ''
  },

  onLoad: function (options) {
    const taskId = options.taskId || ''
    this.setData({ taskId: taskId })
    if (options.view === '1') {
      this.loadWork(taskId)
      return
    }
    this.updateSteps(10)
    const self = this
    this._timer = setTimeout(function () {
      self.poll()
    }, 1200)
  },

  onUnload: function () {
    if (this._timer) clearTimeout(this._timer)
  },

  loadWork: function (taskId) {
    const self = this
    api.getWorks().then(function (res) {
      const work = (res.works || []).find(function (item) {
        return item.id === taskId
      })
      if (!work) return
      self.setData({
        title: work.title,
        status: 'completed',
        statusText: '已完成',
        progress: 100,
        videoUrl: work.videoUrl || ''
      })
      self.updateSteps(100)
    }).catch(function () {})
  },

  updateSteps: function (progress) {
    const thresholds = [5, 25, 55, 90]
    const labels = ['脚本已确认', '任务排队中', '视频生成中', '成片已生成']
    const steps = labels.map(function (label, index) {
      return { label: label, done: progress >= thresholds[index] }
    })
    this.setData({ steps: steps })
  },

  poll: function () {
    const self = this
    api.getTaskStatus(this.data.taskId).then(function (res) {
      const status = res.status || 'processing'
      const progress = res.progress || 40
      self.setData({
        status: status,
        statusText: status === 'completed' ? '已完成' : '视频生成中',
        progress: status === 'completed' ? 100 : progress,
        videoUrl: res.videoUrl || ''
      })
      self.updateSteps(status === 'completed' ? 100 : progress)
      if (status !== 'completed') {
        self._timer = setTimeout(function () {
          self.poll()
        }, 2500)
      }
    }).catch(function () {
      self.setData({ statusText: '查询失败，请稍后重试' })
    })
  },

  onShareAppMessage: function () {
    const script = app.globalData.script
    return {
      title: script ? script.title : '我的一段回忆短片',
      path: '/pages/index/index'
    }
  },

  onNext: function () {
    wx.navigateTo({ url: '/pages/interview/interview?mode=' + (app.globalData.mode || 'self') })
  },

  onHome: function () {
    wx.switchTab({ url: '/pages/index/index' })
  }
})
