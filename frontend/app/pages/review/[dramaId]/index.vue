<template>
  <div class="mt-body-fill mt-page">
    <aside class="mt-side">
      <div class="mt-side-title">
        <button type="button" class="mt-btn mt-btn-ghost mt-btn-xs" @click="navigateTo('/review')">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
          返回列表
        </button>
      </div>
      <div class="mt-side-group">当前项目</div>
      <div class="mt-side-item active" style="cursor:default">{{ drama?.title || '…' }}</div>
      <div class="mt-side-group">团队内项目</div>
      <button
        v-for="p in otherProjects"
        :key="p.id"
        type="button"
        class="mt-side-item"
        @click="navigateTo(`/review/${p.id}`)"
      >
        {{ p.title }}
      </button>
    </aside>

    <section class="mt-content" style="border-right:1px solid var(--mt-border)">
      <div class="mt-content-head">
        <div>
          <h2 style="margin:0 0 6px;font-size:18px">{{ drama?.title }}</h2>
          <div class="mt-tabs" style="margin:0">
            <button type="button" class="mt-tab" :class="{ active: tab === 'files' }" @click="tab = 'files'">
              <svg class="mt-tab-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 6.5a1.5 1.5 0 0 1 1.5-1.5h4.4l2 2.4h6.6a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5H5a1.5 1.5 0 0 1-1.5-1.5z" /></svg>
              文件
            </button>
            <button type="button" class="mt-tab" :class="{ active: tab === 'packages' }" @click="tab = 'packages'">
              <svg class="mt-tab-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M20.5 8.2 12 3.4 3.5 8.2 12 13z" /><path d="M3.5 8.2v8.1L12 21.2l8.5-4.9V8.2" /></svg>
              审片包
            </button>
            <button type="button" class="mt-tab" :class="{ active: tab === 'members' }" @click="tab = 'members'">
              <svg class="mt-tab-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8.2" r="3.2" /><path d="M3.2 19.6c0-3.2 2.6-5.1 5.8-5.1s5.8 1.9 5.8 5.1" /><path d="M16.8 5.4a3 3 0 0 1 0 5.6M18.4 19.6c0-2.2-.7-3.7-2-4.6" /></svg>
              成员
            </button>
            <button type="button" class="mt-tab" :class="{ active: tab === 'flows' }" @click="tab = 'flows'">
              <svg class="mt-tab-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="6.5" cy="6" r="2.5" /><circle cx="17.5" cy="18" r="2.5" /><path d="M6.5 8.5v6.6a2.9 2.9 0 0 0 2.9 2.9h5.6" /></svg>
              流程
            </button>
            <button type="button" class="mt-tab" :class="{ active: tab === 'shares' }" @click="openShares">
              <svg class="mt-tab-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="17.5" cy="6" r="2.5" /><circle cx="6.5" cy="12" r="2.5" /><circle cx="17.5" cy="18" r="2.5" /><path d="M8.7 10.8l6.6-3.6M8.7 13.2l6.6 3.6" /></svg>
              分享
            </button>
            <button type="button" class="mt-tab" :class="{ active: tab === 'settings' }" @click="tab = 'settings'">
              <svg class="mt-tab-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h8M17 7h3M4 17h3M12 17h8" /><circle cx="14.5" cy="7" r="2.2" /><circle cx="9.5" cy="17" r="2.2" /></svg>
              设置
            </button>
            <button type="button" class="mt-tab" :class="{ active: tab === 'trash' }" @click="openTrash">
              <svg class="mt-tab-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9.5 7V5h5v2M6.5 7l.9 12.5h9.2L17.5 7" /><path d="M10 11v5M14 11v5" /></svg>
              回收站
            </button>
          </div>
        </div>
        <div class="mt-actions">
          <span style="color:var(--mt-text-3);font-size:12px">{{ headCountLabel }}</span>
          <button
            v-if="tab === 'files'"
            type="button"
            class="mt-btn mt-btn-primary"
            :disabled="!selectedEpisode || uploading"
            @click="triggerUpload"
          >
            {{ uploading ? uploadPhaseLabel : '上传整集' }}
          </button>
          <button
            v-else-if="tab === 'shares'"
            type="button"
            class="mt-btn mt-btn-primary"
            :disabled="!selectedEpisode?.latest_submission || shareBusy"
            @click="showShareForm = true"
          >
            创建链接
          </button>
          <input ref="fileRef" type="file" accept="video/mp4,video/webm,video/quicktime,.mp4,.mov,.webm" hidden @change="onUpload">
        </div>
      </div>

      <p v-if="error" class="mt-hint">{{ error }}</p>
      <div v-if="uploading" class="mt-upload-progress">
        <div class="mt-upload-progress-label">
          <span>{{ uploadPhaseLabel }}{{ uploadFileName ? ` · ${uploadFileName}` : '' }}</span>
          <strong>{{ uploadPercent }}%</strong>
        </div>
        <div class="mt-upload-bar"><i :style="{ width: `${uploadPercent}%` }" /></div>
      </div>

      <template v-if="tab === 'files'">
        <div v-if="loading" class="mt-empty">加载中…</div>
        <div v-else-if="!episodes.length" class="mt-empty">该项目暂无分集</div>
        <div v-else class="mt-grid">
          <button
            v-for="ep in episodes"
            :key="ep.id"
            type="button"
            class="mt-file-card"
            :class="{ selected: selectedEpisode?.id === ep.id }"
            :style="ep.latest_submission?.color_mark ? { boxShadow: `inset 3px 0 0 ${ep.latest_submission.color_mark}` } : undefined"
            @click="selectedEpisode = ep"
            @dblclick="openPlayer(ep)"
            @contextmenu.prevent="openCtxMenu($event, ep)"
          >
            <div class="mt-file-thumb" :class="{ empty: !ep.latest_submission }">
              <img v-if="ep.latest_submission?.thumbnail_url" :src="mediaUrl(ep.latest_submission.thumbnail_url)" alt="">
              <video
                v-else-if="ep.latest_submission?.video_url"
                :src="mediaUrl(ep.latest_submission.video_url)"
                muted
                preload="metadata"
              />
              <div v-else class="mt-file-thumb-empty">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15.5V5.2" /><path d="M7.8 9.4 12 5.2l4.2 4.2" /><path d="M4.5 15.4v3.1A1.5 1.5 0 0 0 6 20h12a1.5 1.5 0 0 0 1.5-1.5v-3.1" /></svg>
                <span>未上传</span>
              </div>
              <span v-if="ep.latest_submission" class="mt-file-ver">v{{ ep.latest_submission.version }}</span>
            </div>
            <div class="mt-file-meta">
              <strong>{{ ep.latest_submission?.title || ep.display_name || `第${ep.episode_number}集.mp4` }}</strong>
              <div v-if="ep.latest_submission" class="mt-file-sub">
                <span>{{ formatDuration(ep.latest_submission?.duration_sec) }}</span>
                <span>{{ formatTime(ep.latest_submission?.created_at) }}</span>
              </div>
              <div style="margin-top:6px;display:flex;gap:6px;flex-wrap:wrap">
                <span class="mt-badge material">本集素材 {{ ep.system_shot_count || 0 }}</span>
                <span
                  v-if="ep.latest_submission"
                  class="mt-badge"
                  :class="ep.latest_submission.status"
                >{{ statusLabel(ep.latest_submission.status) }}</span>
                <span v-else class="mt-badge">未交片</span>
              </div>
            </div>
          </button>
        </div>
        <p style="margin-top:14px;color:var(--mt-text-3);font-size:12px">审片对象是整集交片；「本集素材」仅作对照。单击选中；双击进入；右键打开操作菜单。</p>

        <Teleport to="body">
          <div v-if="ctxOpen" class="mt-ctx-mask" @click="closeCtxMenu" @contextmenu.prevent="closeCtxMenu">
            <div
              class="mt-ctx-menu"
              :style="{ left: ctxX + 'px', top: ctxY + 'px' }"
              @click.stop
            >
              <button type="button" class="mt-ctx-item" @click="ctxAction('open')">
                <span>打开</span>
                <kbd>双击</kbd>
              </button>
              <button type="button" class="mt-ctx-item" @click="ctxAction('open_tab')">在新标签页打开</button>
              <div class="mt-ctx-sep" />

              <button type="button" class="mt-ctx-item" :disabled="!ctxEpisode" @click="ctxAction('upload')">
                {{ ctxEpisode?.latest_submission ? '上传新版本' : '上传整集' }}
              </button>
              <button type="button" class="mt-ctx-item" :disabled="!ctxEpisode?.latest_submission?.video_url" @click="ctxAction('download')">下载</button>
              <button type="button" class="mt-ctx-item" :disabled="!ctxEpisode?.latest_submission" @click="ctxAction('rename')">重命名</button>

              <div class="mt-ctx-sep" />
              <button type="button" class="mt-ctx-item" :disabled="!ctxEpisode?.latest_submission" @click="ctxAction('share')">分享…</button>
              <button type="button" class="mt-ctx-item" :disabled="!ctxEpisode?.latest_submission" @click="ctxAction('copy_link')">复制链接</button>
              <button type="button" class="mt-ctx-item" :disabled="!ctxEpisode?.latest_submission" @click="ctxAction('copy_share_hint')">复制分享页说明</button>

              <div class="mt-ctx-sep" />
              <div
                class="mt-ctx-item has-sub"
                :class="{ open: ctxSub === 'status', disabled: !ctxEpisode?.latest_submission }"
                @mouseenter="ctxEpisode?.latest_submission && (ctxSub = 'status')"
                @mouseleave="ctxSub === 'status' && (ctxSub = '')"
              >
                <button type="button" class="mt-ctx-item-btn" :disabled="!ctxEpisode?.latest_submission">设置状态</button>
                <span class="mt-ctx-caret">›</span>
                <div v-if="ctxSub === 'status'" class="mt-ctx-sub" @click.stop>
                  <button
                    v-for="s in statuses"
                    :key="s.key"
                    type="button"
                    class="mt-ctx-item"
                    :class="{ checked: ctxEpisode?.latest_submission?.status === s.key }"
                    @click="ctxAction('status', s.key)"
                  >
                    <span class="mt-ctx-dot" :style="{ background: statusDot(s.key) }" />
                    {{ s.label }}
                  </button>
                </div>
              </div>

              <div
                class="mt-ctx-item has-sub"
                :class="{ open: ctxSub === 'color', disabled: !ctxEpisode?.latest_submission }"
                @mouseenter="ctxEpisode?.latest_submission && (ctxSub = 'color')"
                @mouseleave="ctxSub === 'color' && (ctxSub = '')"
              >
                <button type="button" class="mt-ctx-item-btn" :disabled="!ctxEpisode?.latest_submission">颜色标记</button>
                <span class="mt-ctx-caret">›</span>
                <div v-if="ctxSub === 'color'" class="mt-ctx-sub mt-ctx-sub-colors" @click.stop>
                  <button
                    v-for="c in colorPresets"
                    :key="c"
                    type="button"
                    class="mt-ctx-swatch"
                    :class="{ active: (ctxEpisode?.latest_submission?.color_mark || '').toLowerCase() === c.toLowerCase() }"
                    :style="{ background: c }"
                    :title="c"
                    @click="ctxAction('color', c)"
                  />
                  <button type="button" class="mt-ctx-item" @click="ctxAction('color', null)">清除颜色</button>
                </div>
              </div>

              <div
                class="mt-ctx-item has-sub"
                :class="{ open: ctxSub === 'export', disabled: !ctxEpisode?.latest_submission }"
                @mouseenter="ctxEpisode?.latest_submission && (ctxSub = 'export')"
                @mouseleave="ctxSub === 'export' && (ctxSub = '')"
              >
                <button type="button" class="mt-ctx-item-btn" :disabled="!ctxEpisode?.latest_submission">导出意见</button>
                <span class="mt-ctx-caret">›</span>
                <div v-if="ctxSub === 'export'" class="mt-ctx-sub" @click.stop>
                  <button type="button" class="mt-ctx-item" @click="ctxAction('export', 'html')">导出 HTML</button>
                  <button type="button" class="mt-ctx-item" @click="ctxAction('export', 'csv')">导出 CSV</button>
                  <button type="button" class="mt-ctx-item" @click="ctxAction('export', 'json')">导出 JSON</button>
                </div>
              </div>

              <button type="button" class="mt-ctx-item" :disabled="!ctxEpisode?.latest_submission" @click="ctxAction('versions')">查看版本 / 对比</button>
              <button type="button" class="mt-ctx-item" :disabled="!ctxEpisode?.latest_submission" @click="ctxAction('flow')">发起流程…</button>

              <div class="mt-ctx-sep" />
              <button type="button" class="mt-ctx-item danger" :disabled="!ctxEpisode?.latest_submission" @click="ctxAction('trash')">移入回收站</button>
            </div>
          </div>
        </Teleport>
      </template>

      <template v-else-if="tab === 'packages'">
        <div class="mt-share-form">
          <div class="mt-share-form-title">创建多文件审片包</div>
          <div class="mt-share-form-row">
            <label>名称</label>
            <input v-model="packageTitle" class="mt-search" style="min-width:220px" placeholder="例如：第1-3集合审">
          </div>
          <div class="mt-share-form-row" style="align-items:flex-start">
            <label>成片</label>
            <div style="display:flex;flex-direction:column;gap:6px;max-height:180px;overflow:auto;flex:1">
              <label v-for="ep in episodesWithSubmission" :key="ep.id" style="display:flex;gap:8px;align-items:center;font-size:13px">
                <input v-model="packageSubmissionIds" type="checkbox" :value="ep.latest_submission.id">
                第{{ ep.episode_number }}集 · v{{ ep.latest_submission.version }}
              </label>
              <span v-if="!episodesWithSubmission.length" style="color:var(--mt-text-3)">暂无已上传成片</span>
            </div>
          </div>
          <div style="display:flex;justify-content:flex-end">
            <button type="button" class="mt-btn mt-btn-primary" :disabled="packageBusy" @click="createPackage">{{ packageBusy ? '创建中…' : '创建审片包' }}</button>
          </div>
        </div>
        <div v-if="!packages.length" class="mt-empty">暂无审片包</div>
        <div v-else class="mt-share-list">
          <div v-for="pkg in packages" :key="pkg.id" class="mt-share-row">
            <div class="mt-share-main">
              <strong>{{ pkg.title }}</strong>
              <div class="mt-file-sub">
                <span>{{ pkg.item_count }} 个文件</span>
                <span>{{ formatTime(pkg.created_at) }}</span>
                <span>{{ pkg.created_by_name || '—' }}</span>
              </div>
              <div class="mt-file-sub" style="margin-top:4px">
                <span v-for="it in (pkg.items || [])" :key="it.id">第{{ it.episode_number || '?' }}集v{{ it.submission?.version || '?' }}</span>
              </div>
            </div>
            <div class="mt-share-actions">
              <button type="button" class="mt-btn" :disabled="packageBusy" @click="removePackage(pkg)">删除</button>
            </div>
          </div>
        </div>
      </template>

      <template v-else-if="tab === 'members'">
        <div class="mt-share-form">
          <div class="mt-share-form-title">添加 / 更新项目成员</div>
          <div class="mt-share-form-row">
            <label>成员</label>
            <select v-model.number="memberUserId" class="mt-search" style="min-width:200px">
              <option :value="0">选择 OPC 成员</option>
              <option v-for="m in opcMembers" :key="m.user_id" :value="m.user_id">{{ m.display_name || m.username }}</option>
            </select>
          </div>
          <div class="mt-share-form-row">
            <label>角色</label>
            <select v-model="memberRole" class="mt-search" style="min-width:140px">
              <option value="admin">管理员</option>
              <option value="editor">编辑</option>
              <option value="reviewer">审片人</option>
              <option value="viewer">仅查看</option>
              <option value="external">外部协作</option>
            </select>
          </div>
          <div style="display:flex;justify-content:flex-end">
            <button type="button" class="mt-btn mt-btn-primary" :disabled="!memberUserId || memberBusy" @click="saveMember">保存</button>
          </div>
          <p style="color:var(--mt-text-3);font-size:12px;margin:8px 0 0">当前你的角色：{{ acl?.role || 'reviewer' }}（{{ acl?.source || 'opc_default' }}）</p>
        </div>
        <div v-if="!members.length" class="mt-empty">尚未单独配置成员（OPC 成员默认按审片人权限）</div>
        <div v-else class="mt-share-list">
          <div v-for="m in members" :key="m.id" class="mt-share-row">
            <div class="mt-share-main">
              <strong>{{ m.display_name || m.username || m.user_id }}</strong>
              <div class="mt-file-sub">
                <span>{{ m.role }}</span>
                <span v-if="m.can_upload">上传</span>
                <span v-if="m.can_download">下载</span>
                <span v-if="m.can_share">分享</span>
                <span v-if="m.can_delete">删除</span>
                <span v-if="m.can_manage_flow">流程</span>
              </div>
            </div>
            <div class="mt-share-actions">
              <button type="button" class="mt-btn" :disabled="memberBusy" @click="removeMember(m)">移除</button>
            </div>
          </div>
        </div>
      </template>

      <template v-else-if="tab === 'flows'">
        <div class="mt-share-form">
          <div class="mt-share-form-title">创建流程模板</div>
          <div class="mt-share-form-row">
            <label>名称</label>
            <input v-model="flowName" class="mt-search" style="min-width:200px" placeholder="例如：客户终审流">
          </div>
          <div class="mt-share-form-row">
            <label>节点</label>
            <input v-model="flowNodesText" class="mt-search" style="min-width:280px" placeholder="一审:or:first_pass,二审:and:second_pass,终审:or:approved">
          </div>
          <div class="mt-share-form-row">
            <label></label>
            <label style="display:flex;gap:6px;align-items:center"><input v-model="flowIsDefault" type="checkbox">设为默认</label>
          </div>
          <div style="display:flex;justify-content:flex-end">
            <button type="button" class="mt-btn mt-btn-primary" :disabled="flowBusy" @click="createFlow">创建</button>
          </div>
          <p style="color:var(--mt-text-3);font-size:12px;margin-top:8px">节点格式：名称:或签/会签:目标状态，逗号分隔。or=或签，and=会签。</p>
        </div>
        <div v-if="!flows.length" class="mt-empty">暂无流程</div>
        <div v-else class="mt-share-list">
          <div v-for="f in flows" :key="f.id" class="mt-share-row">
            <div class="mt-share-main">
              <strong>{{ f.name }} <span v-if="f.is_default" class="mt-badge approved">默认</span></strong>
              <div class="mt-file-sub">
                <span v-for="n in (f.nodes || [])" :key="n.id">{{ n.name }}({{ n.sign_mode === 'and' ? '会签' : '或签' }}→{{ n.target_status || '—' }})</span>
              </div>
            </div>
            <div class="mt-share-actions">
              <button type="button" class="mt-btn" :disabled="flowBusy || f.is_default" @click="removeFlow(f)">删除</button>
            </div>
          </div>
        </div>
        <div v-if="report" class="mt-share-form" style="margin-top:16px">
          <div class="mt-share-form-title">本项目报表</div>
          <div class="mt-file-sub" style="gap:12px">
            <span>成片 {{ report.summary?.submission_count || 0 }}</span>
            <span>批注 {{ report.summary?.comment_count || 0 }}</span>
            <span>待办 {{ report.summary?.pending_task_count || 0 }}</span>
            <span>进行中流程 {{ report.summary?.running_flow_count || 0 }}</span>
          </div>
        </div>
      </template>

      <template v-else-if="tab === 'settings'">
        <div class="mt-share-form">
          <div class="mt-share-form-title">项目设置</div>
          <div class="mt-share-form-row">
            <label>色标</label>
            <input v-model="settingsColor" type="color" style="width:40px;height:32px;border:none;background:transparent">
          </div>
          <div class="mt-share-form-row">
            <label>品牌名</label>
            <input v-model="settingsBrand" class="mt-search" style="min-width:220px" placeholder="分享页展示">
          </div>
          <div style="display:flex;justify-content:flex-end;margin-bottom:16px">
            <button type="button" class="mt-btn mt-btn-primary" @click="saveSettings">保存设置</button>
          </div>
          <div class="mt-share-form-title">自定义审阅状态</div>
          <div class="mt-share-form-row">
            <input v-model="newStatusLabel" class="mt-search" style="min-width:160px" placeholder="新状态名称">
            <input v-model="newStatusColor" type="color" style="width:36px;height:32px;border:none;background:transparent">
            <button type="button" class="mt-btn" @click="addStatus">添加</button>
          </div>
          <div class="mt-share-list">
            <div v-for="s in statuses" :key="s.key" class="mt-share-row">
              <div class="mt-share-main">
                <strong :style="{ color: s.color || undefined }">{{ s.label }}</strong>
                <div class="mt-file-sub"><span>{{ s.key }}</span><span v-if="s.is_builtin">内置</span></div>
              </div>
              <div class="mt-share-actions">
                <button type="button" class="mt-btn" :disabled="s.is_builtin" @click="removeStatus(s)">删除</button>
              </div>
            </div>
          </div>
          <div class="mt-share-form-title" style="margin-top:16px">评论标签</div>
          <div class="mt-share-form-row">
            <input v-model="newTagName" class="mt-search" style="min-width:160px" placeholder="标签名">
            <input v-model="newTagColor" type="color" style="width:36px;height:32px;border:none;background:transparent">
            <button type="button" class="mt-btn" @click="addTag">添加</button>
          </div>
          <div class="mt-share-list">
            <div v-for="t in commentTags" :key="t.id" class="mt-share-row">
              <div class="mt-share-main"><strong :style="{ color: t.color || undefined }">{{ t.name }}</strong></div>
              <div class="mt-share-actions">
                <button type="button" class="mt-btn" @click="removeTag(t)">删除</button>
              </div>
            </div>
          </div>
          <div class="mt-share-form-title" style="margin-top:16px">操作日志</div>
          <div class="mt-share-list">
            <div v-for="a in activity" :key="a.id" class="mt-share-row">
              <div class="mt-share-main">
                <strong>{{ a.action }}</strong>
                <div class="mt-file-sub">
                  <span>{{ a.actor_name || '系统' }}</span>
                  <span>{{ formatTime(a.created_at) }}</span>
                  <span>{{ a.detail || '' }}</span>
                </div>
              </div>
            </div>
            <div v-if="!activity.length" class="mt-empty">暂无日志</div>
          </div>
        </div>
      </template>

      <template v-else-if="tab === 'shares'">
        <div v-if="showShareForm" class="mt-share-form">
          <div class="mt-share-form-title">创建免登分享</div>
          <div class="mt-share-form-row">
            <label>目标</label>
            <strong v-if="selectedEpisode?.latest_submission">
              第{{ selectedEpisode.episode_number }}集 · v{{ selectedEpisode.latest_submission.version }}
            </strong>
            <span v-else style="color:var(--mt-text-3)">请先在「文件」页选中已上传分集</span>
          </div>
          <div class="mt-share-form-row">
            <label>权限</label>
            <select v-model="sharePermission" class="mt-search" style="min-width:140px">
              <option value="comment">可批注</option>
              <option value="view">仅查看</option>
            </select>
          </div>
          <div class="mt-share-form-row">
            <label>有效期</label>
            <select v-model="shareExpires" class="mt-search" style="min-width:140px">
              <option value="7">7 天</option>
              <option value="30">30 天</option>
              <option value="90">90 天</option>
              <option value="0">永久</option>
            </select>
          </div>
          <div class="mt-share-form-row">
            <label>密码</label>
            <input v-model="sharePassword" class="mt-search" style="min-width:140px" placeholder="可选">
          </div>
          <div class="mt-share-form-row">
            <label>选项</label>
            <label style="display:flex;gap:4px;align-items:center"><input v-model="shareAllowDownload" type="checkbox">下载</label>
            <label style="display:flex;gap:4px;align-items:center;margin-left:8px"><input v-model="shareEnableWatermark" type="checkbox">水印</label>
            <label style="display:flex;gap:4px;align-items:center;margin-left:8px"><input v-model="shareAutoplay" type="checkbox">自动播放</label>
          </div>
          <div class="mt-share-form-row">
            <label>水印文</label>
            <input v-model="shareWatermark" class="mt-search" style="min-width:140px" placeholder="可选">
          </div>
          <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:10px">
            <button type="button" class="mt-btn" @click="showShareForm = false">取消</button>
            <button
              type="button"
              class="mt-btn mt-btn-primary"
              :disabled="!selectedEpisode?.latest_submission || shareBusy"
              @click="createShareFromSelected"
            >{{ shareBusy ? '创建中…' : '创建并复制' }}</button>
          </div>
        </div>

        <div v-if="sharesLoading" class="mt-empty">加载分享中…</div>
        <div v-else-if="!shares.length" class="mt-empty">暂无分享链接。</div>
        <div v-else class="mt-share-list">
          <div v-for="s in shares" :key="s.id" class="mt-share-row" :class="{ expired: s.expired }">
            <div class="mt-share-main">
              <strong>第{{ s.episode_number || '?' }}集 · v{{ s.submission_version || '?' }}</strong>
              <div class="mt-file-sub">
                <span>{{ s.permission === 'view' ? '仅查看' : '可批注' }}</span>
                <span>{{ formatTime(s.created_at) }}</span>
                <span v-if="s.expired" class="mt-badge warn">已过期</span>
                <span v-else-if="s.expires_at">到期 {{ formatTime(s.expires_at) }}</span>
                <span v-else>永久有效</span>
                <span v-if="s.submission_deleted" class="mt-badge warn">成片已删</span>
              </div>
              <code class="mt-share-url">{{ shareAbsolute(s.path) }}</code>
            </div>
            <div class="mt-share-actions">
              <button type="button" class="mt-btn" :disabled="s.expired" @click="copyText(shareAbsolute(s.path))">复制</button>
              <button type="button" class="mt-btn" :disabled="shareBusy" @click="revokeShare(s)">撤销</button>
            </div>
          </div>
        </div>
      </template>

      <template v-else>
        <div v-if="trashLoading" class="mt-empty">加载回收站…</div>
        <div v-else-if="!trashItems.length" class="mt-empty">回收站为空</div>
        <div v-else class="mt-share-list">
          <div v-for="item in trashItems" :key="item.id" class="mt-share-row">
            <div class="mt-share-main">
              <strong>第{{ item.episode_number || '?' }}集 · v{{ item.version }} · {{ item.title || '成片' }}</strong>
              <div class="mt-file-sub">
                <span>{{ statusLabel(item.status) }}</span>
                <span>删除于 {{ formatTime(item.deleted_at) }}</span>
                <span>{{ item.uploaded_by_name || '—' }}</span>
              </div>
            </div>
            <div class="mt-share-actions">
              <button type="button" class="mt-btn mt-btn-primary" :disabled="trashBusy" @click="restoreItem(item)">恢复</button>
              <button type="button" class="mt-btn" :disabled="trashBusy" @click="purgeItem(item)">彻底删除</button>
            </div>
          </div>
        </div>
      </template>
    </section>

    <aside class="mt-info-panel">
      <h3>项目信息</h3>
      <div class="mt-proj-avatar" :style="{ background: avatarColor(drama?.title), width: '64px', height: '64px', fontSize: '22px', marginBottom: '12px' }">
        {{ (drama?.title || '?').slice(0, 1) }}
      </div>
      <div class="mt-info-row"><span>项目归属</span><strong>{{ drama?.owner_label || '内部项目' }}</strong></div>
      <div class="mt-info-row"><span>分集数</span><strong>{{ drama?.episode_count || 0 }}</strong></div>
      <div class="mt-info-row"><span>已上传文件</span><strong>{{ drama?.file_count || 0 }}</strong></div>
      <div class="mt-info-row"><span>待审版本</span><strong>{{ drama?.pending_count || 0 }}</strong></div>
      <div class="mt-info-row"><span>更新时间</span><strong>{{ formatTime(drama?.updated_at) }}</strong></div>
      <div style="margin-top:16px">
        <button
          type="button"
          class="mt-btn mt-btn-primary"
          style="width:100%"
          :disabled="!selectedEpisode"
          @click="selectedEpisode && openPlayer(selectedEpisode)"
        >
          进入审片
        </button>
      </div>
    </aside>
  </div>
</template>

<script setup>
import { toast } from 'vue-sonner'
import { reviewAPI, uploadAPI } from '~/composables/useApi'

definePageMeta({ layout: 'default' })

const route = useRoute()
const dramaId = computed(() => Number(route.params.dramaId))
const loading = ref(false)
const uploading = ref(false)
const uploadPercent = ref(0)
const uploadPhase = ref('')
const uploadFileName = ref('')
const error = ref('')
const drama = ref(null)
const episodes = ref([])
const otherProjects = ref([])
const selectedEpisode = ref(null)
const fileRef = ref(null)
const tab = ref('files')
const shares = ref([])
const sharesLoading = ref(false)
const shareBusy = ref(false)
const showShareForm = ref(false)
const sharePermission = ref('comment')
const shareExpires = ref('30')
const sharePassword = ref('')
const shareAllowDownload = ref(true)
const shareEnableWatermark = ref(false)
const shareWatermark = ref('')
const shareAutoplay = ref(false)
const trashItems = ref([])
const trashLoading = ref(false)
const trashBusy = ref(false)
const packages = ref([])
const packageTitle = ref('')
const packageSubmissionIds = ref([])
const packageBusy = ref(false)
const statuses = ref([])
const commentTags = ref([])
const activity = ref([])
const settingsColor = ref('#09caf5')
const settingsBrand = ref('')
const newStatusLabel = ref('')
const newStatusColor = ref('#94a3b8')
const newTagName = ref('')
const newTagColor = ref('#09caf5')
const members = ref([])
const opcMembers = ref([])
const acl = ref(null)
const memberUserId = ref(0)
const memberRole = ref('reviewer')
const memberBusy = ref(false)
const flows = ref([])
const flowName = ref('')
const flowNodesText = ref('一审:or:first_pass,二审:and:second_pass,终审:or:approved')
const flowIsDefault = ref(false)
const flowBusy = ref(false)
const report = ref(null)
const ctxOpen = ref(false)
const ctxX = ref(0)
const ctxY = ref(0)
const ctxEpisode = ref(null)
const ctxSub = ref('')
const colorPresets = ['#ef4444', '#f59e0b', '#22c55e', '#2dd4bf', '#3b82f6', '#09caf5', '#ec4899', '#a3a3a3']

const episodesWithSubmission = computed(() => episodes.value.filter(ep => ep.latest_submission?.id))

const headCountLabel = computed(() => {
  if (tab.value === 'shares') return `共 ${shares.value.length} 条链接`
  if (tab.value === 'trash') return `共 ${trashItems.value.length} 项`
  if (tab.value === 'packages') return `共 ${packages.value.length} 个审片包`
  if (tab.value === 'members') return `共 ${members.value.length} 名成员`
  if (tab.value === 'flows') return `共 ${flows.value.length} 个流程`
  if (tab.value === 'settings') return '项目配置'
  return `共 ${episodes.value.length} 项`
})

const uploadPhaseLabel = computed(() => {
  if (uploadPhase.value === 'meta') return '读取视频信息…'
  if (uploadPhase.value === 'upload') return '上传成片中…'
  if (uploadPhase.value === 'thumb') return '上传封面…'
  if (uploadPhase.value === 'register') return '登记审片版本…'
  return '上传中…'
})

function mediaUrl(url) {
  if (!url) return ''
  const s = String(url)
  if (/^https?:\/\//i.test(s) || s.startsWith('/')) return s
  return `/${s}`
}

function avatarColor(title) {
  const s = String(title || '')
  let hash = 0
  for (let i = 0; i < s.length; i++) hash = (hash * 31 + s.charCodeAt(i)) >>> 0
  const hues = [210, 250, 280, 160, 20, 340]
  return `hsl(${hues[hash % hues.length]} 55% 42%)`
}

function formatTime(v) {
  if (!v) return '—'
  const d = new Date(v)
  if (Number.isNaN(d.getTime())) return String(v).slice(0, 16).replace('T', ' ')
  const pad = n => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function formatDuration(sec) {
  const n = Math.max(0, Math.floor(Number(sec) || 0))
  if (!n) return '—'
  const m = Math.floor(n / 60)
  const s = n % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

function statusLabel(status) {
  const hit = statuses.value.find(s => s.key === status)
  if (hit) return hit.label
  if (status === 'approved') return '已通过'
  if (status === 'rejected') return '已驳回'
  if (status === 'first_pass') return '一审通过'
  if (status === 'second_pass') return '二审通过'
  return '待审阅'
}

function shareAbsolute(path) {
  if (typeof window === 'undefined') return path
  return `${window.location.origin}${path}`
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text)
    toast.success('已复制链接')
  } catch {
    toast.error('复制失败')
  }
}

function openPlayer(ep) {
  navigateTo(`/review/${dramaId.value}/${ep.id}`)
}

function openCtxMenu(e, ep) {
  selectedEpisode.value = ep
  ctxEpisode.value = ep
  ctxSub.value = ''
  const pad = 8
  const menuW = 240
  const menuH = 420
  ctxX.value = Math.min(e.clientX, window.innerWidth - menuW - 180 - pad)
  ctxY.value = Math.min(e.clientY, window.innerHeight - Math.min(menuH, window.innerHeight - pad * 2) - pad)
  ctxOpen.value = true
}

function closeCtxMenu() {
  ctxOpen.value = false
  ctxEpisode.value = null
  ctxSub.value = ''
}

function statusDot(key) {
  if (key === 'approved') return '#22c55e'
  if (key === 'rejected') return '#ef4444'
  if (key === 'first_pass' || key === 'second_pass') return '#3b82f6'
  if (key === 'pending') return '#f59e0b'
  return '#09caf5'
}

function onCtxKeydown(e) {
  if (e.key === 'Escape' && ctxOpen.value) closeCtxMenu()
}

onMounted(() => window.addEventListener('keydown', onCtxKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', onCtxKeydown))

async function ctxAction(action, payload) {
  const ep = ctxEpisode.value
  closeCtxMenu()
  if (!ep) return
  selectedEpisode.value = ep
  const sub = ep.latest_submission

  if (action === 'open') {
    openPlayer(ep)
    return
  }
  if (action === 'open_tab') {
    window.open(`/review/${dramaId.value}/${ep.id}`, '_blank')
    return
  }
  if (action === 'upload') {
    triggerUpload()
    return
  }
  if (action === 'download') {
    if (!sub?.video_url) return toast.warning('暂无成片可下载')
    window.open(mediaUrl(sub.video_url), '_blank')
    return
  }
  if (action === 'share') {
    showShareForm.value = true
    tab.value = 'shares'
    return
  }
  if (action === 'copy_link') {
    await copyText(`${window.location.origin}/review/${dramaId.value}/${ep.id}`)
    return
  }
  if (action === 'copy_share_hint') {
    await copyText(`审片链接：${window.location.origin}/review/${dramaId.value}/${ep.id}\n第${ep.episode_number}集 · ${sub?.title || ep.display_name || ''}`)
    return
  }
  if (action === 'export') {
    if (!sub?.id) return
    const format = payload === 'csv' || payload === 'json' ? payload : 'html'
    window.open(reviewAPI.exportComments(sub.id, format), '_blank')
    return
  }
  if (action === 'status') {
    if (!sub?.id) return
    try {
      await reviewAPI.setStatus(sub.id, { status: payload })
      toast.success(`状态：${statusLabel(payload)}`)
      await load()
    } catch (err) {
      toast.error(err?.message || '状态更新失败')
    }
    return
  }
  if (action === 'color') {
    if (!sub?.id) return
    try {
      await reviewAPI.updateSubmissionMeta(sub.id, { color_mark: payload || null })
      toast.success(payload ? '颜色已更新' : '已清除颜色')
      await load()
    } catch (err) {
      toast.error(err?.message || '更新失败')
    }
    return
  }
  if (action === 'rename') {
    if (!sub?.id) return
    const title = window.prompt('重命名成片', sub.title || ep.display_name || `第${ep.episode_number}集`)
    if (title == null) return
    try {
      await reviewAPI.updateSubmissionMeta(sub.id, { title: title.trim() || null })
      toast.success('已重命名')
      await load()
    } catch (err) {
      toast.error(err?.message || '重命名失败')
    }
    return
  }
  if (action === 'versions') {
    navigateTo(`/review/${dramaId.value}/${ep.id}?compare=1`)
    return
  }
  if (action === 'flow') {
    if (!sub?.id) return
    navigateTo(`/review/${dramaId.value}/${ep.id}?flow=1`)
    return
  }
  if (action === 'trash') {
    if (!sub?.id) return
    if (!confirm(`将第${ep.episode_number}集 v${sub.version} 移入回收站？`)) return
    try {
      await reviewAPI.deleteSubmission(sub.id)
      toast.success('已移入回收站')
      await load()
    } catch (err) {
      toast.error(err?.message || '删除失败')
    }
  }
}

function triggerUpload() {
  if (!selectedEpisode.value) {
    toast.warning('请先单击选择一集')
    return
  }
  if (Number(selectedEpisode.value.system_shot_count || 0) <= 2) {
    toast.error('素材镜头生成记录不符合要求')
    return
  }
  fileRef.value?.click()
}

function readVideoMeta(file) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file)
    const video = document.createElement('video')
    video.preload = 'metadata'
    video.muted = true
    video.src = url
    const done = (meta) => {
      URL.revokeObjectURL(url)
      resolve(meta)
    }
    video.onloadedmetadata = () => {
      const duration = Number(video.duration) || 0
      try {
        video.currentTime = Math.min(0.1, duration || 0)
      } catch {
        done({ duration_sec: duration, thumbnail_blob: null })
      }
    }
    video.onseeked = () => {
      try {
        const canvas = document.createElement('canvas')
        canvas.width = video.videoWidth || 640
        canvas.height = video.videoHeight || 360
        const ctx = canvas.getContext('2d')
        ctx?.drawImage(video, 0, 0, canvas.width, canvas.height)
        canvas.toBlob((blob) => {
          done({ duration_sec: Number(video.duration) || 0, thumbnail_blob: blob })
        }, 'image/jpeg', 0.82)
      } catch {
        done({ duration_sec: Number(video.duration) || 0, thumbnail_blob: null })
      }
    }
    video.onerror = () => done({ duration_sec: null, thumbnail_blob: null })
  })
}

async function onUpload(e) {
  const file = e.target?.files?.[0]
  e.target.value = ''
  if (!file || !selectedEpisode.value) return
  if (Number(selectedEpisode.value.system_shot_count || 0) <= 2) {
    toast.error('素材镜头生成记录不符合要求')
    return
  }
  uploading.value = true
  uploadPercent.value = 0
  uploadPhase.value = 'meta'
  uploadFileName.value = file.name || ''
  try {
    const meta = await readVideoMeta(file)
    uploadPhase.value = 'upload'
    uploadPercent.value = 1
    const uploaded = await uploadAPI.video(file, dramaId.value, {
      onProgress: (p) => {
        uploadPercent.value = Math.max(1, Math.min(95, Number(p) || 0))
      },
    })
    uploadPercent.value = 96
    const path = uploaded?.path || String(uploaded?.url || '').replace(/^\//, '')
    if (!path) throw new Error('上传未返回路径')

    let thumbnailUrl = null
    if (meta.thumbnail_blob) {
      uploadPhase.value = 'thumb'
      try {
        const thumbFile = new File([meta.thumbnail_blob], `ep${selectedEpisode.value.episode_number}-thumb.jpg`, { type: 'image/jpeg' })
        const thumb = await uploadAPI.image(thumbFile, dramaId.value)
        thumbnailUrl = thumb?.url || thumb?.path || null
      } catch {
        /* ignore thumb failure */
      }
    }

    uploadPhase.value = 'register'
    uploadPercent.value = 98
    await reviewAPI.createSubmission(dramaId.value, selectedEpisode.value.id, {
      video_path: path,
      video_url: uploaded?.url || uploaded?.oss_url || `/${path}`,
      thumbnail_url: thumbnailUrl,
      duration_sec: meta.duration_sec,
      title: file.name || `第${selectedEpisode.value.episode_number}集.mp4`,
    })
    uploadPercent.value = 100
    toast.success('整集已上传')
    await load()
  } catch (err) {
    toast.error(err?.message || '上传失败')
  } finally {
    uploading.value = false
    uploadPhase.value = ''
    uploadFileName.value = ''
    uploadPercent.value = 0
  }
}

async function loadShares() {
  sharesLoading.value = true
  try {
    const res = await reviewAPI.shares(dramaId.value)
    shares.value = res?.items || []
  } catch (err) {
    toast.error(err?.message || '加载分享失败')
  } finally {
    sharesLoading.value = false
  }
}

async function openShares() {
  tab.value = 'shares'
  await loadShares()
}

async function loadTrash() {
  trashLoading.value = true
  try {
    const res = await reviewAPI.trash(dramaId.value)
    trashItems.value = res?.items || []
  } catch (err) {
    toast.error(err?.message || '加载回收站失败')
  } finally {
    trashLoading.value = false
  }
}

async function openTrash() {
  tab.value = 'trash'
  await loadTrash()
}

async function createShareFromSelected() {
  const subId = selectedEpisode.value?.latest_submission?.id
  if (!subId) {
    toast.warning('请先选中已上传的分集')
    return
  }
  shareBusy.value = true
  try {
    const days = Number(shareExpires.value)
    const res = await reviewAPI.createShare(subId, {
      permission: sharePermission.value,
      expires_days: days > 0 ? days : null,
      password: sharePassword.value.trim() || null,
      allow_download: shareAllowDownload.value,
      enable_watermark: shareEnableWatermark.value,
      watermark_text: shareWatermark.value.trim() || null,
      enable_autoplay: shareAutoplay.value,
    })
    const item = res?.item
    showShareForm.value = false
    sharePassword.value = ''
    await loadShares()
    tab.value = 'shares'
    if (item?.path) {
      await copyText(shareAbsolute(item.path))
      toast.success('已创建并复制免登链接')
    }
  } catch (err) {
    toast.error(err?.message || '创建失败')
  } finally {
    shareBusy.value = false
  }
}

async function createPackage() {
  if (!packageTitle.value.trim()) {
    toast.warning('请填写审片包名称')
    return
  }
  if (!packageSubmissionIds.value.length) {
    toast.warning('请至少勾选一个成片')
    return
  }
  packageBusy.value = true
  try {
    await reviewAPI.createPackage(dramaId.value, {
      title: packageTitle.value.trim(),
      submission_ids: packageSubmissionIds.value.map(Number),
    })
    packageTitle.value = ''
    packageSubmissionIds.value = []
    await load()
    toast.success('审片包已创建')
  } catch (err) {
    toast.error(err?.message || '创建失败')
  } finally {
    packageBusy.value = false
  }
}

async function removePackage(pkg) {
  if (!confirm(`删除审片包「${pkg.title}」？`)) return
  packageBusy.value = true
  try {
    await reviewAPI.deletePackage(pkg.id)
    await load()
    toast.success('已删除')
  } catch (err) {
    toast.error(err?.message || '删除失败')
  } finally {
    packageBusy.value = false
  }
}

async function saveSettings() {
  try {
    await reviewAPI.updateDramaSettings(dramaId.value, {
      color_mark: settingsColor.value,
      brand_name: settingsBrand.value.trim() || null,
    })
    toast.success('设置已保存')
    await load()
  } catch (err) {
    toast.error(err?.message || '保存失败')
  }
}

async function addStatus() {
  if (!newStatusLabel.value.trim()) return
  try {
    const res = await reviewAPI.createStatus(dramaId.value, {
      label: newStatusLabel.value.trim(),
      color: newStatusColor.value,
    })
    statuses.value = res?.items || statuses.value
    newStatusLabel.value = ''
    toast.success('状态已添加')
  } catch (err) {
    toast.error(err?.message || '添加失败')
  }
}

async function removeStatus(s) {
  try {
    const res = await reviewAPI.deleteStatus(dramaId.value, s.key)
    statuses.value = res?.items || statuses.value
  } catch (err) {
    toast.error(err?.message || '删除失败')
  }
}

async function addTag() {
  if (!newTagName.value.trim()) return
  try {
    const res = await reviewAPI.createTag(dramaId.value, {
      name: newTagName.value.trim(),
      color: newTagColor.value,
    })
    commentTags.value = res?.items || commentTags.value
    newTagName.value = ''
  } catch (err) {
    toast.error(err?.message || '添加失败')
  }
}

async function removeTag(t) {
  try {
    await reviewAPI.deleteTag(t.id)
    commentTags.value = commentTags.value.filter(x => x.id !== t.id)
  } catch (err) {
    toast.error(err?.message || '删除失败')
  }
}

async function saveMember() {
  if (!memberUserId.value) return
  memberBusy.value = true
  try {
    const res = await reviewAPI.upsertMember(dramaId.value, {
      user_id: memberUserId.value,
      role: memberRole.value,
    })
    members.value = res?.items || members.value
    toast.success('成员已保存')
  } catch (err) {
    toast.error(err?.message || '保存失败')
  } finally {
    memberBusy.value = false
  }
}

async function removeMember(m) {
  if (!confirm(`移除成员 ${m.display_name || m.username}？`)) return
  memberBusy.value = true
  try {
    await reviewAPI.removeMember(dramaId.value, m.user_id)
    members.value = members.value.filter(x => x.user_id !== m.user_id)
  } catch (err) {
    toast.error(err?.message || '移除失败')
  } finally {
    memberBusy.value = false
  }
}

async function createFlow() {
  if (!flowName.value.trim()) {
    toast.warning('请填写流程名称')
    return
  }
  flowBusy.value = true
  try {
    const nodes = String(flowNodesText.value || '')
      .split(',')
      .map(s => s.trim())
      .filter(Boolean)
      .map(s => {
        const [name, sign, status] = s.split(':')
        return {
          name: (name || '').trim(),
          sign_mode: (sign || 'or').trim() === 'and' ? 'and' : 'or',
          target_status: (status || '').trim() || null,
        }
      })
    const res = await reviewAPI.createFlow(dramaId.value, {
      name: flowName.value.trim(),
      is_default: flowIsDefault.value,
      nodes,
    })
    flows.value = res?.items || flows.value
    flowName.value = ''
    toast.success('流程已创建')
  } catch (err) {
    toast.error(err?.message || '创建失败')
  } finally {
    flowBusy.value = false
  }
}

async function removeFlow(f) {
  if (!confirm(`删除流程「${f.name}」？`)) return
  flowBusy.value = true
  try {
    await reviewAPI.deleteFlow(f.id)
    flows.value = flows.value.filter(x => x.id !== f.id)
  } catch (err) {
    toast.error(err?.message || '删除失败')
  } finally {
    flowBusy.value = false
  }
}

async function revokeShare(s) {
  if (!confirm('撤销后该链接将立即失效，确定？')) return
  shareBusy.value = true
  try {
    await reviewAPI.revokeShare(s.id)
    await loadShares()
    toast.success('已撤销')
  } catch (err) {
    toast.error(err?.message || '撤销失败')
  } finally {
    shareBusy.value = false
  }
}

async function restoreItem(item) {
  trashBusy.value = true
  try {
    await reviewAPI.restoreSubmission(item.id)
    await Promise.all([loadTrash(), load()])
    toast.success('已恢复')
  } catch (err) {
    toast.error(err?.message || '恢复失败')
  } finally {
    trashBusy.value = false
  }
}

async function purgeItem(item) {
  if (!confirm('彻底删除后不可恢复（含批注），确定？')) return
  trashBusy.value = true
  try {
    await reviewAPI.purgeSubmission(item.id)
    await loadTrash()
    toast.success('已彻底删除')
  } catch (err) {
    toast.error(err?.message || '删除失败')
  } finally {
    trashBusy.value = false
  }
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    const [detail, list] = await Promise.all([
      reviewAPI.drama(dramaId.value),
      reviewAPI.dramas(),
    ])
    drama.value = detail?.drama || null
    episodes.value = detail?.items || []
    packages.value = detail?.packages || []
    statuses.value = detail?.statuses || detail?.drama?.statuses || []
    commentTags.value = detail?.comment_tags || []
    activity.value = detail?.activity || []
    members.value = detail?.members || []
    flows.value = detail?.flows || []
    acl.value = detail?.acl || null
    report.value = detail?.report || null
    settingsColor.value = detail?.settings?.color_mark || detail?.drama?.color_mark || '#09caf5'
    settingsBrand.value = detail?.settings?.brand_name || detail?.drama?.brand_name || ''
    otherProjects.value = (list?.items || []).filter(p => p.id !== dramaId.value).slice(0, 12)
    try {
      const mem = await reviewAPI.members(dramaId.value)
      opcMembers.value = mem?.opc_members || []
      if (mem?.items) members.value = mem.items
      if (mem?.acl) acl.value = mem.acl
    } catch {}
    if (selectedEpisode.value) {
      selectedEpisode.value = episodes.value.find(e => e.id === selectedEpisode.value.id) || null
    }
    if (tab.value === 'shares') await loadShares()
    if (tab.value === 'trash') await loadTrash()
  } catch (err) {
    error.value = err?.message || '加载失败'
  } finally {
    loading.value = false
  }
}

watch(dramaId, load, { immediate: true })
</script>

<style scoped>
.mt-body-fill {
  flex: 1;
  min-width: 0;
  display: flex;
  min-height: 0;
}
.mt-file-card.selected {
  /* outline handled by .mt-file-thumb */
}
.mt-share-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 4px 0 20px;
}
.mt-share-row {
  display: flex;
  gap: 12px;
  align-items: flex-start;
  justify-content: space-between;
  padding: 12px 14px;
  border: 1px solid var(--mt-border);
  border-radius: 10px;
  background: var(--mt-bg-2);
}
.mt-share-row.expired {
  opacity: 0.72;
}
.mt-share-main {
  min-width: 0;
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.mt-share-url {
  font-size: 12px;
  color: var(--mt-text-2);
  word-break: break-all;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}
.mt-share-actions {
  display: flex;
  gap: 8px;
  flex-shrink: 0;
}
.mt-share-form {
  margin-bottom: 14px;
  padding: 14px;
  border: 1px solid var(--mt-border);
  border-radius: 10px;
  background: var(--mt-bg-2);
}
.mt-share-form-title {
  font-weight: 600;
  margin-bottom: 10px;
}
.mt-share-form-row {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 8px;
  font-size: 13px;
}
.mt-share-form-row label {
  width: 48px;
  color: var(--mt-text-3);
}
</style>
