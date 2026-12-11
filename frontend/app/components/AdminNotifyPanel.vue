<template>
  <div class="settings-scroll admin-channel-panel">
    <div class="settings-head">
      <h2 class="settings-title">通知通道</h2>
      <p class="settings-desc">
        飞书 Webhook + 管理员站内通知 + 在线右下角弹窗。下方可按事件开关运维告警。
      </p>
    </div>

    <p v-if="error" class="aistarslab-remote-error">{{ error }}</p>
    <p v-else-if="loading" class="dim setup-desc">加载中…</p>

    <template v-else>
      <form class="setup-panel card" @submit.prevent="save">
        <div class="setup-panel-head compact">
          <div>
            <div class="setup-kicker">通道</div>
            <div class="setup-title">飞书 · 站内 · 弹窗</div>
          </div>
        </div>

        <label class="studio-upstream-row">
          <input v-model="form.feishu_enabled" type="checkbox" :disabled="saving">
          <span>启用飞书 Webhook</span>
        </label>
        <label class="setup-desc">
          飞书 Webhook
          <span v-if="webhookMasked" class="dim">当前 {{ webhookMasked }}</span>
          <input
            v-model="webhookInput"
            class="input"
            type="password"
            autocomplete="off"
            placeholder="https://open.feishu.cn/open-apis/bot/v2/hook/…"
            :disabled="saving"
            style="min-width: 22rem"
          >
        </label>
        <div class="studio-upstream-actions" style="margin-bottom: 1rem">
          <button type="button" class="btn btn-sm" :disabled="saving || testing" @click="testFeishu">
            {{ testing ? '测试中…' : '发送测试' }}
          </button>
          <button v-if="webhookMasked" type="button" class="btn btn-sm" :disabled="saving" @click="clearWebhook">
            清除 Webhook
          </button>
        </div>

        <label class="studio-upstream-row">
          <input v-model="form.in_app_enabled" type="checkbox" :disabled="saving">
          <span>写入管理员站内通知</span>
        </label>
        <label class="studio-upstream-row">
          <input v-model="form.popup_enabled" type="checkbox" :disabled="saving">
          <span>管理员在线时右下角弹窗</span>
        </label>

        <label class="setup-desc">
          同事件冷却
          <input v-model.number="form.alert_cooldown_minutes" class="input" type="number" min="5" max="1440" :disabled="saving" style="width: 5rem">
          分钟
        </label>

        <label class="studio-upstream-row">
          <input v-model="form.feishu_quiet_hours_enabled" type="checkbox" :disabled="saving">
          <span>飞书夜间静默（北京时间；站内通知不受影响）</span>
        </label>
        <label class="setup-desc">
          静默时段
          <input v-model.number="form.feishu_quiet_start_hour" class="input" type="number" min="0" max="23" :disabled="saving || !form.feishu_quiet_hours_enabled" style="width: 4rem">
          点 ～ 次日
          <input v-model.number="form.feishu_quiet_end_hour" class="input" type="number" min="0" max="23" :disabled="saving || !form.feishu_quiet_hours_enabled" style="width: 4rem">
          点（默认 22～8）
        </label>

        <div class="setup-panel-head compact" style="margin-top: 1.25rem">
          <div>
            <div class="setup-kicker">事件开关</div>
            <div class="setup-title">逐项启用运维通知</div>
          </div>
        </div>

        <div v-for="group in eventGroups" :key="group.id" class="notify-event-group">
          <div class="notify-event-group-title">{{ group.label }}</div>
          <label v-for="ev in group.items" :key="ev.id" class="studio-upstream-row notify-event-row">
            <input v-model="form.events[ev.id]" type="checkbox" :disabled="saving">
            <span>
              <strong>{{ ev.label }}</strong>
              <span class="dim"> — {{ ev.description }}</span>
            </span>
          </label>
        </div>

        <div class="setup-panel-head compact" style="margin-top: 1.25rem">
          <div>
            <div class="setup-kicker">上游余额提醒</div>
            <div class="setup-title">Apimart · 灵鹿 · iblob</div>
            <div class="setup-desc">Apimart 取账户 remain_credits（与控制台余额一致，非 remain_balance / Key 无限配额）；灵鹿取积分余额；iblob 无 Key 余额接口，仅展示可用性与余额类失败代理。</div>
          </div>
        </div>

        <label class="setup-desc">
          Apimart 余额阈值
          <input v-model.number="form.balance_apimart_cny" class="input" type="number" min="1" :disabled="saving" style="width: 5rem">
          （低于则告警）
        </label>
        <label class="setup-desc">
          灵鹿余额阈值
          <input v-model.number="form.balance_linglu_cny" class="input" type="number" min="1" :disabled="saving" style="width: 5rem">
          （低于则告警）
        </label>
        <label class="setup-desc">
          iblob 余额类失败
          <input v-model.number="form.balance_iblob_fail_hours" class="input" type="number" min="1" max="72" :disabled="saving" style="width: 4rem">
          小时内达到
          <input v-model.number="form.balance_iblob_fail_count" class="input" type="number" min="1" :disabled="saving" style="width: 4rem">
          条则告警（另：Key 探测失败也会告警）
        </label>
        <label class="setup-desc">
          余额巡检间隔
          <input v-model.number="form.balance_check_interval_minutes" class="input" type="number" min="10" :disabled="saving" style="width: 5rem">
          分钟
        </label>

        <div class="setup-panel-head compact" style="margin-top: 1.25rem">
          <div>
            <div class="setup-kicker">其它阈值</div>
            <div class="setup-title">队列 / 消耗 / 失败聚合</div>
          </div>
        </div>
        <label class="setup-desc">
          队列积压阈值
          <input v-model.number="form.queue_pending_threshold" class="input" type="number" min="5" :disabled="saving" style="width: 5rem">
          条
        </label>
        <label class="setup-desc">
          单日高消耗阈值
          <input v-model.number="form.high_spend_credits_day" class="input" type="number" min="1000" :disabled="saving" style="width: 7rem">
          积分
        </label>
        <label class="setup-desc">
          失败聚合窗口
          <input v-model.number="form.fail_aggregate_window_minutes" class="input" type="number" min="1" :disabled="saving" style="width: 4.5rem">
          分钟，至少
          <input v-model.number="form.fail_aggregate_min_count" class="input" type="number" min="1" :disabled="saving" style="width: 4rem">
          条才推（余额/鉴权类立即推）
        </label>
        <label class="setup-desc">
          每日汇总时刻
          <input v-model.number="form.daily_digest_hour" class="input" type="number" min="0" max="23" :disabled="saving" style="width: 4rem">
          点（北京时间；推送当天截至当时的数据）
        </label>

        <div class="setup-panel-head compact" style="margin-top: 1.25rem">
          <div>
            <div class="setup-kicker">价格监控</div>
            <div class="setup-title">活动通道 / 通道11 上游价目</div>
            <div class="setup-desc">活动通道勾选「通知」的型号才会推送变价。通道11在售型号固定关注：上游消失或积分价变动会通知，不会自动下架。同步成本只写活动通道基线。</div>
          </div>
        </div>
        <label class="setup-desc">
          扫描间隔
          <input v-model.number="form.price_monitor_interval_minutes" class="input" type="number" min="15" :disabled="saving" style="width: 5rem">
          分钟
        </label>
        <label class="setup-desc">
          异动阈值
          <input v-model.number="form.price_change_threshold_percent" class="input" type="number" min="1" max="100" :disabled="saving" style="width: 4.5rem">
          %
        </label>
        <label class="setup-desc">
          <input v-model="form.notify_new_models" type="checkbox" :disabled="saving">
          发现本站未接入的新型号时推送一次汇总（可在下表再单独勾选持续关注）
        </label>

        <div class="price-board-toolbar">
          <button type="button" class="btn btn-sm" :disabled="busy" @click="refreshBoard">刷新价目</button>
          <button type="button" class="btn btn-sm" :disabled="busy" @click="scanPrices(false)">立即扫价</button>
          <button type="button" class="btn btn-sm" :disabled="busy || !changedModels.length" @click="syncCost({ only_changed: true })">
            同步有价差型号成本
          </button>
          <button type="button" class="btn btn-sm" :disabled="busy || !selectedBoardModels.length" @click="syncCost({ models: selectedBoardModels })">
            同步勾选型号成本
          </button>
          <span v-if="boardMeta" class="dim">{{ boardMeta }}</span>
        </div>

        <div v-if="boardLoading" class="dim setup-desc">价目加载中…</div>
        <div v-else-if="!priceBoard.length" class="dim setup-desc">暂无价目，请点「刷新价目」</div>
        <div v-else class="price-board-wrap">
          <table class="price-board-table">
            <thead>
              <tr>
                <th>通知</th>
                <th>型号</th>
                <th>状态</th>
                <th>上游现价</th>
                <th>本站成本基线</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in priceBoard" :key="row.model" :class="{ changed: row.changed }">
                <td>
                  <input
                    v-if="row.channel === 'blobdraw'"
                    type="checkbox"
                    checked
                    disabled
                    title="通道11在售型号固定关注"
                  >
                  <input
                    v-else
                    type="checkbox"
                    :checked="form.watched_models.includes(row.model)"
                    :disabled="saving"
                    @change="toggleWatch(row.model, $event.target.checked)"
                  >
                </td>
                <td>
                  <div>{{ row.channel === 'blobdraw' ? '通道11 · ' : '' }}{{ row.label }}</div>
                  <div class="dim mono">{{ row.model }}</div>
                </td>
                <td>
                  <span v-if="row.price_text === '不在目录'" class="tag tag-danger">上游没有</span>
                  <span v-else-if="row.site_enabled" class="tag">在售</span>
                  <span v-else-if="row.site_known" class="tag">已下架</span>
                  <span v-else class="tag tag-accent">未接入</span>
                  <span v-if="row.changed" class="tag tag-danger">有价差</span>
                </td>
                <td class="mono">{{ row.price_text }}</td>
                <td class="mono">{{ row.baseline_text }}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div class="studio-upstream-actions">
          <button type="submit" class="btn btn-sm btn-primary" :disabled="saving">
            {{ saving ? '保存中…' : '保存' }}
          </button>
          <button type="button" class="btn btn-sm" :disabled="busy" @click="runOps('balance')">查余额</button>
          <button type="button" class="btn btn-sm" :disabled="busy" @click="runOps('queue')">查队列</button>
          <button type="button" class="btn btn-sm" :disabled="busy" @click="runOps('daily')">推日报</button>
          <button type="button" class="btn btn-sm" :disabled="busy" @click="runOps('weekly')">推周报</button>
        </div>
        <div v-if="actionSummary" class="setup-desc" style="margin-top: 1rem; white-space: pre-wrap">{{ actionSummary }}</div>
      </form>

      <section class="setup-panel card" style="margin-top: 1rem">
        <div class="setup-panel-head compact">
          <div>
            <div class="setup-kicker">汇总留档</div>
            <div class="setup-title">每日汇总历史</div>
            <div class="setup-desc">最近 30 天。定时推送和「推日报」会覆盖当天原文。点「发送」把已保存的那一天再推一次，不会按现在重新统计。</div>
          </div>
        </div>
        <p v-if="digestBackfilling" class="dim setup-desc">正在补上昵称，列表会自动更新。</p>
        <p v-if="digestLoading" class="dim setup-desc">加载中…</p>
        <p v-else-if="!digests.length" class="dim setup-desc">还没有每日汇总。</p>
        <ul v-else class="digest-history-list">
          <li v-for="row in digests" :key="row.date">
            <div class="digest-history-head">
              <button type="button" class="btn btn-sm" @click="toggleDigest(row.date)">
                {{ openDigestDate === row.date ? '收起' : '查看' }}
              </button>
              <strong>{{ row.date }}</strong>
              <span class="dim">{{ row.sent_at ? `已发送 ${formatTime(row.sent_at)}` : '尚未发送' }}</span>
              <span v-if="row.source === 'backfill'" class="tag">补存</span>
              <button
                type="button"
                class="btn btn-sm btn-primary"
                :disabled="digestSending === row.date"
                @click="sendDigest(row.date)"
              >
                {{ digestSending === row.date ? '发送中…' : '发送' }}
              </button>
            </div>
            <pre v-if="openDigestDate === row.date" class="notify-inbox-body">{{ row.body }}</pre>
          </li>
        </ul>
      </section>

      <section class="setup-panel card" style="margin-top: 1rem">
        <div class="setup-panel-head compact">
          <div>
            <div class="setup-kicker">站内通知</div>
            <div class="setup-title">最近告警</div>
          </div>
          <button type="button" class="btn btn-sm" :disabled="marking" @click="markAllRead">全部已读</button>
        </div>
        <p v-if="!inbox.length" class="dim setup-desc">暂无通知</p>
        <ul v-else class="notify-inbox-list">
          <li v-for="item in inbox" :key="item.id" :class="{ unread: !item.read_at }">
            <div class="notify-inbox-title">
              <span class="tag" :class="levelClass(item.level)">{{ item.level || 'info' }}</span>
              <span class="dim">{{ item.category }}</span>
              {{ item.title }}
              <span class="dim">{{ formatTime(item.created_at) }}</span>
            </div>
            <pre class="notify-inbox-body">{{ item.body }}</pre>
          </li>
        </ul>
      </section>
    </template>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { toast } from 'vue-sonner'
import { adminNotifyAPI } from '~/composables/useApi'

const loading = ref(true)
const saving = ref(false)
const testing = ref(false)
const busy = ref(false)
const marking = ref(false)
const error = ref('')
const webhookMasked = ref('')
const webhookInput = ref('')
const clearFeishu = ref(false)
const modelChoices = ref([])
const eventDefs = ref([])
const groupLabels = ref({})
const inbox = ref([])
const digests = ref([])
const digestLoading = ref(false)
const digestBackfilling = ref(false)
const digestSending = ref('')
const openDigestDate = ref('')
const actionSummary = ref('')
const priceBoard = ref([])
const boardLoading = ref(false)
const boardMeta = ref('')

const form = reactive({
  feishu_enabled: false,
  feishu_quiet_hours_enabled: true,
  feishu_quiet_start_hour: 22,
  feishu_quiet_end_hour: 8,
  in_app_enabled: true,
  popup_enabled: true,
  alert_cooldown_minutes: 30,
  balance_apimart_cny: 50,
  balance_linglu_cny: 50,
  balance_iblob_fail_count: 3,
  balance_iblob_fail_hours: 6,
  balance_check_interval_minutes: 30,
  queue_pending_threshold: 40,
  high_spend_credits_day: 50000,
  fail_aggregate_window_minutes: 10,
  fail_aggregate_min_count: 3,
  daily_digest_hour: 9,
  price_monitor_interval_minutes: 60,
  price_change_threshold_percent: 5,
  watched_models: [],
  notify_new_models: true,
  events: {},
})

const changedModels = computed(() => priceBoard.value.filter(r => r.changed).map(r => r.model))
const selectedBoardModels = computed(() =>
  priceBoard.value.filter(r => form.watched_models.includes(r.model)).map(r => r.model),
)

const eventGroups = computed(() => {
  const order = ['biz', 'gen', 'balance', 'price', 'ops', 'digest']
  const map = new Map()
  for (const id of order) {
    map.set(id, {
      id,
      label: groupLabels.value[id] || id,
      items: [],
    })
  }
  for (const ev of eventDefs.value) {
    const g = map.get(ev.group) || {
      id: ev.group,
      label: groupLabels.value[ev.group] || ev.group,
      items: [],
    }
    g.items.push(ev)
    map.set(ev.group, g)
    if (!form.events[ev.id] && form.events[ev.id] !== false) {
      form.events[ev.id] = ev.defaultEnabled !== false
    }
  }
  return [...map.values()].filter(g => g.items.length)
})

function applySettings(settings) {
  if (!settings) return
  form.feishu_enabled = settings.feishu_enabled === true
  form.feishu_quiet_hours_enabled = settings.feishu_quiet_hours_enabled !== false
  form.feishu_quiet_start_hour = Number.isFinite(Number(settings.feishu_quiet_start_hour))
    ? Number(settings.feishu_quiet_start_hour)
    : 22
  form.feishu_quiet_end_hour = Number.isFinite(Number(settings.feishu_quiet_end_hour))
    ? Number(settings.feishu_quiet_end_hour)
    : 8
  form.in_app_enabled = settings.in_app_enabled !== false
  form.popup_enabled = settings.popup_enabled !== false
  form.alert_cooldown_minutes = Number(settings.alert_cooldown_minutes) || 30
  form.balance_apimart_cny = Number(settings.balance_apimart_cny) || 50
  form.balance_linglu_cny = Number(settings.balance_linglu_cny) || 50
  form.balance_iblob_fail_count = Number(settings.balance_iblob_fail_count) || 3
  form.balance_iblob_fail_hours = Number(settings.balance_iblob_fail_hours) || 6
  form.balance_check_interval_minutes = Number(settings.balance_check_interval_minutes) || 30
  form.queue_pending_threshold = Number(settings.queue_pending_threshold) || 40
  form.high_spend_credits_day = Number(settings.high_spend_credits_day) || 50000
  form.fail_aggregate_window_minutes = Number(settings.fail_aggregate_window_minutes) || 10
  form.fail_aggregate_min_count = Number(settings.fail_aggregate_min_count) || 3
  form.daily_digest_hour = Number(settings.daily_digest_hour) || 9
  form.price_monitor_interval_minutes = Number(settings.price_monitor_interval_minutes) || 60
  form.price_change_threshold_percent = Number(settings.price_change_threshold_percent) || 5
  form.watched_models = Array.isArray(settings.watched_models) ? [...settings.watched_models] : []
  form.notify_new_models = settings.notify_new_models !== false
  form.events = { ...(settings.events || {}) }
  eventDefs.value = Array.isArray(settings.event_defs) ? settings.event_defs : eventDefs.value
  webhookMasked.value = settings.feishu_webhook_configured
    ? (settings.feishu_webhook_url_masked || '已配置')
    : ''
}

function levelClass(level) {
  if (level === 'critical') return 'tag-danger'
  if (level === 'warning') return 'tag-accent'
  return ''
}

function formatTime(iso) {
  if (!iso) return ''
  try { return new Date(iso).toLocaleString('zh-CN', { hour12: false }) }
  catch { return iso }
}

async function loadInbox() {
  try {
    const res = await adminNotifyAPI.inbox({ limit: 30 })
    inbox.value = res?.items || []
  } catch { /* ignore */ }
}

function toggleWatch(model, checked) {
  const id = String(model || '')
  if (!id) return
  const set = new Set(form.watched_models)
  if (checked) set.add(id)
  else set.delete(id)
  form.watched_models = [...set]
}

async function refreshBoard() {
  if (boardLoading.value) return
  boardLoading.value = true
  try {
    const res = await adminNotifyAPI.priceBoard()
    priceBoard.value = Array.isArray(res?.rows) ? res.rows : []
    boardMeta.value = [
      res?.ok === false ? `拉取失败：${res?.error || ''}` : '价目已更新',
      res?.scanned_at ? String(res.scanned_at).replace('T', ' ').slice(0, 19) : '',
      res?.cost_overrides_updated_at
        ? `成本覆盖 ${String(res.cost_overrides_updated_at).replace('T', ' ').slice(0, 19)}`
        : '',
    ].filter(Boolean).join(' · ')
    // 表里出现的新型号默认不勾；已保存的关注名单保持
    for (const row of priceBoard.value) {
      if (row.watched && !form.watched_models.includes(row.model)) {
        form.watched_models = [...form.watched_models, row.model]
      }
    }
  } catch (e) {
    boardMeta.value = e?.message || '价目加载失败'
  } finally {
    boardLoading.value = false
  }
}

async function syncCost(opts = {}) {
  if (busy.value) return
  busy.value = true
  actionSummary.value = ''
  try {
    const res = await adminNotifyAPI.syncUpstreamCost(opts)
    actionSummary.value = res?.message || JSON.stringify(res, null, 2)
    toast.success(res?.message || '已同步成本')
    await refreshBoard()
    await loadInbox()
  } catch (e) {
    toast.error(e?.message || '同步失败')
  } finally {
    busy.value = false
  }
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    const res = await adminNotifyAPI.settings()
    modelChoices.value = res?.model_choices || []
    groupLabels.value = res?.group_labels || {}
    applySettings(res?.settings)
    loading.value = false
    void Promise.all([loadInbox(), refreshBoard(), loadDigests()])
    return
  } catch (e) {
    error.value = e?.message || '加载失败'
  } finally {
    loading.value = false
  }
}

async function save() {
  if (saving.value) return
  saving.value = true
  try {
    const payload = {
      feishu_enabled: form.feishu_enabled,
      feishu_quiet_hours_enabled: form.feishu_quiet_hours_enabled,
      feishu_quiet_start_hour: form.feishu_quiet_start_hour,
      feishu_quiet_end_hour: form.feishu_quiet_end_hour,
      in_app_enabled: form.in_app_enabled,
      popup_enabled: form.popup_enabled,
      alert_cooldown_minutes: form.alert_cooldown_minutes,
      balance_apimart_cny: form.balance_apimart_cny,
      balance_linglu_cny: form.balance_linglu_cny,
      balance_iblob_fail_count: form.balance_iblob_fail_count,
      balance_iblob_fail_hours: form.balance_iblob_fail_hours,
      balance_check_interval_minutes: form.balance_check_interval_minutes,
      queue_pending_threshold: form.queue_pending_threshold,
      high_spend_credits_day: form.high_spend_credits_day,
      fail_aggregate_window_minutes: form.fail_aggregate_window_minutes,
      fail_aggregate_min_count: form.fail_aggregate_min_count,
      daily_digest_hour: form.daily_digest_hour,
      price_monitor_interval_minutes: form.price_monitor_interval_minutes,
      price_change_threshold_percent: form.price_change_threshold_percent,
      watched_models: form.watched_models,
      notify_new_models: form.notify_new_models,
      events: { ...form.events },
    }
    if (clearFeishu.value) payload.clear_feishu_webhook = true
    if (webhookInput.value.trim()) payload.feishu_webhook_url = webhookInput.value.trim()
    const res = await adminNotifyAPI.saveSettings(payload)
    applySettings(res?.settings)
    webhookInput.value = ''
    clearFeishu.value = false
    toast.success('已保存')
  } catch (e) {
    toast.error(e?.message || '保存失败')
  } finally {
    saving.value = false
  }
}

function clearWebhook() {
  clearFeishu.value = true
  webhookMasked.value = ''
  webhookInput.value = ''
  toast.message('保存后才会清除 Webhook')
}

async function testFeishu() {
  if (testing.value) return
  if (webhookInput.value.trim()) await save()
  testing.value = true
  try {
    await adminNotifyAPI.testFeishu()
    toast.success('测试已发送')
    await loadInbox()
  } catch (e) {
    toast.error(e?.message || '测试失败')
  } finally {
    testing.value = false
  }
}

async function scanPrices(force) {
  if (busy.value) return
  busy.value = true
  actionSummary.value = ''
  try {
    const res = await adminNotifyAPI.scanPrices({ force_alert: !!force })
    const changes = res?.changes || []
    const catalog = res?.catalog || {}
    actionSummary.value = [
      res?.ok ? `扫价成功 · ${res.scanned_at || ''}` : `扫价失败 · ${res?.error || ''}`,
      `异动 ${changes.length} 项` + (res?.alerted ? ' · 已通知' : (res?.alert_skipped_cooldown ? ' · 冷却跳过' : '')),
      catalog.online_new?.length ? `新型号：${catalog.online_new.join(', ')}` : '',
      catalog.offline?.length ? `下线：${catalog.offline.join(', ')}` : '',
      ...changes.slice(0, 10).map(c => `• ${c.detail}`),
      changes.length
        ? '提示：若确认跟随上游变价，点「同步有价差型号成本」写入本站基线，即可停止重复通知。'
        : '',
    ].filter(Boolean).join('\n')
    toast.success(res?.ok ? '扫价完成' : '扫价失败')
    await Promise.all([loadInbox(), refreshBoard()])
  } catch (e) {
    toast.error(e?.message || '扫价失败')
  } finally {
    busy.value = false
  }
}

async function runOps(kind) {
  if (busy.value) return
  busy.value = true
  actionSummary.value = ''
  try {
    let res
    if (kind === 'balance') res = await adminNotifyAPI.opsBalanceCheck()
    else if (kind === 'queue') res = await adminNotifyAPI.opsQueueCheck()
    else if (kind === 'daily') res = await adminNotifyAPI.opsDailyDigest({ force: true })
    else if (kind === 'weekly') res = await adminNotifyAPI.opsWeeklyDigest({ force: true })
    actionSummary.value = typeof res === 'string' ? res : JSON.stringify(res, null, 2)
    toast.success('已执行')
    await Promise.all([loadInbox(), kind === 'daily' ? loadDigests() : Promise.resolve()])
  } catch (e) {
    toast.error(e?.message || '执行失败')
  } finally {
    busy.value = false
  }
}

function toggleDigest(date) {
  openDigestDate.value = openDigestDate.value === date ? '' : date
}

let digestPollToken = 0
let digestPollsLeft = 0
async function loadDigests({ quiet = false } = {}) {
  const token = ++digestPollToken
  if (!quiet) {
    digestLoading.value = true
    digestPollsLeft = 40
  }
  try {
    const res = await adminNotifyAPI.dailyDigests()
    if (token !== digestPollToken) return
    digests.value = res?.items || []
    digestBackfilling.value = !!res?.backfilling
    if (res?.backfilling && digestPollsLeft > 0) {
      digestPollsLeft -= 1
      setTimeout(() => {
        if (token === digestPollToken) loadDigests({ quiet: true })
      }, 3000)
    }
  } catch (e) {
    if (!quiet && token === digestPollToken) toast.error(e?.message || '每日汇总加载失败')
  } finally {
    if (token === digestPollToken) digestLoading.value = false
  }
}

async function sendDigest(date) {
  if (digestSending.value) return
  digestSending.value = date
  try {
    const res = await adminNotifyAPI.sendDailyDigest(date)
    if (res?.feishu && res.feishu.ok === false) {
      toast.error(res.feishu.message || '飞书未发出')
    } else {
      toast.success(`已发送 ${date}`)
    }
    await Promise.all([loadDigests(), loadInbox()])
  } catch (e) {
    toast.error(e?.message || '发送失败')
  } finally {
    digestSending.value = ''
  }
}

async function markAllRead() {
  if (marking.value) return
  marking.value = true
  try {
    await adminNotifyAPI.markRead({ all: true })
    await loadInbox()
    toast.success('已全部标为已读')
  } catch (e) {
    toast.error(e?.message || '操作失败')
  } finally {
    marking.value = false
  }
}

onMounted(load)
</script>

<style scoped>
.notify-event-group {
  margin: 0.75rem 0 1rem;
  padding: 0.75rem 0.9rem;
  border: 1px solid var(--border, #2a2f3a);
  border-radius: 8px;
}
.notify-event-group-title {
  font-weight: 650;
  margin-bottom: 0.5rem;
}
.notify-event-row {
  align-items: flex-start;
  margin: 0.35rem 0;
}
.digest-history-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
  max-height: 32rem;
  overflow: auto;
}
.digest-history-list li {
  border: 1px solid var(--border, #2a2f3a);
  border-radius: 8px;
  padding: 0.65rem 0.8rem;
}
.digest-history-head {
  display: flex;
  flex-wrap: wrap;
  gap: 0.45rem;
  align-items: center;
}
.notify-inbox-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}
.notify-inbox-list li {
  border: 1px solid var(--border, #2a2f3a);
  border-radius: 8px;
  padding: 0.75rem 0.9rem;
}
.notify-inbox-list li.unread {
  border-color: color-mix(in srgb, #3b82f6 55%, var(--border, #2a2f3a));
}
.notify-inbox-title {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
  align-items: center;
  font-weight: 600;
  margin-bottom: 0.35rem;
}
.notify-inbox-body {
  margin: 0;
  white-space: pre-wrap;
  font-family: inherit;
  font-size: 0.85rem;
  line-height: 1.45;
  color: var(--muted, #9aa3b2);
}
.price-board-toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  align-items: center;
  margin: 0.75rem 0;
}
.price-board-wrap {
  overflow: auto;
  max-height: 28rem;
  border: 1px solid var(--border, #2a2f3a);
  border-radius: 8px;
  margin-bottom: 0.75rem;
}
.price-board-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.85rem;
}
.price-board-table th,
.price-board-table td {
  padding: 0.45rem 0.6rem;
  border-bottom: 1px solid var(--border, #2a2f3a);
  text-align: left;
  vertical-align: top;
}
.price-board-table tr.changed {
  background: color-mix(in srgb, #ef4444 8%, transparent);
}
.mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 0.8rem;
}
</style>
