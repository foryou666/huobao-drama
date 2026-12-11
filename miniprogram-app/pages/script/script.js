const api = require('../../utils/api.js')
const app = getApp()

Page({
  data: {
    script: null,
    vouchers: 0,
    editing: false,
    linesText: ''
  },

  onShow: function () {
    const script = app.globalData.script
    if (script) {
      this.setData({
        script: script,
        linesText: (script.lines || []).join('\n')
      })
    }
    const self = this
    api.getProfile().then(function (profile) {
      self.setData({ vouchers: profile.vouchers || 0 })
    }).catch(function () {})
  },

  onEdit: function () {
    this.setData({ editing: true, linesText: (this.data.script.lines || []).join('\n') })
  },

  onLinesInput: function (e) {
    this.setData({ linesText: e.detail.value })
  },

  onCancelEdit: function () {
    this.setData({ editing: false, linesText: (this.data.script.lines || []).join('\n') })
  },

  onSaveLines: function () {
    const lines = this.data.linesText.split('\n').map(function (line) {
      return line.trim()
    }).filter(function (line) {
      return line.length > 0
    })
    if (!lines.length) {
      wx.showToast({ icon: 'none', title: '台词不能为空' })
      return
    }
    const script = Object.assign({}, this.data.script, { lines: lines })
    app.globalData.script = script
    this.setData({ script: script, editing: false })
  },

  onRegenerate: function () {
    const self = this
    wx.showLoading({ title: '正在重写' })
    api.rewriteScript(app.globalData.answers || {}, app.globalData.mode, Date.now()).then(function (script) {
      wx.hideLoading()
      app.globalData.script = script
      self.setData({ script: script, linesText: (script.lines || []).join('\n'), editing: false })
    }).catch(function () {
      wx.hideLoading()
      wx.showToast({ icon: 'none', title: '重写失败，请重试' })
    })
  },

  onVouchers: function () {
    wx.switchTab({ url: '/pages/vouchers/vouchers' })
  },

  onBack: function () {
    wx.navigateTo({ url: '/pages/interview/interview?mode=' + (app.globalData.mode || 'self') })
  },

  onConfirm: function () {
    const self = this
    if (this.data.vouchers <= 0) {
      wx.showModal({
        title: '还没有出片券',
        content: '先去券包买一张，再回来出片。',
        confirmText: '去券包',
        success: function (res) {
          if (res.confirm) self.onVouchers()
        }
      })
      return
    }
    wx.showModal({
      title: '确认出片',
      content: '将消耗 1 张出片券，生成一条 25 秒短片。生成失败会自动退券。',
      confirmText: '确认',
      success: function (res) {
        if (!res.confirm) return
        wx.showLoading({ title: '正在提交' })
        api.submitVideo(self.data.script).then(function (result) {
          wx.hideLoading()
          app.globalData.taskId = result.taskId
          wx.navigateTo({ url: '/pages/result/result?taskId=' + result.taskId })
        }).catch(function () {
          wx.hideLoading()
          wx.showToast({ icon: 'none', title: '提交失败，请重试' })
        })
      }
    })
  }
})
