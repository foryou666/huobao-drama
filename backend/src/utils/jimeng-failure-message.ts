/** 即梦 history 失败时 fail_msg 机器码 → 用户可读说明 */
const JIMENG_FAIL_MSG_ZH: Record<string, string> = {
  InputTextRisk: '提示词/文本内容未通过内容安全审核，请修改后重试',
  InputTextIpBlock: '输入文本可能涉及版权限制，请修改后重试',
  InputImageRisk: '参考图未通过内容安全审核，请修改后重试',
  InputImageIpBlock: '参考图可能涉及版权限制，请修改后重试',
  InputVideoRisk: '参考视频未通过内容安全审核，请修改后重试',
  InputAudioRisk: '参考音频未通过内容安全审核，请修改后重试',
  OutputTextRisk: '生成结果文本未通过内容安全审核',
  OutputVideoRisk: '生成视频未通过内容安全审核',
  OutputVideoCopyright: '生成的视频里包含受版权保护元素，请修改提示词或参考素材后重试',
  OutputImageRisk: '生成图片未通过内容安全审核',
  ImageFaceRisk: '参考图包含人脸信息，请修改后重试',
  InputImageFace: '参考图包含人脸信息，请修改后重试',
  FaceInImage: '参考图包含人脸信息，请修改后重试',
  RealPersonRisk: '参考素材含真人或未授权肖像，请修改后重试',
  ReviewRpc: '内容审核未通过，请修改提示词或参考素材后重试',
  Param: '即梦参数校验失败（Param）：常见原因包括参考音频总时长超过 15 秒、参考素材数量/格式不符或提示词过长，请检查后重试',
  SystemBusy: '即梦服务繁忙，请稍后重试',
  TranscodeFail: '视频转码失败，请稍后重试或更换素材',
}

/** 仅含笼统文案、需结合 fail_msg 细化的 starling 提示 */
const GENERIC_JIMENG_STARLING = new Set([
  '内容不符合平台规则，请修改后重试',
])

function isJimengMachineCode(text: string): boolean {
  return /^[A-Z][A-Za-z0-9_]*$/.test(text)
}

/** 从即梦 get_history_by_ids 失败记录提取面向用户的错误说明 */
export function formatJimengHistoryFailureMessage(
  historyData: any,
  fallback: string,
): string {
  const failMsg = String(historyData?.fail_msg || '').trim()
  const failCode = String(historyData?.fail_code || '').trim()
  const starling = String(historyData?.fail_starling_message || '').trim()

  if (failMsg === 'Param' || failCode === '1001') {
    return JIMENG_FAIL_MSG_ZH.Param
  }
  if (failMsg === 'SystemBusy') {
    return JIMENG_FAIL_MSG_ZH.SystemBusy
  }

  // 上游已给出具体中文说明（非笼统 toast）时直接展示
  if (starling && !GENERIC_JIMENG_STARLING.has(starling)) {
    return starling
  }

  if (failMsg && JIMENG_FAIL_MSG_ZH[failMsg]) {
    return JIMENG_FAIL_MSG_ZH[failMsg]
  }

  if (failMsg && !isJimengMachineCode(failMsg)) {
    return failMsg
  }

  if (starling) return starling

  if (failMsg) {
    return `内容审核未通过（${failMsg}），请修改后重试`
  }

  return fallback
}
