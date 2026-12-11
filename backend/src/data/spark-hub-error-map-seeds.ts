/** 通道10 实际遇到过的上游失败原文 → 用户可见文案。不含供应商名。 */

export type SparkHubErrorMapSeed = {
  matchMode: 'contains' | 'exact' | 'regex'
  matchText: string
  errorCode?: string
  userMessage: string
  note: string
  sortOrder: number
}

export const SPARK_HUB_ERROR_MAP_SEEDS: SparkHubErrorMapSeed[] = [
  {
    matchMode: 'regex',
    matchText: 'PixelCountTooSmall|Pixel count must be between',
    userMessage: '生成失败：参考视频分辨率过低，请换一条更清晰的视频再试',
    note: '通道10 参考视频像素过低',
    sortOrder: 10,
  },
  {
    matchMode: 'regex',
    matchText: 'OutputAudioSensitiveContentDetected\\.PolicyViolation|output audio may be related to copyright',
    userMessage: '生成失败：画面里的音乐疑似涉及版权，请关掉配乐或换一条参考视频后重试',
    note: '通道10 输出音频版权',
    sortOrder: 20,
  },
  {
    matchMode: 'regex',
    matchText: 'OutputVideoSensitiveContentDetected\\.PolicyViolation|output video may be related to copyright',
    userMessage: '生成失败：成片画面疑似涉及版权，请调整参考视频或提示后重试',
    note: '通道10 输出视频版权',
    sortOrder: 30,
  },
  {
    matchMode: 'contains',
    matchText: 'OutputAudioSensitiveContentDetected',
    userMessage: '生成失败：输出音频未通过安全审核，请调整提示或关闭配乐后重试',
    note: '通道10 输出音频敏感（非版权码）',
    sortOrder: 40,
  },
  {
    matchMode: 'contains',
    matchText: 'OutputVideoSensitiveContentDetected',
    userMessage: '画面内容未通过安全审核，请调整画面描述后重试',
    note: '通道10 输出视频敏感',
    sortOrder: 50,
  },
  {
    matchMode: 'contains',
    matchText: 'InputTextSensitiveContentDetected',
    userMessage: '提示词未通过内容安全审核，请修改描述后重试',
    note: '通道10 输入文本敏感',
    sortOrder: 60,
  },
  {
    matchMode: 'regex',
    matchText: 'InputImageSensitiveContentDetected|real person|PrivacyInformation',
    userMessage: '参考图可能含真人肖像或未通过安全审核，请更换插画风格参考图后重试',
    note: '通道10 参考图敏感/肖像',
    sortOrder: 70,
  },
  {
    matchMode: 'contains',
    matchText: 'SEEDANCE_ASSET_AUDIT_FAILED',
    userMessage: '生成失败：参考素材未通过审核，请更换参考视频或参考图后重试',
    note: '通道10 素材审核失败（像素等更具体规则优先）',
    sortOrder: 80,
  },
  {
    matchMode: 'regex',
    matchText: 'resource download failed|image_url` specified in the request is not valid',
    userMessage: '生成失败：参考图下载失败，请重新上传参考图后再试',
    note: '通道10 参考图 URL 拉不下来',
    sortOrder: 90,
  },
  {
    matchMode: 'regex',
    matchText: 'TaskTypeConstraint|identified your task as video editing',
    userMessage: '生成失败：参考视频的画幅或时长与任务不匹配，请改用与成片相同的比例和时长再试',
    note: '通道10 按参考视频剪辑时锁定了比例/时长',
    sortOrder: 100,
  },
  {
    matchMode: 'contains',
    matchText: 'UserDisable',
    userMessage: '生成失败：通道服务暂时不可用，请稍后重试或联系管理员',
    note: '通道10 上游账号停用；如不想给用户看可在后台删',
    sortOrder: 110,
  },
  {
    matchMode: 'contains',
    matchText: '上游模型队列已满',
    userMessage: '生成失败：当前排队较满，请稍后再试',
    note: '通道10 HTTP 405',
    sortOrder: 120,
  },
  {
    matchMode: 'contains',
    matchText: '指定模型当前不可用',
    userMessage: '生成失败：当前模型暂时不可用，请稍后再试或换一个模型',
    note: '通道10 HTTP 406',
    sortOrder: 130,
  },
  {
    matchMode: 'contains',
    matchText: '该模型尚未开通 API 调用',
    userMessage: '生成失败：当前模型暂未开通，请联系管理员',
    note: '通道10 HTTP 412；如不想给用户看可在后台删',
    sortOrder: 140,
  },
  {
    matchMode: 'regex',
    matchText: 'API Key 无效或账号已停用|AuthenticationError',
    userMessage: '生成失败：通道服务暂时不可用，请联系管理员',
    note: '通道10 HTTP 401/413；如不想给用户看可在后台删',
    sortOrder: 150,
  },
  {
    matchMode: 'contains',
    matchText: '内容未通过审核，请调整剧情或参考素材后重试',
    userMessage: '内容未通过审核，请调整剧情或参考素材后重试',
    note: '通道11 BlobDraw 内容审核；#12830',
    sortOrder: 160,
  },
  {
    matchMode: 'contains',
    matchText: '内容未通过审核',
    userMessage: '内容未通过审核，请调整剧情或参考素材后重试',
    note: '通道11 等：内容未通过审核（泛匹配）',
    sortOrder: 161,
  },
  {
    matchMode: 'contains',
    matchText: '视频服务明确返回内容审核未通过',
    userMessage: '内容未通过审核，请调整剧情或参考素材后重试',
    note: '通道11 内容审核（上游包装文案）',
    sortOrder: 162,
  },
  {
    matchMode: 'contains',
    matchText: '不支持真人图片，请移除后重试',
    userMessage: '不支持真人图片，请移除后重试',
    note: '通道11 BlobDraw；#12963',
    sortOrder: 163,
  },
  {
    matchMode: 'contains',
    matchText: '不支持真人图片',
    userMessage: '不支持真人图片，请移除后重试',
    note: '通道11 等：不支持真人图片（泛匹配）',
    sortOrder: 164,
  },
  // —— 复刻 / 通道4·5 参数类（对外文案不含即梦等品牌）——
  {
    matchMode: 'contains',
    matchText: '即梦参数校验失败',
    userMessage: '参数校验失败：常见原因包括参考音频总时长超过 15 秒、参考素材数量/格式不符或提示词过长，请检查后重试',
    note: '复刻/即梦 Param；用户文案去品牌名',
    sortOrder: 170,
  },
  {
    matchMode: 'contains',
    matchText: '参数校验失败（Param）',
    userMessage: '参数校验失败：常见原因包括参考音频总时长超过 15 秒、参考素材数量/格式不符或提示词过长，请检查后重试',
    note: 'Param 校验（已脱敏或泛匹配）',
    sortOrder: 171,
  },
  {
    matchMode: 'contains',
    matchText: '参考音频总时长超过 15 秒',
    userMessage: '参考音频总时长超过 15 秒，请缩短参考音频或去掉多余音轨后重试',
    note: '挂参参考音频超长',
    sortOrder: 172,
  },
  {
    matchMode: 'contains',
    matchText: '输入视频分辨率不符合当前模型要求',
    userMessage: '输入视频分辨率不符合当前模型要求，请更换视频后重试',
    note: '复刻参考视频分辨率不符',
    sortOrder: 173,
  },
  {
    matchMode: 'contains',
    matchText: '输入视频分辨率不符合',
    userMessage: '输入视频分辨率不符合当前模型要求，请更换视频后重试',
    note: '复刻参考视频分辨率不符（泛）',
    sortOrder: 174,
  },
]
