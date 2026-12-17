<template>
  <div
    ref="composerRootEl"
    class="studio-composer"
    :class="{ 'is-scroll-compact': scrollCompactActive, 'is-sidebar-layout': sidebarLayout }"
  >
    <div class="composer-shell card">
      <div v-if="dramaLinked" class="composer-top-bar">
        <div class="composer-top-main">
          <span class="composer-project-title">项目素材</span>
          <div class="composer-bind-actions">
            <button type="button" class="btn btn-sm composer-pick-btn" @click="openCharacterPicker">
              选择角色
              <span v-if="boundCharacterCount" class="composer-pick-count">{{ boundCharacterCount }}</span>
            </button>
            <button type="button" class="btn btn-sm composer-pick-btn" @click="openScenePicker">
              选择场景
              <span v-if="boundSceneCount" class="composer-pick-count">{{ boundSceneCount }}</span>
            </button>
            <button type="button" class="btn btn-sm composer-pick-btn" @click="openPropPicker">
              选择道具
              <span v-if="boundPropCount" class="composer-pick-count">{{ boundPropCount }}</span>
            </button>
            <button v-if="voicePickerEnabled" type="button" class="btn btn-sm composer-pick-btn" @click="openVoicePicker">
              选择音色
              <span v-if="boundVoiceCount" class="composer-pick-count">{{ boundVoiceCount }}</span>
            </button>
          </div>
          <div v-if="boundCharacterCount || boundSceneCount || boundPropCount || boundVoiceCount" class="composer-bound-summary">
            <button
              v-for="char in boundCharacters"
              :key="char.id"
              type="button"
              class="composer-bound-chip"
              @click="unbindCharacterById(char.id, char.name)"
            >
              {{ char.name }} ×
            </button>
            <button
              v-for="scene in boundScenes"
              :key="scene.id"
              type="button"
              class="composer-bound-chip"
              @click="unbindSceneById(scene.id)"
            >
              {{ sceneDisplayLabel(scene) }} ×
            </button>
            <button
              v-for="prop in boundProps"
              :key="prop.id"
              type="button"
              class="composer-bound-chip"
              @click="unbindPropById(prop.id)"
            >
              {{ prop.name || `道具#${prop.id}` }} ×
            </button>
            <button
              v-for="(voice, vIdx) in boundVoices"
              :key="voice.path || vIdx"
              type="button"
              class="composer-bound-chip composer-bound-chip-voice"
              @click="unbindVoiceByIndex(vIdx)"
            >
              {{ voice.name }} ×
            </button>
          </div>
        </div>
      </div>

      <div class="composer-main">
        <div
          ref="promptWrapEl"
          class="composer-input-wrap"
          :class="{ 'is-prompt-expanded': isPromptComposerExpanded }"
          @mouseenter="onPromptWrapMouseEnter"
          @mouseleave="onPromptWrapMouseLeave"
          @paste="onPaste"
        >
          <div
            v-if="showRefStrip"
            class="composer-ref-stack"
            :class="{
              'is-expanded': refStackExpanded && !refStripUseGrid,
              'is-ref-grid': refStripUseGrid,
            }"
            :style="refStripStackStyle"
            @mouseenter="onRefStackMouseEnter"
            @mouseleave="onRefStackMouseLeave"
            @click.self="refStackExpanded = !refStackExpanded && !refStripUseGrid"
          >
            <div
              v-for="(item, index) in visualRefItems"
              :key="item.key"
              class="composer-ref-card"
              :class="{
                missing: item.missing,
                'is-first': refMode === 'first_last' && item.uploadIndex === 0,
                'is-last': refMode === 'first_last' && item.uploadIndex === 1,
                'is-dragging': refDragIndex === index,
                'is-drag-over': refDropIndex === index && refDragIndex !== index,
                'is-draggable': canDragRefStrip,
              }"
              :style="{ '--ref-index': index }"
              :draggable="canDragRefStrip"
              @dragstart="onRefDragStart(index, $event)"
              @dragend="onRefDragEnd"
              @dragover="onRefDragOver(index, $event)"
              @dragleave="onRefDragLeave(index)"
              @drop="onRefDrop(index, $event)"
            >
              <div
                class="composer-ref-card-thumb"
                role="button"
                tabindex="0"
                :class="{ 'is-disabled': !item.preview && item.missing }"
                :title="item.tagLabel"
                @click.stop="openVisualRefPreview(item)"
                @keydown.enter.prevent="openVisualRefPreview(item)"
                @keydown.space.prevent="openVisualRefPreview(item)"
              >
                <img v-if="item.preview" :src="item.preview" alt="" draggable="false" />
                <div v-else class="composer-ref-card-empty">缺图</div>
              </div>
              <button
                type="button"
                class="composer-ref-card-remove"
                title="移除"
                @click.stop="removeVisualRef(item)"
                @mousedown.stop
                @dragstart.stop
              >
                ×
              </button>
              <span v-if="item.certified" class="composer-ref-card-cert" title="方舟虚拟人像已认证，通道2提交时使用认证资产">已认证</span>
              <span v-if="item.path && !item.missing" class="composer-ref-card-index">{{ index + 1 }}</span>
              <span class="composer-ref-card-tag">{{ item.tagLabel }}</span>
            </div>
            <div
              v-for="item in pendingUploads"
              :key="item.id"
              class="composer-ref-card composer-ref-card-pending"
              aria-busy="true"
            >
              <div class="composer-ref-card-thumb composer-ref-card-thumb-pending">
                <img v-if="item.preview" :src="item.preview" alt="" class="composer-ref-pending-preview" />
                <span class="composer-ref-upload-spinner" aria-hidden="true" />
              </div>
              <span class="composer-ref-card-tag">上传中</span>
            </div>
            <div
              v-for="item in refStripVideoItems"
              :key="item.key"
              class="composer-ref-card is-video-ref"
            >
              <div
                class="composer-ref-card-thumb"
                role="button"
                tabindex="0"
                title="点击播放"
                @click.stop="openVideoPreview(item.videoRef || item)"
                @keydown.enter.prevent="openVideoPreview(item.videoRef || item)"
                @keydown.space.prevent="openVideoPreview(item.videoRef || item)"
              >
                <div class="composer-ref-card-media-placeholder is-video">
                  <span class="composer-ref-card-media-icon" aria-hidden="true">▶</span>
                </div>
              </div>
              <button
                type="button"
                class="composer-ref-card-remove"
                title="移除"
                @click.stop="removeVideoRef(item.videoIndex - 1)"
                @mousedown.stop
              >
                ×
              </button>
              <span class="composer-ref-card-type-badge is-video" aria-hidden="true">视频</span>
              <span class="composer-ref-card-index is-video" :title="`@视频${item.videoIndex}`">{{ item.videoIndex }}</span>
              <span class="composer-ref-card-tag">{{ item.tagLabel }}</span>
            </div>
            <div
              v-for="n in pendingVideoUploads"
              :key="`pending-video-${n}`"
              class="composer-ref-card composer-ref-card-pending is-video-ref"
              aria-busy="true"
            >
              <div class="composer-ref-card-thumb composer-ref-card-thumb-pending">
                <div class="composer-ref-card-media-placeholder is-video">
                  <span class="composer-ref-upload-spinner" aria-hidden="true" />
                </div>
              </div>
              <span class="composer-ref-card-tag">视频上传中</span>
            </div>
            <div
              v-for="item in refStripAudioItems"
              :key="item.key"
              class="composer-ref-card is-audio-ref"
            >
              <div
                class="composer-ref-card-thumb"
                role="button"
                tabindex="0"
                title="点击播放"
                @click.stop="openAudioPreview(item.audioRef || item)"
                @keydown.enter.prevent="openAudioPreview(item.audioRef || item)"
                @keydown.space.prevent="openAudioPreview(item.audioRef || item)"
              >
                <div class="composer-ref-card-media-placeholder is-audio">
                  <span class="composer-ref-card-media-icon" aria-hidden="true">♪</span>
                </div>
              </div>
              <button
                type="button"
                class="composer-ref-card-remove"
                title="移除"
                @click.stop="unbindVoiceByIndex(item.audioIndex - 1)"
                @mousedown.stop
              >
                ×
              </button>
              <span class="composer-ref-card-type-badge is-audio" aria-hidden="true">音频</span>
              <span class="composer-ref-card-index is-audio" :title="`@音频${item.audioIndex}`">{{ item.audioIndex }}</span>
              <span class="composer-ref-card-tag">{{ item.tagLabel }}</span>
            </div>
            <label
              v-if="canAddRefContent"
              class="composer-ref-add-card"
              :title="videoRefUploadEnabled ? '上传参考图或视频' : '上传参考图'"
              @click.stop
            >
              <input
                type="file"
                :accept="refContentAccept"
                multiple
                hidden
                @change="onRefContentUpload"
              />
              <span class="composer-ref-add-icon">+</span>
              <span class="composer-ref-add-label">参考内容</span>
            </label>
          </div>
          <p v-if="refHintText" class="composer-ref-hint">{{ refHintText }}</p>

          <div
            class="composer-prompt-editor"
            :class="{ 'is-with-refs': showRefStrip }"
          >
            <div
              ref="promptEl"
              contenteditable="true"
              role="textbox"
              aria-multiline="true"
              spellcheck="true"
              class="composer-input composer-prompt-editable"
              :class="{ 'is-empty': !prompt.trim() }"
              :data-placeholder="mentionableRefItems.length ? '描述视频内容；输入 @ 可关联参考图/视频/音频…' : (dramaLinked ? '描述视频内容…' : '描述你想生成的视频画面、动作与镜头…')"
              @focus="onPromptFocus"
              @blur="onPromptBlur"
              @input="onPromptInput"
              @keydown="onPromptKeydown"
              @click="onPromptInput"
              @keyup="onPromptInput"
              @paste="onPromptPaste"
            />
          </div>
        </div>

        <Teleport to="body">
          <div
            v-if="mentionOpen && mentionOptions.length"
            class="composer-mention-menu composer-mention-menu-portal"
            :style="mentionMenuStyle"
          >
            <button
              v-for="option in mentionOptions"
              :key="option.key || option.path"
              type="button"
              class="composer-mention-item"
              @mousedown.prevent="pickMention(option)"
            >
              <img v-if="option.thumb" :src="gridUrl(option.thumb)" alt="" loading="lazy" decoding="async" />
              <div v-else class="composer-mention-thumb-empty">{{ option.sub.slice(0, 1) }}</div>
              <div class="composer-mention-copy">
                <span class="composer-mention-label">{{ mentionOptionTag(option) }}</span>
                <span class="dim">{{ option.label }} · {{ option.sub }}</span>
              </div>
            </button>
          </div>
        </Teleport>

        <div class="composer-toolbar">
          <div class="composer-options">
            <div v-if="trainingMode && trainingModels.length" class="composer-pills composer-pills-official">
              <span class="composer-option-label">模型</span>
              <button
                v-for="model in trainingModels"
                :key="model.id"
                type="button"
                class="composer-pill composer-pill-model"
                :class="{ active: fixedModel === model.id }"
                @click="selectOfficialModel(model.id)"
              >
                {{ toSeedanceDisplayLabel(model.label) }}
              </button>
            </div>

            <div v-if="jimengLikeMode && jimengLikeModels.length" class="composer-pills composer-pills-official">
              <span v-if="jimengMode && !xyqMode && !cozeMode && !funshionMode && !xingyuemengMode" class="composer-option-label">模型</span>
              <button
                v-for="model in jimengLikeModels"
                :key="model.id"
                type="button"
                class="composer-pill composer-pill-model"
                :class="{ active: fixedModel === model.id }"
                @click="selectOfficialModel(model.id)"
              >
                {{ (xyqMode || cozeMode || funshionMode || xingyuemengMode) ? model.label : toSeedanceDisplayLabel(model.label) }}
              </button>
            </div>

            <div v-if="grokMode && grokModels.length" class="composer-pills composer-pills-official">
              <span class="composer-option-label">Grok 模型</span>
              <button
                v-for="model in grokModels"
                :key="model.id"
                type="button"
                class="composer-pill composer-pill-model"
                :class="{ active: fixedModel === model.id }"
                @click="selectOfficialModel(model.id)"
              >
                {{ toSeedanceDisplayLabel(model.label) }}
              </button>
            </div>

            <div v-if="officialMode && officialModels.length > 1" class="composer-pills composer-pills-official">
              <span class="composer-option-label">官方模型</span>
              <button
                v-for="model in officialModels"
                :key="model.id"
                type="button"
                class="composer-pill composer-pill-model"
                :class="{ active: fixedModel === model.id }"
                @click="selectOfficialModel(model.id)"
              >
                {{ toSeedanceDisplayLabel(model.label) }}
              </button>
            </div>

            <div v-if="officialMode" class="composer-pills composer-pills-official">
              <span class="composer-option-label">分辨率</span>
              <button
                v-for="item in effectiveOfficialResolutionChoices"
                :key="item.id"
                type="button"
                class="composer-pill"
                :class="{ active: resolution === item.id }"
                :title="item.credit_cost_sample != null ? `约 ${item.credit_cost_sample} 积分` : ''"
                @click="resolution = item.id"
              >
                {{ item.label }}
              </button>
            </div>

            <div v-if="sparkHubLikeMode && sparkHubModels.length" class="composer-pills composer-pills-official">
              <span class="composer-option-label">模型</span>
              <button
                v-for="model in sparkHubModels"
                :key="model.id"
                type="button"
                class="composer-pill composer-pill-model"
                :class="{ active: fixedModel === model.id }"
                @click="selectOfficialModel(model.id)"
              >
                {{ publicVideoModelLabel(model.id, model.label) }}
              </button>
            </div>

            <div v-if="(funshionMode || xingyuemengMode || sparkHubLikeMode) && !hideResolution" class="composer-pills composer-pills-official">
              <span class="composer-option-label">清晰度</span>
              <button
                v-for="item in webChannelResolutionChoices"
                :key="item.id"
                type="button"
                class="composer-pill"
                :class="{ active: resolution === item.id }"
                @click="setWebChannelResolution(item.id)"
              >
                {{ item.label }}
              </button>
            </div>

            <div v-if="isJimengSeedance25" class="composer-pills composer-pills-official">
              <span class="composer-option-label">分辨率</span>
              <button
                v-for="item in jimengResolutionChoices"
                :key="item.id"
                type="button"
                class="composer-pill"
                :class="{ active: resolution === item.id }"
                @click="resolution = item.id"
              >
                {{ item.label }}
              </button>
            </div>

            <div v-if="!officialMode && chengmengModels.length && !hideChengmengModelSelect" class="composer-pills composer-pills-official">
              <span class="composer-option-label">模型</span>
              <button
                v-for="model in chengmengModels"
                :key="model.id"
                type="button"
                class="composer-pill composer-pill-model"
                :class="{ active: fixedModel === model.id }"
                @click="selectOfficialModel(model.id)"
              >
                {{ toSeedanceDisplayLabel(model.label) }}
              </button>
            </div>

            <label class="composer-option">
              <span class="composer-option-label">项目</span>
              <select
                v-if="dramas.length"
                v-model="dramaId"
                class="composer-select"
                @change="onDramaChange"
              >
                <option v-if="!requireEpisode" value="">不关联项目</option>
                <option v-for="d in dramas" :key="d.id" :value="String(d.id)">
                  {{ d.title }}{{ d.is_shared_project ? '（共享）' : '' }}
                </option>
              </select>
              <StudioQuickCreateDrama
                v-else
                compact
                button-label="创建项目"
                @created="onQuickDramaCreated"
              />
            </label>

            <label v-if="dramaId" class="composer-option composer-option-episode">
              <span class="composer-option-label">集数</span>
              <StudioEpisodePicker
                :episodes="dramaEpisodes"
                :episode-number="episodeNumber"
                :disabled="episodesLoading"
                placeholder="选集"
                @change="onEpisodePick"
              />
            </label>

            <div v-if="showRefModeToggle && !grokMode && !jimengLikeMode && !trainingMode" class="composer-pills">
              <button
                type="button"
                class="composer-pill"
                :class="{ active: refMode === 'reference' }"
                @click="refMode = 'reference'"
              >
                参考图
              </button>
              <button
                type="button"
                class="composer-pill"
                :class="{ active: refMode === 'first_last' }"
                @click="refMode = 'first_last'"
              >
                首尾帧
              </button>
            </div>

            <div class="composer-pills">
              <button
                v-for="ratio in effectiveAspectRatios"
                :key="ratio"
                type="button"
                class="composer-pill"
                :class="{ active: aspectRatio === ratio }"
                @click="aspectRatio = ratio"
              >
                {{ ratio }}
              </button>
            </div>

            <div v-if="(grokMode && grokDurationRangeEnabled) || (jimengLikeMode && jimengDurationRangeEnabled) || (trainingMode && trainingDurationRangeEnabled)" class="composer-duration-range">
              <select
                class="composer-select composer-duration-select"
                :value="duration"
                @change="onDurationSelect"
              >
                <option v-for="sec in durationSelectOptions" :key="sec" :value="sec">
                  {{ sec }}s
                </option>
              </select>
            </div>
            <div v-else-if="durationRangeEnabled" class="composer-duration-range">
              <select
                class="composer-select composer-duration-select"
                :value="duration"
                @change="onDurationSelect"
              >
                <option v-for="sec in durationSelectOptions" :key="sec" :value="sec">
                  {{ sec }}s
                </option>
              </select>
            </div>
            <div v-else class="composer-pills">
              <button
                v-for="sec in durations"
                :key="sec"
                type="button"
                class="composer-pill"
                :class="{ active: duration === sec }"
                @click="duration = sec"
              >
                {{ sec }}s
              </button>
            </div>

            <label v-if="!showRefStrip" class="composer-upload-btn">
              <input type="file" accept="image/*" multiple hidden @change="onUpload" />
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/>
              </svg>
              上传图片
            </label>

            <label
              v-if="!showRefStrip && videoRefUploadEnabled && uploadedVideoRefs.length < maxVideoRefs"
              class="composer-upload-btn"
            >
              <input
                type="file"
                accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm,.m4v"
                hidden
                @change="onVideoUpload"
              />
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <polygon points="5 3 19 12 5 21 5 3"/>
              </svg>
              上传参考视频
            </label>

            <button type="button" class="composer-upload-btn" @click="openReferencePicker">
              参考图库
            </button>

            <button
              v-if="mentionableRefItems.length"
              type="button"
              class="composer-upload-btn"
              @click="openMentionMenu"
            >
              @ 关联
            </button>
          </div>

          <NuxtLink
            v-if="submitReplaceCta?.to && submitReplaceCta?.label"
            :to="submitReplaceCta.to"
            class="composer-submit composer-submit-cta"
          >
            <span>{{ submitReplaceCta.label }}</span>
            <span v-if="submitReplaceCta.sub" class="composer-submit-cost">{{ submitReplaceCta.sub }}</span>
          </NuxtLink>
          <button
            v-else
            type="button"
            class="composer-submit"
            :disabled="submitBusy || submitDisabled || !prompt.trim() || ((officialMode || grokMode || jimengLikeMode || trainingMode || aistarslabMode || aigcccMode || sparkHubLikeMode) && !fixedModel)"
            @click="submit"
          >
            <span>{{ submitBusy ? '生成中…' : composerSubmitLabel }}</span>
            <span v-if="creditHintParts && !submitBusy" class="composer-submit-cost">
              <s v-if="creditHintParts.list" class="composer-submit-cost-list">{{ creditHintParts.list }}</s>
              <span>{{ creditHintParts.text }}</span>
            </span>
          </button>
        </div>
      </div>
    </div>

    <ProjectEntityPickerModal
      :open="entityPickerOpen"
      :mode="entityPickerMode"
      :characters="projectChars"
      :scenes="projectScenes"
      :drama-props="projectProps"
      :selected-character-ids="binding.character_ids"
      :selected-scene-ids="getBindingSceneIds(binding)"
      :selected-prop-ids="binding.prop_ids"
      :selected-character-image-refs="binding.character_image_refs"
      :selected-scene-image-refs="binding.scene_image_refs"
      :selected-prop-image-refs="binding.prop_image_refs"
      @close="entityPickerOpen = false"
      @confirm="onEntityPickerConfirm"
    />

    <VoiceAssetPickerModal
      :open="voicePickerOpen"
      :voices="scopedVoiceAssets"
      :selected="binding.voice_refs"
      :max="maxVoiceRefs"
      :drama-id="dramaId"
      @close="voicePickerOpen = false"
      @confirm="onVoicePickerConfirm"
      @change="onVoiceAssetsChange"
    />

    <AssetPickerModal
      :key="referencePickerKey"
      :open="referencePickerOpen"
      type="reference"
      :extra-items="sessionReferenceAssets"
      title="从参考图库选择"
      @close="referencePickerOpen = false"
      @select="onReferencePicked"
    />

    <Teleport to="body">
      <div
        v-if="imagePreview.open && imagePreview.src"
        class="composer-image-preview"
        @click.self="closeImagePreview"
      >
        <div class="composer-image-preview-dialog card">
          <div class="composer-image-preview-head">
            <span class="composer-image-preview-title">{{ imagePreview.title || '图片预览' }}</span>
            <button type="button" class="btn btn-ghost btn-sm" @click="closeImagePreview">关闭</button>
          </div>
          <div class="composer-image-preview-body">
            <img :src="imagePreview.src" :alt="imagePreview.title || '图片预览'" />
          </div>
        </div>
      </div>
    </Teleport>

    <Teleport to="body">
      <div
        v-if="videoPreview.open && videoPreview.src"
        class="composer-image-preview"
        @click.self="closeVideoPreview"
      >
        <div class="composer-image-preview-dialog card composer-video-preview-dialog">
          <div class="composer-image-preview-head">
            <span class="composer-image-preview-title">{{ videoPreview.title || '视频预览' }}</span>
            <button type="button" class="btn btn-ghost btn-sm" @click="closeVideoPreview">关闭</button>
          </div>
          <div class="composer-image-preview-body composer-video-preview-body">
            <video
              :src="videoPreview.src"
              controls
              autoplay
              playsinline
              preload="metadata"
            />
          </div>
        </div>
      </div>
    </Teleport>

    <Teleport to="body">
      <div
        v-if="audioPreview.open && audioPreview.src"
        class="composer-image-preview"
        @click.self="closeAudioPreview"
      >
        <div class="composer-image-preview-dialog card composer-audio-preview-dialog">
          <div class="composer-image-preview-head">
            <span class="composer-image-preview-title">{{ audioPreview.title || '音频预览' }}</span>
            <button type="button" class="btn btn-ghost btn-sm" @click="closeAudioPreview">关闭</button>
          </div>
          <div class="composer-image-preview-body composer-audio-preview-body">
            <audio
              :src="audioPreview.src"
              controls
              autoplay
              preload="metadata"
            />
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<script setup>
import { computed, nextTick, onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import { toast } from 'vue-sonner'
import { dramaAPI, uploadAPI, assetAPI, videoAPI } from '~/composables/useApi'
import { mediaDisplayUrl, mediaGridUrl, normalizeMediaPath, prefetchMediaUrls, resolveStaticPathFromOssUrl } from '~/utils/media-url.js'
import {
  clearPromptRefHighlights,
  getEditableCaretOffset,
  readEditablePromptText,
  setEditableCaretOffset,
  syncPromptRefHighlights,
  writeEditablePromptText,
  pastePlainTextIntoEditable,
} from '~/utils/prompt-editable.js'
import { handlePasteImageUpload } from '~/utils/clipboard-image.js'
import { startReferenceImageUpload } from '~/utils/reference-image-upload.js'
import { isImageUploadFile, isVideoUploadFile, startReferenceVideoUpload } from '~/utils/reference-video-upload.js'
import {
  bindCharacter,
  bindScene,
  bindProp,
  applyRefStripOrderToBinding,
  appendMissingPromptVideoMentions,
  buildAudioMentionItems,
  buildMentionOptions,
  buildStudioContentRefs,
  buildStudioRefStripItems,
  buildVideoMentionItems,
  canUnlinkStudioRef,
  createStudioBindingState,
  ensureRefStripOrderKeys,
  formatPromptImageRefIssues,
  getBindingSceneIds,
  nextPromptImageIndex,
  replaceMentionWithAudioRef,
  replaceMentionWithImageLabel,
  replaceMentionWithVideoRef,
  restoreStudioBindingsFromVideoItem,
  restoreVoiceRefsFromVideoItem,
  sceneDisplayLabel,
  toggleCharacterBinding,
  unbindCharacter,
  unbindCharacterImage,
  unbindScene,
  unbindProp,
  validateStudioPrompt,
} from '~/utils/studio-video-refs.js'
import { mergeCharacterImageRefs } from '~/utils/character-image-variants.js'
import { parseVoiceRefs, MAX_VOICE_REFS, isSystemVoiceAsset, voiceVisibleForDrama } from '~/utils/voice-refs.js'
import { formatRefLimitsHint, JIMENG_REF_LIMITS, TRAINING_REF_LIMITS, CHENGMENT_REF_LIMITS } from '~/constants/video-channels.js'
import {
  clearStudioVideoDraft,
  loadStudioVideoDraft,
  saveStudioVideoDraft,
} from '~/utils/studio-video-draft.js'
import {
  pickEpisodeForDrama,
  resolveStudioEpisodeNumber,
  setLastStudioEpisodeNumber,
} from '~/utils/studio-episode-preference.js'
import VoiceAssetPickerModal from '~/components/VoiceAssetPickerModal.vue'
import { publicVideoModelLabel, toSeedanceDisplayLabel } from '~/utils/seedance-display.js'
import { validateSeedanceReferenceImageDimensions } from '~/utils/seedance-ref-image.js'

const props = defineProps({
  generating: { type: Boolean, default: false },
  submitDisabled: { type: Boolean, default: false },
  submitDisabledMessage: { type: String, default: '' },
  dramas: { type: Array, default: () => [] },
  defaultDramaId: { type: String, default: '' },
  /** 官方 Seedance 页：走火山方舟 API */
  officialMode: { type: Boolean, default: false },
  /** Grok 视频页：走 GeekNow Grok API */
  grokMode: { type: Boolean, default: false },
  /** 即梦视频页：走 jimeng.jianying.com Cookie API */
  jimengMode: { type: Boolean, default: false },
  /** 小云雀视频页：xyq.jianying.com Access Key API */
  xyqMode: { type: Boolean, default: false },
  /** 扣子网页通道：Cookie / PAT → Coze Ark Seedance */
  cozeMode: { type: Boolean, default: false },
  funshionMode: { type: Boolean, default: false },
  /** 星月梦视频页：xingyuemeng.com Bearer Token API */
  xingyuemengMode: { type: Boolean, default: false },
  /** 豆包培训页：走 doubao.com Cookie API（通道5） */
  trainingMode: { type: Boolean, default: false },
  /** AIStartLab 视频页：走 OpenAPI Seedance 2.0 */
  aistarslabMode: { type: Boolean, default: false },
  aigcccMode: { type: Boolean, default: false },
  sparkHubMode: { type: Boolean, default: false },
  blobdrawMode: { type: Boolean, default: false },
  /** 通道10 档位列表（页面注入，用于工具栏 pill 选择） */
  sparkHubModels: { type: Array, default: () => [] },
  /** 官方页可选模型列表 */
  officialModels: { type: Array, default: () => [] },
  /** 通道2 分辨率选项（固定 480p / 720p） */
  officialResolutionChoices: { type: Array, default: () => [] },
  /** S通道8 清晰度选项（默认 720p） */
  funshionResolutions: { type: Array, default: () => ['480p', '720p', '1080p'] },
  funshionDefaultResolution: { type: String, default: '480p' },
  /** S通道9 清晰度选项（默认 720p） */
  xingyuemengResolutions: { type: Array, default: () => ['480p', '720p'] },
  xingyuemengDefaultResolution: { type: String, default: '720p' },
  /** 通道10 清晰度选项（2.0/2.5 含 1080p 独立计价） */
  sparkHubResolutions: { type: Array, default: () => ['480p', '720p', '1080p'] },
  sparkHubDefaultResolution: { type: String, default: '720p' },
  /** 特价通道：不展示清晰度，提交时固定 480p */
  hideResolution: { type: Boolean, default: false },
  /** 页面级默认分辨率（如公开新用户强制 720p） */
  preferredResolution: { type: String, default: '' },
  /** Grok 页可选模型列表 */
  grokModels: { type: Array, default: () => [] },
  /** 即梦页可选模型列表 */
  jimengModels: { type: Array, default: () => [] },
  /** 小云雀页可选模型列表 */
  xyqModels: { type: Array, default: () => [] },
  /** 扣子页可选模型列表 */
  cozeModels: { type: Array, default: () => [] },
  /** S通道8 橙星页可选模型列表 */
  funshionModels: { type: Array, default: () => [] },
  /** S通道9 星月梦页可选模型列表 */
  xingyuemengModels: { type: Array, default: () => [] },
  /** 培训页可选模型列表 */
  trainingModels: { type: Array, default: () => [] },
  /** 橙盟视频页可选模型列表 */
  chengmengModels: { type: Array, default: () => [] },
  /** 线路选择已移到页面顶部时隐藏输入框内模型 pill */
  hideChengmengModelSelect: { type: Boolean, default: false },
  /** AIStartLab 页可选模型列表 */
  aistarslabModels: { type: Array, default: () => [] },
  /** 覆盖参考素材上限（如通道3按线路动态限制 { images, videos, audios }） */
  refLimitsOverride: { type: Object, default: null },
  /** 固定官方 Seedance 配置 ID（视频生成官页面） */
  fixedConfigId: { type: [Number, null], default: null },
  /** 固定 Seedance 模型 ID */
  fixedModel: { type: String, default: '' },
  /** 有参考图时强制 adaptive 比例（官方 Seedance 2.0） */
  forceAdaptiveAspect: { type: Boolean, default: false },
  /** 生成按钮旁展示的积分提示 */
  creditCostHint: { type: String, default: '' },
  /** 覆盖按钮积分文案（如非会员引流：「会员最低 0.09 元/s」） */
  creditHintOverride: { type: String, default: '' },
  /** 替换提交按钮为跳转 CTA（如非会员去开通）{ label, to, sub? } */
  submitReplaceCta: { type: Object, default: null },
  /** 按秒计费单价（官方 Seedance 页） */
  creditCostPerSecond: { type: Number, default: null },
  /** 按秒计费划线标价（如通道4 Fast 促销前） */
  creditCostPerSecondList: { type: Number, default: null },
  /** 按秒计费单笔最低积分（通道4 VIP 短时长） */
  creditCostMin: { type: Number, default: null },
  /** 按次计费单价（Grok 视频页） */
  creditCostFlat: { type: Number, default: null },
  /** 按次计费划线标价（用户通道折扣前） */
  creditCostFlatList: { type: Number, default: null },
  /** 含参考视频时的积分倍率（如 1.5） */
  referenceVideoMultiplier: { type: Number, default: null },
  /** 可选时长下限（秒），官方页默认 4 */
  durationMin: { type: Number, default: null },
  /** 可选时长上限（秒），官方页默认 15 */
  durationMax: { type: Number, default: null },
  /** 离散可选秒数（如通道11：5/10/15/30） */
  durationOptions: { type: Array, default: null },
  /** 记住当前账号上次选择的项目 */
  rememberDramaId: { type: Boolean, default: true },
  /** localStorage 作用域键（区分视频/官方等页面） */
  dramaPreferenceScope: { type: String, default: 'video' },
  /** 刷新后恢复底部输入框草稿（提示词、参考图、选项等） */
  persistDraft: { type: Boolean, default: true },
  /** 是否显示参考图/首尾帧切换（橙盟通道不支持首尾帧） */
  showRefModeToggle: { type: Boolean, default: true },
  /** 是否显示音色选择（Grok / 培训通道不支持音色） */
  showVoicePicker: { type: Boolean, default: true },
  /** 左右分栏页：输入区占满左侧，提示词区域加高 */
  sidebarLayout: { type: Boolean, default: false },
  /** 覆盖生成按钮文案（如「通道4新」） */
  channelSubmitLabel: { type: String, default: '' },
  /** 关联项目后必须选集（通道5/8） */
  requireEpisode: { type: Boolean, default: false },
})

const emit = defineEmits(['generate', 'update:fixedModel', 'drama-created'])

const voicePickerEnabled = computed(() => props.showVoicePicker && !props.grokMode && !props.trainingMode)

const jimengLikeMode = computed(() => props.jimengMode || props.xyqMode || props.cozeMode || props.funshionMode || props.xingyuemengMode)
const sparkHubLikeMode = computed(() => props.sparkHubMode || props.blobdrawMode)
const composerSubmitLabel = computed(() => {
  if (props.channelSubmitLabel) return props.channelSubmitLabel
  if (props.trainingMode) return '培训'
  if (props.xingyuemengMode) return '通道9'
  if (props.funshionMode) return '通道8'
  if (props.cozeMode) return 'S通道7'
  if (props.xyqMode) return '通道5'
  if (props.jimengMode) return '通道4'
  if (props.grokMode) return 'Grok 生成'
  if (props.aigcccMode) return 'S通道6'
  if (props.blobdrawMode) return '通道11'
  if (props.sparkHubMode) return '通道10'
  if (props.aistarslabMode) return '生成视频'
  if (props.officialMode) return '官方生成'
  return '生成视频'
})
const jimengLikeModels = computed(() => {
  if (props.xingyuemengMode) return props.xingyuemengModels
  if (props.funshionMode) return props.funshionModels
  if (props.cozeMode) return props.cozeModels
  if (props.xyqMode) return props.xyqModels
  return props.jimengModels
})
const xyqRefLimits = { images: 9, audios: 3, videos: 3 }
const activeOverrideRefLimits = computed(() => {
  const override = props.refLimitsOverride
  if (!override || typeof override !== 'object') return null
  const maxTotalRaw = override.max_total ?? override.maxTotal
  const images = Number(override.images)
  const audios = Number(override.audios)
  const videos = Number(override.videos)
  if (![images, audios, videos].some(n => Number.isFinite(n) && n >= 0)) return null
  return {
    images: Number.isFinite(images) && images >= 0 ? images : xyqRefLimits.images,
    audios: Number.isFinite(audios) && audios >= 0 ? audios : xyqRefLimits.audios,
    videos: Number.isFinite(videos) && videos >= 0 ? videos : xyqRefLimits.videos,
    max_total: Number.isFinite(Number(maxTotalRaw)) ? Number(maxTotalRaw) : null,
  }
})
const activeJimengLikeRefLimits = computed(() => {
  const override = props.refLimitsOverride
  if (override && Number.isFinite(Number(override.images))) {
    const maxTotalRaw = override.max_total ?? override.maxTotal
    return {
      images: Number(override.images),
      audios: Number.isFinite(Number(override.audios)) ? Number(override.audios) : xyqRefLimits.audios,
      videos: Number.isFinite(Number(override.videos)) ? Number(override.videos) : xyqRefLimits.videos,
      max_total: Number.isFinite(Number(maxTotalRaw)) ? Number(maxTotalRaw) : null,
    }
  }
  if (props.xyqMode || props.cozeMode || props.funshionMode || props.xingyuemengMode) return xyqRefLimits
  return JIMENG_REF_LIMITS
})

const maxImages = computed(() => {
  const overrideLimits = activeOverrideRefLimits.value
  if (overrideLimits && (props.officialMode || props.aistarslabMode || props.aigcccMode || sparkHubLikeMode.value)) {
    return overrideLimits.images
  }
  const override = Number(props.refLimitsOverride?.images)
  if (Number.isFinite(override) && override >= 0) return override
  if (props.grokMode) return 6
  if (props.trainingMode) return TRAINING_REF_LIMITS.images
  if (jimengLikeMode.value) return activeJimengLikeRefLimits.value.images
  if (isChengmengStudio.value) return CHENGMENT_REF_LIMITS.images
  return 9
})
const jimengRefHint = computed(() => {
  if (!jimengLikeMode.value) return ''
  const limits = activeJimengLikeRefLimits.value
  const base = `参考上限：最多 ${limits.images} 图 ${limits.audios} 音 ${limits.videos} 视频`
  return limits.max_total != null ? `${base}（合计≤${limits.max_total}）` : base
})
const officialRefHint = computed(() => {
  if (!props.officialMode) return ''
  const limits = activeOverrideRefLimits.value
  if (!limits) return ''
  const base = `参考上限：最多 ${limits.images} 图 ${limits.audios} 音 ${limits.videos} 视频`
  return limits.max_total != null ? `${base}（合计≤${limits.max_total}）` : base
})
const trainingRefHint = computed(() => (
  props.trainingMode
    ? `培训通道：可选 ${TRAINING_REF_LIMITS.images} 张参考图，生成后自动叠加培训标识`
    : ''
))
const refHintText = computed(() => {
  if (jimengLikeMode.value) return jimengRefHint.value
  if (props.officialMode) return officialRefHint.value
  if (props.trainingMode) return trainingRefHint.value
  return ''
})
const MAX_VIDEO_REFS = 3
const isChengmengStudio = computed(() =>
  props.chengmengModels.length > 0
  && !props.officialMode
  && !props.grokMode
  && !jimengLikeMode.value
  && !props.trainingMode
  && !props.aistarslabMode
  && !props.aigcccMode
  && !sparkHubLikeMode.value,
)
const videoRefUploadEnabled = computed(() =>
  props.officialMode
  || props.aistarslabMode
  || props.aigcccMode
  || sparkHubLikeMode.value
  || isChengmengStudio.value
  || jimengLikeMode.value,
)
const videoRefLabelKind = computed(() => (isChengmengStudio.value ? 'material' : 'video'))
const maxVideoRefs = computed(() => {
  if (!videoRefUploadEnabled.value) return 0
  const overrideLimits = activeOverrideRefLimits.value
  if (overrideLimits && (props.officialMode || props.aistarslabMode || props.aigcccMode || sparkHubLikeMode.value)) {
    return overrideLimits.videos
  }
  const override = Number(props.refLimitsOverride?.videos)
  if (Number.isFinite(override) && override >= 0) return override
  if (jimengLikeMode.value) return activeJimengLikeRefLimits.value.videos
  return MAX_VIDEO_REFS
})
const maxVoiceRefs = computed(() => {
  const overrideLimits = activeOverrideRefLimits.value
  if (overrideLimits && (props.officialMode || props.aistarslabMode || props.aigcccMode || sparkHubLikeMode.value)) {
    return overrideLimits.audios
  }
  const override = Number(props.refLimitsOverride?.audios)
  if (Number.isFinite(override) && override >= 0) return override
  if (jimengLikeMode.value) return activeJimengLikeRefLimits.value.audios
  return MAX_VOICE_REFS
})
const refContentAccept = computed(() => (
  videoRefUploadEnabled.value
    ? 'image/*,video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm,.m4v'
    : 'image/*'
))
const defaultAspectRatios = ['9:16', '16:9']
const grokAspectRatios = ['2:3', '3:2', '1:1']
const jimengAspectRatios = ['16:9', '9:16']
const cozeAspectRatios = ['16:9', '9:16', '1:1']
const trainingAspectRatios = ['9:16', '16:9']
const trainingDurations = [5, 10]
const durations = [10, 15]

const prompt = ref('')
const composerSubmitting = ref(false)
const submitBusy = computed(() => props.generating || composerSubmitting.value)
const uploadedRefs = ref([])
const pendingUploads = ref([])
const pendingVideoUploads = ref(0)
const uploadedVideoRefs = ref([])
const binding = reactive(createStudioBindingState())
const projectChars = ref([])
const projectScenes = ref([])
const projectProps = ref([])
const voiceAssets = ref([])
const voicePickerOpen = ref(false)
const refMode = ref('reference')

watch(
  () => props.showRefModeToggle,
  (enabled) => {
    if (!enabled) refMode.value = 'reference'
  },
  { immediate: true },
)
const aspectRatio = ref('9:16')
const duration = ref(15)
const resolution = ref(props.hideResolution ? '480p' : (String(props.preferredResolution || '').trim() || '480p'))

watch(
  () => props.hideResolution,
  (hidden) => {
    if (hidden) resolution.value = '480p'
  },
  { immediate: true },
)

const webChannelResolutionChoices = computed(() => {
  const sourceList = sparkHubLikeMode.value
    ? props.sparkHubResolutions
    : props.xingyuemengMode
      ? props.xingyuemengResolutions
      : props.funshionResolutions
  const list = Array.isArray(sourceList) && sourceList.length
    ? sourceList
    : (props.blobdrawMode
      ? ['480p']
      : (sparkHubLikeMode.value
        ? ['720p']
        : ((props.xingyuemengMode || sparkHubLikeMode.value) ? ['480p', '720p'] : ['480p', '720p'])))
  const normalized = [...new Set(list.map(id => String(id)))]
  if (props.hideResolution) {
    return [{ id: '480p', label: '480p' }]
  }
  const explicitList = Array.isArray(sourceList) && sourceList.length > 0
  if (!props.blobdrawMode && !explicitList && normalized.length < 2) {
    for (const id of ['480p', '720p']) {
      if (!normalized.includes(id)) normalized.push(id)
    }
  }
  return normalized.map(id => ({ id, label: id }))
})

function setWebChannelResolution(id) {
  const next = String(id || '').trim()
  if (!next) return
  resolution.value = next
}

const effectiveAspectRatios = computed(() => {
  if (props.grokMode) return grokAspectRatios
  if (props.trainingMode) return trainingAspectRatios
  if (props.cozeMode) return cozeAspectRatios
  if (props.funshionMode || props.xingyuemengMode) return cozeAspectRatios
  if (jimengLikeMode.value) return jimengAspectRatios
  if (props.sparkHubMode || props.blobdrawMode) {
    const models = Array.isArray(props.sparkHubModels) ? props.sparkHubModels : []
    const model = models.find(item => item.id === props.fixedModel) || models[0]
    const fromModel = model?.aspect_ratios
    if (Array.isArray(fromModel) && fromModel.length) return fromModel.map(item => String(item))
  }
  return defaultAspectRatios
})

const selectedGrokModel = computed(() => {
  if (!props.grokMode || !props.fixedModel) return null
  return props.grokModels.find(item => item.id === props.fixedModel) || null
})

const selectedJimengModel = computed(() => {
  if (!jimengLikeMode.value || !props.fixedModel) return null
  return jimengLikeModels.value.find(item => item.id === props.fixedModel) || null
})

const selectedSparkHubModelMeta = computed(() => {
  if (!sparkHubLikeMode.value || !props.fixedModel) return null
  return props.sparkHubModels.find(item => item.id === props.fixedModel) || props.sparkHubModels[0] || null
})

const isJimengSeedance25 = computed(() => {
  return props.jimengMode && String(props.fixedModel || '').includes('seedance-2.5')
})

const jimengResolutionChoices = computed(() => {
  const fromModel = selectedJimengModel.value?.resolutions
  const list = Array.isArray(fromModel) && fromModel.length ? fromModel : ['480p', '720p', '1080p']
  return list.map(id => ({ id: String(id), label: String(id) }))
})

const selectedTrainingModel = computed(() => {
  if (!props.trainingMode || !props.fixedModel) return null
  return props.trainingModels.find(item => item.id === props.fixedModel) || null
})

const selectedOfficialModel = computed(() => {
  if (!props.officialMode || !props.fixedModel) return null
  return props.officialModels.find(item => item.id === props.fixedModel) || null
})

/** 通道2 固定仅 480p / 720p，不依赖接口字段 */
const OFFICIAL_RESOLUTION_CHOICES = [
  { id: '480p', label: '480p' },
  { id: '720p', label: '720p' },
]

const officialResolutionOptions = computed(() => {
  if (!props.officialMode) return []
  return OFFICIAL_RESOLUTION_CHOICES.map(item => item.id)
})

const effectiveOfficialResolutionChoices = computed(() => {
  if (!props.officialMode) return []
  const matrix = selectedOfficialModel.value?.credit_costs
  return OFFICIAL_RESOLUTION_CHOICES.map((item) => {
    const sampleSec = Number(duration.value) || 5
    const sample = matrix?.[item.id]?.[sampleSec] ?? matrix?.[item.id]?.[String(sampleSec)]
    return {
      ...item,
      credit_cost_sample: sample != null && Number.isFinite(Number(sample)) ? Number(sample) : null,
    }
  })
})

watch(
  () => [props.officialMode, props.fixedModel, props.preferredResolution],
  () => {
    if (!props.officialMode) return
    const allowed = OFFICIAL_RESOLUTION_CHOICES.map(item => item.id)
    const preferred = String(props.preferredResolution || '').trim()
    if (preferred && allowed.includes(preferred)) {
      resolution.value = preferred
      return
    }
    if (!allowed.includes(resolution.value)) {
      resolution.value = '480p'
    }
  },
  { immediate: true },
)

watch(
  () => [
    props.funshionMode,
    props.xingyuemengMode,
    sparkHubLikeMode.value,
    props.funshionDefaultResolution,
    props.xingyuemengDefaultResolution,
    props.sparkHubDefaultResolution,
    props.funshionResolutions,
    props.xingyuemengResolutions,
    props.sparkHubResolutions,
  ],
  () => {
    if (!props.funshionMode && !props.xingyuemengMode && !sparkHubLikeMode.value) return
    if (props.hideResolution) {
      resolution.value = '480p'
      return
    }
    const allowed = webChannelResolutionChoices.value.map(item => item.id)
    const pagePreferred = String(props.preferredResolution || '').trim()
    const preferred = pagePreferred || String(
      sparkHubLikeMode.value
        ? (props.sparkHubDefaultResolution || '720p')
        : props.xingyuemengMode
          ? (props.xingyuemengDefaultResolution || '720p')
          : (props.funshionDefaultResolution || '480p'),
    )
    if (pagePreferred && allowed.includes(pagePreferred)) {
      resolution.value = pagePreferred
      return
    }
    if (allowed.includes(resolution.value)) return
    resolution.value = allowed.includes(preferred) ? preferred : (allowed[0] || preferred)
  },
  { immediate: true },
)

watch(
  () => [props.jimengMode, props.fixedModel],
  () => {
    if (!isJimengSeedance25.value) return
    const allowed = jimengResolutionChoices.value.map(item => item.id)
    const preferred = String(selectedJimengModel.value?.default_resolution || '720p')
    if (allowed.includes(resolution.value)) return
    resolution.value = allowed.includes(preferred) ? preferred : (allowed[0] || '720p')
  },
  { immediate: true },
)

watch(
  () => jimengLikeMode.value,
  (enabled) => {
    if (!enabled) return
    if (!jimengAspectRatios.includes(aspectRatio.value)) aspectRatio.value = '9:16'
    refMode.value = 'reference'
  },
  { immediate: true },
)

watch(
  () => props.trainingMode,
  (enabled) => {
    if (!enabled) return
    if (!trainingAspectRatios.includes(aspectRatio.value)) aspectRatio.value = '9:16'
    refMode.value = 'reference'
    if (!trainingDurations.includes(duration.value)) duration.value = 5
  },
  { immediate: true },
)

watch(
  () => props.grokMode,
  (enabled) => {
    if (!enabled) return
    if (!grokAspectRatios.includes(aspectRatio.value)) aspectRatio.value = '2:3'
    refMode.value = 'reference'
  },
  { immediate: true },
)

const effectiveDurationMin = computed(() => {
  if (props.trainingMode) {
    if (props.durationMin != null) return props.durationMin
    const model = selectedTrainingModel.value
    if (model?.duration_min != null) return Number(model.duration_min)
    return 5
  }
  if (jimengLikeMode.value) {
    if (props.durationMin != null) return props.durationMin
    const model = selectedJimengModel.value
    if (model?.duration_min != null) return Number(model.duration_min)
    return 5
  }
  if (props.grokMode) {
    const model = selectedGrokModel.value
    if (model?.duration_min != null) return Number(model.duration_min)
    return 4
  }
  if (props.durationMin != null) return props.durationMin
  if (props.officialMode) return 4
  return null
})

const effectiveDurationMax = computed(() => {
  if (props.trainingMode) {
    if (props.durationMax != null) return props.durationMax
    const model = selectedTrainingModel.value
    if (model?.duration_max != null) return Number(model.duration_max)
    return 10
  }
  if (jimengLikeMode.value) {
    if (props.durationMax != null) return props.durationMax
    const model = selectedJimengModel.value
    if (model?.duration_max != null) return Number(model.duration_max)
    return 10
  }
  if (props.grokMode) {
    const model = selectedGrokModel.value
    if (model?.duration_max != null) return Number(model.duration_max)
    return String(props.fixedModel || '').toLowerCase().endsWith('-pro') ? 10 : 15
  }
  if (props.durationMax != null) return props.durationMax
  if (props.officialMode) return 15
  return null
})

const durationRangeEnabled = computed(() => {
  const min = effectiveDurationMin.value
  const max = effectiveDurationMax.value
  return min != null && max != null && max >= min
})

const durationSelectOptions = computed(() => {
  if (props.trainingMode) return [...trainingDurations]
  const discrete = Array.isArray(props.durationOptions)
    ? props.durationOptions.map(n => Number(n)).filter(n => Number.isFinite(n) && n > 0)
    : []
  if (discrete.length) return [...new Set(discrete)].sort((a, b) => a - b)
  const min = effectiveDurationMin.value
  const max = effectiveDurationMax.value
  if (min == null || max == null || max < min) return []
  const options = []
  for (let sec = min; sec <= max; sec += 1) options.push(sec)
  return options
})

function clampDuration(value) {
  const min = effectiveDurationMin.value
  const max = effectiveDurationMax.value
  if (min != null && max != null && max >= min) {
    const parsed = Math.round(Number(value ?? max))
    if (!Number.isFinite(parsed)) return max
    return Math.min(max, Math.max(min, parsed))
  }
  return value
}

watch(
  () => [props.fixedModel, effectiveAspectRatios.value.join('|')],
  () => {
    if (!props.sparkHubMode && !props.blobdrawMode) return
    const allowed = effectiveAspectRatios.value
    if (!allowed.length || allowed.includes(aspectRatio.value)) return
    aspectRatio.value = allowed.includes('9:16') ? '9:16' : allowed[0]
  },
)

watch(
  () => [props.blobdrawMode, props.durationOptions, durationSelectOptions.value, props.fixedModel],
  () => {
    const discrete = Array.isArray(props.durationOptions) && props.durationOptions.length
    if (!props.blobdrawMode && !discrete) return
    const opts = durationSelectOptions.value
    if (!Array.isArray(opts) || !opts.length) return
    if (!opts.includes(duration.value)) {
      const def = Number(selectedSparkHubModelMeta.value?.duration_default)
      duration.value = opts.includes(def) ? def : opts[0]
    }
  },
  { immediate: true },
)

watch(
  () => [props.fixedModel, selectedJimengModel.value],
  () => {
    if (!jimengLikeMode.value) return
    const model = selectedJimengModel.value
    const defaultSec = Number(model?.duration_default) || 5
    duration.value = clampDuration(duration.value ?? defaultSec)
    if (!durationSelectOptions.value.includes(duration.value)) {
      duration.value = defaultSec
    }
  },
  { immediate: true },
)

watch(
  () => [props.fixedModel, selectedGrokModel.value],
  () => {
    if (!props.grokMode) return
    const model = selectedGrokModel.value
    const fallbackMax = String(props.fixedModel || '').toLowerCase().endsWith('-pro') ? 10 : 15
    const defaultSec = Number(model?.duration_default) || fallbackMax
    duration.value = clampDuration(duration.value ?? defaultSec)
    if (!durationSelectOptions.value.includes(duration.value)) {
      duration.value = defaultSec
    }
  },
  { immediate: true },
)

const grokDurationRangeEnabled = computed(() => props.grokMode && durationRangeEnabled.value)
const jimengDurationRangeEnabled = computed(() => jimengLikeMode.value && durationRangeEnabled.value)
const trainingDurationRangeEnabled = computed(() => props.trainingMode && durationRangeEnabled.value)

function onDurationSelect(event) {
  duration.value = clampDuration(event?.target?.value)
}

const displayCreditHint = computed(() => {
  const flat = props.creditCostFlat
  if (flat != null && Number.isFinite(Number(flat))) {
    if (Number(flat) === 0 && props.trainingMode) return '免费 · 不扣积分'
    let cost = Number(flat)
    const mult = Number(props.referenceVideoMultiplier)
    if (props.aistarslabMode && uploadedVideoRefs.value.length > 0 && Number.isFinite(mult) && mult > 1) {
      cost = Math.max(1, Math.round(cost * mult))
    }
    return `${cost} 积分/次`
  }
  if (props.officialMode) {
    const model = selectedOfficialModel.value
    const matrix = model?.credit_costs
    const res = String(resolution.value || '')
    const secs = Number(duration.value)
    const cost = matrix?.[res]?.[secs] ?? matrix?.[res]?.[String(secs)]
    if (cost != null && Number.isFinite(Number(cost))) {
      return `${Number(cost)} 积分（${secs}s · ${res}）`
    }
  }
  // 通道10 / 11 / 活动通道：优先矩阵一口价；Magi 按秒用秒价 × 时长
  if (sparkHubLikeMode.value) {
    const model = selectedSparkHubModelMeta.value
    if (model?.billing_unit === 'second') {
      const secs = Number(duration.value)
      const res = String(resolution.value || props.sparkHubDefaultResolution || '')
      const matrix = model?.credit_cost_matrix
      const matrixCost = matrix?.[res]?.[secs] ?? matrix?.[res]?.[String(secs)]
      if (matrixCost != null && Number.isFinite(Number(matrixCost)) && Number.isFinite(secs) && secs > 0) {
        const total = Number(matrixCost)
        const rate = Math.max(1, Math.round(total / secs))
        return `${total} 积分（${rate}×${secs}s）`
      }
      const perSecByRes = res === '480p' ? model?.credit_cost_480p
        : res === '720p' ? model?.credit_cost_720p
          : res === '768p' ? model?.credit_cost_768p
            : res === '1080p' ? model?.credit_cost_1080p
              : res === '2k' ? model?.credit_cost_2k
                : res === '4k' ? model?.credit_cost_4k
                  : null
      const perSec = Number(perSecByRes ?? model?.credit_cost_per_second)
      if (Number.isFinite(perSec) && perSec > 0 && Number.isFinite(secs) && secs > 0) {
        const total = Math.max(1, Math.round(perSec * secs))
        return `${total} 积分（${perSec}×${secs}s）`
      }
    }
    if (props.blobdrawMode) {
      const perSec = Number(model?.credit_cost_per_second)
      const secs = Number(duration.value)
      if (Number.isFinite(perSec) && perSec > 0 && Number.isFinite(secs) && secs > 0) {
        const total = Math.max(1, Math.round(perSec * secs))
        return `${total} 积分（${perSec}×${secs}s）`
      }
      // 分档分辨率一口价：优先矩阵（如 BO 480p=980 / 720p=1200）
      const matrix = model?.credit_cost_matrix
      const res = String(resolution.value || props.sparkHubDefaultResolution || '480p')
      const matrixCost = matrix?.[res]?.[secs] ?? matrix?.[res]?.[String(secs)]
      if (matrixCost != null && Number.isFinite(Number(matrixCost))) {
        return `${Number(matrixCost)} 积分/次`
      }
      const byRes = res === '1080p'
        ? model?.credit_cost_1080p
        : res === '720p'
          ? model?.credit_cost_720p
          : res === '768p'
            ? model?.credit_cost_768p
            : model?.credit_cost_480p
      if (byRes != null && Number.isFinite(Number(byRes))) {
        return `${Number(byRes)} 积分/次`
      }
      const flat = model?.credit_cost_flat ?? model?.credit_cost
      if (flat != null && Number.isFinite(Number(flat))) {
        return `${Number(flat)} 积分/次`
      }
    }
    const matrix = model?.credit_cost_matrix
    const res = String(resolution.value || props.sparkHubDefaultResolution || '720p')
    const secs = Number(duration.value)
    const cost = matrix?.[res]?.[secs] ?? matrix?.[res]?.[String(secs)]
    if (cost != null && Number.isFinite(Number(cost))) {
      const total = Number(cost)
      if (props.blobdrawMode || model?.billing_unit === 'flat') return `${total} 积分/条`
      if (Number.isFinite(secs) && secs > 0) {
        const rate = Math.max(1, Math.round(total / secs))
        return `${total} 积分（${rate}×${secs}s）`
      }
      return `${total} 积分`
    }
  }
  const perSecondBase = props.creditCostPerSecond
  let perSecond = perSecondBase
  if (isJimengSeedance25.value && selectedJimengModel.value?.credit_costs_by_resolution) {
    const res = String(resolution.value || '720p')
    const mapped = selectedJimengModel.value.credit_costs_by_resolution[res]
    if (mapped != null && Number.isFinite(Number(mapped))) {
      perSecond = Number(mapped)
    }
  }
  if (props.officialMode && effectiveOfficialResolutionChoices.value.length) {
    const choice = effectiveOfficialResolutionChoices.value.find(item => item.id === resolution.value)
    if (choice?.credit_cost_per_second != null && Number.isFinite(Number(choice.credit_cost_per_second))) {
      perSecond = Number(choice.credit_cost_per_second)
    } else if (selectedOfficialModel.value?.credit_cost_per_second != null) {
      perSecond = Number(selectedOfficialModel.value.credit_cost_per_second)
    }
  }
  if (perSecond != null && Number.isFinite(Number(perSecond))) {
    const rate = Number(perSecond)
    const secs = Number(duration.value)
    const mult = Number(props.referenceVideoMultiplier)
    const modelId = String(props.fixedModel || '')
    const seedance25RefDiscount = jimengLikeMode.value
      && modelId.includes('seedance-2.5')
      && uploadedVideoRefs.value.length > 0
      && Number.isFinite(mult)
      && mult > 0
      && mult < 1
    const jimengVipRefBump = jimengLikeMode.value
      && modelId.includes('seedance-2.0')
      && !modelId.includes('fast')
      && !modelId.includes('2.5')
      && uploadedVideoRefs.value.length > 0
      && Number.isFinite(mult)
      && mult > 1
    const aistarslabRefBump = props.aistarslabMode
      && uploadedVideoRefs.value.length > 0
      && Number.isFinite(mult)
      && mult > 1
    const refMult = seedance25RefDiscount || jimengVipRefBump || aistarslabRefBump ? mult : 1
    if (Number.isFinite(secs) && secs > 0) {
      const total = Math.max(1, Math.round(rate * secs * refMult))
      if (refMult !== 1) {
        const pct = Math.round(refMult * 100)
        if (refMult < 1) {
          return `${total} 积分（${rate}×${secs}s · 参考视频${pct}%）`
        }
        const withRefRate = Math.round(rate * refMult)
        return jimengVipRefBump
          ? `${total} 积分（${withRefRate}×${secs}s · 含参考视频）`
          : `${total} 积分（${rate}×${secs}s×${refMult}）`
      }
      return `${total} 积分（${rate}×${secs}s）`
    }
    return `${rate} 积分/秒`
  }
  if (props.xingyuemengMode || props.funshionMode) {
    const model = selectedJimengModel.value
    const matrix = model?.credit_costs
    const res = String(resolution.value || '')
    const secs = Number(duration.value)
    const cost = matrix?.[res]?.[secs] ?? matrix?.[res]?.[String(secs)]
    if (cost != null && Number.isFinite(Number(cost))) {
      return `${Number(cost)} 积分（${secs}s · ${res}）`
    }
  }
  return props.creditCostHint
})

/** 生成按钮积分展示：支持划线标价（如通道4 Fast / 用户通道折扣） */
const creditHintParts = computed(() => {
  const override = String(props.creditHintOverride || '').trim()
  if (override) return { list: null, text: override }

  const text = displayCreditHint.value
  if (!text) return null

  // 矩阵一口价划线：通道10 credit_cost_matrix_list / 通道2·8·9 credit_costs_list
  {
    const matrixModel = sparkHubLikeMode.value && !props.blobdrawMode
      ? selectedSparkHubModelMeta.value
      : (props.officialMode || props.xingyuemengMode || props.funshionMode)
        ? (props.officialMode ? selectedOfficialModel.value : selectedJimengModel.value)
        : null
    if (matrixModel) {
      const matrix = matrixModel.credit_cost_matrix || matrixModel.credit_costs
      const listMatrix = matrixModel.credit_cost_matrix_list || matrixModel.credit_costs_list
      const res = String(resolution.value || props.sparkHubDefaultResolution || '720p')
      const secs = Number(duration.value)
      const sale = matrix?.[res]?.[secs] ?? matrix?.[res]?.[String(secs)]
      const list = listMatrix?.[res]?.[secs] ?? listMatrix?.[res]?.[String(secs)]
      if (
        sale != null && list != null
        && Number.isFinite(Number(sale)) && Number.isFinite(Number(list))
        && Number(list) > Number(sale)
      ) {
        return { list: String(Math.round(Number(list))), text }
      }
    }
  }

  // 按次一口价：对比 creditCostFlatList（用户折扣写入）
  if (props.creditCostFlat != null && Number.isFinite(Number(props.creditCostFlat))) {
    const listFlat = Number(props.creditCostFlatList)
    const saleFlat = Number(props.creditCostFlat)
    if (Number.isFinite(listFlat) && listFlat > saleFlat) {
      return { list: String(Math.round(listFlat)), text }
    }
    return { list: null, text }
  }

  let listRate = Number(props.creditCostPerSecondList)
  let saleRate = Number(props.creditCostPerSecond)
  // Seedance 2.5：按当前清晰度取划线单价
  if (isJimengSeedance25.value && selectedJimengModel.value?.credit_costs_by_resolution) {
    const res = String(resolution.value || '720p')
    const saleMapped = selectedJimengModel.value.credit_costs_by_resolution[res]
    const listMapped = selectedJimengModel.value.credit_costs_by_resolution_list?.[res]
    if (saleMapped != null && Number.isFinite(Number(saleMapped))) saleRate = Number(saleMapped)
    if (listMapped != null && Number.isFinite(Number(listMapped))) listRate = Number(listMapped)
  }

  if (!(Number.isFinite(listRate) && listRate > 0 && Number.isFinite(saleRate) && listRate > saleRate)) {
    return { list: null, text }
  }
  const secs = Number(duration.value)
  if (Number.isFinite(secs) && secs > 0 && String(text).includes('积分（')) {
    const listTotal = Math.max(1, Math.round(listRate * secs))
    return { list: String(listTotal), text }
  }
  if (String(text).includes('积分/秒')) {
    return { list: String(Math.round(listRate)), text }
  }
  return { list: null, text }
})
const dramaId = ref('')
const dramaEpisodes = ref([])
const episodeNumber = ref(null)
const episodeId = ref(null)
const episodesLoading = ref(false)
let episodeLoadSeq = 0
let episodeLoadPromise = null
const promptEl = ref(null)
const promptWrapEl = ref(null)
const mentionOpen = ref(false)
const mentionQuery = ref('')
const mentionStart = ref(0)
const mentionMenuStyle = ref({})
const imagePreview = ref({ open: false, src: '', title: '' })
const videoPreview = ref({ open: false, src: '', title: '' })
const audioPreview = ref({ open: false, src: '', title: '' })
const entityPickerOpen = ref(false)
const entityPickerMode = ref('character')
const referencePickerOpen = ref(false)
const referencePickerKey = ref(0)
const sessionReferenceAssets = ref([])
const refStackExpanded = ref(false)
const refDragIndex = ref(-1)
const refDropIndex = ref(-1)
const promptFocused = ref(false)
const promptHovered = ref(false)
const draftReady = ref(false)
const composerRootEl = ref(null)
const scrollCompact = ref(false)
let persistDraftTimer = null
let feedScrollEl = null

const SCROLL_COMPACT_ON = 48
const SCROLL_COMPACT_OFF = 10

const dramaLinked = computed(() => !!dramaId.value)

const scrollCompactActive = computed(() =>
  !props.sidebarLayout
  && scrollCompact.value
  && !promptFocused.value
  && !promptHovered.value
  && !mentionOpen.value,
)

const isPromptComposerExpanded = computed(() => {
  if (props.sidebarLayout) return true
  return promptFocused.value || promptHovered.value || mentionOpen.value
})

const boundCharacters = computed(() =>
  projectChars.value.filter(char => (binding.character_ids || []).includes(char.id)),
)

const boundCharacterCount = computed(() => boundCharacters.value.length)

const boundScenes = computed(() => {
  const ids = getBindingSceneIds(binding)
  return projectScenes.value.filter(scene => ids.includes(scene.id))
})

const boundSceneCount = computed(() => boundScenes.value.length)

const boundProps = computed(() =>
  projectProps.value.filter(prop => (binding.prop_ids || []).includes(prop.id)),
)

const boundPropCount = computed(() => boundProps.value.length)

const boundVoices = computed(() => parseVoiceRefs(binding.voice_refs, maxVoiceRefs.value))

const boundVoiceCount = computed(() => boundVoices.value.length)

const visualRefItems = computed(() =>
  buildStudioRefStripItems(
    binding,
    projectChars.value,
    projectScenes.value,
    projectProps.value,
    uploadedRefs.value,
    gridUrl,
  ),
)

const refStripVideoItems = computed(() => {
  if (!videoRefUploadEnabled.value) return []
  return buildVideoMentionItems(uploadedVideoRefs.value, { labelKind: videoRefLabelKind.value }).map(item => ({
    ...item,
    tagLabel: item.label,
    videoRef: uploadedVideoRefs.value[item.videoIndex - 1],
  }))
})

const refStripAudioItems = computed(() => {
  if (!voicePickerEnabled.value) return []
  return buildAudioMentionItems(boundVoices.value).map(item => ({
    ...item,
    tagLabel: item.label,
    audioRef: boundVoices.value[item.audioIndex - 1],
  }))
})

/** 条带上已就绪的参考图张数（角色/场景/道具/上传合计），用于 30 图等上限 */
const stripImageCount = computed(() =>
  visualRefItems.value.filter(item => item.path && !item.missing).length,
)

const canAddRefImages = computed(() =>
  stripImageCount.value + pendingUploads.value.length < maxImages.value,
)

const canAddRefVideos = computed(() =>
  videoRefUploadEnabled.value
  && uploadedVideoRefs.value.length + pendingVideoUploads.value < maxVideoRefs.value,
)

const canAddRefContent = computed(() => canAddRefImages.value || canAddRefVideos.value)

const showRefStrip = computed(() =>
  dramaLinked.value
  || visualRefItems.value.length > 0
  || pendingUploads.value.length > 0
  || pendingVideoUploads.value > 0
  || refStripVideoItems.value.length > 0
  || refStripAudioItems.value.length > 0
  || (videoRefUploadEnabled.value && maxVideoRefs.value > 0),
)

const canDragRefStrip = computed(() => visualRefItems.value.length > 1)

/** 参考图较多时改为换行网格，避免单行叠放溢出 */
const REF_STRIP_GRID_THRESHOLD = 5

const refStripItemCount = computed(() =>
  visualRefItems.value.length
  + pendingUploads.value.length
  + refStripVideoItems.value.length
  + pendingVideoUploads.value
  + refStripAudioItems.value.length,
)

const refStripUseGrid = computed(() => {
  if (props.sidebarLayout) return true
  return refStripItemCount.value > REF_STRIP_GRID_THRESHOLD
})

/** 网格模式按行数撑开高度，超出上限时在条带内纵向滚动 */
const refStripStackStyle = computed(() => {
  const count = refStripItemCount.value
  const showAdd = canAddRefContent.value
  const slots = count + (showAdd ? 1 : 0)
  if (!refStripUseGrid.value) {
    if (count > 6) {
      return { overflowX: 'auto', paddingBottom: '6px', scrollbarWidth: 'thin' }
    }
    return undefined
  }
  const cardSize = props.sidebarLayout ? 52 : 58
  const gap = 8
  const cols = props.sidebarLayout ? 6 : 10
  const rows = Math.max(1, Math.ceil(slots / cols))
  const rowHeight = cardSize + gap
  const maxRows = props.sidebarLayout ? 5 : 4
  const visibleRows = Math.min(rows, maxRows)
  return {
    maxHeight: `${visibleRows * rowHeight + 16}px`,
  }
})

function onRefStackMouseEnter() {
  if (!refStripUseGrid.value) refStackExpanded.value = true
}

function onRefStackMouseLeave() {
  if (!refStripUseGrid.value) refStackExpanded.value = false
}

const mentionableRefItems = computed(() => {
  const images = visualRefItems.value.filter(item => item.path && !item.missing)
  const videos = videoRefUploadEnabled.value
    ? buildVideoMentionItems(uploadedVideoRefs.value, { labelKind: videoRefLabelKind.value })
    : []
  const audios = voicePickerEnabled.value
    ? buildAudioMentionItems(boundVoices.value)
    : []
  return [...images, ...videos, ...audios]
})

const mentionExtraItems = computed(() => {
  const videos = videoRefUploadEnabled.value
    ? buildVideoMentionItems(uploadedVideoRefs.value, { labelKind: videoRefLabelKind.value })
    : []
  const audios = voicePickerEnabled.value
    ? buildAudioMentionItems(boundVoices.value)
    : []
  return [...videos, ...audios]
})

const mentionOptions = computed(() => {
  const limits = jimengLikeMode.value
    ? activeJimengLikeRefLimits.value
    : (props.officialMode ? activeOverrideRefLimits.value : null)
  const typeSum = limits
    ? Number(limits.images || 0) + Number(limits.videos || 0) + Number(limits.audios || 0)
    : 0
  const mentionCap = (jimengLikeMode.value || (props.officialMode && limits))
    ? (limits.max_total ?? (typeSum > 0 ? typeSum : 50))
    : undefined
  return buildMentionOptions(
    visualRefItems.value.filter(item => item.path && !item.missing),
    mentionQuery.value,
    mentionExtraItems.value,
    mentionCap,
  )
})

function mentionOptionTag(option) {
  if (option?.audioIndex) return `@音频${option.audioIndex}`
  if (option?.videoIndex) return `@视频${option.videoIndex}`
  if (option?.imageIndex) return `@图片${option.imageIndex}`
  return `@${option?.label || ''}`
}

function updateMentionMenuPosition() {
  const el = promptWrapEl.value || promptEl.value
  if (!el) return
  const rect = el.getBoundingClientRect()
  const gap = 8
  const preferred = 280
  const spaceAbove = Math.max(0, rect.top - gap)
  const spaceBelow = Math.max(0, window.innerHeight - rect.bottom - gap)
  const placeAbove = spaceAbove >= 140 || spaceAbove >= spaceBelow
  const available = placeAbove ? spaceAbove : spaceBelow
  const maxH = Math.max(72, Math.min(preferred, available || preferred))
  const left = Math.max(12, Math.round(rect.left))
  const width = Math.max(220, Math.min(rect.width, window.innerWidth - left - 12))
  mentionMenuStyle.value = placeAbove
    ? {
        left: `${left}px`,
        width: `${width}px`,
        bottom: `${Math.round(window.innerHeight - rect.top + gap)}px`,
        top: 'auto',
        maxHeight: `${maxH}px`,
      }
    : {
        left: `${left}px`,
        width: `${width}px`,
        top: `${Math.round(rect.bottom + gap)}px`,
        bottom: 'auto',
        maxHeight: `${maxH}px`,
      }
}

let mentionMenuBound = false

function bindMentionMenuPosition() {
  updateMentionMenuPosition()
  if (mentionMenuBound) return
  mentionMenuBound = true
  window.addEventListener('scroll', updateMentionMenuPosition, true)
  window.addEventListener('resize', updateMentionMenuPosition)
}

function unbindMentionMenuPosition() {
  if (!mentionMenuBound) return
  mentionMenuBound = false
  window.removeEventListener('scroll', updateMentionMenuPosition, true)
  window.removeEventListener('resize', updateMentionMenuPosition)
}

function persistDramaPreference(id = dramaId.value) {
  if (!props.rememberDramaId) return
  setLastStudioDramaId(props.dramaPreferenceScope, id)
}

function collectDraftSnapshot() {
  return {
    dramaId: dramaId.value || '',
    episodeNumber: episodeNumber.value || null,
    episodeId: episodeId.value || null,
    prompt: prompt.value,
    aspectRatio: aspectRatio.value,
    duration: duration.value,
    resolution: resolution.value,
    refMode: refMode.value,
    fixedModel: props.fixedModel || '',
    binding: {
      character_ids: [...(binding.character_ids || [])],
      character_image_refs: { ...(binding.character_image_refs || {}) },
      scene_ids: [...(binding.scene_ids || [])],
      scene_id: binding.scene_id ?? null,
      scene_image_refs: { ...(binding.scene_image_refs || {}) },
      prop_ids: [...(binding.prop_ids || [])],
      prop_image_refs: { ...(binding.prop_image_refs || {}) },
      reference_images: [...(binding.reference_images || [])],
      voice_refs: [...(binding.voice_refs || [])],
      ref_strip_order: [...(binding.ref_strip_order || [])],
    },
    uploadedRefs: uploadedRefs.value.map(item => ({
      path: item.path,
      label: item.label || null,
      assetId: item.assetId || null,
    })),
    uploadedVideoRefs: uploadedVideoRefs.value.map(item => ({
      path: item.path,
      label: item.label || null,
    })),
  }
}

function schedulePersistDraft() {
  if (!props.persistDraft || !draftReady.value) return
  if (persistDraftTimer) clearTimeout(persistDraftTimer)
  persistDraftTimer = setTimeout(() => {
    saveStudioVideoDraft(props.dramaPreferenceScope, collectDraftSnapshot())
  }, 350)
}

async function restoreComposerDraft() {
  if (!props.persistDraft) return
  const draft = loadStudioVideoDraft(props.dramaPreferenceScope)
  if (!draft) return

  if (draft.dramaId) {
    applyComposerDramaId(String(draft.dramaId))
    if (dramaId.value) await loadProjectAssets(dramaId.value)
    if (dramaId.value) {
      await loadDramaEpisodes(dramaId.value)
      const draftEp = pickEpisodeForDrama(dramaEpisodes.value, {
        episodeId: draft.episodeId,
        episodeNumber: draft.episodeNumber,
      })
      if (draftEp) applyEpisodeNumber(draftEp.episode_number, draftEp.id)
    }
  }

  if (draft.aspectRatio) {
    aspectRatio.value = normalizeLoadedAspectRatio(draft.aspectRatio)
  }
  if (draft.duration != null) {
    duration.value = clampDuration(draft.duration)
  }
  const pagePreferredRes = String(props.preferredResolution || '').trim().toLowerCase()
  if (pagePreferredRes) {
    resolution.value = pagePreferredRes
  } else if (draft.resolution && !props.hideResolution) {
    const res = String(draft.resolution).trim().toLowerCase()
    if (res) resolution.value = res
  }
  if (draft.refMode && props.showRefModeToggle) {
    refMode.value = draft.refMode === 'first_last' ? 'first_last' : 'reference'
  }

  if (draft.binding && typeof draft.binding === 'object') {
    Object.assign(binding, createStudioBindingState(), draft.binding)
  }

  if (Array.isArray(draft.uploadedRefs)) {
    uploadedRefs.value = draft.uploadedRefs
      .map(item => {
        const path = normalizeMediaPath(item?.path)
        if (!path) return null
        return {
          path,
          preview: gridUrl(path),
          label: item.label || null,
          assetId: item.assetId || null,
          ossUrl: null,
        }
      })
      .filter(Boolean)
    syncUploadPaths()
  }

  if (Array.isArray(draft.uploadedVideoRefs)) {
    uploadedVideoRefs.value = draft.uploadedVideoRefs
      .map(item => {
        const path = normalizeMediaPath(item?.path)
        if (!path) return null
        return { path, label: item.label || null, ossUrl: null }
      })
      .filter(Boolean)
  }

  if (typeof draft.prompt === 'string') {
    prompt.value = draft.prompt
  }

  if (
    uploadedVideoRefs.value.length
    || uploadedRefs.value.length
    || (binding.voice_refs?.length > 0)
  ) {
    syncPromptMediaHeader()
  }

  if (draft.fixedModel && draft.fixedModel !== props.fixedModel) {
    const draftModel = String(draft.fixedModel)
    const allowedLists = [
      props.chengmengModels,
      props.officialModels,
      props.grokModels,
      props.jimengModels,
      props.xyqModels,
      props.cozeModels,
      props.funshionModels,
      props.xingyuemengModels,
      props.trainingModels,
      props.aistarslabModels,
      props.sparkHubModels,
    ].filter(list => Array.isArray(list) && list.length > 0)
    const allowed = allowedLists.length
      ? allowedLists.some(list => list.some(item => String(item?.id) === draftModel))
      : true
    // 有明确候选列表时才校验，避免把其它通道档位写进当前页
    if (allowed) {
      emit('update:fixedModel', draft.fixedModel)
    }
  }

  const paths = [
    ...uploadedRefs.value.map(item => item.path),
    ...uploadedVideoRefs.value.map(item => item.path),
  ]
  if (paths.length) prefetchMediaUrls(paths).catch(() => {})
}

function resetEpisodeState() {
  dramaEpisodes.value = []
  episodeNumber.value = null
  episodeId.value = null
}

function applyEpisodeNumber(num, id = null) {
  const ep = pickEpisodeForDrama(dramaEpisodes.value, { episodeId: id, episodeNumber: num })
  if (!ep) {
    episodeNumber.value = null
    episodeId.value = null
    return
  }
  const n = Number(ep.episode_number ?? ep.episodeNumber)
  episodeNumber.value = n
  episodeId.value = Number(ep.id)
  if (dramaId.value) {
    setLastStudioEpisodeNumber(props.dramaPreferenceScope, dramaId.value, n)
  }
}

function onEpisodePick({ episode_number, episode_id } = {}) {
  applyEpisodeNumber(episode_number, episode_id)
}

async function loadDramaEpisodes(dramaIdVal) {
  const id = Number(dramaIdVal)
  const seq = ++episodeLoadSeq
  if (!Number.isFinite(id) || id <= 0) {
    resetEpisodeState()
    return
  }
  episodesLoading.value = true
  const run = (async () => {
    try {
      const data = await dramaAPI.get(id, { workbench: true })
      if (seq !== episodeLoadSeq || Number(dramaId.value) !== id) return
      dramaEpisodes.value = (data?.episodes || [])
        .map(ep => ({
          id: ep.id,
          episode_number: Number(ep.episode_number ?? ep.episodeNumber),
          title: ep.title || '',
        }))
        .filter(ep => Number.isFinite(ep.episode_number) && ep.episode_number > 0 && ep.episode_number < 900)
        .sort((a, b) => a.episode_number - b.episode_number)
      const pick = resolveStudioEpisodeNumber({
        scope: props.dramaPreferenceScope,
        dramaId: String(id),
        episodes: dramaEpisodes.value,
        current: episodeNumber.value,
        fallback: null,
      })
      applyEpisodeNumber(pick)
    } catch {
      if (seq !== episodeLoadSeq) return
      resetEpisodeState()
      toast.error('加载分集失败')
    } finally {
      if (seq === episodeLoadSeq) episodesLoading.value = false
    }
  })()
  episodeLoadPromise = run
  await run
}

function applyComposerDramaId(nextId) {
  const normalized = String(nextId || '').trim()
  if (normalized === dramaId.value) {
    if (normalized) loadProjectAssets(normalized)
    if (normalized) void loadDramaEpisodes(normalized)
    return
  }
  if (!normalized) {
    dramaId.value = ''
    resetEpisodeState()
    resetBinding()
    mentionOpen.value = false
    projectChars.value = []
    projectScenes.value = []
    projectProps.value = []
    void loadVoiceAssets(null)
    return
  }
  dramaId.value = normalized
  resetEpisodeState()
  resetBinding()
  mentionOpen.value = false
  loadProjectAssets(normalized)
  void loadDramaEpisodes(normalized)
}

function syncComposerDramaFromProps() {
  const next = resolveStudioDramaId({
    scope: props.dramaPreferenceScope,
    defaultDramaId: props.defaultDramaId,
    dramas: props.dramas,
    remember: props.rememberDramaId,
  })
  applyComposerDramaId(next)
}

watch(
  () => [props.defaultDramaId, props.dramas, props.rememberDramaId, props.dramaPreferenceScope],
  () => {
    syncComposerDramaFromProps()
  },
  { immediate: true },
)

watch(
  () => binding.reference_images,
  (paths) => {
    const prevByPath = new Map(
      uploadedRefs.value.map(item => [normalizeMediaPath(item.path), item]),
    )
    uploadedRefs.value = (paths || []).map(path => {
      const normalized = normalizeMediaPath(path)
      const prev = prevByPath.get(normalized)
      return {
        path: normalized,
        preview: prev?.preview || gridUrl(normalized),
        ossUrl: prev?.ossUrl || null,
        label: prev?.label || null,
        assetId: prev?.assetId || null,
      }
    })
  },
  { deep: true },
)

function displayUrl(raw) {
  return mediaDisplayUrl(raw)
}

function gridUrl(raw) {
  return mediaGridUrl(raw)
}

function openVisualRefPreview(item) {
  const raw = item.ossUrl || item.path || item.ref?.url
  if (!raw || item.missing) return
  openImagePreview(raw, item.label || item.tagLabel || '参考图')
}

function removeVisualRef(item) {
  if (item.kind === 'linked' && item.ref) {
    unlinkRef(item.ref)
    return
  }
  if (item.kind === 'upload' && item.uploadIndex != null) {
    removeUpload(item.uploadIndex)
  }
}

function previewRefTitle(ref) {
  if (ref.imageIndex) return `图${ref.imageIndex} · ${ref.label}`
  return ref.label || '参考图'
}

function openImagePreview(raw, title = '') {
  const src = displayUrl(raw)
  if (!src) return
  closeVideoPreview()
  closeAudioPreview()
  imagePreview.value = { open: true, src, title }
}

function closeImagePreview() {
  imagePreview.value = { open: false, src: '', title: '' }
}

async function resolvePlaybackUrl(raw) {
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

async function openVideoPreview(video) {
  const raw = video?.ossUrl || video?.path || video?.url
  const src = await resolvePlaybackUrl(raw)
  if (!src) {
    toast.warning('暂无法播放该视频')
    return
  }
  closeImagePreview()
  closeAudioPreview()
  videoPreview.value = {
    open: true,
    src,
    title: video?.label || video?.name || '参考视频',
  }
}

function closeVideoPreview() {
  videoPreview.value = { open: false, src: '', title: '' }
}

async function openAudioPreview(audio) {
  const raw = audio?.path || audio?.url
  const src = await resolvePlaybackUrl(raw)
  if (!src) {
    toast.warning('暂无法播放该音频')
    return
  }
  closeImagePreview()
  closeVideoPreview()
  audioPreview.value = {
    open: true,
    src,
    title: audio?.name || audio?.label || '参考音频',
  }
}

function closeAudioPreview() {
  audioPreview.value = { open: false, src: '', title: '' }
}

function onPreviewKeydown(event) {
  if (event.key !== 'Escape') return
  if (imagePreview.value.open) closeImagePreview()
  if (videoPreview.value.open) closeVideoPreview()
  if (audioPreview.value.open) closeAudioPreview()
}

function syncScrollCompactFromFeed() {
  if (!feedScrollEl) return
  if (promptFocused.value || promptHovered.value || mentionOpen.value) {
    scrollCompact.value = false
    return
  }
  const top = feedScrollEl.scrollTop || 0
  if (!scrollCompact.value && top >= SCROLL_COMPACT_ON) {
    scrollCompact.value = true
  } else if (scrollCompact.value && top <= SCROLL_COMPACT_OFF) {
    scrollCompact.value = false
  }
}

function bindFeedScrollCollapse() {
  if (props.sidebarLayout) return
  const root = composerRootEl.value
  const page = root?.closest?.('.studio-page')
  const feed = page?.querySelector?.('.studio-feed')
  if (!feed || feed === feedScrollEl) return
  unbindFeedScrollCollapse()
  feedScrollEl = feed
  feedScrollEl.addEventListener('scroll', syncScrollCompactFromFeed, { passive: true })
  syncScrollCompactFromFeed()
}

function unbindFeedScrollCollapse() {
  if (!feedScrollEl) return
  feedScrollEl.removeEventListener('scroll', syncScrollCompactFromFeed)
  feedScrollEl = null
}

onMounted(async () => {
  window.addEventListener('keydown', onPreviewKeydown)
  await nextTick()
  bindFeedScrollCollapse()
  await restoreComposerDraft()
  draftReady.value = true
  await nextTick()
  syncPromptEditableFromModel()
})

onUnmounted(() => {
  window.removeEventListener('keydown', onPreviewKeydown)
  unbindFeedScrollCollapse()
  unbindMentionMenuPosition()
  if (persistDraftTimer) clearTimeout(persistDraftTimer)
  clearPromptRefHighlights()
})

watch([promptFocused, promptHovered, mentionOpen], () => {
  syncScrollCompactFromFeed()
})

watch(mentionOpen, (open) => {
  if (open) nextTick(bindMentionMenuPosition)
  else unbindMentionMenuPosition()
})

watch(
  () => composerRootEl.value,
  (el) => {
    if (!el || props.sidebarLayout) return
    nextTick(bindFeedScrollCollapse)
  },
  { flush: 'post' },
)

watch(
  () => [
    prompt.value,
    dramaId.value,
    aspectRatio.value,
    duration.value,
    resolution.value,
    refMode.value,
    props.fixedModel,
    binding.character_ids,
    binding.scene_ids,
    binding.prop_ids,
    binding.voice_refs,
    binding.ref_strip_order,
    binding.character_image_refs,
    binding.scene_image_refs,
    binding.prop_image_refs,
    uploadedRefs.value,
    uploadedVideoRefs.value,
  ],
  () => schedulePersistDraft(),
  { deep: true },
)

watch(
  () => props.persistDraft,
  (on) => {
    if (on && draftReady.value) schedulePersistDraft()
  },
)

function resetBinding() {
  Object.assign(binding, createStudioBindingState())
}

const scopedVoiceAssets = computed(() => {
  const parsed = Number(dramaId.value)
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return (voiceAssets.value || []).filter(row => isSystemVoiceAsset(row))
  }
  return (voiceAssets.value || []).filter(row => voiceVisibleForDrama(row, parsed))
})

function onVoiceAssetsChange(rows) {
  const parsed = Number(dramaId.value)
  const list = Array.isArray(rows) ? rows : []
  voiceAssets.value = Number.isFinite(parsed) && parsed > 0
    ? list.filter(row => voiceVisibleForDrama(row, parsed))
    : list.filter(row => isSystemVoiceAsset(row))
}

async function loadVoiceAssets(explicitId) {
  const parsed = Number(explicitId ?? dramaId.value)
  try {
    if (!Number.isFinite(parsed) || parsed <= 0) {
      // 未选项目时仍可选用平台共享音色
      const rows = await assetAPI.list({ type: 'voice' })
      const list = Array.isArray(rows) ? rows : []
      voiceAssets.value = list.filter(row => isSystemVoiceAsset(row))
      return
    }
    const rows = await assetAPI.list({ drama_id: parsed, type: 'voice' })
    const list = Array.isArray(rows) ? rows : []
    // 当前项目音色 + 系统共享音色（不串其他项目）
    voiceAssets.value = list.filter(row => voiceVisibleForDrama(row, parsed))
  } catch {
    voiceAssets.value = []
  }
}

async function loadProjectAssets(id) {
  const parsed = Number(id)
  if (!Number.isFinite(parsed) || parsed <= 0) {
    projectChars.value = []
    projectScenes.value = []
    projectProps.value = []
    voiceAssets.value = []
    resetBinding()
    return
  }
  // 先清空音色，避免角色/场景已刷新时仍展示上一项目的音色列表
  voiceAssets.value = []
  try {
    // 视频工作室只需角色/场景/道具，跳过删除评估与集摘要（大项目可省十余秒）
    const drama = await dramaAPI.get(parsed, { workbench: true })
    const sortByRecent = (a, b) => String(b?.updated_at || b?.updatedAt || '').localeCompare(String(a?.updated_at || a?.updatedAt || ''))
    projectChars.value = [...(drama?.characters || [])].sort(sortByRecent)
    projectScenes.value = [...(drama?.scenes || [])].sort(sortByRecent)
    projectProps.value = [...(drama?.props || [])].sort(sortByRecent)
    await loadVoiceAssets(parsed)
  } catch (err) {
    projectChars.value = []
    projectScenes.value = []
    projectProps.value = []
    voiceAssets.value = []
    toast.error(err?.message || '加载项目素材失败')
  }
}

function onDramaChange() {
  persistDramaPreference()
  resetBinding()
  mentionOpen.value = false
  resetEpisodeState()
  if (dramaId.value) {
    loadProjectAssets(dramaId.value)
    void loadDramaEpisodes(dramaId.value)
  } else {
    projectChars.value = []
    projectScenes.value = []
    projectProps.value = []
    void loadVoiceAssets(null)
  }
}

async function onQuickDramaCreated(drama) {
  emit('drama-created', drama)
  const id = String(drama?.id || '')
  if (!id) return
  applyComposerDramaId(id)
  persistDramaPreference(id)
  await loadDramaEpisodes(id)
  await loadProjectAssets(id)
}

async function openCharacterPicker() {
  if (!dramaId.value) {
    toast.warning('请先选择项目')
    return
  }
  await loadProjectAssets(dramaId.value)
  if (!projectChars.value.length) {
    toast.warning('该项目暂无角色')
    return
  }
  entityPickerMode.value = 'character'
  entityPickerOpen.value = true
}

async function openVoicePicker() {
  if (!dramaId.value) {
    toast.warning('请先选择项目')
    return
  }
  await loadVoiceAssets(dramaId.value)
  voicePickerOpen.value = true
}

function onVoicePickerConfirm(refs) {
  binding.voice_refs = (refs || []).slice(0, maxVoiceRefs.value)
  syncPromptMediaHeader()
}

function unbindVoiceByIndex(index) {
  const next = [...boundVoices.value]
  next.splice(index, 1)
  binding.voice_refs = next
  syncPromptMediaHeader()
}

async function openScenePicker() {
  if (!dramaId.value) {
    toast.warning('请先选择项目')
    return
  }
  await loadProjectAssets(dramaId.value)
  if (!projectScenes.value.length) {
    toast.warning('该项目暂无场景')
    return
  }
  entityPickerMode.value = 'scene'
  entityPickerOpen.value = true
}

async function openPropPicker() {
  if (!dramaId.value) {
    toast.warning('请先选择项目')
    return
  }
  await loadProjectAssets(dramaId.value)
  if (!projectProps.value.length) {
    toast.warning('该项目暂无道具')
    return
  }
  entityPickerMode.value = 'prop'
  entityPickerOpen.value = true
}

function ensureRefStripOrder() {
  const defaultItems = buildStudioRefStripItems(
    { ...binding, ref_strip_order: [] },
    projectChars.value,
    projectScenes.value,
    projectProps.value,
    uploadedRefs.value,
    gridUrl,
  )
  ensureRefStripOrderKeys(binding, defaultItems)
}

function syncPromptMediaHeader() {
  const next = appendMissingPromptVideoMentions(prompt.value, uploadedVideoRefs.value.length)
  if (next !== prompt.value) {
    prompt.value = next
    schedulePersistDraft()
  }
  ensureRefStripOrder()
}

function syncPromptImageHeader() {
  syncPromptMediaHeader()
}

function reorderVisualRefs(fromIndex, toIndex) {
  if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0) return
  const items = [...visualRefItems.value]
  if (fromIndex >= items.length || toIndex >= items.length) return
  const [moved] = items.splice(fromIndex, 1)
  items.splice(toIndex, 0, moved)
  const reorderedUploads = applyRefStripOrderToBinding(binding, items, uploadedRefs.value)
  uploadedRefs.value = reorderedUploads
  syncUploadPaths()
  syncPromptImageHeader()
  schedulePersistDraft()
}

function onRefDragStart(index, event) {
  if (!canDragRefStrip.value) {
    event.preventDefault()
    return
  }
  refDragIndex.value = index
  refDropIndex.value = index
  refStackExpanded.value = true
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', String(index))
  }
}

function onRefDragEnd() {
  refDragIndex.value = -1
  refDropIndex.value = -1
}

function onRefDragOver(index, event) {
  if (refDragIndex.value < 0) return
  event.preventDefault()
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
  refDropIndex.value = index
}

function onRefDragLeave(index) {
  if (refDropIndex.value === index) refDropIndex.value = -1
}

function onRefDrop(index, event) {
  event.preventDefault()
  const fromIndex = refDragIndex.value
  onRefDragEnd()
  reorderVisualRefs(fromIndex, index)
}

function countPathsInImageRefs(refsMap) {
  let n = 0
  for (const value of Object.values(refsMap || {})) {
    if (Array.isArray(value)) n += value.filter(Boolean).length
    else if (value) n += 1
  }
  return n
}

function onEntityPickerConfirm(result) {
  if (result.mode === 'character') {
    const nextRefs = mergeCharacterImageRefs(
      binding.character_image_refs,
      result.characterImageRefs || {},
    )
    const nextImageCount = countPathsInImageRefs(nextRefs)
      + countPathsInImageRefs(binding.scene_image_refs)
      + countPathsInImageRefs(binding.prop_image_refs)
      + uploadedRefs.value.length
    if (nextImageCount > maxImages.value) {
      toast.warning(`最多 ${maxImages.value} 张参考图（当前选择将达到 ${nextImageCount} 张）`)
      return
    }
    for (const charId of result.characterIds || []) {
      bindCharacter(binding, charId, projectChars.value)
    }
    binding.character_image_refs = nextRefs
  } else if (result.mode === 'scene') {
    const nextSceneRefs = { ...(result.sceneImageRefs || {}) }
    const nextImageCount = countPathsInImageRefs(binding.character_image_refs)
      + countPathsInImageRefs(nextSceneRefs)
      + countPathsInImageRefs(binding.prop_image_refs)
      + uploadedRefs.value.length
    if (nextImageCount > maxImages.value) {
      toast.warning(`最多 ${maxImages.value} 张参考图（当前选择将达到 ${nextImageCount} 张）`)
      return
    }
    const prevIds = new Set(getBindingSceneIds(binding))
    const nextIds = new Set(result.sceneIds || [])
    for (const scene of projectScenes.value) {
      const wasBound = prevIds.has(scene.id)
      const isBound = nextIds.has(scene.id)
      if (isBound && !wasBound) {
        bindScene(binding, scene.id, projectScenes.value)
      } else if (!isBound && wasBound) {
        unbindScene(binding, scene.id)
      }
    }
    binding.scene_image_refs = nextSceneRefs
  } else if (result.mode === 'prop') {
    const nextPropRefs = { ...(result.propImageRefs || {}) }
    const nextImageCount = countPathsInImageRefs(binding.character_image_refs)
      + countPathsInImageRefs(binding.scene_image_refs)
      + countPathsInImageRefs(nextPropRefs)
      + uploadedRefs.value.length
    if (nextImageCount > maxImages.value) {
      toast.warning(`最多 ${maxImages.value} 张参考图（当前选择将达到 ${nextImageCount} 张）`)
      return
    }
    const prevIds = new Set(binding.prop_ids || [])
    const nextIds = new Set(result.propIds || [])
    for (const prop of projectProps.value) {
      const wasBound = prevIds.has(prop.id)
      const isBound = nextIds.has(prop.id)
      if (isBound && !wasBound) {
        bindProp(binding, prop.id, projectProps.value)
      } else if (!isBound && wasBound) {
        unbindProp(binding, prop.id)
      }
    }
    binding.prop_image_refs = nextPropRefs
  }
  syncPromptImageHeader()
}

function unbindCharacterById(charId, name) {
  unbindCharacter(binding, charId)
  syncPromptImageHeader()
}

function isCharacterBound(charId) {
  return (binding.character_ids || []).includes(charId)
}

function onToggleCharacter(char) {
  const wasBound = isCharacterBound(char.id)
  const added = toggleCharacterBinding(binding, char.id, projectChars.value)
  if (!added && wasBound) {
    syncPromptImageHeader()
  } else if (added) {
    syncPromptImageHeader()
  }
}

function unbindSceneById(sceneId) {
  unbindScene(binding, sceneId)
  syncPromptImageHeader()
}

function unbindPropById(propId) {
  unbindProp(binding, propId)
  syncPromptImageHeader()
}

function canUnlinkRef(ref) {
  return canUnlinkStudioRef(ref)
}

function unlinkRef(ref) {
  if (ref.source === 'character' && ref.charId) {
    const char = projectChars.value.find(item => item.id === ref.charId)
    if (ref.url) unbindCharacterImage(binding, ref.charId, ref.url, char)
    else unbindCharacter(binding, ref.charId)
  } else if (ref.source === 'scene' || ref.sceneId) {
    unbindScene(binding, ref.sceneId)
  } else if (ref.source === 'prop' && ref.propId) {
    unbindProp(binding, ref.propId)
  } else if (ref.source === 'reference' && ref.url) {
    const path = normalizeMediaPath(ref.url)
    uploadedRefs.value = uploadedRefs.value.filter(item => normalizeMediaPath(item.path) !== path)
    syncUploadPaths()
  }
  syncPromptImageHeader()
}

function syncUploadPaths() {
  binding.reference_images = uploadedRefs.value.map(item => item.path)
}

function addReferencePath(path, meta = {}) {
  const normalized = normalizeMediaPath(path)
  if (!normalized) return false
  if (stripImageCount.value >= maxImages.value) {
    toast.warning(`最多 ${maxImages.value} 张参考图`)
    return false
  }
  if (uploadedRefs.value.some(item => normalizeMediaPath(item.path) === normalized)) {
    return true
  }
  uploadedRefs.value.push({
    path: normalized,
    preview: gridUrl(normalized),
    ossUrl: meta.ossUrl || null,
    label: meta.label || null,
    assetId: meta.assetId || null,
  })
  syncUploadPaths()
  syncPromptImageHeader()
  return true
}

function uploadImageFiles(files, { source = 'pick' } = {}) {
  startReferenceImageUpload({
    files,
    maxRemain: maxImages.value - stripImageCount.value - pendingUploads.value.length,
    pendingUploadsRef: pendingUploads,
    feedback: {
      source,
      limitMessage: `最多 ${maxImages.value} 张参考图`,
    },
    uploadOne: (file) => uploadAPI.image(file, dramaId.value ? Number(dramaId.value) : null),
    onSuccess: async ({ file, res }) => {
      const path = normalizeMediaPath(res?.path || res?.url || res?.local_path || res?.localPath)
      if (!path) throw new Error('上传失败')
      const ossUrl = res?.oss_url || res?.ossUrl || null
      const label = res?.name || file.name?.replace(/\.[^.]+$/, '') || `参考图${uploadedRefs.value.length + 1}`
      const assetId = res?.asset_id || res?.assetId || null
      addReferencePath(path, { ossUrl, label, assetId })
      pushSessionReferenceAsset({ path, label, assetId })
      if (!ossUrl) await prefetchMediaUrls([path])
      syncPromptImageHeader()
    },
  })
}

function onUpload(event) {
  uploadImageFiles(event?.target?.files || [], { source: 'pick' })
  if (event?.target) event.target.value = ''
}

function onPaste(event) {
  handlePasteImageUpload(event, uploadImageFiles)
}

function addVideoPath(path, meta = {}) {
  const normalized = resolveStaticPathFromOssUrl(normalizeMediaPath(path))
  if (!normalized) return false
  if (uploadedVideoRefs.value.length >= maxVideoRefs.value) {
    toast.warning(`最多 ${maxVideoRefs.value} 个参考视频`)
    return false
  }
  if (uploadedVideoRefs.value.some(item => normalizeMediaPath(item.path) === normalized)) {
    return true
  }
  uploadedVideoRefs.value.push({
    path: normalized,
    label: meta.label || null,
    ossUrl: meta.ossUrl || null,
  })
  syncPromptMediaHeader()
  return true
}

function uploadVideoFiles(files, { source = 'pick' } = {}) {
  startReferenceVideoUpload({
    files,
    maxRemain: maxVideoRefs.value - uploadedVideoRefs.value.length,
    pendingUploadsRef: pendingVideoUploads,
    uploadOne: (file) => uploadAPI.video(file, dramaId.value ? Number(dramaId.value) : null),
    onSuccess: async ({ file, res }) => {
      const path = normalizeMediaPath(res?.path || res?.url || res?.local_path || res?.localPath)
      if (!path) throw new Error('上传失败')
      const defaultName = videoRefLabelKind.value === 'material' ? '参考素材' : '参考视频'
      const label = res?.name || file.name?.replace(/\.[^.]+$/, '') || `${defaultName}${uploadedVideoRefs.value.length + 1}`
      addVideoPath(path, { label, ossUrl: res?.oss_url || res?.ossUrl || null })
      if (!res?.oss_url && !res?.ossUrl) {
        toast.warning('视频已添加，但未同步 OSS（生成前请配置 OSS）')
      }
    },
    feedback: {
      source,
      limitMessage: `最多上传 ${maxVideoRefs.value} 个参考视频`,
      invalidMessage: '请选择 MP4 / MOV / WebM 视频',
    },
  })
}

function onRefContentUpload(event) {
  const files = Array.from(event?.target?.files || [])
  if (!files.length) return

  const imageFiles = files.filter(isImageUploadFile)
  const videoFiles = files.filter(isVideoUploadFile)
  const unknownFiles = files.filter(file => !isImageUploadFile(file) && !isVideoUploadFile(file))

  if (imageFiles.length) {
    uploadImageFiles(imageFiles, { source: 'pick' })
  }
  if (videoFiles.length) {
    if (videoRefUploadEnabled.value) {
      uploadVideoFiles(videoFiles, { source: 'pick' })
    } else {
      toast.warning('当前通道不支持参考视频')
    }
  }
  if (!imageFiles.length && !videoFiles.length && unknownFiles.length) {
    toast.warning(videoRefUploadEnabled.value ? '请选择图片或视频文件' : '请选择图片文件')
  }

  if (event?.target) event.target.value = ''
}

function onVideoUpload(event) {
  const files = event?.target?.files || []
  uploadVideoFiles(files, { source: 'pick' })
  if (event?.target) event.target.value = ''
}

function removeVideoRef(index) {
  uploadedVideoRefs.value = uploadedVideoRefs.value.filter((_, i) => i !== index)
  syncPromptMediaHeader()
}

function pushSessionReferenceAsset({ path, label, assetId }) {
  const normalized = normalizeMediaPath(path)
  if (!normalized) return
  const entry = {
    id: assetId || `session:${normalized}`,
    name: label || '参考图',
    type: 'reference',
    url: normalized,
    local_path: normalized,
  }
  sessionReferenceAssets.value = [
    entry,
    ...sessionReferenceAssets.value.filter(item =>
      normalizeMediaPath(item.url || item.local_path || item.localPath) !== normalized,
    ),
  ]
}

function openReferencePicker() {
  referencePickerKey.value += 1
  referencePickerOpen.value = true
}

function onReferencePicked(item) {
  const asset = item?.asset || item
  const path = normalizeMediaPath(asset?.url || asset?.local_path || asset?.localPath)
  if (!path) {
    toast.error('参考图无效')
    return
  }
  const label = asset?.name || '参考图'
  if (!addReferencePath(path, { label, assetId: asset?.id || null })) return
  referencePickerOpen.value = false
  prefetchMediaUrls([path]).catch(() => {})
  syncPromptImageHeader()
}

function removeUpload(index) {
  uploadedRefs.value = uploadedRefs.value.filter((_, i) => i !== index)
  syncUploadPaths()
  syncPromptImageHeader()
}

function syncPromptEditableFromModel() {
  const el = promptEl.value
  if (!el) return
  const current = readEditablePromptText(el)
  const next = String(prompt.value || '')
  if (current === next) {
    syncPromptRefHighlights(el)
    return
  }
  writeEditablePromptText(el, next)
  syncPromptRefHighlights(el)
}

/** 外部改 prompt（草稿/回填/清空）时同步 DOM，避免与 contenteditable 脱节 */
watch(prompt, () => {
  nextTick(syncPromptEditableFromModel)
})

function detectMention() {
  const el = promptEl.value
  if (!el || !mentionableRefItems.value.length) {
    mentionOpen.value = false
    return
  }
  const pos = getEditableCaretOffset(el)
  const head = prompt.value.slice(0, pos)
  const match = head.match(/@([^\s@]*)$/)
  if (!match) {
    mentionOpen.value = false
    return
  }
  mentionOpen.value = true
  mentionQuery.value = match[1]
  mentionStart.value = pos - match[0].length
  updateMentionMenuPosition()
}

function onPromptWrapMouseEnter() {
  if (props.sidebarLayout) return
  promptHovered.value = true
}

function onPromptWrapMouseLeave() {
  if (props.sidebarLayout) return
  promptHovered.value = false
  syncScrollCompactFromFeed()
}

function onPromptFocus() {
  promptFocused.value = true
}

function onPromptBlur() {
  promptFocused.value = false
  nextTick(syncScrollCompactFromFeed)
}

function onPromptInput() {
  const el = promptEl.value
  if (!el) return
  const text = readEditablePromptText(el)
  if (text !== prompt.value) {
    prompt.value = text
  }
  syncPromptRefHighlights(el)
  detectMention()
}

function onPromptPaste(event) {
  pastePlainTextIntoEditable(event)
  nextTick(onPromptInput)
}

function onPromptKeydown(event) {
  if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
    event.preventDefault()
    submit()
    return
  }
  if (event.key === 'Escape') {
    mentionOpen.value = false
  }
}

function openMentionMenu() {
  if (!mentionableRefItems.value.length) {
    toast.warning('请先添加参考图、参考视频或音色')
    return
  }
  const el = promptEl.value
  if (!el) return
  const cursor = getEditableCaretOffset(el)
  prompt.value = `${prompt.value.slice(0, cursor)}@${prompt.value.slice(cursor)}`
  nextTick(() => {
    syncPromptEditableFromModel()
    el.focus()
    setEditableCaretOffset(el, cursor + 1)
    detectMention()
  })
}

function pickMention(option) {
  if (!option?.path && option?.type !== 'video' && option?.type !== 'audio') return
  const el = promptEl.value
  const cursor = el ? getEditableCaretOffset(el) : prompt.value.length

  let result
  if (option.type === 'audio' && option.audioIndex) {
    result = replaceMentionWithAudioRef(
      prompt.value,
      mentionStart.value,
      cursor,
      option.audioIndex,
    )
  } else if (option.type === 'video' && option.videoIndex) {
    result = replaceMentionWithVideoRef(
      prompt.value,
      mentionStart.value,
      cursor,
      option.videoIndex,
    )
  } else {
    const index = Number(option.imageIndex) || nextPromptImageIndex(prompt.value)
    result = replaceMentionWithImageLabel(
      prompt.value,
      mentionStart.value,
      cursor,
      index,
      option.promptLabel || option.label,
    )
  }

  prompt.value = result.text
  mentionOpen.value = false
  nextTick(() => {
    if (!el) return
    syncPromptEditableFromModel()
    el.focus()
    setEditableCaretOffset(el, result.cursor)
    syncPromptRefHighlights(el)
  })
}

function buildSimplePromptHeader(text, _count) {
  // 保留给兼容路径调用；视频通道不再自动拼接「图片N是参考图N」
  return String(text || '').trim()
}

function applyFixedOfficialPayload(payload) {
  if (props.trainingMode) {
    payload.doubao_training = true
    payload.training = true
    payload.provider = 'doubao_training'
    if (props.fixedModel) payload.model = props.fixedModel
    return payload
  }
  if (props.xyqMode) {
    payload.xyq = true
    payload.provider = 'xyq_web'
    if (props.fixedModel) payload.model = props.fixedModel
    return payload
  }
  if (props.cozeMode) {
    payload.coze = true
    payload.provider = 'coze_web'
    if (props.fixedModel) payload.model = props.fixedModel
    return payload
  }
  if (props.funshionMode) {
    payload.funshion = true
    payload.provider = 'funshion_web'
    if (props.fixedModel) payload.model = props.fixedModel
    const allowed = webChannelResolutionChoices.value.map(item => item.id)
    payload.resolution = allowed.includes(resolution.value)
      ? resolution.value
      : (props.funshionDefaultResolution || '480p')
    return payload
  }
  if (props.xingyuemengMode) {
    payload.xingyuemeng = true
    payload.provider = 'xingyuemeng_web'
    if (props.fixedModel) payload.model = props.fixedModel
    const allowed = webChannelResolutionChoices.value.map(item => item.id)
    payload.resolution = allowed.includes(resolution.value)
      ? resolution.value
      : (props.xingyuemengDefaultResolution || '720p')
    return payload
  }
  if (props.jimengMode) {
    payload.jimeng = true
    payload.provider = 'jimeng_web'
    if (props.fixedModel) payload.model = props.fixedModel
    if (isJimengSeedance25.value) {
      const allowed = jimengResolutionChoices.value.map(item => item.id)
      payload.resolution = allowed.includes(resolution.value)
        ? resolution.value
        : (selectedJimengModel.value?.default_resolution || '720p')
    }
    return payload
  }
  if (props.grokMode) {
    payload.grok = true
    if (props.fixedConfigId) payload.config_id = props.fixedConfigId
    if (props.fixedModel) payload.model = props.fixedModel
    return payload
  }
  if (props.aistarslabMode) {
    payload.aistarslab = true
    if (props.fixedConfigId) payload.config_id = props.fixedConfigId
    if (props.fixedModel) payload.model = props.fixedModel
    return payload
  }
  if (props.aigcccMode) {
    payload.aigccc = true
    if (props.fixedConfigId) payload.config_id = props.fixedConfigId
    if (props.fixedModel) payload.model = props.fixedModel
    return payload
  }
  if (props.blobdrawMode) {
    payload.blobdraw = true
    if (props.fixedConfigId) payload.config_id = props.fixedConfigId
    if (props.fixedModel) payload.model = props.fixedModel
    const allowed = webChannelResolutionChoices.value.map(item => item.id)
    payload.resolution = allowed.includes(String(resolution.value || ''))
      ? resolution.value
      : (props.sparkHubDefaultResolution || '720p')
    return payload
  }
  if (props.sparkHubMode) {
    payload.spark_hub = true
    if (props.fixedConfigId) payload.config_id = props.fixedConfigId
    if (props.fixedModel) payload.model = props.fixedModel
    if (props.hideResolution) {
      payload.resolution = '480p'
      return payload
    }
    const allowed = webChannelResolutionChoices.value.map(item => item.id)
    payload.resolution = allowed.includes(String(resolution.value || ''))
      ? resolution.value
      : (props.sparkHubDefaultResolution || '720p')
    return payload
  }
  if (!props.officialMode && !props.fixedConfigId && !props.fixedModel) return payload
  if (props.officialMode) payload.official = true
  if (props.fixedConfigId) payload.config_id = props.fixedConfigId
  if (props.fixedModel) payload.model = props.fixedModel
  if (props.officialMode) {
    const allowed = effectiveOfficialResolutionChoices.value.map(item => item.id)
    if (allowed.length > 1 && allowed.includes(resolution.value)) {
      payload.resolution = resolution.value
    } else {
      payload.resolution = '480p'
    }
  }
  // 有参考图时上游 API 由后端 adapter 强制 adaptive；此处保留用户选择的横竖屏供入库/占位展示
  return payload
}

function selectOfficialModel(modelId) {
  emit('update:fixedModel', modelId)
}

function composerRefLimitMessage(payload) {
  const keyOf = (url) => String(url || '').trim().split('?')[0].split('#')[0].toLowerCase()
  const images = new Set()
  const videos = new Set()
  const audios = new Set()
  const refs = Array.isArray(payload?.content_refs) ? payload.content_refs : []
  for (const ref of refs) {
    const key = keyOf(ref?.url)
    if (!key) continue
    const type = String(ref?.type || '').toLowerCase()
    if (type === 'video') videos.add(key)
    else if (type === 'audio') audios.add(key)
    else if (type === 'image') images.add(key)
  }
  for (const url of payload?.reference_image_urls || []) {
    const key = keyOf(url)
    if (key && !/\.(mp4|mov|webm|mkv|m4v|avi)$/.test(key)) images.add(key)
  }
  for (const url of [payload?.image_url, payload?.first_frame_url, payload?.last_frame_url]) {
    const key = keyOf(url)
    if (key && !/\.(mp4|mov|webm|mkv|m4v|avi)$/.test(key) && !videos.has(key)) images.add(key)
  }
  for (const key of videos) images.delete(key)
  if (images.size > maxImages.value) {
    return `最多 ${maxImages.value} 张参考图，当前 ${images.size} 张。请删掉多余参考图后再生成`
  }
  if (videos.size > maxVideoRefs.value) {
    return `最多 ${maxVideoRefs.value} 个参考视频，当前 ${videos.size} 个`
  }
  if (audios.size > maxVoiceRefs.value) {
    return `最多 ${maxVoiceRefs.value} 个参考音频，当前 ${audios.size} 个`
  }
  const maxTotal = activeOverrideRefLimits.value?.max_total
  const total = images.size + videos.size + audios.size
  if (maxTotal != null && total > maxTotal) {
    return `参考素材合计最多 ${maxTotal} 个，当前 ${total} 个`
  }
  return ''
}

async function submit() {
  if (props.generating || composerSubmitting.value) {
    toast.warning('正在提交中，请稍候')
    return
  }
  if (props.submitDisabled) {
    toast.error(props.submitDisabledMessage || '当前通道暂不可提交新任务')
    return
  }

  const text = prompt.value.trim()
  if (!text) {
    toast.warning('请输入视频描述')
    return
  }
  if (props.requireEpisode) {
    if (!dramaId.value) {
      toast.warning('请选择项目')
      return
    }
  }

  composerSubmitting.value = true
  try {
  if (dramaId.value && episodeLoadPromise) {
    await episodeLoadPromise
  }
  const boundEpisode = dramaId.value
    ? pickEpisodeForDrama(dramaEpisodes.value, {
      episodeId: episodeId.value,
      episodeNumber: episodeNumber.value,
    })
    : null
  if (boundEpisode) {
    applyEpisodeNumber(boundEpisode.episode_number, boundEpisode.id)
  } else if (dramaId.value) {
    toast.warning(props.requireEpisode
      ? '请选择集数'
      : '已选项目时请选择集数，或不关联项目直接生成')
    return
  }

  syncUploadPaths()
  syncPromptMediaHeader()

  const payload = {
    duration: clampDuration(duration.value),
    aspect_ratio: aspectRatio.value,
    drama_id: dramaId.value ? Number(dramaId.value) : undefined,
  }
  if (boundEpisode) {
    payload.episode_id = Number(boundEpisode.id)
    payload.episode_number = Number(boundEpisode.episode_number ?? boundEpisode.episodeNumber)
  }
  if (props.officialMode) {
    const allowed = effectiveOfficialResolutionChoices.value.map(item => item.id)
    if (allowed.length > 1 && allowed.includes(resolution.value)) {
      payload.resolution = resolution.value
    } else {
      payload.resolution = '480p'
    }
  }
  if (props.funshionMode || props.xingyuemengMode || sparkHubLikeMode.value) {
    const allowed = webChannelResolutionChoices.value.map(item => item.id)
    payload.resolution = allowed.includes(resolution.value)
      ? resolution.value
      : (props.xingyuemengMode
        ? (props.xingyuemengDefaultResolution || '720p')
        : (sparkHubLikeMode.value ? '720p' : (props.funshionDefaultResolution || '480p')))
  }
  if (props.jimengMode && isJimengSeedance25.value) {
    const allowed = jimengResolutionChoices.value.map(item => item.id)
    payload.resolution = allowed.includes(resolution.value)
      ? resolution.value
      : (selectedJimengModel.value?.default_resolution || '720p')
  }

  const hasStudioRefs = uploadedRefs.value.length > 0
    || uploadedVideoRefs.value.length > 0
    || (voicePickerEnabled.value && binding.voice_refs?.length > 0)

  // Seedance 系通道（含通道1/2/3/4/5/7/8/9/培训）：提交前校验参考图尺寸
  const needsSeedanceImageDimCheck = !props.grokMode && !props.aigcccMode

  if ((dramaLinked.value && refMode.value === 'reference') || (videoRefUploadEnabled.value && hasStudioRefs)) {
    ensureRefStripOrder()
    const textForSubmit = prompt.value.trim()
    const issues = validateStudioPrompt(textForSubmit, binding, projectChars.value, projectScenes.value, projectProps.value, uploadedRefs.value)
    if (issues.length) {
      toast.error(formatPromptImageRefIssues(issues))
      return
    }
    const built = buildStudioContentRefs(
      binding,
      textForSubmit,
      projectChars.value,
      projectScenes.value,
      projectProps.value,
      uploadedRefs.value,
      uploadedVideoRefs.value,
      { videoRefLabel: videoRefLabelKind.value, maxVoiceRefs: maxVoiceRefs.value },
    )
    let contentRefs = built.contentRefs
    payload.prompt = built.prompt
    if (contentRefs.length) {
      payload.content_refs = contentRefs
      const imageUrls = contentRefs
        .filter(ref => ref.type === 'image' && ref.role !== 'first_frame' && ref.role !== 'last_frame')
        .map(ref => ref.url)
        .filter(Boolean)
      if (imageUrls.length) {
        payload.reference_mode = 'multiple'
        payload.reference_image_urls = imageUrls
      } else if (contentRefs.some(ref => ref.type === 'video' || ref.type === 'audio')) {
        payload.reference_mode = 'multiple'
      }
    }
    if (needsSeedanceImageDimCheck) {
      const dimError = await validateSeedanceReferenceImageDimensions(
        (payload.content_refs || []).filter(ref => ref?.type === 'image'),
      )
      if (dimError) {
        toast.error(dimError)
        return
      }
    }
    const limitMsg = composerRefLimitMessage(payload)
    if (limitMsg) {
      toast.error(limitMsg)
      return
    }
    emit('generate', applyFixedOfficialPayload(payload))
    return
  }

  const images = uploadedRefs.value.map(item => item.path)
  payload.prompt = text

  if (images.length === 1 && refMode.value === 'reference') {
    Object.assign(payload, {
      reference_mode: 'single',
      image_url: images[0],
      content_refs: [{ type: 'image', url: images[0], label: '参考图1' }],
    })
  } else if (images.length >= 2 && refMode.value === 'first_last') {
    Object.assign(payload, {
      reference_mode: 'first_last',
      first_frame_url: images[0],
      last_frame_url: images[1],
      content_refs: [
        { type: 'image', url: images[0], role: 'first_frame', label: '首帧' },
        { type: 'image', url: images[1], role: 'last_frame', label: '尾帧' },
      ],
    })
  } else if (images.length > 0) {
    Object.assign(payload, {
      reference_mode: 'multiple',
      reference_image_urls: images,
      content_refs: images.map((url, idx) => ({
        type: 'image',
        url,
        label: `参考图${idx + 1}`,
      })),
    })
  }

  if (needsSeedanceImageDimCheck && images.length) {
    const dimError = await validateSeedanceReferenceImageDimensions(images)
    if (dimError) {
      toast.error(dimError)
      return
    }
  }

  const limitMsg = composerRefLimitMessage(payload)
  if (limitMsg) {
    toast.error(limitMsg)
    return
  }
  emit('generate', applyFixedOfficialPayload(payload))
  } finally {
    composerSubmitting.value = false
  }
}

function normalizeLoadedAspectRatio(value) {
  const ratio = String(value || '').trim()
  if (props.trainingMode) {
    if (trainingAspectRatios.includes(ratio)) return ratio
    if (ratio === '9:16' || ratio === 'portrait' || ratio === '2:3') return '9:16'
    if (ratio === '16:9' || ratio === 'landscape' || ratio === '3:2') return '16:9'
    return '9:16'
  }
  if (jimengLikeMode.value) {
    if (jimengAspectRatios.includes(ratio)) return ratio
    if (ratio === '9:16' || ratio === 'portrait' || ratio === '2:3') return '9:16'
    if (ratio === '16:9' || ratio === 'landscape' || ratio === '3:2') return '16:9'
    return '16:9'
  }
  if (props.grokMode) {
    if (ratio === '9:16' || ratio === 'portrait' || ratio === '2:3') return '2:3'
    if (ratio === '16:9' || ratio === 'landscape' || ratio === '3:2') return '3:2'
    if (ratio === '1:1') return '1:1'
    return '2:3'
  }
  if (ratio === '2:3') return '9:16'
  if (ratio === '3:2') return '16:9'
  return ratio || '9:16'
}

async function enrichVideoItemForReuse(item) {
  if (!item?.id) return item
  const hasPayload = !!(item.reference_payload || item.referencePayload)
  const hasAudios = Array.isArray(item.reference_audios) && item.reference_audios.length > 0
  const hasVideos = Array.isArray(item.reference_videos) && item.reference_videos.length > 0
  if (hasPayload || hasAudios || hasVideos) return item
  try {
    const row = await videoAPI.get(Number(item.id))
    if (!row) return item
    return {
      ...item,
      reference_payload: row.reference_payload ?? row.referencePayload ?? item.reference_payload ?? null,
      reference_audios: row.reference_audios ?? row.referenceAudios ?? item.reference_audios ?? [],
      reference_videos: row.reference_videos ?? row.referenceVideos ?? item.reference_videos ?? [],
      prompt: item.prompt || row.prompt || '',
      duration: item.duration ?? row.duration,
      aspect_ratio: item.aspect_ratio || item.aspectRatio || row.aspect_ratio || row.aspectRatio,
      resolution: item.resolution || row.resolution || null,
      drama_id: item.drama_id ?? row.drama_id ?? row.dramaId,
      reference_mode: item.reference_mode || item.referenceMode || row.reference_mode || row.referenceMode,
    }
  } catch {
    return item
  }
}

async function loadFromItem(item) {
  resetBinding()
  uploadedRefs.value = []
  uploadedVideoRefs.value = []

  const source = await enrichVideoItemForReuse(item)

  aspectRatio.value = normalizeLoadedAspectRatio(source?.aspect_ratio || source?.aspectRatio || '9:16')
  duration.value = clampDuration(Number(
    source?.duration
    || (props.trainingMode ? (selectedTrainingModel.value?.duration_default || 5)
      : (jimengLikeMode.value ? (selectedJimengModel.value?.duration_default || 5) : (props.grokMode ? (selectedGrokModel.value?.duration_default || 10) : 15))),
  ))
  if (props.officialMode) {
    const modelId = String(source?.model || '').trim()
    if (modelId) {
      const allowed = Array.isArray(props.officialModels) && props.officialModels.length
        ? props.officialModels.some(item => String(item?.id) === modelId)
        : true
      if (allowed && modelId !== props.fixedModel) {
        emit('update:fixedModel', modelId)
      }
    }
    const allowed = effectiveOfficialResolutionChoices.value.map(item => String(item.id))
    const res = String(source?.resolution || '').trim().toLowerCase()
    if (allowed.length > 1 && allowed.includes(res)) {
      resolution.value = res
    } else {
      resolution.value = allowed[0] || '480p'
    }
  } else if (isJimengSeedance25.value) {
    const allowed = jimengResolutionChoices.value.map(item => String(item.id))
    const res = String(source?.resolution || '').trim().toLowerCase()
    if (allowed.length > 1 && allowed.includes(res)) {
      resolution.value = res
    } else {
      resolution.value = allowed.includes('720p') ? '720p' : (allowed[0] || '720p')
    }
  } else {
    const res = String(source?.resolution || '').trim().toLowerCase()
    if (res) resolution.value = res
  }

  const mode = source?.reference_mode || source?.referenceMode
  refMode.value = props.showRefModeToggle && mode === 'first_last' ? 'first_last' : 'reference'

  if (source?.drama_id) {
    dramaId.value = String(source.drama_id)
    persistDramaPreference(dramaId.value)
    resetEpisodeState()
    await loadProjectAssets(dramaId.value)
    await loadDramaEpisodes(dramaId.value)
    const reuseEp = pickEpisodeForDrama(dramaEpisodes.value, {
      episodeId: source.episode_id ?? source.episodeId,
      episodeNumber: source.episode_number ?? source.episodeNumber,
    })
    if (reuseEp) applyEpisodeNumber(reuseEp.episode_number, reuseEp.id)
  }

  prompt.value = String(source?.prompt || '')

  restoreStudioBindingsFromVideoItem(
    source,
    binding,
    projectChars.value,
    projectScenes.value,
    projectProps.value,
    {
      normalizePath: normalizeMediaPath,
      restoreVoices: voicePickerEnabled.value,
      voiceAssets: scopedVoiceAssets.value,
      maxVoiceRefs: maxVoiceRefs.value,
      addUpload: (path, meta = {}) => {
        const normalized = normalizeMediaPath(path)
        if (!normalized) return false
        if (uploadedRefs.value.some(entry => normalizeMediaPath(entry.path) === normalized)) {
          return true
        }
        uploadedRefs.value.push({
          path: normalized,
          preview: meta.preview || gridUrl(normalized),
          label: meta.label || null,
        })
        return true
      },
    },
  )

  if (voicePickerEnabled.value && !(binding.voice_refs?.length)) {
    const voices = restoreVoiceRefsFromVideoItem(source, scopedVoiceAssets.value, maxVoiceRefs.value)
    if (voices.length) binding.voice_refs = voices
  }

  const payloadRaw = source?.reference_payload || source?.referencePayload
  if (payloadRaw) {
    try {
      const refs = typeof payloadRaw === 'string' ? JSON.parse(payloadRaw) : payloadRaw
      if (Array.isArray(refs)) {
        for (const ref of refs) {
          if (ref?.type !== 'video') continue
          const path = resolveStaticPathFromOssUrl(normalizeMediaPath(ref.url || ref.path))
          if (!path || path.includes('jimeng-s25-discount-ref.mp4')) continue
          addVideoPath(path, { label: ref.label || null })
        }
      }
    } catch { /* ignore */ }
  } else if (Array.isArray(source?.reference_videos)) {
    for (const ref of source.reference_videos) {
      const path = resolveStaticPathFromOssUrl(normalizeMediaPath(ref.path || ref.url))
      if (!path) continue
      addVideoPath(path, { label: ref.label || null })
    }
  }

  syncUploadPaths()
  ensureRefStripOrder()
}

function clearPrompt() {
  prompt.value = ''
  schedulePersistDraft()
}

function clearDraft() {
  clearStudioVideoDraft(props.dramaPreferenceScope)
}

function setPromptText(text) {
  prompt.value = String(text || '')
  schedulePersistDraft()
}

defineExpose({ loadFromItem, clearPrompt, clearDraft, setPromptText })
</script>

<style scoped>
.studio-composer {
  position: sticky;
  bottom: 0;
  z-index: 20;
  padding: 0 20px 20px;
  background: linear-gradient(to top, var(--bg-base) 70%, transparent);
  transition: padding 0.22s ease;
}

.composer-shell {
  max-width: 1080px;
  margin: 0 auto;
  padding: 14px 16px;
  border-radius: 18px;
  border: 1px solid var(--border);
  background: var(--bg-surface);
  backdrop-filter: blur(16px);
  box-shadow: var(--shadow-card);
  transition: padding 0.22s ease;
}

.composer-top-bar {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-bottom: 10px;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--border);
  transition: margin-bottom 0.22s ease, padding-bottom 0.22s ease, gap 0.22s ease;
}

.studio-composer.is-scroll-compact {
  padding-bottom: 12px;
}

.studio-composer.is-scroll-compact .composer-shell {
  padding: 8px 12px;
}

.studio-composer.is-scroll-compact .composer-top-bar {
  gap: 4px;
  margin-bottom: 6px;
  padding-bottom: 6px;
}

.studio-composer.is-scroll-compact .composer-bound-summary {
  max-height: 28px;
  overflow: hidden;
}

.studio-composer.is-scroll-compact .composer-ref-stack {
  min-height: 52px;
  padding-top: 8px;
}

.studio-composer.is-scroll-compact .composer-ref-stack.is-ref-grid {
  padding-bottom: 8px;
}

.studio-composer.is-scroll-compact .composer-ref-card {
  width: 44px;
  height: 44px;
}

.studio-composer.is-scroll-compact .composer-input-wrap,
.studio-composer.is-scroll-compact .composer-input-wrap.is-prompt-expanded {
  min-height: 0;
}

.studio-composer.is-scroll-compact .composer-input,
.studio-composer.is-scroll-compact .composer-input-wrap.is-prompt-expanded .composer-input {
  min-height: 44px;
  max-height: 72px;
  resize: none;
  padding-top: 8px;
  padding-bottom: 8px;
}

.composer-top-main {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.composer-main {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.composer-input-wrap {
  position: relative;
  flex: 1;
  display: flex;
  flex-direction: column;
  min-height: 0;
  border-radius: 14px;
  border: 1px solid var(--border);
  background: var(--bg-input);
  padding: 0;
  overflow: visible;
  transition: min-height 0.22s ease;
}

.composer-input-wrap.is-prompt-expanded {
  min-height: 0;
}

.composer-ref-stack {
  display: flex;
  align-items: flex-end;
  flex-wrap: nowrap;
  gap: 0;
  padding: 12px 14px 0;
  min-height: 78px;
  overflow: visible;
  cursor: default;
}

.composer-ref-stack.is-ref-grid {
  flex-wrap: wrap;
  align-items: flex-start;
  align-content: flex-start;
  gap: 8px;
  min-height: 0;
  flex-shrink: 0;
  padding: 12px 14px 10px;
  overflow-x: hidden;
  overflow-y: auto;
  scrollbar-width: thin;
}

.composer-ref-stack.is-ref-grid .composer-ref-card {
  margin-left: 0;
}

.composer-ref-stack.is-ref-grid .composer-ref-card:hover {
  transform: translateY(-2px) scale(1.03);
}

.composer-ref-stack.is-ref-grid .composer-ref-add-card {
  margin-left: 0;
}

.composer-ref-card.is-draggable {
  cursor: grab;
  user-select: none;
}

.composer-ref-card.is-draggable:active {
  cursor: grabbing;
}

.composer-ref-card.is-dragging {
  opacity: 0.45;
  transform: scale(0.96);
  z-index: 40;
}

.composer-ref-card.is-drag-over {
  transform: translateY(-6px) scale(1.08);
  box-shadow: 0 0 0 2px rgba(76, 125, 255, 0.55), 0 10px 24px rgba(15, 23, 42, 0.2);
  z-index: 35;
}

.composer-ref-card {
  --ref-overlap: -34px;
  position: relative;
  flex-shrink: 0;
  width: 58px;
  height: 58px;
  margin-left: var(--ref-overlap);
  border-radius: 12px;
  border: 2px solid var(--bg-surface);
  background: var(--bg-2);
  box-shadow: 0 4px 14px rgba(15, 23, 42, 0.12);
  transition:
    margin-left 0.28s cubic-bezier(0.22, 1, 0.36, 1),
    transform 0.28s cubic-bezier(0.22, 1, 0.36, 1),
    box-shadow 0.28s ease,
    z-index 0s;
  z-index: calc(var(--ref-index, 0) + 1);
}

.composer-ref-card:first-child {
  margin-left: 0;
}

.composer-ref-stack.is-expanded .composer-ref-card,
.composer-ref-stack:hover .composer-ref-card {
  margin-left: 8px;
}

.composer-ref-stack.is-expanded .composer-ref-card:first-child,
.composer-ref-stack:hover .composer-ref-card:first-child {
  margin-left: 0;
}

.composer-ref-stack.is-ref-grid.is-expanded .composer-ref-card,
.composer-ref-stack.is-ref-grid:hover .composer-ref-card,
.composer-ref-stack.is-ref-grid .composer-ref-card:first-child {
  margin-left: 0;
}

.composer-ref-card:hover {
  z-index: 30;
  transform: translateY(-6px) scale(1.06);
  box-shadow: 0 10px 24px rgba(15, 23, 42, 0.2);
}

.composer-ref-card-thumb {
  width: 100%;
  height: 100%;
  padding: 0;
  border: none;
  border-radius: 10px;
  overflow: hidden;
  background: transparent;
  cursor: zoom-in;
  display: block;
}

.composer-ref-card-thumb.is-disabled {
  cursor: not-allowed;
  pointer-events: none;
}

.composer-ref-card.is-draggable .composer-ref-card-thumb {
  cursor: grab;
}

.composer-ref-card.is-draggable:active .composer-ref-card-thumb {
  cursor: grabbing;
}

.composer-ref-card img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.composer-ref-card-empty {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 10px;
  color: var(--text-3);
  background: var(--bg-3);
}

.composer-ref-card.missing {
  border-color: rgba(239, 83, 80, 0.55);
}

.composer-ref-card.is-first {
  box-shadow: 0 0 0 2px #4c7dff, 0 4px 14px rgba(15, 23, 42, 0.12);
}

.composer-ref-card.is-last {
  box-shadow: 0 0 0 2px #7c4dff, 0 4px 14px rgba(15, 23, 42, 0.12);
}

.composer-ref-card-tag {
  position: absolute;
  right: 4px;
  bottom: 4px;
  left: auto;
  max-width: calc(100% - 28px);
  padding: 1px 5px;
  border-radius: 999px;
  font-size: 9px;
  line-height: 1.2;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  background: rgba(0, 0, 0, 0.68);
  color: #fff;
  pointer-events: none;
}

.composer-ref-card-index {
  position: absolute;
  left: 4px;
  bottom: 4px;
  z-index: 3;
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 6px;
  font-size: 11px;
  font-weight: 800;
  line-height: 1;
  letter-spacing: 0.02em;
  background: rgba(76, 125, 255, 0.94);
  color: #fff;
  box-shadow: 0 1px 4px rgba(15, 23, 42, 0.28);
  pointer-events: none;
}

.composer-ref-card-index.is-video {
  background: rgba(124, 77, 255, 0.94);
}

.composer-ref-card-index.is-audio {
  background: rgba(234, 88, 12, 0.94);
}

.composer-ref-card-type-badge {
  position: absolute;
  top: 4px;
  left: 4px;
  z-index: 2;
  padding: 1px 4px;
  border-radius: 4px;
  font-size: 8px;
  line-height: 1.2;
  font-weight: 700;
  color: #fff;
  pointer-events: none;
}

.composer-ref-card-type-badge.is-video {
  background: rgba(124, 77, 255, 0.88);
}

.composer-ref-card-type-badge.is-audio {
  background: rgba(234, 88, 12, 0.88);
}

.composer-ref-card-media-placeholder {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
}

.composer-ref-card-media-placeholder.is-video {
  background: linear-gradient(145deg, rgba(124, 77, 255, 0.18), rgba(76, 125, 255, 0.1));
}

.composer-ref-card-media-placeholder.is-audio {
  background: linear-gradient(145deg, rgba(234, 88, 12, 0.16), rgba(251, 146, 60, 0.1));
}

.composer-ref-card-media-icon {
  font-size: 18px;
  line-height: 1;
  font-weight: 700;
  color: rgba(15, 23, 42, 0.72);
}

.composer-ref-card.is-video-ref .composer-ref-card-media-icon,
.composer-ref-card.is-audio-ref .composer-ref-card-media-icon {
  color: rgba(15, 23, 42, 0.78);
}

.composer-ref-card.is-video-ref .composer-ref-card-thumb,
.composer-ref-card.is-audio-ref .composer-ref-card-thumb {
  cursor: pointer;
}

.composer-ref-card.is-video-ref,
.composer-ref-card.is-audio-ref {
  cursor: default;
}

.composer-ref-card-cert {
  position: absolute;
  top: 4px;
  left: 4px;
  z-index: 2;
  padding: 1px 4px;
  border-radius: 4px;
  font-size: 9px;
  line-height: 1;
  font-weight: 700;
  background: rgba(16, 185, 129, 0.92);
  color: #fff;
  pointer-events: none;
}

.composer-ref-card-pending .composer-ref-card-thumb {
  cursor: default;
  pointer-events: none;
}

.composer-ref-card-thumb-pending {
  position: relative;
}

.composer-ref-pending-preview {
  opacity: 0.55;
  filter: saturate(0.85);
}

.composer-ref-upload-spinner {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(255, 255, 255, 0.35);
}

.composer-ref-upload-spinner::after {
  content: '';
  width: 22px;
  height: 22px;
  border: 2px solid rgba(76, 125, 255, 0.25);
  border-top-color: var(--accent, #4c7dff);
  border-radius: 50%;
  animation: composer-ref-spin 0.75s linear infinite;
}

@keyframes composer-ref-spin {
  to { transform: rotate(360deg); }
}

.composer-ref-card-remove {
  position: absolute;
  top: -6px;
  right: -6px;
  z-index: 2;
  width: 18px;
  height: 18px;
  border: 1px solid rgba(255, 255, 255, 0.85);
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.82);
  color: #fff;
  cursor: pointer;
  line-height: 1;
  font-size: 13px;
  opacity: 0;
  transform: scale(0.85);
  transition: opacity 0.18s ease, transform 0.18s ease;
}

.composer-ref-stack.is-expanded .composer-ref-card-remove,
.composer-ref-stack:hover .composer-ref-card-remove,
.composer-ref-card:hover .composer-ref-card-remove {
  opacity: 1;
  transform: scale(1);
}

.composer-ref-add-card {
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  width: 58px;
  height: 58px;
  margin-left: 8px;
  border-radius: 12px;
  border: 1px dashed var(--border);
  background: var(--bg-2);
  color: var(--text-3);
  cursor: pointer;
  transition: border-color 0.2s ease, color 0.2s ease, background 0.2s ease;
}

.composer-ref-add-card:hover {
  border-color: rgba(76, 125, 255, 0.55);
  color: var(--accent-text);
  background: var(--accent-bg);
}

.composer-ref-add-icon {
  font-size: 20px;
  line-height: 1;
}

.composer-ref-add-label {
  font-size: 9px;
  line-height: 1.1;
  text-align: center;
  padding: 0 4px;
}

.composer-ref-hint {
  flex-shrink: 0;
  margin: 0;
  padding: 2px 14px 6px;
  font-size: 11px;
  line-height: 1.4;
  color: var(--text-2);
}

.composer-video-ref-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  padding: 0 14px 10px;
}

.composer-video-ref-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  max-width: 220px;
  padding: 6px 8px 6px 10px;
  border-radius: 10px;
  border: 1px solid var(--border);
  background: var(--bg-base);
  font-size: 12px;
  cursor: pointer;
}

.composer-video-ref-chip:hover {
  border-color: rgba(47, 109, 246, 0.4);
  background: rgba(47, 109, 246, 0.06);
}

.composer-video-ref-icon {
  flex-shrink: 0;
  font-size: 10px;
  color: var(--accent);
}

.composer-video-ref-label {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.composer-video-ref-remove {
  flex-shrink: 0;
  width: 20px;
  height: 20px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--text-dim);
  cursor: pointer;
  line-height: 1;
}

.composer-video-ref-remove:hover {
  background: var(--bg-hover);
  color: var(--text);
}

.composer-video-ref-chip-pending {
  opacity: 0.85;
}

.composer-video-ref-spinner {
  flex-shrink: 0;
  width: 14px;
  height: 14px;
}

.composer-input {
  width: 100%;
  flex: 1;
  min-height: 52px;
  max-height: 80px;
  resize: vertical;
  border: none;
  outline: none;
  background: transparent;
  color: var(--text-0);
  font-size: 14px;
  line-height: 1.6;
  padding: 12px 14px 14px;
  transition: min-height 0.22s ease;
}

.composer-prompt-editor {
  position: relative;
  flex: 1;
  min-height: 0;
  display: flex;
  width: 100%;
}

.composer-prompt-editable {
  position: relative;
  z-index: 1;
  white-space: pre-wrap;
  overflow-wrap: break-word;
  word-break: break-word;
  overflow-y: auto;
  scrollbar-gutter: stable;
  outline: none;
  cursor: text;
}

.composer-prompt-editable.is-empty:not(:focus)::before {
  content: attr(data-placeholder);
  color: var(--text-2);
  pointer-events: none;
}

.composer-prompt-editor.is-with-refs .composer-prompt-editable {
  padding-top: 8px;
}

.composer-input-wrap.is-prompt-expanded .composer-input {
  min-height: 168px;
  max-height: 480px;
}

.studio-composer.is-sidebar-layout {
  position: relative;
  bottom: auto;
  z-index: 0;
  height: 100%;
  min-height: 0;
  padding: 0;
  background: transparent;
  display: flex;
  flex-direction: column;
}

.studio-composer.is-sidebar-layout .composer-shell {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  border-radius: 16px;
  max-width: none;
  margin: 0;
  overflow: auto;
}

.studio-composer.is-sidebar-layout .composer-top-bar {
  flex-shrink: 0;
}

.studio-composer.is-sidebar-layout .composer-main {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.studio-composer.is-sidebar-layout .composer-input-wrap {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.studio-composer.is-sidebar-layout .composer-input-wrap.is-prompt-expanded {
  min-height: 0;
}

.studio-composer.is-sidebar-layout .composer-input {
  flex: 1;
  min-height: 0;
  max-height: none;
  resize: none;
}

.studio-composer.is-sidebar-layout .composer-toolbar {
  flex-shrink: 0;
  flex-wrap: nowrap;
  align-items: flex-end;
  gap: 10px;
}

.studio-composer.is-sidebar-layout .composer-options {
  flex: 1 1 auto;
  min-width: 0;
}

.studio-composer.is-sidebar-layout .composer-ref-hint {
  flex-shrink: 0;
}

.studio-composer.is-sidebar-layout .composer-ref-stack {
  flex-shrink: 0;
}

.studio-composer.is-sidebar-layout .composer-ref-stack.is-ref-grid {
  padding-right: 10px;
}

.studio-composer.is-sidebar-layout .composer-ref-stack.is-ref-grid .composer-ref-card {
  width: 52px;
  height: 52px;
}

.studio-composer.is-sidebar-layout .composer-ref-stack.is-ref-grid .composer-ref-add-card {
  width: 52px;
  height: 52px;
}

.studio-composer.is-sidebar-layout .composer-ref-stack:not(.is-ref-grid) {
  overflow-x: auto;
  scrollbar-width: thin;
  padding-bottom: 6px;
}

.composer-input-wrap:focus-within {
  border-color: rgba(76, 125, 255, 0.45);
  box-shadow: 0 0 0 3px rgba(76, 125, 255, 0.12);
}

.composer-project-head {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  margin-bottom: 10px;
}

.composer-project-title {
  font-size: 12px;
  font-weight: 700;
  color: var(--text-1);
  white-space: nowrap;
}

.composer-bind-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 0;
}

.composer-pick-btn {
  position: relative;
}

.composer-pick-count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 18px;
  height: 18px;
  margin-left: 6px;
  padding: 0 5px;
  border-radius: 999px;
  background: var(--primary);
  color: #fff;
  font-size: 11px;
}

.composer-bound-summary {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 0;
}

.composer-bound-chip {
  padding: 4px 10px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: var(--bg-2);
  color: var(--text-2);
  font-size: 11px;
  cursor: pointer;
}

.composer-bound-chip:hover {
  border-color: rgba(239, 83, 80, 0.45);
  color: var(--text-1);
}

.composer-bind-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  margin-bottom: 8px;
}

.composer-bind-label {
  width: 36px;
  flex-shrink: 0;
  font-size: 11px;
  color: var(--text-dim);
}

.composer-bind-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  flex: 1;
}

.composer-bind-pill {
  border: 1px solid var(--border);
  background: var(--bg-2);
  color: var(--text-2);
  border-radius: 999px;
  padding: 4px 10px;
  font-size: 11px;
  cursor: pointer;
}

.composer-bind-pill.active {
  border-color: var(--accent);
  background: var(--accent-bg);
  color: var(--accent-text);
}

.composer-pill-x {
  margin-left: 2px;
  opacity: 0.75;
  font-weight: 700;
}

.composer-scene-select {
  min-width: 180px;
}

.composer-linked-refs {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 8px;
}

.composer-linked-ref {
  position: relative;
  width: 64px;
}

.composer-linked-ref.clickable {
  cursor: zoom-in;
}

.composer-linked-ref.clickable:hover img {
  border-color: var(--accent);
  box-shadow: 0 0 0 2px rgba(76, 125, 255, 0.18);
}

.composer-linked-ref img,
.composer-linked-ref-empty {
  width: 64px;
  height: 64px;
  border-radius: 10px;
  object-fit: cover;
  border: 1px solid var(--border);
  display: block;
}

.composer-linked-ref-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 11px;
  color: var(--text-3);
  background: var(--bg-2);
}

.composer-linked-ref.missing .composer-linked-ref-empty,
.composer-linked-ref.missing img {
  border-color: rgba(239, 83, 80, 0.45);
}

.composer-linked-ref-meta {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin-top: 4px;
  font-size: 10px;
  color: var(--text-2);
  line-height: 1.2;
}

.composer-linked-ref-remove {
  position: absolute;
  top: 2px;
  right: 2px;
  z-index: 2;
  width: 18px;
  height: 18px;
  border: none;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.65);
  color: #fff;
  cursor: pointer;
  line-height: 1;
  font-size: 14px;
}

.composer-input::placeholder { color: var(--text-3); }

.composer-mention-menu {
  position: absolute;
  left: 0;
  right: 0;
  bottom: calc(100% + 8px);
  max-height: 240px;
  overflow: auto;
  border-radius: 12px;
  border: 1px solid var(--border);
  background: var(--bg-1);
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.28);
  padding: 6px;
  z-index: 30;
}

.composer-mention-menu-portal {
  position: fixed;
  left: auto;
  right: auto;
  bottom: auto;
  z-index: 12000;
}

.composer-mention-item {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px;
  border: none;
  border-radius: 10px;
  background: transparent;
  cursor: pointer;
  text-align: left;
}

.composer-mention-item:hover {
  background: var(--bg-hover);
}

.composer-mention-item img,
.composer-mention-thumb-empty {
  width: 36px;
  height: 36px;
  border-radius: 8px;
  object-fit: cover;
  flex-shrink: 0;
  border: 1px solid var(--border);
}

.composer-mention-thumb-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--bg-2);
  color: var(--text-3);
  font-size: 12px;
}

.composer-mention-copy {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.composer-mention-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--text-0);
}

.composer-toolbar {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.composer-options {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  min-width: 0;
}

.composer-option {
  display: flex;
  align-items: center;
  gap: 6px;
}

.composer-option-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--text-dim);
  white-space: nowrap;
}

.composer-select {
  max-width: 140px;
  padding: 5px 8px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--bg-2);
  color: var(--text-1);
  font-size: 11px;
}

.composer-pills {
  display: inline-flex;
  gap: 4px;
  padding: 2px;
  border-radius: 999px;
  background: var(--bg-2);
  border: 1px solid var(--border);
}

.composer-pills-official {
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  padding: 4px 8px 4px 6px;
}

.composer-pills-official .composer-option-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--text-dim);
  padding: 0 2px;
  white-space: nowrap;
}

.composer-pill-model {
  font-weight: 600;
}

.composer-pill {
  border: none;
  background: transparent;
  color: var(--text-dim);
  font-size: 11px;
  padding: 4px 10px;
  border-radius: 999px;
  cursor: pointer;
}

.composer-pill.active {
  background: var(--accent-bg);
  color: var(--accent-text);
}

.composer-duration-range {
  display: inline-flex;
  align-items: center;
  padding: 0;
  border: none;
  background: transparent;
}

.composer-duration-select {
  min-width: 72px;
  padding: 4px 24px 4px 10px;
  font-size: 12px;
  font-weight: 600;
  border-radius: 999px;
}

.composer-upload-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 10px;
  border-radius: 999px;
  border: 1px dashed var(--border);
  background: transparent;
  color: var(--text-2);
  font-size: 11px;
  cursor: pointer;
}

.composer-submit {
  flex-shrink: 0;
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  border: none;
  border-radius: 999px;
  padding: 10px 22px;
  font-size: 13px;
  font-weight: 700;
  color: #fff;
  cursor: pointer;
  background: linear-gradient(135deg, #4c7dff 0%, #7c4dff 100%);
  box-shadow: 0 8px 24px rgba(76, 125, 255, 0.35);
}

a.composer-submit-cta {
  text-decoration: none;
  box-sizing: border-box;
  text-align: center;
  line-height: 1.25;
}

.composer-submit-cost {
  font-size: 10px;
  font-weight: 500;
  opacity: 0.88;
  display: inline-flex;
  align-items: baseline;
  gap: 4px;
}

.composer-submit-cost-list {
  opacity: 0.65;
  text-decoration: line-through;
  font-weight: 400;
}

.composer-submit:disabled {
  opacity: 0.55;
  cursor: not-allowed;
  box-shadow: none;
}

@media (max-width: 760px) {
  .studio-composer { padding: 0 12px 12px; }
  .composer-ref-stack:not(.is-ref-grid) {
    overflow-x: auto;
    scrollbar-width: thin;
    padding-bottom: 4px;
  }
  .composer-ref-card {
    --ref-overlap: -28px;
  }
  .composer-ref-stack.is-expanded .composer-ref-card,
  .composer-ref-stack:hover .composer-ref-card {
    margin-left: 6px;
  }
  .composer-toolbar { flex-direction: column; align-items: stretch; }
  .composer-submit { width: 100%; }
  .composer-input {
    min-height: 48px;
    max-height: 72px;
  }
  .composer-input-wrap.is-prompt-expanded .composer-input {
    min-height: 140px;
    max-height: 360px;
  }
}

.composer-image-preview {
  position: fixed;
  inset: 0;
  z-index: 100;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: rgba(18, 24, 34, 0.68);
  backdrop-filter: blur(10px);
}

.composer-image-preview-dialog {
  width: min(960px, calc(100vw - 48px));
  max-height: calc(100vh - 48px);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.composer-image-preview-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 16px;
  border-bottom: 1px solid var(--border);
}

.composer-image-preview-title {
  font-size: 14px;
  font-weight: 700;
}

.composer-image-preview-body {
  padding: 16px;
  overflow: auto;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--bg-2);
}

.composer-image-preview-body img {
  max-width: 100%;
  max-height: calc(100vh - 160px);
  object-fit: contain;
  border-radius: 8px;
}

.composer-video-preview-dialog {
  width: min(960px, 100%);
}

.composer-video-preview-body video {
  width: 100%;
  max-height: calc(100vh - 160px);
  border-radius: 8px;
  background: #000;
}

.composer-audio-preview-dialog {
  width: min(560px, 100%);
}

.composer-audio-preview-body {
  padding: 8px 0 4px;
}

.composer-audio-preview-body audio {
  width: 100%;
}

.composer-bound-chip-voice {
  max-width: 160px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>

<style>
::highlight(prompt-ref-tags) {
  color: var(--accent, #4c7dff);
  background: transparent;
}

.composer-mention-menu-portal {
  position: fixed !important;
  z-index: 12000 !important;
}
</style>
