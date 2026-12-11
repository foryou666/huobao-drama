const api = require('../../utils/api.js')
const app = getApp()

Page({
  data: {
    vouchers: 0,
    works: []
  },

  onShow: function () {
    const self = this
    api.getProfile().then(function (profile) {
      self.setData({ vouchers: profile.vouchers || 0 })
    }).catch(function () {})
    api.getWorks().then(function (res) {
      self.setData({ works: (res.works || []).slice(0, 2) })
    }).catch(function () {})
  },

  onSelf: function () {
    app.resetInterview('self')
    wx.navigateTo({ url: '/pages/interview/interview?mode=self' })
  },

  onParent: function () {
    app.resetInterview('parent')
    wx.navigateTo({ url: '/pages/interview/interview?mode=parent' })
  },

  onVouchers: function () {
    wx.switchTab({ url: '/pages/vouchers/vouchers' })
  },

  onWork: function (e) {
    wx.navigateTo({ url: '/pages/result/result?taskId=' + e.currentTarget.dataset.id + '&view=1' })
  }
})
