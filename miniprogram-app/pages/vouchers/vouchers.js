const api = require('../../utils/api.js')

Page({
  data: {
    vouchers: 0,
    packages: []
  },

  onShow: function () {
    const self = this
    api.getProfile().then(function (profile) {
      self.setData({ vouchers: profile.vouchers || 0 })
    }).catch(function () {})
    api.getPackages().then(function (res) {
      self.setData({ packages: res.packages || [] })
    }).catch(function () {})
  },

  onBuy: function (e) {
    const self = this
    const id = e.currentTarget.dataset.id
    const pkg = this.data.packages.find(function (item) {
      return item.id === id
    })
    if (!pkg) return
    const price = id === 'single' ? pkg.firstPrice : pkg.price
    wx.showModal({
      title: '确认购买',
      content: pkg.name + '，' + pkg.vouchers + ' 张券，¥' + price + '。演示环境不会真实扣款。',
      success: function (res) {
        if (!res.confirm) return
        wx.showLoading({ title: '正在下单' })
        api.createOrder(pkg.id, pkg.vouchers).then(function () {
          wx.hideLoading()
          wx.showToast({ title: '购买成功', icon: 'success' })
          self.setData({ vouchers: self.data.vouchers + pkg.vouchers })
        }).catch(function () {
          wx.hideLoading()
          wx.showToast({ icon: 'none', title: '下单失败，请重试' })
        })
      }
    })
  }
})
