const api = require('../../utils/api.js')
const app = getApp()

const recorder = typeof wx !== 'undefined' && wx.getRecorderManager ? wx.getRecorderManager() : null

Page({
  data: {
    mode: 'self',
    questions: [],
    index: 0,
    current: null,
    answers: {},
    inputValue: '',
    recording: false,
    progress: 0,
    isLast: false
  },

  onLoad: function (options) {
    const self = this
    const mode = options.mode || 'self'
    this.setData({
      mode: mode,
      answers: Object.assign({}, app.globalData.answers || {})
    })

    if (recorder && typeof recorder.onStop === 'function') {
      recorder.onStop(function (res) {
        const question = self.data.current
        if (!question) return
        api.transcribeVoice(res.tempFilePath, question.placeholder).then(function (result) {
          const patch = { inputValue: result.text || '' }
          patch['answers.' + question.id] = patch.inputValue
          self.setData(patch)
        }).catch(function () {
          wx.showToast({ icon: 'none', title: '语音转写失败，请手动输入' })
        })
      })
    }

    api.getQuestions().then(function (res) {
      const questions = res.questions || []
      self.setData({ questions: questions }, function () {
        self.syncCurrent()
      })
    }).catch(function () {
      wx.showToast({ icon: 'none', title: '问题加载失败' })
    })
  },

  syncCurrent: function () {
    const questions = this.data.questions
    const index = this.data.index
    const current = questions[index] || null
    this.setData({
      current: current,
      inputValue: current ? (this.data.answers[current.id] || '') : '',
      progress: questions.length ? Math.round((index / questions.length) * 100) : 0,
      isLast: questions.length > 0 && index === questions.length - 1
    })
  },

  saveCurrent: function () {
    const question = this.data.current
    if (!question) return
    const patch = {}
    patch['answers.' + question.id] = this.data.inputValue || ''
    this.setData(patch)
    app.globalData.answers = this.data.answers
  },

  onInput: function (e) {
    this.setData({ inputValue: e.detail.value })
  },

  onOption: function (e) {
    const value = e.currentTarget.dataset.value
    const question = this.data.current
    const patch = { inputValue: value }
    if (question) patch['answers.' + question.id] = value
    this.setData(patch)
  },

  onVoiceStart: function () {
    const self = this
    if (!recorder || typeof recorder.start !== 'function') {
      wx.showToast({ icon: 'none', title: '当前环境不支持录音，请手动输入' })
      return
    }
    this.setData({ recording: true })
    try {
      recorder.start({ duration: 60000, format: 'mp3' })
    } catch (e) {
      self.setData({ recording: false })
      wx.showToast({ icon: 'none', title: '无法录音，请手动输入' })
    }
  },

  onVoiceEnd: function () {
    if (!recorder || !this.data.recording) return
    this.setData({ recording: false })
    try {
      recorder.stop()
    } catch (e) {
      wx.showToast({ icon: 'none', title: '录音结束失败，请手动输入' })
    }
  },

  onNext: function () {
    const self = this
    this.saveCurrent()
    if (this.data.isLast) {
      wx.showLoading({ title: '正在写脚本' })
      api.rewriteScript(this.data.answers, this.data.mode).then(function (script) {
        wx.hideLoading()
        app.globalData.script = script
        wx.navigateTo({ url: '/pages/script/script' })
      }).catch(function () {
        wx.hideLoading()
        wx.showToast({ icon: 'none', title: '脚本生成失败，请重试' })
      })
      return
    }
    this.setData({ index: this.data.index + 1 }, function () {
      self.syncCurrent()
    })
  },

  onPrev: function () {
    const self = this
    if (this.data.index === 0) return
    this.saveCurrent()
    this.setData({ index: this.data.index - 1 }, function () {
      self.syncCurrent()
    })
  },

  onSkip: function () {
    const self = this
    this.setData({ inputValue: '' }, function () {
      self.saveCurrent()
      self.setData({ index: self.data.index + 1 }, function () {
        self.syncCurrent()
      })
    })
  }
})
