/** 在线充值入口：不限制访问域名，由后端支付配置决定是否可用 */
export function useRechargeAccess() {
  const rechargeEnabled = computed(() => true)
  return { rechargeEnabled }
}
