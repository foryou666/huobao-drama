/**
 * 纯算术自测：非会员 / 会员九折 / 活动四折 对通道10 刊例的影响。
 * node backend/scripts/_test-channel10-membership-math.mjs
 */
const LIST = { fast: 60, vip: 140, s25: 200 }

function apply(mult) {
  return {
    fast: Math.max(1, Math.round(LIST.fast * mult)),
    vip: Math.max(1, Math.round(LIST.vip * mult)),
    s25: Math.max(1, Math.round(LIST.s25 * mult)),
  }
}

const cases = [
  { name: '非会员', mult: 1 },
  { name: '会员常驻九折', mult: 0.9 },
  { name: '会员+活动四折', mult: 0.4 },
]

console.log('通道10 积分/秒（刊例 Fast60 / 2.0=140 / 2.5=200）')
for (const c of cases) {
  const r = apply(c.mult)
  console.log(
    `${c.name}: Fast ${r.fast}(=¥${(r.fast / 100).toFixed(2)}) · 2.0 ${r.vip}(=¥${(r.vip / 100).toFixed(2)}) · 2.5 ${r.s25}(=¥${(r.s25 / 100).toFixed(2)})`,
  )
}

const nonMember = apply(1)
if (nonMember.fast !== 60 || nonMember.vip !== 140 || nonMember.s25 !== 200) {
  console.error('FAIL: 非会员价被改动')
  process.exit(1)
}
const member = apply(0.9)
if (member.vip !== 126) {
  console.error('FAIL: 会员九折 2.0 应为 126', member)
  process.exit(1)
}
const promo = apply(0.4)
if (promo.vip !== 56 || promo.fast !== 24) {
  console.error('FAIL: 活动四折计算错误', promo)
  process.exit(1)
}
if (promo.vip < 19) {
  console.error('FAIL: 活动价不应压过特价体感下限示意')
  process.exit(1)
}
console.log('OK')
