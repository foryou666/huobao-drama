/** 角色定妆照生成时的固定风格与构图要求 */
export const CHARACTER_IMAGE_STYLE_PROMPT =
  '电影级人物定妆照。真人电影角色定妆照，白色纯背景，左侧为面部特写，右侧为全身三视图（正面、侧面、背面），人物完整入画，无遮挡，站姿自然'

/** 3D 横屏四视图（近身+正/侧/背全身）— 写入 image_prompt 后不再追加真人定妆模板 */
export const CHARACTER_3D_FOURVIEW_STYLE_PROMPT = [
  '【画风】电影级半写实3D渲染（3D写实），横屏16:9角色设定图，精致建模，真实物理材质，禁止真人实拍、禁止扁平贴纸、禁止二次元。',
  '【必须】同一张角色设定四视图合图，必须横图一排四格并排（禁止2×2、禁止竖排），从左到右且仅包含以下四格（顺序固定、缺一不可）：',
  '①近身正面照：胸部以上半身/胸像，正面朝向镜头，五官清晰可读；',
  '②全身正面照：从头到脚完整入镜，正面站姿T-pose或A-pose，双手自然张开；',
  '③全身侧面照：从头到脚完整入镜，严格侧身90度站姿；',
  '④全身背面照：从头到脚完整入镜，背对镜头站姿；',
  '四格同一人物、同一发型服装配饰与身高比例；纯白色背景，无地面杂物、无场景；全身格脚底对齐、主体居中。',
].join('')

/** 场景主图生成时的固定风格与构图要求 */
export const SCENE_IMAGE_STYLE_PROMPT =
  '真人实拍场景设定图，完整展示场景空间结构、前景、中景、后景关系，固定陈设清晰，主视觉区域明确，不出现人物，不出现动物，不出现动态主体，适合作为后续分镜、镜头承接、场景一致性锁定参考图'

export function hasCharacterImageStylePrompt(text: string): boolean {
  return text.includes('真人电影角色定妆照')
    || text.includes('3D写实')
    || text.includes('角色设定四视图合图')
}

/** 3D 横屏场景设定（无人物）— 写入 prompt 后不再追加真人实拍模板 */
export const SCENE_3D_STYLE_PROMPT = [
  '【画风】电影级半写实3D渲染（3D写实），横屏16:9场景设定图，精致建模，真实物理材质，禁止真人实拍、禁止扁平贴纸、禁止二次元。',
  '完整展示场景空间结构、前景中景后景关系，固定陈设清晰，主视觉区域明确；',
  '不出现人物，不出现动物，不出现动态主体，适合作为后续分镜与场景一致性锁定参考图。',
].join('')

export function hasSceneImageStylePrompt(text: string): boolean {
  return text.includes('真人实拍场景设定图')
    || text.includes('3D写实')
    || text.includes('场景设定图')
}

export function appendCharacterImageStylePrompt(prompt: string): string {
  const trimmed = prompt.trim()
  if (!trimmed || hasCharacterImageStylePrompt(trimmed)) return trimmed
  return `${trimmed.replace(/[，,]\s*$/, '')}，${CHARACTER_IMAGE_STYLE_PROMPT}`
}

export function appendSceneImageStylePrompt(prompt: string): string {
  const trimmed = prompt.trim()
  if (!trimmed || hasSceneImageStylePrompt(trimmed)) return trimmed
  return `${trimmed.replace(/[，,]\s*$/, '')}，${SCENE_IMAGE_STYLE_PROMPT}`
}

export function shouldRefreshCharacterImagePrompt(prompt?: string | null): boolean {
  const trimmed = prompt?.trim() || ''
  if (!trimmed) return true
  return !hasCharacterImageStylePrompt(trimmed)
}

export function shouldRefreshSceneImagePrompt(prompt?: string | null): boolean {
  const trimmed = prompt?.trim() || ''
  if (!trimmed) return true
  return !hasSceneImageStylePrompt(trimmed)
}

export function buildDefaultCharacterImagePrompt(char: {
  name: string
  appearance?: string | null
  description?: string | null
}) {
  const traits = char.appearance || char.description || '人物特征待补充'
  return `${char.name}，${traits}，${CHARACTER_IMAGE_STYLE_PROMPT}`
}

export function buildDefaultSceneImagePrompt(scene: {
  location: string
  time?: string | null
  prompt?: string | null
}) {
  const details = scene.prompt?.trim()
    || `${scene.location}${scene.time ? `，${scene.time}` : ''}`
  return appendSceneImageStylePrompt(details)
}
