import { videoAPI } from '~/composables/useApi'

export function isActiveJimengGenerationStatus(status) {
  return status === 'processing' || status === 'pending'
}

export async function fetchMyActiveJimengTasks(modelIds) {
  const res = await videoAPI.ledger({
    mine_only: true,
    provider: 'jimeng_web',
    models: modelIds.join(','),
    limit: 100,
    offset: 0,
  })
  return (res?.items || []).filter(item => isActiveJimengGenerationStatus(item.status))
}

export function buildJimengActiveTasksConfirmMessage(tasks) {
  const ids = tasks.map(item => item.id).filter(Boolean)
  const idText = ids.join('、')
  return `本账号中有 ${tasks.length} 个正在生成的任务，id 为 ${idText}。\n\n确认提交当前任务？`
}

/** @returns {Promise<boolean>} true = proceed with submit */
export async function confirmJimengSubmitIfActiveTasks(modelIds) {
  const active = await fetchMyActiveJimengTasks(modelIds)
  if (!active.length) return true
  return window.confirm(buildJimengActiveTasksConfirmMessage(active))
}
