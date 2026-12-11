/**
 * 漫剧实战营三档班次（同一套课表，按天数封顶）
 * 1个月 = 第1–30天；2个月 = 第1–60天；3个月 = 第1–90天
 */
export type CourseTrackId = 'month1' | 'month2' | 'month3'

export type CourseTrackDef = {
  id: CourseTrackId
  label: string
  shortLabel: string
  months: 1 | 2 | 3
  maxDay: number
  goal: string
}

export const COURSE_TRACKS: CourseTrackDef[] = [
  {
    id: 'month1',
    label: '1个月 · 入门基础班',
    shortLabel: '1个月班',
    months: 1,
    maxDay: 30,
    goal: '掌握出片基本功与对话调度；月末整理个人作品集，第30天上传自己剪辑成片交作业并可见第二个月课表预告',
  },
  {
    id: 'month2',
    label: '2个月 · 短剧制作班',
    shortLabel: '2个月班',
    months: 2,
    maxDay: 60,
    goal: '在入门基础上学会剧本、声音、剪辑，独立完成一部短剧成片',
  },
  {
    id: 'month3',
    label: '3个月 · 进阶导演班',
    shortLabel: '3个月班',
    months: 3,
    maxDay: 90,
    goal: '精品导演方法 + 发行变现，做出精品剧并走通上线',
  },
]

export const DEFAULT_COURSE_TRACK: CourseTrackId = 'month1'

export function isCourseTrackId(v: unknown): v is CourseTrackId {
  return v === 'month1' || v === 'month2' || v === 'month3'
}

export function normalizeCourseTrack(v: unknown): CourseTrackId {
  return isCourseTrackId(v) ? v : DEFAULT_COURSE_TRACK
}

export function getCourseTrack(v: unknown): CourseTrackDef {
  const id = normalizeCourseTrack(v)
  return COURSE_TRACKS.find((t) => t.id === id) || COURSE_TRACKS[0]!
}

/** 班次可学到的最大课程日（再与课表实际天数取较小值） */
export function courseTrackMaxDay(track: unknown, availableDays: number): number {
  const def = getCourseTrack(track)
  const avail = Math.max(1, Number(availableDays) || 1)
  return Math.min(def.maxDay, avail)
}
