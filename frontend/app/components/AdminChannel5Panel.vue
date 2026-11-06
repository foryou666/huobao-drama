<template>
  <div class="settings-scroll admin-channel-panel">
    <div class="settings-head">
      <h2 class="settings-title">通道5</h2>
      <p class="settings-desc">
        小云雀（S通道5）Access Key 管理、剩余积分与本站任务明细；可查看每条任务由哪位用户提交、使用了哪个小云雀账号。
      </p>
    </div>

    <section class="setup-panel card jimeng-session-panel">
      <div class="setup-panel-head compact">
        <div>
          <div class="setup-kicker">通道5</div>
          <div class="setup-title">小云雀 Access Key</div>
          <div class="setup-desc">
            Access Key 用于生成；网页 Cookie 用于查询剩余积分与包月到期。
            <a href="https://xyq.jianying.com" target="_blank" rel="noopener">打开官网</a>
          </div>
          <div class="setup-desc jimeng-cookie-hint">
            Key：登录官网 → 顶部 <strong>CLI/API → API</strong> → 新建密钥。<br />
            Cookie：F12 → Network → 刷新 → 选中 <code>xyq.jianying.com</code> 请求 → Headers → Cookie。<br />
            签到依赖网页 Cookie（与官网每天首次打开自动领积分同款接口）；未绑 Cookie 的账号无法签到。
          </div>
        </div>
        <div class="jimeng-session-status">
          <span class="tag" :class="hasValidKey ? 'tag-accent' : ''">{{ keyStatusLabel }}</span>
          <span v-if="accounts.length" class="mono dim">{{ accounts.length }} 个 Key</span>
          <button
            type="button"
            class="btn btn-sm btn-ghost"
            :disabled="sessionSaving || balanceLoading"
            @click="loadBalance({ probe: true })"
          >
            {{ balanceLoading ? '刷新中…' : '刷新积分' }}
          </button>
          <button
            v-if="accounts.length"
            type="button"
            class="btn btn-sm"
            :disabled="sessionSaving || checkingInAll || !!checkingInId"
            @click="checkInAllSessions"
          >
            {{ checkingInAll ? '签到中…' : '全部签到' }}
          </button>
        </div>
      </div>

      <p v-if="balanceError" class="aistarslab-remote-error">{{ balanceError }}</p>
      <p v-else-if="balanceLoading && !accounts.length" class="dim setup-desc">正在读取通道5账号与积分…</p>

      <div v-if="accounts.length" class="jimeng-session-list">
        <div
          v-for="item in accounts"
          :key="item.id"
          class="jimeng-session-row"
          :class="{ active: item.is_active, 'is-invalid': item.valid === false }"
        >
          <div class="jimeng-session-row-main">
            <span class="jimeng-session-row-label">{{ item.label || '未命名' }}</span>
            <span class="mono dim">{{ item.access_key_masked }}</span>
            <span class="tag" :class="item.valid ? 'tag-accent' : (item.valid === false ? 'tag-error' : '')">{{ item.valid ? '有效' : (item.valid === false ? '无效' : '—') }}</span>
            <span
              v-if="item.valid && item.total_credit != null"
              class="tag tag-success jimeng-credit-tag"
              :title="creditTitle(item)"
            >
              剩余 {{ item.total_credit }} 积分<span v-if="formatCreditBreakdown(item)">（{{ formatCreditBreakdown(item) }}）</span><span v-if="formatCreditExpire(item)"> · 到期 {{ formatCreditExpire(item) }}</span>
            </span>
            <span v-else-if="item.valid && item.has_cookie" class="dim mono jimeng-credit-tag">积分 —</span>
            <span v-else-if="item.valid" class="dim mono jimeng-credit-tag">未绑 Cookie</span>
            <span
              v-if="item.check_in_today"
              class="tag tag-accent xyq-checkin-tag"
              :title="checkInTitle(item)"
            >
              当天已签到<span v-if="formatCheckInTime(item)"> · {{ formatCheckInTime(item) }}</span><span v-if="item.check_in_quota != null"> · 赠送 {{ item.check_in_quota }} 积分</span>
            </span>
            <span v-if="item.is_active" class="tag">当前启用</span>
            <span v-if="item.recent_task_count" class="dim mono">本页任务 {{ item.recent_task_count }}</span>
          </div>
          <div class="jimeng-session-row-actions">
            <button v-if="!item.is_active" type="button" class="btn btn-sm" :disabled="sessionSaving" @click="activateSession(item.id)">设为当前</button>
            <button
              type="button"
              class="btn btn-sm"
              :class="item.valid === false ? 'btn-primary' : ''"
              :disabled="sessionSaving"
              @click="openEditDialog(item)"
            >
              {{ item.valid === false ? '更新 Key' : '编辑' }}
            </button>
            <button type="button" class="btn btn-sm" :disabled="sessionSaving" @click="validateSession(item.id)">验证</button>
            <button
              type="button"
              class="btn btn-sm"
              :disabled="sessionSaving || checkingInAll || checkingInId === item.id || !item.has_cookie"
              :title="item.check_in_today
                ? checkInTitle(item)
                : (item.has_cookie ? '模拟网页每日首次打开自动签到' : '需先绑定网页 Cookie')"
              @click="checkInSession(item.id)"
            >
              {{ checkingInId === item.id ? '签到中…' : (item.check_in_today ? '已签到' : '签到') }}
            </button>
            <button type="button" class="btn btn-sm btn-ghost" :disabled="sessionSaving" @click="removeSession(item.id)">删除</button>
          </div>
        </div>
      </div>
      <p v-else-if="!balanceLoading" class="dim setup-desc">尚未保存任何 Access Key</p>

      <textarea
        v-model="sessionInput"
        class="jimeng-session-input"
        rows="2"
        placeholder="粘贴 Access Key（必填）…"
      />
      <textarea
        v-model="sessionCookieInput"
        class="jimeng-session-input"
        rows="2"
        placeholder="粘贴网页 Cookie（可选，绑定后可显示剩余积分 / 到期）…"
      />
      <div class="jimeng-session-actions">
        <input v-model="sessionLabel" class="jimeng-session-label" type="text" placeholder="备注（可选，如：账号A）" />
        <button type="button" class="btn btn-sm btn-primary" :disabled="sessionSaving || !sessionInput.trim()" @click="saveSession">
          {{ sessionSaving ? '保存中…' : '添加 Key' }}
        </button>
        <button v-if="accounts.length" type="button" class="btn btn-sm btn-ghost" :disabled="sessionSaving" @click="clearSessions">清除全部</button>
      </div>

      <div v-if="balanceTasks.length" class="upstream-task-panel">
        <div class="upstream-task-head">本站任务明细</div>
        <p class="dim setup-desc">
          来自本站 <code>video_generations</code>（provider=xyq_web）。「小云雀账号」为提交时绑定的 Access Key 备注；未记录时显示「自动分配」。
        </p>
        <div class="upstream-task-table-wrap">
          <table class="user-table upstream-task-table">
            <thead>
              <tr>
                <th>创建时间</th>
                <th>完成时间</th>
                <th>任务时长</th>
                <th>操作人</th>
                <th>小云雀账号</th>
                <th>任务</th>
                <th>模型</th>
                <th>状态</th>
                <th>本站扣费</th>
                <th>视频</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="task in balanceTasks" :key="`${task.local_id || ''}-${task.task_id}`">
                <td class="mono dim">{{ formatUpstreamTime(task.created_at) }}</td>
                <td class="mono dim">{{ formatUpstreamTime(task.completed_at) }}</td>
                <td class="mono dim">{{ formatOfficialTaskDuration(task) }}</td>
                <td>{{ task.username || task.operator || '—' }}</td>
                <td>
                  <div>{{ task.xyq_account_label || '—' }}</div>
                  <div v-if="task.xyq_access_key_masked" class="dim mono">{{ task.xyq_access_key_masked }}</div>
                </td>
                <td>
                  <div class="mono">{{ shortTaskId(task.task_id) }}</div>
                  <div v-if="task.local_id" class="dim">本站 #{{ task.local_id }}</div>
                  <div v-if="task.prompt_head" class="dim upstream-task-prompt">{{ task.prompt_head }}</div>
                  <div v-if="task.error_message" class="aistarslab-remote-error">{{ task.error_message }}</div>
                </td>
                <td class="mono">
                  <div>{{ task.model_label || task.model || '—' }}</div>
                  <div v-if="task.resolution" class="dim">{{ task.resolution }}</div>
                </td>
                <td>{{ task.status || '—' }}</td>
                <td class="mono" :title="task.site_credits_note || ''">{{ formatOfficialSiteCredits(task) }}</td>
                <td>
                  <div v-if="taskPlayUrl(task)" class="upstream-task-video">
                    <a class="btn btn-sm btn-ghost" :href="taskPlayUrl(task)" target="_blank" rel="noopener">打开视频</a>
                  </div>
                  <span v-else class="dim">—</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="upstream-task-pager">
          <span class="dim mono">
            第 {{ balancePage }} 页
            <template v-if="balanceTasksTotal"> · 共 {{ balanceTasksTotal }} 条</template>
            · 本页 {{ balanceTasks.length }} 条
          </span>
          <div class="upstream-task-pager-actions">
            <button type="button" class="btn btn-sm" :disabled="balanceLoading || balancePage <= 1" @click="loadBalancePage(balancePage - 1)">上一页</button>
            <button type="button" class="btn btn-sm" :disabled="balanceLoading || !balanceHasMore" @click="loadBalancePage(balancePage + 1)">下一页</button>
          </div>
        </div>
      </div>
      <p v-else-if="balanceTasksError" class="aistarslab-remote-error">{{ balanceTasksError }}</p>
    </section>

    <div v-if="editDialog" class="overlay" @click.self="closeEditDialog">
      <form class="modal card config-modal" @submit.prevent="saveEditDialog">
        <div class="config-modal-head">
          <div>
            <h2 class="modal-title">{{ editForm.valid === false ? '更新失效账号' : '编辑 Access Key' }}</h2>
            <div class="modal-note">
              当前 Key：{{ editForm.access_key_masked || '—' }}
              <span v-if="editForm.has_cookie"> · 已绑 Cookie</span>
              <span v-else> · 未绑 Cookie</span>
            </div>
            <p v-if="editForm.valid === false" class="aistarslab-remote-error xyq-edit-invalid-hint">
              该账号已失效，请粘贴新的 Access Key 和/或 Cookie 后保存，系统会自动重新验证。
            </p>
          </div>
        </div>
        <label class="field">
          <span class="field-label">备注</span>
          <input v-model="editForm.label" class="input" type="text" placeholder="如：账号A" />
        </label>
        <label class="field">
          <span class="field-label">Access Key <span class="dim">{{ editForm.valid === false ? '（失效账号请粘贴新 Key）' : '（留空则不改）' }}</span></span>
          <textarea
            v-model="editForm.access_key"
            class="input jimeng-session-input"
            rows="2"
            :placeholder="editForm.valid === false ? '粘贴新的 Access Key（必填）' : '粘贴新的 Access Key'"
          />
        </label>
        <label class="field">
          <span class="field-label">网页 Cookie</span>
          <textarea
            v-model="editForm.cookie"
            class="input jimeng-session-input"
            rows="4"
            placeholder="粘贴 Cookie；留空则不改"
            :disabled="editForm.clear_cookie"
          />
        </label>
        <label class="field field-inline">
          <input v-model="editForm.clear_cookie" type="checkbox" />
          <span class="field-label">清除已绑定的 Cookie</span>
        </label>
        <div class="modal-actions">
          <button type="button" class="btn" @click="closeEditDialog">取消</button>
          <button type="submit" class="btn btn-primary" :disabled="sessionSaving || !canSaveEditDialog">
            {{ sessionSaving ? '保存中…' : (editForm.valid === false ? '保存并验证' : '保存') }}
          </button>
        </div>
      </form>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { toast } from 'vue-sonner'
import { aiConfigAPI, xyqSessionAPI } from '~/composables/useApi'
import {
  formatOfficialSiteCredits,
  formatOfficialTaskDuration,
  formatUpstreamTime,
  shortTaskId,
  taskPlayUrl,
} from '~/utils/admin-channel-upstream'

const balanceLoading = ref(false)
const balanceError = ref('')
const balanceTasksError = ref('')
const accounts = ref([])
const balanceTasks = ref([])
const balancePage = ref(1)
const balancePageSize = 20
const balanceTasksTotal = ref(0)
const balanceHasMore = ref(false)

const sessionInput = ref('')
const sessionCookieInput = ref('')
const sessionLabel = ref('')
const sessionSaving = ref(false)
const checkingInId = ref('')
const checkingInAll = ref(false)

const editDialog = ref(false)
const editForm = ref({
  id: '',
  label: '',
  access_key: '',
  access_key_masked: '',
  cookie: '',
  has_cookie: false,
  clear_cookie: false,
  valid: null,
})

const canSaveEditDialog = computed(() => {
  const form = editForm.value
  if (!form.id) return false
  const accessKey = String(form.access_key || '').trim()
  const cookie = String(form.cookie || '').trim()
  if (form.valid === false) {
    return !!(accessKey || cookie || form.clear_cookie)
  }
  return true
})

const hasValidKey = computed(() => accounts.value.some(item => item.valid))
const keyStatusLabel = computed(() => {
  if (hasValidKey.value) return 'Key 可用'
  if (accounts.value.length) return 'Key 均无效'
  return '未配置'
})

function formatCreditExpire(item) {
  const unix = Number(item?.credit_expire_at)
  const iso = item?.credit_expire_at_iso
  const date = Number.isFinite(unix) && unix > 0
    ? new Date(unix * 1000)
    : (iso ? new Date(iso) : null)
  if (!date || Number.isNaN(date.getTime())) return ''
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  const hh = String(date.getHours()).padStart(2, '0')
  const mm = String(date.getMinutes()).padStart(2, '0')
  return `${y}-${m}-${d} ${hh}:${mm}`
}

function formatCheckInTime(item) {
  const iso = item?.check_in_at
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const hh = String(date.getHours()).padStart(2, '0')
  const mm = String(date.getMinutes()).padStart(2, '0')
  const ss = String(date.getSeconds()).padStart(2, '0')
  return `${hh}:${mm}:${ss}`
}

function checkInTitle(item) {
  if (!item?.check_in_today) return ''
  const parts = ['当天已签到']
  const time = formatCheckInTime(item)
  if (time) parts.push(`签到时间 ${time}`)
  if (item.check_in_quota != null) parts.push(`赠送 ${item.check_in_quota} 积分`)
  return parts.join(' · ')
}

function formatCreditBreakdown(item) {
  if (!item || item.total_credit == null) return ''
  const parts = []
  if (item.free_credit != null && Number(item.free_credit) !== 0) parts.push(`免费${item.free_credit}`)
  if (item.gift_credit != null && Number(item.gift_credit) !== 0) parts.push(`赠送${item.gift_credit}`)
  if (item.vip_credit != null && Number(item.vip_credit) !== 0) parts.push(`VIP${item.vip_credit}`)
  if (item.purchase_credit != null && Number(item.purchase_credit) !== 0) parts.push(`购买${item.purchase_credit}`)
  return parts.join('+')
}

function creditTitle(item) {
  if (item?.total_credit == null) return ''
  const parts = []
  if (item.free_credit != null) parts.push(`免费 ${item.free_credit}`)
  if (item.gift_credit != null) parts.push(`赠送 ${item.gift_credit}`)
  if (item.purchase_credit != null) parts.push(`购买 ${item.purchase_credit}`)
  if (item.vip_credit != null) parts.push(`VIP ${item.vip_credit}`)
  const expire = formatCreditExpire(item)
  if (expire) parts.push(`到期 ${expire}`)
  return parts.length
    ? `${parts.join(' · ')}（合计 ${item.total_credit}）`
    : `合计 ${item.total_credit} 积分`
}

async function loadBalance(opts = {}) {
  return loadBalancePage(1, opts)
}

async function loadBalancePage(page, opts = {}) {
  const nextPage = Math.max(1, Number(page) || 1)
  balanceLoading.value = true
  balanceError.value = ''
  balanceTasksError.value = ''
  try {
    const res = await aiConfigAPI.xyqBalance({
      limit: balancePageSize,
      page: nextPage,
      probe: !!opts.probe,
    })
    accounts.value = res?.accounts || []
    balanceTasks.value = res?.tasks || []
    balancePage.value = Number(res?.page || res?.page_num || nextPage) || nextPage
    balanceTasksTotal.value = Number(res?.total || 0)
    balanceHasMore.value = !!res?.has_more
      || (balanceTasksTotal.value > 0 && balancePage.value * balancePageSize < balanceTasksTotal.value)
  } catch (err) {
    accounts.value = []
    balanceTasks.value = []
    balanceTasksTotal.value = 0
    balanceHasMore.value = false
    balanceError.value = err?.message || '查询通道5用量失败'
  } finally {
    balanceLoading.value = false
  }
}

async function saveSession() {
  if (!sessionInput.value.trim()) return
  sessionSaving.value = true
  try {
    const cookie = sessionCookieInput.value.trim()
    await xyqSessionAPI.save({
      access_key: sessionInput.value.trim(),
      cookie: cookie || undefined,
      label: sessionLabel.value || undefined,
    })
    sessionInput.value = ''
    sessionCookieInput.value = ''
    sessionLabel.value = ''
    toast.success('Access Key 已添加')
    await loadBalance({ probe: true })
  } catch (err) {
    toast.error(err?.message || '保存失败')
  } finally {
    sessionSaving.value = false
  }
}

function openEditDialog(item) {
  editForm.value = {
    id: item.id,
    label: item.label || '',
    access_key: '',
    access_key_masked: item.access_key_masked || '',
    cookie: '',
    has_cookie: !!item.has_cookie,
    clear_cookie: false,
    valid: item.valid ?? null,
  }
  editDialog.value = true
}

function closeEditDialog() {
  editDialog.value = false
}

async function saveEditDialog() {
  const form = editForm.value
  if (!form.id || !canSaveEditDialog.value) return
  const accessKey = String(form.access_key || '').trim()
  const cookie = String(form.cookie || '').trim()
  sessionSaving.value = true
  try {
    const payload = {
      id: form.id,
      label: form.label ?? '',
      set_active: false,
    }
    if (accessKey) payload.access_key = accessKey
    if (form.clear_cookie) payload.cookie = null
    else if (cookie) payload.cookie = cookie
    const res = await xyqSessionAPI.save(payload)
    closeEditDialog()
    if (form.valid === false) {
      toast.success(res?.valid ? '已更新并验证通过' : '已保存，但验证仍未通过，请检查 Key / Cookie')
    } else {
      toast.success(res?.valid === false ? '已保存，但 Key 无效' : '已保存')
    }
    await loadBalance({ probe: true })
  } catch (err) {
    toast.error(err?.message || '保存失败')
  } finally {
    sessionSaving.value = false
  }
}

async function validateSession(id) {
  sessionSaving.value = true
  try {
    const res = await xyqSessionAPI.validate(id)
    await loadBalance({ probe: true })
    toast.success(res?.valid ? 'Access Key 有效' : 'Access Key 无效')
  } catch (err) {
    toast.error(err?.message || '验证失败')
  } finally {
    sessionSaving.value = false
  }
}

async function checkInSession(id) {
  checkingInId.value = id
  try {
    const res = await xyqSessionAPI.checkIn(id)
    await loadBalance({ probe: true })
    const quota = res?.receive_quota
    if (res?.received) {
      toast.success(quota != null ? `签到成功，领取 ${quota} 积分` : (res?.message || '签到成功'))
    } else if (res?.already_checked_in || res?.check_in_today) {
      const time = res?.check_in_at ? formatCheckInTime({ check_in_at: res.check_in_at }) : ''
      const parts = ['当天已签到']
      if (time) parts.push(`签到时间 ${time}`)
      if (quota != null) parts.push(`赠送 ${quota} 积分`)
      toast.success(parts.join(' · ') || res?.message || '当天已签到')
    } else {
      toast.success(res?.message || '签到完成')
    }
  } catch (err) {
    toast.error(err?.message || '签到失败')
  } finally {
    checkingInId.value = ''
  }
}

async function checkInAllSessions() {
  checkingInAll.value = true
  try {
    const res = await xyqSessionAPI.checkInAll()
    await loadBalance({ probe: true })
    const received = Number(res?.received_count || 0)
    const quota = Number(res?.total_quota || 0)
    const total = Number(res?.total || accounts.value.length || 0)
    const failed = (res?.items || []).filter(item => !item.ok)
    if (failed.length) {
      toast.warning(`签到完成：${received}/${total} 领取共 ${quota} 积分；${failed.length} 个失败（多半未绑 Cookie）`)
    } else {
      toast.success(`全部签到完成：${received}/${total} 个账号领取，共 ${quota} 积分`)
    }
  } catch (err) {
    toast.error(err?.message || '全部签到失败')
  } finally {
    checkingInAll.value = false
  }
}

async function activateSession(id) {
  sessionSaving.value = true
  try {
    await xyqSessionAPI.setActive(id)
    await loadBalance({ probe: true })
    toast.success('已设为当前启用 Access Key')
  } catch (err) {
    toast.error(err?.message || '操作失败')
  } finally {
    sessionSaving.value = false
  }
}

async function removeSession(id) {
  if (!confirm('确定删除此 Access Key？')) return
  sessionSaving.value = true
  try {
    await xyqSessionAPI.remove(id)
    await loadBalance({ probe: true })
    toast.success('Access Key 已删除')
  } catch (err) {
    toast.error(err?.message || '删除失败')
  } finally {
    sessionSaving.value = false
  }
}

async function clearSessions() {
  if (!confirm('确定清除全部小云雀 Access Key？')) return
  sessionSaving.value = true
  try {
    await xyqSessionAPI.clear()
    await loadBalance()
    toast.success('已清除全部 Access Key')
  } catch (err) {
    toast.error(err?.message || '清除失败')
  } finally {
    sessionSaving.value = false
  }
}

onMounted(() => {
  void loadBalance({ probe: true })
})
</script>

<style src="~/assets/admin-channel-panel.css"></style>
