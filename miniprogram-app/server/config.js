module.exports = {
  port: Number(process.env.MEMOIR_PORT || 5780),
  // 现有产品地址。留空时用内置 mock 出片，不调用上游。
  existingApiBase: process.env.MEMOIR_EXISTING_API_BASE || '',
  existingToken: process.env.MEMOIR_EXISTING_TOKEN || '',
  xyqSessionId: process.env.MEMOIR_XYQ_SESSION_ID || '',
  model: 'xyq-video-seedance-2.5-flash',
  duration: 25,
  resolution: '480p',
  aspectRatio: '9:16',
  // 微信支付参数接入后再填；未配置时下单走演示模式。
  wechatAppId: process.env.MEMOIR_WECHAT_APPID || '',
  wechatMchId: process.env.MEMOIR_WECHAT_MCHID || '',
  storeFile: process.env.MEMOIR_STORE_FILE || ''
}
