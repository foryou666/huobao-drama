import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  AlignmentType,
  PageBreak,
  convertInchesToTwip,
} from 'docx'
import {
  buildAsianLines,
  formatAsianScript,
  formatHollywoodScript,
  nodeText,
  nodeType,
  type LaperEpisodeScript,
  type ScriptNode,
} from './laper-script.js'
import { getLaperDocRuntime, scriptPayloadWithNodesFromRuntime } from './laper-doc-runtime.js'
import { getLaperProjectDetail } from './laper-web-client.js'

export type LaperExportTarget = 'script' | 'outline'
export type LaperExportStyle = 'asian' | 'hollywood'
export type LaperExportFormat = 'txt' | 'docx' | 'fdx'

export type LaperExportInput = {
  projectId: string
  target?: LaperExportTarget
  style?: LaperExportStyle
  format?: LaperExportFormat
  episodeIds?: string[] | null
  includeSceneNumbers?: boolean
}

function safeName(input: string) {
  return String(input || 'screenplay')
    .replace(/[\\/:*?"<>|]+/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80) || 'screenplay'
}

function coverTxt(opts: {
  title?: string
  author?: string
  asian?: boolean
}) {
  const lines: string[] = ['', '', '']
  if (opts.title) {
    lines.push(`                    ${opts.asian ? opts.title : opts.title.toUpperCase()}`)
    lines.push('')
  }
  if (opts.author) {
    lines.push(`                    ${opts.asian ? '编剧' : 'Written by'}`)
    lines.push(`                    ${opts.author}`)
  }
  lines.push('', '─'.repeat(60), '')
  return lines
}

function selectEpisodes(episodes: LaperEpisodeScript[], episodeIds?: string[] | null) {
  if (!episodeIds?.length) return episodes
  const set = new Set(episodeIds.map(String))
  const selected = episodes.filter((ep) => set.has(ep.id))
  return selected.length ? selected : episodes
}

function xmlEscape(s: string) {
  return String(s || '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function fdxParagraph(type: string, text: string, number?: string) {
  const num = number != null ? ` Number="${xmlEscape(number)}"` : ''
  return `  <Paragraph Type="${type}"${num}>\n    <Text>${xmlEscape(text.replace(/\r?\n/g, ' '))}</Text>\n  </Paragraph>`
}

function buildFdx(episodes: LaperEpisodeScript[], meta: { title?: string; author?: string }) {
  const paras: string[] = []
  let scene = 0
  for (const ep of episodes) {
    const nodes = ep.nodes || []
    for (const node of nodes) {
      const type = nodeType(node)
      const text = nodeText(node).trim()
      if (!text || type === 'tips') continue
      if (type === 'scene_heading') {
        scene += 1
        paras.push(fdxParagraph('Scene Heading', text, String(scene)))
        continue
      }
      const map: Record<string, string> = {
        action: 'Action',
        character: 'Character',
        dialogue: 'Dialogue',
        parenthetical: 'Parenthetical',
        transition: 'Transition',
        shot: 'Shot',
      }
      const fdxType = map[type] || 'Action'
      for (const line of text.split(/\r?\n/).map((x) => x.trim()).filter(Boolean)) {
        paras.push(fdxParagraph(fdxType, line))
      }
    }
  }

  const titleBlock = `
</Content>

<TitlePage>
  <Content>${meta.title || meta.author ? `
    <Paragraph>
      <Text>${xmlEscape((meta.title || '').toUpperCase())}</Text>
    </Paragraph>
    ${meta.author ? `
    <Paragraph>
      <Text>Written by</Text>
    </Paragraph>
    <Paragraph>
      <Text>${xmlEscape(meta.author)}</Text>
    </Paragraph>` : ''}` : ''}
  </Content>
</TitlePage>

<PageLayout BackgroundColor="#FFFFFFFFFFFF" BottomMargin="72" BreakDialogueAndActionAtSentences="Yes" DocumentLeading="Normal" FooterMargin="36" ForegroundColor="#000000000000" HeaderMargin="36" TopMargin="72" UsesSmartQuotes="Yes"/>
</FinalDraft>`

  return `<?xml version="1.0" encoding="UTF-8" standalone="no" ?>
<FinalDraft DocumentType="Script" Template="No" Version="5">

<Content>
${paras.join('\n')}
${titleBlock}`
}

function buildOutlineTxt(episodes: LaperEpisodeScript[], meta: { title?: string; author?: string }) {
  const parts: string[] = []
  if (meta.title) parts.push(`# ${meta.title}`, '')
  if (meta.author) parts.push(`编剧：${meta.author}`, '')
  for (const ep of episodes) {
    parts.push(`## ${ep.title}`, '')
    parts.push(ep.outline?.trim() || '（暂无大纲）', '', '---', '')
  }
  return parts.join('\n').trim() + '\n'
}

function buildScriptTxt(
  episodes: LaperEpisodeScript[],
  style: LaperExportStyle,
  meta: { title?: string; author?: string; includeSceneNumbers?: boolean },
) {
  const asian = style === 'asian'
  const parts = [...coverTxt({ ...meta, asian })]
  for (let i = 0; i < episodes.length; i++) {
    const ep = episodes[i]
    if (episodes.length > 1) {
      parts.push('', `======== ${ep.title} ========`, '')
    }
    const nodes = ep.nodes || []
    const body = asian
      ? formatAsianScript(nodes, { includeSceneNumbers: meta.includeSceneNumbers })
      : formatHollywoodScript(nodes)
    parts.push(body)
    if (asian && i === episodes.length - 1) {
      parts.push('', '                    —— 剧终 ——')
    }
  }
  return parts.join('\n').replace(/\n{4,}/g, '\n\n\n')
}

async function buildScriptDocx(
  episodes: LaperEpisodeScript[],
  style: LaperExportStyle,
  meta: { title?: string; author?: string; includeSceneNumbers?: boolean },
) {
  const asian = style === 'asian'
  const children: Paragraph[] = []
  const font = asian ? 'SimSun' : 'Courier New'

  if (meta.title) {
    for (let i = 0; i < 8; i++) children.push(new Paragraph({ children: [] }))
    children.push(new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 400 },
      children: [new TextRun({
        text: asian ? meta.title : meta.title.toUpperCase(),
        bold: true,
        size: asian ? 48 : 32,
        font,
      })],
    }))
    if (meta.author) {
      children.push(new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 200, after: 120 },
        children: [new TextRun({ text: asian ? '编剧' : 'Written by', font, size: 24 })],
      }))
      children.push(new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [new TextRun({ text: meta.author, font, size: asian ? 28 : 24 })],
      }))
    }
    children.push(new Paragraph({ children: [new PageBreak()] }))
  }

  for (let ei = 0; ei < episodes.length; ei++) {
    const ep = episodes[ei]
    if (episodes.length > 1) {
      children.push(new Paragraph({
        spacing: { before: 200, after: 300 },
        children: [new TextRun({ text: ep.title, bold: true, font, size: 28 })],
      }))
    }
    const nodes = ep.nodes || []
    if (asian) {
      for (const line of buildAsianLines(nodes, { includeSceneNumbers: meta.includeSceneNumbers })) {
        if (line.type === 'scene_heading' || line.type === 'shot') {
          children.push(new Paragraph({
            spacing: { before: 280, after: 120 },
            children: [new TextRun({ text: line.text, bold: true, font, size: 24 })],
          }))
        } else if (line.type === 'character_dialogue') {
          const name = line.characterName || ''
          const rest = line.text.slice(name.length)
          children.push(new Paragraph({
            spacing: { before: 160, after: 80 },
            children: [
              new TextRun({ text: name, bold: true, font, size: 24 }),
              ...(rest ? [new TextRun({ text: rest, font, size: 24 })] : []),
            ],
          }))
        } else if (line.type === 'transition') {
          children.push(new Paragraph({
            alignment: AlignmentType.RIGHT,
            spacing: { before: 160, after: 160 },
            children: [new TextRun({ text: line.text, font, size: 24 })],
          }))
        } else {
          children.push(new Paragraph({
            spacing: { before: 80, after: 80 },
            children: [new TextRun({ text: line.text, font, size: 24 })],
          }))
        }
      }
    } else {
      for (const node of nodes) {
        const type = nodeType(node)
        const text = nodeText(node).trim()
        if (!text || type === 'tips') continue
        if (type === 'scene_heading' || type === 'shot') {
          children.push(new Paragraph({
            spacing: { before: 280, after: 120 },
            children: [new TextRun({ text: text.toUpperCase(), bold: type === 'scene_heading', font, size: 24 })],
          }))
        } else if (type === 'character') {
          children.push(new Paragraph({
            spacing: { before: 160, after: 0 },
            indent: { left: convertInchesToTwip(2.2) },
            children: [new TextRun({ text: text.toUpperCase(), font, size: 24 })],
          }))
        } else if (type === 'dialogue') {
          children.push(new Paragraph({
            spacing: { before: 0, after: 120 },
            indent: { left: convertInchesToTwip(1.15), right: convertInchesToTwip(1.15) },
            children: [new TextRun({ text, font, size: 24 })],
          }))
        } else if (type === 'parenthetical') {
          const n = text.startsWith('(') ? text : `(${text}`
          const a = n.endsWith(')') ? n : `${n})`
          children.push(new Paragraph({
            spacing: { before: 0, after: 0 },
            indent: { left: convertInchesToTwip(1.8), right: convertInchesToTwip(2.2) },
            children: [new TextRun({ text: a, italics: true, color: '888888', font, size: 24 })],
          }))
        } else if (type === 'transition') {
          children.push(new Paragraph({
            alignment: AlignmentType.RIGHT,
            spacing: { before: 160, after: 160 },
            children: [new TextRun({ text: text.toUpperCase(), font, size: 24 })],
          }))
        } else {
          children.push(new Paragraph({
            spacing: { before: 120, after: 120 },
            children: [new TextRun({ text, font, size: 24 })],
          }))
        }
      }
    }
    if (ei < episodes.length - 1) {
      children.push(new Paragraph({ children: [new PageBreak()] }))
    }
  }

  if (asian) {
    children.push(new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 600 },
      children: [new TextRun({ text: '—— 剧终 ——', bold: true, font, size: 24 })],
    }))
  }

  const doc = new Document({
    sections: [{
      properties: {
        page: {
          margin: {
            top: convertInchesToTwip(1),
            bottom: convertInchesToTwip(1),
            left: convertInchesToTwip(asian ? 1.2 : 1.5),
            right: convertInchesToTwip(asian ? 1.2 : 1.5),
          },
        },
      },
      children,
    }],
  })
  return Buffer.from(await Packer.toBuffer(doc))
}

async function buildOutlineDocx(episodes: LaperEpisodeScript[], meta: { title?: string; author?: string }) {
  const children: Paragraph[] = []
  if (meta.title) {
    children.push(new Paragraph({
      spacing: { after: 200 },
      children: [new TextRun({ text: meta.title, bold: true, size: 36, font: 'SimSun' })],
    }))
  }
  if (meta.author) {
    children.push(new Paragraph({
      spacing: { after: 300 },
      children: [new TextRun({ text: `编剧：${meta.author}`, size: 22, font: 'SimSun' })],
    }))
  }
  for (const ep of episodes) {
    children.push(new Paragraph({
      spacing: { before: 240, after: 120 },
      children: [new TextRun({ text: ep.title, bold: true, size: 28, font: 'SimSun' })],
    }))
    for (const line of (ep.outline || '（暂无大纲）').split(/\r?\n/)) {
      children.push(new Paragraph({
        spacing: { after: 60 },
        children: [new TextRun({ text: line || ' ', size: 22, font: 'SimSun' })],
      }))
    }
  }
  const doc = new Document({ sections: [{ children }] })
  return Buffer.from(await Packer.toBuffer(doc))
}

export async function exportLaperProject(input: LaperExportInput) {
  const target = input.target || 'script'
  const style = input.style || 'asian'
  const format = input.format || 'txt'
  if (target === 'script' && format === 'fdx' && style === 'asian') {
    // FDX 本身是好莱坞结构；中文内容仍可导出为 FDX
  }
  if (target === 'outline' && format === 'fdx') {
    throw new Error('大纲不支持导出为 FDX')
  }

  const [detail, runtime] = await Promise.all([
    getLaperProjectDetail(input.projectId),
    getLaperDocRuntime(input.projectId),
  ])
  const payload = scriptPayloadWithNodesFromRuntime(runtime)
  const episodes = selectEpisodes(payload.episodes, input.episodeIds)
  if (!episodes.length) throw new Error('没有可导出的分集')

  const title = String(detail?.title || 'screenplay')
  const author = String(detail?.author || detail?.owner_nickname || '').trim()
  const base = safeName(title)
  const scope = episodes.length === payload.episodes.length
    ? '全剧'
    : (episodes.length === 1 ? safeName(episodes[0].title) : `${episodes.length}集`)
  const styleTag = target === 'outline' ? '大纲' : (style === 'asian' ? '中文' : '好莱坞')

  if (target === 'outline') {
    if (format === 'docx') {
      const buffer = await buildOutlineDocx(episodes, { title, author })
      return {
        filename: `${base}-${scope}-大纲.docx`,
        mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        buffer,
      }
    }
    const text = buildOutlineTxt(episodes, { title, author })
    return {
      filename: `${base}-${scope}-大纲.txt`,
      mime: 'text/plain; charset=utf-8',
      buffer: Buffer.from(`\uFEFF${text}`, 'utf8'),
    }
  }

  if (format === 'fdx') {
    const xml = buildFdx(episodes, { title, author })
    return {
      filename: `${base}-${scope}.fdx`,
      mime: 'application/xml; charset=utf-8',
      buffer: Buffer.from(`\uFEFF${xml}`, 'utf8'),
    }
  }

  if (format === 'docx') {
    const buffer = await buildScriptDocx(episodes, style, {
      title,
      author,
      includeSceneNumbers: input.includeSceneNumbers !== false,
    })
    return {
      filename: `${base}-${scope}-${styleTag}.docx`,
      mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      buffer,
    }
  }

  const text = buildScriptTxt(episodes, style, {
    title,
    author,
    includeSceneNumbers: input.includeSceneNumbers !== false,
  })
  return {
    filename: `${base}-${scope}-${styleTag}.txt`,
    mime: 'text/plain; charset=utf-8',
    buffer: Buffer.from(`\uFEFF${text}`, 'utf8'),
  }
}
