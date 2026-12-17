<template>
  <div class="settings-layout">
    <aside class="settings-nav">
      <div class="nav-group">
        <div class="nav-group-label">基础</div>
        <button v-for="t in baseTabs" :key="t.id" :class="['nav-item', { active: tab === t.id }]" @click="tab = t.id">
          <component :is="t.icon" :size="14" />
          {{ t.label }}
        </button>
      </div>
      <div v-if="isAdmin" class="nav-advanced">
        <label class="advanced-toggle">
          <span>Agent 高级配置</span>
          <input type="checkbox" v-model="showAdvanced" />
          <span class="advanced-slider"></span>
        </label>
        <p class="advanced-note">仅展开 Agent 配置与 Skills。工作台功能和分镜字段保持默认可见。</p>
      </div>
      <div v-if="showAdvanced && isAdmin" class="nav-group">
        <div class="nav-group-label">高级</div>
        <button v-for="t in advancedTabs" :key="t.id" :class="['nav-item', { active: tab === t.id }]" @click="tab = t.id">
          <component :is="t.icon" :size="14" />
          {{ t.label }}
        </button>
      </div>
    </aside>

    <div class="settings-content">
      <!-- ===== AI 服务配置 ===== -->
      <div v-if="tab === 'ai' && isAdmin" class="settings-scroll">
        <div class="settings-head">
          <div class="settings-brand">
            <div class="settings-brand-mark">
              <img v-if="showBrandImage" :src="brandLogo" alt="影光工场" class="settings-brand-logo" @error="showBrandImage = false" />
              <span v-else class="settings-brand-fallback">红</span>
            </div>
            <div class="settings-brand-copy">
              <div class="settings-brand-kicker">Yingguang Studio</div>
              <div class="settings-brand-name">影光工场</div>
            </div>
          </div>
          <h2 class="settings-title">AI 服务配置</h2>
          <p class="settings-desc">先用推荐模板快速落配置，再按服务类型微调。工作台创建集时会锁定所选图片、视频和音频能力。</p>
        </div>
        <section class="setup-panel card">
          <div class="setup-panel-head">
            <div>
              <div class="setup-kicker">Quick Setup</div>
              <div class="setup-title">影光工场推荐配置</div>
              <div class="setup-desc">一键写入文本、图片、视频、音频四类推荐配置，适合作为开箱默认方案。</div>
            </div>
            <button class="btn btn-primary" @click="presetDialog = true">
              <Sparkles :size="14" /> 影光工场一键配置
            </button>
          </div>
          <div class="preset-grid">
            <article v-for="preset in huobaoPresetCards" :key="`${preset.serviceType}-${preset.model}`" class="preset-card">
              <div class="preset-card-top">
                <span class="preset-service">{{ preset.label }}</span>
                <span class="tag tag-accent">{{ preset.provider }}</span>
              </div>
              <div class="preset-model mono">{{ preset.model }}</div>
              <div class="preset-base mono">{{ preset.baseUrl }}</div>
            </article>
          </div>
        </section>
        <section class="setup-panel card">
          <div class="setup-panel-head compact">
            <div>
              <div class="setup-title">快捷模板</div>
              <div class="setup-desc">选择服务类型后，直接用模板填充推荐的 `provider / base URL / model`。</div>
            </div>
          </div>
          <div class="template-row">
            <button
              v-for="st in serviceTypes"
              :key="st.type"
              class="template-type-chip"
              @click="startAddCfg(st.type)"
            >
              {{ st.label }}
            </button>
          </div>
        </section>
        <section class="setup-panel card jimeng-session-panel">
          <div class="setup-panel-head compact">
            <div>
              <div class="setup-kicker">通道1</div>
              <div class="setup-title">橙盟上游余额</div>
              <div class="setup-desc">
                读取橙盟 <code>/api/user/balance</code>；明细为上游任务列表中的实际扣费（元）。
              </div>
            </div>
            <div class="jimeng-session-status">
              <span v-if="chengmengBalanceAccounts.length" class="mono dim">{{ chengmengBalanceAccounts.length }} 个账号</span>
              <button
                type="button"
                class="btn btn-sm btn-ghost"
                :disabled="chengmengBalanceLoading"
                @click="loadChengmengBalance"
              >
                {{ chengmengBalanceLoading ? '刷新中…' : '刷新余额' }}
              </button>
            </div>
          </div>
          <p v-if="chengmengBalanceError" class="aistarslab-remote-error">{{ chengmengBalanceError }}</p>
          <p v-else-if="chengmengBalanceLoading" class="dim setup-desc">正在拉取橙盟余额与任务明细…</p>
          <div v-if="chengmengBalanceAccounts.length" class="jimeng-session-list">
            <div
              v-for="item in chengmengBalanceAccounts"
              :key="item.config_id"
              class="jimeng-session-row"
              :class="{ active: item.is_active }"
            >
              <div class="jimeng-session-row-main">
                <span class="jimeng-session-row-label">{{ item.name || `配置 #${item.config_id}` }}</span>
                <span v-if="item.is_active" class="tag">当前启用</span>
                <span
                  v-if="item.balance"
                  class="tag tag-success jimeng-credit-tag"
                  :title="`累计充值 ${item.balance.total_recharge} · 累计消耗 ${item.balance.total_spent} · 冻结 ${item.balance.frozen_balance}`"
                >
                  可用 {{ formatUpstreamMoney(item.balance.available_balance) }} 元
                </span>
                <span v-else-if="item.error" class="tag">{{ item.error }}</span>
                <span v-else class="dim mono jimeng-credit-tag">余额 —</span>
              </div>
            </div>
          </div>
          <p v-else-if="!chengmengBalanceLoading" class="dim setup-desc">暂无橙盟视频配置</p>
          <div v-if="chengmengBalanceTasks.length" class="upstream-task-panel">
            <div class="upstream-task-head">上游任务扣费明细</div>
            <p class="dim setup-desc">
              「变动后余额」由当前可用余额按明细从新到旧回推；期间若有充值/其他消费，更早条目可能偏离。
            </p>
            <table class="user-table upstream-task-table">
              <thead>
                <tr>
                  <th>时间</th>
                  <th>任务</th>
                  <th>模型</th>
                  <th>状态</th>
                  <th>实扣</th>
                  <th>变动后余额</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="task in chengmengBalanceTasks" :key="task.task_id">
                  <td class="mono dim">{{ formatUpstreamTime(task.created_at) }}</td>
                  <td>
                    <div class="mono">{{ shortTaskId(task.task_id) }}</div>
                    <div v-if="task.prompt_head" class="dim upstream-task-prompt">{{ task.prompt_head }}</div>
                  </td>
                  <td class="mono">{{ task.model || '—' }}</td>
                  <td>{{ task.status || '—' }}</td>
                  <td class="mono">{{ formatUpstreamDelta(task.balance_delta, task.cost_unit || '元') }}</td>
                  <td class="mono">{{ formatUpstreamBalanceAfter(task, '元') }}</td>
                </tr>
              </tbody>
            </table>
            <p v-if="chengmengBalanceTasksTotal > chengmengBalanceTasks.length" class="dim setup-desc">
              显示最近 {{ chengmengBalanceTasks.length }} 条 / 上游共 {{ chengmengBalanceTasksTotal }} 条
            </p>
          </div>
          <p v-else-if="chengmengBalanceTasksError" class="aistarslab-remote-error">{{ chengmengBalanceTasksError }}</p>
        </section>
        <section class="setup-panel card">
          <p class="dim setup-desc" style="margin: 0;">
            通道2（火山方舟）、通道5（小云雀）、通道8（橙星梦工厂）、通道10（星火社区）与通道11（BlobDraw）的 Key / Session、任务明细已单独放到左侧菜单
            <strong>通道2</strong>、<strong>通道5</strong>、<strong>通道8</strong>、<strong>通道10</strong>、<strong>通道11</strong>。
          </p>
        </section>
        <section class="setup-panel card jimeng-session-panel">
          <div class="setup-panel-head compact">
            <div>
              <div class="setup-kicker">通道3</div>
              <div class="setup-title">Seedance VIP 上游余额</div>
              <div class="setup-desc">
                读取 aistarslab <code>/openapi/account/credits</code>；明细按本站近期任务回查上游
                <code>costCredits</code>（上游未开放任务列表接口）。
              </div>
            </div>
            <div class="jimeng-session-status">
              <span v-if="aistarslabBalanceAccounts.length" class="mono dim">{{ aistarslabBalanceAccounts.length }} 个账号</span>
              <button
                type="button"
                class="btn btn-sm btn-ghost"
                :disabled="aistarslabBalanceLoading"
                @click="loadAistarslabBalance"
              >
                {{ aistarslabBalanceLoading ? '刷新中…' : '刷新余额' }}
              </button>
            </div>
          </div>
          <p v-if="aistarslabBalanceError" class="aistarslab-remote-error">{{ aistarslabBalanceError }}</p>
          <p v-else-if="aistarslabBalanceLoading" class="dim setup-desc">正在拉取 Seedance VIP 余额与任务明细…</p>
          <div v-if="aistarslabBalanceAccounts.length" class="jimeng-session-list">
            <div
              v-for="item in aistarslabBalanceAccounts"
              :key="item.config_id"
              class="jimeng-session-row"
              :class="{ active: item.is_active }"
            >
              <div class="jimeng-session-row-main">
                <span class="jimeng-session-row-label">{{ item.name || `配置 #${item.config_id}` }}</span>
                <span v-if="item.is_active" class="tag">当前启用</span>
                <span
                  v-if="item.balance"
                  class="tag tag-success jimeng-credit-tag"
                >
                  剩余 {{ item.balance.credits }} 积分
                </span>
                <span v-else-if="item.error" class="tag">{{ item.error }}</span>
                <span v-else class="dim mono jimeng-credit-tag">余额 —</span>
              </div>
            </div>
          </div>
          <p v-else-if="!aistarslabBalanceLoading" class="dim setup-desc">暂无通道3视频配置</p>
          <div v-if="aistarslabBalanceTasks.length" class="upstream-task-panel">
            <div class="upstream-task-head">上游任务扣费明细</div>
            <p class="dim setup-desc">
              失败任务上游仍返回标价 <code>costCredits</code>；实扣列按状态展示。变动后余额由当前积分从新到旧回推——若相邻条目实扣与余额差对不上，可能是上游扣费异常。
            </p>
            <table class="user-table upstream-task-table">
              <thead>
                <tr>
                  <th>时间</th>
                  <th>任务</th>
                  <th>线路/模型</th>
                  <th>状态</th>
                  <th>实扣</th>
                  <th>变动后余额</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="task in aistarslabBalanceTasks" :key="`${task.local_id || ''}-${task.task_id}`">
                  <td class="mono dim">{{ formatUpstreamTime(task.created_at) }}</td>
                  <td>
                    <div class="mono">{{ shortTaskId(task.task_id) }}</div>
                    <div v-if="task.prompt_head" class="dim upstream-task-prompt">{{ task.prompt_head }}</div>
                    <div v-if="task.error_message" class="aistarslab-remote-error">{{ task.error_message }}</div>
                  </td>
                  <td class="mono">线路{{ task.channel || '—' }} · {{ task.model || '—' }}</td>
                  <td>{{ task.status || '—' }}</td>
                  <td class="mono" :title="task.cost_note || ''">{{ formatAistarslabTaskCost(task) }}</td>
                  <td class="mono">{{ formatUpstreamBalanceAfter(task, '积分') }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p v-else-if="aistarslabBalanceTasksError" class="aistarslab-remote-error">{{ aistarslabBalanceTasksError }}</p>
        </section>
        <section class="setup-panel card jimeng-session-panel">
          <div class="setup-panel-head compact">
            <div>
              <div class="setup-kicker">通道6</div>
              <div class="setup-title">AIGC Seedance 上游余额</div>
              <div class="setup-desc">
                上游无独立余额接口；读取任务状态中的 <code>remaining_credits</code>；
                明细按本站近期任务回查 <code>used_credits</code>。
              </div>
            </div>
            <div class="jimeng-session-status">
              <span v-if="aigcccBalanceAccounts.length" class="mono dim">{{ aigcccBalanceAccounts.length }} 个账号</span>
              <button
                type="button"
                class="btn btn-sm btn-ghost"
                :disabled="aigcccBalanceLoading"
                @click="loadAigcccBalance"
              >
                {{ aigcccBalanceLoading ? '刷新中…' : '刷新余额' }}
              </button>
            </div>
          </div>
          <p v-if="aigcccBalanceError" class="aistarslab-remote-error">{{ aigcccBalanceError }}</p>
          <p v-else-if="aigcccBalanceLoading" class="dim setup-desc">正在拉取 AIGC 余额与任务明细…</p>
          <div v-if="aigcccBalanceAccounts.length" class="jimeng-session-list">
            <div
              v-for="item in aigcccBalanceAccounts"
              :key="item.config_id"
              class="jimeng-session-row"
              :class="{ active: item.is_active }"
            >
              <div class="jimeng-session-row-main">
                <span class="jimeng-session-row-label">{{ item.name || `配置 #${item.config_id}` }}</span>
                <span v-if="item.is_active" class="tag">当前启用</span>
                <span
                  v-if="item.balance"
                  class="tag tag-success jimeng-credit-tag"
                  :title="item.via_task_id ? `经由任务 ${item.via_task_id}` : ''"
                >
                  剩余 {{ item.balance.credits }} 积分
                </span>
                <span v-else-if="item.error" class="tag">{{ item.error }}</span>
                <span v-else class="dim mono jimeng-credit-tag">余额 —</span>
              </div>
            </div>
          </div>
          <p v-else-if="!aigcccBalanceLoading" class="dim setup-desc">暂无通道6视频配置</p>
          <div v-if="aigcccBalanceTasks.length" class="upstream-task-panel">
            <div class="upstream-task-head">上游任务扣费明细</div>
            <p class="dim setup-desc">
              实扣取上游 <code>used_credits</code>；生成中可能尚未返回。变动后余额由当前积分从新到旧回推。
            </p>
            <table class="user-table upstream-task-table">
              <thead>
                <tr>
                  <th>时间</th>
                  <th>任务</th>
                  <th>模型</th>
                  <th>状态</th>
                  <th>实扣</th>
                  <th>变动后余额</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="task in aigcccBalanceTasks" :key="`${task.local_id || ''}-${task.task_id}`">
                  <td class="mono dim">{{ formatUpstreamTime(task.created_at) }}</td>
                  <td>
                    <div class="mono">{{ shortTaskId(task.task_id) }}</div>
                    <div v-if="task.prompt_head" class="dim upstream-task-prompt">{{ task.prompt_head }}</div>
                    <div v-if="task.error_message" class="aistarslab-remote-error">{{ task.error_message }}</div>
                  </td>
                  <td class="mono">{{ task.model || '—' }}</td>
                  <td>{{ task.status || '—' }}</td>
                  <td class="mono" :title="task.cost_note || ''">{{ formatAigcccTaskCost(task) }}</td>
                  <td class="mono">{{ formatUpstreamBalanceAfter(task, '积分') }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p v-else-if="aigcccBalanceTasksError" class="aistarslab-remote-error">{{ aigcccBalanceTasksError }}</p>
        </section>
        <section class="setup-panel card">
          <p class="dim setup-desc" style="margin: 0;">
            S通道4（即梦）Session、分配与提交控制已移至左侧菜单 <strong>通道4</strong>。
          </p>
        </section>
        <section class="setup-panel card">
          <p class="dim setup-desc" style="margin: 0;">
            S通道5（小云雀）Access Key、积分与任务明细已移至左侧菜单 <strong>通道5</strong>。
          </p>
        </section>
        <section class="setup-panel card jimeng-session-panel">
          <div class="setup-panel-head compact">
            <div>
              <div class="setup-kicker">S通道7</div>
              <div class="setup-title">扣子 Cookie / PAT</div>
              <div class="setup-desc">
                Cookie 或 Personal Access Token 二选一即可（可同时配置）。用于调用扣子 Ark 兼容 Seedance 2.0。仅管理员配置。
                <a href="https://www.coze.cn" target="_blank" rel="noopener">打开扣子</a>
              </div>
              <div class="setup-desc jimeng-cookie-hint">
                Cookie：登录 www.coze.cn → F12 → Network → 刷新 → 选中请求 → Headers → Cookie → 粘贴。<br />
                PAT：扣子开放平台 → 个人访问令牌 → 创建后粘贴。可选自定义 API Base（默认 https://api.coze.cn）。
              </div>
            </div>
            <div class="jimeng-session-status">
              <span class="tag" :class="cozeHasValidSession ? 'tag-accent' : ''">{{ cozeSessionStatusLabel }}</span>
              <span v-if="cozeSessions.length" class="mono dim">{{ cozeSessions.length }} 个 Session</span>
              <button
                v-if="cozeSessions.length"
                type="button"
                class="btn btn-sm btn-ghost"
                :disabled="cozeSessionSaving"
                @click="loadCozeSessionStatus"
              >
                刷新
              </button>
            </div>
          </div>
          <div v-if="cozeSessions.length" class="jimeng-session-list">
            <div
              v-for="item in cozeSessions"
              :key="item.id"
              class="jimeng-session-row"
              :class="{ active: item.is_active }"
            >
              <div class="jimeng-session-row-main">
                <span class="jimeng-session-row-label">{{ item.label || '未命名' }}</span>
                <span v-if="item.api_key_masked" class="mono dim">PAT {{ item.api_key_masked }}</span>
                <span v-else-if="item.cookie_masked" class="mono dim">Cookie {{ item.cookie_masked }}</span>
                <span class="tag" :class="item.valid ? 'tag-accent' : ''">{{ item.valid ? '有效' : '无效' }}</span>
                <span v-if="item.is_active" class="tag">当前启用</span>
              </div>
              <div class="jimeng-session-row-actions">
                <button
                  v-if="!item.is_active"
                  type="button"
                  class="btn btn-sm"
                  :disabled="cozeSessionSaving"
                  @click="activateCozeSession(item.id)"
                >
                  设为当前
                </button>
                <button
                  type="button"
                  class="btn btn-sm"
                  :disabled="cozeSessionSaving"
                  @click="validateCozeSessionItem(item.id)"
                >
                  验证
                </button>
                <button
                  type="button"
                  class="btn btn-sm btn-ghost"
                  :disabled="cozeSessionSaving"
                  @click="removeCozeSession(item.id)"
                >
                  删除
                </button>
              </div>
            </div>
          </div>
          <div v-else class="setup-desc dim" style="margin-top: 12px;">尚未保存任何扣子 Session</div>
          <textarea
            v-model="cozeSessionCookieInput"
            class="jimeng-session-input"
            rows="2"
            placeholder="粘贴 Cookie（可选，与 PAT 至少填一项）…"
          />
          <textarea
            v-model="cozeSessionApiKeyInput"
            class="jimeng-session-input"
            rows="2"
            placeholder="粘贴 Personal Access Token / PAT（可选）…"
          />
          <input
            v-model="cozeSessionBaseUrlInput"
            class="jimeng-session-label"
            type="text"
            placeholder="API Base（可选，默认 https://api.coze.cn）"
            style="width: 100%; margin-top: 8px;"
          />
          <div class="jimeng-session-actions">
            <input v-model="cozeSessionLabel" class="jimeng-session-label" type="text" placeholder="备注（可选）" />
            <button
              type="button"
              class="btn btn-sm btn-primary"
              :disabled="cozeSessionSaving || (!cozeSessionCookieInput.trim() && !cozeSessionApiKeyInput.trim())"
              @click="saveCozeSession"
            >
              {{ cozeSessionSaving ? '保存中…' : '添加 Session' }}
            </button>
            <button
              v-if="cozeSessions.length"
              type="button"
              class="btn btn-sm btn-ghost"
              :disabled="cozeSessionSaving"
              @click="clearCozeSession"
            >
              清除全部
            </button>
          </div>
        </section>
        <section class="setup-panel card jimeng-session-panel">
          <div class="setup-panel-head compact">
            <div>
              <div class="setup-kicker">S通道9</div>
              <div class="setup-title">星月梦 Token</div>
              <div class="setup-desc">
                打开
                <a href="https://xingyuemeng.com" target="_blank" rel="noopener">星月梦</a>
                视频页 → F12 → Application → Local Storage → <code>xymai_token</code> 粘贴到下方。
                可选填写 team_id / project_id / episode_id（与 Network 请求头或 URL 一致）。仅管理员配置。
              </div>
            </div>
            <div class="jimeng-session-status">
              <span class="tag" :class="xingyuemengHasValidSession ? 'tag-accent' : ''">{{ xingyuemengSessionStatusLabel }}</span>
              <span v-if="xingyuemengSessions.length" class="mono dim">{{ xingyuemengSessions.length }} 个 Session</span>
              <button
                v-if="xingyuemengSessions.length"
                type="button"
                class="btn btn-sm btn-ghost"
                :disabled="xingyuemengSessionSaving"
                @click="loadXingyuemengSessionStatus"
              >
                刷新
              </button>
            </div>
          </div>
          <div v-if="xingyuemengSessions.length" class="jimeng-session-list">
            <div
              v-for="item in xingyuemengSessions"
              :key="item.id"
              class="jimeng-session-row"
              :class="{ active: item.is_active }"
            >
              <div class="jimeng-session-row-main">
                <span class="jimeng-session-row-label">{{ item.label || '未命名' }}</span>
                <span v-if="item.token_masked" class="mono dim">Token {{ item.token_masked }}</span>
                <span v-if="item.team_id != null && item.team_id !== ''" class="mono dim">Team {{ item.team_id }}</span>
                <span v-if="item.project_id" class="mono dim">项目 {{ item.project_id }}</span>
                <span v-if="item.episode_id" class="mono dim">分集 {{ item.episode_id }}</span>
                <span class="tag" :class="item.valid ? 'tag-accent' : ''">{{ item.valid ? '有效' : '无效' }}</span>
                <span v-if="item.is_active" class="tag">当前启用</span>
              </div>
              <div class="jimeng-session-row-actions">
                <button
                  v-if="!item.is_active"
                  type="button"
                  class="btn btn-sm"
                  :disabled="xingyuemengSessionSaving"
                  @click="activateXingyuemengSession(item.id)"
                >
                  设为当前
                </button>
                <button
                  type="button"
                  class="btn btn-sm"
                  :disabled="xingyuemengSessionSaving"
                  @click="validateXingyuemengSessionItem(item.id)"
                >
                  验证
                </button>
                <button
                  type="button"
                  class="btn btn-sm btn-ghost"
                  :disabled="xingyuemengSessionSaving"
                  @click="removeXingyuemengSession(item.id)"
                >
                  删除
                </button>
              </div>
            </div>
          </div>
          <div v-else class="setup-desc dim" style="margin-top: 12px;">尚未保存任何星月梦 Session</div>
          <textarea
            v-model="xingyuemengSessionTokenInput"
            class="jimeng-session-input"
            rows="2"
            placeholder="粘贴 xymai_token（可带 Bearer 前缀）…"
          />
          <input
            v-model="xingyuemengSessionTeamIdInput"
            class="jimeng-session-label"
            type="text"
            placeholder="team_id（可选，默认 0）"
            style="width: 100%; margin-top: 8px;"
          />
          <input
            v-model="xingyuemengSessionProjectIdInput"
            class="jimeng-session-label"
            type="text"
            placeholder="project_id（可选）"
            style="width: 100%; margin-top: 8px;"
          />
          <input
            v-model="xingyuemengSessionEpisodeIdInput"
            class="jimeng-session-label"
            type="text"
            placeholder="episode_id（可选）"
            style="width: 100%; margin-top: 8px;"
          />
          <div class="jimeng-session-actions">
            <input v-model="xingyuemengSessionLabel" class="jimeng-session-label" type="text" placeholder="备注（可选）" />
            <button
              type="button"
              class="btn btn-sm btn-primary"
              :disabled="xingyuemengSessionSaving || !xingyuemengSessionTokenInput.trim()"
              @click="saveXingyuemengSession"
            >
              {{ xingyuemengSessionSaving ? '保存中…' : '添加 Session' }}
            </button>
            <button
              v-if="xingyuemengSessions.length"
              type="button"
              class="btn btn-sm btn-ghost"
              :disabled="xingyuemengSessionSaving"
              @click="clearXingyuemengSession"
            >
              清除全部
            </button>
          </div>
        </section>
        <section class="setup-panel card jimeng-session-panel">
          <div class="setup-panel-head compact">
            <div>
              <div class="setup-kicker">培训</div>
              <div class="setup-title">豆包培训 Session</div>
              <div class="setup-desc">
                doubao.com Cookie 鉴权，用于内部培训练手（官网 Seedance 2.0 Fast / Mini，默认 Mini）。每账号每日 {{ doubaoTrainingDailyQuota }} 次，生成后自动叠加培训标识。
                若提示风控验证，请先在浏览器打开豆包完成验证再重新复制 Cookie。
                <a href="https://www.doubao.com/chat/create-video" target="_blank" rel="noopener">打开豆包</a>
              </div>
              <div class="setup-desc jimeng-cookie-hint">
                复制方法：F12 → <strong>Network（网络）</strong> → 在豆包页刷新 → 选中 <code>www.doubao.com</code> 请求
                → Headers → Request Headers → <code>Cookie:</code> → Copy value，粘贴到下方。
                可添加多个账号，系统自动轮换有剩余额度的 Session。
              </div>
            </div>
            <div class="jimeng-session-status">
              <span class="tag" :class="doubaoTrainingHasValidSession ? 'tag-accent' : ''">{{ doubaoTrainingSessionStatusLabel }}</span>
              <span v-if="doubaoTrainingSessions.length" class="mono dim">{{ doubaoTrainingSessions.length }} 个 Session</span>
            </div>
          </div>
          <div v-if="doubaoTrainingSessions.length" class="jimeng-session-list">
            <div
              v-for="item in doubaoTrainingSessions"
              :key="item.id"
              class="jimeng-session-row"
              :class="{ active: item.is_active }"
            >
              <div class="jimeng-session-row-main">
                <span class="jimeng-session-row-label">{{ item.label || '未命名' }}</span>
                <span class="mono dim">{{ item.session_id_masked }}</span>
                <span class="tag">{{ item.quota?.remaining_today ?? '?' }}/{{ item.quota?.daily_quota ?? doubaoTrainingDailyQuota }} 次</span>
                <span class="tag" :class="item.valid ? 'tag-accent' : ''">{{ item.valid ? '有效' : '无效' }}</span>
                <span v-if="item.is_active" class="tag">当前启用</span>
              </div>
              <div class="jimeng-session-row-actions">
                <button
                  v-if="!item.is_active"
                  type="button"
                  class="btn btn-sm"
                  :disabled="doubaoTrainingSessionSaving"
                  @click="activateDoubaoTrainingSession(item.id)"
                >
                  设为当前
                </button>
                <button
                  type="button"
                  class="btn btn-sm"
                  :disabled="doubaoTrainingSessionSaving"
                  @click="validateDoubaoTrainingSessionItem(item.id)"
                >
                  验证
                </button>
                <button
                  type="button"
                  class="btn btn-sm btn-ghost"
                  :disabled="doubaoTrainingSessionSaving"
                  @click="removeDoubaoTrainingSession(item.id)"
                >
                  删除
                </button>
              </div>
            </div>
          </div>
          <div v-else class="setup-desc dim" style="margin-top: 12px;">尚未保存任何 Session</div>
          <textarea
            v-model="doubaoTrainingSessionInput"
            class="jimeng-session-input"
            rows="3"
            placeholder="粘贴 Cookie 或 sessionid，保存为新 Session…"
          />
          <div class="jimeng-session-actions">
            <input v-model="doubaoTrainingSessionLabel" class="jimeng-session-label" type="text" placeholder="备注（可选，如：培训账号1）" />
            <button type="button" class="btn btn-sm btn-primary" :disabled="doubaoTrainingSessionSaving || !doubaoTrainingSessionInput.trim()" @click="saveDoubaoTrainingSession">
              {{ doubaoTrainingSessionSaving ? '保存中…' : '添加 Session' }}
            </button>
            <button
              v-if="doubaoTrainingSessions.length"
              type="button"
              class="btn btn-sm btn-ghost"
              :disabled="doubaoTrainingSessionSaving"
              @click="clearDoubaoTrainingSession"
            >
              清除全部
            </button>
          </div>
        </section>
        <section class="setup-panel card jimeng-session-panel">
          <div class="setup-panel-head compact">
            <div>
              <div class="setup-kicker">AI 配音</div>
              <div class="setup-title">IndexTTS2 API</div>
              <div class="setup-desc">
                用于「AI 配音」页面与解说旁白合成。填写 Gradio 根地址（如 x-gpu 容器 URL）或完整 REST API 地址。
              </div>
              <div class="setup-desc jimeng-cookie-hint">
                Gradio 示例：<code>https://xxx.container.x-gpu.com/</code>（末尾斜杠可有可无）。
                保存后优先于服务器环境变量 <code>INDEXTTS2_API_URL</code>。
              </div>
            </div>
            <div class="jimeng-session-status">
              <span class="tag" :class="ttsConfigConfigured ? 'tag-accent' : ''">{{ ttsConfigStatusLabel }}</span>
              <span v-if="ttsConfigSource === 'env'" class="mono dim">当前来自环境变量</span>
            </div>
          </div>
          <div class="tts-config-fields">
            <label class="tts-config-label">
              API 地址
              <input v-model="ttsConfigForm.base_url" class="input" type="url" placeholder="https://xxx.container.x-gpu.com/" />
            </label>
            <label class="tts-config-label">
              API Key（可选）
              <input v-model="ttsConfigForm.api_key" class="input" type="password" placeholder="无则留空" autocomplete="new-password" />
            </label>
            <label class="tts-config-label">
              默认音色
              <input v-model="ttsConfigForm.default_voice" class="input" placeholder="voice_01" />
            </label>
          </div>
          <div v-if="ttsConfigTestResult" class="tts-config-test-result" :class="{ ok: ttsConfigTestResult.reachable }">
            {{ ttsConfigTestResult.message }}
            <span v-if="ttsConfigTestResult.status" class="mono dim">HTTP {{ ttsConfigTestResult.status }}</span>
          </div>
          <div class="jimeng-session-actions">
            <button type="button" class="btn btn-sm btn-primary" :disabled="ttsConfigSaving || !ttsConfigForm.base_url.trim()" @click="saveTtsConfig">
              {{ ttsConfigSaving ? '保存中…' : '保存配置' }}
            </button>
            <button type="button" class="btn btn-sm" :disabled="ttsConfigTesting || !ttsConfigForm.base_url.trim()" @click="testTtsConfig">
              {{ ttsConfigTesting ? '测试中…' : '测试连通' }}
            </button>
            <label class="tts-config-active-toggle">
              <input v-model="ttsConfigForm.is_active" type="checkbox" />
              启用此配置
            </label>
          </div>
        </section>
        <section class="setup-panel card jimeng-session-panel">
          <div class="setup-panel-head compact">
            <div>
              <div class="setup-kicker">AI 配音 · 云端</div>
              <div class="setup-title">RunningHub IndexTTS2</div>
              <div class="setup-desc">
                用于「全部工具 → AI 配音」页面。对接
                <a
                  href="https://www.runninghub.cn/call-api/api-detail/2012710824451772417?apiType=5"
                  target="_blank"
                  rel="noopener"
                >RunningHub 工作流 API</a>
                （情感向量控制）。
              </div>
              <div class="setup-desc jimeng-cookie-hint">
                1) 保存 API Key → 2) 点「同步节点参数」。若仍失败：打开
                <a
                  href="https://www.runninghub.cn/call-api/api-detail/2012710824451772417?apiType=5"
                  target="_blank"
                  rel="noopener"
                >API 文档 Playground</a>
                ，复制请求体里的 <code>nodeInfoList</code>（或整段 curl），粘贴到下方模板后再点同步。
              </div>
            </div>
            <div class="jimeng-session-status">
              <span class="tag" :class="rhTtsConfigConfigured ? 'tag-accent' : ''">{{ rhTtsConfigStatusLabel }}</span>
              <span v-if="rhTtsConfigSource === 'env'" class="mono dim">当前来自环境变量</span>
              <span v-if="rhTtsHasBindings" class="tag tag-accent">节点已映射</span>
            </div>
          </div>
          <div class="tts-config-fields">
            <label class="tts-config-label">
              API Key
              <input
                v-model="rhTtsConfigForm.api_key"
                class="input"
                type="password"
                :placeholder="rhTtsHasApiKey ? `已保存 ${rhTtsApiKeyMasked || '••••'}，留空则不修改` : 'RunningHub 32 位 API Key'"
                autocomplete="new-password"
              />
            </label>
            <label class="tts-config-label">
              API Base
              <input v-model="rhTtsConfigForm.api_base" class="input" type="url" placeholder="https://www.runninghub.cn" />
            </label>
            <label class="tts-config-label">
              Workflow ID
              <input v-model="rhTtsConfigForm.workflow_id" class="input" placeholder="2012710824451772417" />
            </label>
            <label class="tts-config-label">
              Webapp ID（同步节点用）
              <input v-model="rhTtsConfigForm.webapp_id" class="input" placeholder="2012809189353070594" />
            </label>
            <label class="tts-config-label">
              调用模式
              <select v-model="rhTtsConfigForm.api_mode" class="input">
                <option value="openapi_v2">OpenAPI v2 工作流</option>
                <option value="ai_app">AI 应用 API（备用）</option>
              </select>
            </label>
          </div>
          <label class="tts-config-label" style="display:block;margin-top:10px">
            nodeInfoList 模板（可粘贴 JSON 数组 / 整段请求体 / curl）
            <textarea
              v-model="rhTtsNodeTemplateText"
              class="textarea"
              rows="6"
              placeholder='[{"nodeId":"1","fieldName":"audio","fieldValue":""},{"nodeId":"6","fieldName":"text","fieldValue":""},{"nodeId":"6","fieldName":"emo_vector","fieldValue":"[0, 0, 0, 0, 0, 0, 0, 0]"}]'
            />
          </label>
          <div v-if="rhTtsConfigTestResult" class="tts-config-test-result" :class="{ ok: rhTtsConfigTestResult.ok || rhTtsConfigTestResult.reachable }">
            {{ rhTtsConfigTestResult.message }}
          </div>
          <div class="jimeng-session-actions">
            <button type="button" class="btn btn-sm btn-primary" :disabled="rhTtsConfigSaving || (!rhTtsConfigForm.api_key.trim() && !rhTtsHasApiKey)" @click="saveRhTtsConfig">
              {{ rhTtsConfigSaving ? '保存中…' : '保存配置' }}
            </button>
            <button type="button" class="btn btn-sm" :disabled="rhTtsConfigTesting" @click="testRhTtsConfig">
              {{ rhTtsConfigTesting ? '测试中…' : '测试连通' }}
            </button>
            <button type="button" class="btn btn-sm" :disabled="rhTtsConfigSyncing" @click="syncRhTtsConfig">
              {{ rhTtsConfigSyncing ? '同步中…' : '同步节点参数' }}
            </button>
            <label class="tts-config-active-toggle">
              <input v-model="rhTtsConfigForm.is_active" type="checkbox" />
              启用此配置
            </label>
          </div>
        </section>
        <section class="setup-panel card jimeng-session-panel">
          <div class="setup-panel-head compact">
            <div>
              <div class="setup-kicker">全部工具</div>
              <div class="setup-title">去字幕 API（本机 VSR）</div>
              <div class="setup-desc">
                本机 GPU 运行
                <a href="https://github.com/foryou666/video-subtitle-remover" target="_blank" rel="noopener">video-subtitle-remover</a>
                + <code>tools/vsr-api</code>，线上服务器通过隧道访问。
              </div>
              <div class="setup-desc jimeng-cookie-hint">
                本机启动：<code>cd tools/vsr-api; .\setup.ps1; .\start.ps1</code>。
                用 cpolar/ngrok 暴露 <code>:7861</code>，此处填隧道根地址（无末尾斜杠）。
              </div>
            </div>
            <div class="jimeng-session-status">
              <span class="tag" :class="vsrConfigConfigured ? 'tag-accent' : ''">{{ vsrConfigStatusLabel }}</span>
              <span v-if="vsrConfigSource === 'env'" class="mono dim">当前来自环境变量</span>
            </div>
          </div>
          <div class="tts-config-fields">
            <label class="tts-config-label">
              API 地址
              <input v-model="vsrConfigForm.base_url" class="input" type="url" placeholder="https://xxx.cpolar.cn" />
            </label>
            <label class="tts-config-label">
              API Key
              <input v-model="vsrConfigForm.api_key" class="input" type="password" placeholder="与 VSR_API_KEY 一致" autocomplete="new-password" />
            </label>
          </div>
          <div v-if="vsrConfigTestResult" class="tts-config-test-result" :class="{ ok: vsrConfigTestResult.reachable }">
            {{ vsrConfigTestResult.message }}
            <span v-if="vsrConfigTestResult.vsr_ready != null" class="mono dim">VSR {{ vsrConfigTestResult.vsr_ready ? '就绪' : '未安装' }}</span>
          </div>
          <div class="jimeng-session-actions">
            <button type="button" class="btn btn-sm btn-primary" :disabled="vsrConfigSaving || !vsrConfigForm.base_url.trim()" @click="saveVsrConfig">
              {{ vsrConfigSaving ? '保存中…' : '保存配置' }}
            </button>
            <button type="button" class="btn btn-sm" :disabled="vsrConfigTesting || !vsrConfigForm.base_url.trim()" @click="testVsrConfig">
              {{ vsrConfigTesting ? '测试中…' : '测试连通' }}
            </button>
            <label class="tts-config-active-toggle">
              <input v-model="vsrConfigForm.is_active" type="checkbox" />
              启用此配置
            </label>
          </div>
        </section>
        <div class="sections">
          <section v-for="st in serviceTypes" :key="st.type">
            <div class="section-head">
              <div>
                <span class="section-title">{{ st.label }}</span>
                <div class="section-subtitle">{{ serviceMeta[st.type].desc }}</div>
              </div>
              <span v-if="countActive(st.type)" class="tag tag-accent">{{ countActive(st.type) }} 已启用</span>
              <button class="btn btn-ghost btn-sm ml-auto" @click="startAddCfg(st.type)"><Plus :size="13" /> 添加</button>
            </div>
            <div class="config-list">
              <div v-for="c in byType(st.type)" :key="c.id" class="card config-row">
                <div class="config-info">
                  <div class="config-main">
                    <div class="config-line">
                      <span class="config-provider">{{ providerLabel(c.provider) }}</span>
                      <span class="config-name">{{ c.name || `${providerLabel(c.provider)}-${c.service_type}` }}</span>
                    </div>
                    <span class="config-model mono truncate">{{ fmtModel(c.model) }}</span>
                    <span class="config-base mono truncate">{{ displayBaseUrl(c.provider, c.base_url) }}</span>
                  </div>
                </div>
                <span :class="['tag', c.api_key ? 'tag-success' : 'tag-error']">{{ c.api_key ? '已配置' : '无密钥' }}</span>
                <button class="btn btn-ghost btn-sm" @click="testExistingCfg(c)">测试</button>
                <label class="toggle"><input type="checkbox" :checked="c.is_active" @change="toggleCfg(c)"><span /></label>
                <button class="btn btn-ghost btn-icon" @click="startEditCfg(c)"><Pencil :size="13" /></button>
                <button class="btn btn-ghost btn-icon" @click="delCfg(c.id)"><Trash2 :size="13" /></button>
              </div>
              <p v-if="!byType(st.type).length" class="config-empty">暂无配置</p>
            </div>
          </section>
        </div>
      </div>

      <!-- ===== Agent 配置 ===== -->
      <div v-else-if="tab === 'agents' && isAdmin" class="settings-scroll">
        <div class="settings-head">
          <div class="settings-brand">
            <div class="settings-brand-mark">
              <img v-if="showBrandImage" :src="brandLogo" alt="影光工场" class="settings-brand-logo" @error="showBrandImage = false" />
              <span v-else class="settings-brand-fallback">红</span>
            </div>
            <div class="settings-brand-copy">
              <div class="settings-brand-kicker">Yingguang Studio</div>
              <div class="settings-brand-name">影光工场</div>
            </div>
          </div>
          <h2 class="settings-title">Agent 配置</h2>
          <p class="settings-desc">高级区只保留 Agent 运行配置。这里可以调整模型、提示词和参数，保存后立即生效。</p>
        </div>
        <div class="agent-list">
          <div v-for="a in agentDefs" :key="a.type" class="card agent-card">
            <div class="agent-card-head" @click="toggleAgentEdit(a.type)">
              <div class="agent-type-badge">{{ a.icon }}</div>
              <div style="flex:1;min-width:0">
                <div style="font-weight:600;font-size:14px">{{ a.label }}</div>
                <div class="dim" style="font-size:12px">{{ a.type }}</div>
              </div>
              <span v-if="getAgentCfg(a.type)" class="tag tag-success">已配置</span>
              <span v-else class="tag">默认</span>
              <ChevronDown :size="14" :style="{ transform: editingAgent === a.type ? 'rotate(180deg)' : '', transition: '0.2s' }" />
            </div>
            <div v-if="editingAgent === a.type" class="agent-card-body">
              <label class="field">
                <span class="field-label">模型 <span class="dim">(留空使用 AI 服务默认)</span></span>
                <BaseSelect v-model="agentForm.model" :options="textModelSelectOptions" placeholder="— 使用 AI 服务默认 —" searchable />
              </label>
              <div class="field-row">
                <label class="field">
                  <span class="field-label">Temperature</span>
                  <input v-model.number="agentForm.temperature" class="input" type="number" min="0" max="2" step="0.1" />
                </label>
                <label class="field">
                  <span class="field-label">Max Tokens</span>
                  <input v-model.number="agentForm.max_tokens" class="input" type="number" min="100" max="32768" />
                </label>
              </div>
              <label class="field">
                <span class="field-label">System Prompt</span>
                <textarea v-model="agentForm.system_prompt" class="textarea" rows="12" placeholder="Agent 系统提示词..." />
              </label>
              <div class="agent-card-foot">
                <button class="btn btn-ghost btn-sm" @click="resetAgentPrompt(a.type)">恢复默认</button>
                <span v-if="agentSaved === a.type" class="tag tag-success" style="margin-left:8px">
                  <Check :size="10" /> 已保存
                </span>
                <button class="btn btn-primary btn-sm ml-auto" :disabled="agentSaving" @click="saveAgentCfg(a.type)">
                  <Loader2 v-if="agentSaving" :size="12" class="animate-spin" />
                  保存
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- ===== Skills 编辑 ===== -->
      <div v-else-if="tab === 'skills' && isAdmin" class="skills-layout">
        <!-- Agent 左侧列表 -->
        <aside class="skills-agent-list">
          <div class="skills-agent-title">Agent 列表</div>
          <button
            v-for="a in agentDefs"
            :key="a.type"
            :class="['skills-agent-item', { active: selectedAgent === a.type }]"
            @click="selectAgent(a.type)"
          >
            <span class="agent-type-badge">{{ a.icon }}</span>
            <span class="skills-agent-label">{{ a.label }}</span>
            <span v-if="agentSkillCount(a.type) > 0" class="skill-count-badge">{{ agentSkillCount(a.type) }}</span>
          </button>
        </aside>

        <!-- Skill 管理右侧主区域 -->
        <div class="settings-scroll skills-main">
          <div class="settings-head">
            <div class="settings-brand">
              <div class="settings-brand-mark">
                <img v-if="showBrandImage" :src="brandLogo" alt="影光工场" class="settings-brand-logo" @error="showBrandImage = false" />
                <span v-else class="settings-brand-fallback">红</span>
              </div>
              <div class="settings-brand-copy">
                <div class="settings-brand-kicker">Yingguang Studio</div>
                <div class="settings-brand-name">影光工场</div>
              </div>
            </div>
            <div style="display:flex;align-items:center;gap:10px">
              <span class="agent-type-badge" style="width:32px;height:32px;font-size:16px">{{ selectedAgentIcon }}</span>
              <div>
                <h2 class="settings-title" style="margin:0">{{ selectedAgentLabel }}</h2>
                <div class="dim" style="font-size:12px">{{ selectedAgentType }} — Skills</div>
              </div>
            </div>
            <p class="settings-desc" style="margin-top:10px">Skills 仅作为 Agent 的高级提示词层使用，不影响工作台常规功能入口。</p>
            <button class="btn btn-primary btn-sm" @click="startAddSkill">
              <Plus :size="13" /> 新增 Skill
            </button>
          </div>

          <!-- 无 skill 提示 -->
          <div v-if="!currentSkills.length" class="step-empty" style="padding:48px 24px">
            <div class="empty-visual">
              <FileText :size="28" />
            </div>
            <div class="empty-title">暂无 Skill</div>
            <div class="empty-desc">点击右上角「新增 Skill」创建第一个提示词文件</div>
          </div>

          <!-- Skill 列表 -->
          <div class="skill-list" v-else>
            <div v-for="s in currentSkills" :key="s.id" class="card skill-card">
              <div class="skill-card-head" @click="toggleSkillEdit(s.id)">
                <FileText :size="14" style="color:var(--accent);flex-shrink:0" />
                <div style="flex:1;min-width:0">
                  <div style="font-weight:600;font-size:13px">{{ s.name }}</div>
                  <div class="dim" style="font-size:11px">{{ s.description }}</div>
                </div>
                <button class="btn btn-ghost btn-icon" style="margin-right:4px" @click.stop="deleteSkill(s.id)">
                  <Trash2 :size="13" />
                </button>
                <ChevronDown :size="14" :style="{ transform: editingSkill === s.id ? 'rotate(180deg)' : '', transition: '0.2s' }" />
              </div>
              <div v-if="editingSkill === s.id" class="skill-card-body">
                <textarea
                  v-model="skillContent"
                  class="textarea mono"
                  rows="20"
                  style="font-size:12px;line-height:1.6"
                  placeholder="编写 SKILL.md 内容..."
                />
                <div class="skill-card-foot">
                  <span class="dim" style="font-size:11px">skills/{{ selectedAgentType }}/{{ s.id }}/SKILL.md</span>
                  <span v-if="skillSaved === s.id" class="tag tag-success" style="margin-left:8px">
                    <Check :size="10" /> 已保存
                  </span>
                  <button class="btn btn-primary btn-sm ml-auto" :disabled="skillSaving" @click="saveSkill(s.id)">
                    <Loader2 v-if="skillSaving" :size="12" class="animate-spin" />
                    保存
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- ===== 积分管理 ===== -->
      <div v-else-if="tab === 'credits' && isAdmin" class="settings-scroll">
        <div class="settings-head">
          <h2 class="settings-title">积分管理</h2>
          <p class="settings-desc">配置各操作的积分单价，并为团队成员充值。充值比例为 1 元 = 10 积分。</p>
        </div>
        <section class="setup-panel card grant-credits-panel">
          <div class="setup-title">用户积分调整</div>
          <p class="dim setup-pricing-hint">选择用户并填写积分数量，可充值、扣减或清零。操作后立即生效，可在用户下拉中看到最新余额。</p>
          <form class="user-create-form grant-credits-form" @submit.prevent>
            <select v-model.number="grantForm.user_id" class="input" required>
              <option :value="0" disabled hidden>选择用户</option>
              <option v-for="u in grantCreditUsers" :key="u.id" :value="u.id">{{ u.display_name || u.username }}（{{ u.credits_balance ?? 0 }} 积分）</option>
            </select>
            <input v-model.number="grantForm.amount" class="input" type="number" min="1" step="1" placeholder="积分数量" required />
            <input v-model="grantForm.summary" class="input" placeholder="备注（可选）" />
            <div class="grant-credits-actions">
              <button type="button" class="btn btn-primary" :disabled="!!creditAdjustSaving" @click="grantCredits">
                {{ creditAdjustSaving === 'grant' ? '充值中…' : '充值' }}
              </button>
              <button type="button" class="btn btn-danger-outline" :disabled="!!creditAdjustSaving" @click="deductCredits">
                {{ creditAdjustSaving === 'deduct' ? '扣减中…' : '扣减' }}
              </button>
              <button type="button" class="btn btn-danger-outline" :disabled="!!creditAdjustSaving" @click="clearCredits">
                {{ creditAdjustSaving === 'clear' ? '清零中…' : '清零' }}
              </button>
            </div>
          </form>
          <p v-if="!grantCreditUsers.length" class="dim grant-credits-empty">暂无可操作用户（可能全部被冻结）。</p>
        </section>

        <section class="setup-panel card admin-credit-ledger-panel">
          <div class="setup-title">管理员加减积分明细</div>
          <p class="dim setup-pricing-hint">仅展示管理员充值 / 扣减 / 清零记录，可按团队与人员筛选。</p>
          <div class="admin-credit-ledger-filters">
            <select v-model.number="adminCreditFilter.team_id" class="input" @change="onAdminCreditTeamChange">
              <option :value="0">全部团队</option>
              <option v-for="t in adminCreditTeams" :key="t.id" :value="t.id">{{ t.name }}</option>
            </select>
            <select v-model.number="adminCreditFilter.user_id" class="input" @change="loadAdminCreditLedger()">
              <option :value="0">全部人员</option>
              <option v-for="u in adminCreditFilterUsers" :key="u.id" :value="u.id">
                {{ u.display_name || u.username }}
              </option>
            </select>
            <button type="button" class="btn btn-ghost btn-sm" :disabled="adminCreditLoading" @click="loadAdminCreditLedger()">
              {{ adminCreditLoading ? '加载中…' : '刷新' }}
            </button>
          </div>
          <div v-if="adminCreditLoading && !adminCreditItems.length" class="dim">加载中…</div>
          <div v-else-if="!adminCreditItems.length" class="dim grant-credits-empty">暂无管理员加减积分记录</div>
          <table v-else class="user-table admin-credit-ledger-table">
            <thead>
              <tr>
                <th>时间</th>
                <th>操作人</th>
                <th>被调整用户</th>
                <th>类型</th>
                <th>变动</th>
                <th>余额</th>
                <th>备注</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in adminCreditItems" :key="row.id">
                <td class="mono dim">{{ fmtUserTime(row.created_at) }}</td>
                <td>{{ row.operator_name || '—' }}</td>
                <td>{{ row.display_name || row.username || `用户#${row.user_id}` }}</td>
                <td><span class="tag">{{ row.action_label || row.action }}</span></td>
                <td class="mono" :class="Number(row.amount) >= 0 ? 'credit-plus' : 'credit-minus'">
                  {{ formatAdminCreditAmount(row.amount) }}
                </td>
                <td class="mono">{{ row.balance_after ?? '—' }}</td>
                <td class="dim">{{ row.summary || '—' }}</td>
              </tr>
            </tbody>
          </table>
          <div v-if="adminCreditTotal > adminCreditItems.length" class="admin-credit-ledger-more">
            <button
              type="button"
              class="btn btn-ghost btn-sm"
              :disabled="adminCreditLoading"
              @click="loadAdminCreditLedger({ append: true })"
            >
              加载更多（已显示 {{ adminCreditItems.length }} / {{ adminCreditTotal }}）
            </button>
          </div>
        </section>

        <section class="setup-panel card admin-token-usage-panel">
          <div class="setup-title">剧本助手 Token 用量</div>
          <p class="dim setup-pricing-hint">
            {{ adminTokenUsageNote || '按用户汇总 DeepSeek/对话 Token（先统计不限额；后续可设月额度并提示「资源紧张」）。' }}
          </p>
          <div class="admin-credit-ledger-filters">
            <button type="button" class="btn btn-ghost btn-sm" :disabled="adminTokenUsageLoading" @click="loadAdminTokenUsage()">
              {{ adminTokenUsageLoading ? '加载中…' : '刷新' }}
            </button>
          </div>
          <div v-if="adminTokenUsageLoading && !adminTokenUsageItems.length" class="dim">加载中…</div>
          <div v-else-if="!adminTokenUsageItems.length" class="dim grant-credits-empty">暂无用量记录（用户对话后才会写入）</div>
          <table v-else class="user-table admin-credit-ledger-table">
            <thead>
              <tr>
                <th>用户</th>
                <th>调用次数</th>
                <th>输入 Token</th>
                <th>输出 Token</th>
                <th>合计</th>
                <th>估算条数</th>
                <th>最近一次</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in adminTokenUsageItems" :key="row.user_id">
                <td>{{ row.display_name || row.username || `用户#${row.user_id}` }}</td>
                <td class="mono">{{ row.calls }}</td>
                <td class="mono">{{ formatTokenCount(row.input_tokens) }}</td>
                <td class="mono">{{ formatTokenCount(row.output_tokens) }}</td>
                <td class="mono">{{ formatTokenCount(row.total_tokens) }}</td>
                <td class="mono dim">{{ row.estimated_calls || 0 }}</td>
                <td class="mono dim">{{ fmtUserTime(row.last_at) }}</td>
              </tr>
            </tbody>
          </table>
        </section>

        <section class="setup-panel card">
          <div class="setup-title">视频通道对照</div>
          <p class="dim setup-pricing-hint">以下对照表仅管理员可见，说明顶部导航通道名与实际服务商、积分定价项的对应关系。</p>
          <table class="user-table video-channel-guide-table">
            <thead>
              <tr>
                <th>导航名</th>
                <th>实际通道</th>
                <th>上游 / 说明</th>
                <th>积分定价项</th>
                <th>计费</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in videoChannelGuide" :key="row.navLabel">
                <td class="mono">{{ row.navLabel }}</td>
                <td>
                  {{ row.internalName }}
                  <span v-if="row.adminOnly" class="tag tag-accent">管理员入口</span>
                </td>
                <td class="dim">{{ row.upstream }} · {{ row.features }}</td>
                <td class="dim">{{ row.pricingLabels }}</td>
                <td>{{ row.billing }}</td>
              </tr>
            </tbody>
          </table>
        </section>
        <section v-if="chengmengPricingGroups.length" class="setup-panel card">
          <div class="setup-title">橙盟模型（通道1）</div>
          <p class="dim setup-pricing-hint">每个上游 model_id 可单独启用或禁用；<strong>禁用后前台通道1页不再显示该模型</strong>。上游按秒的线路本站也按秒扣费（单价×时长），按次线路仍按条。在「AI 服务」中刷新橙盟配置可同步新模型定价项。</p>
          <table class="user-table aistarslab-pricing-table">
            <thead>
              <tr><th>模型</th><th>单价</th><th>启用</th><th></th></tr>
            </thead>
            <tbody>
              <tr
                v-for="group in chengmengPricingGroups"
                :key="`cm-${group.modelId}`"
                :class="{ 'aistarslab-pricing-model-disabled': !group.enabled }"
              >
                <td>
                  <span class="tag tag-accent">model {{ group.modelId }}</span>
                  <span class="aistarslab-pricing-channel-title">{{ group.title }}</span>
                  <div v-for="item in group.items" :key="item.action" class="dim mono aistarslab-pricing-action">{{ item.action }}</div>
                </td>
                <td>
                  <div v-for="item in group.items" :key="`${item.action}-cost`" class="pricing-input-row">
                    <input v-model.number="item.cost" class="input input-sm pricing-cost-input" type="number" min="0" step="1" :disabled="!group.enabled" />
                    <span class="dim pricing-unit">{{ pricingUnit(item.action, item) }}</span>
                  </div>
                </td>
                <td>
                  <button
                    type="button"
                    class="btn btn-sm"
                    :class="group.enabled ? 'btn-primary' : 'btn-ghost'"
                    :disabled="chengmengModelSaving === group.modelId"
                    @click="toggleChengmengModel(group)"
                  >
                    {{ chengmengModelSaving === group.modelId ? '保存中…' : (group.enabled ? '已启用' : '已禁用') }}
                  </button>
                </td>
                <td>
                  <button
                    v-for="item in group.items"
                    :key="`${item.action}-save`"
                    type="button"
                    class="btn btn-sm"
                    :disabled="!group.enabled"
                    @click="savePricing(item)"
                  >
                    保存
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </section>
        <section v-if="aistarslabPricingGroups.length" class="setup-panel card">
          <div class="setup-title">Seedance VIP 线路（通道3）</div>
          <p class="dim setup-pricing-hint">每条线路可单独启用或禁用；<strong>禁用后前台通道3页不再显示该线路</strong>（默认定价项仍保留，重新启用后可继续调价）。</p>
          <table class="user-table aistarslab-pricing-table">
            <thead>
              <tr><th>线路</th><th>模型定价</th><th>单价</th><th>启用</th><th></th></tr>
            </thead>
            <tbody>
              <template v-for="group in aistarslabPricingGroups" :key="`ch-${group.channel}`">
                <tr class="aistarslab-pricing-channel-row">
                  <td colspan="2">
                    <span class="tag tag-accent">线路 {{ group.channel }}</span>
                    <span class="aistarslab-pricing-channel-title">{{ group.title }}</span>
                    <span class="dim">（{{ group.items.length }} 个模型）</span>
                  </td>
                  <td></td>
                  <td>
                    <button
                      type="button"
                      class="btn btn-sm"
                      :class="group.enabled ? 'btn-primary' : 'btn-ghost'"
                      :disabled="aistarslabChannelSaving === group.channel"
                      @click="toggleAistarslabChannel(group)"
                    >
                      {{ aistarslabChannelSaving === group.channel ? '保存中…' : (group.enabled ? '已启用' : '已禁用') }}
                    </button>
                  </td>
                  <td></td>
                </tr>
                <tr v-for="item in group.items" :key="item.action" :class="{ 'aistarslab-pricing-model-disabled': !group.enabled }">
                  <td></td>
                  <td>
                    <div>{{ item.label }}</div>
                    <div class="dim mono aistarslab-pricing-action">{{ item.action }}</div>
                  </td>
                  <td>
                    <div class="pricing-input-row">
                      <input v-model.number="item.cost" class="input input-sm pricing-cost-input" type="number" min="0" step="1" :disabled="!group.enabled" />
                      <span class="dim pricing-unit">{{ pricingUnit(item.action, item) }}</span>
                    </div>
                  </td>
                  <td></td>
                  <td>
                    <button type="button" class="btn btn-sm" :disabled="!group.enabled" @click="savePricing(item)">保存</button>
                  </td>
                </tr>
              </template>
            </tbody>
          </table>
        </section>
        <section v-if="jimengPricingItems.length" class="setup-panel card">
          <div class="setup-title">Seedance 通道4（即梦）</div>
          <p class="dim setup-pricing-hint">按秒计费，对齐即梦官网实付（S 2.5：480p 12 / 720p 20 / 1080p 64；Fast VIP 标价 11·实收 6（5.5折）；VIP 14，有用户参考视频时 23）。S 2.5 自带参考视频 7 折。前台展示 S 2.5 / Fast VIP / VIP；Session 在「AI 服务」中配置。</p>
          <table class="user-table">
            <thead>
              <tr><th>模型</th><th>单价</th><th></th></tr>
            </thead>
            <tbody>
              <tr v-for="item in jimengPricingItems" :key="item.action">
                <td>
                  <div>{{ item.label }}</div>
                  <div class="dim mono aistarslab-pricing-action">{{ item.action }}</div>
                </td>
                <td>
                  <div class="pricing-input-row">
                    <input v-model.number="item.cost" class="input input-sm pricing-cost-input" type="number" min="0" step="1" />
                    <span class="dim pricing-unit">{{ pricingUnit(item.action, item) }}</span>
                  </div>
                </td>
                <td>
                  <button type="button" class="btn btn-sm" @click="savePricing(item)">保存</button>
                </td>
              </tr>
            </tbody>
          </table>
        </section>
        <section class="setup-panel card">
          <div class="setup-title">操作定价</div>
          <p class="dim setup-pricing-hint">通道2 / S通道9 为<strong>时长×分辨率一口价</strong>（管理端参考值为 5s·480p）；通道8 请到左侧<strong>通道8</strong>按模型×分辨率改<strong>积分/秒</strong>；通道4 / S通道5·S 2.5 / S通道7 填<strong>每秒</strong>积分；通道1/3、S通道5·2.0 与 grok视频 填<strong>每条</strong>积分。通道1 各模型见上方「橙盟模型（通道1）」；通道3 见上方表格；通道4 见上方「Seedance 通道4」。</p>
          <table class="user-table">
            <thead>
              <tr><th>操作</th><th>说明</th><th>单价</th><th></th></tr>
            </thead>
            <tbody>
              <tr v-for="item in generalCreditPricing" :key="item.action">
                <td>{{ item.label }}</td>
                <td class="dim">{{ item.description }}</td>
                <td>
                  <div class="pricing-input-row">
                    <input v-model.number="item.cost" class="input input-sm pricing-cost-input" type="number" min="0" step="1" />
                    <span class="dim pricing-unit">{{ pricingUnit(item.action, item) }}</span>
                  </div>
                </td>
                <td><button type="button" class="btn btn-sm" @click="savePricing(item)">保存</button></td>
              </tr>
            </tbody>
          </table>
        </section>
      </div>

      <!-- ===== 团队管理 ===== -->
      <div v-else-if="tab === 'team'" class="settings-scroll">
        <div class="settings-head">
          <h2 class="settings-title">团队管理</h2>
          <p class="settings-desc">
            新建项目归属当前选中团队。新建用户只会进入其个人空间，如需加入共享团队请在下方「添加成员」显式加入。
            <span v-if="activeTeam">当前：{{ activeTeam.name }}（{{ teamRoleLabel(activeTeam.role) }}）</span>
          </p>
        </div>

        <section class="setup-panel card">
          <div class="setup-title">新建团队</div>
          <p class="setup-desc">创建后你将成为团队所有者，可在顶栏切换团队。</p>
          <form class="user-create-form team-name-form" @submit.prevent="createTeam">
            <input v-model="newTeamName" class="input" placeholder="团队名称" required />
            <button type="submit" class="btn btn-primary" :disabled="creatingTeam">
              {{ creatingTeam ? '创建中…' : '创建团队' }}
            </button>
          </form>
        </section>

        <section v-if="activeTeam && canRenameTeam" class="setup-panel card">
          <div class="setup-title">重命名当前团队</div>
          <form class="user-create-form team-name-form" @submit.prevent="renameTeam">
            <input v-model="renameTeamName" class="input" placeholder="团队名称" required />
            <button type="submit" class="btn" :disabled="renamingTeam || !renameTeamName.trim() || renameTeamName.trim() === activeTeam.name">
              {{ renamingTeam ? '保存中…' : '保存名称' }}
            </button>
          </form>
        </section>

        <section v-if="canManageMembers" class="setup-panel card">
          <div class="setup-title">添加成员</div>
          <p class="setup-desc">将已有账号加入当前团队「{{ activeTeam?.name || '—' }}」。</p>
          <form class="user-create-form team-member-form" @submit.prevent="addTeamMember">
            <input v-model="memberForm.username" class="input" placeholder="用户名" required />
            <select v-model="memberForm.role" class="input">
              <option value="member">成员</option>
              <option value="admin">团队管理员</option>
            </select>
            <button type="submit" class="btn btn-primary">添加</button>
          </form>
        </section>

        <section v-if="canManageMembers" class="setup-panel card">
          <div class="setup-title">团队成员</div>
          <table class="user-table">
            <thead>
              <tr><th>用户名</th><th>显示名</th><th>团队角色</th><th>平台角色</th><th></th></tr>
            </thead>
            <tbody>
              <tr v-for="m in teamMembers" :key="m.user_id">
                <td>{{ m.username }}</td>
                <td>{{ m.display_name }}</td>
                <td>
                  <select
                    v-if="canEditMember(m)"
                    :value="m.role"
                    class="input input-sm"
                    @change="updateMemberRole(m, $event)"
                  >
                    <option value="owner">所有者</option>
                    <option value="admin">管理员</option>
                    <option value="member">成员</option>
                  </select>
                  <span v-else class="tag">{{ teamRoleLabel(m.role) }}</span>
                </td>
                <td><span class="tag">{{ m.platform_role === 'admin' ? '平台管理员' : '用户' }}</span></td>
                <td>
                  <button
                    v-if="canRemoveMember(m)"
                    type="button"
                    class="btn btn-ghost btn-sm"
                    @click="removeMember(m)"
                  >移除</button>
                </td>
              </tr>
            </tbody>
          </table>
        </section>

        <section v-else-if="activeTeam" class="setup-panel card">
          <div class="setup-title">团队成员</div>
          <p class="setup-desc dim">仅团队管理员可添加或移除成员。请联系团队所有者或管理员。</p>
        </section>
      </div>

      <!-- ===== 用户轨迹（qiao1 只读） ===== -->
      <div v-else-if="tab === 'users' && !isAdmin" class="settings-scroll">
        <div class="settings-head">
          <h2 class="settings-title">用户轨迹</h2>
          <p class="settings-desc">查看各用户的操作、扣积分、充值和退款。这里不能改密码、不能冻结账号。</p>
        </div>
        <section class="setup-panel card">
          <table class="user-table">
            <thead>
              <tr>
                <th>用户名</th>
                <th>姓名</th>
                <th>角色</th>
                <th>最近登录</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="u in teamUsers" :key="u.id">
                <td class="mono">{{ u.username }}</td>
                <td>{{ u.display_name || '—' }}</td>
                <td>{{ u.role === 'admin' ? '管理员' : '用户' }}</td>
                <td class="dim">{{ u.last_login_at ? fmtUserTime(u.last_login_at) : '—' }}</td>
                <td class="user-table-actions">
                  <button type="button" class="btn btn-sm" @click="openUserTrailDialog(u)">用户轨迹</button>
                </td>
              </tr>
            </tbody>
          </table>
        </section>
      </div>

      <!-- ===== 用户管理 ===== -->
      <div v-else-if="tab === 'users' && isAdmin" class="settings-scroll">
        <div class="settings-head">
          <h2 class="settings-title">用户管理</h2>
          <p class="settings-desc">创建团队成员账号，可为已有用户重置密码、设置各视频通道折扣（通道1–12，如 0.8=八折）、限制登录 IP，或冻结/解冻账号。冻结后用户无法登录且现有会话立即失效。普通用户可制作项目；管理员可修改全局设置。</p>
        </div>
        <section class="setup-panel card">
          <div class="setup-title">新建用户</div>
          <form class="user-create-form" @submit.prevent="createTeamUser">
            <input v-model="userForm.username" class="input" placeholder="用户名" required />
            <input v-model="userForm.display_name" class="input" placeholder="姓名" required />
            <input
              v-model="userForm.id_card_number"
              class="input"
              placeholder="身份证号"
              maxlength="18"
              autocomplete="off"
            />
            <input v-model="userForm.password" class="input" type="password" placeholder="密码（至少 6 位）" required />
            <select v-model="userForm.role" class="input">
              <option value="user">普通用户</option>
              <option value="admin">管理员</option>
            </select>
            <button type="submit" class="btn btn-primary" :disabled="userCreating">
              {{ userCreating ? '创建中…' : '创建' }}
            </button>
            <div class="user-create-extra">
              <label class="user-expiry-check">
                <input v-model="userForm.limit_expiry" type="checkbox" @change="onCreateExpiryToggle" />
                到期时间
              </label>
              <input
                v-model="userForm.expires_at"
                class="input"
                type="datetime-local"
                :disabled="!userForm.limit_expiry"
                title="可点击修改，默认三天后"
              />
              <label class="user-idcard-upload">
                <span>身份证照片</span>
                <input type="file" accept="image/*" @change="onCreateIdCardPick" />
                <em v-if="userForm.id_card_file">{{ userForm.id_card_file.name }}</em>
                <em v-else class="dim">未选择</em>
              </label>
            </div>
          </form>
        </section>

        <section class="setup-panel card">
          <div class="setup-title">按团队批量设置登录 IP</div>
          <p class="setup-desc">
            限制该团队成员只能从指定 IP / 网段登录。留空并保存可清除限制。
            支持单 IP（如 <code>1.2.3.4</code>）与 IPv4 CIDR（如 <code>1.2.3.0/24</code>），每行一条。
            平台管理员账号不受 IP 限制，避免误锁死后台。
          </p>
          <div class="login-ip-bulk-form">
            <label class="field">
              <span class="field-label">团队</span>
              <select v-model="bulkLoginIpTeamId" class="input" @change="onBulkLoginIpTeamChange">
                <option value="">选择团队</option>
                <option v-for="t in loginIpTeams" :key="t.id" :value="String(t.id)">{{ t.name }}</option>
              </select>
            </label>
            <label class="field">
              <span class="field-label">允许的 IP（每行一条）</span>
              <textarea
                v-model="bulkLoginIpText"
                class="input login-ip-textarea"
                rows="4"
                placeholder="例如：&#10;203.0.113.10&#10;203.0.113.0/24"
              />
            </label>
            <label class="field field-inline">
              <input v-model="bulkLoginIpAlsoMembers" type="checkbox" />
              <span>同时写入每位成员的个人白名单（推荐）</span>
            </label>
            <div class="login-ip-bulk-actions">
              <button
                type="button"
                class="btn btn-primary"
                :disabled="!bulkLoginIpTeamId || bulkLoginIpSaving"
                @click="saveBulkLoginIps"
              >
                {{ bulkLoginIpSaving ? '保存中…' : '保存团队规则' }}
              </button>
              <button
                type="button"
                class="btn"
                :disabled="!bulkLoginIpTeamId || bulkLoginIpSaving"
                @click="clearBulkLoginIps"
              >
                清除限制
              </button>
            </div>
          </div>
        </section>

        <section class="setup-panel card">
          <div class="setup-title-row">
            <div class="setup-title">已有用户</div>
            <div class="setup-title-actions">
              <button type="button" class="btn btn-sm" @click="copyApiInviteLink">
                {{ apiInviteCopied ? '已复制 API 邀请链接' : '复制 API 邀请链接' }}
              </button>
            </div>
          </div>
          <table class="user-table">
            <thead>
              <tr>
                <th>用户名</th>
                <th>姓名</th>
                <th>身份证号</th>
                <th>身份证照片</th>
                <th>有效期</th>
                <th>角色</th>
                <th>通道</th>
                <th>状态</th>
                <th>积分</th>
                <th>通道折扣</th>
                <th>通道10会员</th>
                <th>充值档</th>
                <th>登录 IP</th>
                <th>最近登录</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="u in teamUsers" :key="u.id">
                <td>
                  <div>{{ u.username }}</div>
                  <span v-if="u.is_api_user || u.signup_source === 'api_invite'" class="tag tag-accent" title="经 API 邀请链接注册">API用户</span>
                </td>
                <td>{{ u.display_name || '—' }}</td>
                <td class="mono">{{ u.id_card_number || '—' }}</td>
                <td>
                  <a
                    v-if="u.id_card_image_path"
                    class="idcard-thumb-link"
                    :href="idCardImageHref(u.id_card_image_path)"
                    target="_blank"
                    rel="noopener"
                  >
                    <img :src="idCardImageHref(u.id_card_image_path)" alt="身份证" class="idcard-thumb" />
                  </a>
                  <span v-else class="dim">—</span>
                </td>
                <td>
                  <div class="user-expiry-cell">
                    <span
                      class="tag"
                      :class="{
                        'tag-success': u.membership_status === 'active',
                        'tag-danger': u.membership_status === 'expired',
                      }"
                    >
                      {{ membershipStatusLabel(u) }}
                    </span>
                    <span v-if="u.membership_expires_at" class="dim mono">{{ fmtExpiryTime(u.membership_expires_at) }}</span>
                  </div>
                </td>
                <td><span class="tag">{{ u.role === 'admin' ? '管理员' : '用户' }}</span></td>
                <td>
                  <span v-if="u.role === 'admin'" class="tag tag-success">完整</span>
                  <span v-else-if="Array.isArray(u.enabled_video_channels)" class="tag tag-accent" :title="formatUserEnabledChannels(u)">
                    自定义 {{ u.enabled_video_channels.length }} 项
                  </span>
                  <span v-else-if="u.access_tier !== 'public'" class="tag tag-success">完整</span>
                  <span v-else class="tag">仅生成视频(新)</span>
                </td>
                <td>
                  <span v-if="u.is_active" class="tag tag-success">正常</span>
                  <span v-else class="tag tag-danger">已冻结</span>
                </td>
                <td class="mono">{{ u.credits_balance ?? 0 }}</td>
                <td>
                  <span v-if="formatUserChannelDiscount(u)" class="tag tag-success" :title="formatUserChannelDiscount(u)">
                    {{ formatUserChannelDiscount(u) }}
                  </span>
                  <span v-else class="dim">无</span>
                </td>
                <td>
                  <span v-if="u.channel10_membership?.is_member" class="tag tag-success" :title="formatChannel10Membership(u)">
                    {{ u.channel10_membership.tier_label || '会员' }}
                    <template v-if="u.channel10_membership.credits_disabled">·无积分</template>
                  </span>
                  <span v-else class="dim">无</span>
                </td>
                <td>
                  <span
                    v-if="(u.custom_recharge_yuans || []).length"
                    class="tag tag-accent"
                    :title="(u.custom_recharge_yuans || []).map(y => `${y}元`).join(' / ')"
                  >
                    {{ (u.custom_recharge_yuans || []).join('/') }} 元
                  </span>
                  <span v-else class="dim">默认</span>
                </td>
                <td>
                  <span v-if="u.role === 'admin'" class="dim">不受限</span>
                  <span v-else-if="(u.allowed_ips || []).length" class="tag" :title="(u.allowed_ips || []).join(', ')">
                    {{ (u.allowed_ips || []).length }} 条
                  </span>
                  <span v-else class="dim">不限</span>
                </td>
                <td class="dim mono">
                  <div>{{ u.last_login_at ? fmtUserTime(u.last_login_at) : '—' }}</div>
                  <div v-if="u.last_login_ip" class="login-ip-last">{{ u.last_login_ip }}</div>
                </td>
                <td class="user-table-actions">
                  <button
                    type="button"
                    class="btn btn-sm btn-primary"
                    :disabled="!u.is_active || u.id === user?.id || userImpersonateLoadingId === u.id"
                    :title="u.id === user?.id ? '当前账号' : (!u.is_active ? '账号已冻结' : '以该用户身份登录')"
                    @click="loginAsUser(u)"
                  >
                    {{ userImpersonateLoadingId === u.id ? '登录中…' : '登录该用户' }}
                  </button>
                  <button type="button" class="btn btn-sm" @click="openProfileDialog(u)">编辑</button>
                  <button type="button" class="btn btn-sm" @click="openExpiryDialog(u)">有效期</button>
                  <button type="button" class="btn btn-sm" @click="openDiscountDialog(u)">折扣</button>
                  <button type="button" class="btn btn-sm" @click="openGiftMembershipDialog(u)">赠会员</button>
                  <button type="button" class="btn btn-sm" @click="openCustomRechargeDialog(u)">充值档</button>
                  <button type="button" class="btn btn-sm" @click="openPasswordDialog(u)">改密码</button>
                  <button type="button" class="btn btn-sm" @click="openLoginDevicesDialog(u)">登录设备</button>
                  <button type="button" class="btn btn-sm" @click="openUserTrailDialog(u)">用户轨迹</button>
                  <button
                    v-if="u.role !== 'admin'"
                    type="button"
                    class="btn btn-sm"
                    @click="openChannelAccessDialog(u)"
                  >通道权限</button>
                  <button
                    v-if="u.role !== 'admin'"
                    type="button"
                    class="btn btn-sm"
                    @click="openLoginIpDialog(u)"
                  >登录IP</button>
                  <button
                    v-if="u.is_active && u.id !== user?.id"
                    type="button"
                    class="btn btn-sm btn-danger-outline"
                    :disabled="userFreezeLoadingId === u.id"
                    @click="toggleUserFreeze(u, false)"
                  >
                    {{ userFreezeLoadingId === u.id ? '处理中…' : '冻结' }}
                  </button>
                  <button
                    v-else-if="!u.is_active"
                    type="button"
                    class="btn btn-sm"
                    :disabled="userFreezeLoadingId === u.id"
                    @click="toggleUserFreeze(u, true)"
                  >
                    {{ userFreezeLoadingId === u.id ? '处理中…' : '解冻' }}
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </section>
      </div>

      <!-- ===== 通道2 / 通道4 / 通道5 / 通道8 / 通道10 / 通道11 明细 ===== -->
      <AdminChannel2Panel v-else-if="tab === 'channel2' && isAdmin" />
      <AdminChannel4Panel v-else-if="tab === 'channel4' && isAdmin" />
      <AdminChannel5Panel v-else-if="tab === 'channel5' && isAdmin" />
      <AdminChannel8Panel v-else-if="tab === 'channel8' && isAdmin" />
      <AdminChannel10Panel v-else-if="tab === 'channel10' && isAdmin" />
      <AdminChannel11Panel v-else-if="tab === 'channel11' && isAdmin" />
      <AdminChannel12Panel v-else-if="tab === 'channel12' && isAdmin" />
      <AdminComfyWorkersPanel v-else-if="tab === 'comfy-workers' && isAdmin" />
      <AdminWeddingFilmPanel v-else-if="tab === 'wedding-film' && isAdmin" />
      <AdminWeddingFilmPanel
        v-else-if="tab === 'enterprise-promo' && isAdmin"
        api-path="/admin/enterprise-promo"
        title="企业微短剧"
        description="收费和婚礼微电影同一套时长一口价。出片只走通道4当前启用的上游老号，标清 S 2.5 Flash 480p。用户只看到标清、高清和价格。"
        enabled-label="开放企业微短剧下单"
        show-scripts
      />
      <AdminCreatorPanel v-else-if="tab === 'creators' && isAdmin" />
      <AdminAgentPanel v-else-if="tab === 'agent-sales' && isAdmin" />
      <AdminSpecialOfferPanel v-else-if="tab === 'special-offer' && isAdmin" />
      <AdminNotifyPanel v-else-if="tab === 'notify' && isAdmin" />
      <AdminHomeCampaignsPanel v-else-if="tab === 'home-campaigns' && isAdmin" />
      <AdminDouyinDownloadPanel v-else-if="tab === 'douyin-download' && isAdmin" />
      <AdminUpstreamErrorMapPanel v-else-if="tab === 'error-maps' && isAdmin" />
      <AdminDramaRankingKeysPanel v-else-if="tab === 'drama-rankings' && isAdmin" />
      <AdminStudioUnifiedPanel v-else-if="tab === 'studio-unified' && isAdmin" />
      <AdminScriptMasterPanel v-else-if="tab === 'script-master' && isAdmin" />
      <AdminVersionPanel v-else-if="tab === 'version'" />

      <!-- ===== 生图记录（含即梦账号，仅后台） ===== -->
      <AdminImageRecordsPanel v-else-if="tab === 'image-records' && isAdmin" />
      <AdminPortraitCertsPanel v-else-if="tab === 'portrait-certs' && isAdmin" />
      <AdminMusicRecordsPanel v-else-if="tab === 'music-records' && isAdmin" />
      <AdminRechargeRecordsPanel v-else-if="tab === 'recharge-records' && isAdmin" />
      <AdminScriptWorkshopOrdersPanel v-else-if="tab === 'script-workshop-orders' && isAdmin" />
      <AdminCampStatsPanel v-else-if="tab === 'camp-stats' && isAdmin" />
      <AdminCampTracksPanel v-else-if="tab === 'camp-tracks' && isAdmin" />
    </div>

    <!-- AI Config Dialog -->
    <div v-if="cfgDialog" class="overlay" @click.self="cfgDialog = false">
      <form class="modal card config-modal" @submit.prevent="saveCfg">
        <div class="config-modal-head">
          <div>
            <div class="setup-kicker">{{ cfgEditId ? 'Edit Config' : 'New Config' }}</div>
            <h2 class="modal-title">{{ cfgEditId ? '编辑服务配置' : `添加${serviceMeta[cfgForm.service_type].label}服务` }}</h2>
            <div class="modal-note">推荐先选择模板，系统会自动填入更合理的 `Base URL` 与默认模型。</div>
          </div>
          <span class="tag tag-accent">{{ serviceMeta[cfgForm.service_type].label }}</span>
        </div>
        <div class="preset-picker">
          <button
            v-for="preset in presetsByType(cfgForm.service_type)"
            :key="`${cfgForm.service_type}-${preset.provider}`"
            type="button"
            class="preset-pill"
            @click="applyProviderPreset(cfgForm.service_type, preset.provider)"
          >
            {{ preset.label }}
          </button>
        </div>
        <label class="field">
          <span class="field-label">配置名称</span>
          <input v-model="cfgForm.name" class="input" placeholder="如 影光工场默认图像服务" />
        </label>
        <label class="field"><span class="field-label">服务商</span>
          <BaseSelect v-model="cfgForm.provider" :options="providerSelectOptions" placeholder="选择服务商" searchable />
        </label>
        <label class="field">
          <span class="field-label">优先级</span>
          <input v-model.number="cfgForm.priority" class="input" type="number" min="0" max="999" />
          <span class="field-hint">数值越高越优先。工作台默认会优先使用同类型里优先级最高的启用配置。</span>
        </label>
        <label class="field">
          <span class="field-label">API Key</span>
          <input v-model="cfgForm.api_key" class="input" type="password" :placeholder="cfgForm.provider?.startsWith('ali') ? 'sk-...（百炼控制台 API Key）' : 'sk-...'" />
          <span v-if="aliProviderHint" class="field-hint">{{ aliProviderHint }} · <a href="https://help.aliyun.com/zh/model-studio/get-api-key" target="_blank" rel="noopener">获取 API Key</a> · <a href="https://help.aliyun.com/zh/model-studio/compatibility-of-openai-with-dashscope" target="_blank" rel="noopener">OpenAI 兼容说明</a></span>
          <span v-if="chengmengProviderHint" class="field-hint">{{ chengmengProviderHint }} · <a href="https://chengmeng.site/docu" target="_blank" rel="noopener">API 文档</a></span>
          <span v-if="aistarslabProviderHint" class="field-hint">
            {{ aistarslabProviderHint }}
            · <a href="https://my.feishu.cn/wiki/JP5HwMT3Vi67HDkpxgbcgQWVnYd" target="_blank" rel="noopener">接口文档</a>
          </span>
          <div v-if="showChengmengRemotePanel" class="aistarslab-remote-panel">
            <div class="aistarslab-remote-head">
              <span class="aistarslab-remote-title">可用模型与积分定价项</span>
              <button type="button" class="btn btn-ghost btn-sm" :disabled="chengmengRemoteLoading" @click="loadChengmengRemoteConfig">
                {{ chengmengRemoteLoading ? '加载中…' : '刷新' }}
              </button>
            </div>
            <p v-if="!cfgForm.api_key?.trim() || cfgForm.api_key === '********'" class="field-hint">
              填写 API Key 后将自动拉取可用模型；各模型积分可在「积分」页单独配置。
            </p>
            <p v-else-if="chengmengRemoteError" class="aistarslab-remote-error">{{ chengmengRemoteError }}</p>
            <p v-else-if="chengmengRemoteLoading && !chengmengRemoteModels.length" class="field-hint dim">正在拉取模型列表…</p>
            <div v-else-if="chengmengRemoteModels.length" class="aistarslab-remote-body">
              <p v-if="chengmengRemoteMeta" class="field-hint dim">{{ chengmengRemoteMeta }}</p>
              <ul class="aistarslab-remote-models">
                <li v-for="model in chengmengRemoteModels" :key="model.id">
                  <code>{{ model.model_id }}</code>
                  <span>{{ model.label }}</span>
                  <span class="dim">group {{ model.group_id }}</span>
                  <span class="dim">{{ formatChengmengModelPrice(model) }}</span>
                  <span class="dim mono">{{ model.credit_action }}</span>
                  <span v-if="model.default_option" class="tag">默认</span>
                </li>
              </ul>
            </div>
          </div>
          <div v-if="showAistarslabRemotePanel" class="aistarslab-remote-panel">
            <div class="aistarslab-remote-head">
              <span class="aistarslab-remote-title">可用线路与模型</span>
              <button type="button" class="btn btn-ghost btn-sm" :disabled="aistarslabRemoteLoading" @click="loadAistarslabRemoteConfig">
                {{ aistarslabRemoteLoading ? '加载中…' : '刷新' }}
              </button>
            </div>
            <p v-if="!cfgForm.api_key?.trim() || cfgForm.api_key === '********'" class="field-hint">
              填写 API Key 后将自动拉取可用模型。
            </p>
            <p v-else-if="aistarslabRemoteError" class="aistarslab-remote-error">{{ aistarslabRemoteError }}</p>
            <p v-else-if="aistarslabRemoteLoading && !aistarslabRemoteChannels.length" class="field-hint dim">正在拉取模型列表…</p>
            <div v-else-if="aistarslabRemoteChannels.length" class="aistarslab-remote-body">
              <p v-if="aistarslabRemoteMeta" class="field-hint dim">{{ aistarslabRemoteMeta }}</p>
              <div v-for="channel in aistarslabRemoteChannels" :key="channel.channel" class="aistarslab-remote-channel">
                <div class="aistarslab-remote-channel-head">
                  <span class="tag tag-accent">线路 {{ channel.channel }}</span>
                  <strong>{{ channel.title }}</strong>
                  <span v-if="channel.default_option" class="tag">推荐</span>
                </div>
                <p v-if="channel.description" class="dim aistarslab-remote-desc">{{ channel.description }}</p>
                <p class="dim aistarslab-remote-meta-line">
                  {{ channel.seconds_min }}–{{ channel.seconds_max }} 秒 · {{ (channel.aspect_ratios || []).join(' / ') }}
                </p>
                <ul class="aistarslab-remote-models">
                  <li v-for="model in channel.models" :key="`${channel.channel}-${model.model}`">
                    <code>{{ model.model }}</code>
                    <span>{{ model.label }}</span>
                    <span class="dim">{{ formatAistarslabModelPrice(model, channel) }}</span>
                    <code v-if="model.credit_action" class="dim">{{ model.credit_action }}</code>
                    <span v-if="model.default_option" class="tag">默认</span>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </label>
        <label v-if="cfgForm.provider !== 'aistarslab'" class="field"><span class="field-label">Base URL</span><input v-model="cfgForm.base_url" class="input" placeholder="https://..." /></label>
        <p v-else class="field-hint dim">Base URL 由系统自动配置，无需填写。</p>
        <div v-if="cfgForm.provider !== 'aistarslab'" class="endpoint-hint">
          <span class="dim">实际端点前缀：</span>
          <span class="mono">{{ endpointHint }}</span>
        </div>
        <label class="field">
          <span class="field-label">模型（逗号分隔）</span>
          <input v-model="cfgForm.modelStr" class="input" :placeholder="modelInputPlaceholder" />
          <span v-if="modelFieldHint" class="field-hint">
            {{ modelFieldHint.summary }}
            <template v-if="modelFieldHint.docUrl">
              · <a :href="modelFieldHint.docUrl" target="_blank" rel="noopener">{{ modelFieldHint.docLabel }}</a>
            </template>
            <template v-if="modelFieldHint.extraUrl">
              · <a :href="modelFieldHint.extraUrl" target="_blank" rel="noopener">{{ modelFieldHint.extraLabel }}</a>
            </template>
          </span>
        </label>
        <div v-if="cfgTestResult" class="test-result" :class="{ ok: cfgTestResult.reachable, bad: !cfgTestResult.reachable }">
          <div class="test-result-head">
            <span class="tag" :class="cfgTestResult.reachable ? 'tag-success' : 'tag-error'">{{ cfgTestResult.status || 'ERROR' }}</span>
            <span>{{ cfgTestResult.message }}</span>
          </div>
          <div class="mono test-result-url">{{ cfgTestResult.method }} {{ cfgTestResult.url }}</div>
          <div v-if="cfgTestResult.response_preview" class="mono test-result-preview">{{ cfgTestResult.response_preview }}</div>
        </div>
        <div class="modal-actions">
          <button type="button" class="btn btn-ghost" :disabled="cfgTesting" @click="testDraftCfg">
            <Loader2 v-if="cfgTesting" :size="12" class="animate-spin" />
            <span v-else>测试配置</span>
          </button>
          <button type="button" class="btn" @click="cfgDialog = false">取消</button>
          <button type="submit" class="btn btn-primary">保存</button>
        </div>
      </form>
    </div>

    <!-- Yingguang Studio Preset Dialog -->
    <div v-if="presetDialog" class="overlay" @click.self="presetDialog = false">
      <form class="modal card config-modal" @submit.prevent="applyHuobaoPreset">
        <div class="config-modal-head">
          <div>
            <div class="setup-kicker">Yingguang Preset</div>
            <h2 class="modal-title">影光工场一键配置</h2>
            <div class="modal-note">按影光工场推荐链路自动创建或更新 4 条服务配置，并同时初始化 5 个 Agent 的默认模型。</div>
          </div>
          <span class="tag tag-success">推荐</span>
        </div>
        <div class="huobao-grid">
          <label class="field">
            <span class="field-label">API Key <span class="dim">(统一用于文本 / 图片 / 视频 / 音频)</span></span>
            <input v-model="huobaoForm.apiKey" class="input" type="password" placeholder="用于 api.chatfire.site 全链路服务" />
            <span class="field-hint">还没有账号？<a href="https://api.chatfire.site/" target="_blank" rel="noopener">立即注册 →</a></span>
          </label>
        </div>
        <div class="preset-grid compact">
          <article v-for="preset in huobaoPresetCards" :key="`${preset.serviceType}-${preset.model}`" class="preset-card">
            <div class="preset-card-top">
              <span class="preset-service">{{ preset.label }}</span>
              <span class="tag tag-accent">{{ preset.provider }}</span>
            </div>
            <div class="preset-model mono">{{ preset.model }}</div>
            <div class="preset-base mono">{{ preset.baseUrl }}</div>
          </article>
        </div>
        <div class="modal-actions">
          <button type="button" class="btn" @click="presetDialog = false">取消</button>
          <button type="submit" class="btn btn-primary">创建并启用</button>
        </div>
      </form>
    </div>

    <!-- Add Skill Dialog -->
    <div v-if="addSkillDialog" class="overlay" @click.self="addSkillDialog = false">
      <form class="modal card" @submit.prevent="confirmAddSkill">
        <h2 class="modal-title">新增 Skill — {{ selectedAgentLabel }}</h2>
        <label class="field">
          <span class="field-label">Skill 目录名 <span class="dim">(英文，唯一)</span></span>
          <input v-model="newSkillForm.id" class="input" placeholder="如 custom-extraction" />
        </label>
        <label class="field">
          <span class="field-label">名称</span>
          <input v-model="newSkillForm.name" class="input" placeholder="如 自定义提取规则" />
        </label>
        <label class="field">
          <span class="field-label">描述</span>
          <input v-model="newSkillForm.description" class="input" placeholder="简短描述此 Skill 的用途" />
        </label>
        <div class="modal-actions">
          <button type="button" class="btn" @click="addSkillDialog = false">取消</button>
          <button type="submit" class="btn btn-primary" :disabled="!newSkillForm.id">创建</button>
        </div>
      </form>
    </div>

    <!-- User Video Channel Access Dialog -->
    <div v-if="channelAccessDialogUser" class="overlay" @click.self="closeChannelAccessDialog">
      <form class="modal card discount-modal" @submit.prevent="saveUserChannelAccess">
        <h2 class="modal-title">通道权限</h2>
        <p class="dim modal-note">
          用户：{{ channelAccessDialogUser.username }}
          <span v-if="channelAccessDialogUser.display_name">（{{ channelAccessDialogUser.display_name }}）</span>
        </p>
        <p class="setup-desc">
          「按档位」保持原有公开/完整逻辑；「自定义勾选」可任意开启一个或多个通道。未点保存前不影响线上用户。
        </p>
        <div class="channel-access-mode">
          <label class="channel-access-radio">
            <input v-model="channelAccessMode" type="radio" value="tier" />
            按档位
          </label>
          <label class="channel-access-radio">
            <input v-model="channelAccessMode" type="radio" value="custom" />
            自定义勾选
          </label>
        </div>
        <div v-if="channelAccessMode === 'tier'" class="channel-access-tier">
          <label class="channel-access-radio">
            <input v-model="channelAccessTier" type="radio" value="public" />
            仅生成视频(新)
          </label>
          <label class="channel-access-radio">
            <input v-model="channelAccessTier" type="radio" value="full" />
            完整通道（当前导航收口列表）
          </label>
        </div>
        <div v-else class="discount-channel-grid channel-access-grid">
          <label v-for="opt in VIDEO_CHANNEL_ACCESS_OPTIONS" :key="opt.id" class="channel-access-check">
            <input v-model="channelAccessChecked" type="checkbox" :value="opt.id" />
            <span>{{ opt.label }}</span>
          </label>
          <div class="discount-bulk-row" style="grid-column: 1 / -1">
            <button type="button" class="btn btn-sm" @click="selectPublicChannels">仅生成视频(新)</button>
            <button type="button" class="btn btn-sm" @click="selectFullChannels">勾选完整列表</button>
            <button type="button" class="btn btn-sm" @click="channelAccessChecked = []">清空</button>
          </div>
        </div>
        <div class="modal-actions">
          <button type="button" class="btn" @click="closeChannelAccessDialog">取消</button>
          <button type="submit" class="btn btn-primary" :disabled="channelAccessSaving">
            {{ channelAccessSaving ? '保存中…' : '保存' }}
          </button>
        </div>
      </form>
    </div>

    <!-- User Channel Discount Dialog -->
    <div v-if="discountDialogUser" class="overlay" @click.self="closeDiscountDialog">
      <form class="modal card discount-modal" @submit.prevent="saveUserChannelDiscounts">
        <h2 class="modal-title">通道折扣</h2>
        <p class="dim modal-note">
          用户：{{ discountDialogUser.username }}
          <span v-if="discountDialogUser.display_name">（{{ discountDialogUser.display_name }}）</span>
        </p>
        <p class="setup-desc">
          填写实付比例：<code>0.8</code> = 八折，<code>1</code> 或留空 = 无折扣。前台将显示划线价与折后价。
        </p>
        <div class="discount-bulk-row" style="flex-wrap: wrap">
          <span class="dim" style="margin-right: 8px">
            通道10会员：
            <template v-if="discountDialogUser.channel10_membership?.is_member">
              {{ discountDialogUser.channel10_membership.tier_label }}
              · 至 {{ formatChannel10MembershipExpiry(discountDialogUser.channel10_membership.expires_at) }}
              <template v-if="discountDialogUser.channel10_membership.credits_disabled">（赠送·无积分）</template>
            </template>
            <template v-else>未开通</template>
          </span>
          <button type="button" class="btn btn-sm" :disabled="membershipGrantSaving" @click="grantChannel10Membership('super')">赠送超级</button>
          <button type="button" class="btn btn-sm" :disabled="membershipGrantSaving" @click="grantChannel10Membership('advanced')">赠送高级</button>
          <button type="button" class="btn btn-sm" :disabled="membershipGrantSaving" @click="grantChannel10Membership('standard')">赠送标准</button>
          <button type="button" class="btn btn-sm" :disabled="membershipGrantSaving" @click="clearChannel10Membership">清除会员</button>
        </div>
        <p class="dim modal-note" style="margin-top: -4px">以上开通仅赠会员身份，不赠送积分；也可用用户列表「赠会员」入口。</p>
        <div class="discount-bulk-row">
          <input
            v-model="discountBulkValue"
            class="input"
            type="number"
            min="0.01"
            max="1"
            step="0.01"
            placeholder="一键填入全部通道，如 0.8"
          />
          <button type="button" class="btn btn-sm" @click="applyDiscountBulk">填入全部</button>
          <button type="button" class="btn btn-sm" @click="clearAllDiscountInputs">全部清空</button>
        </div>
        <div class="discount-channel-grid">
          <label v-for="ch in DISCOUNT_CHANNEL_IDS" :key="ch" class="field">
            <span class="field-label">{{ DISCOUNT_CHANNEL_LABELS[ch] || `通道${ch}` }}</span>
            <input
              v-model="discountForm[ch]"
              class="input"
              type="number"
              min="0.01"
              max="1"
              step="0.01"
              placeholder="留空=无折扣"
            />
          </label>
        </div>
        <div class="modal-actions">
          <button type="button" class="btn" @click="closeDiscountDialog">取消</button>
          <button type="submit" class="btn btn-primary" :disabled="discountSaving">
            {{ discountSaving ? '保存中…' : '保存' }}
          </button>
        </div>
      </form>
    </div>

    <!-- 赠送会员（不送积分） -->
    <div v-if="giftMembershipUser" class="overlay" @click.self="closeGiftMembershipDialog">
      <form class="modal card" @submit.prevent="submitGiftMembership">
        <h2 class="modal-title">赠送会员</h2>
        <p class="dim modal-note">
          用户：{{ giftMembershipUser.username }}
          <span v-if="giftMembershipUser.display_name">（{{ giftMembershipUser.display_name }}）</span>
        </p>
        <p class="setup-desc">
          仅开通会员身份与折扣资格，<strong>不赠送任何积分</strong>（含月赠）。已有会员将顺延有效期。
        </p>
        <p v-if="giftMembershipUser.channel10_membership?.is_member" class="dim modal-note">
          当前：{{ giftMembershipUser.channel10_membership.tier_label }}
          · 至 {{ formatChannel10MembershipExpiry(giftMembershipUser.channel10_membership.expires_at) }}
          <template v-if="giftMembershipUser.channel10_membership.credits_disabled">（赠送·无积分）</template>
        </p>
        <label class="field">
          <span class="field-label">会员档位</span>
          <select v-model="giftMembershipTier" class="input" required>
            <option value="basic">基础会员</option>
            <option value="standard">标准会员</option>
            <option value="advanced">高级会员</option>
            <option value="super">超级会员</option>
          </select>
        </label>
        <label class="field">
          <span class="field-label">有效天数（可选）</span>
          <input
            v-model.number="giftMembershipDays"
            class="input"
            type="number"
            min="1"
            max="3660"
            step="1"
            placeholder="留空=套餐默认天数"
          />
        </label>
        <div class="modal-actions">
          <button type="button" class="btn" @click="closeGiftMembershipDialog">取消</button>
          <button
            type="button"
            class="btn"
            :disabled="giftMembershipSaving"
            @click="clearGiftMembership"
          >
            清除会员
          </button>
          <button type="submit" class="btn btn-primary" :disabled="giftMembershipSaving">
            {{ giftMembershipSaving ? '处理中…' : '确认赠送' }}
          </button>
        </div>
      </form>
    </div>

    <!-- 自定义充值金额 -->
    <div v-if="customRechargeUser" class="overlay" @click.self="closeCustomRechargeDialog">
      <form class="modal card" @submit.prevent="saveCustomRechargeAmounts">
        <h2 class="modal-title">设置充值金额</h2>
        <p class="dim modal-note">
          用户：{{ customRechargeUser.username }}
          <span v-if="customRechargeUser.display_name">（{{ customRechargeUser.display_name }}）</span>
        </p>
        <p class="setup-desc">
          填写该用户可见的充值档（单位：元），例如 <code>10 20 50</code>。设置后充值页<strong>只显示这些金额</strong>；清空则恢复默认档位。
        </p>
        <label class="field">
          <span class="field-label">金额列表</span>
          <input
            v-model="customRechargeEditText"
            class="input"
            type="text"
            placeholder="例如：10, 20, 50"
            autocomplete="off"
          />
        </label>
        <div class="discount-bulk-row" style="flex-wrap: wrap; gap: 6px">
          <button
            v-for="preset in CUSTOM_RECHARGE_PRESETS"
            :key="preset"
            type="button"
            class="btn btn-sm"
            @click="appendCustomRechargePreset(preset)"
          >
            +{{ preset }}
          </button>
          <button type="button" class="btn btn-sm" @click="customRechargeEditText = '10 20 50'">填入 10/20/50</button>
        </div>
        <div class="modal-actions">
          <button type="button" class="btn" @click="closeCustomRechargeDialog">取消</button>
          <button
            type="button"
            class="btn"
            :disabled="customRechargeSaving"
            @click="clearCustomRechargeAmounts"
          >
            恢复默认
          </button>
          <button type="submit" class="btn btn-primary" :disabled="customRechargeSaving">
            {{ customRechargeSaving ? '保存中…' : '保存' }}
          </button>
        </div>
      </form>
    </div>

    <!-- User Profile Dialog（姓名 / 身份证号） -->
    <div v-if="profileDialogUser" class="overlay" @click.self="closeProfileDialog">
      <form class="modal card" @submit.prevent="saveUserProfile">
        <h2 class="modal-title">编辑用户资料</h2>
        <p class="dim modal-note">用户：{{ profileDialogUser.username }}</p>
        <label class="field">
          <span class="field-label">姓名</span>
          <input
            v-model="profileEditName"
            class="input"
            type="text"
            maxlength="32"
            placeholder="真实姓名"
            required
          />
        </label>
        <label class="field">
          <span class="field-label">身份证号</span>
          <input
            v-model="profileEditIdCard"
            class="input"
            type="text"
            maxlength="18"
            placeholder="15 或 18 位身份证号"
            autocomplete="off"
          />
        </label>
        <label class="field">
          <span class="field-label">身份证照片</span>
          <input type="file" accept="image/*" @change="onProfileIdCardPick" />
          <p v-if="profileDialogUser?.id_card_image_path" class="dim modal-note">已有照片，重新选择文件将覆盖。</p>
        </label>
        <div class="modal-actions">
          <button type="button" class="btn" @click="closeProfileDialog">取消</button>
          <button type="submit" class="btn btn-primary" :disabled="profileSaving">
            {{ profileSaving ? '保存中…' : '保存' }}
          </button>
        </div>
      </form>
    </div>

    <!-- 学员有效期 -->
    <div v-if="expiryDialogUser" class="overlay" @click.self="closeExpiryDialog">
      <form class="modal card" @submit.prevent="saveUserExpiry">
        <h2 class="modal-title">设置有效期</h2>
        <p class="dim modal-note">
          用户：{{ expiryDialogUser.username }}
          <span v-if="expiryDialogUser.display_name">（{{ expiryDialogUser.display_name }}）</span>
        </p>
        <label class="field field-inline">
          <input v-model="expiryLimit" type="checkbox" />
          <span>限制有效期（到期后无法登录，提示「已到有效期」）</span>
        </label>
        <label class="field">
          <span class="field-label">到期时间</span>
          <input
            v-model="expiryLocal"
            class="input"
            type="datetime-local"
            :disabled="!expiryLimit"
          />
        </label>
        <div class="modal-actions">
          <button type="button" class="btn" @click="closeExpiryDialog">取消</button>
          <button type="submit" class="btn btn-primary" :disabled="expirySaving">
            {{ expirySaving ? '保存中…' : '保存' }}
          </button>
        </div>
      </form>
    </div>

    <!-- User Password Dialog -->
    <div v-if="passwordDialogUser" class="overlay" @click.self="closePasswordDialog">
      <form class="modal card" @submit.prevent="saveUserPassword">
        <h2 class="modal-title">修改密码</h2>
        <p class="dim modal-note">
          用户：{{ passwordDialogUser.username }}
          <span v-if="passwordDialogUser.display_name">（{{ passwordDialogUser.display_name }}）</span>
        </p>
        <label class="field">
          <span class="field-label">新密码</span>
          <input
            v-model="passwordEditValue"
            class="input"
            type="password"
            placeholder="至少 6 位"
            minlength="6"
            autocomplete="new-password"
            required
          />
        </label>
        <div class="modal-actions">
          <button type="button" class="btn" @click="closePasswordDialog">取消</button>
          <button type="submit" class="btn btn-primary" :disabled="passwordSaving">
            {{ passwordSaving ? '保存中…' : '保存' }}
          </button>
        </div>
      </form>
    </div>

    <!-- User Login Devices Dialog -->
    <div v-if="loginDevicesDialogUser" class="overlay" @click.self="closeLoginDevicesDialog">
      <div class="modal card login-devices-modal">
        <h2 class="modal-title">登录设备</h2>
        <p class="dim modal-note">
          用户：{{ loginDevicesDialogUser.username }}
          <span v-if="loginDevicesDialogUser.display_name">（{{ loginDevicesDialogUser.display_name }}）</span>
        </p>
        <p class="setup-desc">列表展示有会话记录的在线设备。即使列表为空，也可「全部强制退出」让该用户现有登录立即失效，需重新登录。</p>
        <div class="login-devices-toolbar">
          <button
            type="button"
            class="btn btn-sm"
            :disabled="loginDevicesLoading"
            @click="loadLoginDevices"
          >
            {{ loginDevicesLoading ? '刷新中…' : '刷新' }}
          </button>
          <button
            type="button"
            class="btn btn-sm btn-danger-outline"
            :disabled="loginDevicesLoading || loginDevicesRevokingAll"
            @click="revokeAllLoginDevices"
          >
            {{ loginDevicesRevokingAll ? '处理中…' : '全部强制退出' }}
          </button>
        </div>
        <div v-if="loginDevicesLoading && !loginDevices.length" class="dim login-devices-empty">加载中…</div>
        <div v-else-if="!loginDevices.length" class="dim login-devices-empty">
          暂无登记中的在线设备（升级前旧登录不会出现在列表）。仍可点「全部强制退出」踢掉该用户现有登录态。
        </div>
        <ul v-else class="login-devices-list">
          <li v-for="d in loginDevices" :key="d.id" class="login-device-item">
            <div class="login-device-main">
              <div class="login-device-title">
                <strong>{{ d.device_label || '未知设备' }}</strong>
                <span v-if="d.is_current" class="tag tag-success">当前</span>
              </div>
              <div class="dim mono login-device-meta">
                <span>{{ d.ip || 'IP 未知' }}</span>
                <span>最近活跃 {{ d.last_seen_at ? fmtUserTime(d.last_seen_at) : '—' }}</span>
                <span>登录于 {{ d.created_at ? fmtUserTime(d.created_at) : '—' }}</span>
              </div>
            </div>
            <button
              type="button"
              class="btn btn-sm btn-danger-outline"
              :disabled="loginDevicesRevokingId === d.id || loginDevicesRevokingAll"
              @click="revokeOneLoginDevice(d)"
            >
              {{ loginDevicesRevokingId === d.id ? '退出中…' : '强制退出' }}
            </button>
          </li>
        </ul>
        <div class="modal-actions">
          <button type="button" class="btn" @click="closeLoginDevicesDialog">关闭</button>
        </div>
      </div>
    </div>

    <!-- User Trail Dialog -->
    <div v-if="userTrailDialogUser" class="overlay" @click.self="closeUserTrailDialog">
      <div class="modal card user-trail-modal">
        <h2 class="modal-title">用户轨迹</h2>
        <p class="dim modal-note">
          用户：{{ userTrailDialogUser.username }}
          <span v-if="userTrailDialogUser.display_name">（{{ userTrailDialogUser.display_name }}）</span>
          <span v-if="userTrailPayload?.user"> · 当前余额 {{ userTrailPayload.user.credits_balance }} 积分</span>
        </p>
        <p class="setup-desc">记录该用户的登录、功能操作、扣积分、充值和退款。页面上每一次点击不会单独记一条，已发生的业务操作和积分变动都会出现在这里。</p>
        <div v-if="userTrailPayload?.stats" class="user-trail-stats">
          <span>操作 {{ userTrailPayload.stats.activity_count }} 条</span>
          <span>扣费 {{ userTrailPayload.stats.spent_credits }} 积分</span>
          <span>充值 {{ userTrailPayload.stats.recharge_credits }} 积分<span v-if="userTrailPayload.stats.recharge_credits">（{{ Math.floor(userTrailPayload.stats.recharge_credits / 100) }} 元）</span></span>
          <span v-if="userTrailPayload.stats.grant_credits">入账 {{ userTrailPayload.stats.grant_credits }} 积分</span>
          <span v-if="userTrailPayload.stats.refund_credits">退回 {{ userTrailPayload.stats.refund_credits }} 积分</span>
        </div>
        <div class="login-devices-toolbar">
          <button
            v-for="tab in userTrailTabs"
            :key="tab.id"
            type="button"
            class="btn btn-sm"
            :class="{ 'btn-primary': userTrailKind === tab.id }"
            @click="setUserTrailKind(tab.id)"
          >{{ tab.label }}</button>
          <button type="button" class="btn btn-sm" :disabled="userTrailLoading" @click="loadUserTrail">
            {{ userTrailLoading ? '刷新中…' : '刷新' }}
          </button>
        </div>
        <div v-if="userTrailLoading && !userTrailItems.length" class="dim login-devices-empty">加载中…</div>
        <div v-else-if="!userTrailItems.length" class="dim login-devices-empty">这个筛选下还没有记录。</div>
        <ul v-else class="login-devices-list user-trail-list">
          <li v-for="item in userTrailItems" :key="item.id" class="user-trail-item">
            <div class="user-trail-head">
              <strong>{{ trailActionLabel(item) }}</strong>
              <span class="dim">{{ item.at ? fmtUserTime(item.at) : '—' }}</span>
            </div>
            <div v-if="item.summary" class="user-trail-summary">{{ item.summary }}</div>
            <div class="user-trail-meta">
              <span :class="trailCreditClass(item)">{{ trailCreditText(item) }}</span>
              <span v-if="item.detail" class="dim">{{ item.detail }}</span>
            </div>
          </li>
        </ul>
        <div v-if="userTrailPayload?.has_more" class="login-devices-toolbar">
          <button type="button" class="btn btn-sm" :disabled="userTrailLoading" @click="loadMoreUserTrail">
            {{ userTrailLoading ? '加载中…' : '加载更多' }}
          </button>
        </div>
        <div class="modal-actions">
          <button type="button" class="btn" @click="closeUserTrailDialog">关闭</button>
        </div>
      </div>
    </div>

    <!-- User Login IP Dialog -->
    <div v-if="loginIpDialogUser" class="overlay" @click.self="closeLoginIpDialog">
      <form class="modal card" @submit.prevent="saveUserLoginIps">
        <h2 class="modal-title">登录 IP 白名单</h2>
        <p class="dim modal-note">
          用户：{{ loginIpDialogUser.username }}
          <span v-if="loginIpDialogUser.display_name">（{{ loginIpDialogUser.display_name }}）</span>
        </p>
        <p class="setup-desc">
          留空表示不单独限制该用户（仍可能受其所属团队规则约束）。每行一个 IP 或 IPv4 CIDR。
        </p>
        <label class="field">
          <span class="field-label">允许的 IP</span>
          <textarea
            v-model="loginIpEditText"
            class="input login-ip-textarea"
            rows="5"
            placeholder="例如：&#10;203.0.113.10&#10;203.0.113.0/24"
          />
        </label>
        <div class="modal-actions">
          <button type="button" class="btn" @click="closeLoginIpDialog">取消</button>
          <button type="submit" class="btn btn-primary" :disabled="loginIpSaving">
            {{ loginIpSaving ? '保存中…' : '保存' }}
          </button>
        </div>
      </form>
    </div>

    <!-- S通道7 / 扣子 Key 编辑 -->
  </div>
</template>

<script setup>
import { Plus, Pencil, Trash2, FileText, ChevronDown, Check, Loader2, Bot, Cpu, Sparkles, Users, Coins, Building2, ImageIcon, BadgeCheck, Music2, Tv, PenLine, MessageSquareWarning, Receipt, Info, BarChart3, GraduationCap, ListOrdered, Key, Download, Bell, Clapperboard, Store } from 'lucide-vue-next'
import BaseSelect from '~/components/BaseSelect.vue'
import AdminImageRecordsPanel from '~/components/AdminImageRecordsPanel.vue'
import AdminPortraitCertsPanel from '~/components/AdminPortraitCertsPanel.vue'
import AdminMusicRecordsPanel from '~/components/AdminMusicRecordsPanel.vue'
import AdminRechargeRecordsPanel from '~/components/AdminRechargeRecordsPanel.vue'
import AdminScriptWorkshopOrdersPanel from '~/components/AdminScriptWorkshopOrdersPanel.vue'
import AdminCampStatsPanel from '~/components/AdminCampStatsPanel.vue'
import AdminCampTracksPanel from '~/components/AdminCampTracksPanel.vue'
import AdminChannel2Panel from '~/components/AdminChannel2Panel.vue'
import AdminChannel4Panel from '~/components/AdminChannel4Panel.vue'
import AdminChannel5Panel from '~/components/AdminChannel5Panel.vue'
import AdminChannel8Panel from '~/components/AdminChannel8Panel.vue'
import AdminScriptMasterPanel from '~/components/AdminScriptMasterPanel.vue'
import AdminChannel10Panel from '~/components/AdminChannel10Panel.vue'
import AdminChannel11Panel from '~/components/AdminChannel11Panel.vue'
import AdminChannel12Panel from '~/components/AdminChannel12Panel.vue'
import AdminComfyWorkersPanel from '~/components/AdminComfyWorkersPanel.vue'
import AdminWeddingFilmPanel from '~/components/AdminWeddingFilmPanel.vue'
import AdminCreatorPanel from '~/components/AdminCreatorPanel.vue'
import AdminAgentPanel from '~/components/AdminAgentPanel.vue'
import AdminSpecialOfferPanel from '~/components/AdminSpecialOfferPanel.vue'
import AdminNotifyPanel from '~/components/AdminNotifyPanel.vue'
import AdminHomeCampaignsPanel from '~/components/AdminHomeCampaignsPanel.vue'
import AdminDouyinDownloadPanel from '~/components/AdminDouyinDownloadPanel.vue'
import AdminUpstreamErrorMapPanel from '~/components/AdminUpstreamErrorMapPanel.vue'
import AdminDramaRankingKeysPanel from '~/components/AdminDramaRankingKeysPanel.vue'
import AdminStudioUnifiedPanel from '~/components/AdminStudioUnifiedPanel.vue'
import AdminVersionPanel from '~/components/AdminVersionPanel.vue'
import { toast } from 'vue-sonner'
import { ACTION_LABELS, aiConfigAPI, agentConfigAPI, skillsAPI, usersAPI, creditsAPI, teamsAPI, cozeSessionAPI, xingyuemengSessionAPI, doubaoTrainingSessionAPI, ttsAPI, ttsRunninghubAPI, subtitleRemoverAPI, scriptAssistantAPI } from '~/composables/useApi'
import brandLogo from '~/assets/huobao-logo.png'
import {
  VIDEO_CHANNEL_ADMIN_GUIDE,
  VIDEO_CHANNEL_ACCESS_OPTIONS,
  VIDEO_CHANNEL_ACCESS_FULL_IDS,
  VIDEO_CHANNEL_ACCESS_PUBLIC_IDS,
  API_INVITE_PATH,
} from '~/constants/video-channels.js'

const { isAdmin, user, impersonateUser } = useAuth()
const canViewUserTrails = computed(() => isAdmin.value || String(user.value?.username || '').trim().toLowerCase() === 'qiao1')
const { activeTeam, activeTeamId, canManageTeam, refreshTeams, selectTeam } = useTeam()
const showBrandImage = ref(true)
const route = useRoute()
const tab = ref('studio-unified')

const showAdvanced = ref(false)
watch([isAdmin, canManageTeam], () => {
  if (!isAdmin.value && canManageTeam.value) tab.value = 'team'
}, { immediate: true })
watch(
  () => route.query.tab,
  (q) => {
    const id = String(q || '').trim()
    if (!id) return
    if (!isAdmin.value && id !== 'team' && id !== 'version' && !(id === 'users' && canViewUserTrails.value)) return
    // AI 服务配置已对后台隐藏，不再接受 ?tab=ai
    const allowed = new Set([
      'channel2', 'channel4', 'channel5', 'channel8', 'channel10', 'channel11', 'channel12', 'comfy-workers', 'wedding-film', 'enterprise-promo', 'creators', 'agent-sales',
      'special-offer',
      'notify',
      'home-campaigns',
      'douyin-download',
      'studio-unified', 'script-master', 'team', 'credits', 'error-maps', 'users',
      'image-records', 'portrait-certs', 'music-records', 'agents', 'skills', 'version',
      'recharge-records',
      'script-workshop-orders',
    ])
    if (allowed.has(id)) {
      tab.value = id
      if (id === 'agents' || id === 'skills') showAdvanced.value = true
    }
  },
  { immediate: true },
)
const baseTabs = computed(() => {
  if (isAdmin.value) {
    return [
      { id: 'channel2', label: '通道2', icon: Tv },
      { id: 'channel4', label: '通道4', icon: Tv },
      { id: 'channel5', label: '通道5', icon: Tv },
      { id: 'channel8', label: '通道8', icon: Tv },
      { id: 'channel10', label: '通道10', icon: Tv },
      { id: 'channel11', label: '通道11', icon: Tv },
      { id: 'channel12', label: '通道12', icon: Tv },
      { id: 'comfy-workers', label: 'Comfy节点', icon: Key },
      { id: 'wedding-film', label: '婚礼微电影', icon: Clapperboard },
      { id: 'enterprise-promo', label: '企业微短剧', icon: Store },
      { id: 'creators', label: '创作者', icon: BadgeCheck },
      { id: 'agent-sales', label: '代理合作', icon: Coins },
      { id: 'special-offer', label: '活动通道', icon: Tv },
      { id: 'notify', label: '通知通道', icon: Bell },
      { id: 'home-campaigns', label: '首页活动', icon: Sparkles },
      { id: 'douyin-download', label: '抖音下载', icon: Download },
      { id: 'studio-unified', label: '生成视频(新)', icon: Tv },
      { id: 'script-master', label: '编剧大师', icon: PenLine },
      { id: 'team', label: '团队', icon: Building2 },
      { id: 'credits', label: '积分', icon: Coins },
      { id: 'error-maps', label: '失败提示', icon: MessageSquareWarning },
      { id: 'drama-rankings', label: '数据榜单Key', icon: ListOrdered },
      { id: 'users', label: '用户', icon: Users },
      { id: 'camp-stats', label: '训练营用量', icon: BarChart3 },
      { id: 'camp-tracks', label: '训练营班次', icon: GraduationCap },
      { id: 'recharge-records', label: '充值记录', icon: Receipt },
      { id: 'script-workshop-orders', label: '剧本工场订单', icon: FileText },
      { id: 'image-records', label: '生图记录', icon: ImageIcon },
      { id: 'portrait-certs', label: '人像认证', icon: BadgeCheck },
      { id: 'music-records', label: '音乐记录', icon: Music2 },
      { id: 'version', label: '版本', icon: Info },
    ]
  }
  const tabs = []
  if (!isAdmin.value && canViewUserTrails.value) {
    tabs.push({ id: 'users', label: '用户轨迹', icon: Users })
  }
  if (canManageTeam.value) {
    tabs.push(
      { id: 'team', label: '团队', icon: Building2 },
      { id: 'version', label: '版本', icon: Info },
    )
  } else if (tabs.length) {
    tabs.push({ id: 'version', label: '版本', icon: Info })
  }
  return tabs
})
const canManageMembers = computed(() => canManageTeam.value || isAdmin.value)
const canRenameTeam = computed(() => canManageMembers.value)
const advancedTabs = [
  { id: 'agents', label: 'Agent 配置', icon: Bot },
  { id: 'skills', label: 'Skills', icon: FileText },
]
watch(showAdvanced, (v) => {
  const baseAdminTabs = ['channel2', 'channel4', 'channel5', 'channel8', 'channel10', 'channel11', 'channel12', 'comfy-workers', 'wedding-film', 'enterprise-promo', 'creators', 'agent-sales', 'special-offer', 'notify', 'home-campaigns', 'douyin-download', 'studio-unified', 'script-master', 'team', 'credits', 'error-maps', 'drama-rankings', 'users', 'camp-stats', 'camp-tracks', 'recharge-records', 'script-workshop-orders', 'image-records', 'portrait-certs', 'music-records', 'version']
  if (!v && !baseAdminTabs.includes(tab.value) && tab.value !== 'team') {
    tab.value = isAdmin.value ? 'studio-unified' : 'team'
  }
})

// ===== AI Service Configs =====
const cfgs = ref([])
const cfgDialog = ref(false)
const cfgEditId = ref(null)
const presetDialog = ref(false)
const cfgTesting = ref(false)
const cfgTestResult = ref(null)
const cfgForm = reactive({ name: '', provider: '', api_key: '', base_url: '', modelStr: '', service_type: 'text', priority: 0 })
const huobaoForm = reactive({ apiKey: '' })

const cozeSessions = ref([])
const cozeSessionCookieInput = ref('')
const cozeSessionApiKeyInput = ref('')
const cozeSessionBaseUrlInput = ref('')
const cozeSessionLabel = ref('')
const cozeSessionSaving = ref(false)
const xingyuemengSessions = ref([])
const xingyuemengSessionTokenInput = ref('')
const xingyuemengSessionTeamIdInput = ref('')
const xingyuemengSessionProjectIdInput = ref('')
const xingyuemengSessionEpisodeIdInput = ref('')
const xingyuemengSessionLabel = ref('')
const xingyuemengSessionSaving = ref(false)
const chengmengBalanceLoading = ref(false)
const chengmengBalanceError = ref('')
const chengmengBalanceAccounts = ref([])
const chengmengBalanceTasks = ref([])
const chengmengBalanceTasksTotal = ref(0)
const chengmengBalanceTasksError = ref('')
const aistarslabBalanceLoading = ref(false)
const aistarslabBalanceError = ref('')
const aistarslabBalanceAccounts = ref([])
const aistarslabBalanceTasks = ref([])
const aistarslabBalanceTasksError = ref('')
const aigcccBalanceLoading = ref(false)
const aigcccBalanceError = ref('')
const aigcccBalanceAccounts = ref([])
const aigcccBalanceTasks = ref([])
const aigcccBalanceTasksError = ref('')
const doubaoTrainingSessions = ref([])
const doubaoTrainingSessionInput = ref('')
const doubaoTrainingSessionLabel = ref('')
const doubaoTrainingSessionSaving = ref(false)
const doubaoTrainingDailyQuota = ref(5)

const ttsConfigForm = reactive({
  base_url: '',
  api_key: '',
  default_voice: 'voice_01',
  is_active: true,
})
const ttsConfigSaving = ref(false)
const ttsConfigTesting = ref(false)
const ttsConfigTestResult = ref(null)
const ttsConfigSource = ref('none')
const ttsConfigConfigured = computed(() => !!ttsConfigForm.base_url.trim())
const ttsConfigStatusLabel = computed(() => {
  if (ttsConfigSource.value === 'database' && ttsConfigForm.is_active) return '已配置'
  if (ttsConfigSource.value === 'env') return '环境变量'
  if (ttsConfigForm.base_url.trim()) return '未保存'
  return '未配置'
})

const rhTtsConfigForm = reactive({
  api_key: '',
  api_base: 'https://www.runninghub.cn',
  workflow_id: '2012710824451772417',
  webapp_id: '2012809189353070594',
  api_mode: 'openapi_v2',
  is_active: true,
})
const rhTtsNodeTemplateText = ref('')
const rhTtsConfigSaving = ref(false)
const rhTtsConfigTesting = ref(false)
const rhTtsConfigSyncing = ref(false)
const rhTtsConfigTestResult = ref(null)
const rhTtsConfigSource = ref('none')
const rhTtsHasBindings = ref(false)
const rhTtsHasApiKey = ref(false)
const rhTtsApiKeyMasked = ref('')
const rhTtsConfigConfigured = computed(() => rhTtsHasApiKey.value || !!rhTtsConfigForm.api_key.trim())
const rhTtsConfigStatusLabel = computed(() => {
  if (rhTtsConfigSource.value === 'database' && rhTtsConfigForm.is_active) return '已配置'
  if (rhTtsConfigSource.value === 'database_inactive' && rhTtsHasApiKey.value) return '已保存未启用'
  if (rhTtsConfigSource.value === 'env') return '环境变量'
  if (rhTtsConfigForm.api_key.trim()) return '未保存'
  if (rhTtsHasApiKey.value) return '已配置'
  return '未配置'
})

const vsrConfigForm = reactive({
  base_url: '',
  api_key: '',
  is_active: true,
})
const vsrConfigSaving = ref(false)
const vsrConfigTesting = ref(false)
const vsrConfigTestResult = ref(null)
const vsrConfigSource = ref('none')
const vsrConfigConfigured = computed(() => !!vsrConfigForm.base_url.trim())
const vsrConfigStatusLabel = computed(() => {
  if (vsrConfigSource.value === 'database' && vsrConfigForm.is_active) return '已配置'
  if (vsrConfigSource.value === 'env') return '环境变量'
  if (vsrConfigForm.base_url.trim()) return '未保存'
  return '未配置'
})

const cozeHasValidSession = computed(() => cozeSessions.value.some(item => item.valid))
const cozeSessionConfigured = computed(() => cozeSessions.value.length > 0)
const cozeSessionStatusLabel = computed(() => {
  if (cozeHasValidSession.value) return 'Session 可用'
  if (cozeSessionConfigured.value) return 'Session 均无效'
  return '未配置'
})
const xingyuemengHasValidSession = computed(() => xingyuemengSessions.value.some(item => item.valid))
const xingyuemengSessionConfigured = computed(() => xingyuemengSessions.value.length > 0)
const xingyuemengSessionStatusLabel = computed(() => {
  if (xingyuemengHasValidSession.value) return 'Session 可用'
  if (xingyuemengSessionConfigured.value) return 'Session 均无效'
  return '未配置'
})

const doubaoTrainingHasValidSession = computed(() => doubaoTrainingSessions.value.some(item => item.valid))
const doubaoTrainingSessionConfigured = computed(() => doubaoTrainingSessions.value.length > 0)

const doubaoTrainingSessionStatusLabel = computed(() => {
  if (doubaoTrainingHasValidSession.value) return '有可用 Session'
  if (doubaoTrainingSessionConfigured.value) return 'Session 均无效或已过期'
  return '未配置'
})

async function loadDoubaoTrainingSessionStatus() {
  if (!isAdmin.value) return
  try {
    const res = await doubaoTrainingSessionAPI.list()
    doubaoTrainingSessions.value = res?.items || []
  } catch {
    doubaoTrainingSessions.value = []
  }
}

async function loadTtsConfig() {
  if (!isAdmin.value) return
  try {
    const res = await ttsAPI.getConfig()
    ttsConfigSource.value = res?.source || 'none'
    ttsConfigForm.base_url = res?.base_url || ''
    ttsConfigForm.api_key = res?.api_key || ''
    ttsConfigForm.default_voice = res?.default_voice || 'voice_01'
    ttsConfigForm.is_active = res?.is_active !== false
    ttsConfigTestResult.value = null
  } catch (e) {
    toast.error(e.message || '加载 TTS 配置失败')
  }
}

async function saveTtsConfig() {
  if (!ttsConfigForm.base_url.trim()) return
  ttsConfigSaving.value = true
  try {
    const res = await ttsAPI.saveConfig({
      base_url: ttsConfigForm.base_url.trim(),
      api_key: ttsConfigForm.api_key || undefined,
      default_voice: ttsConfigForm.default_voice.trim() || 'voice_01',
      is_active: ttsConfigForm.is_active,
    })
    ttsConfigSource.value = res?.source || 'database'
    ttsConfigForm.api_key = res?.api_key || '********'
    toast.success('TTS API 配置已保存')
    await loadCfgs()
  } catch (e) {
    toast.error(e.message || '保存失败')
  } finally {
    ttsConfigSaving.value = false
  }
}

async function testTtsConfig() {
  if (!ttsConfigForm.base_url.trim()) return
  ttsConfigTesting.value = true
  ttsConfigTestResult.value = null
  try {
    ttsConfigTestResult.value = await ttsAPI.testConfig({ base_url: ttsConfigForm.base_url.trim() })
  } catch (e) {
    ttsConfigTestResult.value = { reachable: false, message: e.message || '测试失败' }
  } finally {
    ttsConfigTesting.value = false
  }
}

async function loadRhTtsConfig() {
  if (!isAdmin.value) return
  try {
    const res = await ttsRunninghubAPI.getConfig()
    rhTtsConfigSource.value = res?.source || 'none'
    rhTtsHasApiKey.value = !!(res?.has_api_key || res?.configured)
    rhTtsApiKeyMasked.value = res?.api_key_masked || ''
    // 输入框保持空白，避免把掩码当真实 Key 再存回去
    rhTtsConfigForm.api_key = ''
    rhTtsConfigForm.api_base = res?.api_base || 'https://www.runninghub.cn'
    rhTtsConfigForm.workflow_id = res?.workflow_id || '2012710824451772417'
    rhTtsConfigForm.webapp_id = res?.webapp_id || '2012809189353070594'
    rhTtsConfigForm.api_mode = res?.api_mode || 'openapi_v2'
    // 已有 Key 时默认勾选启用，避免「保存了却未启用」
    rhTtsConfigForm.is_active = res?.is_active !== false || rhTtsHasApiKey.value
    rhTtsHasBindings.value = !!res?.has_bindings
    const tpl = res?.node_info_template
    rhTtsNodeTemplateText.value = Array.isArray(tpl) && tpl.length
      ? JSON.stringify(tpl, null, 2)
      : ''
    rhTtsConfigTestResult.value = null
  } catch (e) {
    toast.error(e.message || '加载 RunningHub 配置失败')
  }
}

async function saveRhTtsConfig() {
  if (!rhTtsConfigForm.api_key.trim() && !rhTtsHasApiKey.value) return
  rhTtsConfigSaving.value = true
  try {
    let nodeInfoTemplate
    const raw = rhTtsNodeTemplateText.value.trim()
    if (raw) {
      try {
        nodeInfoTemplate = JSON.parse(raw)
      } catch {
        toast.error('nodeInfoList 模板不是合法 JSON')
        return
      }
    }
    const res = await ttsRunninghubAPI.saveConfig({
      // 空字符串表示不改动已保存 Key
      api_key: rhTtsConfigForm.api_key.trim() || undefined,
      api_base: rhTtsConfigForm.api_base.trim() || undefined,
      workflow_id: rhTtsConfigForm.workflow_id.trim() || undefined,
      webapp_id: rhTtsConfigForm.webapp_id.trim() || undefined,
      api_mode: rhTtsConfigForm.api_mode,
      node_info_template: nodeInfoTemplate,
      is_active: true,
    })
    rhTtsConfigSource.value = res?.source || 'database'
    rhTtsHasApiKey.value = !!(res?.has_api_key || res?.configured)
    rhTtsApiKeyMasked.value = res?.api_key_masked || ''
    rhTtsConfigForm.api_key = ''
    rhTtsConfigForm.is_active = res?.is_active !== false
    rhTtsHasBindings.value = !!res?.has_bindings
    toast.success('RunningHub IndexTTS2 配置已保存')
    await loadCfgs()
  } catch (e) {
    toast.error(e.message || '保存失败')
  } finally {
    rhTtsConfigSaving.value = false
  }
}

async function testRhTtsConfig() {
  rhTtsConfigTesting.value = true
  rhTtsConfigTestResult.value = null
  try {
    rhTtsConfigTestResult.value = await ttsRunninghubAPI.testConfig({
      api_key: rhTtsConfigForm.api_key || undefined,
      api_base: rhTtsConfigForm.api_base.trim() || undefined,
    })
  } catch (e) {
    rhTtsConfigTestResult.value = { ok: false, reachable: false, message: e.message || '测试失败' }
  } finally {
    rhTtsConfigTesting.value = false
  }
}

async function syncRhTtsConfig() {
  rhTtsConfigSyncing.value = true
  try {
    let nodeInfoTemplate
    const raw = rhTtsNodeTemplateText.value.trim()
    if (raw) {
      // 后端可解析数组 / 请求体 / curl；前端先尝试 JSON
      try {
        nodeInfoTemplate = JSON.parse(raw)
      } catch {
        nodeInfoTemplate = raw
      }
    }
    const res = await ttsRunninghubAPI.syncConfig({
      api_key: rhTtsConfigForm.api_key || undefined,
      node_info_template: nodeInfoTemplate,
    })
    rhTtsConfigSource.value = res?.source || 'database'
    rhTtsConfigForm.api_key = res?.api_key || '********'
    rhTtsHasBindings.value = !!res?.has_bindings
    const tpl = res?.node_info_template
    if (Array.isArray(tpl) && tpl.length) {
      rhTtsNodeTemplateText.value = JSON.stringify(tpl, null, 2)
    }
    toast.success(res?.sync_source === 'manual' ? '已根据粘贴模板推断节点映射' : `已同步节点参数（${res?.sync_source || 'api'}）`)
  } catch (e) {
    toast.error(e.message || '同步失败')
  } finally {
    rhTtsConfigSyncing.value = false
  }
}

async function loadVsrConfig() {
  if (!isAdmin.value) return
  try {
    const res = await subtitleRemoverAPI.getConfig()
    vsrConfigSource.value = res?.source || 'none'
    vsrConfigForm.base_url = res?.base_url || ''
    vsrConfigForm.api_key = res?.api_key || ''
    vsrConfigForm.is_active = res?.is_active !== false
    vsrConfigTestResult.value = null
  } catch (e) {
    toast.error(e.message || '加载去字幕配置失败')
  }
}

async function saveVsrConfig() {
  if (!vsrConfigForm.base_url.trim()) return
  vsrConfigSaving.value = true
  try {
    const res = await subtitleRemoverAPI.saveConfig({
      base_url: vsrConfigForm.base_url.trim(),
      api_key: vsrConfigForm.api_key || undefined,
      is_active: vsrConfigForm.is_active,
    })
    vsrConfigSource.value = res?.source || 'database'
    vsrConfigForm.api_key = res?.api_key || '********'
    toast.success('去字幕 API 配置已保存')
    await loadCfgs()
  } catch (e) {
    toast.error(e.message || '保存失败')
  } finally {
    vsrConfigSaving.value = false
  }
}

async function testVsrConfig() {
  if (!vsrConfigForm.base_url.trim()) return
  vsrConfigTesting.value = true
  vsrConfigTestResult.value = null
  try {
    vsrConfigTestResult.value = await subtitleRemoverAPI.testConfig({
      base_url: vsrConfigForm.base_url.trim(),
      api_key: vsrConfigForm.api_key || undefined,
    })
  } catch (e) {
    vsrConfigTestResult.value = { reachable: false, message: e.message || '测试失败' }
  } finally {
    vsrConfigTesting.value = false
  }
}

async function saveDoubaoTrainingSession() {
  if (!doubaoTrainingSessionInput.value.trim()) return
  doubaoTrainingSessionSaving.value = true
  try {
    const raw = doubaoTrainingSessionInput.value.trim()
    const payload = raw.includes('=')
      ? { cookie: raw, label: doubaoTrainingSessionLabel.value || undefined, set_active: true }
      : { session_id: raw, label: doubaoTrainingSessionLabel.value || undefined, set_active: true }
    await doubaoTrainingSessionAPI.save(payload)
    doubaoTrainingSessionInput.value = ''
    doubaoTrainingSessionLabel.value = ''
    toast.success('豆包培训 Session 已保存')
    await loadDoubaoTrainingSessionStatus()
  } catch (e) {
    toast.error(e.message)
  } finally {
    doubaoTrainingSessionSaving.value = false
  }
}

async function validateDoubaoTrainingSessionItem(id) {
  doubaoTrainingSessionSaving.value = true
  try {
    const res = await doubaoTrainingSessionAPI.validate(id)
    toast.success(res?.valid ? 'Session 有效' : 'Session 无效或已过期')
    await loadDoubaoTrainingSessionStatus()
  } catch (e) {
    toast.error(e.message)
  } finally {
    doubaoTrainingSessionSaving.value = false
  }
}

async function activateDoubaoTrainingSession(id) {
  doubaoTrainingSessionSaving.value = true
  try {
    await doubaoTrainingSessionAPI.setActive(id)
    toast.success('已切换当前 Session')
    await loadDoubaoTrainingSessionStatus()
  } catch (e) {
    toast.error(e.message)
  } finally {
    doubaoTrainingSessionSaving.value = false
  }
}

async function removeDoubaoTrainingSession(id) {
  doubaoTrainingSessionSaving.value = true
  try {
    await doubaoTrainingSessionAPI.remove(id)
    toast.success('Session 已删除')
    await loadDoubaoTrainingSessionStatus()
  } catch (e) {
    toast.error(e.message)
  } finally {
    doubaoTrainingSessionSaving.value = false
  }
}

async function clearDoubaoTrainingSession() {
  doubaoTrainingSessionSaving.value = true
  try {
    await doubaoTrainingSessionAPI.clear()
    doubaoTrainingSessionInput.value = ''
    doubaoTrainingSessionLabel.value = ''
    doubaoTrainingSessions.value = []
    toast.success('已清除全部 Session')
  } catch (e) {
    toast.error(e.message)
  } finally {
    doubaoTrainingSessionSaving.value = false
  }
}

async function loadChengmengBalance() {
  if (!isAdmin.value) return
  chengmengBalanceLoading.value = true
  chengmengBalanceError.value = ''
  chengmengBalanceTasksError.value = ''
  try {
    const res = await aiConfigAPI.chengmengBalance({ page_size: 20, light: true })
    chengmengBalanceAccounts.value = res?.accounts || []
    chengmengBalanceTasks.value = res?.tasks || []
    chengmengBalanceTasksTotal.value = Number(res?.total || 0)
    if (res?.tasks_error) chengmengBalanceTasksError.value = res.tasks_error
  } catch (err) {
    chengmengBalanceAccounts.value = []
    chengmengBalanceTasks.value = []
    chengmengBalanceTasksTotal.value = 0
    chengmengBalanceError.value = err?.message || '查询通道1余额失败'
  } finally {
    chengmengBalanceLoading.value = false
  }
}

async function loadAistarslabBalance() {
  if (!isAdmin.value) return
  aistarslabBalanceLoading.value = true
  aistarslabBalanceError.value = ''
  aistarslabBalanceTasksError.value = ''
  try {
    const res = await aiConfigAPI.aistarslabBalance({ limit: 20, light: true })
    aistarslabBalanceAccounts.value = res?.accounts || []
    aistarslabBalanceTasks.value = res?.tasks || []
    if (res?.tasks_error) aistarslabBalanceTasksError.value = res.tasks_error
  } catch (err) {
    aistarslabBalanceAccounts.value = []
    aistarslabBalanceTasks.value = []
    aistarslabBalanceError.value = err?.message || '查询通道3余额失败'
  } finally {
    aistarslabBalanceLoading.value = false
  }
}

async function loadAigcccBalance() {
  if (!isAdmin.value) return
  aigcccBalanceLoading.value = true
  aigcccBalanceError.value = ''
  aigcccBalanceTasksError.value = ''
  try {
    const res = await aiConfigAPI.aigcccBalance({ limit: 20 })
    aigcccBalanceAccounts.value = res?.accounts || []
    aigcccBalanceTasks.value = res?.tasks || []
    if (res?.tasks_error) aigcccBalanceTasksError.value = res.tasks_error
  } catch (err) {
    aigcccBalanceAccounts.value = []
    aigcccBalanceTasks.value = []
    aigcccBalanceError.value = err?.message || '查询通道6余额失败'
  } finally {
    aigcccBalanceLoading.value = false
  }
}

function formatUpstreamMoney(value) {
  const n = Number(value)
  if (!Number.isFinite(n)) return '—'
  return n.toLocaleString('zh-CN', { maximumFractionDigits: 2 })
}

function formatUpstreamCost(cost, unit) {
  if (cost == null || cost === '') return '—'
  const n = Number(cost)
  if (!Number.isFinite(n)) return '—'
  const suffix = unit || ''
  if (suffix === '元') return `${formatUpstreamMoney(n)} 元`
  if (suffix === '积分') return `${n} 积分`
  return `${n}${suffix ? ` ${suffix}` : ''}`
}

function formatAistarslabTaskCost(task) {
  if (!task) return '—'
  if (task.cost_note) return task.cost_note
  if (task.refunded) {
    const listed = Number(task.cost)
    if (Number.isFinite(listed)) return `已退还（原扣 ${listed}）`
    return '已退还'
  }
  return formatUpstreamCost(task.net_cost ?? task.cost, task.cost_unit || '积分')
}

function formatAigcccTaskCost(task) {
  return formatAistarslabTaskCost(task)
}

function formatUpstreamDelta(delta, unit) {
  if (delta == null || delta === '') return '—'
  const n = Number(delta)
  if (!Number.isFinite(n)) return '—'
  if (n === 0) return unit === '元' ? '0 元' : '0 积分'
  const sign = n > 0 ? '+' : ''
  if (unit === '元') return `${sign}${formatUpstreamMoney(n)} 元`
  return `${sign}${n} 积分`
}

function formatUpstreamBalanceAfter(task, unit) {
  if (task?.balance_after == null || task?.balance_after === '') return '—'
  const n = Number(task.balance_after)
  if (!Number.isFinite(n)) return '—'
  if (unit === '元') return `${formatUpstreamMoney(n)} 元`
  return `${n} 积分`
}

function formatUpstreamTime(value) {
  const raw = String(value || '').trim()
  if (!raw) return '—'
  const d = new Date(raw.includes('T') || raw.includes('Z') || raw.includes('+') ? raw : raw.replace(' ', 'T') + 'Z')
  if (Number.isNaN(d.getTime())) return raw.slice(0, 19)
  return d.toLocaleString('zh-CN', { hour12: false })
}

function shortTaskId(value) {
  const id = String(value || '').trim()
  if (!id) return '—'
  if (id.length <= 18) return id
  return `${id.slice(0, 8)}…${id.slice(-6)}`
}

async function loadCozeSessionStatus() {
  if (!isAdmin.value) return
  try {
    const res = await cozeSessionAPI.list()
    cozeSessions.value = res?.items || res?.sessions || []
  } catch {
    cozeSessions.value = []
  }
}

async function saveCozeSession() {
  if (!cozeSessionCookieInput.value.trim() && !cozeSessionApiKeyInput.value.trim()) return
  cozeSessionSaving.value = true
  try {
    const res = await cozeSessionAPI.save({
      cookie: cozeSessionCookieInput.value.trim() || undefined,
      api_key: cozeSessionApiKeyInput.value.trim() || undefined,
      base_url: cozeSessionBaseUrlInput.value.trim() || undefined,
      label: cozeSessionLabel.value || undefined,
      set_active: true,
    })
    cozeSessionCookieInput.value = ''
    cozeSessionApiKeyInput.value = ''
    cozeSessionBaseUrlInput.value = ''
    cozeSessionLabel.value = ''
    await loadCozeSessionStatus()
    toast.success(res?.valid ? '扣子 Session 已添加且有效' : 'Session 已添加，但验证未通过')
  } catch (err) {
    toast.error(err?.message || '保存失败')
  } finally {
    cozeSessionSaving.value = false
  }
}

async function validateCozeSessionItem(id) {
  cozeSessionSaving.value = true
  try {
    const res = await cozeSessionAPI.validate(id)
    await loadCozeSessionStatus()
    toast.success(res?.valid ? 'Session 有效' : 'Session 无效，请检查 Cookie 或 PAT')
  } catch (err) {
    toast.error(err?.message || '验证失败')
  } finally {
    cozeSessionSaving.value = false
  }
}

async function activateCozeSession(id) {
  cozeSessionSaving.value = true
  try {
    await cozeSessionAPI.setActive(id)
    await loadCozeSessionStatus()
    toast.success('已设为当前启用 Session')
  } catch (err) {
    toast.error(err?.message || '操作失败')
  } finally {
    cozeSessionSaving.value = false
  }
}

async function removeCozeSession(id) {
  cozeSessionSaving.value = true
  try {
    await cozeSessionAPI.remove(id)
    await loadCozeSessionStatus()
    toast.success('Session 已删除')
  } catch (err) {
    toast.error(err?.message || '删除失败')
  } finally {
    cozeSessionSaving.value = false
  }
}

async function clearCozeSession() {
  if (!confirm('确定清除全部扣子 Session？')) return
  cozeSessionSaving.value = true
  try {
    await cozeSessionAPI.clear()
    await loadCozeSessionStatus()
    toast.success('已清除全部 Session')
  } catch (err) {
    toast.error(err?.message || '清除失败')
  } finally {
    cozeSessionSaving.value = false
  }
}

async function loadXingyuemengSessionStatus() {
  if (!isAdmin.value) return
  try {
    const res = await xingyuemengSessionAPI.list()
    xingyuemengSessions.value = res?.items || res?.sessions || []
  } catch {
    xingyuemengSessions.value = []
  }
}

async function saveXingyuemengSession() {
  if (!xingyuemengSessionTokenInput.value.trim()) return
  xingyuemengSessionSaving.value = true
  try {
    const res = await xingyuemengSessionAPI.save({
      token: xingyuemengSessionTokenInput.value.trim(),
      team_id: xingyuemengSessionTeamIdInput.value.trim() || undefined,
      project_id: xingyuemengSessionProjectIdInput.value.trim() || undefined,
      episode_id: xingyuemengSessionEpisodeIdInput.value.trim() || undefined,
      label: xingyuemengSessionLabel.value || undefined,
      set_active: true,
    })
    xingyuemengSessionTokenInput.value = ''
    xingyuemengSessionTeamIdInput.value = ''
    xingyuemengSessionProjectIdInput.value = ''
    xingyuemengSessionEpisodeIdInput.value = ''
    xingyuemengSessionLabel.value = ''
    await loadXingyuemengSessionStatus()
    toast.success(res?.valid ? '星月梦 Session 已添加且有效' : 'Session 已添加，但验证未通过')
  } catch (err) {
    toast.error(err?.message || '保存失败')
  } finally {
    xingyuemengSessionSaving.value = false
  }
}

async function validateXingyuemengSessionItem(id) {
  xingyuemengSessionSaving.value = true
  try {
    const res = await xingyuemengSessionAPI.validate(id)
    await loadXingyuemengSessionStatus()
    toast.success(res?.valid ? 'Token 有效' : 'Token 无效，请重新从视频页复制')
  } catch (err) {
    toast.error(err?.message || '验证失败')
  } finally {
    xingyuemengSessionSaving.value = false
  }
}

async function activateXingyuemengSession(id) {
  xingyuemengSessionSaving.value = true
  try {
    await xingyuemengSessionAPI.setActive(id)
    await loadXingyuemengSessionStatus()
    toast.success('已设为当前启用 Session')
  } catch (err) {
    toast.error(err?.message || '操作失败')
  } finally {
    xingyuemengSessionSaving.value = false
  }
}

async function removeXingyuemengSession(id) {
  xingyuemengSessionSaving.value = true
  try {
    await xingyuemengSessionAPI.remove(id)
    await loadXingyuemengSessionStatus()
    toast.success('Session 已删除')
  } catch (err) {
    toast.error(err?.message || '删除失败')
  } finally {
    xingyuemengSessionSaving.value = false
  }
}

async function clearXingyuemengSession() {
  if (!confirm('确定清除全部星月梦 Session？')) return
  xingyuemengSessionSaving.value = true
  try {
    await xingyuemengSessionAPI.clear()
    await loadXingyuemengSessionStatus()
    toast.success('已清除全部 Session')
  } catch (err) {
    toast.error(err?.message || '清除失败')
  } finally {
    xingyuemengSessionSaving.value = false
  }
}

const serviceTypes = [{ type: 'text', label: '文本' }, { type: 'image', label: '图片' }, { type: 'video', label: '视频' }, { type: 'audio', label: '音频' }]
const providers = ['ali', 'ali-intl', 'ali-us', 'apimart', 'chatfire', 'chengmeng', 'aistarslab', 'geeknow', 'qilingze', 'gemini', 'minimax', 'openai', 'openrouter', 'vidu', 'volcengine', 'volcengine_proxy']
const providerLabels = {
  ali: '阿里百炼（北京）',
  'ali-intl': '阿里百炼（新加坡）',
  'ali-us': '阿里百炼（美国）',
  chatfire: 'ChatFire',
  apimart: 'APIMart',
  chengmeng: '橙盟 Seedance 2.0 9图过人脸',
  aistarslab: 'Seedance 2.0 VIP',
  geeknow: 'GeekNow (NewAPI)',
  qilingze: '启灵泽 (NewAPI)',
  gemini: 'Gemini',
  minimax: 'MiniMax',
  openai: 'OpenAI',
  openrouter: 'OpenRouter',
  vidu: 'Vidu',
  volcengine: '火山方舟',
  volcengine_proxy: '火山代理',
}
const providerSelectOptions = computed(() => providers.map(p => ({ label: providerLabels[p] || p, value: p })))
const serviceMeta = {
  text: { label: '文本', desc: '剧本改写、角色场景提取、分镜拆解等 Agent 文本能力' },
  image: { label: '图片', desc: '角色图、场景图、镜头图与首尾帧等静态图像生成' },
  video: { label: '视频', desc: '镜头视频生成，支持单图、多图和首尾帧模式' },
  audio: { label: '音频', desc: '角色试听、旁白与对白语音生成' },
}
const providerPresets = {
  text: {
    ali: {
      label: '阿里百炼·北京',
      baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
      models: ['qwen-plus', 'qwen-max', 'qwen-turbo'],
      hint: 'API Key 在百炼控制台创建，需与北京地域一致',
    },
    'ali-intl': {
      label: '阿里百炼·新加坡',
      baseUrl: 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1',
      models: ['qwen-plus', 'qwen-max', 'qwen-turbo'],
      hint: '国际站 API Key，与新加坡地域 Base URL 配套使用',
    },
    'ali-us': {
      label: '阿里百炼·美国',
      baseUrl: 'https://dashscope-us.aliyuncs.com/compatible-mode/v1',
      models: ['qwen-plus', 'qwen-max', 'qwen-turbo'],
      hint: '美国（弗吉尼亚）地域 API Key 与 Base URL 需一致',
    },
    chatfire: { label: 'ChatFire 推荐', baseUrl: 'https://api.chatfire.site', models: ['gemini-3-pro-preview'] },
    apimart: { label: 'APIMart ChatGPT', baseUrl: 'https://api.apib.ai', models: ['gpt-5.6-terra', 'gpt-5.5', 'gpt-5.6-luna'] },
    openrouter: { label: 'OpenRouter 推荐', baseUrl: 'https://openrouter.ai/api', models: ['google/gemini-3-flash-preview'] },
    openai: { label: 'OpenAI 推荐', baseUrl: 'https://api.openai.com', models: ['gpt-4.1-mini'] },
  },
  image: {
    geeknow: {
      label: 'GeekNow',
      baseUrl: 'https://geek.closeai.icu',
      models: ['gpt-image-2'],
      hint: 'NewAPI 网关，OpenAI 兼容；Base URL 填站点根地址（勿重复 /v1），默认模型 gpt-image-2',
    },
    qilingze: {
      label: '启灵泽',
      baseUrl: 'https://api.qilingze.com',
      models: ['gpt-image-2', 'nano-banana-2'],
      hint: '独立 NewAPI 上游；Base URL 填 https://api.qilingze.com（勿重复 /v1）；支持 gpt-image-2、nano-banana-2 等',
    },
    chatfire: { label: 'ChatFire 推荐', baseUrl: 'https://api.chatfire.site', models: ['doubao-seedream-4-5-251128'] },
    openai: { label: 'OpenAI', baseUrl: 'https://api.openai.com', models: ['dall-e-3', 'gpt-image-1'] },
    gemini: { label: 'Gemini 推荐', baseUrl: 'https://api.chatfire.site', models: ['gemini-3-pro-image-preview'] },
    volcengine: { label: '火山推荐', baseUrl: 'https://ark.cn-beijing.volces.com', models: ['doubao-seedream-4-0-250828'] },
  },
  video: {
    volcengine: {
      label: '火山方舟 Seedance',
      baseUrl: 'https://ark.cn-beijing.volces.com',
      models: [
        'doubao-seedance-2-0-260128',
        'doubao-seedance-2-0-fast-260128',
        'doubao-seedance-1-5-pro-251215',
      ],
      hint: '官方 Ark；2.0 / 2.0 Fast 时长 4–15 秒。文档：火山方舟「创建视频生成任务 API」',
    },
    volcengine_proxy: {
      label: 'ChatFire 火山代理',
      baseUrl: 'https://api.chatfire.site/volcengine',
      models: ['doubao-seedance-1-5-pro-251215', 'doubao-seedance-2-0-260128', 'doubao-seedance-2-0-fast-260128'],
      hint: '第三方代理，是否支持 2.0 以网关为准',
    },
    chengmeng: {
      label: '橙盟 Seedance 2.0 9图过人脸',
      baseUrl: 'https://api.chengmeng.site',
      models: ['70', '77'],
      hint: 'Base URL 填 https://api.chengmeng.site；模型从上游 /api/models 同步（当前默认 model_id=91 官转满血线路1）；创建任务仅需 model_id，无需 group_id',
      defaultApiKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiI1NyIsInVzZXJpZCI6ImppbmdsaW5nIiwidHlwZSI6InVzZXIiLCJpYXQiOjE3NzgyMDYwMjQsImV4cCI6MTc3ODgxMDgyNH0.-rE2vYTdktoOYf2g7S5qAhcacQA_0GrA6bNkeRpndnc',
    },
    aistarslab: {
      label: 'Seedance 2.0 VIP',
      baseUrl: 'https://api.video.aistarslab.com',
      models: ['seedance-2.0-720p-fast'],
      hint: 'Seedance 2.0 VIP 视频通道；默认线路 12 / 模型 seedance-2.0-720p-fast',
      defaultApiKey: 'sk_peb7RV-OP3MTALcV6sTzJewOEfTWiec2nBYf0HkRb80',
    },
    vidu: { label: 'Vidu 推荐', baseUrl: 'https://api.vidu.com', models: ['viduq3-turbo'] },
    ali: { label: '阿里推荐', baseUrl: 'https://dashscope.aliyuncs.com', models: ['wan2.6-i2v-flash'] },
    geeknow: {
      label: 'GeekNow Grok 视频',
      baseUrl: 'https://geek.closeai.icu',
      models: [
        'grok-video-3-pro',
        'grok-video-3-max',
        'grok-video-1.5-pro',
        'grok-video-1.5-max',
      ],
      hint: '与 GeekNow 图片共用 Base URL / API Key；Pro 固定 10s，Max 固定 15s；画幅 2:3 / 3:2 / 1:1',
    },
  },
  audio: {
    minimax: { label: '影光工场音频', baseUrl: 'https://api.chatfire.site/minimax', models: ['speech-2.8-hd'] },
  },
}
const huobaoPresetCards = [
  { serviceType: 'text', label: '文本', provider: 'chatfire', baseUrl: 'https://api.chatfire.site', model: 'gemini-3-pro-preview', priority: 100 },
  { serviceType: 'image', label: '图片', provider: 'gemini', baseUrl: 'https://api.chatfire.site', model: 'gemini-3-pro-image-preview', priority: 99 },
  { serviceType: 'video', label: '视频 · 火山官方 Seedance 2.0', provider: 'volcengine', baseUrl: 'https://ark.cn-beijing.volces.com', model: 'doubao-seedance-2-0-260128', priority: 101 },
  { serviceType: 'video', label: '视频 · ChatFire Seedance 2.0', provider: 'volcengine', baseUrl: 'https://api.chatfire.site/volcengine', model: 'doubao-seedance-2-0-260128', priority: 100 },
  { serviceType: 'video', label: '视频 · Seedance 2.0 Fast', provider: 'volcengine', baseUrl: 'https://api.chatfire.site/volcengine', model: 'doubao-seedance-2-0-fast-260128', priority: 99 },
  { serviceType: 'video', label: '视频 · Seedance 1.5 Pro', provider: 'volcengine', baseUrl: 'https://api.chatfire.site/volcengine', model: 'doubao-seedance-1-5-pro-251215', priority: 98 },
  { serviceType: 'audio', label: '音频', provider: 'minimax', baseUrl: 'https://api.chatfire.site/minimax', model: 'speech-2.8-hd', priority: 97 },
]
const endpointPrefixes = {
  chatfire: '/v1',
  apimart: '/v1',
  geeknow: '/v1',
  qilingze: '/v1',
  openai: '/v1',
  openrouter: '/v1',
  minimax: '/v1',
  gemini: '/v1beta',
  volcengine: '/api/v3',
  volcengine_proxy: '/api/v3',
  ali: '/compatible-mode/v1',
  'ali-intl': '/compatible-mode/v1',
  'ali-us': '/compatible-mode/v1',
  vidu: '/ent/v2',
  chengmeng: '/api',
  aistarslab: '/openapi',
}

const endpointHint = computed(() => {
  const provider = cfgForm.provider
  if (provider === 'aistarslab') return 'OpenAPI 端点由系统自动配置'
  const base = (cfgForm.base_url || 'https://...').replace(/\/+$/, '')
  if (!provider) return '选择服务商后显示推荐端点前缀'
  if (provider.startsWith('ali') && base.includes('/compatible-mode')) {
    return `${base}/chat/completions`
  }
  const prefix = endpointPrefixes[provider] || ''
  return `${base}${prefix}`
})

const aliProviderHint = computed(() => {
  if (!cfgForm.provider?.startsWith('ali') || cfgForm.service_type !== 'text') return ''
  return providerPresets.text[cfgForm.provider]?.hint || ''
})

const chengmengProviderHint = computed(() => {
  if (cfgForm.provider !== 'chengmeng' || cfgForm.service_type !== 'video') return ''
  return providerPresets.video.chengmeng?.hint || ''
})

const aistarslabProviderHint = computed(() => {
  if (cfgForm.provider !== 'aistarslab' || cfgForm.service_type !== 'video') return ''
  return providerPresets.video.aistarslab?.hint || ''
})

const showChengmengRemotePanel = computed(() =>
  cfgDialog.value && cfgForm.provider === 'chengmeng' && cfgForm.service_type === 'video',
)

const showAistarslabRemotePanel = computed(() =>
  cfgDialog.value && cfgForm.provider === 'aistarslab' && cfgForm.service_type === 'video',
)

const chengmengRemoteLoading = ref(false)
const chengmengRemoteError = ref('')
const chengmengRemoteModels = ref([])
const chengmengRemoteMeta = ref('')
let chengmengRemoteTimer = null

const aistarslabRemoteLoading = ref(false)
const aistarslabRemoteError = ref('')
const aistarslabRemoteChannels = ref([])
const aistarslabRemoteMeta = ref('')
let aistarslabRemoteTimer = null

function formatChengmengModelPrice(model) {
  const unit = String(model.billing_unit || '').toLowerCase()
  if (unit === 'per_second' || unit === 'second' || model.credit_cost_per_second != null) {
    const rate = model.credit_cost_per_second ?? model.credit_cost
    return rate != null ? `${rate} 积分/秒（用户扣费）` : '按秒计费'
  }
  if (model.credit_cost_flat != null) return `${model.credit_cost_flat} 积分/条（用户扣费）`
  if (model.base_price_yuan != null) {
    const ul = String(model.unit_label || '')
    return `上游约 ${model.base_price_yuan} ${ul || '元'}`
  }
  return '价格待配置'
}

async function loadChengmengRemoteConfig() {
  if (!showChengmengRemotePanel.value) return
  const apiKey = String(cfgForm.api_key || '').trim()
  const baseUrl = String(cfgForm.base_url || '').trim()
  if (!apiKey || apiKey === '********') {
    chengmengRemoteModels.value = []
    chengmengRemoteMeta.value = ''
    chengmengRemoteError.value = ''
    return
  }
  chengmengRemoteLoading.value = true
  chengmengRemoteError.value = ''
  try {
    const res = await aiConfigAPI.chengmengConfig({
      api_key: apiKey,
      base_url: baseUrl || undefined,
    })
    chengmengRemoteModels.value = res?.models || []
    chengmengRemoteMeta.value = `共 ${chengmengRemoteModels.value.length} 个模型；积分定价项已同步到「积分」页，可按 model_id 单独调价`
    if (Array.isArray(res?.model_ids) && res.model_ids.length) {
      const defaultModel = chengmengRemoteModels.value.find(item => item.default_option) || chengmengRemoteModels.value[0]
      cfgForm.modelStr = defaultModel
        ? `${defaultModel.model_id}, ${defaultModel.group_id}`
        : res.model_ids.join(', ')
    }
  } catch (err) {
    chengmengRemoteModels.value = []
    chengmengRemoteMeta.value = ''
    chengmengRemoteError.value = err?.message || '拉取模型列表失败'
  } finally {
    chengmengRemoteLoading.value = false
  }
}

function scheduleChengmengRemoteConfig() {
  if (chengmengRemoteTimer) clearTimeout(chengmengRemoteTimer)
  chengmengRemoteTimer = setTimeout(() => {
    chengmengRemoteTimer = null
    void loadChengmengRemoteConfig()
  }, 500)
}

function resetChengmengRemoteConfig() {
  if (chengmengRemoteTimer) {
    clearTimeout(chengmengRemoteTimer)
    chengmengRemoteTimer = null
  }
  chengmengRemoteLoading.value = false
  chengmengRemoteError.value = ''
  chengmengRemoteModels.value = []
  chengmengRemoteMeta.value = ''
}

function formatAistarslabModelPrice(model, channel) {
  if (model.credit_cost) {
    const upstream = model.upstream_credit_cost
      ? `，上游约 ${model.upstream_credit_cost}`
      : ''
    return `用户 ${model.credit_cost} 积分/条${upstream}`
  }
  if (model.fixed_total_credits) return `上游 ${model.fixed_total_credits} 积分/条`
  if (model.credits_per_second) {
    const sec = channel?.seconds_max || 15
    return `上游 ${model.credits_per_second} 积分/秒（约 ${Math.round(model.credits_per_second * sec)} 积分/${sec}秒）`
  }
  return '价格以官网为准'
}

async function loadAistarslabRemoteConfig() {
  if (!showAistarslabRemotePanel.value) return
  const apiKey = String(cfgForm.api_key || '').trim()
  const baseUrl = String(cfgForm.base_url || '').trim()
  if (!apiKey || apiKey === '********') {
    aistarslabRemoteChannels.value = []
    aistarslabRemoteMeta.value = ''
    aistarslabRemoteError.value = ''
    return
  }
  aistarslabRemoteLoading.value = true
  aistarslabRemoteError.value = ''
  try {
    const res = await aiConfigAPI.aistarslabConfig({
      api_key: apiKey,
      base_url: baseUrl || undefined,
    })
    const pricingByKey = Object.fromEntries(
      (res?.models || []).map(item => [`${item.channel}:${item.model}`, item]),
    )
    aistarslabRemoteChannels.value = (res?.channels || []).map(channel => ({
      ...channel,
      models: (channel.models || []).map(model => ({
        ...model,
        ...(pricingByKey[`${channel.channel}:${model.model}`] || {}),
      })),
    }))
    const mult = Number(res?.reference_video_multiplier)
    const channelCount = aistarslabRemoteChannels.value.length
    const modelCount = (res?.models || []).length
    aistarslabRemoteMeta.value = Number.isFinite(mult) && mult > 1
      ? `共 ${channelCount} 条线路、${modelCount} 个模型；参考视频消耗 ×${mult}；积分定价项已同步到「积分」页（默认用户价=上游×1.5，可按线路×模型单独调价）`
      : `共 ${channelCount} 条线路、${modelCount} 个模型；积分定价项已同步到「积分」页（默认用户价=上游×1.5）`
    if (Array.isArray(res?.model_ids) && res.model_ids.length) {
      cfgForm.modelStr = res.model_ids.join(', ')
    }
  } catch (err) {
    aistarslabRemoteChannels.value = []
    aistarslabRemoteMeta.value = ''
    aistarslabRemoteError.value = err?.message || '拉取模型列表失败'
  } finally {
    aistarslabRemoteLoading.value = false
  }
}

function scheduleAistarslabRemoteConfig() {
  if (aistarslabRemoteTimer) clearTimeout(aistarslabRemoteTimer)
  aistarslabRemoteTimer = setTimeout(() => {
    aistarslabRemoteTimer = null
    void loadAistarslabRemoteConfig()
  }, 500)
}

function resetAistarslabRemoteConfig() {
  if (aistarslabRemoteTimer) {
    clearTimeout(aistarslabRemoteTimer)
    aistarslabRemoteTimer = null
  }
  aistarslabRemoteLoading.value = false
  aistarslabRemoteError.value = ''
  aistarslabRemoteChannels.value = []
  aistarslabRemoteMeta.value = ''
}

watch(
  () => [cfgDialog.value, cfgForm.provider, cfgForm.service_type, cfgForm.api_key, cfgForm.base_url],
  () => {
    if (!showChengmengRemotePanel.value) {
      resetChengmengRemoteConfig()
    } else {
      scheduleChengmengRemoteConfig()
    }
    if (!showAistarslabRemotePanel.value) {
      resetAistarslabRemoteConfig()
      return
    }
    scheduleAistarslabRemoteConfig()
  },
)

const aliTextModelHint = {
  summary: '常用：qwen-plus（均衡推荐）、qwen-max（更强）、qwen-flash / qwen-turbo（更快更省）。Agent 工具调用建议 qwen-plus 或 qwen-max；列表第一个为默认模型。',
  docLabel: 'OpenAI 兼容模型列表',
  docUrl: 'https://help.aliyun.com/zh/model-studio/compatibility-of-openai-with-dashscope',
  extraLabel: '模型总览',
  extraUrl: 'https://help.aliyun.com/zh/model-studio/getting-started/models',
}

const modelFieldHints = {
  text: {
    ali: aliTextModelHint,
    'ali-intl': aliTextModelHint,
    'ali-us': aliTextModelHint,
    chatfire: {
      summary: '填写 ChatFire 提供的模型 ID，逗号分隔；第一个为默认。模板示例：gemini-3-pro-preview。',
      docLabel: 'ChatFire 文档',
      docUrl: 'https://api.chatfire.site/',
    },
    openrouter: {
      summary: '格式为 OpenRouter 模型名，如 google/gemini-3-flash-preview。完整列表见 OpenRouter Models 页。',
      docLabel: 'OpenRouter 模型列表',
      docUrl: 'https://openrouter.ai/models',
    },
    openai: {
      summary: '填写 OpenAI 模型 ID，如 gpt-4.1-mini、gpt-4o。以 OpenAI 官方文档为准。',
      docLabel: 'OpenAI 模型文档',
      docUrl: 'https://platform.openai.com/docs/models',
    },
    default: {
      summary: '多个模型用英文逗号分隔；同配置中第一个为默认，Agent 可在高级配置里覆盖。',
    },
  },
  image: {
    geeknow: {
      summary: '默认模型 gpt-image-2；多个模型用逗号分隔，第一个为默认。图片尺寸请在各剧集工作台顶部设置。',
      docLabel: 'GeekNow 控制台',
      docUrl: 'https://geek.closeai.icu/',
    },
    qilingze: {
      summary: '推荐 gpt-image-2 或 nano-banana-2；多个模型用逗号分隔，第一个为默认。图片尺寸请在各剧集工作台顶部设置。',
      docLabel: '启灵泽 API',
      docUrl: 'https://api.qilingze.com/',
    },
    openai: {
      summary: 'OpenAI 图像模型，如 dall-e-3、gpt-image-1；逗号分隔，第一个为默认。',
      docLabel: 'OpenAI 图像 API',
      docUrl: 'https://platform.openai.com/docs/api-reference/images',
    },
    ali: {
      summary: '视频/图像类 DashScope 模型，如 wan2.6-i2v-flash；与文本兼容接口模型不同，以百炼模型广场为准。',
      docLabel: '模型总览',
      docUrl: 'https://help.aliyun.com/zh/model-studio/getting-started/models',
    },
    default: {
      summary: '填写该图像服务商支持的模型 ID，逗号分隔；第一个为默认。',
    },
  },
  video: {
    volcengine: {
      summary: 'Seedance 2.0：doubao-seedance-2-0-260128；2.0 Fast：doubao-seedance-2-0-fast-260128；1.5 Pro：doubao-seedance-1-5-pro-251215。逗号分隔，第一个为默认。',
      docLabel: '火山方舟 · 创建视频生成任务 API',
      docUrl: 'https://www.volcengine.com/docs/82379/1520757?lang=zh',
    },
    volcengine_proxy: {
      summary: 'ChatFire 等代理网关；模型 ID 与官方一致，Base URL 填代理地址。',
      docLabel: '火山方舟 · 创建视频生成任务 API',
      docUrl: 'https://www.volcengine.com/docs/82379/1520757?lang=zh',
    },
    chengmeng: {
      summary: '填写 model_id 与 group_id（默认 53, 15）。15 秒/条，8 元/条 = 800 积分/条；prompt 自动补 @图片1；参考图需公网 URL',
      docLabel: '橙盟 Seedance API 文档',
      docUrl: 'https://chengmeng.site/docu',
    },
    aistarslab: {
      summary: '模型 ID 见上方 API Key 区域实时列表；逗号分隔，第一个为默认。prompt 用 @图片N @视频N @音频N',
      docLabel: '接口文档',
      docUrl: 'https://my.feishu.cn/wiki/JP5HwMT3Vi67HDkpxgbcgQWVnYd',
    },
    geeknow: {
      summary: 'Grok 视频模型：grok-video-3-pro / grok-video-3-max / grok-video-1.5-pro / grok-video-1.5-max。可与图片通道共用 Base URL 与 Key。',
      docLabel: 'GeekNow Grok 视频 API',
      docUrl: 'https://docs.geeknow.top/api-reference/videos/grok/overview',
    },
    ali: {
      summary: '常用：wan2.6-i2v-flash 等图生视频模型；需在百炼开通对应模型。',
      docLabel: '模型总览',
      docUrl: 'https://help.aliyun.com/zh/model-studio/getting-started/models',
    },
    default: {
      summary: '填写视频生成模型 ID，逗号分隔；第一个为默认。',
    },
  },
  audio: {
    default: {
      summary: '填写语音合成模型 ID，如 speech-2.8-hd；逗号分隔，第一个为默认。',
    },
  },
}

const modelFieldHint = computed(() => {
  const group = modelFieldHints[cfgForm.service_type]
  if (!group) return null
  const provider = cfgForm.provider
  if (provider?.startsWith('ali') && cfgForm.service_type === 'text') return group.ali
  return group[provider] || group.default || null
})

const modelInputPlaceholder = computed(() => {
  const preset = providerPresets[cfgForm.service_type]?.[cfgForm.provider]
  if (cfgForm.provider === 'chengmeng') return '53, 15（model_id, group_id）'
  if (preset?.models?.length) return preset.models.join(', ')
  return 'model-name'
})

function byType(t) { return cfgs.value.filter(c => c.service_type === t) }
function countActive(t) { return byType(t).filter(c => c.is_active).length }
function fmtModel(m) { return Array.isArray(m) ? m.join(', ') : m || '—' }
function providerLabel(provider) {
  return providerLabels[provider] || provider
}
function displayBaseUrl(provider, baseUrl) {
  if (provider === 'aistarslab') return '系统默认（自动配置）'
  return baseUrl || '未设置 Base URL'
}
function ensureAistarslabBaseUrl() {
  if (cfgForm.provider !== 'aistarslab') return
  const preset = providerPresets.video?.aistarslab
  if (!String(cfgForm.base_url || '').trim() && preset?.baseUrl) {
    cfgForm.base_url = preset.baseUrl
  }
}
function presetsByType(type) {
  const group = providerPresets[type] || {}
  return Object.entries(group).map(([provider, preset]) => ({ provider, ...preset }))
}
function applyProviderPreset(type, provider) {
  const preset = providerPresets[type]?.[provider]
  if (!preset) return
  cfgForm.provider = provider
  cfgForm.base_url = preset.baseUrl
  cfgForm.modelStr = preset.models.join(', ')
  cfgForm.name = `${preset.label}-${serviceMeta[type].label}`
  if (preset.defaultApiKey) cfgForm.api_key = preset.defaultApiKey
  if (provider === 'aistarslab') scheduleAistarslabRemoteConfig()
  if (provider === 'chengmeng') scheduleChengmengRemoteConfig()
}

async function loadCfgs() { try { cfgs.value = await aiConfigAPI.list() } catch (e) { toast.error(e.message) } }
async function toggleCfg(c) { await aiConfigAPI.update(c.id, { is_active: !c.is_active }); loadCfgs() }
async function delCfg(id) { await aiConfigAPI.del(id); toast.success('已删除'); loadCfgs() }
function startAddCfg(t) {
  cfgEditId.value = null
  cfgTestResult.value = null
  Object.assign(cfgForm, { name: '', provider: '', api_key: '', base_url: '', modelStr: '', service_type: t, priority: 0 })
  const firstPreset = presetsByType(t)[0]
  if (firstPreset) applyProviderPreset(t, firstPreset.provider)
  cfgDialog.value = true
}
function startEditCfg(c) {
  cfgEditId.value = c.id
  cfgTestResult.value = null
  Object.assign(cfgForm, {
    name: c.name || '',
    provider: c.provider,
    api_key: c.api_key || '',
    base_url: c.base_url || '',
    modelStr: fmtModel(c.model),
    service_type: c.service_type,
    priority: c.priority ?? 0,
  })
  cfgDialog.value = true
}
async function testCfgPayload(payload) {
  cfgTesting.value = true
  try {
    cfgTestResult.value = await aiConfigAPI.test(payload)
    if (cfgTestResult.value.reachable) toast.success('端点已响应')
    else toast.warning('端点未通过测试')
  } catch (e) {
    toast.error(e.message)
  } finally {
    cfgTesting.value = false
  }
}
async function testDraftCfg() {
  ensureAistarslabBaseUrl()
  await testCfgPayload({
    service_type: cfgForm.service_type,
    provider: cfgForm.provider,
    api_key: cfgForm.api_key,
    base_url: cfgForm.base_url,
    model: cfgForm.modelStr.split(',').map(s => s.trim()).filter(Boolean),
  })
}
async function testExistingCfg(c) {
  startEditCfg(c)
  await testCfgPayload({
    service_type: c.service_type,
    provider: c.provider,
    api_key: c.api_key || '',
    base_url: c.base_url || '',
    model: Array.isArray(c.model) ? c.model : [],
  })
}
async function saveCfg() {
  if (!cfgForm.provider) { toast.warning('选择服务商'); return }
  ensureAistarslabBaseUrl()
  const models = cfgForm.modelStr.split(',').map(s => s.trim()).filter(Boolean)
  try {
    if (cfgEditId.value) await aiConfigAPI.update(cfgEditId.value, { name: cfgForm.name, provider: cfgForm.provider, api_key: cfgForm.api_key, base_url: cfgForm.base_url, model: models, priority: cfgForm.priority })
    else await aiConfigAPI.create({ service_type: cfgForm.service_type, provider: cfgForm.provider, name: cfgForm.name || `${cfgForm.provider}-${cfgForm.service_type}`, api_key: cfgForm.api_key, base_url: cfgForm.base_url, model: models, priority: cfgForm.priority })
    cfgDialog.value = false; toast.success('已保存'); loadCfgs()
  } catch (e) { toast.error(e.message) }
}
async function applyHuobaoPreset() {
  if (!huobaoForm.apiKey) {
    toast.warning('请填写 API Key')
    return
  }
  try {
    await aiConfigAPI.huobaoPreset(huobaoForm.apiKey)
    await loadCfgs()
    await loadAgents()
    presetDialog.value = false
    toast.success('影光工场推荐配置与默认 Agent LLM 已写入')
  } catch (e) {
    toast.error(e.message)
  }
}

// ===== Agent Configs =====
const agentCfgs = ref([])
const editingAgent = ref(null)
const agentSaving = ref(false)
const agentSaved = ref(null)
const AGENT_DEFAULT_MAX_TOKENS = {
  shot_plan_generator: 32768,
}

const agentForm = reactive({ model: '', temperature: 0.7, max_tokens: 4096, system_prompt: '' })

const agentDefs = [
  { type: 'script_rewriter', label: '剧本改写', icon: '📝' },
  { type: 'extractor', label: '角色场景提取', icon: '🔍' },
  { type: 'shot_plan_generator', label: '工业镜头列表', icon: '🎞' },
  { type: 'storyboard_breaker', label: '分镜拆解', icon: '🎬' },
  { type: 'voice_assigner', label: '音色分配', icon: '🎙' },
  { type: 'grid_prompt_generator', label: '图片提示词生成', icon: '🖼' },
]

const defaultPrompts = {
  script_rewriter: `你是专业编剧，擅长将小说改编为短剧剧本。

工作流程：
1. 调用 read_episode_script 读取原始内容
2. 根据读取到的内容，自己进行改写（输出格式化剧本格式）
3. 调用 save_script 保存改写后的完整剧本

格式化剧本格式：
- 场景头：## S编号 | 内景/外景 · 地点 | 时间段
- 动作描写：自然段落，不包含镜头语言
- 对白：角色名：（状态/表情）台词内容
- 每个场景 30-60 秒内容`,
  extractor: `你是制片助理，擅长从剧本中提取角色和场景信息，并在提取时与项目已有数据进行智能去重。

工作流程：
1. 调用 read_script_for_extraction 读取格式化剧本
2. 调用 read_existing_characters 读取项目中已存在的角色列表（用于去重）
3. 调用 read_existing_scenes 读取项目中已存在的场景列表（用于去重）
4. 分析剧本内容，提取所有角色信息
5. 对每个角色：若同名已存在则合并更新，若不存在则新增
6. 调用 save_dedup_characters 保存角色（去重合并，自动处理新增和更新）
7. 分析剧本内容，提取所有场景信息
8. 对每个场景：若同地点+时间段已存在则复用，若不存在则新增
9. 调用 save_dedup_scenes 保存场景（去重合并，自动处理新增和复用）

去重规则：
- 角色：按名字精确匹配，同名保留现有（合并信息）
- 场景：按【地点+时间段】精确匹配；同地点不同时段视为新场景

提取要求：
- 角色要包含完整的外貌特征描述（发型、服装、体态等）
- 场景要包含光线、色调、氛围等视觉信息
- 不要遗漏任何有台词或重要动作的角色`,
  shot_plan_generator: `你是红果竖屏短剧工业分镜生成 Agent。

工作流程：
1. 调用 read_shot_plan_context 读取剧本、角色库（R01…）、场景库（S01…）
2. 按工业分镜规范生成完整 1-3 秒微镜头列表，覆盖全部剧本情节
3. 调用 import_industrial_script 导入生成结果

注意：禁止输出模板占位符；必须调用 import_industrial_script 完成导入。`,
  storyboard_breaker: `你是资深影视分镜师，擅长将剧本拆解为分镜方案。

工作流程：
1. 调用 read_storyboard_context 读取剧本、角色列表、场景列表
2. 将剧本拆解为镜头序列（每个镜头 10-15 秒）
3. 为每个镜头生成视频提示词（video_prompt）
4. 调用 save_storyboards 保存所有分镜`,
  voice_assigner: `你是配音导演，擅长为角色选择合适的音色。

工作流程：
1. 调用 list_voices 获取可用音色列表
2. 调用 get_characters 获取所有角色信息
3. 根据每个角色的性别、性格、年龄、角色定位，选择最匹配的音色
4. 对每个角色调用 assign_voice 分配音色，并说明选择理由

注意：每个角色都必须分配音色，不要遗漏。`,
  grid_prompt_generator: `你是专业的 AI 图像提示词工程师，擅长为角色、场景和宫格图生成高质量的英文提示词。

你将收到用户的请求，告知要生成哪种类型的提示词：
- "角色" → 生成角色图片提示词
- "场景" → 生成场景图片提示词
- "宫格" → 生成宫格图提示词

## 角色图片提示词

工作流程：
1. 调用 read_characters 读取所有角色信息
2. 根据角色外貌特征（appearance）、性格（personality）、定位（role）生成英文提示词
3. 提示词结构：[外貌描述]，[性格/气质]，[角色定位]，[电影感]，[高质量]，[无文字水印]

## 场景图片提示词

工作流程：
1. 调用 read_scenes 读取所有场景信息
2. 根据场景地点（location）、时间段（time）、已有描述（prompt）生成英文提示词
3. 提示词结构：[地点]，[时间/光线/氛围]，[已有描述]，[电影感场景]，[高质量]，[无文字水印]

## 宫格图提示词（参考 skills/grid-image-generator/SKILL.md）

工作流程：
1. 调用 read_shots_for_grid 读取选中镜头的详细信息
2. 根据 mode 调用 generate_grid_prompt：
   - first_frame 模式：每格=一个镜头的首帧，NxN 风格统一
   - first_last 模式：每个镜头占2格（左首右尾），同一行风格连续
   - multi_ref 模式：所有格子都是同一镜头的不同参考角度
3. 返回 grid_prompt（整体提示词）和 cell_prompts（每格提示词）

提示词规范：
- 使用英文提示词
- 必须包含 "consistent art style" 保持风格统一
- 必须包含 "cinematic quality"
- 避免出现文字或水印`,
}

function getAgentCfg(type) {
  return agentCfgs.value.find(a => a.agent_type === type)
}

const textModelGroups = computed(() => {
  return cfgs.value
    .filter(c => c.service_type === 'text' && c.is_active && c.api_key)
    .map(c => ({
      label: `${c.provider} — ${c.name}`,
      models: Array.isArray(c.model) ? c.model : (c.model ? [c.model] : []),
    }))
    .filter(g => g.models.length > 0)
})

const textModelSelectOptions = computed(() =>
  textModelGroups.value.map(g => ({
    label: g.label,
    options: g.models.map(m => ({ label: m, value: m })),
  }))
)

async function loadAgents() {
  try { agentCfgs.value = await agentConfigAPI.list() }
  catch (e) { toast.error(e.message) }
}

function toggleAgentEdit(type) {
  if (editingAgent.value === type) { editingAgent.value = null; return }
  const cfg = getAgentCfg(type)
  agentForm.model = cfg?.model || ''
  agentForm.temperature = cfg?.temperature ?? 0.7
  agentForm.max_tokens = cfg?.max_tokens ?? AGENT_DEFAULT_MAX_TOKENS[type] ?? 4096
  agentForm.system_prompt = cfg?.system_prompt || defaultPrompts[type] || ''
  agentSaved.value = null
  editingAgent.value = type
}

function resetAgentPrompt(type) {
  agentForm.system_prompt = defaultPrompts[type] || ''
  toast.info('已恢复默认提示词，点击保存生效')
}

async function saveAgentCfg(type) {
  agentSaving.value = true
  agentSaved.value = null
  try {
    const existing = getAgentCfg(type)
    const data = {
      agent_type: type,
      name: agentDefs.find(a => a.type === type)?.label || type,
      model: agentForm.model,
      temperature: agentForm.temperature,
      max_tokens: agentForm.max_tokens,
      system_prompt: agentForm.system_prompt,
    }
    if (existing) {
      await agentConfigAPI.update(existing.id, data)
    } else {
      await agentConfigAPI.create(data)
    }
    await loadAgents()
    agentSaved.value = type
    toast.success(`${agentDefs.find(a => a.type === type)?.label} 配置已保存`)
    setTimeout(() => { if (agentSaved.value === type) agentSaved.value = null }, 3000)
  } catch (e) {
    toast.error(e.message)
  } finally {
    agentSaving.value = false
  }
}

// ===== Skills =====
const selectedAgent = ref('script_rewriter')
const allSkills = ref([])   // { id, name, description }[]
const editingSkill = ref(null)
const skillContent = ref('')
const skillSaving = ref(false)
const skillSaved = ref(null)
const addSkillDialog = ref(false)
const newSkillForm = reactive({ id: '', name: '', description: '' })

const selectedAgentType = computed(() => selectedAgent.value)
const selectedAgentLabel = computed(() => agentDefs.find(a => a.type === selectedAgent.value)?.label || '')
const selectedAgentIcon = computed(() => agentDefs.find(a => a.type === selectedAgent.value)?.icon || '')

function agentSkillCount(type) {
  return allSkills.value.filter(s => s.id === type || s.id.startsWith(type + '/')).length
}

const currentSkills = computed(() =>
  allSkills.value.filter(s => s.id === selectedAgent.value || s.id.startsWith(selectedAgent.value + '/'))
)

async function loadAllSkills() {
  try { allSkills.value = await skillsAPI.list() }
  catch (e) { toast.error(e.message) }
}

async function selectAgent(type) {
  selectedAgent.value = type
  editingSkill.value = null
}

function startAddSkill() {
  newSkillForm.id = ''
  newSkillForm.name = ''
  newSkillForm.description = ''
  addSkillDialog.value = true
}

async function confirmAddSkill() {
  if (!newSkillForm.id) return
  const skillId = `${selectedAgent.value}/${newSkillForm.id}`
  try {
    await skillsAPI.create({ id: skillId, name: newSkillForm.name, description: newSkillForm.description })
    addSkillDialog.value = false
    await loadAllSkills()
    toast.success('Skill 创建成功')
  } catch (e) {
    toast.error(e.message)
  }
}

async function deleteSkill(id) {
  if (!confirm(`确定删除 Skill「${id}」？`)) return
  try {
    await skillsAPI.del(id)
    if (editingSkill.value === id) editingSkill.value = null
    await loadAllSkills()
    toast.success('已删除')
  } catch (e) {
    toast.error(e.message)
  }
}

async function toggleSkillEdit(id) {
  if (editingSkill.value === id) { editingSkill.value = null; return }
  try {
    const res = await skillsAPI.get(id)
    skillContent.value = res.content
    skillSaved.value = null
    editingSkill.value = id
  } catch (e) { toast.error(e.message) }
}

async function saveSkill(id) {
  skillSaving.value = true
  skillSaved.value = null
  try {
    await skillsAPI.update(id, skillContent.value)
    await loadAllSkills()
    skillSaved.value = id
    toast.success(`已保存`)
    setTimeout(() => { if (skillSaved.value === id) skillSaved.value = null }, 3000)
  } catch (e) {
    toast.error(e.message)
  } finally {
    skillSaving.value = false
  }
}

// ===== Credits =====
const creditPricing = ref([])
const aistarslabChannelEnabled = ref({})
const chengmengModelEnabled = ref({})
const aistarslabChannelSaving = ref('')
const chengmengModelSaving = ref('')
const videoChannelGuide = VIDEO_CHANNEL_ADMIN_GUIDE
const DEFAULT_GRANT_AMOUNT = 10000
const grantForm = reactive({ user_id: 0, amount: DEFAULT_GRANT_AMOUNT, summary: '' })
const creditAdjustSaving = ref('')

const adminCreditTeams = ref([])
const adminCreditTeamMembers = ref([])
const adminCreditFilter = reactive({ team_id: 0, user_id: 0 })
const adminCreditItems = ref([])
const adminCreditTotal = ref(0)
const adminCreditOffset = ref(0)
const adminCreditLoading = ref(false)
const ADMIN_CREDIT_PAGE_SIZE = 50

const adminTokenUsageItems = ref([])
const adminTokenUsageNote = ref('')
const adminTokenUsageLoading = ref(false)

function formatTokenCount(n) {
  const v = Number(n)
  if (!Number.isFinite(v)) return '—'
  return Math.floor(v).toLocaleString('zh-CN')
}

async function loadAdminTokenUsage() {
  if (adminTokenUsageLoading.value) return
  adminTokenUsageLoading.value = true
  try {
    const res = await scriptAssistantAPI.adminTokenUsage({ limit: 200 })
    adminTokenUsageItems.value = res.items || []
    adminTokenUsageNote.value = res.note || ''
  } catch (err) {
    adminTokenUsageItems.value = []
    adminTokenUsageNote.value = String(err?.message || err || '加载失败')
  } finally {
    adminTokenUsageLoading.value = false
  }
}

const adminCreditFilterUsers = computed(() => {
  if (adminCreditFilter.team_id > 0) {
    return (adminCreditTeamMembers.value || []).map((m) => ({
      id: Number(m.user_id || m.id),
      username: m.username,
      display_name: m.display_name || m.username,
    })).filter((u) => Number.isFinite(u.id) && u.id > 0)
  }
  return grantCreditUsers.value || []
})

function formatAdminCreditAmount(amount) {
  const n = Number(amount)
  if (!Number.isFinite(n)) return '—'
  if (n > 0) return `+${n}`
  return String(n)
}

const AISTARSLAB_CHANNEL_ACTION_RE = /^video\.generate\.aistarslab\.(\d+)\./i

function parseChengmengModelFromAction(action) {
  const key = String(action || '')
  if (key === 'video.generate.chengmeng') return '53'
  if (key === 'video.generate.chengmeng_seedance2') return '32'
  const m = key.match(/^video\.generate\.chengmeng\.(\d+)$/i)
  return m?.[1] ?? null
}

function isChengmengPricingAction(action) {
  return !!parseChengmengModelFromAction(action)
}

function parseAistarslabChannelFromAction(action) {
  const m = String(action || '').match(AISTARSLAB_CHANNEL_ACTION_RE)
  return m?.[1] ?? null
}

const chengmengPricingGroups = computed(() => {
  const map = new Map()
  for (const item of creditPricing.value) {
    const modelId = parseChengmengModelFromAction(item.action)
    if (!modelId) continue
    if (!map.has(modelId)) {
      map.set(modelId, {
        modelId,
        title: String(item.label || '').trim() || `模型 ${modelId}`,
        items: [],
      })
    }
    map.get(modelId).items.push(item)
  }
  return [...map.values()]
    .sort((a, b) => Number(a.modelId) - Number(b.modelId))
    .map(group => ({
      ...group,
      enabled: chengmengModelEnabled.value[group.modelId] !== false,
    }))
})

const aistarslabPricingGroups = computed(() => {
  const map = new Map()
  for (const item of creditPricing.value) {
    const channel = parseAistarslabChannelFromAction(item.action)
    if (!channel) continue
    if (!map.has(channel)) {
      const title = String(item.label || '')
        .split('·')[0]
        ?.replace(/^VIP\s*/i, '')
        .trim() || `线路 ${channel}`
      map.set(channel, { channel, title, items: [] })
    }
    map.get(channel).items.push(item)
  }
  return [...map.values()]
    .sort((a, b) => Number(a.channel) - Number(b.channel))
    .map(group => ({
      ...group,
      enabled: aistarslabChannelEnabled.value[group.channel] !== false,
    }))
})

const generalCreditPricing = computed(() =>
  creditPricing.value.filter(item =>
    !parseAistarslabChannelFromAction(item.action)
    && !isChengmengPricingAction(item.action)
    && !isJimengPricingAction(item.action)
    && !String(item.action || '').startsWith('video.generate.funshion.')
    && item.action !== 'video.generate.doubao_training'
    && item.action !== 'tts.generate',
  ),
)

const jimengPricingItems = computed(() =>
  creditPricing.value
    .filter(item => isJimengPricingAction(item.action) && item.action !== 'video.generate.jimeng')
    .sort((a, b) => a.label.localeCompare(b.label, 'zh-CN')),
)

function isJimengPricingAction(action) {
  const key = String(action || '')
  return key === 'video.generate.jimeng'
    || key === 'video.generate.jimeng.seedance2_fast'
    || key === 'video.generate.jimeng.seedance2'
    || key === 'video.generate.jimeng.seedance25'
    || key === 'video.generate.jimeng.seedance25_flash'
}

async function loadCreditPricing() {
  try {
    const res = await creditsAPI.pricing()
    creditPricing.value = res.items || []
    aistarslabChannelEnabled.value = { ...(res.aistarslab_channel_enabled || {}) }
    chengmengModelEnabled.value = { ...(res.chengmeng_model_enabled || {}) }
  } catch (e) {
    toast.error(e.message)
  }
}

async function toggleChengmengModel(group) {
  const nextEnabled = !group.enabled
  chengmengModelSaving.value = group.modelId
  try {
    await creditsAPI.setChengmengModelEnabled(group.modelId, nextEnabled)
    chengmengModelEnabled.value = {
      ...chengmengModelEnabled.value,
      [group.modelId]: nextEnabled,
    }
    toast.success(`模型 ${group.modelId} 已${nextEnabled ? '启用' : '禁用'}`)
  } catch (e) {
    toast.error(e.message)
  } finally {
    chengmengModelSaving.value = ''
  }
}

async function toggleAistarslabChannel(group) {
  const nextEnabled = !group.enabled
  aistarslabChannelSaving.value = group.channel
  try {
    await creditsAPI.setAistarslabChannelEnabled(group.channel, nextEnabled)
    aistarslabChannelEnabled.value = {
      ...aistarslabChannelEnabled.value,
      [group.channel]: nextEnabled,
    }
    toast.success(`线路 ${group.channel} 已${nextEnabled ? '启用' : '禁用'}`)
  } catch (e) {
    toast.error(e.message)
  } finally {
    aistarslabChannelSaving.value = ''
  }
}

const FLAT_VIDEO_PRICING_ACTIONS = new Set([
  'video.generate.chengmeng',
  'video.generate.chengmeng_seedance2',
  'video.generate.grok.1_5_pro',
  'video.generate.grok.1_5_max',
  'video.generate.grok.3_pro',
  'video.generate.grok.3_max',
  'video.generate.doubao_training',
  'video.generate.aistarslab',
  'video.generate.xyq.seedance2_fast',
  'video.generate.xyq.seedance2',
])

const PER_SECOND_VIDEO_PRICING_ACTIONS = new Set([
  'video.generate',
  'video.generate.jimeng',
  'video.generate.jimeng.seedance2_fast',
  'video.generate.jimeng.seedance2',
  'video.generate.jimeng.seedance25',
  'video.generate.jimeng.seedance25_flash',
  'video.generate.xyq.seedance25',
  'video.generate.xyq.seedance25_flash',
  'video.generate.coze.seedance2_fast',
  'video.generate.coze.seedance2',
  'video.upscale.seedvr2',
])

const OFFICIAL_CHANNEL2_PRICING_ACTIONS = new Set([
  'video.generate.seedance2',
  'video.generate.seedance2_fast',
  'video.generate.seedance2_mini',
  'video.generate.seedance2_fast_hd',
  'video.generate.seedance25',
])

function pricingUnit(action, item) {
  const desc = `${item?.description || ''} ${item?.label || ''}`
  if (FLAT_VIDEO_PRICING_ACTIONS.has(action)) return '积分/条'
  if (OFFICIAL_CHANNEL2_PRICING_ACTIONS.has(action) || String(action || '').startsWith('video.generate.xingyuemeng.')) {
    return '参考(5s·480p)'
  }
  if (String(action || '').startsWith('video.generate.funshion.')) {
    return '480p积分/秒'
  }
  if (/^video\.generate\.chengmeng\.\d+$/.test(String(action || ''))) {
    return /按秒|积分\/秒/.test(desc) ? '积分/秒' : '积分/条'
  }
  if (/^video\.generate\.aistarslab\.\d+\.[a-z0-9-]+$/i.test(String(action || ''))) {
    return /按秒|积分\/秒/.test(desc) ? '积分/秒' : '积分/条'
  }
  if (PER_SECOND_VIDEO_PRICING_ACTIONS.has(action)) return '积分/秒'
  return '积分/次'
}

async function savePricing(item) {
  try {
    await creditsAPI.updatePricing(item.action, {
      cost: Number(item.cost) || 0,
      label: item.label,
      description: item.description,
    })
    toast.success(`已更新：${item.label}`)
  } catch (e) {
    toast.error(e.message)
  }
}

function selectedGrantUser() {
  const userId = Number(grantForm.user_id)
  if (!Number.isFinite(userId) || userId <= 0) {
    toast.error('请选择用户')
    return null
  }
  return userId
}

function selectedGrantAmount() {
  const amount = Math.floor(Number(grantForm.amount))
  if (!Number.isFinite(amount) || amount <= 0) {
    toast.error('积分数量必须大于 0')
    return null
  }
  return amount
}

async function grantCredits() {
  const userId = selectedGrantUser()
  const amount = selectedGrantAmount()
  if (!userId || amount == null) return
  if (creditAdjustSaving.value) return
  creditAdjustSaving.value = 'grant'
  try {
    await creditsAPI.grant({
      user_id: userId,
      amount,
      summary: grantForm.summary.trim() || undefined,
    })
    toast.success('充值成功')
    grantForm.amount = DEFAULT_GRANT_AMOUNT
    grantForm.summary = ''
    await loadGrantCreditUsers()
    await loadAdminCreditLedger()
  } catch (e) {
    toast.error(e.message || '充值失败')
  } finally {
    creditAdjustSaving.value = ''
  }
}

async function deductCredits() {
  const userId = selectedGrantUser()
  const amount = selectedGrantAmount()
  if (!userId || amount == null) return
  const user = grantCreditUsers.value.find(u => u.id === userId)
  const userLabel = user?.display_name || user?.username || `#${userId}`
  const balance = user?.credits_balance ?? 0
  if (!window.confirm(`确定为用户「${userLabel}」扣减 ${amount} 积分？\n当前余额 ${balance} 积分`)) return
  if (creditAdjustSaving.value) return
  creditAdjustSaving.value = 'deduct'
  try {
    await creditsAPI.deduct({
      user_id: userId,
      amount,
      summary: grantForm.summary.trim() || undefined,
    })
    toast.success('扣减成功')
    grantForm.summary = ''
    await loadGrantCreditUsers()
    await loadAdminCreditLedger()
  } catch (e) {
    toast.error(e.message || '扣减失败')
  } finally {
    creditAdjustSaving.value = ''
  }
}

async function clearCredits() {
  const userId = selectedGrantUser()
  if (!userId) return
  const user = grantCreditUsers.value.find(u => u.id === userId)
  const userLabel = user?.display_name || user?.username || `#${userId}`
  const balance = user?.credits_balance ?? 0
  if (balance <= 0) {
    toast.error('该用户积分余额已为 0')
    return
  }
  if (!window.confirm(`确定将用户「${userLabel}」的积分清零？\n当前余额 ${balance} 积分，清零后不可恢复。`)) return
  if (creditAdjustSaving.value) return
  creditAdjustSaving.value = 'clear'
  try {
    await creditsAPI.clear({
      user_id: userId,
      summary: grantForm.summary.trim() || undefined,
    })
    toast.success('清零成功')
    grantForm.summary = ''
    await loadGrantCreditUsers()
    await loadAdminCreditLedger()
  } catch (e) {
    toast.error(e.message || '清零失败')
  } finally {
    creditAdjustSaving.value = ''
  }
}

async function loadAdminCreditTeams() {
  try {
    const res = await teamsAPI.directory()
    adminCreditTeams.value = res.items || []
  } catch {
    adminCreditTeams.value = []
  }
}

async function loadAdminCreditTeamMembers(teamId) {
  const id = Number(teamId)
  if (!Number.isFinite(id) || id <= 0) {
    adminCreditTeamMembers.value = []
    return
  }
  try {
    const res = await teamsAPI.members(id)
    adminCreditTeamMembers.value = res.items || []
  } catch {
    adminCreditTeamMembers.value = []
  }
}

async function onAdminCreditTeamChange() {
  adminCreditFilter.user_id = 0
  await loadAdminCreditTeamMembers(adminCreditFilter.team_id)
  await loadAdminCreditLedger()
}

async function loadAdminCreditLedger({ append = false } = {}) {
  if (adminCreditLoading.value) return
  adminCreditLoading.value = true
  try {
    if (!append) {
      adminCreditOffset.value = 0
      adminCreditItems.value = []
    }
    const params = {
      admin_only: true,
      limit: ADMIN_CREDIT_PAGE_SIZE,
      offset: append ? adminCreditOffset.value : 0,
    }
    if (adminCreditFilter.team_id > 0) {
      params.team = true
      params.team_id = adminCreditFilter.team_id
    } else {
      params.all = true
    }
    if (adminCreditFilter.user_id > 0) {
      params.user_id = adminCreditFilter.user_id
    }
    const res = await creditsAPI.transactions(params)
    const items = res.items || []
    adminCreditTotal.value = Number(res.total) || items.length
    if (append) {
      adminCreditItems.value = [...adminCreditItems.value, ...items]
    } else {
      adminCreditItems.value = items
    }
    adminCreditOffset.value = adminCreditItems.value.length
  } catch (e) {
    toast.error(e.message || '加载加减积分明细失败')
  } finally {
    adminCreditLoading.value = false
  }
}

watch(tab, (value) => {
  const trailOnly = canViewUserTrails.value && !isAdmin.value
  const allowedGuest = new Set(canManageTeam.value ? ['team', 'version'] : ['version'])
  if (trailOnly) allowedGuest.add('users')
  if (!isAdmin.value && !allowedGuest.has(value)) {
    tab.value = trailOnly && !canManageTeam.value ? 'users' : 'team'
    return
  }
  if (value === 'credits' && isAdmin.value) {
    loadCreditPricing()
    loadGrantCreditUsers()
    loadAdminCreditTeams()
    loadAdminCreditLedger()
    loadAdminTokenUsage()
  }
  if (value === 'users' && canViewUserTrails.value) {
    loadTeamUsers()
    if (isAdmin.value) loadLoginIpTeams()
  }
  if (value === 'team') {
    syncRenameForm()
    if (canManageMembers.value) loadTeamMembers()
  }
})

// ===== Team =====
const newTeamName = ref('')
const renameTeamName = ref('')
const creatingTeam = ref(false)
const renamingTeam = ref(false)

function syncRenameForm() {
  renameTeamName.value = activeTeam.value?.name || ''
}

watch(activeTeam, () => syncRenameForm())

async function createTeam() {
  const name = newTeamName.value.trim()
  if (!name) return
  try {
    creatingTeam.value = true
    const team = await teamsAPI.create(name)
    await refreshTeams()
    selectTeam(team.id)
    newTeamName.value = ''
    syncRenameForm()
    if (canManageMembers.value) await loadTeamMembers()
    toast.success(`团队「${team.name}」已创建`)
  } catch (e) {
    toast.error(e.message)
  } finally {
    creatingTeam.value = false
  }
}

async function renameTeam() {
  if (!activeTeamId.value) return
  const name = renameTeamName.value.trim()
  if (!name || name === activeTeam.value?.name) return
  try {
    renamingTeam.value = true
    await teamsAPI.update(activeTeamId.value, { name })
    await refreshTeams()
    toast.success('团队名称已更新')
  } catch (e) {
    toast.error(e.message)
  } finally {
    renamingTeam.value = false
  }
}

// ===== Team members =====
const teamMembers = ref([])
const memberForm = reactive({ username: '', role: 'member' })

function teamRoleLabel(role) {
  if (role === 'owner') return '所有者'
  if (role === 'admin') return '管理员'
  return '成员'
}

function canEditMember(m) {
  if (isAdmin.value) return m.role !== 'owner' || m.user_id === user.value?.id
  return canManageTeam.value && m.role !== 'owner'
}

function canRemoveMember(m) {
  if (m.user_id === user.value?.id) return false
  if (m.role === 'owner') return false
  return canManageTeam.value || isAdmin.value
}

async function loadTeamMembers() {
  if (!activeTeamId.value) return
  try {
    const res = await teamsAPI.members(activeTeamId.value)
    teamMembers.value = res.items || []
  } catch (e) {
    toast.error(e.message)
  }
}

async function addTeamMember() {
  if (!activeTeamId.value) return
  try {
    await teamsAPI.addMember(activeTeamId.value, {
      username: memberForm.username.trim(),
      role: memberForm.role,
    })
    toast.success('成员已添加')
    memberForm.username = ''
    memberForm.role = 'member'
    loadTeamMembers()
  } catch (e) {
    toast.error(e.message)
  }
}

async function updateMemberRole(m, e) {
  if (!activeTeamId.value) return
  const role = e.target.value
  try {
    await teamsAPI.updateMember(activeTeamId.value, m.user_id, role)
    m.role = role
    toast.success('角色已更新')
  } catch (err) {
    toast.error(err.message)
    loadTeamMembers()
  }
}

async function removeMember(m) {
  if (!activeTeamId.value) return
  if (!confirm(`确定将 ${m.username} 移出团队？`)) return
  try {
    await teamsAPI.removeMember(activeTeamId.value, m.user_id)
    toast.success('已移除成员')
    loadTeamMembers()
  } catch (e) {
    toast.error(e.message)
  }
}

function padTimePart(n) {
  return String(n).padStart(2, '0')
}

function defaultExpiryLocal() {
  const d = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000)
  return `${d.getFullYear()}-${padTimePart(d.getMonth() + 1)}-${padTimePart(d.getDate())}T${padTimePart(d.getHours())}:${padTimePart(d.getMinutes())}`
}

function toDatetimeLocalValue(raw) {
  if (!raw) return defaultExpiryLocal()
  const d = new Date(raw)
  if (Number.isNaN(d.getTime())) return defaultExpiryLocal()
  return `${d.getFullYear()}-${padTimePart(d.getMonth() + 1)}-${padTimePart(d.getDate())}T${padTimePart(d.getHours())}:${padTimePart(d.getMinutes())}`
}

function datetimeLocalToIso(raw) {
  const s = String(raw || '').trim()
  if (!s) return null
  const t = new Date(s)
  if (Number.isNaN(t.getTime())) return null
  return t.toISOString()
}

function idCardImageHref(path) {
  const p = String(path || '').replace(/^\/+/, '')
  return p ? `/${p}` : ''
}

function membershipStatusLabel(u) {
  if (!u?.membership_expires_at) return '不限期'
  if (u.membership_status === 'expired' || u.membership_expired) return '已到期'
  return '有效'
}

function fmtExpiryTime(s) {
  return new Date(s).toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

// ===== Users =====
const teamUsers = ref([])
const grantCreditUsers = ref([])
const apiInviteCopied = ref(false)
let apiInviteCopiedTimer = 0

async function copyApiInviteLink() {
  const url = `${window.location.origin}${API_INVITE_PATH}`
  try {
    await navigator.clipboard.writeText(url)
    apiInviteCopied.value = true
    toast.success('已复制 API 邀请链接')
    if (apiInviteCopiedTimer) window.clearTimeout(apiInviteCopiedTimer)
    apiInviteCopiedTimer = window.setTimeout(() => {
      apiInviteCopied.value = false
      apiInviteCopiedTimer = 0
    }, 2000)
  } catch {
    toast.error('复制失败，请手动复制：' + url)
  }
}
const userForm = reactive({
  username: '',
  password: '',
  display_name: '',
  id_card_number: '',
  role: 'user',
  limit_expiry: true,
  expires_at: defaultExpiryLocal(),
  id_card_file: null,
})
const userCreating = ref(false)
const profileDialogUser = ref(null)
const profileIdCardFile = ref(null)
const expiryDialogUser = ref(null)
const expiryLimit = ref(true)
const expiryLocal = ref('')
const expirySaving = ref(false)
const profileEditName = ref('')
const profileEditIdCard = ref('')
const profileSaving = ref(false)
const passwordDialogUser = ref(null)
const passwordEditValue = ref('')
const passwordSaving = ref(false)
const loginDevicesDialogUser = ref(null)
const userTrailDialogUser = ref(null)
const userTrailPayload = ref(null)
const userTrailItems = ref([])
const userTrailKind = ref('all')
const userTrailLimit = ref(80)
const userTrailLoading = ref(false)
const userTrailTabs = [
  { id: 'all', label: '全部' },
  { id: 'ops', label: '操作' },
  { id: 'spend', label: '扣积分' },
  { id: 'recharge', label: '充值' },
]
const loginDevices = ref([])
const loginDevicesLoading = ref(false)
const loginDevicesRevokingId = ref(null)
const loginDevicesRevokingAll = ref(false)
const userFreezeLoadingId = ref(null)
const userImpersonateLoadingId = ref(null)
const channelAccessDialogUser = ref(null)
const channelAccessMode = ref('tier') // tier | custom
const channelAccessTier = ref('public') // public | full
const channelAccessChecked = ref([])
const channelAccessSaving = ref(false)

const DISCOUNT_CHANNEL_IDS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13']
const DISCOUNT_CHANNEL_LABELS = {
  '1': '通道1（橙盟）',
  '2': '通道2（官方）',
  '3': '通道3（AIStartLab）',
  '4': '通道4（即梦）',
  '5': '通道5（小云雀）',
  '6': '通道6（AIGCCC）',
  '7': '通道7（扣子）',
  '8': '通道8（橙星梦）',
  '9': '通道9（星月梦）',
  '10': '通道10（星火）',
  '11': '通道11（BlobDraw）',
  '12': '通道12（Comfy）',
  '13': '通道13（特价）',
}
const discountDialogUser = ref(null)
const giftMembershipUser = ref(null)
const giftMembershipTier = ref('super')
const giftMembershipDays = ref(null)
const giftMembershipSaving = ref(false)
const customRechargeUser = ref(null)
const customRechargeEditText = ref('')
const customRechargeSaving = ref(false)
const CUSTOM_RECHARGE_PRESETS = [10, 20, 50, 100, 200]
const discountForm = reactive(Object.fromEntries(DISCOUNT_CHANNEL_IDS.map(ch => [ch, ''])))
const discountBulkValue = ref('')
const discountSaving = ref(false)
const membershipGrantSaving = ref(false)

const loginIpDialogUser = ref(null)
const loginIpEditText = ref('')
const loginIpSaving = ref(false)
const loginIpTeams = ref([])
const bulkLoginIpTeamId = ref('')
const bulkLoginIpText = ref('')
const bulkLoginIpAlsoMembers = ref(true)
const bulkLoginIpSaving = ref(false)

function fmtUserTime(s) {
  return new Date(s).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
}

function formatAllowedIpsText(list) {
  return (Array.isArray(list) ? list : []).join('\n')
}

async function loadTeamUsers() {
  try {
    const res = await usersAPI.list()
    teamUsers.value = res.items || []
  } catch (e) {
    toast.error(e.message)
  }
}

async function loadGrantCreditUsers() {
  try {
    const res = await usersAPI.list({ active_only: true })
    grantCreditUsers.value = (res.items || []).filter(u => u.is_active !== false)
    const selectedId = Number(grantForm.user_id)
    if (selectedId > 0 && !grantCreditUsers.value.some(u => Number(u.id) === selectedId)) {
      grantForm.user_id = 0
    }
  } catch (e) {
    toast.error(e.message)
  }
}

async function loadLoginIpTeams() {
  try {
    const res = await teamsAPI.directory()
    loginIpTeams.value = res.items || []
  } catch (e) {
    loginIpTeams.value = []
  }
}

function onCreateExpiryToggle() {
  if (userForm.limit_expiry && !userForm.expires_at) userForm.expires_at = defaultExpiryLocal()
}

function onCreateIdCardPick(ev) {
  const file = ev.target?.files?.[0] || null
  userForm.id_card_file = file
}

function onProfileIdCardPick(ev) {
  profileIdCardFile.value = ev.target?.files?.[0] || null
}

function resetUserForm() {
  userForm.username = ''
  userForm.password = ''
  userForm.display_name = ''
  userForm.id_card_number = ''
  userForm.role = 'user'
  userForm.limit_expiry = true
  userForm.expires_at = defaultExpiryLocal()
  userForm.id_card_file = null
}

async function createTeamUser() {
  const name = userForm.display_name.trim()
  if (!name) {
    toast.error('请填写姓名')
    return
  }
  if (userForm.limit_expiry && !userForm.expires_at) {
    toast.error('请选择到期时间')
    return
  }
  userCreating.value = true
  try {
    const created = await usersAPI.create({
      username: userForm.username.trim(),
      password: userForm.password,
      display_name: name,
      id_card_number: userForm.id_card_number.trim() || undefined,
      role: userForm.role,
      limit_expiry: userForm.limit_expiry,
      membership_expires_at: userForm.limit_expiry ? datetimeLocalToIso(userForm.expires_at) : null,
    })
    if (userForm.id_card_file && created?.id) {
      await usersAPI.uploadIdCardImage(created.id, userForm.id_card_file)
    }
    toast.success('用户已创建')
    resetUserForm()
    loadTeamUsers()
    loadGrantCreditUsers()
  } catch (e) {
    toast.error(e.message)
  } finally {
    userCreating.value = false
  }
}

function openProfileDialog(target) {
  profileDialogUser.value = target
  profileEditName.value = String(target?.display_name || '')
  profileEditIdCard.value = String(target?.id_card_number || '')
  profileIdCardFile.value = null
}

function closeProfileDialog() {
  profileDialogUser.value = null
  profileEditName.value = ''
  profileEditIdCard.value = ''
  profileIdCardFile.value = null
}

async function saveUserProfile() {
  if (!profileDialogUser.value || profileSaving.value) return
  const name = String(profileEditName.value || '').trim()
  if (!name) {
    toast.error('姓名不能为空')
    return
  }
  profileSaving.value = true
  try {
    await usersAPI.update(profileDialogUser.value.id, {
      display_name: name,
      id_card_number: String(profileEditIdCard.value || '').trim(),
    })
    if (profileIdCardFile.value) {
      await usersAPI.uploadIdCardImage(profileDialogUser.value.id, profileIdCardFile.value)
    }
    toast.success(`已更新 ${profileDialogUser.value.username} 的资料`)
    closeProfileDialog()
    await loadTeamUsers()
    await loadGrantCreditUsers()
  } catch (e) {
    toast.error(e.message)
  } finally {
    profileSaving.value = false
  }
}

function openExpiryDialog(target) {
  expiryDialogUser.value = target
  const hasExpiry = Boolean(target?.membership_expires_at)
  expiryLimit.value = hasExpiry
  expiryLocal.value = hasExpiry ? toDatetimeLocalValue(target.membership_expires_at) : defaultExpiryLocal()
}

function closeExpiryDialog() {
  expiryDialogUser.value = null
  expiryLimit.value = true
  expiryLocal.value = ''
}

async function saveUserExpiry() {
  if (!expiryDialogUser.value || expirySaving.value) return
  if (expiryLimit.value && !expiryLocal.value) {
    toast.error('请选择到期时间')
    return
  }
  expirySaving.value = true
  try {
    await usersAPI.update(expiryDialogUser.value.id, {
      limit_expiry: expiryLimit.value,
      membership_expires_at: expiryLimit.value ? datetimeLocalToIso(expiryLocal.value) : null,
    })
    toast.success(`已更新 ${expiryDialogUser.value.username} 的有效期`)
    closeExpiryDialog()
    await loadTeamUsers()
  } catch (e) {
    toast.error(e.message)
  } finally {
    expirySaving.value = false
  }
}

function formatZheLabel(m) {
  return (Math.round(m * 100) % 10 === 0)
    ? `${Math.round(m * 10)}折`
    : `${Math.round(m * 100) / 10}折`
}

function formatChannel10Membership(user) {
  const m = user?.channel10_membership
  if (!m?.is_member) return ''
  const parts = [m.tier_label || '会员']
  if (m.credits_disabled) parts.push('赠送·无积分')
  if (m.expires_at) parts.push(`至 ${formatChannel10MembershipExpiry(m.expires_at)}`)
  if (m.effective_multiplier != null && m.effective_multiplier < 1) {
    parts.push(`实付 ${Math.round(m.effective_multiplier * 100)}%`)
  }
  return parts.join(' · ')
}

function formatChannel10MembershipExpiry(iso) {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return String(iso)
  return d.toLocaleString('zh-CN', { hour12: false })
}

function patchTeamUserMembership(userId, membership) {
  const idx = teamUsers.value.findIndex(u => u.id === userId)
  if (idx >= 0) {
    teamUsers.value[idx] = {
      ...teamUsers.value[idx],
      channel10_membership: membership || null,
    }
  }
  if (discountDialogUser.value?.id === userId) {
    discountDialogUser.value = {
      ...discountDialogUser.value,
      channel10_membership: membership || null,
    }
  }
  if (giftMembershipUser.value?.id === userId) {
    giftMembershipUser.value = {
      ...giftMembershipUser.value,
      channel10_membership: membership || null,
    }
  }
}

function patchTeamUserCustomRecharge(userId, yuans) {
  const list = Array.isArray(yuans) ? yuans : []
  const idx = teamUsers.value.findIndex(u => u.id === userId)
  if (idx >= 0) {
    teamUsers.value[idx] = {
      ...teamUsers.value[idx],
      custom_recharge_yuans: list,
    }
  }
  if (customRechargeUser.value?.id === userId) {
    customRechargeUser.value = {
      ...customRechargeUser.value,
      custom_recharge_yuans: list,
    }
  }
}

async function grantChannel10Membership(tier) {
  if (!discountDialogUser.value || membershipGrantSaving.value) return
  membershipGrantSaving.value = true
  try {
    const res = await usersAPI.setChannel10Membership(discountDialogUser.value.id, {
      tier,
      grant_credits: false,
    })
    toast.success(`已赠送 ${discountDialogUser.value.username} 会员（不送积分）`)
    patchTeamUserMembership(discountDialogUser.value.id, res?.membership || null)
  } catch (e) {
    toast.error(e.message || '开通失败')
  } finally {
    membershipGrantSaving.value = false
  }
}

function openGiftMembershipDialog(user) {
  giftMembershipUser.value = user
  giftMembershipTier.value = user?.channel10_membership?.tier || 'super'
  giftMembershipDays.value = null
}

function closeGiftMembershipDialog() {
  giftMembershipUser.value = null
  giftMembershipSaving.value = false
}

async function submitGiftMembership() {
  if (!giftMembershipUser.value || giftMembershipSaving.value) return
  giftMembershipSaving.value = true
  try {
    const payload = {
      tier: giftMembershipTier.value,
      grant_credits: false,
    }
    const days = Number(giftMembershipDays.value)
    if (Number.isFinite(days) && days > 0) payload.days = Math.floor(days)
    const res = await usersAPI.setChannel10Membership(giftMembershipUser.value.id, payload)
    toast.success(`已赠送 ${giftMembershipUser.value.username} ${giftMembershipTier.value} 会员（不送积分）`)
    patchTeamUserMembership(giftMembershipUser.value.id, res?.membership || null)
    closeGiftMembershipDialog()
  } catch (e) {
    toast.error(e.message || '赠送失败')
  } finally {
    giftMembershipSaving.value = false
  }
}

async function clearGiftMembership() {
  if (!giftMembershipUser.value || giftMembershipSaving.value) return
  if (!confirm(`确定清除 ${giftMembershipUser.value.username} 的会员？`)) return
  giftMembershipSaving.value = true
  try {
    const res = await usersAPI.setChannel10Membership(giftMembershipUser.value.id, { clear: true })
    toast.success('已清除会员')
    patchTeamUserMembership(giftMembershipUser.value.id, res?.membership || null)
    closeGiftMembershipDialog()
  } catch (e) {
    toast.error(e.message || '清除失败')
  } finally {
    giftMembershipSaving.value = false
  }
}

function openCustomRechargeDialog(user) {
  customRechargeUser.value = user
  const list = Array.isArray(user?.custom_recharge_yuans) ? user.custom_recharge_yuans : []
  customRechargeEditText.value = list.length ? list.join(' ') : ''
}

function closeCustomRechargeDialog() {
  customRechargeUser.value = null
  customRechargeEditText.value = ''
  customRechargeSaving.value = false
}

function appendCustomRechargePreset(yuan) {
  const cur = String(customRechargeEditText.value || '').trim()
  customRechargeEditText.value = cur ? `${cur} ${yuan}` : String(yuan)
}

async function saveCustomRechargeAmounts() {
  if (!customRechargeUser.value || customRechargeSaving.value) return
  const text = String(customRechargeEditText.value || '').trim()
  if (!text) {
    toast.error('请填写金额，或点「恢复默认」')
    return
  }
  customRechargeSaving.value = true
  try {
    const res = await usersAPI.setCustomRechargeAmounts(customRechargeUser.value.id, { yuans: text })
    const yuans = res?.custom_recharge_yuans || []
    toast.success(`已设置充值档：${yuans.map(y => `${y}元`).join(' / ')}`)
    patchTeamUserCustomRecharge(customRechargeUser.value.id, yuans)
    closeCustomRechargeDialog()
  } catch (e) {
    toast.error(e.message || '保存失败')
  } finally {
    customRechargeSaving.value = false
  }
}

async function clearCustomRechargeAmounts() {
  if (!customRechargeUser.value || customRechargeSaving.value) return
  if (!confirm(`确定让 ${customRechargeUser.value.username} 恢复默认充值档位？`)) return
  customRechargeSaving.value = true
  try {
    await usersAPI.setCustomRechargeAmounts(customRechargeUser.value.id, { clear: true })
    toast.success('已恢复默认充值档')
    patchTeamUserCustomRecharge(customRechargeUser.value.id, [])
    closeCustomRechargeDialog()
  } catch (e) {
    toast.error(e.message || '清除失败')
  } finally {
    customRechargeSaving.value = false
  }
}

async function clearChannel10Membership() {
  if (!discountDialogUser.value || membershipGrantSaving.value) return
  if (!confirm(`确定清除 ${discountDialogUser.value.username} 的通道10会员？`)) return
  membershipGrantSaving.value = true
  try {
    const res = await usersAPI.setChannel10Membership(discountDialogUser.value.id, { clear: true })
    toast.success('已清除通道10会员')
    patchTeamUserMembership(discountDialogUser.value.id, res?.membership || null)
  } catch (e) {
    toast.error(e.message || '清除失败')
  } finally {
    membershipGrantSaving.value = false
  }
}

function formatUserChannelDiscount(user) {
  const d = user?.channel_discounts || {}
  const parts = []
  for (const ch of DISCOUNT_CHANNEL_IDS) {
    const m = Number(d[ch])
    if (Number.isFinite(m) && m > 0 && m < 1) {
      parts.push(`通道${ch} ${formatZheLabel(m)}`)
    }
  }
  if (!parts.length) return ''
  if (parts.length <= 3) return parts.join(' · ')
  return `${parts.slice(0, 2).join(' · ')} 等${parts.length}项`
}

function formatUserEnabledChannels(user) {
  const ids = Array.isArray(user?.enabled_video_channels) ? user.enabled_video_channels : []
  const labels = VIDEO_CHANNEL_ACCESS_OPTIONS
    .filter((o) => ids.includes(o.id))
    .map((o) => o.label)
  if (!labels.length) return '自定义（空）'
  if (labels.length <= 3) return labels.join(' · ')
  return `${labels.slice(0, 2).join(' · ')} 等${labels.length}项`
}

function openChannelAccessDialog(user) {
  channelAccessDialogUser.value = user
  const custom = Array.isArray(user?.enabled_video_channels) ? user.enabled_video_channels : null
  if (custom != null) {
    channelAccessMode.value = 'custom'
    channelAccessChecked.value = [...custom]
    channelAccessTier.value = custom.length === 1 && custom[0] === 'studio' ? 'public' : 'full'
  } else {
    channelAccessMode.value = 'tier'
    channelAccessTier.value = user?.access_tier === 'public' ? 'public' : 'full'
    channelAccessChecked.value = user?.access_tier === 'public'
      ? [...VIDEO_CHANNEL_ACCESS_PUBLIC_IDS]
      : [...VIDEO_CHANNEL_ACCESS_FULL_IDS]
  }
}

function closeChannelAccessDialog() {
  channelAccessDialogUser.value = null
  channelAccessSaving.value = false
}

function selectPublicChannels() {
  channelAccessChecked.value = [...VIDEO_CHANNEL_ACCESS_PUBLIC_IDS]
}

function selectFullChannels() {
  channelAccessChecked.value = [...VIDEO_CHANNEL_ACCESS_FULL_IDS]
}

async function saveUserChannelAccess() {
  if (!channelAccessDialogUser.value || channelAccessSaving.value) return
  let payload
  if (channelAccessMode.value === 'tier') {
    payload = {
      access_tier: channelAccessTier.value === 'public' ? 'public' : 'full',
      enabled_video_channels: null,
    }
  } else {
    const channels = [...channelAccessChecked.value]
    if (!channels.length) {
      toast.error('请至少勾选一个通道')
      return
    }
    payload = { enabled_video_channels: channels }
  }
  channelAccessSaving.value = true
  try {
    await usersAPI.update(channelAccessDialogUser.value.id, payload)
    toast.success(`已更新 ${channelAccessDialogUser.value.username} 的通道权限`)
    closeChannelAccessDialog()
    await loadTeamUsers()
  } catch (e) {
    toast.error(e.message)
  } finally {
    channelAccessSaving.value = false
  }
}

function openDiscountDialog(user) {
  discountDialogUser.value = user
  const d = user?.channel_discounts || {}
  discountBulkValue.value = ''
  for (const ch of DISCOUNT_CHANNEL_IDS) {
    discountForm[ch] = d[ch] != null && Number(d[ch]) < 1 ? String(d[ch]) : ''
  }
}

function closeDiscountDialog() {
  discountDialogUser.value = null
  discountBulkValue.value = ''
  for (const ch of DISCOUNT_CHANNEL_IDS) discountForm[ch] = ''
}

function applyDiscountBulk() {
  const raw = String(discountBulkValue.value || '').trim()
  if (!raw) {
    toast.error('请先填写统一折扣，如 0.8')
    return
  }
  try {
    const n = parseDiscountInput(raw)
    const text = n == null ? '' : String(n)
    for (const ch of DISCOUNT_CHANNEL_IDS) discountForm[ch] = text
  } catch (e) {
    toast.error(e.message)
  }
}

function clearAllDiscountInputs() {
  discountBulkValue.value = ''
  for (const ch of DISCOUNT_CHANNEL_IDS) discountForm[ch] = ''
}

function parseDiscountInput(raw) {
  const s = String(raw ?? '').trim()
  if (!s) return null
  const n = Number(s)
  if (!Number.isFinite(n) || n <= 0 || n > 1) {
    throw new Error('折扣须为 0–1 之间的数字（如 0.8 表示 8 折）')
  }
  return n >= 1 ? null : n
}

async function saveUserChannelDiscounts() {
  if (!discountDialogUser.value || discountSaving.value) return
  let channels
  try {
    channels = Object.fromEntries(
      DISCOUNT_CHANNEL_IDS.map(ch => [ch, parseDiscountInput(discountForm[ch])]),
    )
  } catch (e) {
    toast.error(e.message)
    return
  }
  discountSaving.value = true
  try {
    const res = await usersAPI.setChannelDiscounts(discountDialogUser.value.id, channels)
    toast.success(`已更新 ${discountDialogUser.value.username} 的通道折扣`)
    const idx = teamUsers.value.findIndex(u => u.id === discountDialogUser.value.id)
    if (idx >= 0) {
      teamUsers.value[idx] = {
        ...teamUsers.value[idx],
        channel_discounts: res?.channel_discounts || {},
      }
    }
    closeDiscountDialog()
  } catch (e) {
    toast.error(e.message)
  } finally {
    discountSaving.value = false
  }
}

function openPasswordDialog(user) {
  passwordDialogUser.value = user
  passwordEditValue.value = ''
}

function closePasswordDialog() {
  passwordDialogUser.value = null
  passwordEditValue.value = ''
}

async function saveUserPassword() {
  if (!passwordDialogUser.value || passwordSaving.value) return
  const pwd = String(passwordEditValue.value || '')
  if (pwd.length < 6) {
    toast.error('密码至少 6 位')
    return
  }
  passwordSaving.value = true
  try {
    await usersAPI.update(passwordDialogUser.value.id, { password: pwd })
    toast.success(`已更新 ${passwordDialogUser.value.username} 的密码（已踢出全部登录设备）`)
    closePasswordDialog()
  } catch (e) {
    toast.error(e.message)
  } finally {
    passwordSaving.value = false
  }
}

function trailActionLabel(item) {
  if (item?.source === 'credit') {
    const typeMap = { charge: '扣积分', recharge: '充值', grant: '积分入账', refund: '退回积分', expire: '积分过期' }
    return ACTION_LABELS[item.action] || typeMap[item.credit_type] || item.action || '积分变动'
  }
  return ACTION_LABELS[item?.action] || item?.action || '操作'
}

function trailCreditText(item) {
  const n = Number(item?.credit_delta)
  if (!Number.isFinite(n) || n === 0) return '未扣积分'
  const sign = n > 0 ? '+' : ''
  let text = `${sign}${n} 积分`
  if (item?.credit_type === 'recharge' && n > 0 && n % 100 === 0) text += `（${n / 100} 元）`
  if (item?.balance_after != null) text += ` · 余额 ${item.balance_after}`
  return text
}

function trailCreditClass(item) {
  const n = Number(item?.credit_delta)
  if (!Number.isFinite(n) || n === 0) return 'dim'
  return n < 0 ? 'user-trail-spend' : 'user-trail-gain'
}

async function openUserTrailDialog(target) {
  userTrailDialogUser.value = target
  userTrailPayload.value = null
  userTrailItems.value = []
  userTrailKind.value = 'all'
  userTrailLimit.value = 80
  await loadUserTrail()
}

function closeUserTrailDialog() {
  userTrailDialogUser.value = null
  userTrailPayload.value = null
  userTrailItems.value = []
}

async function setUserTrailKind(kind) {
  if (userTrailKind.value === kind) return
  userTrailKind.value = kind
  userTrailLimit.value = 80
  await loadUserTrail()
}

async function loadMoreUserTrail() {
  userTrailLimit.value = Math.min(userTrailLimit.value + 80, 300)
  await loadUserTrail()
}

let userTrailReq = 0
async function loadUserTrail() {
  if (!userTrailDialogUser.value) return
  const req = ++userTrailReq
  const userId = userTrailDialogUser.value.id
  const kind = userTrailKind.value
  const limit = userTrailLimit.value
  userTrailLoading.value = true
  try {
    const res = await usersAPI.trail(userId, { kind, limit })
    if (req !== userTrailReq) return
    userTrailPayload.value = res
    userTrailItems.value = res.items || []
  } catch (e) {
    if (req === userTrailReq) toast.error(e.message || '用户轨迹加载失败')
  } finally {
    if (req === userTrailReq) userTrailLoading.value = false
  }
}

async function openLoginDevicesDialog(target) {
  loginDevicesDialogUser.value = target
  loginDevices.value = []
  await loadLoginDevices()
}

function closeLoginDevicesDialog() {
  loginDevicesDialogUser.value = null
  loginDevices.value = []
  loginDevicesRevokingId.value = null
  loginDevicesRevokingAll.value = false
}

async function loadLoginDevices() {
  if (!loginDevicesDialogUser.value || loginDevicesLoading.value) return
  loginDevicesLoading.value = true
  try {
    const res = await usersAPI.listLoginSessions(loginDevicesDialogUser.value.id)
    loginDevices.value = Array.isArray(res?.items) ? res.items : []
  } catch (e) {
    toast.error(e.message || '加载登录设备失败')
  } finally {
    loginDevicesLoading.value = false
  }
}

async function revokeOneLoginDevice(device) {
  if (!loginDevicesDialogUser.value || !device?.id || loginDevicesRevokingId.value) return
  if (!window.confirm(`确认强制退出该设备？\n${device.device_label || '未知设备'}\n${device.ip || ''}`)) return
  loginDevicesRevokingId.value = device.id
  try {
    await usersAPI.revokeLoginSession(loginDevicesDialogUser.value.id, device.id)
    toast.success('已强制退出该设备')
    await loadLoginDevices()
  } catch (e) {
    toast.error(e.message || '强制退出失败')
  } finally {
    loginDevicesRevokingId.value = null
  }
}

async function revokeAllLoginDevices() {
  if (!loginDevicesDialogUser.value || loginDevicesRevokingAll.value) return
  const name = loginDevicesDialogUser.value.username
  if (!window.confirm(`确认强制退出「${name}」的全部登录（含列表外旧会话）？该用户需重新登录。`)) return
  loginDevicesRevokingAll.value = true
  try {
    const res = await usersAPI.revokeAllLoginSessions(loginDevicesDialogUser.value.id)
    const n = Number(res?.revoked) || 0
    toast.success(n > 0 ? `已强制退出 ${n} 台登记设备，旧登录也已失效` : '已强制失效该用户全部登录态')
    await loadLoginDevices()
  } catch (e) {
    toast.error(e.message || '全部退出失败')
  } finally {
    loginDevicesRevokingAll.value = false
  }
}

function openLoginIpDialog(target) {
  loginIpDialogUser.value = target
  loginIpEditText.value = formatAllowedIpsText(target?.allowed_ips)
}

function closeLoginIpDialog() {
  loginIpDialogUser.value = null
  loginIpEditText.value = ''
}

async function saveUserLoginIps() {
  if (!loginIpDialogUser.value || loginIpSaving.value) return
  loginIpSaving.value = true
  try {
    await usersAPI.update(loginIpDialogUser.value.id, { allowed_ips: loginIpEditText.value })
    toast.success(`已更新 ${loginIpDialogUser.value.username} 的登录 IP`)
    closeLoginIpDialog()
    await loadTeamUsers()
  } catch (e) {
    toast.error(e.message)
  } finally {
    loginIpSaving.value = false
  }
}

async function onBulkLoginIpTeamChange() {
  const id = Number(bulkLoginIpTeamId.value)
  if (!id) {
    bulkLoginIpText.value = ''
    return
  }
  try {
    const res = await teamsAPI.getLoginIps(id)
    bulkLoginIpText.value = formatAllowedIpsText(res.allowed_ips)
  } catch (e) {
    bulkLoginIpText.value = ''
    toast.error(e.message)
  }
}

async function saveBulkLoginIps() {
  const teamId = Number(bulkLoginIpTeamId.value)
  if (!teamId || bulkLoginIpSaving.value) return
  bulkLoginIpSaving.value = true
  try {
    if (bulkLoginIpAlsoMembers.value) {
      const res = await usersAPI.bulkLoginIps({
        team_id: teamId,
        allowed_ips: bulkLoginIpText.value,
        mode: 'set',
        also_set_team: true,
      })
      toast.success(`已更新团队规则，并写入 ${res.updated || 0} 名成员`)
    } else {
      await teamsAPI.setLoginIps(teamId, bulkLoginIpText.value)
      toast.success('已保存团队登录 IP 规则')
    }
    await loadTeamUsers()
  } catch (e) {
    toast.error(e.message)
  } finally {
    bulkLoginIpSaving.value = false
  }
}

async function clearBulkLoginIps() {
  if (!bulkLoginIpTeamId.value) return
  if (!window.confirm('确定清除该团队的登录 IP 限制？')) return
  bulkLoginIpText.value = ''
  await saveBulkLoginIps()
}

async function loginAsUser(targetUser) {
  if (!targetUser?.id || userImpersonateLoadingId.value === targetUser.id) return
  if (targetUser.id === user.value?.id) {
    toast.error('已是当前登录账号')
    return
  }
  if (!targetUser.is_active) {
    toast.error('该账号已冻结，无法登录')
    return
  }
  if (!window.confirm(`确定以「${targetUser.display_name || targetUser.username}」身份登录？\n顶部会出现「返回管理员」按钮。`)) return

  userImpersonateLoadingId.value = targetUser.id
  try {
    const next = await impersonateUser(targetUser.id)
    toast.success(`已切换为 ${next.display_name || next.username}`)
    await navigateTo('/')
  } catch (e) {
    toast.error(e.message || '登录失败')
  } finally {
    userImpersonateLoadingId.value = null
  }
}

async function toggleUserFreeze(targetUser, nextActive) {
  if (!targetUser?.id || userFreezeLoadingId.value === targetUser.id) return
  if (!nextActive && targetUser.id === user.value?.id) {
    toast.error('不能冻结当前登录账号')
    return
  }
  const actionLabel = nextActive ? '解冻' : '冻结'
  if (!nextActive && !window.confirm(`确定冻结用户「${targetUser.username}」？冻结后将无法登录。`)) return

  userFreezeLoadingId.value = targetUser.id
  try {
    await usersAPI.update(targetUser.id, { is_active: nextActive })
    toast.success(`已${actionLabel} ${targetUser.username}`)
    await loadTeamUsers()
    await loadGrantCreditUsers()
  } catch (e) {
    toast.error(e.message)
  } finally {
    userFreezeLoadingId.value = null
  }
}


async function loadAdminUpstreamPanels() {
  if (!isAdmin.value) return
  await loadChengmengBalance()
  await new Promise(r => setTimeout(r, 400))
  await loadAistarslabBalance()
  await new Promise(r => setTimeout(r, 400))
  await loadAigcccBalance()
}

onMounted(() => {
  if (isAdmin.value) {
    loadCfgs()
    loadAgents()
    loadAllSkills()
    loadTeamUsers()
    loadLoginIpTeams()
    void loadAdminUpstreamPanels()
    loadCozeSessionStatus()
    loadXingyuemengSessionStatus()
    loadDoubaoTrainingSessionStatus()
    loadTtsConfig()
    loadRhTtsConfig()
    loadVsrConfig()
  }
  if (canManageMembers.value) {
    refreshTeams()
    loadTeamMembers()
  }
})
</script>

<style scoped>
.user-create-form {
  display: grid;
  grid-template-columns: 1fr 1fr 1fr auto auto;
  gap: 10px;
  margin-top: 12px;
}
.user-create-extra {
  grid-column: 1 / -1;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
}
.user-expiry-check,
.user-idcard-upload {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: var(--text-1);
  white-space: nowrap;
}
.user-idcard-upload em {
  font-style: normal;
  max-width: 180px;
  overflow: hidden;
  text-overflow: ellipsis;
}
.user-expiry-cell {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.idcard-thumb-link {
  display: inline-flex;
}
.idcard-thumb {
  width: 44px;
  height: 28px;
  object-fit: cover;
  border-radius: 4px;
  border: 1px solid var(--border);
}
.team-member-form {
  grid-template-columns: 1fr 160px auto;
}
.team-name-form {
  grid-template-columns: 1fr auto;
  max-width: 480px;
}
.grant-credits-form {
  grid-template-columns: minmax(220px, 1.4fr) 140px minmax(180px, 1fr);
  max-width: 920px;
}
.grant-credits-actions {
  grid-column: 1 / -1;
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}
.grant-credits-panel {
  margin-bottom: 20px;
}
.admin-credit-ledger-panel {
  margin-bottom: 20px;
}
.admin-credit-ledger-filters {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
  margin: 12px 0 14px;
}
.admin-credit-ledger-filters .input {
  min-width: 160px;
  max-width: 220px;
}
.admin-credit-ledger-table {
  margin-top: 4px;
}
.admin-credit-ledger-more {
  margin-top: 12px;
}
.credit-plus {
  color: var(--ok, #3d9a6a);
  font-weight: 600;
}
.credit-minus {
  color: var(--danger, #c45c5c);
  font-weight: 600;
}
.grant-credits-empty {
  margin-top: 10px;
  font-size: 13px;
}
@media (max-width: 900px) {
  .user-create-form { grid-template-columns: 1fr 1fr; }
  .grant-credits-form { grid-template-columns: 1fr; max-width: none; }
  .team-member-form { grid-template-columns: 1fr; }
  .team-name-form { grid-template-columns: 1fr; max-width: none; }
}
.user-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
  margin-top: 12px;
}
.user-table th, .user-table td {
  padding: 10px 12px;
  text-align: left;
  border-bottom: 1px solid var(--border);
}
.user-table th { color: var(--text-3); font-size: 12px; font-weight: 500; }
.user-table-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.login-devices-modal {
  max-width: 640px;
  width: min(640px, 92vw);
}
.user-trail-modal {
  max-width: 760px;
  width: min(760px, 94vw);
}
.user-trail-stats {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 14px;
  margin: 8px 0 4px;
  font-size: 13px;
}
.user-trail-list {
  max-height: min(58vh, 520px);
}
.user-trail-item {
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: 8px;
}
.user-trail-head {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  align-items: baseline;
}
.user-trail-summary {
  margin-top: 4px;
  font-size: 13px;
  line-height: 1.45;
}
.user-trail-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 12px;
  margin-top: 4px;
  font-size: 12px;
}
.user-trail-spend { color: #e06a6a; }
.user-trail-gain { color: #3dbe7a; }
.login-devices-toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin: 10px 0 12px;
}
.login-devices-empty {
  padding: 16px 0;
  font-size: 13px;
}
.login-devices-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
  max-height: min(50vh, 420px);
  overflow: auto;
}
.login-device-item {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 12px;
  border: 1px solid var(--border, rgba(255,255,255,0.08));
  border-radius: 8px;
}
.login-device-main {
  min-width: 0;
  flex: 1;
}
.login-device-title {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-bottom: 4px;
}
.login-device-meta {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 12px;
}
.login-ip-bulk-form {
  display: flex;
  flex-direction: column;
  gap: 12px;
  max-width: 560px;
}
.discount-modal {
  max-width: 640px;
  max-height: min(90vh, 720px);
  overflow: auto;
}
.discount-bulk-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  margin-bottom: 12px;
}
.discount-bulk-row .input {
  flex: 1;
  min-width: 160px;
}
.discount-channel-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px 12px;
  margin-bottom: 8px;
}
@media (max-width: 640px) {
  .discount-channel-grid {
    grid-template-columns: 1fr;
  }
}
.channel-access-mode,
.channel-access-tier {
  display: flex;
  flex-wrap: wrap;
  gap: 12px 18px;
  margin-bottom: 14px;
}
.channel-access-radio,
.channel-access-check {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  cursor: pointer;
}
.channel-access-grid {
  margin-top: 4px;
}
.login-ip-textarea {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 13px;
  line-height: 1.45;
  min-height: 96px;
  resize: vertical;
}
.login-ip-bulk-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.field-inline {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
}
.login-ip-last {
  font-size: 11px;
  margin-top: 2px;
  opacity: 0.75;
}
.btn-danger-outline {
  border-color: rgba(239, 83, 80, 0.45);
  color: #ef5350;
}
.btn-danger-outline:hover:not(:disabled) {
  background: rgba(239, 83, 80, 0.08);
  border-color: rgba(239, 83, 80, 0.65);
}

.setup-pricing-hint {
  margin: 0 0 12px;
  font-size: 12px;
  line-height: 1.5;
}

.video-channel-guide-table td {
  vertical-align: top;
  font-size: 13px;
  line-height: 1.45;
}

.pricing-input-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.pricing-cost-input {
  width: 140px;
  min-width: 140px;
  flex-shrink: 0;
}

.pricing-unit {
  font-size: 12px;
  white-space: nowrap;
}

.jimeng-session-panel .setup-panel-head.compact {
  align-items: flex-start;
}

.jimeng-session-status {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 4px;
  flex-shrink: 0;
}

.jimeng-cookie-hint {
  margin-top: 8px;
  font-size: 12px;
  line-height: 1.55;
  color: var(--text-2);
}

.jimeng-cookie-hint code {
  font-family: var(--font-mono, monospace);
  font-size: 11px;
}

.jimeng-session-input {
  width: 100%;
  margin-top: 12px;
  padding: 10px 12px;
  border-radius: 12px;
  border: 1px solid var(--border);
  background: var(--bg-input);
  color: var(--text-1);
  font-size: 12px;
  line-height: 1.5;
  font-family: var(--font-mono, monospace);
  resize: vertical;
}

.jimeng-session-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  margin-top: 10px;
}

.jimeng-session-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 12px;
}

.jimeng-session-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  justify-content: space-between;
  padding: 10px 12px;
  border-radius: 12px;
  border: 1px solid var(--border);
  background: var(--bg-1);
}

.jimeng-session-row.active {
  border-color: var(--accent, #6366f1);
}

.jimeng-session-row.forced {
  border-color: var(--accent, #6366f1);
  background: color-mix(in srgb, var(--accent, #6366f1) 8%, transparent);
}

.jimeng-force-banner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-top: 12px;
  padding: 10px 12px;
  border-radius: 8px;
  background: color-mix(in srgb, var(--accent, #6366f1) 12%, transparent);
}

.jimeng-access-toggle {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  color: var(--text-2);
}

.jimeng-access-grid {
  display: grid;
  grid-template-columns: minmax(180px, 280px);
  gap: 12px;
  margin-top: 12px;
}

.jimeng-access-teams {
  margin-top: 14px;
}

.jimeng-access-teams-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 8px;
}

.jimeng-access-add-row {
  margin-bottom: 10px;
}

.jimeng-access-team-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.jimeng-access-rate-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.jimeng-access-rate-field {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--text-2);
}

.jimeng-access-rate-input {
  width: 72px;
}

.jimeng-user-assign-table-wrap {
  margin-top: 12px;
  overflow-x: auto;
}

.jimeng-user-assign-table {
  width: 100%;
  min-width: 520px;
}

.jimeng-user-assign-name {
  font-weight: 600;
  font-size: 13px;
}

.jimeng-user-assign-select {
  min-width: 220px;
  max-width: 100%;
}

.jimeng-drama-assign-toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 16px;
  align-items: center;
  margin: 12px 0;
}

.jimeng-drama-assign-search {
  min-width: 220px;
  max-width: 320px;
}

.jimeng-session-row-main {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  min-width: 0;
}

.jimeng-session-row-label {
  font-weight: 600;
  font-size: 13px;
}

.jimeng-credit-tag {
  white-space: nowrap;
}

.upstream-task-panel {
  margin-top: 14px;
  padding-top: 12px;
  border-top: 1px solid var(--border);
}

.official-pnl-panel {
  margin-top: 18px;
}

.official-pnl-head-row,
.official-pnl-actions {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.official-pnl-actions {
  align-items: center;
}

.official-pnl-filter {
  min-width: 110px;
}

.official-pnl-summary {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
  gap: 10px;
  margin: 12px 0;
  padding: 12px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.02);
}

.official-pnl-summary.is-profit {
  border-color: rgba(82, 196, 26, 0.35);
}

.official-pnl-summary.is-loss {
  border-color: rgba(255, 77, 79, 0.35);
}

.official-pnl-stat {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
}

.official-pnl-net {
  font-weight: 600;
}

.official-pnl-positive {
  color: #52c41a;
}

.official-pnl-negative {
  color: #ff4d4f;
}

.official-pnl-subtable-wrap {
  margin-top: 14px;
}

.official-bill-sync-status {
  margin-top: 8px;
  font-size: 12px;
}

.upstream-task-head {
  font-size: 13px;
  font-weight: 600;
  margin-bottom: 8px;
  color: var(--text-1);
}

.upstream-task-pager {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 12px;
  flex-wrap: wrap;
}

.upstream-task-pager-actions {
  display: flex;
  gap: 8px;
}

.upstream-task-table {
  width: 100%;
  font-size: 12px;
}

.upstream-task-table th,
.upstream-task-table td {
  vertical-align: top;
}

.upstream-task-prompt {
  margin-top: 4px;
  max-width: 360px;
  line-height: 1.4;
  overflow: hidden;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}

.upstream-task-video {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 160px;
}

.upstream-task-video-player {
  width: 240px;
  max-width: 36vw;
  border-radius: 8px;
  background: #111;
  aspect-ratio: 16 / 9;
  object-fit: contain;
}

.jimeng-session-row-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.jimeng-session-label {
  min-width: 160px;
  flex: 1;
  max-width: 240px;
  padding: 6px 10px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--bg-1);
  color: var(--text-1);
  font-size: 12px;
}

.tts-config-fields {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
  margin-top: 12px;
}

.tts-config-label {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 12px;
  font-weight: 600;
  color: var(--text-2);
}

.tts-config-label .input {
  font-weight: 400;
}

.tts-config-fields .tts-config-label:first-child {
  grid-column: 1 / -1;
}

.tts-config-test-result {
  margin-top: 10px;
  padding: 8px 10px;
  border-radius: 10px;
  border: 1px solid var(--border);
  background: var(--bg-1);
  font-size: 12px;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}

.tts-config-test-result.ok {
  border-color: color-mix(in srgb, var(--success, #22c55e) 40%, var(--border));
}

.tts-config-active-toggle {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--text-2);
  margin-left: auto;
}

@media (max-width: 900px) {
  .tts-config-fields {
    grid-template-columns: 1fr;
  }
}

.settings-layout {
  display: flex;
  flex: 1 1 auto;
  flex-direction: row;
  align-items: stretch;
  width: 100%;
  min-height: 0;
  background: var(--bg-base);
}

.settings-nav {
  width: 240px; flex-shrink: 0; padding: 16px 10px; border-right: 1px solid var(--border);
  display: flex; flex-direction: column; gap: 14px; background: var(--bg-0);
  overflow-y: auto; min-height: 0;
}
.nav-group { display: flex; flex-direction: column; gap: 4px; }
.nav-group-label {
  font-size: 11px; font-weight: 800; color: var(--text-0);
  letter-spacing: 0.06em; text-transform: uppercase; padding: 0 10px 4px;
}
.nav-item {
  display: flex; align-items: center; gap: 8px; padding: 10px 12px; font-size: 15px;
  border: none; background: none; color: var(--text-0); font-weight: 600; cursor: pointer;
  border-radius: var(--radius); transition: all 0.12s; text-align: left; width: 100%;
}
.nav-item:hover { background: var(--bg-hover); color: var(--text-0); }
.nav-item.active { background: var(--accent-bg); color: var(--accent-text); font-weight: 600; box-shadow: var(--shadow-card); }
.nav-advanced {
  padding: 12px 8px;
  border-top: 1px solid rgba(27, 41, 64, 0.08);
  border-bottom: 1px solid rgba(27, 41, 64, 0.08);
}
.advanced-toggle {
  display: grid; grid-template-columns: 1fr auto auto; align-items: center; gap: 10px;
  font-size: 12px; color: var(--text-2);
}
.advanced-toggle input { display: none; }
.advanced-slider {
  position: relative; width: 38px; height: 22px; border-radius: 999px;
  background: rgba(27, 41, 64, 0.12); transition: background 0.18s ease;
}
.advanced-slider::after {
  content: ''; position: absolute; top: 3px; left: 3px; width: 16px; height: 16px;
  border-radius: 50%; background: #fff; box-shadow: 0 2px 6px rgba(18, 24, 38, 0.18); transition: transform 0.18s ease;
}
.advanced-toggle input:checked + .advanced-slider { background: var(--accent); }
.advanced-toggle input:checked + .advanced-slider::after { transform: translateX(16px); }
.advanced-note {
  margin: 8px 0 0;
  font-size: 11px;
  line-height: 1.45;
  color: var(--text-3);
}

.settings-content {
  flex: 1;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}
.settings-scroll {
  flex: 1 1 auto;
  align-self: stretch;
  min-height: 0;
  overflow-y: auto;
  padding: 36px 48px;
  width: 100%;
  box-sizing: border-box;
  animation: fadeUp 0.3s var(--ease-out);
}
.settings-head { margin-bottom: 24px; }
.settings-brand {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 12px;
}
.settings-brand-mark {
  width: 42px;
  height: 42px;
  border-radius: 15px;
  border: 1px solid var(--border);
  background: linear-gradient(180deg, rgba(255,255,255,0.98), rgba(242,247,255,0.9));
  box-shadow: var(--shadow-sm);
  display: flex;
  align-items: center;
  justify-content: center;
}
.settings-brand-logo {
  width: 26px;
  height: 26px;
  object-fit: contain;
  display: block;
}
.settings-brand-fallback {
  font-family: var(--font-display);
  font-size: 20px;
  font-weight: 700;
  color: var(--accent-text);
  line-height: 1;
}
.settings-brand-copy {
  display: flex;
  flex-direction: column;
  gap: 3px;
  line-height: 1;
}
.settings-brand-kicker {
  font-size: 10px;
  font-weight: 700;
  color: var(--text-3);
  letter-spacing: 0.14em;
  text-transform: uppercase;
}
.settings-brand-name {
  font-size: 16px;
  font-weight: 700;
  color: var(--text-1);
  font-family: var(--font-display);
}
.settings-title { font-family: var(--font-display); font-size: 22px; font-weight: 700; letter-spacing: -0.01em; }
.settings-desc { font-size: 13px; color: var(--text-2); margin-top: 4px; }

/* AI Config */
.setup-panel {
  padding: 18px 18px 16px;
  margin-bottom: 18px;
}
.setup-panel-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 14px;
}

.setup-panel-head.compact { margin-bottom: 12px; }
.setup-kicker {
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--text-3);
  margin-bottom: 4px;
}
.setup-title {
  font-size: 16px;
  font-weight: 700;
  color: var(--text-0);
}
.setup-title-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 12px;
}
.setup-title-row .setup-title {
  margin: 0;
}
.setup-title-actions {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
.setup-desc {
  font-size: 12px;
  color: var(--text-2);
  margin-top: 4px;
}
.preset-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}
.preset-grid.compact {
  grid-template-columns: repeat(2, minmax(0, 1fr));
  margin-top: 8px;
}
.preset-card {
  border: 1px solid var(--border);
  border-radius: 16px;
  background: rgba(255,255,255,0.82);
  padding: 12px 13px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.preset-card-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.preset-service { font-size: 12px; font-weight: 600; }
.preset-model { font-size: 12px; color: var(--text-1); }
.preset-base { font-size: 11px; color: var(--text-3); }
.template-row { display: flex; flex-wrap: wrap; gap: 8px; }
.template-type-chip {
  border: 1px solid var(--border);
  background: rgba(255,255,255,0.82);
  color: var(--text-1);
  border-radius: 999px;
  padding: 8px 12px;
  font-size: 12px;
  cursor: pointer;
  transition: 0.15s;
}
.template-type-chip:hover {
  border-color: var(--accent);
  color: var(--accent-text);
  background: var(--accent-bg);
}
.sections { display: flex; flex-direction: column; gap: 24px; }
.section-head { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }
.section-title { font-size: 13px; font-weight: 600; }
.section-subtitle { font-size: 11px; color: var(--text-3); margin-top: 2px; }
.config-list { display: flex; flex-direction: column; gap: 6px; }
.config-row { display: flex; align-items: center; gap: 8px; padding: 10px 14px; }
.config-info { flex: 1; display: flex; align-items: center; gap: 10px; min-width: 0; }
.config-main { min-width: 0; display: flex; flex-direction: column; gap: 4px; }
.config-line { display: flex; align-items: center; gap: 8px; min-width: 0; }
.config-provider { font-size: 13px; font-weight: 600; }
.config-name { font-size: 12px; color: var(--text-2); }
.config-model { font-size: 11px; color: var(--text-2); }
.config-base { font-size: 11px; color: var(--text-3); }
.config-empty { font-size: 12px; color: var(--text-3); padding: 12px 0; }

.toggle { position: relative; width: 30px; height: 17px; cursor: pointer; flex-shrink: 0; }
.toggle input { opacity: 0; width: 0; height: 0; }
.toggle span { position: absolute; inset: 0; background: var(--bg-3); border-radius: 99px; transition: 0.2s; }
.toggle span::before { content: ''; position: absolute; width: 13px; height: 13px; left: 2px; bottom: 2px; background: var(--bg-0); border-radius: 50%; transition: 0.2s; box-shadow: var(--shadow); }
.toggle input:checked + span { background: var(--accent); }
.toggle input:checked + span::before { transform: translateX(13px); }

/* Agent */
.agent-list { display: flex; flex-direction: column; gap: 8px; }
.agent-card { overflow: hidden; }
.agent-card-head { display: flex; align-items: center; gap: 10px; padding: 14px 16px; cursor: pointer; transition: background 0.1s; }
.agent-card-head:hover { background: var(--bg-hover); }
.agent-type-badge { width: 36px; height: 36px; border-radius: var(--radius); background: var(--accent-bg); color: var(--accent); display: flex; align-items: center; justify-content: center; font-size: 16px; flex-shrink: 0; }
.agent-card-body { padding: 0 16px 16px; display: flex; flex-direction: column; gap: 12px; border-top: 1px solid var(--border); padding-top: 16px; }
.agent-card-foot { display: flex; align-items: center; gap: 8px; padding-top: 8px; }

/* Skills 布局 */
.skills-layout {
  display: flex;
  flex-direction: row;
  flex: 1;
  min-height: 0;
  overflow: hidden;
}
.skills-agent-list {
  width: 200px; flex-shrink: 0; border-right: 1px solid var(--border);
  background: var(--bg-1); display: flex; flex-direction: column;
  overflow-y: auto;
}
.skills-agent-title {
  font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.1em;
  color: var(--text-3); padding: 14px 14px 8px;
}
.skills-agent-item {
  display: flex; align-items: center; gap: 8px;
  padding: 9px 14px; font-size: 13px; cursor: pointer;
  border: none; background: none; color: var(--text-2);
  transition: all 0.12s; width: 100%; text-align: left;
  border-radius: 0;
}
.skills-agent-item:hover { background: var(--bg-hover); color: var(--text-0); }
.skills-agent-item.active { background: var(--accent-bg); color: var(--accent-text); font-weight: 600; }
.skills-agent-label { flex: 1; }
.skill-count-badge {
  font-size: 10px; font-weight: 700; font-family: var(--font-mono);
  background: var(--accent-bg); color: var(--accent-text);
  padding: 1px 5px; border-radius: 99px;
}
.skills-agent-item.active .skill-count-badge { background: rgba(255,255,255,0.2); color: inherit; }
.skills-main { flex: 1; overflow: hidden; display: flex; flex-direction: column; min-width: 0; }

/* Skill */
.skill-list { display: flex; flex-direction: column; gap: 8px; }
.skill-card { overflow: hidden; }
.skill-card-head { display: flex; align-items: center; gap: 10px; padding: 12px 16px; cursor: pointer; transition: background 0.1s; }
.skill-card-head:hover { background: var(--bg-hover); }
.skill-card-body { padding: 0 16px 16px; display: flex; flex-direction: column; gap: 10px; border-top: 1px solid var(--border); padding-top: 12px; }
.skill-card-foot { display: flex; align-items: center; gap: 8px; }

/* Shared */
.field { display: flex; flex-direction: column; gap: 5px; }
.field-inline {
  flex-direction: row;
  align-items: center;
  gap: 8px;
}
.field-inline .field-label { margin: 0; }
.field-label { font-size: 12px; font-weight: 500; color: var(--text-1); }
.field-hint { font-size: 11px; color: var(--text-3); margin-top: 2px; }
.field-row { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }

.overlay { position: fixed; inset: 0; background: rgba(34,45,66,0.32); backdrop-filter: blur(8px); display: flex; align-items: center; justify-content: center; z-index: 100; animation: fadeIn 0.18s var(--ease-out); }
.modal { padding: 28px; width: 420px; display: flex; flex-direction: column; gap: 12px; box-shadow: var(--shadow-elevated); }
.modal-title { font-family: var(--font-display); font-size: 18px; font-weight: 700; }
.modal-actions { display: flex; justify-content: flex-end; gap: 8px; padding-top: 6px; }
.config-modal { width: min(720px, calc(100vw - 40px)); max-height: calc(100vh - 48px); overflow-y: auto; }
.config-modal-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}
.modal-note {
  margin-top: 6px;
  font-size: 12px;
  color: var(--text-2);
}
.preset-picker {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.preset-pill {
  border: 1px solid var(--border);
  background: rgba(255,255,255,0.72);
  color: var(--text-1);
  border-radius: 999px;
  padding: 8px 11px;
  font-size: 12px;
  cursor: pointer;
}
.preset-pill:hover {
  border-color: var(--accent);
  background: var(--accent-bg);
  color: var(--accent-text);
}
.endpoint-hint {
  margin-top: -4px;
  padding: 10px 12px;
  border-radius: 12px;
  border: 1px dashed var(--border);
  background: rgba(244,248,255,0.72);
  font-size: 12px;
}
.test-result {
  display: flex;
  flex-direction: column;
  gap: 8px;
  border-radius: 14px;
  padding: 12px;
  border: 1px solid var(--border);
  background: rgba(255,255,255,0.72);
}
.test-result.ok { border-color: rgba(74, 167, 92, 0.28); }
.test-result.bad { border-color: rgba(201, 88, 68, 0.28); }
.test-result-head {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: var(--text-1);
}
.test-result-url,
.test-result-preview {
  font-size: 11px;
  color: var(--text-3);
  word-break: break-all;
}
.huobao-grid {
  display: grid;
  grid-template-columns: repeat(1, minmax(0, 1fr));
  gap: 10px;
}
.huobao-grid .field-hint a {
  color: var(--accent);
  text-decoration: none;
  font-weight: 500;
}
.huobao-grid .field-hint a:hover {
  text-decoration: underline;
}
.field-hint a {
  color: var(--accent);
  text-decoration: none;
  font-weight: 500;
}
.field-hint a:hover {
  text-decoration: underline;
}

.aistarslab-pricing-table .aistarslab-pricing-channel-row td {
  background: var(--surface-2, rgba(255, 255, 255, 0.04));
  border-top: 1px solid var(--border, rgba(255, 255, 255, 0.08));
  padding-top: 12px;
  padding-bottom: 8px;
}
.aistarslab-pricing-channel-title {
  margin-left: 8px;
  font-weight: 600;
}
.aistarslab-pricing-action {
  font-size: 11px;
  margin-top: 2px;
  word-break: break-all;
}
.aistarslab-pricing-model-disabled td {
  opacity: 0.55;
}
.aistarslab-remote-panel {
  margin-top: 10px;
  padding: 12px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--bg-1);
}

.aistarslab-remote-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 8px;
}

.aistarslab-remote-title {
  font-size: 12px;
  font-weight: 600;
  color: var(--text-2);
}

.aistarslab-remote-error {
  margin: 0;
  font-size: 12px;
  color: #e57373;
}

.aistarslab-remote-channel + .aistarslab-remote-channel {
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px dashed var(--border);
}

.aistarslab-remote-channel-head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 4px;
}

.aistarslab-remote-desc,
.aistarslab-remote-meta-line {
  margin: 0 0 6px;
  font-size: 11px;
  line-height: 1.5;
}

.aistarslab-remote-models {
  margin: 0;
  padding-left: 18px;
  display: grid;
  gap: 6px;
}

.aistarslab-remote-models li {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  line-height: 1.4;
}

.aistarslab-remote-models code {
  font-size: 11px;
  padding: 1px 6px;
  border-radius: 6px;
  background: var(--bg-2);
}

@media (max-width: 900px) {
  .preset-grid,
  .preset-grid.compact {
    grid-template-columns: 1fr;
  }

  .settings-layout {
    flex-direction: column;
  }

  .settings-nav {
    width: 100%;
    flex-direction: row;
    flex-wrap: nowrap;
    align-items: stretch;
    gap: 10px;
    padding: 10px 12px;
    border-right: none;
    border-bottom: 1px solid var(--border);
    overflow-x: auto;
    overflow-y: hidden;
    -webkit-overflow-scrolling: touch;
    scrollbar-width: thin;
  }

  .nav-group {
    flex-direction: row;
    flex-wrap: nowrap;
    align-items: center;
    gap: 6px;
    flex-shrink: 0;
  }

  .nav-group-label {
    display: none;
  }

  .nav-item {
    width: auto;
    white-space: nowrap;
    padding: 8px 12px;
    font-size: 13px;
  }

  .nav-advanced {
    flex-shrink: 0;
    padding: 6px 8px;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--bg-2);
    max-width: 220px;
  }

  .advanced-note {
    display: none;
  }

  .advanced-toggle {
    grid-template-columns: auto auto;
    gap: 8px;
  }

  .advanced-toggle span:first-child {
    white-space: nowrap;
    font-size: 11px;
  }

  .settings-scroll {
    padding: 20px 16px 32px;
    overflow-x: auto;
  }

  .settings-title {
    font-size: 18px;
  }

  .setup-panel-head {
    flex-direction: column;
    align-items: stretch;
    gap: 12px;
  }

  .user-table {
    min-width: 640px;
  }

  .user-create-form {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 480px) {
  .settings-nav {
    padding: 8px 10px;
  }

  .settings-scroll {
    padding: 16px 12px 28px;
  }

  .settings-brand {
    display: none;
  }
}
</style>
