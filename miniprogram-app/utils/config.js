module.exports = {
  // 独立后端地址；留空时前端使用内置 mock 数据，便于没有后端也能预览。
  apiBaseUrl: '',
  // 接上真实后端后改为 false。
  useMock: true,
  // 微信支付、订阅消息所需参数由后端下发，小程序端不保存密钥。
  subscribeTemplateId: ''
}
