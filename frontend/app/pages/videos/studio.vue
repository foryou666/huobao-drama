<template>
  <div class="studio-page studio-page-split">
    <header class="studio-header">
      <div class="studio-header-copy">
        <h1 class="studio-title">生成视频(新)</h1>
        <StudioGuideButton title="生成视频(新) 使用说明">
          <p class="studio-guide-line">新用户可直接输入描述生成视频，项目与集数均为可选。若关联项目，需同时选择集数方便归档。</p>
          <p class="studio-guide-line">{{ STUDIO_PROJECT_REF_GUIDE }}</p>
          <p class="studio-guide-line">列表默认展示全部历史通道视频，并标注来源。点封面或详情会弹窗播放与操作，列表位置保持不变。生成上游由管理员在后台配置（默认通道4），本页不可切换。</p>
          <p class="studio-guide-line studio-guide-emphasize">可用「来源通道」筛选历史记录。支持 LTX去字幕、火山去字幕、SeedVR2高清、火山高清；通道8 专用去字幕/跑高清不在此页。</p>
        </StudioGuideButton>
        <StudioStatusDropdown
          :status="filterStatus"
          :count-for="statsForTab"
          @change="setStatus"
        />
        <label
          class="studio-prompt-memory"
          :class="{ active: promptMemoryEnabled }"
          title="勾选后刷新页面仍保留输入框内容；关闭则每次刷新都是空白"
        >
          <input
            v-model="promptMemoryEnabled"
            type="checkbox"
            @change="onPromptMemoryChange"
          >
          <span>输入框记忆</span>
        </label>
      </div>
      <div class="studio-header-actions">
        <div class="studio-upstream-badge" :title="upstreamBadgeTitle">
          <span class="studio-upstream-badge-label">生成上游</span>
          <strong>{{ activeChannel.label }}</strong>
          <span v-if="activeChannel.suspended" class="tag">已暂停</span>
        </div>
        <div class="studio-scope-toggle">
          <button
            type="button"
            class="studio-scope-btn"
            :class="{ active: viewScope === 'mine' }"
            @click="setViewScope('mine')"
          >
            只看本人
          </button>
          <button
            type="button"
            class="studio-scope-btn"
            :class="{ active: viewScope === 'all' }"
            @click="setViewScope('all')"
          >
            查看全部
          </button>
        </div>
        <select
          v-if="selectableTeamMembers.length"
          v-model.number="filterMemberUserId"
          class="studio-filter-select studio-member-select"
          :class="{ active: viewScope === 'member' }"
          title="查看团队成员"
          @change="onMemberFilterChange"
        >
          <option :value="null">指定成员</option>
          <option
            v-for="m in selectableTeamMembers"
            :key="m.user_id"
            :value="m.user_id"
          >
            {{ m.display_name || m.username }}
          </option>
        </select>
        <select v-model="filterDramaId" class="studio-filter-select" @focus="ensureDramasLoaded" @change="onFilterDramaChange">
          <option value="">全部项目</option>
          <option v-for="d in dramas" :key="d.id" :value="String(d.id)">
            {{ d.title }}{{ d.is_shared_project ? '（共享）' : '' }}
          </option>
        </select>
        <StudioEpisodePicker
          v-if="filterDramaId"
          allow-all
          :episodes="filterEpisodes"
          :episode-number="filterEpisodeNumber"
          placement="bottom"
          placeholder="筛选集数"
          @change="onFilterEpisodeChange"
          @update:episode-number="filterEpisodeNumber = $event"
          @update:episode-id="filterEpisodeId = $event"
        />
        <label class="studio-channel-pick">
          <span class="studio-channel-pick-label">来源</span>
          <select
            v-model="filterHistoryChannelId"
            class="studio-filter-select studio-channel-select"
            @change="onHistoryChannelFilterChange"
          >
            <option
              v-for="ch in historyChannelFilters"
              :key="ch.id"
              :value="ch.id"
            >
              {{ ch.label }}
            </option>
          </select>
        </label>
        <button type="button" class="btn btn-sm" :disabled="loading" @click="reload">
          {{ loading ? '刷新中…' : '刷新' }}
        </button>
      </div>
    </header>

    <div class="studio-split-body">
      <aside class="studio-split-left">
        <VideoStudioComposer
          ref="composerRef"
          sidebar-layout
          :channel-submit-label="'生成视频'"
          :generating="generating"
          :dramas="dramas"
          :default-drama-id="filterDramaId"
          :official-mode="isOfficialChannel"
          :jimeng-mode="isJimengChannel"
          :xyq-mode="isXyqChannel"
          :spark-hub-mode="isSparkHubChannel"
          :official-models="officialModels"
          :official-resolution-choices="officialResolutionChoices"
          :jimeng-models="jimengModels"
          :xyq-models="xyqModels"
          :spark-hub-models="sparkHubModels"
          :spark-hub-resolutions="sparkHubResolutions"
          :spark-hub-default-resolution="sparkHubDefaultResolution"
          :preferred-resolution="publicStudioPreferredResolution"
          :fixed-config-id="activeConfigId"
          :fixed-model="selectedModel"
          :ref-limits-override="channelRefLimits"
          :duration-min="activeDurationMin"
          :duration-max="activeDurationMax"
          :credit-cost-per-second="activeCreditCostPerSecond"
          :credit-cost-per-second-list="activeCreditCostPerSecondList"
          :reference-video-multiplier="activeReferenceVideoMultiplier"
          :force-adaptive-aspect="isOfficialChannel"
          :show-ref-mode-toggle="false"
          :submit-disabled="!!activeChannel.suspended"
          :submit-disabled-message="activeChannel.suspendMessage || ''"
          :drama-preference-scope="activeChannel.preferenceScope"
          :persist-draft="promptMemoryEnabled"
          @update:fixed-model="selectedModel = $event"
          @generate="onGenerate"
        />
      </aside>

      <main class="studio-split-right">
        <div
          ref="feedRef"
          class="studio-split-feed"
        >
          <div v-if="loading && !items.length" class="studio-grid studio-grid-skeleton">
            <article v-for="n in 8" :key="`sk-${n}`" class="studio-card studio-card-skeleton">
              <div class="studio-card-media ratio-portrait studio-skeleton-block" />
            </article>
          </div>
          <div v-else-if="!items.length" class="studio-empty card">
            <p>还没有视频，在左侧输入描述后点击「生成视频」</p>
          </div>

          <template v-else>
          <p v-if="showingShowcase" class="studio-showcase-banner">
            平台最新作品 · 开始生成后这里会显示你的内容
          </p>
          <div
            ref="stripGridRef"
            class="studio-grid"
          >
            <article
              v-for="item in items"
              :key="item.id"
              class="studio-card"
              :class="{ active: editItem?.id === item.id }"
              @click="openEdit(item)"
            >
              <div class="studio-card-media-wrap">
                <StudioVideoCardMedia
                  :poster-src="videoPosterDisplayUrl(item)"
                  :playable="!!playableUrl(item)"
                  :processing="isProcessing(item)"
                  :ratio-class="cardRatioClass(item)"
                  :status-label="statusLabel(item.status)"
                  :status-class="statusTagClass(item.status)"
                  :processing-label="statusLabel(item.status)"
                  :fallback-label="statusLabel(item.status)"
                  :error-msg="item.error_msg"
                  :ref-count="item.reference_images?.length || 0"
                  :episode-label="episodeCompactLabel(item)"
                  :cancellable="canCancelStudioVideo(item)"
                  :cancelling="cancellingId === item.id"
                  @download="downloadItem(item)"
                  @cancel="cancelItem(item)"
                />
                <div
                  v-if="isEraseDone(item) || isUpscaleDone(item) || isVolcUpscaleDone(item)"
                  class="studio-card-ribbons"
                >
                  <span
                    v-if="isEraseDone(item)"
                    class="studio-card-erase-ribbon"
                    aria-label="已去字幕"
                  >{{ eraseDoneRibbonLabel(item) }}</span>
                  <span
                    v-if="isUpscaleDone(item)"
                    class="studio-card-upscale-ribbon"
                    aria-label="已SeedVR2高清"
                  >已SeedVR2高清</span>
                  <span
                    v-if="isVolcUpscaleDone(item)"
                    class="studio-card-upscale-ribbon is-volc"
                    aria-label="已火山高清"
                  >已火山高清</span>
                </div>
              </div>
              <div class="studio-card-body">
                <p v-if="!isMetaHidden(item)" class="studio-card-prompt">{{ previewPrompt(item.prompt) }}</p>
                <div class="studio-card-meta">
                  <span class="mono dim">#{{ item.id }}</span>
                  <template v-if="!isMetaHidden(item)">
                    <span class="tag tag-channel">{{ studioChannelLabel(item.provider) }}</span>
                    <span v-if="item.model" class="tag tag-accent">{{ modelTagLabel(item) }}</span>
                    <span v-if="item.is_manual" class="tag">手动</span>
                    <span v-if="!item.storyboard_exists && item.storyboard_id" class="tag tag-warn">分镜已删</span>
                    <span
                      v-if="upscaleStatusLabel(item)"
                      class="studio-upscale-chip"
                      :class="upscaleStatusClass(item)"
                    >{{ upscaleStatusLabel(item) }}</span>
                  </template>
                  <button type="button" class="btn btn-sm studio-card-detail-btn" @click.stop="openEdit(item)">详情</button>
                </div>
                <p v-if="!item.is_showcase && operatorLabel(item)" class="studio-card-operator">操作人 {{ operatorLabel(item) }}</p>
                <div
                  v-if="canPostProcess(item)"
                  class="studio-card-erase-row"
                  @click.stop
                >
                  <StudioRunningHubSubtitleErase
                    :video-id="item.id"
                    engine="ltx"
                    compact
                    :initial-job="eraseJobsLtxByVideoId[item.id] || null"
                    @updated="(job) => onEraseUpdated(job, 'ltx')"
                  />
                  <StudioRunningHubSubtitleErase
                    :video-id="item.id"
                    engine="volc_pro"
                    compact
                    :initial-job="eraseJobsVolcByVideoId[item.id] || null"
                    @updated="(job) => onEraseUpdated(job, 'volc_pro')"
                  />
                </div>
                <button
                  v-if="canPostProcess(item)"
                  type="button"
                  class="studio-card-upscale-btn"
                  :class="upscaleStatusClass(item)"
                  @click.stop="openEdit(item)"
                >
                  {{ upscaleCardButtonLabel(item) }}
                </button>
              </div>
            </article>
          </div>

          <div v-if="pagination.has_more" class="studio-more">
            <button type="button" class="btn" :disabled="loadingMore" @click="loadMore">
              {{ loadingMore ? '加载中…' : '加载更多' }}
            </button>
          </div>
          </template>
        </div>
      </main>
    </div>

    <Teleport to="body">
      <div
        v-if="editItem"
        class="studio-preview-overlay"
        @mousedown="onPreviewOverlayMouseDown"
        @click="onPreviewOverlayClick"
      >
        <section
          class="studio-preview-dialog card"
          role="dialog"
          aria-modal="true"
          :aria-label="`视频 #${editItem.id}`"
          @click.stop
        >
          <div class="studio-preview-head">
            <p class="dim studio-preview-meta">
              <span class="mono studio-preview-id">#{{ editItem.id }}</span>
              <template v-if="!isMetaHidden(editItem)">
                <span class="tag tag-channel">{{ studioChannelLabel(editItem.provider) }}</span>
                <span
                  v-if="canOpenPreviewEpisodeFilter(editItem)"
                  class="studio-ep-filter-inline"
                  title="选择集数后筛选镜头"
                  @click.stop
                  @mouseenter="ensureEpisodesLoaded(editItem.drama_id)"
                >
                  <StudioEpisodePicker
                    allow-all
                    :episodes="episodesForDrama(editItem.drama_id)"
                    :episode-number="previewFilterEpisodeNumber"
                    placement="bottom"
                    :placeholder="episodeBadgeLabel(editItem)"
                    @change="onPreviewEpisodeFilterChange"
                    @update:episode-number="previewFilterEpisodeNumber = $event"
                  />
                </span>
                <span v-else class="tag">{{ episodeBadgeLabel(editItem) }}</span>
                {{ formatTime(editItem.created_at) }} · {{ modelTagLabel(editItem) }}
                <span v-if="editItem.drama_title"> · {{ editItem.drama_title }}</span>
                <span v-if="operatorLabel(editItem)"> · 操作人 {{ operatorLabel(editItem) }}</span>
              </template>
              <template v-else>
                <span v-if="!editItem.is_showcase && operatorLabel(editItem)">操作人 {{ operatorLabel(editItem) }}</span>
                {{ formatTime(editItem.created_at) }}
              </template>
            </p>
            <div class="studio-preview-head-actions">
              <button
                type="button"
                class="btn btn-sm"
                @click="closeEdit"
              >
                关闭
              </button>
              <button
                v-if="!isMetaHidden(editItem) && episodeBindDramaId(editItem)"
                type="button"
                class="btn btn-sm"
                :disabled="rebindingEpisodeVideoId === editItem.id"
                @click="openEpisodeCorrect(editItem)"
              >
                纠正分集
              </button>
            </div>
          </div>

          <div class="studio-preview-stage">
            <div class="studio-preview-main">
              <div class="studio-preview-media-col">
                <div class="studio-preview-media-block">
                  <div class="studio-preview-media is-fluid">
                    <video
                      v-if="playableUrl(editItem)"
                      :key="editItem.id"
                      :src="displayUrl(playableUrl(editItem))"
                      controls
                      autoplay
                      playsinline
                      class="studio-preview-player"
                    />
                    <div v-else class="studio-preview-empty">
                      {{ editItem.error_msg || statusLabel(editItem.status) }}
                    </div>
                  </div>
                </div>
                <div
                  v-if="previewErasePlayUrl"
                  class="studio-preview-media-block"
                >
                  <div class="studio-preview-media-label is-erase">{{ previewEraseLabel }}</div>
                  <div class="studio-preview-media is-fluid">
                    <video
                      :src="previewErasePlayUrl"
                      controls
                      playsinline
                      class="studio-preview-player"
                    />
                  </div>
                </div>
                <div
                  v-if="previewUpscalePlayUrl"
                  class="studio-preview-media-block"
                >
                  <div class="studio-preview-media-label is-upscale">{{ previewUpscaleLabel }}</div>
                  <div class="studio-preview-media is-fluid">
                    <video
                      :src="previewUpscalePlayUrl"
                      controls
                      playsinline
                      class="studio-preview-player"
                    />
                  </div>
                </div>
                <div
                  v-if="previewVolcUpscalePlayUrl"
                  class="studio-preview-media-block"
                >
                  <div class="studio-preview-media-label is-upscale is-volc">火山高清</div>
                  <div class="studio-preview-media is-fluid">
                    <video
                      :src="previewVolcUpscalePlayUrl"
                      controls
                      playsinline
                      class="studio-preview-player"
                    />
                  </div>
                </div>
              </div>

              <div v-if="!isMetaHidden(editItem) && previewRefItems.length" class="studio-preview-refs">
                <button
                  v-for="item in previewRefItems"
                  :key="item.key"
                  type="button"
                  class="studio-preview-ref-btn"
                  :class="`is-${item.kind}`"
                  :title="item.title"
                  @click="openPreviewRef(item)"
                >
                  <img
                    v-if="item.kind === 'image' && item.thumb"
                    :src="item.thumb"
                    alt=""
                  />
                  <img
                    v-else-if="item.kind === 'video' && item.thumb"
                    :src="item.thumb"
                    alt=""
                    class="studio-preview-ref-video-poster"
                  />
                  <span
                    v-else
                    class="studio-preview-ref-placeholder"
                    :class="`is-${item.kind}`"
                    aria-hidden="true"
                  >
                    {{ item.kind === 'audio' ? '♪' : '▶' }}
                  </span>
                  <span class="studio-preview-ref-badge">{{ item.badge }}</span>
                </button>
              </div>

              <div v-if="!isMetaHidden(editItem)" class="studio-preview-prompt-wrap">
                <div class="studio-preview-prompt-head">
                  <span class="studio-preview-prompt-title">提示词</span>
                  <button
                    type="button"
                    class="btn btn-sm"
                    @click="copyPrompt(editItem.prompt)"
                  >复制</button>
                </div>
                <pre class="studio-preview-prompt">{{ editItem.prompt || '—' }}</pre>
              </div>
            </div>

            <aside
              class="studio-preview-rail"
              aria-label="预览操作"
            >
              <div class="studio-preview-rail-label">下载</div>
              <p class="studio-preview-rail-tip">蓝色可下载；灰色表示尚未处理完成</p>
              <div class="studio-preview-rail-group studio-preview-rail-primary">
                <button
                  v-if="playableUrl(editItem)"
                  type="button"
                  class="btn btn-sm btn-primary"
                  :disabled="detailDownloading"
                  @click="downloadDetail"
                >
                  {{ detailDownloading ? '下载中…' : '下载原片' }}
                </button>
                <button
                  v-for="pack in editProcessedDownloads"
                  :key="pack.key"
                  type="button"
                  class="btn btn-sm"
                  :class="{ 'btn-primary': pack.ready }"
                  :disabled="!pack.ready || processedDownloadingKey === pack.key"
                  :title="pack.ready ? pack.label : `尚未完成：${pack.pendingHint}`"
                  @click="downloadProcessed(pack)"
                >
                  {{ processedDownloadingKey === pack.key ? '下载中…' : pack.label }}
                </button>
              </div>
              <template v-if="!isMetaHidden(editItem)">
                <div class="studio-preview-rail-label">操作</div>
                <div class="studio-preview-rail-group studio-preview-rail-secondary">
                  <button type="button" class="btn btn-sm" @click="reuseEdit">复用到输入框</button>
                  <button type="button" class="btn btn-sm" @click="copyPrompt(editItem.prompt)">复制提示词</button>
                  <button
                    v-if="isAdmin && !editItem.is_showcase"
                    type="button"
                    class="btn btn-sm studio-preview-delete-btn"
                    :disabled="deletingId === editItem.id"
                    @click="deleteEditItem"
                  >
                    {{ deletingId === editItem.id ? '删除中…' : '删除' }}
                  </button>
                </div>
              </template>
              <template v-if="canPostProcess(editItem)">
                <div class="studio-preview-rail-label">后处理</div>
                <p class="studio-preview-rail-tip">建议先去字幕再高清；蓝色=提交处理，白色=再次处理</p>
                <StudioRunningHubSubtitleErase
                  :video-id="editItem.id"
                  engine="ltx"
                  hide-download
                  :initial-job="eraseJobsLtxByVideoId[editItem.id] || null"
                  @updated="(job) => onEraseUpdated(job, 'ltx')"
                />
                <StudioRunningHubSubtitleErase
                  :video-id="editItem.id"
                  engine="volc_pro"
                  hide-download
                  :initial-job="eraseJobsVolcByVideoId[editItem.id] || null"
                  @updated="(job) => onEraseUpdated(job, 'volc_pro')"
                />
                <StudioChannel2Upscale
                  class="studio-preview-upscale"
                  :video-id="editItem.id"
                  :duration-sec="editItem.duration"
                  :source-url="playableUrl(editItem)"
                  :initial-job="upscaleJobsByVideoId[editItem.id] || null"
                  :source-erase-job-id="preferredEraseJobId(editItem.id)"
                  hide-download
                  action-name="SeedVR2高清"
                  engine="seedvr2"
                  @updated="(job) => onUpscaleUpdated(job, 'seedvr2')"
                />
                <StudioChannel2Upscale
                  class="studio-preview-upscale"
                  :video-id="editItem.id"
                  :duration-sec="editItem.duration"
                  :source-url="playableUrl(editItem)"
                  :initial-job="upscaleJobsVolcByVideoId[editItem.id] || null"
                  :source-erase-job-id="preferredEraseJobId(editItem.id)"
                  hide-download
                  action-name="火山高清"
                  engine="volc_enhance"
                  @updated="(job) => onUpscaleUpdated(job, 'volc_enhance')"
                />
              </template>
              <NuxtLink
                v-if="episodeLink(editItem)"
                :to="episodeLink(editItem)"
                class="btn btn-sm studio-preview-rail-link"
                @click="closeEdit"
              >
                分镜工作台
              </NuxtLink>
            </aside>
          </div>
        </section>
      </div>
    </Teleport>

    <Teleport to="body">
    <div
      v-if="episodeCorrectOpen && episodeCorrectItem"
      class="studio-ep-correct-overlay"
      @click.self="closeEpisodeCorrect"
    >
      <div class="studio-ep-correct card" @click.stop>
        <div class="studio-ep-correct-head">
          <h3>纠正分集</h3>
          <button type="button" class="btn btn-sm" @click="closeEpisodeCorrect">关闭</button>
        </div>
        <p class="studio-ep-correct-tip">
          这会修改镜头 <span class="mono">#{{ episodeCorrectItem.id }}</span> 的所属分集，
          <strong>不是筛选列表</strong>。当前：{{ episodeBadgeLabel(episodeCorrectItem) }}。
        </p>
        <div class="studio-ep-correct-pick">
          <StudioEpisodePicker
            :episodes="episodesForDrama(episodeBindDramaId(episodeCorrectItem))"
            :episode-number="episodeCorrectDraftNumber"
            placement="bottom"
            placeholder="选择目标分集"
            @change="onEpisodeCorrectPick"
            @update:episode-number="episodeCorrectDraftNumber = $event"
          />
        </div>
        <div class="studio-ep-correct-actions">
          <button type="button" class="btn btn-sm" @click="closeEpisodeCorrect">取消</button>
          <button
            type="button"
            class="btn btn-sm btn-primary"
            :disabled="!canConfirmEpisodeCorrect || rebindingEpisodeVideoId === episodeCorrectItem.id"
            @click="confirmEpisodeCorrect"
          >
            {{ rebindingEpisodeVideoId === episodeCorrectItem.id ? '保存中…' : '确认修改所属分集' }}
          </button>
        </div>
      </div>
    </div>
    </Teleport>

    <StudioPromptOverwriteConfirm
      :open="reuseConfirmOpen"
      title="确认复用到输入框？"
      description="将用当前预览视频的提示词与参考素材，覆盖左侧输入框中的已有内容。"
      cancel-label="取消"
      confirm-label="确定复用"
      @confirm="confirmReuseEdit"
      @cancel="cancelReuseEdit"
    />

    <Teleport to="body">
      <div
        v-if="refMediaPreview.open && refMediaPreview.src"
        class="studio-ref-preview-overlay"
        @click.self="closeRefMediaPreview"
      >
        <div class="studio-ref-preview-dialog card" :class="`is-${refMediaPreview.kind}`" @click.stop>
          <div class="studio-ref-preview-head">
            <span>{{ refMediaPreview.title }}</span>
            <button type="button" class="btn btn-sm" @click="closeRefMediaPreview">关闭</button>
          </div>
          <div class="studio-ref-preview-body">
            <img
              v-if="refMediaPreview.kind === 'image'"
              :src="refMediaPreview.src"
              :alt="refMediaPreview.title"
            />
            <video
              v-else-if="refMediaPreview.kind === 'video'"
              :src="refMediaPreview.src"
              controls
              autoplay
              playsinline
              preload="metadata"
            />
            <audio
              v-else-if="refMediaPreview.kind === 'audio'"
              :src="refMediaPreview.src"
              controls
              autoplay
              preload="metadata"
            />
          </div>
        </div>
      </div>
    </Teleport>

    <StudioCenterToastHost />
  </div>
</template>

<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useOverlayDismiss } from '~/composables/useOverlayDismiss'
import { toast } from 'vue-sonner'
import {
  studioNewToastError,
  studioNewToastSuccess,
  studioNewToastWarning,
} from '~/utils/studio-new-toast.js'
import { copyText } from '~/utils/copy-text.js'
import { videoAPI, videoUpscaleAPI } from '~/composables/useApi'
import { useAuth } from '~/composables/useAuth'
import { useTeam } from '~/composables/useTeam'
import StudioVideoCardMedia from '~/components/StudioVideoCardMedia.vue'
import StudioChannel2Upscale from '~/components/StudioChannel2Upscale.vue'
import StudioRunningHubSubtitleErase from '~/components/StudioRunningHubSubtitleErase.vue'
import StudioPromptOverwriteConfirm from '~/components/StudioPromptOverwriteConfirm.vue'
import StudioCenterToastHost from '~/components/StudioCenterToastHost.vue'
import { mediaDisplayUrl, videoPosterDisplayUrl, videoPosterPathFromSource, prefetchMediaUrls, normalizeMediaPath, pickPlayableMediaSource } from '~/utils/media-url.js'
import { buildVideoDownloadFilename, downloadMediaFile } from '~/utils/download-media.js'
import VideoStudioComposer from '~/components/VideoStudioComposer.vue'
import { STUDIO_PROJECT_REF_GUIDE, canUseBlobdrawChannel } from '~/constants/video-channels.js'
import {
  getStudioPromptMemoryEnabled,
  setStudioPromptMemoryEnabled,
} from '~/utils/studio-prompt-memory.js'
import { clearStudioVideoDraft } from '~/utils/studio-video-draft.js'
import { formatVideoGenerationError } from '~/utils/image-generation-error.js'
import { sanitizeUserFacingProviderError } from '~/utils/provider-error-sanitize.js'
import { publicVideoModelLabel } from '~/utils/seedance-display.js'
import { videoStyleHiddenFromStudio } from '~/utils/video-studio-visibility.js'
import { modelTagWithResolution } from '~/utils/video-resolution-label.js'
import {
  buildVideoLedgerCacheKey,
  restoreVideoLedgerCache,
  persistVideoLedgerCache,
  loadVideoDramasLite,
  loadDramaEpisodesLite,
  finalizeVideoLedgerItems,
  canCancelStudioVideo,
  isInSubmitGrace,
  prependVideoLedgerItem,
  STUDIO_SUBMIT_GRACE_SEC,
} from '~/utils/video-studio-page.js'
import {
  setLastStudioEpisodeNumber,
} from '~/utils/studio-episode-preference.js'
import { studioChannelLabel } from '~/utils/studio-channel-label.js'
import StudioEpisodePicker from '~/components/StudioEpisodePicker.vue'
import { episodeNumberTag } from '~/utils/episode-badge'
import {
  STUDIO_HISTORY_CHANNEL_FILTERS,
  STUDIO_UNIFIED_DEFAULT_CHANNEL,
  getStudioUnifiedChannel,
  getStudioHistoryChannelFilter,
} from '~/constants/studio-unified-channels.js'

const VIDEO_LEDGER_CACHE_PREFIX = 'studio-video-ledger-unified-v5'
const PROMPT_MEMORY_SCOPE = 'video-studio-new'
const promptMemoryEnabled = ref(getStudioPromptMemoryEnabled(PROMPT_MEMORY_SCOPE))

function onPromptMemoryChange() {
  setStudioPromptMemoryEnabled(PROMPT_MEMORY_SCOPE, promptMemoryEnabled.value)
  if (!promptMemoryEnabled.value) {
    clearStudioVideoDraft(activeChannel.value?.preferenceScope)
  }
}

const route = useRoute()
const { user, isAdmin, studioOnly } = useAuth()
const { teams, activeTeamMembers, loadActiveTeamMembers, canManageTeam } = useTeam()

/** 公开新用户默认：S 2.0（非 Fast）+ 720p */
const PUBLIC_STUDIO_DEFAULT_MODEL_BY_MODE = {
  jimeng: 'jimeng-video-seedance-2.0',
  xyq: 'xyq-video-seedance-2.0',
  spark_hub: 'doubao_seedance_2',
  official: 'doubao-seedance-2-0-260128',
}
const publicStudioPreferredResolution = computed(() => (studioOnly.value ? '720p' : ''))

function resolvePublicStudioDefaultModel(list, mode, apiDefault) {
  if (!studioOnly.value) return apiDefault
  const preferred = PUBLIC_STUDIO_DEFAULT_MODEL_BY_MODE[mode]
  if (preferred && Array.isArray(list) && list.some((item) => item.id === preferred)) {
    return preferred
  }
  // 回退：列表里找非 Fast / 非 Mini / 非 2.5 的 2.0
  const hit = (Array.isArray(list) ? list : []).find((item) => {
    const id = String(item?.id || '').toLowerCase()
    if (!id) return false
    if (id.includes('2.5') || id.includes('2_5') || id.includes('2-5')) return false
    if (id.includes('fast') || id.includes('mini')) return false
    return id.includes('2.0') || id.includes('2_0') || id.includes('seedance_2') || /seedance-2(?!5)/.test(id)
  })
  return hit?.id || apiDefault
}

const historyChannelFilters = computed(() => {
  if (canUseBlobdrawChannel(teams.value)) return STUDIO_HISTORY_CHANNEL_FILTERS
  return STUDIO_HISTORY_CHANNEL_FILTERS.filter(item => item.id !== '11')
})
const selectedChannelId = ref(STUDIO_UNIFIED_DEFAULT_CHANNEL)
const activeChannel = computed(() => getStudioUnifiedChannel(selectedChannelId.value))
const isOfficialChannel = computed(() => activeChannel.value.mode === 'official')
const isJimengChannel = computed(() => activeChannel.value.mode === 'jimeng')
const isXyqChannel = computed(() => activeChannel.value.mode === 'xyq')
const isSparkHubChannel = computed(() => activeChannel.value.mode === 'spark_hub')
const upstreamBadgeTitle = computed(() =>
  `由管理员配置，当前为${activeChannel.value.label}；用户不可切换`,
)

const loading = ref(false)
const loadingMore = ref(false)
const generating = ref(false)
const cancellingId = ref(null)
const items = ref([])
const dramas = ref([])
const stats = ref({ total: 0, completed: 0, processing: 0, failed: 0 })
const pagination = ref({ limit: 30, offset: 0, total: 0, has_more: false })
const filterDramaId = ref(String(route.query.drama_id || ''))
const filterEpisodes = ref([])
const filterEpisodeNumber = ref(null)
const filterEpisodeId = ref(null)
const filterHistoryChannelId = ref('all')
watch(historyChannelFilters, (list) => {
  if (!list.some(item => item.id === filterHistoryChannelId.value)) {
    filterHistoryChannelId.value = 'all'
  }
})
const filterStatus = ref('all')
const viewScope = ref('mine')
const filterMemberUserId = ref(null)
const showingShowcase = ref(false)
const editItem = ref(null)
const reuseConfirmOpen = ref(false)
const deletingId = ref(null)
const detailDownloading = ref(false)
const processedDownloadingKey = ref('')
const upscaleJobsByVideoId = ref({})
const upscaleJobsVolcByVideoId = ref({})
const eraseJobsLtxByVideoId = ref({})
const eraseJobsVolcByVideoId = ref({})
const episodesByDramaId = ref({})
const rebindingEpisodeVideoId = ref(null)
const episodeCorrectOpen = ref(false)
const episodeCorrectItem = ref(null)
const episodeCorrectDraftNumber = ref(null)
const episodeCorrectDraftId = ref(null)
const composerRef = ref(null)
const feedRef = ref(null)
const stripGridRef = ref(null)

const selectedModel = ref('')
const officialModels = ref([])
const officialResolutionChoices = ref(['480p', '720p', '1080p'])
const officialConfigId = ref(null)
const officialApiKeyConfigured = ref(false)
const jimengModels = ref([])
const xyqModels = ref([])
const sparkHubModels = ref([])
const sparkHubConfigId = ref(null)
const referenceVideoMultiplier = ref(0.7)
const vipReferenceVideoMultiplier = ref(1.625)
let pollTimer = null

function videoLedgerCacheKey() {
  return buildVideoLedgerCacheKey(VIDEO_LEDGER_CACHE_PREFIX, [
    viewScope.value,
    filterMemberUserId.value || 'all',
    filterDramaId.value || 'all',
    filterEpisodeId.value || 'all',
    filterHistoryChannelId.value || 'all',
    filterStatus.value,
  ])
}

function ensureDramasLoaded() {
  if (!dramas.value.length) void loadVideoDramasLite(dramas)
}

const selectableTeamMembers = computed(() => {
  const selfId = user.value?.id
  // 「查看全部 / 指定成员」不展示平台管理员，避免学员点到管理员成片
  return activeTeamMembers.value.filter((m) => {
    if (m.user_id === selfId) return false
    const platformRole = String(m.platform_role || m.platformRole || '').toLowerCase()
    return platformRole !== 'admin'
  })
})

const AIGCCC_MODEL_LABELS = {
  mini: 'S2.0 fast',
  pro: 'S2.0满血',
}

const activeModelList = computed(() => {
  if (isOfficialChannel.value) return officialModels.value
  if (isJimengChannel.value) return jimengModels.value
  if (isXyqChannel.value) return xyqModels.value
  return sparkHubModels.value
})

const selectedModelMeta = computed(() =>
  activeModelList.value.find(item => item.id === selectedModel.value)
  || activeModelList.value[0]
  || null,
)

const channelRefLimits = computed(() => {
  const fromModel = selectedModelMeta.value?.ref_limits
    || selectedModelMeta.value?.refLimits
  if (fromModel && (fromModel.images || fromModel.videos || fromModel.audios)) {
    return {
      images: Number(fromModel.images) || 9,
      videos: Number(fromModel.videos) || 3,
      audios: Number(fromModel.audios) || 3,
      ...(fromModel.max_total != null || fromModel.maxTotal != null
        ? { max_total: Number(fromModel.max_total ?? fromModel.maxTotal) }
        : {}),
    }
  }
  const id = String(selectedModel.value || '')
  if (id.includes('2_5') || id.includes('2.5') || id.includes('2-5') || /seedance25/i.test(id)) {
    return { images: 30, videos: 10, audios: 10, max_total: 50 }
  }
  return { images: 9, videos: 3, audios: 3 }
})

const activeDurationMin = computed(() => {
  const n = Number(selectedModelMeta.value?.duration_min ?? selectedModelMeta.value?.durationMin)
  if (Number.isFinite(n) && n > 0) return n
  return isOfficialChannel.value || isJimengChannel.value || isXyqChannel.value ? 4 : 4
})

const activeDurationMax = computed(() => {
  const n = Number(selectedModelMeta.value?.duration_max ?? selectedModelMeta.value?.durationMax)
  if (Number.isFinite(n) && n > 0) return n
  const id = String(selectedModel.value || '')
  if (id.includes('2_5') || id.includes('2.5') || id.includes('2-5') || /seedance25/i.test(id)) return 30
  return 15
})

const sparkHubResolutions = computed(() => {
  const fromModel = selectedModelMeta.value?.resolutions
  if (Array.isArray(fromModel) && fromModel.length) return fromModel.map(String)
  return ['480p', '720p', '1080p']
})

const sparkHubDefaultResolution = computed(() =>
  String(selectedModelMeta.value?.default_resolution || '720p'),
)

const activeConfigId = computed(() => {
  if (isOfficialChannel.value) return officialConfigId.value
  if (isSparkHubChannel.value) return sparkHubConfigId.value
  return null
})

const activeCreditCostPerSecond = computed(() => {
  const meta = selectedModelMeta.value
  if (!meta) return null
  return meta.credit_cost_per_second ?? meta.credit_cost ?? null
})

const activeCreditCostPerSecondList = computed(() =>
  selectedModelMeta.value?.credit_cost_per_second_list ?? null,
)

const activeReferenceVideoMultiplier = computed(() => {
  const id = String(selectedModel.value || '')
  if (/vip/i.test(id) && !/fast/i.test(id)) return vipReferenceVideoMultiplier.value
  return referenceVideoMultiplier.value
})

function modelLabel(model) {
  const key = String(model || '').trim()
  const fromApi = activeModelList.value.find(item => item.id === key)
    || sparkHubModels.value.find(item => item.id === key)
    || jimengModels.value.find(item => item.id === key)
    || xyqModels.value.find(item => item.id === key)
    || officialModels.value.find(item => item.id === key)
  return publicVideoModelLabel(key, fromApi?.label || AIGCCC_MODEL_LABELS[key] || '')
}

function modelTagLabel(item) {
  return modelTagWithResolution(item, modelLabel)
}

const hasActiveTasks = computed(() =>
  items.value.some(item => item.status === 'processing' || item.status === 'pending'),
)

function statsForTab(id) {
  if (id === 'all') return stats.value.total
  if (id === 'completed') return stats.value.completed
  if (id === 'processing') return stats.value.processing
  if (id === 'failed') return stats.value.failed
  return 0
}

function isViralRemakeLedgerRow(row) {
  return videoStyleHiddenFromStudio(row?.style, row?.image_url || row?.imageUrl)
}

function normalizeItem(row) {
  return {
    id: row.id,
    style: row.style || '',
    image_url: row.image_url || row.imageUrl || '',
    storyboard_id: row.storyboard_id,
    drama_id: row.drama_id,
    provider: row.provider,
    model: row.model,
    prompt: row.prompt || '',
    status: row.status || 'pending',
    task_id: row.task_id || row.taskId || '',
    submit_after_at: row.submit_after_at || row.submitAfterAt || '',
    error_msg: sanitizeUserFacingProviderError(row.error_msg || row.errorMsg || ''),
    duration: row.duration,
    resolution: row.resolution || '',
    width: row.width ?? null,
    height: row.height ?? null,
    aspect_ratio: row.aspect_ratio || row.aspectRatio || '9:16',
    reference_mode: row.reference_mode || row.referenceMode || '',
    reference_images: row.reference_images || [],
    reference_videos: row.reference_videos || [],
    reference_audios: row.reference_audios || [],
    is_manual: !!row.is_manual,
    created_at: row.created_at || row.createdAt || '',
    display_video_url: row.display_video_url || '',
    display_poster_url: row.display_poster_url || '',
    poster_path: row.poster_path || row.posterPath || '',
    video_url: row.video_url || row.videoUrl || '',
    local_path: row.local_path || row.localPath || '',
    drama_title: row.drama_title || '',
    episode_id: row.episode_id,
    episode_number: row.episode_number,
    storyboard_title: row.storyboard_title || '',
    storyboard_number: row.storyboard_number,
    storyboard_exists: row.storyboard_exists !== false,
    operator_id: row.operator_id ?? null,
    operator_name: row.operator_name || '',
    username: row.username || '',
    display_name: row.display_name || '',
    is_showcase: !!(row.is_showcase ?? row.isShowcase),
  }
}

function canShowPlatformShowcase() {
  // 仅「只看本人」空列表可用平台示例；「查看全部」为空不得展示别人成片
  if (viewScope.value !== 'mine') return false
  if (filterDramaId.value) return false
  if (filterEpisodeId.value) return false
  if (viewScope.value === 'member') return false
  if (filterStatus.value !== 'all' && filterStatus.value !== 'completed') return false
  return true
}

/** 平台示例 / 他人记录：不展示提示词/模型等（防跨用户复用）；本站管理员与团队负责人可见 */
function isMetaHidden(item) {
  if (!item) return false
  if (item.is_showcase) return true
  const myId = Number(user.value?.id)
  const opId = Number(item.operator_id ?? item.user_id)
  const canSeeOthersMeta = isAdmin.value || canManageTeam.value
  if (!canSeeOthersMeta && Number.isFinite(myId) && Number.isFinite(opId) && opId > 0 && opId !== myId) {
    return true
  }
  if (!studioOnly.value) return false
  return item.prompt == null && item.model == null && item.provider == null
}

function episodeCompactLabel(item) {
  const n = Number(item?.episode_number)
  if (!Number.isFinite(n) || n <= 0) return ''
  return `${Math.floor(n)}集`
}

function episodeBadgeLabel(item) {
  if (item?.episode_number != null && item.episode_number !== '') {
    return episodeNumberTag(item.episode_number) || '未分集'
  }
  return '未分集'
}

function canOpenPreviewEpisodeFilter(item) {
  const dramaId = Number(item?.drama_id)
  return Number.isFinite(dramaId) && dramaId > 0
}

/** 预览标题旁选集：与顶部筛选同步；未筛时先落在当前镜头分集 */
const previewFilterEpisodeNumber = ref(null)

watch(
  () => [editItem.value?.id, editItem.value?.drama_id, editItem.value?.episode_number, filterDramaId.value, filterEpisodeNumber.value],
  () => {
    const item = editItem.value
    if (!item?.drama_id) {
      previewFilterEpisodeNumber.value = null
      return
    }
    if (String(filterDramaId.value) === String(item.drama_id) && filterEpisodeNumber.value != null) {
      previewFilterEpisodeNumber.value = filterEpisodeNumber.value
      return
    }
    previewFilterEpisodeNumber.value = item.episode_number ?? null
  },
  { immediate: true },
)

async function onPreviewEpisodeFilterChange({ episode_number, episode_id }) {
  const item = editItem.value
  if (!canOpenPreviewEpisodeFilter(item)) return
  const dramaId = Number(item.drama_id)

  ensureDramasLoaded()
  filterDramaId.value = String(dramaId)
  try {
    const list = await loadDramaEpisodesLite(dramaId)
    filterEpisodes.value = list
    episodesByDramaId.value = { ...episodesByDramaId.value, [dramaId]: list }
  } catch {
    studioNewToastError('加载分集失败')
    return
  }

  const num = episode_number == null ? null : Number(episode_number)
  const id = episode_id == null ? null : Number(episode_id)
  filterEpisodeNumber.value = Number.isFinite(num) && num > 0 ? Math.floor(num) : null
  filterEpisodeId.value = Number.isFinite(id) && id > 0 ? id : null
  previewFilterEpisodeNumber.value = filterEpisodeNumber.value
  setLastStudioEpisodeNumber(activeChannel.value.filterScope, dramaId, filterEpisodeNumber.value)
  await reload()
}

function episodeBindDramaId(item) {
  const fromItem = Number(item?.drama_id)
  if (Number.isFinite(fromItem) && fromItem > 0) return fromItem
  const fromFilter = Number(filterDramaId.value)
  if (Number.isFinite(fromFilter) && fromFilter > 0) return fromFilter
  return null
}

function episodesForDrama(dramaId) {
  const id = Number(dramaId)
  if (!Number.isFinite(id) || id <= 0) return []
  return episodesByDramaId.value[id] || []
}

async function ensureEpisodesLoaded(dramaId) {
  const id = Number(dramaId)
  if (!Number.isFinite(id) || id <= 0) return []
  if (Array.isArray(episodesByDramaId.value[id]) && episodesByDramaId.value[id].length) {
    return episodesByDramaId.value[id]
  }
  try {
    const list = await loadDramaEpisodesLite(id)
    episodesByDramaId.value = { ...episodesByDramaId.value, [id]: list }
    return list
  } catch {
    studioNewToastError('加载分集失败')
    return []
  }
}

const canConfirmEpisodeCorrect = computed(() => {
  const nextId = Number(episodeCorrectDraftId.value)
  const nextNum = Number(episodeCorrectDraftNumber.value)
  const cur = episodeCorrectItem.value
  if (!cur?.id || !Number.isFinite(nextId) || nextId <= 0 || !Number.isFinite(nextNum) || nextNum <= 0) return false
  return Number(cur.episode_id) !== nextId || Number(cur.episode_number) !== nextNum
})

async function openEpisodeCorrect(item) {
  const dramaId = episodeBindDramaId(item)
  if (!dramaId) {
    studioNewToastError('请先关联项目后再纠正分集')
    return
  }
  await ensureEpisodesLoaded(dramaId)
  episodeCorrectItem.value = item
  episodeCorrectDraftNumber.value = item?.episode_number ?? null
  episodeCorrectDraftId.value = item?.episode_id ?? null
  episodeCorrectOpen.value = true
}

function closeEpisodeCorrect() {
  episodeCorrectOpen.value = false
  episodeCorrectItem.value = null
  episodeCorrectDraftNumber.value = null
  episodeCorrectDraftId.value = null
}

function onEpisodeCorrectPick({ episode_number, episode_id }) {
  episodeCorrectDraftNumber.value = episode_number
  episodeCorrectDraftId.value = episode_id
}

async function confirmEpisodeCorrect() {
  const item = episodeCorrectItem.value
  if (!item?.id || !canConfirmEpisodeCorrect.value) return
  const ok = window.confirm(
    `确认把镜头 #${item.id} 的所属分集\n从「${episodeBadgeLabel(item)}」改为「第${episodeCorrectDraftNumber.value}集」？\n\n注意：这是修改镜头归属，不是筛选列表。`,
  )
  if (!ok) return
  await onRebindEpisode(item, {
    episode_id: episodeCorrectDraftId.value,
    episode_number: episodeCorrectDraftNumber.value,
  })
  closeEpisodeCorrect()
}

async function onRebindEpisode(item, payload) {
  if (!item?.id || rebindingEpisodeVideoId.value === item.id) return
  const dramaId = episodeBindDramaId(item)
  if (!dramaId) {
    studioNewToastError('请先关联项目后再改分集')
    return
  }
  const episodeId = Number(payload?.episode_id)
  const episodeNumber = Number(payload?.episode_number)
  if (!Number.isFinite(episodeId) || episodeId <= 0) return
  if (Number(item.episode_id) === episodeId && Number(item.episode_number) === episodeNumber) return

  rebindingEpisodeVideoId.value = item.id
  try {
    const res = await videoAPI.bindEpisode(item.id, {
      drama_id: dramaId,
      episode_id: episodeId,
      episode_number: episodeNumber,
    })
    const patch = {
      episode_id: res?.episode_id ?? episodeId,
      episode_number: res?.episode_number ?? episodeNumber,
      drama_id: res?.drama_id ?? dramaId,
      storyboard_id: res?.storyboard_id ?? item.storyboard_id,
      storyboard_exists: true,
    }
    const idx = items.value.findIndex(row => row.id === item.id)
    if (idx >= 0) {
      items.value[idx] = { ...items.value[idx], ...patch }
      items.value = [...items.value]
    }
    if (editItem.value?.id === item.id) {
      editItem.value = { ...editItem.value, ...patch }
    }
    studioNewToastSuccess(`所属分集已改为第${patch.episode_number}集`)
  } catch (e) {
    studioNewToastError(e?.message || '改分集失败')
  } finally {
    rebindingEpisodeVideoId.value = null
  }
}

function operatorLabel(item) {
  if (!item) return ''
  return item.operator_name || item.display_name || item.username || ''
}

function playableUrl(item) {
  return pickPlayableMediaSource(item)
}

function displayUrl(raw) {
  return mediaDisplayUrl(raw)
}

const refMediaPreview = ref({ open: false, kind: 'image', src: '', title: '' })

const previewRefItems = computed(() => {
  const item = editItem.value
  if (!item) return []
  const out = []
  ;(item.reference_images || []).forEach((ref, idx) => {
    const path = ref?.path || ref
    const raw = typeof path === 'string' ? path : ''
    if (!raw) return
    const displayPath = String(ref?.display_url || ref?.displayUrl || '').trim()
      || (!/^asset:\/\//i.test(raw) ? raw : '')
    out.push({
      key: `img-${idx}-${raw}`,
      kind: 'image',
      path: displayPath || raw,
      thumb: displayUrl(displayPath || raw),
      title: `参考图 ${idx + 1}`,
      badge: `图${idx + 1}`,
    })
  })
  ;(item.reference_videos || []).forEach((ref, idx) => {
    const path = ref?.path || ref
    const raw = typeof path === 'string' ? path : ''
    if (!raw) return
    const posterPath = videoPosterPathFromSource(raw)
    out.push({
      key: `vid-${idx}-${raw}`,
      kind: 'video',
      path: raw,
      thumb: posterPath ? (displayUrl(posterPath) || videoPosterDisplayUrl({ local_path: raw })) : '',
      title: `参考视频 ${idx + 1}`,
      badge: `视频${idx + 1}`,
    })
  })
  ;(item.reference_audios || []).forEach((ref, idx) => {
    const path = ref?.path || ref
    const raw = typeof path === 'string' ? path : ''
    if (!raw) return
    out.push({
      key: `aud-${idx}-${raw}`,
      kind: 'audio',
      path: raw,
      thumb: '',
      title: `参考音频 ${idx + 1}`,
      badge: `音频${idx + 1}`,
    })
  })
  return out
})

watch(
  () => previewRefItems.value.map(r => r.path).join('|'),
  (joined) => {
    if (!joined) return
    const paths = joined.split('|').filter(Boolean)
    void prefetchMediaUrls(paths)
  },
)

async function resolveRefPlaybackUrl(raw) {
  const path = normalizeMediaPath(raw)
  if (!path) return ''
  let url = mediaDisplayUrl(path)
  if (url) return url
  if (path.startsWith('static/')) {
    await prefetchMediaUrls([path])
    url = mediaDisplayUrl(path)
    if (url) return url
    return `/${path}`
  }
  return path.startsWith('/') ? path : `/${path}`
}

function closeRefMediaPreview() {
  refMediaPreview.value = { open: false, kind: 'image', src: '', title: '' }
}

async function openPreviewRef(item) {
  if (!item?.path) return
  const src = await resolveRefPlaybackUrl(item.path)
  if (!src) {
    toast.warning('暂无法预览该素材')
    return
  }
  refMediaPreview.value = {
    open: true,
    kind: item.kind,
    src,
    title: item.title || '引用预览',
  }
}

function isProcessing(item) {
  return item.status === 'processing' || item.status === 'pending'
}

function statusLabel(status) {
  if (status === 'completed') return '已完成'
  if (status === 'processing') return '生成中'
  if (status === 'failed') return '失败'
  if (status === 'pending') return '排队中'
  return status || '未知'
}

function statusTagClass(status) {
  if (status === 'completed') return 'tag-success'
  if (status === 'processing' || status === 'pending') return 'tag-accent'
  if (status === 'failed') return 'tag-danger'
  return ''
}

function cardRatioClass(item) {
  const ratio = item?.aspect_ratio || '9:16'
  if (ratio === '16:9' || ratio === '3:2') return 'ratio-landscape'
  if (ratio === '1:1') return 'ratio-square'
  return 'ratio-portrait'
}

function previewPrompt(text) {
  const value = String(text || '').trim()
  if (!value) return '无提示词'
  return value.length > 120 ? `${value.slice(0, 120)}…` : value
}

function formatTime(value) {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return value
  return d.toLocaleString('zh-CN', { hour12: false })
}

function episodeLink(item) {
  if (!item?.storyboard_exists || !item.drama_id || item.episode_number == null) return null
  return `/drama/${item.drama_id}/episode/${item.episode_number}`
}

function focusPreview(item) {
  if (!item?.id) return
  editItem.value = normalizeItem(item)
  if (item.drama_id) void ensureEpisodesLoaded(item.drama_id)
  void nextTick(() => {
    const active = stripGridRef.value?.querySelector?.('.studio-card.active')
    active?.scrollIntoView?.({ inline: 'center', block: 'nearest', behavior: 'smooth' })
  })
}

function focusPreviewById(id, fallbackRow = null) {
  const parsedId = Number(id)
  if (!Number.isFinite(parsedId)) return
  const fromList = items.value.find(row => row.id === parsedId)
  if (fromList) {
    focusPreview(fromList)
    return
  }
  if (fallbackRow) focusPreview(fallbackRow)
}

async function applyItemToComposer(item) {
  // 生成上游由管理员锁定，复用历史条目时不切换上游，仅填入提示词与素材
  if (item?.model) {
    const mid = String(item.model).trim()
    if (activeModelList.value.some(m => String(m.id) === mid)) {
      selectedModel.value = mid
    }
  }
  await composerRef.value?.loadFromItem(item)
}

async function openEdit(item) {
  if (!item?.id) return
  focusPreview(item)
}

function closeEdit() {
  editItem.value = null
}

const { onOverlayMouseDown: onPreviewOverlayMouseDown, onOverlayClick: onPreviewOverlayClick } = useOverlayDismiss(closeEdit)

async function reuseEdit() {
  if (!editItem.value) return
  reuseConfirmOpen.value = true
}

function cancelReuseEdit() {
  reuseConfirmOpen.value = false
}

async function confirmReuseEdit() {
  reuseConfirmOpen.value = false
  if (!editItem.value) return
  await applyItemToComposer(editItem.value)
  closeEdit()
  toast.success('已填入输入框，可修改后重新生成')
}

async function copyPrompt(text) {
  const ok = await copyText(text)
  if (ok) toast.success('已复制提示词')
  else toast.error('复制失败')
}

async function deleteEditItem() {
  const item = editItem.value
  if (!item?.id || !isAdmin.value || item.is_showcase) return
  if (!window.confirm(`确定删除视频 #${item.id}？删除后所有人将不可见（含本人）。`)) return
  deletingId.value = item.id
  try {
    await videoAPI.delete(item.id)
    items.value = items.value.filter(row => row.id !== item.id)
    pagination.value = {
      ...pagination.value,
      total: Math.max(0, Number(pagination.value.total || 0) - 1),
    }
    closeEdit()
    studioNewToastSuccess(`已删除 #${item.id}`)
  } catch (err) {
    studioNewToastError(err?.message || '删除失败')
  } finally {
    deletingId.value = null
  }
}

function videoDownloadName(item) {
  return buildVideoDownloadFilename({
    id: item?.id,
    dramaTitle: item?.drama_title,
    episodeNumber: item?.episode_number,
    storyboardNumber: item?.storyboard_number,
    title: item?.storyboard_title,
  })
}

async function downloadItem(item) {
  if (!playableUrl(item)) return
  try {
    await downloadMediaFile(null, videoDownloadName(item), { item, videoGenerationId: item.id })
    toast.success('开始下载')
  } catch (e) {
    toast.error(e?.message || '下载失败')
  }
}

async function downloadDetail() {
  if (!editItem.value || detailDownloading.value) return
  detailDownloading.value = true
  try {
    await downloadItem(editItem.value)
  } finally {
    detailDownloading.value = false
  }
}

function isCompletedProcessJob(job) {
  return job?.status === 'completed' && !!(job.output_video_url || job.output_video_path)
}

function preferredEraseJob(videoId) {
  const id = Number(videoId)
  if (!Number.isFinite(id) || id <= 0) return null
  const volc = eraseJobsVolcByVideoId.value[id]
  const ltx = eraseJobsLtxByVideoId.value[id]
  const volcOk = isCompletedProcessJob(volc)
  const ltxOk = isCompletedProcessJob(ltx)
  if (volcOk && ltxOk) return Number(volc.id) >= Number(ltx.id) ? volc : ltx
  if (volcOk) return volc
  if (ltxOk) return ltx
  return null
}

function preferredEraseJobId(videoId) {
  const job = preferredEraseJob(videoId)
  return job?.id ? Number(job.id) : 0
}

const editProcessedDownloads = computed(() => {
  const item = editItem.value
  if (!item?.id || !canPostProcess(item)) return []
  const id = item.id
  const packs = [
    {
      key: `erase-ltx-${id}`,
      label: '下载LTX去字幕',
      suffix: 'erase-ltx',
      job: eraseJobsLtxByVideoId.value[id] || null,
      pendingHint: '请先提交 LTX去字幕',
    },
    {
      key: `erase-volc-${id}`,
      label: '下载火山去字幕',
      suffix: 'erase-volc',
      job: eraseJobsVolcByVideoId.value[id] || null,
      pendingHint: '请先提交 火山去字幕',
    },
    {
      key: `upscale-seed-${id}`,
      label: '下载SeedVR2高清',
      suffix: 'upscale',
      job: upscaleJobsByVideoId.value[id] || null,
      pendingHint: '请先提交 SeedVR2高清',
    },
    {
      key: `upscale-volc-${id}`,
      label: '下载火山高清',
      suffix: 'volc-enhance',
      job: upscaleJobsVolcByVideoId.value[id] || null,
      pendingHint: '请先提交 火山高清',
    },
  ]
  return packs.map(pack => ({
    ...pack,
    ready: isCompletedProcessJob(pack.job),
  }))
})

async function downloadProcessed(pack) {
  if (!pack?.ready || !pack?.job?.id || processedDownloadingKey.value) return
  const item = editItem.value
  if (!item?.id) return
  processedDownloadingKey.value = pack.key
  try {
    const path = pack.job.output_video_path || pack.job.output_video_url || ''
    const play = mediaDisplayUrl(path) || ''
    const base = videoDownloadName(item).replace(/\.mp4$/i, '')
    await downloadMediaFile(path, `${base}-${pack.suffix}.mp4`, { playUrl: play })
    toast.success(`开始${pack.label}`)
  } catch (e) {
    toast.error(e?.message || '下载失败')
  } finally {
    processedDownloadingKey.value = ''
  }
}

/** 通道8 专用去字幕/跑高清不在此页接入 */
function canPostProcess(item) {
  if (!item || item.is_showcase || !playableUrl(item) || isProcessing(item)) return false
  return String(item.provider || '') !== 'funshion_web'
}

function onUpscaleUpdated(job, engine = 'seedvr2') {
  const vid = Number(job?.video_generation_id)
  if (!Number.isFinite(vid) || vid <= 0) return
  if (engine === 'volc_enhance') {
    upscaleJobsVolcByVideoId.value = { ...upscaleJobsVolcByVideoId.value, [vid]: job }
    return
  }
  upscaleJobsByVideoId.value = { ...upscaleJobsByVideoId.value, [vid]: job }
}

function eraseJobUnchanged(prev, next) {
  if (!prev && !next) return true
  if (!prev || !next) return false
  return (
    prev.id === next.id
    && prev.status === next.status
    && Number(prev.progress || 0) === Number(next.progress || 0)
    && (prev.output_video_url || '') === (next.output_video_url || '')
    && (prev.output_video_path || '') === (next.output_video_path || '')
    && (prev.error_msg || '') === (next.error_msg || '')
  )
}

function onEraseUpdated(job, engine = 'ltx') {
  const vid = Number(job?.video_generation_id)
  if (!Number.isFinite(vid) || vid <= 0) return
  if (engine === 'volc_pro') {
    if (eraseJobUnchanged(eraseJobsVolcByVideoId.value[vid], job)) return
    eraseJobsVolcByVideoId.value = { ...eraseJobsVolcByVideoId.value, [vid]: job }
  } else {
    if (eraseJobUnchanged(eraseJobsLtxByVideoId.value[vid], job)) return
    eraseJobsLtxByVideoId.value = { ...eraseJobsLtxByVideoId.value, [vid]: job }
  }
}

function eraseJobFor(item, engine = 'ltx') {
  const map = engine === 'volc_pro' ? eraseJobsVolcByVideoId.value : eraseJobsLtxByVideoId.value
  return map[item?.id] || null
}

function isEraseDone(item) {
  if (String(item?.provider || '') === 'funshion_web') return false
  const ltx = eraseJobFor(item, 'ltx')
  const volc = eraseJobFor(item, 'volc_pro')
  return !!(
    (ltx && ltx.status === 'completed' && (ltx.output_video_url || ltx.output_video_path))
    || (volc && volc.status === 'completed' && (volc.output_video_url || volc.output_video_path))
  )
}

function eraseDoneRibbonLabel(item) {
  const volc = eraseJobFor(item, 'volc_pro')
  if (volc && volc.status === 'completed' && (volc.output_video_url || volc.output_video_path)) {
    return '已火山去字幕'
  }
  return '已LTX去字幕'
}

function upscaleJobFor(item) {
  return upscaleJobsByVideoId.value[item?.id] || null
}

function volcUpscaleJobFor(item) {
  return upscaleJobsVolcByVideoId.value[item?.id] || null
}

function isUpscaleDone(item) {
  if (String(item?.provider || '') === 'funshion_web') return false
  const job = upscaleJobFor(item)
  return !!(job && job.status === 'completed' && job.output_video_url)
}

function isVolcUpscaleDone(item) {
  if (String(item?.provider || '') === 'funshion_web') return false
  const job = volcUpscaleJobFor(item)
  return !!(job && job.status === 'completed' && (job.output_video_url || job.output_video_path))
}

function upscaleStatusLabel(item) {
  if (String(item?.provider || '') === 'funshion_web') return ''
  const job = upscaleJobFor(item)
  if (!job) return ''
  if (job.status === 'completed' && job.output_video_url) return '已SeedVR2高清'
  if (job.status === 'failed') return 'SeedVR2高清失败'
  if (job.status === 'queued') {
    const ahead = Math.max(0, Number(job.queue_ahead) || 0)
    return ahead > 0 ? `排队中·前${ahead}` : '排队中'
  }
  if (job.status === 'uploading' || job.status === 'processing') return 'SeedVR2高清中'
  return ''
}

function upscaleCardButtonLabel(item) {
  const job = upscaleJobFor(item)
  const label = upscaleStatusLabel(item)
  if (label === '已SeedVR2高清') return '查看SeedVR2高清'
  if (job?.status === 'queued') return label || '排队中'
  if (job?.status === 'uploading' || job?.status === 'processing') return 'SeedVR2高清中…'
  if (label === 'SeedVR2高清失败') return '重新SeedVR2高清'
  return 'SeedVR2高清'
}

function upscaleStatusClass(item) {
  const job = upscaleJobFor(item)
  if (!job) return ''
  if (job.status === 'completed') return 'is-done'
  if (job.status === 'failed') return 'is-failed'
  if (job.status === 'queued' || job.status === 'uploading' || job.status === 'processing') return 'is-busy'
  return ''
}

const previewUpscalePlayUrl = computed(() => {
  if (!editItem.value || String(editItem.value.provider || '') === 'funshion_web') return ''
  const job = upscaleJobFor(editItem.value)
  if (!job || job.status !== 'completed' || !job.output_video_url) return ''
  return displayUrl(job.output_video_url) || job.output_video_url
})

const previewUpscaleLabel = computed(() => 'SeedVR2高清')

const previewVolcUpscalePlayUrl = computed(() => {
  if (!editItem.value || String(editItem.value.provider || '') === 'funshion_web') return ''
  const job = volcUpscaleJobFor(editItem.value)
  if (!job || job.status !== 'completed') return ''
  const path = job.output_video_url || job.output_video_path
  if (!path) return ''
  return displayUrl(path) || path
})

const previewErasePlayUrl = computed(() => {
  if (!editItem.value || String(editItem.value.provider || '') === 'funshion_web') return ''
  const volc = eraseJobFor(editItem.value, 'volc_pro')
  const ltx = eraseJobFor(editItem.value, 'ltx')
  const job = (
    (volc?.status === 'completed' && (volc.output_video_url || volc.output_video_path) && volc)
    || (ltx?.status === 'completed' && (ltx.output_video_url || ltx.output_video_path) && ltx)
    || null
  )
  if (!job) return ''
  const path = job.output_video_url || job.output_video_path
  return displayUrl(path) || path
})

const previewEraseLabel = computed(() => {
  if (!previewErasePlayUrl.value || !editItem.value) return '去字幕'
  const volc = eraseJobFor(editItem.value, 'volc_pro')
  if (volc?.status === 'completed' && (volc.output_video_url || volc.output_video_path)) return '火山去字幕'
  return 'LTX去字幕'
})

async function hydrateUpscaleJobs(list) {
  const ids = (list || [])
    .filter(item => playableUrl(item) && !isProcessing(item) && String(item.provider || '') !== 'funshion_web')
    .map(item => item.id)
    .filter(id => Number.isFinite(id) && id > 0)
  if (!ids.length) return
  try {
    const [seedRes, volcRes] = await Promise.all([
      videoUpscaleAPI.forGenerations(ids, 'upscale', 'seedvr2'),
      videoUpscaleAPI.forGenerations(ids, 'upscale', 'volc_enhance'),
    ])
    const nextSeed = { ...upscaleJobsByVideoId.value }
    const nextVolc = { ...upscaleJobsVolcByVideoId.value }
    for (const [key, job] of Object.entries(seedRes?.items || {})) {
      const id = Number(key)
      if (Number.isFinite(id) && job) nextSeed[id] = job
    }
    for (const [key, job] of Object.entries(volcRes?.items || {})) {
      const id = Number(key)
      if (Number.isFinite(id) && job) nextVolc[id] = job
    }
    upscaleJobsByVideoId.value = nextSeed
    upscaleJobsVolcByVideoId.value = nextVolc
  } catch {
    /* ignore */
  }
}

async function hydrateEraseJobs(list) {
  const ids = (list || [])
    .filter(item => playableUrl(item) && !isProcessing(item) && String(item.provider || '') !== 'funshion_web')
    .map(item => item.id)
    .filter(id => Number.isFinite(id) && id > 0)
  if (!ids.length) return
  try {
    const [ltxRes, volcRes] = await Promise.all([
      videoUpscaleAPI.forGenerations(ids, 'subtitle_erase', 'ltx'),
      videoUpscaleAPI.forGenerations(ids, 'subtitle_erase', 'volc_pro'),
    ])
    const nextLtx = { ...eraseJobsLtxByVideoId.value }
    const nextVolc = { ...eraseJobsVolcByVideoId.value }
    let ltxChanged = false
    let volcChanged = false
    for (const [key, job] of Object.entries(ltxRes?.items || {})) {
      const id = Number(key)
      if (!Number.isFinite(id) || !job) continue
      if (eraseJobUnchanged(nextLtx[id], job)) continue
      nextLtx[id] = job
      ltxChanged = true
    }
    for (const [key, job] of Object.entries(volcRes?.items || {})) {
      const id = Number(key)
      if (!Number.isFinite(id) || !job) continue
      if (eraseJobUnchanged(nextVolc[id], job)) continue
      nextVolc[id] = job
      volcChanged = true
    }
    if (ltxChanged) eraseJobsLtxByVideoId.value = nextLtx
    if (volcChanged) eraseJobsVolcByVideoId.value = nextVolc
  } catch {
    /* ignore */
  }
}

function buildQuery(offset = 0, limit = pagination.value.limit) {
  const q = {
    drama_id: filterDramaId.value ? Number(filterDramaId.value) : undefined,
    episode_id: filterDramaId.value && filterEpisodeId.value ? Number(filterEpisodeId.value) : undefined,
    status: filterStatus.value === 'all' ? undefined : filterStatus.value,
    limit,
    offset,
    mine_only: viewScope.value === 'mine',
    user_id: viewScope.value === 'member' && filterMemberUserId.value
      ? filterMemberUserId.value
      : undefined,
  }
  const historyFilter = getStudioHistoryChannelFilter(filterHistoryChannelId.value)
  // 生成视频(新) 不展示通道12（comfy_h3）；「全部」也走显式 provider 列表
  if (Array.isArray(historyFilter?.providers) && historyFilter.providers.length) {
    const providers = historyFilter.providers.filter((p) => p !== 'comfy_h3')
    if (providers.length === 1) q.provider = providers[0]
    else if (providers.length > 1) q.providers = providers.join(',')
  }
  return q
}

async function syncFilterEpisodesFromDrama() {
  if (!filterDramaId.value) {
    filterEpisodes.value = []
    filterEpisodeId.value = null
    filterEpisodeNumber.value = null
    return
  }
  filterEpisodes.value = await loadDramaEpisodesLite(filterDramaId.value)
  const dramaKey = Number(filterDramaId.value)
  if (Number.isFinite(dramaKey) && dramaKey > 0) {
    episodesByDramaId.value = { ...episodesByDramaId.value, [dramaKey]: filterEpisodes.value }
  }
  filterEpisodeNumber.value = null
  filterEpisodeId.value = null
  setLastStudioEpisodeNumber(activeChannel.value.filterScope, filterDramaId.value, null)
}

async function onFilterDramaChange() {
  try {
    await syncFilterEpisodesFromDrama()
  } catch {
    studioNewToastError('加载分集失败')
  }
  await reload()
}

function onFilterEpisodeChange({ episode_number, episode_id }) {
  filterEpisodeNumber.value = episode_number
  filterEpisodeId.value = episode_id
  if (filterDramaId.value) {
    setLastStudioEpisodeNumber(activeChannel.value.filterScope, filterDramaId.value, episode_number)
  }
  reload()
}

function onHistoryChannelFilterChange() {
  reload()
}

function setViewScope(scope) {
  if (viewScope.value === scope) return
  viewScope.value = scope
  if (scope !== 'member') {
    filterMemberUserId.value = null
  }
  reload()
}

function onMemberFilterChange() {
  if (filterMemberUserId.value) {
    viewScope.value = 'member'
    reload()
    return
  }
  if (viewScope.value === 'member') {
    setViewScope('mine')
  }
}

async function loadLedger({ append = false, offset = 0, refreshVisible = false } = {}) {
  const pageLimit = refreshVisible
    ? Math.min(Math.max(items.value.length, pagination.value.limit), 100)
    : pagination.value.limit
  const pageOffset = refreshVisible ? 0 : offset

  if (append && showingShowcase.value) {
    const res = await videoAPI.showcase({ limit: pageLimit, offset: pageOffset })
    const nextItems = (res?.items || []).map(normalizeItem)
    items.value = [...items.value, ...nextItems]
    pagination.value = res?.pagination || pagination.value
    finalizeVideoLedgerItems(nextItems)
    return
  }

  const res = await videoAPI.ledger(buildQuery(pageOffset, pageLimit))
  let nextItems = (res?.items || []).filter(item => !isViralRemakeLedgerRow(item)).map(normalizeItem)
  let fromShowcase = false

  if (!append && !refreshVisible && !nextItems.length && canShowPlatformShowcase()) {
    const showcase = await videoAPI.showcase({ limit: pageLimit, offset: 0 })
    nextItems = (showcase?.items || []).map(normalizeItem)
    if (nextItems.length) {
      fromShowcase = true
      showingShowcase.value = true
      items.value = nextItems
      pagination.value = showcase?.pagination || {
        limit: pageLimit,
        offset: 0,
        total: nextItems.length,
        has_more: false,
      }
      stats.value = {
        total: pagination.value.total || nextItems.length,
        completed: pagination.value.total || nextItems.length,
        processing: 0,
        failed: 0,
        cancelled: 0,
        expired: 0,
      }
      finalizeVideoLedgerItems(nextItems)
      return
    }
  }

  showingShowcase.value = false
  items.value = append ? [...items.value, ...nextItems] : nextItems
  stats.value = res?.stats || stats.value
  pagination.value = res?.pagination || pagination.value

  finalizeVideoLedgerItems(nextItems)
  if (editItem.value) {
    const updated = items.value.find(row => row.id === editItem.value.id)
    if (updated) editItem.value = updated
  }
  const hydrateList = append ? nextItems : items.value
  void hydrateUpscaleJobs(hydrateList)
  void hydrateEraseJobs(hydrateList)
  if (!append && !fromShowcase) {
    persistVideoLedgerCache(videoLedgerCacheKey(), {
      items: items.value,
      stats: stats.value,
      pagination: pagination.value,
    })
  }
}

async function refreshLedger() {
  if (!items.value.length) {
    await loadLedger({ offset: 0 })
    return
  }
  await loadLedger({ refreshVisible: true })
}

async function reload() {
  if (!items.value.length) loading.value = true
  try {
    void loadStudioUpstreamOptions()
    await loadLedger({ offset: 0 })
  } finally {
    loading.value = false
  }
}

async function loadMore() {
  if (!pagination.value.has_more || loadingMore.value) return
  loadingMore.value = true
  try {
    const nextOffset = pagination.value.offset + pagination.value.limit
    await loadLedger({ append: true, offset: nextOffset })
  } finally {
    loadingMore.value = false
  }
}

function setStatus(status) {
  filterStatus.value = status
  reload()
}

async function loadOfficialOptions() {
  try {
    const res = await videoAPI.officialOptions()
    officialConfigId.value = res?.config_id ?? null
    officialApiKeyConfigured.value = !!res?.api_key_configured || !!res?.configured
    officialResolutionChoices.value = Array.isArray(res?.resolutions) && res.resolutions.length
      ? res.resolutions.map(String)
      : ['480p', '720p', '1080p']
    officialModels.value = (res?.models || []).map(item => ({
      ...item,
      id: item.id,
      label: publicVideoModelLabel(item.id, item.label),
      credit_cost_per_second: item.credit_cost_per_second ?? item.credit_cost ?? null,
      duration_min: item.duration_min ?? item.durationMin ?? 4,
      duration_max: item.duration_max ?? item.durationMax ?? 15,
      ref_limits: item.ref_limits || item.refLimits || null,
    }))
    pickDefaultModel(
      officialModels.value,
      resolvePublicStudioDefaultModel(officialModels.value, 'official', res?.default_model),
    )
  } catch {
    officialModels.value = []
    officialConfigId.value = null
    officialApiKeyConfigured.value = false
  }
}

async function loadJimengOptions() {
  try {
    const res = await videoAPI.jimengOptions()
    jimengModels.value = (res?.models || []).map(item => ({
      ...item,
      credit_cost_per_second: item.credit_cost_per_second ?? item.credit_cost ?? 50,
      credit_cost_per_second_list: item.credit_cost_per_second_list ?? null,
      discount_multiplier: item.discount_multiplier ?? null,
      duration_min: item.duration_min ?? item.durationMin ?? 4,
      duration_max: item.duration_max ?? item.durationMax ?? 15,
      ref_limits: item.ref_limits || item.refLimits || null,
    }))
    const mult25 = Number(res?.reference_video_multiplier)
    if (Number.isFinite(mult25) && mult25 > 0) referenceVideoMultiplier.value = mult25
    const multVip = Number(res?.vip_reference_video_multiplier)
    if (Number.isFinite(multVip) && multVip > 1) vipReferenceVideoMultiplier.value = multVip
    pickDefaultModel(
      jimengModels.value,
      resolvePublicStudioDefaultModel(jimengModels.value, 'jimeng', res?.default_model),
    )
  } catch {
    jimengModels.value = []
  }
}

async function loadXyqOptions() {
  try {
    const res = await videoAPI.xyqOptions()
    xyqModels.value = (res?.models || []).map(item => ({
      ...item,
      credit_cost: item.credit_cost,
      credit_cost_flat: item.credit_cost_flat ?? item.credit_cost ?? 0,
      credit_cost_per_second: item.credit_cost_per_second ?? null,
      duration_min: item.duration_min ?? item.durationMin ?? 5,
      duration_max: item.duration_max ?? item.durationMax ?? 15,
      ref_limits: item.ref_limits || item.refLimits || null,
    }))
    const mult = Number(res?.reference_video_multiplier)
    if (Number.isFinite(mult) && mult > 0) referenceVideoMultiplier.value = mult
    pickDefaultModel(
      xyqModels.value,
      resolvePublicStudioDefaultModel(xyqModels.value, 'xyq', res?.default_model),
    )
  } catch {
    xyqModels.value = []
  }
}

async function loadSparkHubOptions() {
  try {
    const res = await videoAPI.sparkHubOptions()
    sparkHubConfigId.value = res?.config_id ?? null
    sparkHubModels.value = (res?.models || []).map(item => ({
      id: item.id,
      label: publicVideoModelLabel(item.id, item.label),
      credit_cost: item.credit_cost,
      credit_cost_480p: item.credit_cost_480p,
      credit_cost_720p: item.credit_cost_720p,
      credit_cost_1080p: item.credit_cost_1080p,
      resolutions: item.resolutions,
      default_resolution: item.default_resolution,
      credit_cost_matrix: item.credit_cost_matrix || null,
      credit_cost_matrix_list: item.credit_cost_matrix_list || null,
      credit_cost_flat: item.credit_cost_flat ?? item.credit_cost ?? null,
      description: item.description,
      default_option: item.default_option,
      duration_min: item.duration_min ?? item.durationMin ?? 4,
      duration_max: item.duration_max ?? item.durationMax ?? 15,
      duration_default: item.duration_default ?? item.durationDefault ?? 5,
      ref_limits: item.ref_limits || item.refLimits || null,
    }))
    pickDefaultModel(
      sparkHubModels.value,
      resolvePublicStudioDefaultModel(
        sparkHubModels.value,
        'spark_hub',
        res?.default_model || 'doubao_seedance_2_fast',
      ),
    )
  } catch {
    sparkHubModels.value = []
    sparkHubConfigId.value = null
  }
}

function pickDefaultModel(list, preferred) {
  if (!Array.isArray(list) || !list.length) {
    selectedModel.value = ''
    return
  }
  const current = String(selectedModel.value || '')
  if (current && list.some(item => item.id === current)) return
  const preferredId = String(preferred || '')
  if (preferredId && list.some(item => item.id === preferredId)) {
    selectedModel.value = preferredId
    return
  }
  const defaultOpt = list.find(item => item.default_option)
  selectedModel.value = defaultOpt?.id || list[0].id
}

async function loadChannelOptions(channelId = selectedChannelId.value) {
  const ch = getStudioUnifiedChannel(channelId)
  if (ch.mode === 'official') await loadOfficialOptions()
  else if (ch.mode === 'jimeng') await loadJimengOptions()
  else if (ch.mode === 'xyq') await loadXyqOptions()
  else await loadSparkHubOptions()
}

async function applyUpstreamChannel(channelId, { reloadModels = true } = {}) {
  const nextId = String(channelId || STUDIO_UNIFIED_DEFAULT_CHANNEL)
  const prevId = selectedChannelId.value
  selectedChannelId.value = nextId
  if (reloadModels && nextId !== prevId) {
    selectedModel.value = ''
    await loadChannelOptions(nextId)
  } else if (reloadModels && !activeModelList.value.length) {
    await loadChannelOptions(nextId)
  }
}

async function loadStudioUpstreamOptions() {
  try {
    const res = await videoAPI.studioOptions()
    const nextId = String(res?.upstream_channel || STUDIO_UNIFIED_DEFAULT_CHANNEL)
    await applyUpstreamChannel(nextId, { reloadModels: true })
  } catch {
    await applyUpstreamChannel(STUDIO_UNIFIED_DEFAULT_CHANNEL, { reloadModels: true })
  }
}

async function onGenerate(payload) {
  if (generating.value) {
    studioNewToastWarning('正在提交中，请稍候')
    return
  }
  const ch = activeChannel.value
  if (ch.suspended) {
    studioNewToastError(ch.suspendMessage || `${ch.label}已暂停新任务`)
    return
  }
  if (!selectedModel.value) {
    studioNewToastError('请选择模型')
    return
  }

  generating.value = true
  try {
    let body = {
      ...payload,
      model: selectedModel.value,
      studio_submit_grace: true,
      submit_grace_sec: STUDIO_SUBMIT_GRACE_SEC,
    }

    if (ch.mode === 'official') {
      if (!officialConfigId.value) await loadOfficialOptions()
      if (!officialConfigId.value) {
        studioNewToastError('未配置火山官方 S 视频服务，请联系管理员')
        return
      }
      if (!officialApiKeyConfigured.value) {
        studioNewToastError('火山官方 API Key 未配置，请联系管理员')
        return
      }
      body = {
        ...body,
        official: true,
        config_id: officialConfigId.value,
        resolution: payload?.resolution || '480p',
      }
    } else if (ch.mode === 'jimeng') {
      if (!jimengModels.value.length) await loadJimengOptions()
      if (!jimengModels.value.length) {
        studioNewToastError('即梦视频服务尚未启用，请联系管理员')
        return
      }
      body = {
        ...body,
        jimeng: true,
        provider: 'jimeng_web',
      }
    } else if (ch.mode === 'xyq') {
      if (!xyqModels.value.length) await loadXyqOptions()
      if (!xyqModels.value.length) {
        studioNewToastError('S通道5 视频服务尚未启用，请联系管理员')
        return
      }
      body = {
        ...body,
        xyq: true,
        provider: 'xyq_web',
      }
    } else {
      if (!sparkHubConfigId.value) await loadSparkHubOptions()
      if (!sparkHubConfigId.value) {
        studioNewToastError('未配置通道10 视频服务，请联系管理员')
        return
      }
      body = {
        ...body,
        spark_hub: true,
        config_id: sparkHubConfigId.value,
      }
    }

    const generation = await videoAPI.generate(body)
    generating.value = false
    studioNewToastSuccess(`任务已提交，${STUDIO_SUBMIT_GRACE_SEC} 秒内可点击卡片「取消」`)
    filterStatus.value = 'all'
    const normalized = normalizeItem(generation)
    prependVideoLedgerItem(items, normalized)
    focusPreviewById(generation?.id, generation)
    void reload()
    void pollGeneration(generation?.id)
  } catch (err) {
    studioNewToastError(formatVideoGenerationError(err?.message || '生成失败'))
  } finally {
    generating.value = false
  }
}

async function cancelItem(item) {
  if (!canCancelStudioVideo(item) || cancellingId.value === item.id) return
  const inGrace = isInSubmitGrace(item)
  if (!inGrace && !confirm('确定取消该任务？')) return
  cancellingId.value = item.id
  try {
    const res = await videoAPI.cancel(item.id)
    const next = res?.item
    if (next) {
      const normalized = normalizeItem(next)
      const idx = items.value.findIndex(row => row.id === item.id)
      if (idx >= 0) items.value[idx] = { ...items.value[idx], ...normalized }
      if (editItem.value?.id === item.id) {
        editItem.value = { ...editItem.value, ...normalized }
      }
    } else {
      await refreshLedger()
    }
    studioNewToastSuccess(inGrace ? '已取消，积分已退还' : '已取消')
  } catch (e) {
    studioNewToastError(e?.message || '取消失败')
  } finally {
    cancellingId.value = null
  }
}

async function pollGeneration(generationId) {
  if (!generationId) return
  for (let i = 0; i < 120; i++) {
    await sleep(5000)
    try {
      const res = await videoAPI.get(generationId)
      await refreshLedger()
      if (res?.status === 'completed') {
        studioNewToastSuccess('视频生成完成')
        return
      }
      if (res?.status === 'failed') {
        studioNewToastError(formatVideoGenerationError(res?.error_msg || res?.errorMsg || '视频生成失败'))
        return
      }
    } catch {
      // ignore transient poll errors
    }
  }
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms))
}

function startPolling() {
  stopPolling()
  pollTimer = setInterval(async () => {
    if (!hasActiveTasks.value || loadingMore.value) return
    try {
      await refreshLedger()
    } catch {
      // ignore
    }
  }, 5000)
}

function stopPolling() {
  if (pollTimer) {
    clearInterval(pollTimer)
    pollTimer = null
  }
}

function onStudioKeydown(event) {
  if (event.key !== 'Escape') return
  if (refMediaPreview.value.open) {
    closeRefMediaPreview()
    return
  }
  if (episodeCorrectOpen.value) {
    closeEpisodeCorrect()
    return
  }
  if (reuseConfirmOpen.value) {
    cancelReuseEdit()
    return
  }
  if (editItem.value) closeEdit()
}

watch(editItem, (item) => {
  document.body.style.overflow = item ? 'hidden' : ''
})

onMounted(() => {
  const cached = restoreVideoLedgerCache(videoLedgerCacheKey())
  if (cached?.items?.length) {
    items.value = cached.items.filter(item => !isViralRemakeLedgerRow(item)).map(normalizeItem)
    stats.value = cached.stats || stats.value
    pagination.value = cached.pagination || pagination.value
    finalizeVideoLedgerItems(items.value)
  } else {
    loading.value = true
  }
  void loadStudioUpstreamOptions()
  void loadVideoDramasLite(dramas)
  void loadActiveTeamMembers()
  if (filterDramaId.value) void syncFilterEpisodesFromDrama()
  document.addEventListener('keydown', onStudioKeydown)
  void loadLedger({ offset: 0 }).finally(() => {
    loading.value = false
    startPolling()
  })
})

onUnmounted(() => {
  document.removeEventListener('keydown', onStudioKeydown)
  document.body.style.overflow = ''
  stopPolling()
})
</script>

<style scoped>
.studio-page-split {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  background:
    radial-gradient(circle at top right, rgba(124, 77, 255, 0.1), transparent 42%),
    radial-gradient(circle at top left, rgba(76, 125, 255, 0.08), transparent 35%),
    var(--bg-base);
}

.studio-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 20px 8px;
  flex-shrink: 0;
  flex-wrap: wrap;
  position: relative;
  z-index: 12;
}

.studio-header-copy {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.studio-prompt-memory {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 10px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--bg-1);
  color: var(--text-2);
  font-size: 12px;
  cursor: pointer;
  user-select: none;
  white-space: nowrap;
  flex-shrink: 0;
}

.studio-prompt-memory input {
  width: 14px;
  height: 14px;
  margin: 0;
  accent-color: var(--accent);
  cursor: pointer;
}

.studio-prompt-memory.active {
  border-color: var(--accent);
  background: rgba(76, 125, 255, 0.1);
  color: var(--accent-text);
}

.studio-title {
  margin: 0;
  font-size: 20px;
  font-weight: 700;
  white-space: nowrap;
}

.studio-header-actions {
  display: flex;
  gap: 6px;
  align-items: center;
  flex-wrap: wrap;
  justify-content: flex-end;
}

.studio-header-actions .studio-filter-select {
  min-width: 0;
  max-width: 150px;
}

.studio-channel-pick {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.studio-channel-pick-label {
  font-size: 12px;
  color: var(--text-2);
  white-space: nowrap;
}

.studio-channel-select {
  min-width: 112px !important;
  max-width: 160px !important;
  font-weight: 700;
}

.studio-upstream-badge {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 5px 10px;
  border-radius: 999px;
  border: 1px solid rgba(76, 125, 255, 0.35);
  background: rgba(76, 125, 255, 0.1);
  color: var(--text-1);
  font-size: 12px;
  white-space: nowrap;
}

.studio-upstream-badge-label {
  color: var(--text-2);
}

.studio-upstream-badge strong {
  font-weight: 750;
}

.studio-scope-toggle {
  display: inline-flex;
  padding: 2px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--bg-1);
}

.studio-scope-btn {
  padding: 5px 12px;
  border: none;
  border-radius: 999px;
  background: transparent;
  color: var(--text-2);
  font-size: 12px;
  cursor: pointer;
  white-space: nowrap;
}

.studio-scope-btn.active {
  background: var(--accent-bg);
  color: var(--accent-text);
}

.studio-member-select.active {
  border-color: var(--accent);
  color: var(--accent-text);
}

.studio-filter-select {
  min-width: 100px;
  max-width: 150px;
  padding: 5px 8px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--bg-1);
  color: var(--text-1);
  font-size: 12px;
}

.studio-split-body {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(380px, 44%) minmax(0, 1fr);
  gap: 0;
  border-top: 1px solid var(--border);
}

.studio-split-left {
  min-height: 0;
  overflow: auto;
  padding: 12px 12px 12px 16px;
  border-right: 1px solid var(--border);
  background: rgba(0, 0, 0, 0.12);
}

.studio-split-right {
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.studio-preview-overlay {
  position: fixed;
  inset: 0;
  z-index: 12100;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  background: rgba(0, 0, 0, 0.78);
}

.studio-preview-dialog {
  width: min(1180px, 100%);
  max-height: 92vh;
  overflow: auto;
  display: flex;
  flex-direction: column;
  padding: 14px 16px 16px;
  background: var(--bg-1);
}

.studio-preview-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 10px;
  flex-shrink: 0;
}

.studio-preview-meta {
  margin: 0;
  font-size: 12px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.studio-preview-id {
  font-size: 13px;
  font-weight: 700;
  color: var(--text-1);
}

.studio-ep-filter-inline {
  display: inline-flex;
  vertical-align: middle;
  margin-right: 2px;
}

.studio-ep-filter-inline :deep(.ep-pick-trigger) {
  min-width: 0;
  max-width: none;
  padding: 1px 8px;
  gap: 4px;
  font-size: 12px;
  line-height: 1.4;
  border-radius: 999px;
}

.studio-ep-filter-inline :deep(.ep-pick-caret) {
  font-size: 10px;
  opacity: 0.75;
}

.studio-preview-rail-link {
  margin-top: auto;
  width: 100%;
  justify-content: center;
  text-align: center;
}

.studio-preview-rail:not(:has(.studio-preview-rail-label)) .studio-preview-rail-link {
  margin-top: 0;
}

.studio-preview-media-col {
  display: grid;
  gap: 10px;
}

.studio-preview-stage {
  display: flex;
  align-items: stretch;
  gap: 12px;
}

.studio-preview-main {
  flex: 1;
  min-width: 0;
}

.studio-preview-rail {
  flex: 0 0 150px;
  width: 150px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 10px;
  border-radius: 12px;
  border: 1px solid var(--border);
  background: color-mix(in srgb, var(--bg-2, #1a1d26) 88%, transparent);
  position: sticky;
  top: 0;
}

.studio-preview-rail-label {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.06em;
  color: var(--text-3);
}

.studio-preview-rail-tip {
  margin: 0;
  font-size: 11px;
  line-height: 1.35;
  color: var(--text-3);
}

.studio-preview-rail :deep(.c2-upscale-actions),
.studio-preview-rail :deep(.rh-erase-actions),
.studio-preview-rail-primary,
.studio-preview-rail-secondary {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 6px;
}

.studio-preview-rail :deep(.btn),
.studio-preview-rail-primary .btn,
.studio-preview-rail-secondary .btn {
  width: 100%;
  justify-content: center;
  white-space: normal;
  line-height: 1.25;
  padding-left: 8px;
  padding-right: 8px;
}

.studio-preview-rail-primary .btn:disabled,
.studio-preview-rail .btn:disabled {
  opacity: 0.42;
  cursor: not-allowed;
  filter: grayscale(0.35);
}

.studio-back-list-btn {
  font-weight: 700;
}

.studio-preview-rail-primary {
  padding-bottom: 4px;
  border-bottom: 1px solid var(--border);
  margin-bottom: 2px;
}

.studio-preview-rail-secondary {
  padding-bottom: 4px;
  border-bottom: 1px solid var(--border);
  margin-bottom: 2px;
}

.studio-preview-delete-btn {
  color: #fecaca;
  border-color: rgba(248, 113, 113, 0.45);
  background: rgba(127, 29, 29, 0.28);
}

.studio-preview-delete-btn:hover:not(:disabled) {
  color: #fff;
  border-color: rgba(248, 113, 113, 0.75);
  background: rgba(185, 28, 28, 0.55);
}

.studio-preview-rail :deep(.c2-upscale-progress),
.studio-preview-rail :deep(.rh-erase-progress) {
  margin-top: 6px;
}

.studio-preview-media-block {
  display: grid;
  gap: 6px;
}

.studio-preview-media-label {
  font-size: 12px;
  font-weight: 650;
  color: var(--text-2);
}

.studio-preview-media-label.is-erase {
  color: #0284c7;
}

.studio-preview-media-label.is-upscale {
  color: #1d4ed8;
}

.studio-preview-media-label.is-upscale.is-volc {
  color: #c026d3;
}

.studio-preview-media {
  position: relative;
  border-radius: 14px;
  background: #000;
  margin: 0;
  overflow: hidden;
  width: 100%;
  max-width: 100%;
}

/* 预览弹窗按成片真实比例撑开，避免竖屏壳子套横屏片留下大块黑底 */
.studio-preview-media.is-fluid {
  aspect-ratio: auto;
  width: fit-content;
  max-width: 100%;
}

.studio-preview-media.ratio-portrait {
  max-width: 100%;
}

.studio-preview-media.ratio-landscape {
  max-width: 100%;
}

.studio-preview-media.ratio-square {
  max-width: 100%;
}

.studio-preview-player {
  width: auto;
  max-width: 100%;
  display: block;
  max-height: min(56vh, 640px);
  height: auto;
  object-fit: contain;
  background: #000;
  border-radius: 14px;
  /* 浅色主题下原生控件时间字会变黑；强制深色控件保持白字 */
  color-scheme: dark;
}

.studio-preview-prompt-wrap {
  margin-top: 12px;
  display: grid;
  gap: 8px;
  min-width: 0;
}

.studio-preview-prompt-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.studio-preview-prompt-title {
  font-size: 12px;
  font-weight: 700;
  color: var(--text-2);
}

.studio-preview-prompt {
  margin: 0;
  padding: 12px;
  border-radius: 12px;
  border: 1px solid var(--border);
  background: var(--bg-2);
  color: var(--text-1);
  font-size: 12px;
  line-height: 1.55;
  white-space: pre-wrap;
  word-break: break-word;
  max-height: min(28vh, 280px);
  overflow: auto;
}

.studio-preview-empty {
  min-height: 200px;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  color: var(--text-3);
  text-align: center;
}

.studio-preview-refs {
  display: flex;
  flex-wrap: nowrap;
  gap: 8px;
  margin-top: 10px;
  overflow-x: auto;
  padding-bottom: 2px;
}

.studio-preview-ref-btn {
  position: relative;
  flex: 0 0 auto;
  width: 56px;
  height: 56px;
  padding: 0;
  border: 1px solid var(--border);
  border-radius: 10px;
  overflow: hidden;
  background: #101620;
  cursor: zoom-in;
}

.studio-preview-ref-btn.is-video,
.studio-preview-ref-btn.is-audio {
  cursor: pointer;
}

.studio-preview-ref-btn img,
.studio-preview-ref-placeholder {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.studio-preview-ref-placeholder {
  display: flex;
  align-items: center;
  justify-content: center;
  color: rgba(255, 255, 255, 0.92);
  font-size: 18px;
  background: linear-gradient(160deg, #1f2937, #0f172a);
}

.studio-preview-ref-placeholder.is-audio {
  background: linear-gradient(160deg, #312e81, #1e1b4b);
}

.studio-preview-ref-badge {
  position: absolute;
  left: 4px;
  bottom: 4px;
  z-index: 1;
  padding: 1px 5px;
  border-radius: 999px;
  font-size: 10px;
  font-weight: 700;
  line-height: 1.3;
  color: #fff;
  background: rgba(0, 0, 0, 0.62);
  pointer-events: none;
}

.studio-ref-preview-overlay {
  position: fixed;
  inset: 0;
  z-index: 12300;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: rgba(0, 0, 0, 0.62);
}

.studio-ref-preview-dialog {
  width: min(920px, 96vw);
  max-height: min(88vh, 900px);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.studio-ref-preview-dialog.is-audio {
  width: min(480px, 94vw);
}

.studio-ref-preview-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 14px;
  border-bottom: 1px solid var(--border);
  font-size: 13px;
  font-weight: 650;
}

.studio-ref-preview-body {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 14px;
  min-height: 160px;
  background: #0b0f16;
  overflow: auto;
}

.studio-ref-preview-body video,
.studio-ref-preview-body audio {
  color-scheme: dark;
}

.studio-ref-preview-body img,
.studio-ref-preview-body video {
  max-width: 100%;
  max-height: min(72vh, 780px);
  object-fit: contain;
  border-radius: 8px;
  background: #000;
}

.studio-ref-preview-body audio {
  width: min(400px, 100%);
}

.studio-preview-upscale {
  margin: 0;
}

.studio-preview-head-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  justify-content: flex-end;
}

.studio-card-media-wrap {
  position: relative;
}

.studio-card-ribbons {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 4;
  display: flex;
  flex-direction: column;
  pointer-events: none;
}

.studio-card-erase-ribbon,
.studio-card-upscale-ribbon {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 5px 6px;
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.08em;
  color: #fff;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.35);
}

.studio-card-erase-ribbon {
  background: linear-gradient(90deg, #0ea5e9 0%, #2563eb 50%, #4f46e5 100%);
  box-shadow: 0 -4px 12px rgba(37, 99, 235, 0.35);
}

.studio-card-erase-ribbon::before {
  content: '✓';
  font-size: 10px;
}

.studio-card-upscale-ribbon {
  background: linear-gradient(90deg, #ff6a00 0%, #ee0935 50%, #c4008c 100%);
  box-shadow: 0 -4px 12px rgba(238, 9, 53, 0.35);
}

.studio-card-upscale-ribbon.is-volc {
  background: linear-gradient(90deg, #a855f7 0%, #7c3aed 50%, #4f46e5 100%);
  box-shadow: 0 -4px 12px rgba(124, 58, 237, 0.35);
}

.studio-card-upscale-ribbon::before {
  content: '★';
  font-size: 10px;
}

.studio-card-erase-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 8px;
}

.studio-upscale-chip {
  display: inline-flex;
  align-items: center;
  padding: 2px 6px;
  border-radius: 999px;
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.04em;
  line-height: 1.4;
}

.studio-upscale-chip.is-done {
  color: #fff;
  background: linear-gradient(135deg, #ff6a00 0%, #ee0935 55%, #c4008c 100%);
  box-shadow: 0 2px 8px rgba(238, 9, 53, 0.35);
}

.studio-upscale-chip.is-busy {
  color: #9a3412;
  background: #ffedd5;
  border: 1px solid #fdba74;
}

.studio-upscale-chip.is-failed {
  color: #991b1b;
  background: #fee2e2;
  border: 1px solid #fca5a5;
}

.studio-card-upscale-btn {
  display: block;
  width: 100%;
  margin-top: 6px;
  padding: 6px 8px;
  border: 1px solid rgba(255, 138, 61, 0.45);
  border-radius: 8px;
  background: rgba(255, 138, 61, 0.12);
  color: #ff9a4d;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.04em;
  cursor: pointer;
  transition: background 0.15s ease, border-color 0.15s ease, filter 0.15s ease;
}

.studio-card-upscale-btn:hover {
  background: rgba(255, 138, 61, 0.22);
  border-color: rgba(255, 138, 61, 0.7);
  filter: brightness(1.05);
}

.studio-card-upscale-btn.is-done {
  border-color: rgba(255, 138, 61, 0.55);
  background: linear-gradient(135deg, rgba(255, 106, 0, 0.28), rgba(238, 9, 53, 0.18));
  color: #ffb070;
}

.studio-card-upscale-btn.is-busy {
  border-color: rgba(59, 130, 246, 0.45);
  background: rgba(59, 130, 246, 0.14);
  color: #93c5fd;
}

.studio-card-upscale-btn.is-failed {
  border-color: rgba(239, 68, 68, 0.45);
  background: rgba(239, 68, 68, 0.12);
  color: #fca5a5;
}

.studio-split-feed {
  flex: 1;
  min-height: 0;
  overflow-x: hidden;
  overflow-y: auto;
  padding: 14px 16px;
  scrollbar-gutter: stable;
}

.studio-split-feed.is-preview-mode {
  padding-top: 10px;
}

.studio-split-feed.is-strip {
  flex: 0 0 auto;
  flex-shrink: 0;
  max-height: 268px;
  min-height: 0;
  overflow-x: hidden;
  overflow-y: hidden;
  border-top: 1px solid var(--border);
  background: rgba(0, 0, 0, 0.08);
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-top: 8px;
  padding-bottom: 10px;
}

.studio-strip-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  flex-shrink: 0;
}

.studio-strip-count {
  font-size: 12px;
}

.studio-strip-bar-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.studio-empty {
  padding: 48px 24px;
  text-align: center;
  color: var(--text-3);
}

.studio-showcase-banner {
  margin: 0 0 12px;
  padding: 10px 14px;
  border-radius: 10px;
  font-size: 13px;
  color: var(--text-2);
  background: color-mix(in srgb, var(--accent, #5b8cff) 12%, transparent);
  border: 1px solid color-mix(in srgb, var(--accent, #5b8cff) 28%, transparent);
}

.studio-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(170px, 1fr));
  gap: 12px;
}

.studio-grid-strip {
  display: flex;
  flex-wrap: nowrap;
  gap: 10px;
  overflow-x: auto;
  padding-bottom: 4px;
  scroll-behavior: smooth;
}

.studio-grid-strip .studio-card {
  flex: 0 0 108px;
  width: 108px;
}

.studio-grid-strip .studio-card-media {
  aspect-ratio: 2 / 3;
}

/* 预览条空间紧：状态条略压缩，避免文字被裁切 */
.studio-grid-strip .studio-card-erase-ribbon,
.studio-grid-strip .studio-card-upscale-ribbon {
  padding: 3px 4px;
  font-size: 9px;
  letter-spacing: 0.02em;
  line-height: 1.2;
}

.studio-card {
  border-radius: 14px;
  overflow: hidden;
  background: var(--bg-1);
  border: 1px solid var(--border);
  cursor: pointer;
  transition: transform 0.16s ease, box-shadow 0.16s ease, border-color 0.16s ease;
}

.studio-card:hover {
  transform: translateY(-1px);
  box-shadow: 0 8px 22px rgba(0, 0, 0, 0.16);
}

.studio-card.active {
  border-color: var(--accent);
  box-shadow: 0 0 0 2px rgba(76, 125, 255, 0.25);
}

.ratio-portrait { aspect-ratio: 2 / 3; }
.ratio-landscape { aspect-ratio: 3 / 2; }
.ratio-square { aspect-ratio: 1 / 1; }

.studio-card-body {
  padding: 8px 10px 10px;
}

.studio-card-prompt {
  margin: 0 0 6px;
  font-size: 11px;
  line-height: 1.4;
  color: var(--text-1);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.studio-card-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  align-items: center;
  font-size: 10px;
}

.studio-card-detail-btn {
  margin-left: auto;
  font-size: 11px;
  padding: 2px 8px;
  height: 22px;
}

.studio-card-operator {
  margin: 6px 0 0;
  font-size: 11px;
  color: var(--text-3);
}

.tag-channel {
  border-color: rgba(76, 125, 255, 0.45);
  color: #93c5fd;
  background: rgba(76, 125, 255, 0.12);
  font-weight: 700;
}

.studio-ep-correct-overlay {
  position: fixed;
  inset: 0;
  z-index: 12200;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  background: rgba(0, 0, 0, 0.55);
}

.studio-ep-correct {
  width: min(420px, 100%);
  padding: 16px;
}

.studio-ep-correct-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 10px;
}

.studio-ep-correct-head h3 {
  margin: 0;
  font-size: 16px;
}

.studio-ep-correct-tip {
  margin: 0 0 12px;
  font-size: 13px;
  line-height: 1.5;
  color: var(--text-2);
}

.studio-ep-correct-pick {
  margin-bottom: 14px;
}

.studio-ep-correct-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.tag-warn {
  border-color: rgba(255, 167, 38, 0.35);
  color: #ffb74d;
}

.studio-more {
  display: flex;
  justify-content: center;
  margin: 16px 0 8px;
}

@media (max-width: 1024px) {
  .studio-split-body {
    grid-template-columns: 1fr;
    grid-template-rows: minmax(320px, 42vh) minmax(0, 1fr);
  }

  .studio-split-left {
    border-right: none;
    border-bottom: 1px solid var(--border);
  }

  .studio-preview-stage {
    flex-direction: column;
  }

  .studio-preview-rail {
    flex: 0 0 auto;
    width: 100%;
    position: static;
    flex-direction: row;
    flex-wrap: wrap;
    align-items: flex-start;
  }

  .studio-preview-rail-label {
    width: 100%;
  }

  .studio-preview-rail :deep(.c2-upscale),
  .studio-preview-rail :deep(.rh-erase) {
    flex: 1 1 140px;
  }
}
</style>
