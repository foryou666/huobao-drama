<template>
  <div class="settings-scroll admin-channel-panel">
    <div class="settings-head">
      <h2 class="settings-title">通道11</h2>
      <p class="settings-desc">
        BlobDraw 通道：当前对接 Seedance2.5-DD（480p）、MiniMax-H3（768p）、wan3.0-video（固定 480p），本站均为 980 积分/条（9.8元）。API Key 管理、本站任务明细与盈亏统计。
      </p>
    </div>

    <section class="setup-panel card jimeng-session-panel">
      <div class="setup-panel-head compact">
        <div>
          <div class="setup-kicker">通道11</div>
          <div class="setup-title">BlobDraw API Key</div>
          <div class="setup-desc">
            可添加多个 API Key 并一键切换；当前启用于通道11 全部视频生成。
            也可把 <code>BLOBDRAW_API_KEY</code> 写入服务器 <code>backend/.env</code> 后点「同步环境变量」。
            文档：
            <a href="https://www.iblob.cc/#/api-docs" target="_blank" rel="noopener">BlobDraw API</a>
          </div>
        </div>
        <div class="jimeng-session-status">
          <span v-if="balanceAccounts.length" class="mono dim">{{ balanceAccounts.length }} 个 Key</span>
          <button type="button" class="btn btn-sm btn-ghost" :disabled="balanceLoading || keySaving" @click="syncKeysFromEnv">同步环境变量</button>
          <button type="button" class="btn btn-sm btn-ghost" :disabled="balanceLoading" @click="loadBalance({ probe: true })">
            {{ balanceLoading ? '刷新中…' : '刷新余额' }}
          </button>
        </div>
      </div>
      <p v-if="balanceError" class="aistarslab-remote-error">{{ balanceError }}</p>
      <p v-else-if="balanceLoading" class="dim setup-desc">正在读取本站通道11记录…</p>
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
            <span v-if="item.env_name" class="dim mono">env:{{ item.env_name }}</span>
            <span v-if="item.is_active" class="tag">当前启用</span>
            <span v-if="item.probe_ok" class="tag tag-success">可用</span>
            <span v-else-if="item.error" class="tag" :title="item.error">异常</span>
            <span
              v-if="item.balance?.credits != null"
              class="tag tag-success jimeng-credit-tag"
              :title="item.balance.source ? `来源 ${item.balance.source}` : ''"
            >
              上游积分 {{ formatUpstreamMoney(item.balance.credits) }}
            </span>
            <span v-else-if="item.probe_skipped" class="dim mono jimeng-credit-tag" :title="item.note || ''">点「刷新余额」查询</span>
            <span v-else-if="item.note" class="dim mono jimeng-credit-tag" :title="item.note">余额 —</span>
            <span v-else class="dim mono jimeng-credit-tag">余额 —</span>
            <span
              v-if="item.estimated_spend_yuan != null"
              class="tag jimeng-credit-tag"
              title="本页成功任务按刊例估算合计"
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
      <p v-else-if="!balanceLoading" class="dim setup-desc">暂无通道11 BlobDraw 配置</p>
      <div class="jimeng-session-actions key-form-row">
        <div v-if="keyForm.editing_id" class="dim key-form-hint">
          正在编辑 #{{ keyForm.editing_id }}「{{ keyForm.name || '未命名' }}」—— API Key 留空表示不改。
          <button type="button" class="btn btn-sm btn-ghost" @click="resetKeyForm">取消编辑</button>
        </div>
        <input v-model="keyForm.name" class="jimeng-session-label" type="text" placeholder="备注（如：主账号）" />
        <input
          v-model="keyForm.api_key"
          class="jimeng-session-input key-form-api"
          type="password"
          :placeholder="keyForm.editing_id ? 'API Key（留空不改）' : 'BlobDraw API Key'"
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
        <div class="upstream-task-head">本站任务扣费明细</div>
        <p class="dim setup-desc">
          来自本站 <code>video_generations</code>（provider=blobdraw）。估算费用按刊例（上游 100 积分 = 1 元：DD-2.5-3010 按条约 4.5 元；MiniMax-H3 按秒 0.2 元；wan3.0-video 按条约 2.1 元/480p；历史 mm/hss 等仍按原刊例）；实付列为刊例估算，除非已入库实际成本。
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
            <div class="upstream-task-head">通道11 盈亏统计</div>
            <p class="dim setup-desc">
              本站实收（积分÷10）对比按条刊例上游成本；BlobDraw 未开放账单明细，「上游实付」为估算值。
            </p>
          </div>
          <div class="official-pnl-actions">
            <select v-model="pnlDays" class="input input-sm official-pnl-filter" @change="loadPnl()">
              <option :value="0">全部时间</option>
              <option :value="7">近 7 天</option>
              <option :value="30">近 30 天</option>
              <option :value="90">近 90 天</option>
            </select>
            <button type="button" class="btn btn-sm btn-ghost" :disabled="pnlLoading" @click="loadPnl()">
              {{ pnlLoading ? '统计中…' : '刷新统计' }}
            </button>
          </div>
        </div>
        <p v-if="pnlError" class="aistarslab-remote-error">{{ pnlError }}</p>
        <p v-else-if="!pnlSummary && !pnlLoading" class="dim setup-desc">点「刷新统计」加载近 7 天盈亏，避免打开页面时卡住。</p>
        <template v-else-if="pnlSummary">
          <div class="official-pnl-summary" :class="{ 'is-loss': pnlSummary.is_loss, 'is-profit': pnlSummary.is_profit }">
            <div class="official-pnl-stat">
              <div class="dim">本站实收</div>
              <div class="mono">{{ formatUpstreamMoney(pnlSummary.total_revenue_yuan) }} 元</div>
            </div>
            <div class="official-pnl-stat">
              <div class="dim">上游实付（估算）</div>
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
              <div class="dim">缺成本</div>
              <div class="mono">{{ pnlSummary.missing_actual_cost }}</div>
            </div>
          </div>
          <p v-if="pnlSummary.note" class="dim setup-desc">{{ pnlSummary.note }}</p>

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
const pnlByModel = ref([])
const pnlLines = ref([])
const pnlPagination = ref({ total: 0, has_more: false })
const pnlPage = ref(1)
const pnlPageSize = 50
const pnlDays = ref(7)

const keySaving = ref(false)
const keyForm = reactive({
  editing_id: null,
  name: '',
  api_key: '',
  activate: false,
})

function resetKeyForm() {
  keyForm.editing_id = null
  keyForm.name = ''
  keyForm.api_key = ''
  keyForm.activate = false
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
    const res = await aiConfigAPI.blobdrawBalance({
      limit: balancePageSize,
      page: nextPage,
      probe: !!opts.probe,
    })
    balanceAccounts.value = res?.accounts || []
    balanceTasks.value = res?.tasks || []
    balancePage.value = Number(res?.page || res?.page_num || nextPage) || nextPage
    balanceTasksTotal.value = Number(res?.total || 0)
    balanceHasMore.value = !!res?.has_more
      || (balanceTasksTotal.value > 0 && balancePage.value * balancePageSize < balanceTasksTotal.value)
  } catch (err) {
    balanceAccounts.value = []
    balanceTasks.value = []
    balanceTasksTotal.value = 0
    balanceHasMore.value = false
    balanceError.value = err?.message || '查询通道11用量失败'
  } finally {
    balanceLoading.value = false
  }
}

async function loadPnl() {
  return loadPnlPage(1)
}

async function loadPnlPage(page) {
  const nextPage = Math.max(1, Number(page) || 1)
  pnlLoading.value = true
  pnlError.value = ''
  try {
    const res = await aiConfigAPI.blobdrawPnl({
      days: pnlDays.value > 0 ? pnlDays.value : undefined,
      limit: pnlPageSize,
      offset: (nextPage - 1) * pnlPageSize,
      sort: 'profit_asc',
    })
    pnlSummary.value = res?.summary || null
    pnlByModel.value = res?.by_model || []
    pnlLines.value = res?.lines || []
    pnlPagination.value = res?.pagination || { total: 0, has_more: false }
    pnlPage.value = nextPage
  } catch (err) {
    pnlSummary.value = null
    pnlByModel.value = []
    pnlLines.value = []
    pnlPagination.value = { total: 0, has_more: false }
    pnlError.value = err?.message || '通道11盈亏统计失败'
  } finally {
    pnlLoading.value = false
  }
}

function startEditKey(item) {
  if (!item?.config_id) return
  keyForm.editing_id = item.config_id
  keyForm.name = String(item.name || '').replace(/^通道11[·\-\s]*/u, '') || String(item.name || '')
  keyForm.api_key = ''
  keyForm.activate = false
}

async function saveKey() {
  if (keySaving.value) return
  const editingId = keyForm.editing_id
  if (!editingId && !keyForm.api_key.trim()) return
  keySaving.value = true
  try {
    if (editingId) {
      const payload = { name: keyForm.name.trim() || undefined }
      if (keyForm.api_key.trim()) payload.api_key = keyForm.api_key.trim()
      await aiConfigAPI.blobdrawKeyUpdate(editingId, payload)
      toast.success('通道11 API Key 已更新')
    } else {
      await aiConfigAPI.blobdrawKeyCreate({
        name: keyForm.name.trim() || undefined,
        api_key: keyForm.api_key.trim(),
        activate: !!keyForm.activate,
      })
      toast.success('通道11 API Key 已添加')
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
    await aiConfigAPI.blobdrawKeyActivate(id)
    toast.success('已切换当前通道11 API Key')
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
    await aiConfigAPI.blobdrawKeyDelete(item.config_id)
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
    const res = await aiConfigAPI.blobdrawKeySyncEnv()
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
