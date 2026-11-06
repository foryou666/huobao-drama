<template>
  <div class="settings-scroll admin-channel-panel">
    <div class="settings-head">
      <h2 class="settings-title">通道4</h2>
      <p class="settings-desc">即梦 Session、用户/项目分配与提交成功率门控。</p>
    </div>

    <section class="setup-panel card jimeng-session-panel">
      <div class="setup-panel-head compact">
        <div>
          <div class="setup-kicker">通道4</div>
          <div class="setup-title">即梦 Session</div>
          <div class="setup-desc">
            jimeng.jianying.com Cookie 鉴权，仅管理员在此配置。用户视频页不会展示 Session 内容。
            默认按「用户 + 项目」分配 Session；可在下方为<strong>每位用户</strong>或<strong>每个项目</strong>固定指定账号；也可对某个号开启「强制全员」。
            <a href="https://jimeng.jianying.com" target="_blank" rel="noopener">打开即梦</a>
          </div>
          <div class="setup-desc jimeng-cookie-hint">
            须粘贴<strong>完整 Cookie</strong>（含 sessionid、_tea_web_id、uid_tt 等），只填 sessionid 易触发「疑似异常行为」。
            服务器需安装 Chromium（<code>cd backend && npx playwright-core install chromium</code>）用于 Seedance 视频签名。
            复制方法：F12 → <strong>Network（网络）</strong> → 在即梦页随便点一下（如刷新）→ 选中任意 <code>jimeng.jianying.com</code> 请求
            → Headers → Request Headers → 找到 <code>Cookie:</code> → 右键该行值 → Copy value，粘贴到下方。
          </div>
        </div>
        <div class="jimeng-session-status">
          <span class="tag" :class="jimengHasValidSession ? 'tag-accent' : ''">{{ jimengSessionStatusLabel }}</span>
          <span v-if="jimengForceSessionId" class="tag tag-accent">强制全员中</span>
          <span v-if="jimengSessions.length" class="mono dim">{{ jimengSessions.length }} 个 Session</span>
          <button
            v-if="jimengSessions.length"
            type="button"
            class="btn btn-sm btn-ghost"
            :disabled="jimengSessionSaving || jimengCreditsLoading || checkingInAll"
            @click="loadJimengSessionStatus"
          >
            {{ jimengCreditsLoading ? '刷新中…' : '刷新积分' }}
          </button>
          <button
            v-if="jimengSessions.length"
            type="button"
            class="btn btn-sm"
            :disabled="jimengSessionSaving || checkingInAll || !!checkingInId"
            @click="checkInAllJimengSessions"
          >
            {{ checkingInAll ? '签到中…' : '全部签到' }}
          </button>
        </div>
      </div>
      <div v-if="jimengForceSessionLabel" class="setup-desc jimeng-force-banner">
        当前强制全员使用：<strong>{{ jimengForceSessionLabel }}</strong>。取消后恢复按用户分配。
        <button
          type="button"
          class="btn btn-sm btn-ghost"
          :disabled="jimengSessionSaving"
          @click="clearJimengForceSession"
        >
          取消强制
        </button>
      </div>
      <div v-if="jimengSessions.length" class="jimeng-session-list">
        <div
          v-for="item in jimengSessions"
          :key="item.id"
          class="jimeng-session-row"
          :class="{ active: item.is_active, forced: item.is_force, disabled: item.disabled }"
        >
          <div class="jimeng-session-row-main">
            <span class="jimeng-session-row-label">{{ item.label || '未命名' }}</span>
            <span class="mono dim">{{ item.session_id_masked }}</span>
            <span class="tag" :class="item.valid ? 'tag-accent' : ''">{{ item.valid ? '有效' : '无效' }}</span>
            <span
              v-if="item.valid && item.total_credit != null"
              class="tag tag-success jimeng-credit-tag"
              :title="jimengCreditTitle(item)"
            >
              剩余 {{ item.total_credit }} 积分<span v-if="formatJimengCreditExpire(item)"> · 到期 {{ formatJimengCreditExpire(item) }}</span>
            </span>
            <span v-else-if="item.valid" class="dim mono jimeng-credit-tag">积分 —</span>
            <span
              v-if="item.check_in_today"
              class="tag tag-accent"
              :title="checkInTitle(item)"
            >
              当天已签到<span v-if="formatCheckInTime(item)"> · {{ formatCheckInTime(item) }}</span><span v-if="item.check_in_quota != null"> · 赠送 {{ item.check_in_quota }} 积分</span>
            </span>
            <span v-if="item.disabled" class="tag tag-warn">已停用</span>
            <span v-if="item.is_active" class="tag">当前启用</span>
            <span v-if="item.is_force" class="tag tag-accent">强制全员</span>
          </div>
          <div class="jimeng-session-row-actions">
            <button
              v-if="!item.is_force && !item.disabled"
              type="button"
              class="btn btn-sm"
              :disabled="jimengSessionSaving"
              @click="forceJimengSession(item.id)"
            >
              强制全员
            </button>
            <button
              v-else-if="item.is_force"
              type="button"
              class="btn btn-sm btn-ghost"
              :disabled="jimengSessionSaving"
              @click="clearJimengForceSession"
            >
              取消强制
            </button>
            <button
              v-if="!item.is_active && !item.disabled"
              type="button"
              class="btn btn-sm"
              :disabled="jimengSessionSaving"
              @click="activateJimengSession(item.id)"
            >
              设为当前
            </button>
            <button
              type="button"
              class="btn btn-sm"
              :disabled="jimengSessionSaving"
              @click="openJimengEditDialog(item)"
            >
              编辑
            </button>
            <button
              type="button"
              class="btn btn-sm"
              :disabled="jimengSessionSaving"
              @click="validateJimengSessionItem(item.id)"
            >
              验证
            </button>
            <button
              type="button"
              class="btn btn-sm"
              :disabled="jimengSessionSaving || checkingInAll || checkingInId === item.id"
              :title="item.check_in_today ? checkInTitle(item) : '模拟网页每日签到领取积分'"
              @click="checkInJimengSession(item.id)"
            >
              {{ checkingInId === item.id ? '签到中…' : (item.check_in_today ? '已签到' : '签到') }}
            </button>
            <button
              type="button"
              class="btn btn-sm"
              :class="item.disabled ? '' : 'btn-ghost'"
              :disabled="jimengSessionSaving"
              :title="item.disabled ? '重新加入分配池' : '停用后不参与分配与强制，账号仍保留'"
              @click="toggleJimengSessionDisabled(item)"
            >
              {{ item.disabled ? '启用' : '停用' }}
            </button>
            <button
              type="button"
              class="btn btn-sm btn-ghost"
              :disabled="jimengSessionSaving"
              @click="removeJimengSession(item.id)"
            >
              删除
            </button>
          </div>
        </div>
      </div>
      <div v-else class="setup-desc dim" style="margin-top: 12px;">尚未保存任何 Session</div>
      <textarea
        v-model="jimengSessionInput"
        class="jimeng-session-input"
        rows="3"
        placeholder="粘贴 Cookie 或 sessionid，保存为新 Session…"
      />
      <div class="jimeng-session-actions">
        <input v-model="jimengSessionLabel" class="jimeng-session-label" type="text" placeholder="备注（可选）" />
        <button type="button" class="btn btn-sm btn-primary" :disabled="jimengSessionSaving || !jimengSessionInput.trim()" @click="saveJimengSession">
          {{ jimengSessionSaving ? '保存中…' : '添加 Session' }}
        </button>
        <button
          v-if="jimengSessions.length"
          type="button"
          class="btn btn-sm btn-ghost"
          :disabled="jimengSessionSaving"
          @click="clearJimengSession"
        >
          清除全部
        </button>
      </div>
    </section>

    <section class="setup-panel card jimeng-session-panel">
      <div class="setup-panel-head compact">
        <div>
          <div class="setup-kicker">通道4 · 用户分配</div>
          <div class="setup-title">指定用户即梦账号</div>
          <div class="setup-desc">
            为每位用户固定绑定一个 Session；留空则仍按「用户 + 项目」或项目指定规则分配。
            若用户关联了已指定账号的项目，<strong>项目指定优先于用户指定</strong>。
          </div>
        </div>
        <div class="jimeng-session-status">
          <span v-if="jimengUserAssignCount" class="tag tag-accent">{{ jimengUserAssignCount }} 人已指定</span>
          <button
            type="button"
            class="btn btn-sm btn-primary"
            :disabled="jimengUserAssignSaving || !jimengSessions.length"
            @click="saveJimengUserAssignments"
          >
            {{ jimengUserAssignSaving ? '保存中…' : '保存分配' }}
          </button>
        </div>
      </div>
      <div v-if="!jimengSessions.length" class="setup-desc dim">请先添加上方 Session，再为用户指定账号。</div>
      <div v-else-if="!jimengUserAssignRows.length" class="setup-desc dim">暂无用户数据，请先在「用户」页创建账号。</div>
      <div v-else class="jimeng-user-assign-table-wrap">
        <table class="data-table jimeng-user-assign-table">
          <thead>
            <tr>
              <th>用户</th>
              <th>角色</th>
              <th>指定 Session</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in jimengUserAssignRows" :key="row.user_id">
              <td>
                <div class="jimeng-user-assign-name">{{ row.display_name || row.username }}</div>
                <div class="mono dim">{{ row.username }} · #{{ row.user_id }}</div>
              </td>
              <td>
                <span class="tag" :class="row.role === 'admin' ? 'tag-accent' : ''">{{ row.role === 'admin' ? '管理员' : '用户' }}</span>
              </td>
              <td>
                <select v-model="row.session_id" class="input jimeng-user-assign-select">
                  <option value="">自动分配</option>
                  <option
                    v-for="s in jimengSessions"
                    :key="s.id"
                    :value="s.id"
                  >
                    {{ s.label || '未命名' }} · {{ s.session_id_masked }}
                  </option>
                </select>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <section class="setup-panel card jimeng-session-panel">
      <div class="setup-panel-head compact">
        <div>
          <div class="setup-kicker">通道4 · 项目分配</div>
          <div class="setup-title">指定项目即梦账号</div>
          <div class="setup-desc">
            为每个项目固定绑定一个 Session；用户在通道4 关联该项目时将优先使用此账号（高于用户指定）。
            留空则走用户指定或自动分配。
          </div>
        </div>
        <div class="jimeng-session-status">
          <span v-if="jimengDramaAssignCount" class="tag tag-accent">{{ jimengDramaAssignCount }} 项已指定</span>
          <button
            type="button"
            class="btn btn-sm btn-ghost"
            :disabled="jimengDramaAssignLoading || !jimengSessions.length"
            @click="loadJimengDramaAssignments"
          >
            {{ jimengDramaAssignLoading ? '加载中…' : '刷新列表' }}
          </button>
          <button
            type="button"
            class="btn btn-sm btn-primary"
            :disabled="jimengDramaAssignSaving || !jimengSessions.length"
            @click="saveJimengDramaAssignments"
          >
            {{ jimengDramaAssignSaving ? '保存中…' : '保存分配' }}
          </button>
        </div>
      </div>
      <div class="jimeng-drama-assign-toolbar">
        <input
          v-model="jimengDramaAssignFilter"
          class="input jimeng-drama-assign-search"
          type="search"
          placeholder="按项目名称或 ID 筛选…"
        />
        <label class="jimeng-access-toggle">
          <input v-model="jimengDramaAssignShowAll" type="checkbox" @change="loadJimengDramaAssignments" />
          显示全部项目
        </label>
        <span v-if="!jimengDramaAssignShowAll" class="dim field-hint">默认仅显示已指定账号的项目</span>
      </div>
      <div v-if="!jimengSessions.length" class="setup-desc dim">请先添加上方 Session，再为项目指定账号。</div>
      <div v-else-if="!jimengDramaAssignVisibleRows.length" class="setup-desc dim">
        {{ jimengDramaAssignShowAll ? '暂无项目' : '尚无已指定项目；勾选「显示全部项目」或刷新列表后配置。' }}
      </div>
      <div v-else class="jimeng-user-assign-table-wrap">
        <table class="data-table jimeng-user-assign-table">
          <thead>
            <tr>
              <th>项目</th>
              <th>状态</th>
              <th>指定 Session</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in jimengDramaAssignVisibleRows" :key="row.drama_id">
              <td>
                <div class="jimeng-user-assign-name">{{ row.title || `项目 #${row.drama_id}` }}</div>
                <div class="mono dim">#{{ row.drama_id }}</div>
              </td>
              <td><span class="tag">{{ dramaStatusLabel(row.status) }}</span></td>
              <td>
                <select v-model="row.session_id" class="input jimeng-user-assign-select">
                  <option value="">自动分配</option>
                  <option
                    v-for="s in jimengSessions"
                    :key="s.id"
                    :value="s.id"
                  >
                    {{ s.label || '未命名' }} · {{ s.session_id_masked }}
                  </option>
                </select>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <section class="setup-panel card jimeng-session-panel">
      <div class="setup-panel-head compact">
        <div>
          <div class="setup-kicker">通道4 · 提交控制</div>
          <div class="setup-title">团队提交成功率</div>
          <div class="setup-desc">
            用于限制非指定团队占用即梦通道。未命中下列团队规则的用户按「默认成功率」随机放行；失败时用户仅看到「上游通道繁忙，提交失败」，不会扣积分。
            管理员账号始终放行。
          </div>
        </div>
        <div class="jimeng-session-status">
          <label class="jimeng-access-toggle">
            <input v-model="jimengAccessEnabled" type="checkbox" />
            启用概率门控
          </label>
          <button
            type="button"
            class="btn btn-sm btn-primary"
            :disabled="jimengAccessSaving"
            @click="saveJimengAccessSettings"
          >
            {{ jimengAccessSaving ? '保存中…' : '保存规则' }}
          </button>
        </div>
      </div>
      <div class="jimeng-access-grid">
        <label class="field">
          <span>默认成功率（%）</span>
          <input
            v-model.number="jimengAccessDefaultRate"
            class="input"
            type="number"
            min="0"
            max="100"
            step="1"
          />
          <span class="field-hint">非下列团队成员 / 无团队用户使用此值，建议 20</span>
        </label>
      </div>
      <div class="jimeng-access-teams">
        <div class="jimeng-access-teams-head">
          <strong>团队规则</strong>
          <button type="button" class="btn btn-sm" :disabled="!jimengAccessAddTeamId" @click="addJimengAccessTeamRule">
            添加团队
          </button>
        </div>
        <div class="jimeng-access-add-row">
          <select v-model="jimengAccessAddTeamId" class="input">
            <option value="">选择团队…</option>
            <option
              v-for="t in jimengAccessAvailableTeams"
              :key="t.id"
              :value="String(t.id)"
              :disabled="jimengAccessTeams.some(r => Number(r.team_id) === Number(t.id))"
            >
              {{ t.name }} (#{{ t.id }})
            </option>
          </select>
        </div>
        <div v-if="!jimengAccessTeams.length" class="setup-desc dim">尚未配置团队规则。可添加 lingjing 等团队并设为 100%。</div>
        <div v-else class="jimeng-access-team-list">
          <div v-for="(rule, idx) in jimengAccessTeams" :key="rule.team_id" class="jimeng-session-row">
            <div class="jimeng-session-row-main">
              <span class="jimeng-session-row-label">{{ rule.team_name || `团队 #${rule.team_id}` }}</span>
              <span class="mono dim">#{{ rule.team_id }}</span>
            </div>
            <div class="jimeng-session-row-actions jimeng-access-rate-actions">
              <label class="jimeng-access-rate-field">
                成功率
                <input
                  v-model.number="rule.success_rate"
                  class="input jimeng-access-rate-input"
                  type="number"
                  min="0"
                  max="100"
                  step="1"
                />
                %
              </label>
              <button type="button" class="btn btn-sm btn-ghost" @click="jimengAccessTeams.splice(idx, 1)">移除</button>
            </div>
          </div>
        </div>
      </div>
    </section>

    <div v-if="jimengEditDialog" class="overlay" @click.self="closeJimengEditDialog">
      <form class="modal card config-modal" @submit.prevent="saveJimengEditDialog">
        <div class="config-modal-head">
          <div>
            <h2 class="modal-title">编辑即梦 Session</h2>
            <div class="modal-note">
              当前账号：{{ jimengEditForm.label || '未命名' }} · {{ jimengEditForm.session_id_masked || '—' }}
              <span v-if="jimengEditForm.has_full_cookie"> · 已绑 Cookie</span>
              <span v-else> · 仅 sessionid</span>
              <span v-if="!jimengEditForm.valid"> · <strong>当前无效，请粘贴新 Cookie</strong></span>
            </div>
          </div>
        </div>
        <label class="field">
          <span class="field-label">备注</span>
          <input v-model="jimengEditForm.label" class="input" type="text" placeholder="如：账号A" />
        </label>
        <label class="field">
          <span class="field-label">Cookie <span class="dim">（留空则不改；失效时重新登录即梦后粘贴完整 Cookie）</span></span>
          <textarea
            v-model="jimengEditForm.cookie"
            class="input jimeng-session-input"
            rows="4"
            placeholder="粘贴完整 Cookie…"
            :disabled="jimengEditForm.clear_cookie"
          />
        </label>
        <label class="field">
          <span class="field-label">sessionid <span class="dim">（无 Cookie 时可单独更新 sessionid，留空则不改）</span></span>
          <input
            v-model="jimengEditForm.session_id"
            class="input"
            type="text"
            placeholder="仅 sessionid 字符串"
            :disabled="jimengEditForm.clear_cookie"
          />
        </label>
        <label class="field field-inline">
          <input v-model="jimengEditForm.clear_cookie" type="checkbox" />
          <span class="field-label">清除已绑定的 Cookie</span>
        </label>
        <div class="modal-actions">
          <button type="button" class="btn" @click="closeJimengEditDialog">取消</button>
          <button type="submit" class="btn btn-primary" :disabled="jimengSessionSaving">
            {{ jimengSessionSaving ? '保存中…' : '保存' }}
          </button>
        </div>
      </form>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { toast } from 'vue-sonner'
import { jimengSessionAPI } from '~/composables/useApi'

const jimengSessions = ref([])
const jimengForceSessionId = ref('')
const jimengSessionInput = ref('')
const jimengSessionLabel = ref('')
const jimengSessionSaving = ref(false)
const jimengCreditsLoading = ref(false)
const checkingInId = ref('')
const checkingInAll = ref(false)

const jimengEditDialog = ref(false)
const jimengEditForm = ref({
  id: '',
  label: '',
  session_id: '',
  session_id_masked: '',
  cookie: '',
  has_full_cookie: false,
  valid: true,
  clear_cookie: false,
})
const jimengUserAssignRows = ref([])
const jimengUserAssignSaving = ref(false)
const jimengDramaAssignRows = ref([])
const jimengDramaAssignSaving = ref(false)
const jimengDramaAssignLoading = ref(false)
const jimengDramaAssignFilter = ref('')
const jimengDramaAssignShowAll = ref(false)
const jimengAccessEnabled = ref(true)
const jimengAccessDefaultRate = ref(20)
const jimengAccessTeams = ref([])
const jimengAccessAvailableTeams = ref([])
const jimengAccessAddTeamId = ref('')
const jimengAccessSaving = ref(false)

const jimengHasValidSession = computed(() => jimengSessions.value.some(item => item.valid))
const jimengSessionConfigured = computed(() => jimengSessions.value.length > 0)

const jimengSessionStatusLabel = computed(() => {
  if (jimengForceSessionId.value) return '强制全员使用中'
  if (jimengHasValidSession.value) return '有可用 Session'
  if (jimengSessionConfigured.value) return 'Session 均无效或已过期'
  return '未配置'
})

const jimengForceSessionLabel = computed(() => {
  if (!jimengForceSessionId.value) return ''
  const item = jimengSessions.value.find(s => s.id === jimengForceSessionId.value)
  if (!item) return jimengForceSessionId.value
  return item.label || item.session_id_masked || item.id
})

const jimengUserAssignCount = computed(() =>
  jimengUserAssignRows.value.filter(row => String(row.session_id || '').trim()).length,
)

const jimengDramaAssignCount = computed(() =>
  jimengDramaAssignRows.value.filter(row => String(row.session_id || '').trim()).length,
)

const jimengDramaAssignVisibleRows = computed(() => {
  const q = jimengDramaAssignFilter.value.trim().toLowerCase()
  const rows = jimengDramaAssignRows.value
  if (!q) return rows
  return rows.filter(row =>
    String(row.title || '').toLowerCase().includes(q)
    || String(row.drama_id).includes(q),
  )
})

function dramaStatusLabel(status) {
  if (status === 'archived') return '已归档'
  if (status === 'completed') return '已完成'
  if (status === 'draft') return '草稿'
  return status || '进行中'
}

function formatJimengCreditExpire(item) {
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

function jimengCreditTitle(item) {
  if (item?.total_credit == null) return ''
  const parts = []
  if (item.gift_credit != null) parts.push(`赠送 ${item.gift_credit}`)
  if (item.purchase_credit != null) parts.push(`购买 ${item.purchase_credit}`)
  if (item.vip_credit != null) parts.push(`VIP ${item.vip_credit}`)
  const expire = formatJimengCreditExpire(item)
  if (expire) parts.push(`到期 ${expire}`)
  return parts.length ? `${parts.join(' · ')}（合计 ${item.total_credit}）` : `合计 ${item.total_credit} 积分`
}

async function loadJimengSessionStatus() {
  jimengCreditsLoading.value = true
  try {
    const res = await jimengSessionAPI.list()
    jimengSessions.value = res?.items || res?.sessions || []
    jimengForceSessionId.value = res?.force_session_id || ''
    await loadJimengUserAssignments()
    await loadJimengDramaAssignments()
  } catch {
    jimengSessions.value = []
    jimengForceSessionId.value = ''
    jimengUserAssignRows.value = []
    jimengDramaAssignRows.value = []
  } finally {
    jimengCreditsLoading.value = false
  }
}

async function loadJimengUserAssignments() {
  try {
    const res = await jimengSessionAPI.userAssignments()
    jimengUserAssignRows.value = (res?.items || [])
      .filter(item => item.is_active !== false)
      .map(item => ({
        ...item,
        session_id: item.session_id || '',
      }))
  } catch {
    jimengUserAssignRows.value = []
  }
}

async function saveJimengUserAssignments() {
  jimengUserAssignSaving.value = true
  try {
    await jimengSessionAPI.saveUserAssignments(
      jimengUserAssignRows.value.map(row => ({
        user_id: row.user_id,
        session_id: row.session_id ? String(row.session_id) : null,
      })),
    )
    toast.success('用户账号分配已保存')
    await loadJimengUserAssignments()
  } catch (e) {
    toast.error(e.message)
  } finally {
    jimengUserAssignSaving.value = false
  }
}

async function loadJimengDramaAssignments() {
  jimengDramaAssignLoading.value = true
  try {
    const res = await jimengSessionAPI.dramaAssignments({
      assignedOnly: !jimengDramaAssignShowAll.value,
    })
    jimengDramaAssignRows.value = (res?.items || []).map(item => ({
      ...item,
      session_id: item.session_id || '',
    }))
  } catch {
    jimengDramaAssignRows.value = []
  } finally {
    jimengDramaAssignLoading.value = false
  }
}

async function saveJimengDramaAssignments() {
  jimengDramaAssignSaving.value = true
  try {
    await jimengSessionAPI.saveDramaAssignments(
      jimengDramaAssignRows.value.map(row => ({
        drama_id: row.drama_id,
        session_id: row.session_id ? String(row.session_id) : null,
      })),
    )
    toast.success('项目账号分配已保存')
    await loadJimengDramaAssignments()
  } catch (e) {
    toast.error(e.message)
  } finally {
    jimengDramaAssignSaving.value = false
  }
}

async function loadJimengAccessSettings() {
  try {
    const res = await jimengSessionAPI.accessSettings()
    jimengAccessEnabled.value = res?.enabled !== false
    jimengAccessDefaultRate.value = Number(res?.default_success_rate ?? 20)
    jimengAccessTeams.value = (res?.teams || []).map(item => ({
      team_id: Number(item.team_id),
      team_name: item.team_name || `团队 #${item.team_id}`,
      success_rate: Number(item.success_rate ?? 100),
    }))
    jimengAccessAvailableTeams.value = res?.available_teams || []
  } catch {
    jimengAccessTeams.value = []
    jimengAccessAvailableTeams.value = []
  }
}

function addJimengAccessTeamRule() {
  const id = Number(jimengAccessAddTeamId.value)
  if (!id) return
  if (jimengAccessTeams.value.some(item => Number(item.team_id) === id)) {
    toast.warning('该团队已在列表中')
    return
  }
  const team = jimengAccessAvailableTeams.value.find(item => Number(item.id) === id)
  jimengAccessTeams.value.push({
    team_id: id,
    team_name: team?.name || `团队 #${id}`,
    success_rate: 100,
  })
  jimengAccessAddTeamId.value = ''
}

async function saveJimengAccessSettings() {
  jimengAccessSaving.value = true
  try {
    const res = await jimengSessionAPI.saveAccessSettings({
      enabled: jimengAccessEnabled.value,
      default_success_rate: Number(jimengAccessDefaultRate.value),
      teams: jimengAccessTeams.value.map(item => ({
        team_id: Number(item.team_id),
        success_rate: Number(item.success_rate),
      })),
    })
    jimengAccessEnabled.value = res?.enabled !== false
    jimengAccessDefaultRate.value = Number(res?.default_success_rate ?? 20)
    jimengAccessTeams.value = (res?.teams || []).map(item => ({
      team_id: Number(item.team_id),
      team_name: item.team_name || `团队 #${item.team_id}`,
      success_rate: Number(item.success_rate ?? 100),
    }))
    jimengAccessAvailableTeams.value = res?.available_teams || jimengAccessAvailableTeams.value
    toast.success('通道4提交规则已保存')
  } catch (err) {
    toast.error(err?.message || '保存失败')
  } finally {
    jimengAccessSaving.value = false
  }
}

async function saveJimengSession() {
  if (!jimengSessionInput.value.trim()) return
  jimengSessionSaving.value = true
  try {
    const raw = jimengSessionInput.value.trim()
    const payload = raw.includes('=')
      ? { cookie: raw, label: jimengSessionLabel.value || undefined, set_active: true }
      : { session_id: raw, label: jimengSessionLabel.value || undefined, set_active: true }
    const res = await jimengSessionAPI.save(payload)
    jimengSessionInput.value = ''
    jimengSessionLabel.value = ''
    await loadJimengSessionStatus()
    toast.success(res?.valid ? 'Session 已添加且有效' : 'Session 已添加，但验证未通过')
  } catch (err) {
    toast.error(err?.message || '保存失败')
  } finally {
    jimengSessionSaving.value = false
  }
}

function openJimengEditDialog(item) {
  jimengEditForm.value = {
    id: item.id,
    label: item.label || '',
    session_id: '',
    session_id_masked: item.session_id_masked || '',
    cookie: '',
    has_full_cookie: !!item.has_full_cookie,
    valid: item.valid !== false,
    clear_cookie: false,
  }
  jimengEditDialog.value = true
}

function closeJimengEditDialog() {
  jimengEditDialog.value = false
}

async function saveJimengEditDialog() {
  const form = jimengEditForm.value
  if (!form.id) return
  const cookie = String(form.cookie || '').trim()
  const sessionId = String(form.session_id || '').trim()
  jimengSessionSaving.value = true
  try {
    const payload = {
      id: form.id,
      label: form.label ?? '',
      set_active: false,
    }
    if (form.clear_cookie) payload.cookie = null
    else if (cookie) payload.cookie = cookie
    else if (sessionId) payload.session_id = sessionId
    const res = await jimengSessionAPI.save(payload)
    closeJimengEditDialog()
    await loadJimengSessionStatus()
    toast.success(res?.valid ? 'Session 已更新且有效' : 'Session 已更新，但验证未通过，请检查 Cookie')
  } catch (err) {
    toast.error(err?.message || '保存失败')
  } finally {
    jimengSessionSaving.value = false
  }
}

async function validateJimengSessionItem(id) {
  jimengSessionSaving.value = true
  try {
    const res = await jimengSessionAPI.validate(id)
    await loadJimengSessionStatus()
    toast.success(res?.valid ? 'Session 有效' : 'Session 无效，请重新登录即梦并复制 Cookie')
  } catch (err) {
    toast.error(err?.message || '验证失败')
  } finally {
    jimengSessionSaving.value = false
  }
}

async function checkInJimengSession(id) {
  checkingInId.value = id
  try {
    const res = await jimengSessionAPI.checkIn(id)
    await loadJimengSessionStatus()
    const quota = res?.receive_quota
    if (res?.received) {
      toast.success(quota != null ? `签到成功，领取 ${quota} 积分` : (res?.message || '签到成功'))
    } else if (res?.already_checked_in || res?.check_in_today) {
      const time = formatCheckInTime({ check_in_at: res?.check_in_at })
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

async function checkInAllJimengSessions() {
  checkingInAll.value = true
  try {
    const res = await jimengSessionAPI.checkInAll()
    await loadJimengSessionStatus()
    const received = Number(res?.received_count || 0)
    const quota = Number(res?.total_quota || 0)
    const total = Number(res?.total || jimengSessions.value.length || 0)
    toast.success(`全部签到完成：${received}/${total} 个账号领取，共 ${quota} 积分`)
  } catch (err) {
    toast.error(err?.message || '全部签到失败')
  } finally {
    checkingInAll.value = false
  }
}

async function activateJimengSession(id) {
  jimengSessionSaving.value = true
  try {
    await jimengSessionAPI.setActive(id)
    await loadJimengSessionStatus()
    toast.success('已设为当前启用 Session')
  } catch (err) {
    toast.error(err?.message || '操作失败')
  } finally {
    jimengSessionSaving.value = false
  }
}

async function toggleJimengSessionDisabled(item) {
  const nextDisabled = !item?.disabled
  const name = item?.label || item?.session_id_masked || item?.id
  if (nextDisabled) {
    if (!confirm(`确定停用「${name}」？停用后该账号不再参与分配与强制全员，可随时再启用。`)) return
  }
  jimengSessionSaving.value = true
  try {
    await jimengSessionAPI.setDisabled(item.id, nextDisabled)
    await loadJimengSessionStatus()
    toast.success(nextDisabled ? '已停用该 Session' : '已重新启用该 Session')
  } catch (err) {
    toast.error(err?.message || '操作失败')
  } finally {
    jimengSessionSaving.value = false
  }
}

async function forceJimengSession(id) {
  const item = jimengSessions.value.find(s => s.id === id)
  const name = item?.label || item?.session_id_masked || id
  if (!confirm(`确定强制全员使用「${name}」？之后所有用户发布通道4视频都将使用此账号。`)) return
  jimengSessionSaving.value = true
  try {
    await jimengSessionAPI.setForce(id)
    await loadJimengSessionStatus()
    toast.success('已强制全员使用该 Session')
  } catch (err) {
    toast.error(err?.message || '操作失败')
  } finally {
    jimengSessionSaving.value = false
  }
}

async function clearJimengForceSession() {
  jimengSessionSaving.value = true
  try {
    await jimengSessionAPI.clearForce()
    await loadJimengSessionStatus()
    toast.success('已取消强制，恢复按用户分配')
  } catch (err) {
    toast.error(err?.message || '操作失败')
  } finally {
    jimengSessionSaving.value = false
  }
}

async function removeJimengSession(id) {
  jimengSessionSaving.value = true
  try {
    await jimengSessionAPI.remove(id)
    await loadJimengSessionStatus()
    toast.success('Session 已删除')
  } catch (err) {
    toast.error(err?.message || '删除失败')
  } finally {
    jimengSessionSaving.value = false
  }
}

async function clearJimengSession() {
  jimengSessionSaving.value = true
  try {
    await jimengSessionAPI.clear()
    jimengSessionInput.value = ''
    jimengSessionLabel.value = ''
    jimengSessions.value = []
    jimengForceSessionId.value = ''
    toast.success('已清除全部 Session')
  } catch (err) {
    toast.error(err?.message || '清除失败')
  } finally {
    jimengSessionSaving.value = false
  }
}

onMounted(() => {
  void loadJimengSessionStatus()
  void loadJimengAccessSettings()
})
</script>

<style src="~/assets/admin-channel-panel.css"></style>
