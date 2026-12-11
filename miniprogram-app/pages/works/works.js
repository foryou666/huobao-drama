const api = require('../../utils/api.js')
const app = getApp()

Page({
  data: {
    works: []
  },

  onShow: function () {
    const self = this
    api.getWorks().then(function (res) {
      self.setData({ works: res.works || [] })
    }).catch(function () {})
  },

  onOpen: function (e) {
    wx.navigateTo({ url: '/pages/result/result?taskId=' + e.currentTarget.dataset.id + '&view=1' })
  },

  onNew: function () {
    app.resetInterview('self')
    wx.navigateTo({ url: '/pages/interview/interview?mode=self' })
  }
})
