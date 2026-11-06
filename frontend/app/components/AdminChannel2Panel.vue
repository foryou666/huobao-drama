<template>
  <div class="settings-scroll admin-channel-panel">
    <div class="settings-head">
      <h2 class="settings-title">通道2</h2>
      <p class="settings-desc">
        火山方舟 Seedance 官方通道：多 Key 管理、上游任务扣费明细与盈亏统计。
      </p>
    </div>

    <section class="setup-panel card jimeng-session-panel">
      <div class="setup-panel-head compact">
        <div>
          <div class="setup-kicker">通道2</div>
          <div class="setup-title">火山方舟 API Key</div>
          <div class="setup-desc">
            可添加多个方舟 API Key 并一键切换；当前启用于通道2 全部视频生成。
            现金余额与<strong>虚拟人像认证入库</strong>需同账号
            <strong>Access Key / Secret Key</strong>（管控面，非 ark- API Key）；
            仅有 API Key 时可生视频、探测可用性。
            也可把 <code>huoshankey_备注=ark-...</code> 与
            <code>huoshanak_备注</code> / <code>huoshansk_备注</code>（账单 AK/SK）写入服务器
            <code>backend/.env</code> 后点「同步环境变量」；或在下方填写
            <strong>账单账号标识</strong> 与 Access Key / Secret Key 建立对应关系。
            费用中心：
            <a href="https://console.volcengine.com/finance/account-overview/" target="_blank" rel="noopener">火山控制台</a>
          </div>
        </div>
        <div class="jimeng-session-status">
          <span v-if="balanceAccounts.length" class="mono dim">{{ balanceAccounts.length }} 个 Key</span>
          <button
            type="button"
            class="btn btn-sm btn-ghost"
            :disabled="balanceLoading || keySaving"
            @click="syncKeysFromEnv"
          >
            同步环境变量
          </button>
          <button
            type="button"
            class="btn btn-sm btn-ghost"
            :disabled="balanceLoading"
            @click="loadBalance({ probe: true })"
          >
            {{ balanceLoading ? '刷新中…' : '刷新余额' }}
          </button>
        </div>
      </div>
      <p v-if="balanceError" class="aistarslab-remote-error">{{ balanceError }}</p>
      <p v-else-if="balanceLoading" class="dim setup-desc">正在读取本站通道2记录…</p>
      <div v-if="balanceAccounts.length" class="jimeng-session-list">
        <div
          v-for="item in balanceAccounts"
          :key="item.config_id"
          class="jimeng-session-row"
          :class="{ active: item.is_active }"
        >
          <div class="jimeng-session-row-main">
            <span class="jimeng-session-row-label">{{ item.name || `配置 #${item.config_id}` }}</span>
            <span v-if="item.api_key_masked" class="mono dim">{{ item.api_key_masked }}</span>
            <span v-if="item.billing_label" class="dim mono" title="账单账号标识">bill:{{ item.billing_label }}</span>
            <span v-if="item.access_key_masked" class="mono dim" title="账单 Access Key">AK {{ item.access_key_masked }}</span>
            <span v-if="item.env_name" class="dim mono">env:{{ item.env_name }}</span>
            <span v-if="item.is_active" class="tag">当前启用</span>
            <span v-if="item.probe_ok" class="tag tag-success">可用</span>
            <span v-else-if="item.error" class="tag" :title="item.error">异常</span>
            <span
              v-if="item.balance && item.balance.available_balance != null"
              class="tag tag-success jimeng-credit-tag"
              :title="balanceTitle(item)"
            >
              可用 {{ formatUpstreamMoney(item.balance.available_balance) }} 元
            </span>
            <span
              v-else-if="item.probe_skipped"
              class="dim mono jimeng-credit-tag"
              :title="item.note || ''"
            >点「刷新余额」查询</span>
            <span
              v-else-if="item.has_billing_credentials"
              class="dim mono jimeng-credit-tag"
              :title="item.note || item.error || ''"
            >余额查询失败</span>
            <span
              v-else
              class="dim mono jimeng-credit-tag"
              :title="item.note || ''"
            >余额 —（需 AK/SK）</span>
            <span
              v-if="item.estimated_spend_yuan != null"
              class="tag jimeng-credit-tag"
              title="本页近期成功任务按官方价估算合计"
            >
              近期估算 {{ formatUpstreamMoney(item.estimated_spend_yuan) }} 元
            </span>
          </div>
          <div class="jimeng-session-row-actions">
            <button type="button" class="btn btn-sm btn-ghost" :disabled="keySaving" @click="startEditKey(item)">编辑</button>
            <button v-if="!item.is_active" type="button" class="btn btn-sm" :disabled="keySaving" @click="activateKey(item.config_id)">设为当前</button>
            <button type="button" class="btn btn-sm btn-ghost" :disabled="keySaving" @click="removeKey(item)">删除</button>
          </div>
        </div>
      </div>
      <p v-else-if="!balanceLoading" class="dim setup-desc">暂无通道2火山方舟配置</p>
      <div class="jimeng-session-actions key-form-row">
        <div v-if="keyForm.editing_id" class="dim key-form-hint">
          正在编辑 #{{ keyForm.editing_id }}「{{ keyForm.name || '未命名' }}」——
          API Key / Secret 留空表示不改；可只补填 Access Key / Secret Key。
          <button type="button" class="btn btn-sm btn-ghost" @click="resetKeyForm">取消编辑</button>
        </div>
        <input v-model="keyForm.name" class="jimeng-session-label" type="text" placeholder="备注（如：韩桥远）" />
        <input
          v-model="keyForm.billing_label"
          class="jimeng-session-label"
          type="text"
          placeholder="账单账号标识（如 lingjingkeji，对应 env huoshanak_标识）"
        />
        <input
          v-model="keyForm.api_key"
          class="jimeng-session-input key-form-api"
          type="password"
          :placeholder="keyForm.editing_id ? '方舟 API Key（留空不改）' : '方舟 API Key（ark-...）'"
          autocomplete="new-password"
        />
        <input
          v-model="keyForm.access_key"
          class="jimeng-session-label"
          type="text"
          :placeholder="keyForm.editing_id && keyForm.has_ak ? 'Access Key（已配置，留空不改）' : 'Access Key（火山账单 / 余额查询）'"
        />
        <input
          v-model="keyForm.secret_key"
          class="jimeng-session-label"
          type="password"
          :placeholder="keyForm.editing_id && keyForm.has_sk ? 'Secret Key（已配置，留空不改）' : 'Secret Key（火山账单 / 余额查询）'"
          autocomplete="new-password"
        />
        <label v-if="!keyForm.editing_id" class="jimeng-access-toggle">
          <input v-model="keyForm.activate" type="checkbox" />
          添加后设为当前
        </label>
        <button
          type="button"
          class="btn btn-sm btn-primary"
          :disabled="keySaving || (!keyForm.editing_id && !keyForm.api_key.trim())"
          @click="saveKey"
        >
          {{ keySaving ? '保存中…' : (keyForm.editing_id ? '保存修改' : '添加 API Key') }}
        </button>
      </div>

      <div v-if="balanceTasks.length" class="upstream-task-panel">
        <div class="upstream-task-head">上游任务扣费明细（当前启用 Key）</div>
        <p class="dim setup-desc">
          本站已入库任务（含操作人、本站扣费、实付）。点「刷新余额」会探测 Key 可用性；完整方舟上游列表较慢，已改为先显示本站记录。
        </p>
        <table class="user-table upstream-task-table">
          <thead>
            <tr>
              <th>创建时间</th>
              <th>完成时间</th>
              <th>任务时长</th>
              <th>操作人</th>
              <th>任务</th>
              <th>模型</th>
              <th>状态</th>
              <th>Tokens</th>
              <th>估算费用</th>
              <th>实际成本</th>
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
                <div class="mono">{{ shortTaskId(task.task_id) }}</div>
                <div v-if="task.local_id" class="dim">本站 #{{ task.local_id }}</div>
                <div v-if="task.prompt_head" class="dim upstream-task-prompt">{{ task.prompt_head }}</div>
                <div v-if="task.error_message" class="aistarslab-remote-error">{{ task.error_message }}</div>
              </td>
              <td class="mono">
                <div>{{ task.model || '—' }}</div>
                <div v-if="task.resolution" class="dim">{{ task.resolution }}</div>
              </td>
              <td>{{ task.status || '—' }}</td>
              <td class="mono">{{ formatOfficialTokens(task) }}</td>
              <td class="mono" :title="task.cost_note || ''">{{ formatOfficialTaskCost(task) }}</td>
              <td class="mono" :title="task.actual_cost_note || ''">{{ formatOfficialActualCost(task) }}</td>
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

      <div class="upstream-task-panel official-pnl-panel">
        <div class="official-pnl-head-row">
          <div>
            <div class="upstream-task-head">通道2 盈亏统计</div>
            <p class="dim setup-desc">
              本站实收（积分÷10）对比控制台实付；仅统计已入库实付的成功任务。后台每 1 分钟自动补拉 5 条实付（从新到旧翻页）。
            </p>
          </div>
          <div class="official-pnl-actions">
            <select v-model="pnlDays" class="input input-sm official-pnl-filter" @change="loadPnl(false)">
              <option :value="0">全部时间</option>
              <option :value="7">近 7 天</option>
              <option :value="30">近 30 天</option>
              <option :value="90">近 90 天</option>
            </select>
            <button type="button" class="btn btn-sm btn-ghost" :disabled="pnlLoading" @click="loadPnl(false)">
              {{ pnlLoading ? '统计中…' : '刷新统计' }}
            </button>
            <button type="button" class="btn btn-sm" :disabled="pnlLoading" @click="loadPnl(true)">补拉实付并统计</button>
          </div>
        </div>
        <p v-if="pnlError" class="aistarslab-remote-error">{{ pnlError }}</p>
        <p v-else-if="!pnlSummary && !pnlLoading" class="dim setup-desc">点「刷新统计」加载近 7 天盈亏，避免打开页面时卡住。</p>
        <p v-if="billSync" class="dim setup-desc official-bill-sync-status">
          自动补拉：
          <template v-if="billSync.enabled">每 {{ Math.round((billSync.interval_ms || 60000) / 1000) }} 秒 {{ billSync.batch_size || 5 }} 条</template>
          <template v-else>已禁用</template>
          · 缺实付 {{ billSync.remaining_missing ?? '—' }}
          · 游标 #{{ billSync.cursor_before_id || '最新' }}
          · 累计匹配 {{ billSync.total_matched ?? 0 }}
          <template v-if="billSync.last_run_at"> · 上次 {{ formatUpstreamTime(billSync.last_run_at) }}</template>
          <template v-if="billSync.last_matched != null"> · 上次 +{{ billSync.last_matched }}</template>
          <template v-if="billSync.running"> · 运行中</template>
        </p>
        <p v-if="billSync?.last_error" class="aistarslab-remote-error">{{ billSync.last_error }}</p>
        <template v-else-if="pnlSummary">
          <div class="official-pnl-summary" :class="{ 'is-loss': pnlSummary.is_loss, 'is-profit': pnlSummary.is_profit }">
            <div class="official-pnl-stat">
              <div class="dim">本站实收</div>
              <div class="mono">{{ formatUpstreamMoney(pnlSummary.total_revenue_yuan) }} 元</div>
            </div>
            <div class="official-pnl-stat">
              <div class="dim">上游实付</div>
              <div class="mono">{{ formatUpstreamMoney(pnlSummary.total_actual_cost_yuan) }} 元</div>
            </div>
            <div class="official-pnl-stat">
              <div class="dim">净利润</div>
              <div class="mono official-pnl-net">{{ formatOfficialPnlSigned(pnlSummary.net_profit_yuan) }} 元</div>
            </div>
            <div class="official-pnl-stat">
              <div class="dim">毛利率</div>
              <div class="mono">{{ formatOfficialPnlMargin(pnlSummary.margin_pct_vs_cost) }}</div>
            </div>
            <div class="official-pnl-stat">
              <div class="dim">盈利 / 亏损</div>
              <div class="mono">{{ pnlSummary.profit_tasks }} / {{ pnlSummary.loss_tasks }}</div>
            </div>
            <div class="official-pnl-stat">
              <div class="dim">缺实付</div>
              <div class="mono">{{ pnlSummary.missing_actual_cost }}</div>
            </div>
          </div>
          <p v-if="pnlSummary.note" class="aistarslab-remote-error">{{ pnlSummary.note }}</p>
          <p v-if="pnlBackfill?.matched" class="dim setup-desc">
            本次补拉账单实付 {{ pnlBackfill.matched }} 条
            <template v-if="pnlBackfill.attempted">（尝试 {{ pnlBackfill.attempted }} 条）</template>
            <template v-if="pnlBackfill.remaining"> · 仍缺约 {{ pnlBackfill.remaining }} 条</template>
          </p>
          <p v-if="pnlBackfill?.error" class="aistarslab-remote-error">{{ pnlBackfill.error }}</p>

          <div v-if="pnlByModel.length" class="official-pnl-subtable-wrap">
            <div class="upstream-task-head">按模型</div>
            <table class="user-table upstream-task-table">
              <thead>
                <tr>
                  <th>模型</th>
                  <th>任务数</th>
                  <th>实收</th>
                  <th>实付</th>
                  <th>利润</th>
                  <th>盈/亏</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in pnlByModel" :key="row.model">
                  <td class="mono">{{ row.model }}</td>
                  <td class="mono">{{ row.count }}</td>
                  <td class="mono">{{ formatUpstreamMoney(row.revenue_yuan) }}</td>
                  <td class="mono">{{ formatUpstreamMoney(row.actual_cost_yuan) }}</td>
                  <td class="mono" :class="officialPnlProfitClass(row.profit_yuan)">{{ formatOfficialPnlSigned(row.profit_yuan) }}</td>
                  <td class="mono">{{ row.profit_count }} / {{ row.loss_count }}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div v-if="pnlLines.length" class="official-pnl-subtable-wrap">
            <div class="upstream-task-head">任务明细（按利润从低到高）</div>
            <table class="user-table upstream-task-table">
              <thead>
                <tr>
                  <th>完成时间</th>
                  <th>用户</th>
                  <th>任务</th>
                  <th>模型</th>
                  <th>实收</th>
                  <th>实付</th>
                  <th>利润</th>
                  <th>结果</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in pnlLines" :key="`${row.video_id}-${row.task_id || ''}`">
                  <td class="mono dim">{{ formatUpstreamTime(row.completed_at || row.created_at) }}</td>
                  <td>{{ row.username || '—' }}</td>
                  <td>
                    <div v-if="row.video_id" class="dim">#{{ row.video_id }}</div>
                    <div class="mono">{{ shortTaskId(row.task_id) }}</div>
                  </td>
                  <td class="mono">{{ row.model || '—' }}</td>
                  <td class="mono">{{ formatUpstreamMoney(row.revenue_yuan) }}</td>
                  <td class="mono">{{ row.actual_cost_yuan != null ? formatUpstreamMoney(row.actual_cost_yuan) : '—' }}</td>
                  <td class="mono" :class="officialPnlProfitClass(row.profit_yuan)">{{ formatOfficialPnlSigned(row.profit_yuan) }}</td>
                  <td>{{ formatOfficialPnlOutcome(row.outcome) }}</td>
                </tr>
              </tbody>
            </table>
            <div class="upstream-task-pager">
              <span class="dim mono">共 {{ pnlPagination.total || 0 }} 条 · 本页 {{ pnlLines.length }} 条</span>
              <div class="upstream-task-pager-actions">
                <button type="button" class="btn btn-sm" :disabled="pnlLoading || pnlPage <= 1" @click="loadPnlPage(pnlPage - 1)">上一页</button>
                <button type="button" class="btn btn-sm" :disabled="pnlLoading || !pnlPagination.has_more" @click="loadPnlPage(pnlPage + 1)">下一页</button>
              </div>
            </div>
          </div>
        </template>
      </div>
    </section>
  </div>
</template>

<script setup>
import { onMounted, reactive, ref } from 'vue'
import { toast } from 'vue-sonner'
import { aiConfigAPI } from '~/composables/useApi'
import {
  formatOfficialActualCost,
  formatOfficialPnlMargin,
  formatOfficialPnlOutcome,
  formatOfficialPnlSigned,
  formatOfficialSiteCredits,
  formatOfficialTaskCost,
  formatOfficialTaskDuration,
  formatOfficialTokens,
  formatUpstreamMoney,
  formatUpstreamTime,
  officialPnlProfitClass,
  shortTaskId,
  taskPlayUrl,
} from '~/utils/admin-channel-upstream'

const balanceLoading = ref(false)
const balanceError = ref('')
const balanceAccounts = ref([])
const balanceTasks = ref([])
const balanceTasksError = ref('')
const balancePage = ref(1)
const balancePageSize = 20
const balanceTasksTotal = ref(0)
const balanceHasMore = ref(false)

const pnlLoading = ref(false)
const pnlError = ref('')
const pnlSummary = ref(null)
const pnlBackfill = ref(null)
const pnlByModel = ref([])
const pnlLines = ref([])
const pnlPagination = ref({ total: 0, has_more: false })
const pnlPage = ref(1)
const pnlPageSize = 50
const pnlDays = ref(7)
const billSync = ref(null)

const keySaving = ref(false)
const keyForm = reactive({
  editing_id: null,
  name: '',
  billing_label: '',
  api_key: '',
  access_key: '',
  secret_key: '',
  activate: false,
  has_ak: false,
  has_sk: false,
})

function resetKeyForm() {
  keyForm.editing_id = null
  keyForm.name = ''
  keyForm.billing_label = ''
  keyForm.api_key = ''
  keyForm.access_key = ''
  keyForm.secret_key = ''
  keyForm.activate = false
  keyForm.has_ak = false
  keyForm.has_sk = false
}

function balanceTitle(item) {
  if (!item?.balance) return ''
  const parts = []
  if (item.balance.cash_balance != null) parts.push(`现金 ${formatUpstreamMoney(item.balance.cash_balance)}`)
  if (item.balance.freeze_amount != null) parts.push(`冻结 ${formatUpstreamMoney(item.balance.freeze_amount)}`)
  if (item.balance.arrears_balance != null) parts.push(`欠费 ${formatUpstreamMoney(item.balance.arrears_balance)}`)
  return parts.join(' · ')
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
    const res = await aiConfigAPI.officialBalance({
      limit: balancePageSize,
      page: nextPage,
      light: true,
      probe: !!opts.probe,
    })
    balanceAccounts.value = res?.accounts || []
    balanceTasks.value = res?.tasks || []
    balancePage.value = Number(res?.page || res?.page_num || nextPage) || nextPage
    balanceTasksTotal.value = Number(res?.total || 0)
    balanceHasMore.value = !!res?.has_more
      || (balanceTasksTotal.value > 0 && balancePage.value * balancePageSize < balanceTasksTotal.value)
    if (res?.tasks_error) balanceTasksError.value = res.tasks_error
  } catch (err) {
    balanceAccounts.value = []
    balanceTasks.value = []
    balanceTasksTotal.value = 0
    balanceHasMore.value = false
    balanceError.value = err?.message || '查询通道2用量失败'
  } finally {
    balanceLoading.value = false
  }
}

async function loadPnl(backfill = false) {
  return loadPnlPage(1, backfill)
}

async function loadPnlPage(page, backfill = false) {
  const nextPage = Math.max(1, Number(page) || 1)
  pnlLoading.value = true
  pnlError.value = ''
  try {
    const res = await aiConfigAPI.officialPnl({
      days: pnlDays.value > 0 ? pnlDays.value : undefined,
      limit: pnlPageSize,
      offset: (nextPage - 1) * pnlPageSize,
      sort: 'profit_asc',
      backfill: backfill ? 1 : undefined,
    })
    pnlSummary.value = res?.summary || null
    pnlBackfill.value = res?.backfill || null
    billSync.value = res?.bill_sync || null
    pnlByModel.value = res?.by_model || []
    pnlLines.value = res?.lines || []
    pnlPagination.value = res?.pagination || { total: 0, has_more: false }
    pnlPage.value = nextPage
  } catch (err) {
    pnlSummary.value = null
    pnlBackfill.value = null
    pnlByModel.value = []
    pnlLines.value = []
    pnlPagination.value = { total: 0, has_more: false }
    pnlError.value = err?.message || '通道2盈亏统计失败'
  } finally {
    pnlLoading.value = false
  }
}

function startEditKey(item) {
  if (!item?.config_id) return
  keyForm.editing_id = item.config_id
  keyForm.name = String(item.name || '').replace(/^火山方舟[·\-\s]*/u, '') || String(item.name || '')
  keyForm.billing_label = String(item.billing_label || '')
  keyForm.api_key = ''
  keyForm.access_key = ''
  keyForm.secret_key = ''
  keyForm.activate = false
  keyForm.has_ak = Boolean(item.has_billing_credentials || item.access_key_masked)
  keyForm.has_sk = Boolean(item.has_billing_credentials)
}

async function saveKey() {
  if (keySaving.value) return
  const editingId = keyForm.editing_id
  if (!editingId && !keyForm.api_key.trim()) return
  keySaving.value = true
  try {
    if (editingId) {
      const payload = {
        name: keyForm.name.trim() || undefined,
        billing_label: keyForm.billing_label.trim() || null,
      }
      if (keyForm.api_key.trim()) payload.api_key = keyForm.api_key.trim()
      if (keyForm.access_key.trim()) payload.access_key = keyForm.access_key.trim()
      if (keyForm.secret_key.trim()) payload.secret_key = keyForm.secret_key.trim()
      await aiConfigAPI.officialKeyUpdate(editingId, payload)
      toast.success('通道2 API Key 已更新')
    } else {
      await aiConfigAPI.officialKeyCreate({
        name: keyForm.name.trim() || undefined,
        billing_label: keyForm.billing_label.trim() || undefined,
        api_key: keyForm.api_key.trim(),
        access_key: keyForm.access_key.trim() || undefined,
        secret_key: keyForm.secret_key.trim() || undefined,
        activate: !!keyForm.activate,
      })
      toast.success('通道2 API Key 已添加')
    }
    resetKeyForm()
    await loadBalance()
  } catch (err) {
    toast.error(err?.message || (editingId ? '更新失败' : '添加失败'))
  } finally {
    keySaving.value = false
  }
}

async function activateKey(id) {
  if (!id || keySaving.value) return
  keySaving.value = true
  try {
    await aiConfigAPI.officialKeyActivate(id)
    toast.success('已切换当前通道2 API Key')
    await loadBalance()
  } catch (err) {
    toast.error(err?.message || '切换失败')
  } finally {
    keySaving.value = false
  }
}

async function removeKey(item) {
  if (!item?.config_id || keySaving.value) return
  if (!confirm(`确定删除「${item.name || item.config_id}」？`)) return
  keySaving.value = true
  try {
    await aiConfigAPI.officialKeyDelete(item.config_id)
    toast.success('已删除')
    await loadBalance()
  } catch (err) {
    toast.error(err?.message || '删除失败')
  } finally {
    keySaving.value = false
  }
}

async function syncKeysFromEnv() {
  if (keySaving.value) return
  keySaving.value = true
  try {
    const res = await aiConfigAPI.officialKeySyncEnv()
    toast.success(`已同步环境变量：新建 ${res?.created || 0}，更新 ${res?.updated || 0}`)
    await loadBalance()
  } catch (err) {
    toast.error(err?.message || '同步失败')
  } finally {
    keySaving.value = false
  }
}

onMounted(() => {
  void loadBalance()
})
</script>

<style src="~/assets/admin-channel-panel.css"></style>
<style scoped>
.key-form-row {
  margin-top: 12px;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}
.key-form-hint {
  width: 100%;
  font-size: 12px;
}
.key-form-api {
  min-width: 220px;
  flex: 1;
}
</style>
