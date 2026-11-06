import { LoroMap } from 'loro-crdt'
import {
  findEpisode,
  getPlateChildren,
  listEpisodeMaps,
  nodeIdOf,
  nodeNameOf,
  nodeTextOf,
  serializeNode,
  setNodeText,
  type LaperDocRuntime,
  commitRuntime,
  pushLaperHistoryVersion,
} from './laper-doc-runtime.js'

function asString(v: unknown) {
  return typeof v === 'string' ? v.trim() : ''
}

function episodeMeta(runtime: LaperDocRuntime, episodeId: string) {
  const items = listEpisodeMaps(runtime)
  const idx = items.findIndex((ep) => ep.id === episodeId)
  const ep = idx >= 0 ? items[idx] : null
  return {
    episode_id: episodeId,
    episode_index: idx >= 0 ? idx + 1 : null,
    episode_title: ep?.title || '',
  }
}

function requireEpisode(runtime: LaperDocRuntime, input: any, toolName: string) {
  const episodeId = asString(input?.episode_id)
  if (!episodeId) {
    return {
      ok: false as const,
      error: `${toolName} 的 episode_id 必填 — 先调用 list_episodes 获取真实 id`,
    }
  }
  const ep = findEpisode(runtime, episodeId)
  if (!ep) {
    return {
      ok: false as const,
      error: `剧集不存在: ${episodeId}。可用剧集 id: ${listEpisodeMaps(runtime).map((e) => e.id).slice(0, 20).join(', ')}`,
    }
  }
  return { ok: true as const, episodeId, ep }
}

function childrenToNodes(children: any) {
  const nodes: any[] = []
  if (!children || typeof children.length !== 'number') return nodes
  for (let i = 0; i < children.length; i++) {
    nodes.push(children.get(i))
  }
  return nodes
}

function outlineOf(epMap: any) {
  const v = epMap?.get?.('storyOutline')
  if (typeof v === 'string') return v
  if (v && typeof v.toString === 'function') return String(v.toString())
  return ''
}

function sizeOfContainer(epMap: any, key: string) {
  const v = epMap?.get?.(key)
  if (!v) return 0
  if (typeof v.size === 'number') return v.size
  if (typeof v.length === 'number') return v.length
  if (typeof v.keys === 'function') {
    try { return [...v.keys()].length } catch { return 0 }
  }
  return 0
}

export function toolListEpisodes(runtime: LaperDocRuntime) {
  const items = listEpisodeMaps(runtime).map((ep, index) => {
    const outline = outlineOf(ep.map)
    const digest = outline.trim()
    return {
      episode_id: ep.id,
      episode_index: index + 1,
      title: ep.title,
      is_current: ep.id === runtime.activeEpisodeId,
      outline_digest: digest.slice(0, 200),
      outline_length: outline.length,
      is_outline_empty: digest.length === 0,
      scene_count: sizeOfContainer(ep.map, 'scenes'),
      beat_count: sizeOfContainer(ep.map, 'beats'),
    }
  })
  return { total: items.length, items }
}

export function toolSwitchEpisode(runtime: LaperDocRuntime, input: any) {
  const checked = requireEpisode(runtime, input, 'switch_episode')
  if (!checked.ok) return { ok: false, error: checked.error }
  runtime.activeEpisodeId = checked.episodeId
  try {
    runtime.doc.getMap('root') // no-op ensure
  } catch { /* ignore */ }
  // activeEpisodeId may be top-level text/map field
  try {
    const anyDoc = runtime.doc as any
    if (typeof anyDoc.getText === 'function') {
      // some docs store as text; ignore failures
    }
    // Prefer map set if present
    const top = (runtime.doc as any).toJSON?.()
    if (top && 'activeEpisodeId' in top) {
      // Loro may expose getMap without root; try set via getText/getMap variants
    }
  } catch { /* ignore */ }
  return { ok: true, ...episodeMeta(runtime, checked.episodeId) }
}

function readScopeNodes(runtime: LaperDocRuntime, episodeId: string, scope: any) {
  const ep = findEpisode(runtime, episodeId)
  if (!ep) return { ok: false as const, error: `剧集不存在: ${episodeId}` }
  const children = getPlateChildren(ep.map)
  const nodes = childrenToNodes(children)
  const mode = asString(scope?.mode) || 'full'
  const meta = episodeMeta(runtime, episodeId)

  if (mode === 'full') {
    return {
      ok: true as const,
      mode,
      ...meta,
      nodes: nodes.map((n, i) => serializeNode(n, i)),
    }
  }

  if (mode === 'outline') {
    // scene headings index
    const headings = nodes
      .map((n, i) => ({ ...serializeNode(n, i), scene_number: null as number | null }))
      .filter((n) => n.type === 'scene_heading')
    let sceneNumber = 0
    for (const h of headings) {
      sceneNumber += 1
      h.scene_number = sceneNumber
    }
    return { ok: true as const, mode, ...meta, scenes: headings }
  }

  if (mode === 'range') {
    const start = Math.max(0, Number(scope?.start ?? 0) || 0)
    const end = Math.min(nodes.length - 1, Number(scope?.end ?? nodes.length - 1) || 0)
    return {
      ok: true as const,
      mode,
      ...meta,
      nodes: nodes.slice(start, end + 1).map((n, i) => serializeNode(n, start + i)),
    }
  }

  if (mode === 'node') {
    const nodeId = asString(scope?.node_id)
    const idx = nodes.findIndex((n) => nodeIdOf(n) === nodeId)
    if (idx < 0) {
      return { ok: true as const, mode, ...meta, nodes: [], warning: `node_id ${nodeId} 未找到` }
    }
    const before = Number(scope?.context_before ?? 15) || 15
    const after = Number(scope?.context_after ?? 15) || 15
    const from = Math.max(0, idx - before)
    const to = Math.min(nodes.length - 1, idx + after)
    return {
      ok: true as const,
      mode,
      ...meta,
      nodes: nodes.slice(from, to + 1).map((n, i) => serializeNode(n, from + i)),
    }
  }

  if (mode === 'scene') {
    const sceneId = asString(scope?.scene_id)
    // scene_id in Laper often equals scene_heading node id
    let start = nodes.findIndex((n) => nodeIdOf(n) === sceneId && nodeNameOf(n) === 'scene_heading')
    if (start < 0) start = nodes.findIndex((n) => nodeIdOf(n) === sceneId)
    if (start < 0) {
      return { ok: true as const, mode, ...meta, nodes: [], warning: `scene_id ${sceneId} 未找到` }
    }
    let end = nodes.length - 1
    for (let i = start + 1; i < nodes.length; i++) {
      if (nodeNameOf(nodes[i]) === 'scene_heading') {
        end = i - 1
        break
      }
    }
    return {
      ok: true as const,
      mode,
      ...meta,
      nodes: nodes.slice(start, end + 1).map((n, i) => serializeNode(n, start + i)),
    }
  }

  return { ok: false as const, error: `不支持的 read_script scope.mode: ${mode}` }
}

export function toolReadScript(runtime: LaperDocRuntime, input: any) {
  const checked = requireEpisode(runtime, input, 'read_script')
  if (!checked.ok) return { error: checked.error }
  return readScopeNodes(runtime, checked.episodeId, input?.scope || { mode: 'full' })
}

export function toolGrepScript(runtime: LaperDocRuntime, input: any) {
  const checked = requireEpisode(runtime, input, 'grep_script')
  if (!checked.ok) return { error: checked.error }
  const patternRaw = input?.pattern
  const maxResults = Math.min(200, Math.max(1, Number(input?.max_results ?? input?.options?.max_results ?? 50) || 50))
  const caseSensitive = !!(input?.options?.case_sensitive)
  const ep = checked.ep
  const children = getPlateChildren(ep.map)
  const nodes = childrenToNodes(children)

  let matcher: (text: string) => boolean
  if (typeof patternRaw === 'string' && patternRaw.startsWith('/') && patternRaw.lastIndexOf('/') > 0) {
    const last = patternRaw.lastIndexOf('/')
    const body = patternRaw.slice(1, last)
    const flags = patternRaw.slice(last + 1) || (caseSensitive ? '' : 'i')
    const re = new RegExp(body, flags)
    matcher = (text) => re.test(text)
  } else {
    const needle = String(patternRaw ?? '')
    matcher = (text) => caseSensitive
      ? text.includes(needle)
      : text.toLowerCase().includes(needle.toLowerCase())
  }

  const matches: any[] = []
  for (let i = 0; i < nodes.length; i++) {
    const text = nodeTextOf(nodes[i])
    if (!text || !matcher(text)) continue
    matches.push(serializeNode(nodes[i], i))
    if (matches.length >= maxResults) break
  }
  return {
    ok: true,
    ...episodeMeta(runtime, checked.episodeId),
    pattern: patternRaw,
    total: matches.length,
    matches,
  }
}

export function toolFindNode(runtime: LaperDocRuntime, input: any) {
  const checked = requireEpisode(runtime, input, 'find_node')
  if (!checked.ok) return { error: checked.error }
  const selector = input?.selector || {}
  const ep = checked.ep
  const children = getPlateChildren(ep.map)
  const nodes = childrenToNodes(children)

  let idx = -1
  if (asString(selector.node_id)) {
    idx = nodes.findIndex((n) => nodeIdOf(n) === asString(selector.node_id))
  } else if (selector.index != null) {
    idx = Number(selector.index)
  } else if (asString(selector.type) || asString(selector.character_name) || asString(selector.text)) {
    const type = asString(selector.type)
    const character = asString(selector.character_name)
    const text = asString(selector.text)
    idx = nodes.findIndex((n) => {
      if (type && nodeNameOf(n) !== type) return false
      const t = nodeTextOf(n)
      if (character && !t.includes(character)) return false
      if (text && !t.includes(text)) return false
      return true
    })
  }

  if (idx < 0 || idx >= nodes.length) {
    return { ok: false, ...episodeMeta(runtime, checked.episodeId), error: '未找到节点' }
  }
  const before = Number(selector.context_before ?? 5) || 5
  const after = Number(selector.context_after ?? 5) || 5
  const from = Math.max(0, idx - before)
  const to = Math.min(nodes.length - 1, idx + after)
  return {
    ok: true,
    ...episodeMeta(runtime, checked.episodeId),
    index: idx,
    node: serializeNode(nodes[idx], idx),
    context: nodes.slice(from, to + 1).map((n, i) => serializeNode(n, from + i)),
  }
}

export function toolReadEntities(runtime: LaperDocRuntime, input: any) {
  const entityType = asString(input?.entity_type) || asString(input?.type)
  let episodeId = asString(input?.episode_id) || runtime.activeEpisodeId || ''
  if (['outline', 'beats', 'scenes', 'shots', 'beat', 'scene', 'shot'].includes(entityType)) {
    if (!episodeId) {
      const first = listEpisodeMaps(runtime)[0]
      episodeId = first?.id || ''
    }
    const ep = findEpisode(runtime, episodeId)
    if (!ep) return { entity_type: entityType, error: `剧集不存在: ${episodeId}` }
    if (entityType === 'outline') {
      return {
        entity_type: 'outline',
        ...episodeMeta(runtime, episodeId),
        text: outlineOf(ep.map),
      }
    }
    if (entityType === 'scenes' || entityType === 'scene') {
      const scenes = ep.map.get('scenes')
      return {
        entity_type: 'scenes',
        ...episodeMeta(runtime, episodeId),
        items: typeof scenes?.toJSON === 'function' ? scenes.toJSON() : scenes,
      }
    }
    if (entityType === 'beats' || entityType === 'beat') {
      const beats = ep.map.get('beats')
      return {
        entity_type: 'beats',
        ...episodeMeta(runtime, episodeId),
        items: typeof beats?.toJSON === 'function' ? beats.toJSON() : beats,
      }
    }
  }
  if (entityType === 'project_meta') {
    const project = (runtime.doc as any).getMap?.('project')
    return {
      entity_type: 'project_meta',
      data: typeof project?.toJSON === 'function' ? project.toJSON() : (runtime.doc.toJSON() as any).project,
    }
  }
  return {
    entity_type: entityType,
    warning: `当前代理环境暂以大纲/场次/节拍/项目元信息为主；未完整实现 entity_type=${entityType}`,
    data: null,
  }
}

function createNodeAt(children: any, index: number, node: any) {
  const map = children.insertContainer(index, new LoroMap()) as any
  const type = String(
    node?.type
    || node?.nodeName
    || node?.nodetype
    || node?.node_type
    || 'action',
  )
  map.set('nodeName', type)

  const attrs = map.setContainer('attributes', new LoroMap()) as any
  attrs.set('id', String(node?.id || node?.attributes?.id || `N_${Math.random().toString(36).slice(2, 10)}`))

  // 原站字段兼容：content / character_name / location_name / int_ext / time_of_day
  let text = node?.text ?? node?.children ?? node?.content
  if (text == null) {
    if (type === 'character' && (node?.character_name || node?.characterName)) {
      text = String(node.character_name || node.characterName)
    } else if (type === 'scene_heading') {
      const intExt = String(node?.int_ext || node?.intExt || '').trim()
      const loc = String(node?.location_name || node?.locationName || node?.location || '').trim()
      const tod = String(node?.time_of_day || node?.timeOfDay || '').trim()
      const parts = [intExt, loc].filter(Boolean).join('. ')
      text = [parts, tod].filter(Boolean).join(' - ')
    } else if (type === 'transition' && (node?.transition_type || node?.transitionType)) {
      text = String(node.transition_type || node.transitionType).replace(/_/g, ' ')
    } else {
      text = ''
    }
  }
  map.set('children', String(text ?? ''))
  return map
}

function resolveNodeRange(children: any, input: any): { start: number; end: number } | { error: string } {
  let start = input?.start != null ? Number(input.start) : NaN
  let end = input?.end != null ? Number(input.end) : NaN
  const startNodeId = asString(input?.start_node_id || input?.startNodeId || input?.range?.start_node_id)
  const endNodeId = asString(input?.end_node_id || input?.endNodeId || input?.range?.end_node_id || startNodeId)

  if ((!Number.isFinite(start) || !Number.isFinite(end)) && startNodeId) {
    let startIdx = -1
    let endIdx = -1
    for (let i = 0; i < children.length; i++) {
      const id = nodeIdOf(children.get(i))
      if (id === startNodeId) startIdx = i
      if (id === endNodeId) endIdx = i
    }
    if (startIdx < 0) return { error: `未找到 start_node_id: ${startNodeId}` }
    if (endIdx < 0) endIdx = startIdx
    start = Math.min(startIdx, endIdx)
    end = Math.max(startIdx, endIdx)
  }

  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end < start) {
    return { error: 'replace 需要有效 start/end 或 start_node_id/end_node_id' }
  }
  return { start, end }
}

export async function toolEditScript(runtime: LaperDocRuntime, input: any) {
  const checked = requireEpisode(runtime, input, 'edit_script')
  if (!checked.ok) {
    return { ok: false, op: asString(input?.op), episode_id: asString(input?.episode_id), error: checked.error }
  }
  const op = asString(input?.op)
  const ep = checked.ep
  const children = getPlateChildren(ep.map)
  if (!children) {
    return { ok: false, op, ...episodeMeta(runtime, checked.episodeId), error: '缺少 plateScript.children' }
  }
  const meta = episodeMeta(runtime, checked.episodeId)

  try {
    if (op === 'patch') {
      const updates = Array.isArray(input?.updates) ? input.updates : []
      const changed: string[] = []
      for (const upd of updates) {
        const id = asString(upd?.id || upd?.node_id)
        const text = upd?.text ?? upd?.children ?? upd?.content
        if (!id || text == null) continue
        let found = false
        for (let i = 0; i < children.length; i++) {
          const node = children.get(i)
          if (nodeIdOf(node) !== id) continue
          setNodeText(node, String(text))
          changed.push(id)
          found = true
          break
        }
        if (!found) {
          return { ok: false, op, ...meta, error: `patch 未找到 node id: ${id}` }
        }
      }
      const snapshot = commitRuntime(runtime, { last_tool: 'edit_script', op })
      void pushLaperHistoryVersion(runtime.projectId, snapshot)
      return { ok: true, op, ...meta, changed_ids: changed, changed: changed.length }
    }

    if (op === 'replace') {
      const range = resolveNodeRange(children, input)
      if ('error' in range) {
        return { ok: false, op, ...meta, error: range.error }
      }
      const { start, end } = range
      const replacement = Array.isArray(input?.replacement) ? input.replacement : []
      for (let i = end; i >= start; i--) {
        if (i < children.length) children.delete(i, 1)
      }
      for (let i = 0; i < replacement.length; i++) {
        createNodeAt(children, start + i, replacement[i])
      }
      const snapshot = commitRuntime(runtime, { last_tool: 'edit_script', op })
      void pushLaperHistoryVersion(runtime.projectId, snapshot)
      return { ok: true, op, ...meta, start, end, inserted: replacement.length }
    }

    if (op === 'delete') {
      const target = input?.target || {}
      const ids: string[] = Array.isArray(target?.ids)
        ? target.ids.map((x: any) => String(x))
        : (asString(target?.id) ? [asString(target.id)] : [])

      let start: number | null = target?.start != null ? Number(target.start) : null
      let end: number | null = target?.end != null ? Number(target.end) : start

      const rangeInput = {
        start,
        end,
        start_node_id: target?.range?.start_node_id || target?.start_node_id || input?.start_node_id,
        end_node_id: target?.range?.end_node_id || target?.end_node_id || input?.end_node_id,
        range: target?.range,
      }
      if ((start == null || end == null || !Number.isFinite(start) || !Number.isFinite(end)) && asString(rangeInput.start_node_id)) {
        const resolved = resolveNodeRange(children, rangeInput)
        if ('error' in resolved) return { ok: false, op, ...meta, error: resolved.error }
        start = resolved.start
        end = resolved.end
      }

      let deleted = 0
      if (ids.length) {
        for (let i = children.length - 1; i >= 0; i--) {
          const id = nodeIdOf(children.get(i))
          if (ids.includes(id)) {
            children.delete(i, 1)
            deleted += 1
          }
        }
      } else if (start != null && end != null && Number.isFinite(start) && Number.isFinite(end)) {
        for (let i = end; i >= start; i--) {
          if (i < children.length) {
            children.delete(i, 1)
            deleted += 1
          }
        }
      } else {
        return {
          ok: false,
          op,
          ...meta,
          error: 'delete 需要 target.ids、target.start/end，或 start_node_id/end_node_id',
        }
      }
      const snapshot = commitRuntime(runtime, { last_tool: 'edit_script', op })
      void pushLaperHistoryVersion(runtime.projectId, snapshot)
      return { ok: true, op, ...meta, deleted, start, end }
    }

    if (op === 'insert') {
      const position = input?.position || {}
      let index = position?.index != null ? Number(position.index) : children.length
      if (asString(position?.after_id)) {
        const afterId = asString(position.after_id)
        const found = [...Array(children.length)].map((_, i) => i).find((i) => nodeIdOf(children.get(i)) === afterId)
        index = found == null ? children.length : found + 1
      }
      if (asString(position?.before_id)) {
        const beforeId = asString(position.before_id)
        const found = [...Array(children.length)].map((_, i) => i).find((i) => nodeIdOf(children.get(i)) === beforeId)
        index = found == null ? 0 : found
      }
      const nodes = Array.isArray(input?.nodes) ? input.nodes : []
      for (let i = 0; i < nodes.length; i++) {
        createNodeAt(children, index + i, nodes[i])
      }
      const snapshot = commitRuntime(runtime, { last_tool: 'edit_script', op })
      void pushLaperHistoryVersion(runtime.projectId, snapshot)
      return { ok: true, op, ...meta, index, inserted: nodes.length }
    }

    if (op === 'move') {
      return { ok: false, op, ...meta, error: 'move 暂未在编剧大师代理中实现，请改用 delete+insert' }
    }

    return { ok: false, op, ...meta, error: `不支持的 edit_script.op: ${op || '(空)'}` }
  } catch (err) {
    return {
      ok: false,
      op,
      ...meta,
      error: err instanceof Error ? err.message : String(err),
    }
  }
}

export async function toolEditEntity(runtime: LaperDocRuntime, input: any) {
  const entityType = asString(input?.entity_type)
  const op = asString(input?.op) || 'update'
  if (entityType === 'outline') {
    const checked = requireEpisode(runtime, input, 'edit_entity')
    if (!checked.ok) return { ok: false, entity_type: entityType, op, error: checked.error }
    const fields = input?.fields || {}
    const mode = asString(fields.mode) || 'replace_text'
    let text = outlineOf(checked.ep.map)
    if (mode === 'replace_all') {
      text = String(fields.text ?? '')
    } else if (mode === 'append') {
      text = `${text}${text && !text.endsWith('\n') ? '\n' : ''}${String(fields.text ?? '')}`
    } else if (mode === 'prepend') {
      text = `${String(fields.text ?? '')}${text}`
    } else if (mode === 'replace_text') {
      const find = String(fields.find ?? fields.anchor ?? '')
      const replace = String(fields.replace ?? fields.text ?? '')
      if (!find) return { ok: false, entity_type: entityType, op, error: 'outline.replace_text 缺少 find' }
      if (!text.includes(find)) return { ok: false, entity_type: entityType, op, error: 'outline.replace_text 未找到锚点' }
      text = text.replace(find, replace)
    } else if (mode === 'delete_text') {
      const find = String(fields.find ?? fields.text ?? '')
      if (!find) return { ok: false, entity_type: entityType, op, error: 'outline.delete_text 缺少 find' }
      text = text.replace(find, '')
    } else {
      return { ok: false, entity_type: entityType, op, error: `outline 不支持 mode=${mode}` }
    }
    checked.ep.map.set('storyOutline', text)
    const snapshot = commitRuntime(runtime, { last_tool: 'edit_entity', entity_type: entityType })
    void pushLaperHistoryVersion(runtime.projectId, snapshot)
    return { ok: true, entity_type: entityType, op, mode, ...episodeMeta(runtime, checked.episodeId) }
  }

  if (entityType === 'project_meta' && op === 'update') {
    const fields = input?.fields || {}
    const project = (runtime.doc as any).getMap?.('project')
    if (project && typeof project.set === 'function') {
      for (const [k, v] of Object.entries(fields)) {
        if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
          project.set(k, v)
        }
      }
      const snapshot = commitRuntime(runtime, { last_tool: 'edit_entity', entity_type: entityType })
      void pushLaperHistoryVersion(runtime.projectId, snapshot)
      return { ok: true, entity_type: entityType, op }
    }
  }

  return {
    ok: false,
    entity_type: entityType,
    op,
    error: `编剧大师代理暂未完整实现 edit_entity(${entityType})，请优先用 edit_script / outline`,
  }
}

export async function toolEditEpisode(runtime: LaperDocRuntime, input: any) {
  const op = asString(input?.op) || 'update'
  if (op === 'rename' || op === 'update') {
    const checked = requireEpisode(runtime, input, 'edit_episode')
    if (!checked.ok) return { ok: false, op, error: checked.error }
    const title = asString(input?.title || input?.fields?.title)
    if (!title) return { ok: false, op, error: '缺少 title' }
    checked.ep.map.set('title', title)
    const snapshot = commitRuntime(runtime, { last_tool: 'edit_episode', op })
    void pushLaperHistoryVersion(runtime.projectId, snapshot)
    return { ok: true, op, ...episodeMeta(runtime, checked.episodeId), title }
  }
  return { ok: false, op, error: `编剧大师代理暂不支持 edit_episode.op=${op}` }
}

export async function executeLaperClientTool(
  runtime: LaperDocRuntime,
  toolName: string,
  input: any,
): Promise<{ output: any; mutated: boolean }> {
  switch (toolName) {
    case 'list_episodes':
      return { output: toolListEpisodes(runtime), mutated: false }
    case 'switch_episode':
      return { output: toolSwitchEpisode(runtime, input), mutated: false }
    case 'read_script':
      return { output: toolReadScript(runtime, input), mutated: false }
    case 'grep_script':
      return { output: toolGrepScript(runtime, input), mutated: false }
    case 'find_node':
      return { output: toolFindNode(runtime, input), mutated: false }
    case 'read_entities':
      return { output: toolReadEntities(runtime, input), mutated: false }
    case 'read_current_script_focus': {
      const episodeId = runtime.activeEpisodeId || listEpisodeMaps(runtime)[0]?.id
      if (!episodeId) return { output: { ok: false, error: '无可用剧集' }, mutated: false }
      return {
        output: {
          ...readScopeNodes(runtime, episodeId, { mode: 'range', start: 0, end: 30 }),
          has_focus: true,
        },
        mutated: false,
      }
    }
    case 'edit_script': {
      const output = await toolEditScript(runtime, input)
      return { output, mutated: !!output?.ok }
    }
    case 'edit_entity': {
      const output = await toolEditEntity(runtime, input)
      return { output, mutated: !!output?.ok }
    }
    case 'edit_episode': {
      const output = await toolEditEpisode(runtime, input)
      return { output, mutated: !!output?.ok }
    }
    default:
      return {
        output: {
          ok: false,
          error: `未知工具 ${toolName}；请只使用当前工具列表中的精确名称。`,
        },
        mutated: false,
      }
  }
}
