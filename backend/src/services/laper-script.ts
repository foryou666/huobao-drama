import { LoroDoc } from 'loro-crdt'

export type ScriptNode = {
  nodeName?: string
  type?: string
  children?: unknown
  attributes?: Record<string, unknown>
  [key: string]: unknown
}

export function nodeType(node: ScriptNode) {
  return String(node.nodeName || node.type || '')
}

export function nodeText(node: ScriptNode): string {
  const children = node.children
  if (typeof children === 'string') return children
  if (Array.isArray(children)) {
    return children.map((item) => {
      if (typeof item === 'string') return item
      if (item && typeof item === 'object' && typeof (item as any).text === 'string') return (item as any).text
      return ''
    }).join('')
  }
  return ''
}

export type AsianLine = {
  type: string
  text: string
  characterName?: string
}

/** 对齐 Laper exportToAsianTxt / asian docx 的行结构 */
export function buildAsianLines(nodes: ScriptNode[], opts: { includeSceneNumbers?: boolean } = {}): AsianLine[] {
  const includeSceneNumbers = opts.includeSceneNumbers !== false
  const lines: AsianLine[] = []
  let i = 0
  let sceneOrdinal = 0
  while (i < nodes.length) {
    const node = nodes[i]
    const type = nodeType(node)
    const text = nodeText(node).trim()
    if (!text || type === 'tips') {
      i += 1
      continue
    }
    if (type === 'scene_heading') {
      sceneOrdinal += 1
      lines.push({
        type: 'scene_heading',
        text: includeSceneNumbers ? `${sceneOrdinal}、${text}` : text,
      })
      i += 1
      continue
    }
    if (type === 'character') {
      let parenthetical = ''
      let dialogue = ''
      const next = nodes[i + 1]
      const nextType = next ? nodeType(next) : ''
      if (nextType === 'parenthetical') {
        parenthetical = nodeText(next).trim()
        i += 1
        const after = nodes[i + 1]
        if (after && nodeType(after) === 'dialogue') {
          dialogue = nodeText(after).trim()
          i += 1
        }
      } else if (nextType === 'dialogue') {
        dialogue = nodeText(next).trim()
        i += 1
      }
      let line = text
      if (parenthetical) line += `（${parenthetical}）`
      if (dialogue) line += `：${dialogue}`
      lines.push({
        type: 'character_dialogue',
        text: line,
        characterName: text,
      })
      i += 1
      continue
    }
    if (type === 'action') {
      lines.push({ type: 'action', text: `△${text}` })
      i += 1
      continue
    }
    if (type === 'transition') {
      lines.push({ type: 'transition', text: `——${text}` })
      i += 1
      continue
    }
    if (type === 'shot') {
      lines.push({ type: 'shot', text: `【${text}】` })
      i += 1
      continue
    }
    if (type === 'dialogue' || type === 'parenthetical') {
      lines.push({
        type: 'action',
        text: type === 'parenthetical' ? `（${text}）` : text,
      })
      i += 1
      continue
    }
    lines.push({ type: 'action', text })
    i += 1
  }
  return lines
}

export function formatAsianScript(nodes: ScriptNode[], opts: { includeSceneNumbers?: boolean } = {}) {
  return buildAsianLines(nodes, opts).map((l) => l.text).join('\n').replace(/^\n+/, '').trim()
}

/** 好莱坞格式纯文本（对齐 Laper exportToTxt 缩进） */
export function formatHollywoodScript(nodes: ScriptNode[]) {
  const CHAR = '                      '
  const DIA = '            '
  const PAR = '                  '
  const out: string[] = []
  for (const node of nodes) {
    const type = nodeType(node)
    const text = nodeText(node).trim()
    if (!text || type === 'tips') continue
    switch (type) {
      case 'scene_heading':
      case 'shot':
        out.push('', text.toUpperCase(), '')
        break
      case 'character':
        out.push('', `${CHAR}${text.toUpperCase()}`)
        break
      case 'dialogue':
        out.push(text.split('\n').map((n) => `${DIA}${n}`).join('\n'))
        break
      case 'parenthetical': {
        const n = text.startsWith('(') ? text : `(${text}`
        const a = n.endsWith(')') ? n : `${n})`
        out.push(`${PAR}${a}`)
        break
      }
      case 'transition':
        out.push('', `${' '.repeat(Math.max(0, 50 - text.length))}${text.toUpperCase()}`, '')
        break
      case 'action':
      default:
        out.push(text)
        break
    }
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim()
}

export interface LaperEpisodeScript {
  id: string
  title: string
  order: number
  outline: string
  script_text: string
  node_count: number
  nodes?: ScriptNode[]
}

export interface LaperProjectScriptPayload {
  project_id: string
  active_episode_id: string | null
  episodes: LaperEpisodeScript[]
}

export function parseLaperSnapshotToScript(projectId: string, snapshotBase64: string): LaperProjectScriptPayload {
  const bytes = Buffer.from(snapshotBase64, 'base64')
  const doc = new LoroDoc()
  doc.import(bytes)
  const json = doc.toJSON() as any
  const episodesRaw = Array.isArray(json?.episodes) ? json.episodes : []
  const episodes: LaperEpisodeScript[] = episodesRaw.map((ep: any, index: number) => {
    const plate = ep?.plateScript || ep?.plate_script || null
    const children = Array.isArray(plate?.children) ? plate.children as ScriptNode[] : []
    const title = String(ep?.title || `第${index + 1}集`).trim()
    const outline = typeof ep?.storyOutline === 'string'
      ? ep.storyOutline
      : (typeof ep?.story_outline === 'string' ? ep.story_outline : '')
    return {
      id: String(ep?.id || `ep_${index + 1}`),
      title,
      order: Number(ep?.order ?? index) || index,
      outline: String(outline || '').trim(),
      script_text: formatAsianScript(children),
      node_count: children.length,
      nodes: children,
    }
  }).sort((a: LaperEpisodeScript, b: LaperEpisodeScript) => a.order - b.order)

  return {
    project_id: projectId,
    active_episode_id: json?.activeEpisodeId ? String(json.activeEpisodeId) : (episodes[0]?.id || null),
    episodes,
  }
}

export async function loadLaperProjectScript(projectId: string): Promise<LaperProjectScriptPayload & { source?: string }> {
  const { getLaperDocRuntime, scriptPayloadFromRuntime } = await import('./laper-doc-runtime.js')
  const runtime = await getLaperDocRuntime(projectId)
  return {
    ...scriptPayloadFromRuntime(runtime),
    source: runtime.source,
  }
}
