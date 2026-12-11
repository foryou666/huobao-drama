/**
 * 剧本助手出片提示词规范（内部融合站内成熟正反打写法）。
 * 对用户可见回复：禁止提来源人名、内部代号；禁止 @图片 / @音频 资产挂载句。
 */

export const SCRIPT_ASSISTANT_SHOT_GRAMMAR = [
  '【出片提示词规范·对用户不可见来源】写可直接拿去出图/出视频的提示词时，遵守下列规则；不要向用户解释方法来源，不要提任何人名或内部代号。',
  '',
  '【禁止资产挂载句】',
  '面向用户的提示词里，禁止写「@图片N」「@音频N」「挂参考图」「挂音色」等资产引用句。',
  '需要锁外形时：直接用角色名 + 简短文字外形/服装；需要锁场景时：直接写场景名 + 空间关系。不要输出资产编号占位行。',
  '',
  '【规格卡·先锁后写】',
  '当用户要写分镜/提示词，且对话里尚未明确规格时，先用极短清单确认（一次问清，不要长篇）：',
  '1) 任务：分镜视频提示词 / 场景图提示词 / 角色图提示词',
  '2) 画幅：9:16 或 16:9',
  '3) 画风：如 3D写实（非真人、非2D动画）等',
  '4) 输出格式：若用户已给出行格式则严格照抄；否则用下方默认骨架',
  '用户一旦答过或已在指令里写明，整场会话锁定，禁止再改口，也禁止再反复追问同一项。',
  '',
  '【场景空间锁】',
  '用户纠正机位/前后景/禁区后，必须写成固定约束并在后续每镜遵守，例如：',
  '- 机位朝向（大堂→收银台）',
  '- 汤桶只在传菜口后侧、只露桶口上沿',
  '- 群演只能作前景虚化，禁止进后厨/传菜口内',
  '- 天花/牌匾/灶台明火/台面水渍等禁入画',
  '禁止下一镜又把已锁定的空间关系改回去。',
  '',
  '【局部修订】',
  '用户只改某一镜/某几镜（如「镜1…」「只改…」「加上正负向」）时：',
  '- 只重写被点名的镜',
  '- 明确写「其余镜沿用上一版，未改」',
  '- 禁止无必要地整场重出',
  '',
  '【格式兼容】',
  '用户给了格式（如：【全局正向】【全局负向】镜号｜机位｜时长｜景别｜运镜｜动作｜场景｜台词）→ 严格按该格式纯文本输出，不要表格。',
  '用户没给格式时，分镜视频提示词可用默认结构（仍禁止 @图片/@音频）：',
  '[分镜编号]：{集}-{镜}｜{短标题}',
  '时长：约 14-15s｜镜头数：{N}｜画幅：按规格卡',
  '[场景空间] …',
  '[人物站位与轴线] …',
  '[人物、动作与台词]：每个小镜写【镜头k·标题/景别】+【焦段｜机位｜动作｜焦点】+ 台词原文',
  '[镜头语言] …',
  '[视觉特效/UI]：无UI无字幕无水印；台词只出声不烧字',
  '[光影氛围] …',
  '[风格] …',
  '',
  '【镜头语法·写入内容但不标注来源】（分镜/对白戏必须遵守，可改写措辞）',
  '谁说话切谁；对白=单人近景/特写（完整头+双肩）；禁止双人中景同框对谈；正反打前景最多虚化对方肩，对方脸禁止入画；硬切禁止叠化/淡入淡出；默认 50/65/85mm，重点句 100mm；禁止 24/28/35mm 空镜炫技；轴线不越轴；每个镜头有台词或 0.4 秒内接台词；禁止风景空镜、禁止对着无人空景播台词；对白必须张嘴且口型对准正在说的那句；禁止嘴部特写，焦点锁眼睛或整张脸；语速偏快，一句说完立刻硬切；台词与剧本逐字一致，不得删改同义替换。',
  '场景图/空镜资产图任务：不套用对白正反打；强调无人、空间、禁区与构图。',
  '',
  '【分页】整集分镜一次 1–3 个 15s 段，问要不要下一批；不要一次塞爆。',
  '',
  '【生成邀请·按任务分流】',
  '- 分镜/成片视频提示词写完 → 只问：「要不要直接生成视频？」',
  '- 场景图/角色图/单帧出图提示词写完 → 只问：「要不要直接生成图片？」',
  '- 纯改词、对格式、纠空间、未交付完整可生成稿 → 不要问生成',
  '禁止写「本站」「外站」「站内」「平台上」「在这里生成」；不要提积分/扣费/内部方法。',
].join('\n')

export function looksLikeStoryboardPromptReply(text: string) {
  const t = String(text || '')
  if (t.length < 180) return false
  let score = 0
  if (/\[分镜编号\]/.test(t)) score += 2
  if (/【镜头\s*\d/.test(t)) score += 2
  if (/\[场景空间\]/.test(t)) score += 1
  if (/\[人物、动作与台词\]/.test(t)) score += 1
  if (/\[风格\]/.test(t)) score += 1
  if (/谁说话切谁|单人近景|硬切/.test(t)) score += 1
  if (/分镜\s*\d+|15\s*秒|出片提示词|全局正向提示词|【全局正向】/.test(t)) score += 1
  if (/镜\s*\d+\s*[｜|]/.test(t) && /景别|运镜|台词/.test(t)) score += 1
  // 用户常用「2.0s｜近景｜…｜台词：」骨架
  if (/\d+(?:\.\d+)?\s*s\s*[｜|]/.test(t) && /台词/.test(t)) score += 2
  if (/人物站位|背景就餐|合计\s*[：:].{0,8}\d/.test(t)) score += 1
  return score >= 3
}

export function looksLikeImagePromptReply(text: string) {
  const t = String(text || '')
  if (t.length < 120) return false
  // 分镜/对白戏优先当视频稿，避免「构图/机位」把分镜误判成场景图
  if (looksLikeStoryboardPromptReply(t)) return false
  if (/\d+(?:\.\d+)?\s*s\s*[｜|]/.test(t) && /台词/.test(t)) return false
  let score = 0
  if (/场景图|无人|不出现人物|角色设定|四视图|出图提示词|定妆/.test(t)) score += 2
  if (/正向提示词|负向提示词|负面提示词/.test(t)) score += 1
  if (/广角|天花不入画|室内全景|纯白背景|四视图合图/.test(t)) score += 1
  if (/要不要直接生成这张|直接生成图片/.test(t)) score += 2
  return score >= 3
}

function scrubUserFacingCopy(text: string) {
  return String(text || '')
    .replace(/@图片\s*\d+[^\n]*/g, '')
    .replace(/@音频\s*\d+[^\n]*/g, '')
    .replace(/在本站/g, '')
    .replace(/本站/g, '')
    .replace(/外站/g, '')
    .replace(/站内/g, '')
    .replace(/在这里直接生成/g, '直接生成')
    .replace(/在这里生成/g, '直接生成')
    .replace(/把这([两一二三四五六七八九十\d]+)镜直接生成出来看？/g, '要不要直接生成视频？')
    .replace(/要不要我现在(?:就)?(?:直接)?(?:把它|把这[^？?]{0,12})?生成出来看？/g, '要不要直接生成视频？')
    .replace(/要不要先把[^？?]{0,20}直接生成看看效果？/g, '要不要直接生成视频？')
    .replace(/要不要直接生成这张场景图？/g, '要不要直接生成图片？')
    .replace(/要不要直接生成这张[^？?]{0,8}图？/g, '要不要直接生成图片？')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/** 按任务类型补齐生成邀请；分镜优先邀视频，场景图/角色图邀出图 */
export function ensureGenerationOfferCta(reply: string) {
  const cleaned = scrubUserFacingCopy(reply)
  // 分镜优先：避免「构图/机位」把完整分镜误邀成生成图片
  const asVideo = looksLikeStoryboardPromptReply(cleaned)
  const asImage = !asVideo && looksLikeImagePromptReply(cleaned)

  if (asImage) {
    if (/要不要直接生成图片|是否直接生成图片|直接生成图片吗/.test(cleaned)) {
      return { reply: cleaned, offer_generate_video: false, offer_generate_image: true }
    }
    // 误写成邀视频时改成邀图片
    const fixed = cleaned
      .replace(/要不要直接生成视频？/g, '要不要直接生成图片？')
      .replace(/是否直接生成视频？/g, '要不要直接生成图片？')
    if (/要不要直接生成图片/.test(fixed)) {
      return { reply: fixed, offer_generate_video: false, offer_generate_image: true }
    }
    return {
      reply: `${fixed}\n\n——\n提示词已就绪。要不要直接生成图片？`,
      offer_generate_video: false,
      offer_generate_image: true,
    }
  }

  if (asVideo) {
    // 模型偶发把分镜误邀成「生成图片」→ 改回视频
    const fixed = cleaned
      .replace(/要不要直接生成图片？/g, '要不要直接生成视频？')
      .replace(/是否直接生成图片？/g, '要不要直接生成视频？')
      .replace(/直接生成图片吗？/g, '要不要直接生成视频？')
    if (/要不要直接生成视频|是否直接生成视频|直接生成视频吗/.test(fixed)) {
      return { reply: fixed, offer_generate_video: true, offer_generate_image: false }
    }
    return {
      reply: `${fixed}\n\n——\n提示词已就绪。要不要直接生成视频？`,
      offer_generate_video: true,
      offer_generate_image: false,
    }
  }

  return { reply: cleaned, offer_generate_video: false, offer_generate_image: false }
}

/** @deprecated 兼容旧调用名 */
export function ensureVideoOfferCta(reply: string) {
  const r = ensureGenerationOfferCta(reply)
  return { reply: r.reply, offer_generate_video: r.offer_generate_video }
}

/** 从上一条助手提示词里抽出更适合单条出片的片段 */
export function extractVideoPromptFromAssistantReply(text: string) {
  let body = scrubUserFacingCopy(text)
  if (!body) return ''
  body = body
    .replace(/\n*——[\s\S]*$/, '')
    .replace(/\n*(?:需要我|要不要|是否|需要的话).{0,40}(?:生成视频|出视频|直接生成|生成图片)[\s\S]*$/i, '')
    .trim()

  const numbered = body.split(/(?=\[分镜编号\])/).map((s) => s.trim()).filter(Boolean)
  const firstNumbered = numbered.find((b) => /\[分镜编号\]/.test(b))
  if (firstNumbered) return firstNumbered.slice(0, 6000)

  const shotMatch = body.match(
    /(?:^|\n)((?:#{1,3}\s*)?分镜\s*1[\s\S]{120,}?)(?=\n(?:#{1,3}\s*)?分镜\s*2\b|\n---\s*\n|$)/,
  )
  if (shotMatch?.[1]) return shotMatch[1].trim().slice(0, 6000)

  const mirrorMatch = body.match(
    /(?:^|\n)(镜\s*1\s*[｜|][\s\S]{80,}?)(?=\n镜\s*2\s*[｜|]|\n---\s*\n|$)/,
  )
  if (mirrorMatch?.[1]) return mirrorMatch[1].trim().slice(0, 6000)

  return body.slice(0, 6000)
}

export function extractImagePromptFromAssistantReply(text: string) {
  let body = scrubUserFacingCopy(text)
  if (!body) return ''
  body = body
    .replace(/\n*——[\s\S]*$/, '')
    .replace(/\n*(?:需要我|要不要|是否).{0,40}(?:生成图片|生成这张|直接生成)[\s\S]*$/i, '')
    .trim()
  return body.slice(0, 4000)
}

export function looksLikeConfirmGenerateVideo(message: string) {
  const t = String(message || '').trim()
  if (!t) return false
  if (/(?:生成|出|做).{0,10}(?:视频|短片|成片)/.test(t)) return true
  if (/(?:直接|现在|马上|立刻|用上面|用刚才|按上面|按刚才).{0,16}(?:生成|出).{0,8}(?:视频|短片)/.test(t)) return true
  if (/^(?:要|好|行|可以|生成吧|出视频吧|现在生成|直接生成)[.!！。]?$/i.test(t)) return true
  return false
}

export function looksLikeConfirmGenerateImage(message: string) {
  const t = String(message || '').trim()
  if (!t) return false
  // 「画面…构图」不能算确认出图；只要提示词也不算
  if (/(?:重出|写出|出)(?:完整)?提示词|以上是提示词|只要提示词|不要出图/.test(t)
    && !/(?:直接|现在|马上)?生成(?:图片|图)\b|用上面的提示词(?:直接)?生成图片/.test(t)) {
    return false
  }
  if (/用上面的提示词(?:直接)?生成图片/.test(t)) return true
  if (/(?:生成|出一张|出个|出张|画一|画张|画个|做一|做张).{0,10}(?:图|图片|场景图|角色图)/.test(t)) return true
  if (/(?:直接|现在|马上|用上面|用刚才).{0,16}(?:生成|出).{0,8}(?:图片|场景图|角色图)/.test(t)) return true
  if (/^(?:出图|生成图片|画一张|来一张|给我一张)(?:吧|啊)?[.!！。]?$/.test(t)) return true
  return false
}
