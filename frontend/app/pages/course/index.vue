<template>
  <div class="course-page">
    <header class="course-topbar">
      <div class="course-topbar-copy">
        <p class="course-kicker">{{ topbarKicker }}</p>
        <h1 class="course-title">{{ topbarTitle }}</h1>
        <p class="course-topbar-meta">
          <template v-if="enrollment?.track_short_label || enrollment?.track_label">
            {{ enrollment.track_short_label || enrollment.track_label }}
            ·
          </template>
          已完成 {{ overview?.stats?.completed_days || 0 }} 天
          · 已交 {{ overview?.stats?.submitted_tasks || 0 }}
          <template v-if="enrollment?.start_date"> · 开课 {{ enrollment.start_date }}</template>
        </p>
      </div>
      <div class="course-topbar-actions">
        <NuxtLink to="/script-assistant" class="btn btn-primary btn-sm">剧本助手</NuxtLink>
        <div v-if="overview?.is_instructor" class="course-mode-tabs">
          <button type="button" class="mode-tab" :class="{ on: viewMode === 'mine' }" @click="viewMode = 'mine'">我的课程</button>
          <button type="button" class="mode-tab" :class="{ on: viewMode === 'instructor' }" @click="openInstructor">讲师工作台</button>
        </div>
      </div>
    </header>

    <p v-if="loadError" class="course-error">{{ loadError }}</p>
    <p v-else-if="loading" class="course-loading">加载课程中…</p>

    <template v-else-if="overview">
      <section v-if="viewMode === 'instructor'" class="card instructor-panel">
        <div class="section-head">
          <h2>讲师工作台</h2>
          <p>本站管理员 /「实战营」团队管理员可查看全部学员作品与全部日期课程</p>
        </div>
        <p v-if="instructorError" class="course-error">{{ instructorError }}</p>
        <p v-else-if="instructorLoading" class="dim">加载学员列表…</p>
        <div v-else class="instructor-layout">
          <aside class="student-list">
            <button
              v-for="s in instructorStudents"
              :key="s.user_id"
              type="button"
              class="student-row"
              :class="{ on: instructorStudentId === s.user_id }"
              @click="selectInstructorStudent(s.user_id)"
            >
              <strong>{{ s.display_name }}</strong>
              <span>{{ s.username }} · {{ s.track_short_label || '1个月班' }} · D{{ s.current_day }} · 已交 {{ s.submitted_tasks }} · 完成 {{ s.completed_days }} 天</span>
            </button>
            <p v-if="!instructorStudents.length" class="dim">暂无报名学员</p>
          </aside>
          <div class="student-works">
            <p v-if="!instructorStudentId" class="dim">请选择左侧学员查看作品</p>
            <template v-else>
              <div class="instructor-view-tabs">
                <button type="button" class="day-pill" :class="{ on: instructorViewTab === 'day' }" @click="instructorViewTab = 'day'">按日作业</button>
                <button type="button" class="day-pill" :class="{ on: instructorViewTab === 'videos' }" @click="openInstructorVideos">全部生成视频</button>
              </div>

              <template v-if="instructorViewTab === 'videos'">
                <h3>{{ instructorStudentMeta?.display_name || '学员' }} · 近期生成</h3>
                <p v-if="instructorVideosLoading" class="dim">加载视频中…</p>
                <div v-else-if="instructorVideos.length" class="day-video-grid">
                  <article v-for="clip in instructorVideos" :key="clip.id" class="day-video-card">
                    <video
                      v-if="clipPlayUrl(clip)"
                      class="day-video-player"
                      :src="clipPlayUrl(clip)"
                      controls
                      preload="metadata"
                      playsinline
                    />
                    <div v-else class="day-video-placeholder">无预览</div>
                    <div class="day-video-meta">
                      <strong>#{{ clip.id }}</strong>
                      <span v-if="clip.duration">{{ clip.duration }}s</span>
                      <button type="button" class="day-video-open" @click="openClipPreview(clip, instructorStudentMeta?.display_name)">查看完整</button>
                    </div>
                    <button
                      type="button"
                      class="day-video-prompt day-video-prompt-btn"
                      title="点击查看视频与完整提示词"
                      @click="openClipPreview(clip, instructorStudentMeta?.display_name)"
                    >{{ clip.prompt || '（无提示词）' }}</button>
                  </article>
                </div>
                <p v-else class="dim">该学员暂无已完成的生成视频</p>
              </template>

              <template v-else-if="instructorDay">
                <div class="instructor-day-bar">
                  <button
                    v-for="d in (instructorOverview?.days || [])"
                    :key="d.day"
                    type="button"
                    class="day-pill"
                    :class="{ on: instructorDayNum === d.day }"
                    @click="loadInstructorDay(d.day)"
                  >
                    {{ dayOrdinalLabel(d.day) }}
                  </button>
                </div>
                <h3>{{ instructorDay.title }}</h3>
                <p class="dim">{{ instructorStudentMeta?.display_name }} · {{ instructorDay.calendar_date || '' }}</p>
                <p v-if="instructorDay.progress?.grade_enabled" class="dim">
                  评级 {{ gradeLabel(instructorDay.progress?.grade) }}
                  · 必做 {{ instructorDay.progress?.required_done || 0 }}/{{ instructorDay.progress?.required_total || 0 }}
                  · 选做 {{ instructorDay.progress?.optional_done || 0 }}/{{ instructorDay.progress?.optional_total || 0 }}
                </p>
                <div v-for="task in instructorDay.tasks || []" :key="task.key" class="instructor-task">
                  <div class="instructor-task-head">
                    <strong>
                      <span v-if="instructorDay.progress?.grade_enabled" class="dim">{{ task.tier === 'optional' ? '选做' : '必做' }} · </span>
                      {{ task.title }}
                    </strong>
                    <span v-if="task.requires_homework === false" class="dim">练习 · 不用交</span>
                    <span v-else :class="{ on: task.counts_as_done || task.submitted }">{{ taskStatusLabel(task) }}</span>
                  </div>
                  <div v-if="task.submission?.resources?.length" class="submitted-media-grid">
                    <article v-for="res in task.submission.resources" :key="res.id" class="submitted-media-card">
                      <video
                        v-if="isVideoKind(res.kind) && mediaPlayUrl(res.media_url)"
                        class="submitted-media-player"
                        :src="mediaPlayUrl(res.media_url)"
                        controls
                        playsinline
                        preload="metadata"
                      />
                      <img
                        v-else-if="isImageKind(res.kind) && mediaPlayUrl(res.media_url)"
                        class="submitted-media-player"
                        :src="mediaPlayUrl(res.media_url)"
                        alt=""
                      />
                      <audio
                        v-else-if="isAudioKind(res.kind) && mediaPlayUrl(res.media_url)"
                        class="submitted-media-audio"
                        :src="mediaPlayUrl(res.media_url)"
                        controls
                        preload="metadata"
                      />
                      <div v-else class="submitted-media-placeholder">{{ res.label }}</div>
                      <div class="submitted-media-meta">
                        <strong>{{ res.label }}</strong>
                        <span v-if="res.duration">{{ res.duration }}s</span>
                        <button
                          v-if="res.prompt"
                          type="button"
                          class="day-video-open"
                          @click="openClipPreview(res, instructorStudentMeta?.display_name)"
                        >查看完整</button>
                      </div>
                      <button
                        v-if="res.prompt"
                        type="button"
                        class="day-video-prompt day-video-prompt-btn"
                        title="点击查看完整提示词"
                        @click="openClipPreview(res, instructorStudentMeta?.display_name)"
                      >{{ res.prompt }}</button>
                    </article>
                  </div>
                  <p v-else-if="task.requires_homework === false" class="dim">练习任务，不用交作业</p>
                  <p v-else class="dim">暂无提交素材</p>
                  <div v-if="task.submitted && task.requires_homework !== false" class="instructor-review">
                    <label class="instructor-review-label">作业点评</label>
                    <textarea
                      v-model="task.review_note"
                      class="instructor-review-input"
                      rows="2"
                      maxlength="500"
                      placeholder="批注（选填，学员可见）"
                    />
                    <div class="instructor-review-opts">
                      <button
                        type="button"
                        class="review-opt match"
                        :class="{ on: task.review_match === 'match' }"
                        :disabled="reviewingKey === taskKeyId(instructorDayNum, task.key)"
                        @click="saveInstructorReview(task, 'match')"
                      >与课程相符</button>
                      <button
                        type="button"
                        class="review-opt mismatch"
                        :class="{ on: task.review_match === 'mismatch' }"
                        :disabled="reviewingKey === taskKeyId(instructorDayNum, task.key)"
                        @click="saveInstructorReview(task, 'mismatch')"
                      >与课程不符</button>
                    </div>
                    <p v-if="task.review_match" class="instructor-review-state" :class="task.review_match">
                      学员将看到：{{ reviewMatchLabel(task.review_match) }}
                    </p>
                  </div>
                </div>
              </template>
              <p v-else-if="instructorStudentLoading" class="dim">加载作品中…</p>
            </template>
          </div>
        </div>
      </section>

      <template v-else>
      <section v-if="bingeUnlock?.enabled && bingeUnlock?.message" class="course-binge-banner card">
        <strong>加速学习（前{{ bingeUnlock.through_day || 10 }}天）</strong>
        <p>{{ bingeUnlock.message }}</p>
      </section>

      <section v-if="schedulePause?.message" class="course-pause-banner card">
        <strong>{{ schedulePause.today_paused ? '课程暂停中' : '开课日历安排' }}</strong>
        <p>{{ schedulePause.message }}</p>
      </section>

      <section v-if="overview.backlog?.locked && overview.backlog?.message" class="course-backlog-banner card">
        <strong>学习进度提醒</strong>
        <p>{{ overview.backlog.message }}</p>
      </section>

      <nav class="course-week" aria-label="本周课表">
        <button
          v-for="d in weekDays"
          :key="d.day"
          type="button"
          class="week-cell"
          :class="{
            today: d.day === enrollment?.current_day,
            unlocked: d.unlocked !== false,
            locked: d.unlocked === false,
            backlog: d.lock_kind === 'backlog',
            done: dayLearnDone(d),
            active: selectedDay === d.day,
          }"
          :title="dayCellTitle(d)"
          @click="selectDay(d.day)"
        >
          <span class="week-num">{{ dayOrdinalLabel(d.day) }}</span>
          <span class="week-state">{{ d.day === enrollment?.current_day ? '今天' : (dayLearnDone(d) ? '已完成' : (d.unlocked === false ? '待解锁' : '已开课')) }}</span>
        </button>
      </nav>

      <div class="course-main">
        <section class="course-detail card">
          <template v-if="activeDay && activeDay.unlocked === false">
            <div class="locked-panel" :class="{ backlog: activeDay.lock_kind === 'backlog' }">
              <p class="detail-eyebrow">{{ dayOrdinalLabel(activeDay.day) }}</p>
              <h2>{{ activeDay.lock_kind === 'backlog' ? '已累计2天未完成。请先完成' : '尚未开课' }}</h2>
              <p class="locked-msg">
                {{ activeDay.locked_reason || '开课日才会开放完整任务与剧本，请先完成当天及以前的作业。' }}
              </p>
              <p v-if="activeDay.lock_kind === 'backlog' && overview?.backlog?.incomplete_days?.length" class="dim">
                待补完成：第 {{ overview.backlog.incomplete_days.slice(0, 2).join('、') }} 天
              </p>
              <p v-else-if="activeDay.calendar_date" class="dim">预计开课日：{{ activeDay.calendar_date }}</p>
            </div>
          </template>
          <template v-else-if="activeDay && (activeDay.tasks?.length || activeDay.day_requirement)">
            <div class="detail-head">
              <div>
                <p class="detail-eyebrow">
                  {{ activeDay.is_today ? '今日课程' : dayOrdinalLabel(activeDay.day) }}
                  <span v-if="activeDay.is_future && activeDay.can_submit === false" class="diff-pill">讲师预览</span>
                  <span v-if="activeDay.calendar_date" class="theme-pill">{{ activeDay.calendar_date }}</span>
                  <span v-if="activeDay.theme" class="theme-pill">{{ themeLabel(activeDay.theme) }}</span>
                  <span class="diff-pill">难度 {{ activeDay.difficulty }}/5</span>
                  <span class="diff-pill">{{ activeDay.tasks?.length || activeDay.task_count || 0 }} 个任务</span>
                </p>
                <h2>{{ displayCourseTitle(activeDay.title) }}</h2>
                <div v-if="activeDay.summary" class="day-purpose">
                  <strong>今日学习目的</strong>
                  <p class="detail-summary">{{ activeDay.summary }}</p>
                </div>
                <div v-if="activeDay.materials?.length || activeDay.materials_note" class="day-materials">
                  <strong>今日资料（点击下载）</strong>
                  <div v-if="activeDay.materials?.length" class="day-materials-row">
                    <a
                      v-for="(mat, matIdx) in activeDay.materials"
                      :key="mat.url || matIdx"
                      class="btn btn-sm btn-primary"
                      :href="mat.url"
                      :download="mat.filename || true"
                      target="_blank"
                      rel="noopener noreferrer"
                    >{{ mat.title || mat.filename || '下载资料' }}</a>
                  </div>
                  <pre v-if="activeDay.materials_note" class="day-materials-note">{{ activeDay.materials_note }}</pre>
                </div>
                <div v-if="activeDay.examples?.length" class="day-examples">
                  <strong>{{ examplesHeading(activeDay) }}</strong>
                  <div v-for="grp in groupedExamples(activeDay.examples)" :key="grp.name" class="day-example-group">
                    <p v-if="grp.name" class="day-example-group-title">{{ grp.name }}</p>
                    <div class="day-examples-grid">
                    <figure
                      v-for="(ex, exIdx) in grp.items"
                      :key="ex.video_url || ex.image_url || exIdx"
                      class="day-example-card"
                    >
                      <button type="button" class="day-example-link" @click="openExample(ex)">
                        <img v-if="ex.thumb_url || ex.image_url" :src="ex.thumb_url || ex.image_url" :alt="ex.title" loading="lazy" />
                        <span v-else class="day-example-placeholder">{{ ex.title }}</span>
                        <span v-if="ex.video_url" class="day-example-play">示范片</span>
                      </button>
                      <figcaption>
                        <span class="day-example-title">{{ ex.title }}</span>
                        <span v-if="ex.caption" class="day-example-caption">{{ ex.caption }}</span>
                      </figcaption>
                    </figure>
                    </div>
                  </div>
                </div>
                <div v-if="activeDay.day_requirement" class="day-req">
                  <strong>当天总要求</strong>
                  <p>{{ activeDay.day_requirement }}</p>
                </div>
                <div v-if="activeDay.focus?.length" class="focus-row">
                  <span v-for="f in activeDay.focus" :key="f" class="focus-tag">{{ f }}</span>
                </div>
                <section
                  v-if="month2Preview && (activeDay.day === 30 || activeDay.day === 29)"
                  class="month2-preview"
                >
                  <header class="month2-preview-head">
                    <p class="detail-eyebrow">续学吸引</p>
                    <h3>{{ month2Preview.headline || 'AI漫剧进阶班' }}</h3>
                    <p>{{ month2Preview.pitch || '升级2个月班，从第31天接进阶课表。' }}</p>
                    <p class="dim">{{ month2Preview.track_label || '2个月班' }} · 第{{ month2Preview.day_from || 31 }}–{{ month2Preview.day_to || 60 }}天</p>
                  </header>
                  <a
                    class="month2-poster-link"
                    :href="month2PosterUrl"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <img
                      class="month2-poster"
                      :src="month2PosterUrl"
                      alt="AI漫剧进阶班宣传海报"
                      loading="lazy"
                    />
                  </a>
                </section>
              </div>
              <div class="detail-progress-ring" :style="{ '--p': progressPct(activeDay) }">
                <span v-if="activeDay.progress?.grade_enabled">
                  {{ activeDay.progress?.required_done || 0 }}/{{ activeDay.progress?.required_total || 0 }}
                </span>
                <span v-else>{{ activeDay.progress?.done || 0 }}/{{ activeDay.progress?.total || 0 }}</span>
              </div>
            </div>

            <div v-if="activeDay.progress?.grade_enabled" class="day-grade-banner" :class="gradeClass(activeDay.progress?.grade)">
              <div class="day-grade-main">
                <strong>今日评级 · {{ gradeLabel(activeDay.progress?.grade) }}</strong>
                <span>
                  必做 {{ activeDay.progress?.required_done || 0 }}/{{ activeDay.progress?.required_total || 0 }}
                  · 选做 {{ activeDay.progress?.optional_done || 0 }}/{{ activeDay.progress?.optional_total || 0 }}
                </span>
              </div>
              <p v-if="gradeHint(activeDay.progress)" class="day-grade-hint">{{ gradeHint(activeDay.progress) }}</p>
            </div>

            <section class="day-videos">
              <div class="day-videos-head">
                <h3>当天本账号生成的视频</h3>
                <button type="button" class="btn btn-sm" :disabled="videosLoading" @click="refreshDayVideos">
                  {{ videosLoading ? '刷新中…' : '刷新' }}
                </button>
              </div>
              <p class="day-videos-meta">
                日历日 {{ activeDay.day_videos?.date || activeDay.calendar_date || '—' }}
                · 共 {{ dayVideoItems.length }} 条
              </p>
              <div v-if="dayVideoItems.length" class="day-video-grid">
                <article v-for="clip in dayVideoItems" :key="clip.id" class="day-video-card">
                  <video
                    v-if="clipPlayUrl(clip) && clip.status === 'completed'"
                    class="day-video-player"
                    :src="clipPlayUrl(clip)"
                    controls
                    preload="metadata"
                    playsinline
                  />
                  <div v-else class="day-video-placeholder">{{ clipPlayPlaceholder(clip) }}</div>
                  <div class="day-video-meta">
                    <strong>#{{ clip.id }}</strong>
                    <span v-if="clip.duration">{{ clip.duration }}s</span>
                    <span>{{ statusLabel(clip.status) }}</span>
                    <button type="button" class="day-video-open" @click="openClipPreview(clip)">查看完整</button>
                  </div>
                  <button
                    type="button"
                    class="day-video-prompt day-video-prompt-btn"
                    title="点击查看视频与完整提示词"
                    @click="openClipPreview(clip)"
                  >{{ clip.prompt || '（无提示词）' }}</button>
                </article>
              </div>
              <p v-else class="dim day-videos-empty">这一天还没有本账号生成的视频。去完成下方任务后，成片会自动出现在这里。</p>
            </section>

            <div class="task-list">
              <template v-for="(task, idx) in activeDisplayTasks" :key="task.key">
              <h3
                v-if="activeDay.progress?.grade_enabled && idx === 0"
                class="task-tier-heading"
              >必做 · 交齐即合格（B）</h3>
              <h3
                v-else-if="isFirstOptionalTask(task, idx)"
                class="task-tier-heading optional"
              >选做 · 满4条 A · 满8条 A+</h3>
              <article
                class="task-card"
                :class="{
                  done: task.counts_as_done || (task.submitted && !task.auto_check_enabled),
                  optional: task.tier === 'optional',
                }"
              >
                <div class="task-top">
                  <div>
                    <p class="task-type">
                      {{ taskOrderLabel(task, idx) }}
                      · {{ typeLabel(task.type) }}<span v-if="task.style"> · {{ styleLabel(task.style) }}</span>
                    </p>
                    <h3>{{ task.title }}</h3>
                    <p class="task-brief">{{ task.brief }}</p>
                  </div>
                  <span
                    class="task-status"
                    :class="{
                      on: task.counts_as_done || task.requires_homework === false,
                      checking: task.submission?.status === 'checking',
                      revise: task.submission?.status === 'needs_revision',
                    }"
                  >{{ task.requires_homework === false ? '练习 · 不用交' : taskStatusLabel(task) }}</span>
                </div>
                <div
                  v-if="task.submission?.status === 'checking'"
                  class="student-review-hint checking"
                >
                  <strong>{{ task.submission.check_message || '作业检查中' }}</strong>
                  <p>通过后会计入今日进度；可稍后再刷新查看结果。</p>
                </div>
                <div
                  v-else-if="task.submission?.status === 'needs_revision'"
                  class="student-review-hint mismatch"
                >
                  <strong>请再交一版</strong>
                  <p>{{ task.submission.check_message || task.submission.review_note || '请对照本条练习要点修改后重交。' }}</p>
                </div>
                <div
                  v-else-if="task.submitted && task.submission?.review_match"
                  class="student-review-hint"
                  :class="task.submission.review_match"
                >
                  <strong>{{ reviewMatchLabel(task.submission.review_match) }}</strong>
                  <p v-if="task.submission.review_note">{{ task.submission.review_note }}</p>
                </div>

                <div v-if="task.requirement" class="task-req">
                  <strong>剧本 / 要求</strong>
                  <pre class="task-req-body">{{ task.requirement }}</pre>
                </div>

                <div v-if="task.source_link" class="prompt-box source-link-box">
                  <div class="prompt-box-head">
                    <span>抖音原片链接（一键复制）</span>
                    <button type="button" class="btn btn-sm" @click="copySourceLink(task.source_link)">复制</button>
                  </div>
                  <pre class="source-link-text">{{ task.source_link }}</pre>
                </div>

                <div v-if="task.starter_prompt" class="prompt-box">
                  <div class="prompt-box-head">
                    <span>推荐提示词（复制到本站生成）</span>
                    <button type="button" class="btn btn-sm" @click="copyPrompt(task.starter_prompt)">复制</button>
                  </div>
                  <pre>{{ task.starter_prompt }}</pre>
                </div>

                <div v-if="task.submission?.resources?.length" class="submitted-media">
                  <div class="submitted-media-head">{{ task.submission?.status === 'needs_revision' ? '上次提交素材' : '已提交素材' }}</div>
                  <div class="submitted-media-grid">
                    <article
                      v-for="res in task.submission.resources"
                      :key="`${task.key}-${res.id}`"
                      class="submitted-media-card"
                    >
                      <video
                        v-if="isVideoKind(res.kind) && mediaPlayUrl(res.media_url)"
                        class="submitted-media-player"
                        :src="mediaPlayUrl(res.media_url)"
                        controls
                        playsinline
                        preload="metadata"
                      />
                      <img
                        v-else-if="isImageKind(res.kind) && mediaPlayUrl(res.media_url)"
                        class="submitted-media-player"
                        :src="mediaPlayUrl(res.media_url)"
                        alt=""
                      />
                      <audio
                        v-else-if="isAudioKind(res.kind) && mediaPlayUrl(res.media_url)"
                        class="submitted-media-audio"
                        :src="mediaPlayUrl(res.media_url)"
                        controls
                        preload="metadata"
                      />
                      <div v-else class="submitted-media-placeholder">{{ res.label || `#${res.id}` }}</div>
                      <div class="submitted-media-meta">
                        <strong>{{ res.label || `#${res.id}` }}</strong>
                        <span v-if="res.duration">{{ res.duration }}s</span>
                      </div>
                    </article>
                  </div>
                </div>

                <p class="lock-in">{{ task.lock_in }}</p>

                <div class="task-actions">
                  <NuxtLink :to="task.deep_link" class="btn btn-primary btn-sm">去生成</NuxtLink>
                  <button
                    v-if="task.requires_homework !== false"
                    type="button"
                    class="btn btn-sm"
                    :disabled="!dayCanSubmit || submittingKey === taskKeyId(activeDay.day, task.key)"
                    :title="dayCanSubmit ? '' : '未到开课日，暂不可交作业'"
                    @click="openSubmit(activeDay.day, task)"
                  >
                    {{ !dayCanSubmit ? '未开课' : submitActionLabel(task) }}
                  </button>
                </div>
              </article>
              </template>
            </div>
          </template>

          <template v-else>
            <p class="dim">请选择课表中的一天</p>
          </template>
        </section>

        <aside class="course-side">
          <section class="card side-card">
            <h3>排行榜</h3>
            <p class="side-desc">「实战营」团队 · 按已交任务数
              <span v-if="isInstructor"> · 点击姓名可查看作品</span>
            </p>
            <ol v-if="leaderboard.length" class="lb-list">
              <li v-for="row in leaderboard" :key="row.user_id" :class="{ me: row.username === user?.username }">
                <span class="lb-rank">{{ row.rank }}</span>
                <button
                  v-if="isInstructor"
                  type="button"
                  class="lb-name lb-name-btn"
                  :title="`查看 ${row.display_name} 的作品`"
                  @click="openInstructorFromLeaderboard(row.user_id)"
                >{{ row.display_name }}</button>
                <span v-else class="lb-name">{{ row.display_name }}</span>
                <span class="lb-score">{{ row.submitted_tasks }} 题 · D{{ row.current_day }}</span>
              </li>
            </ol>
            <p v-else class="dim">实战营团队暂无成员</p>
          </section>

        </aside>
      </div>

      <details class="course-more card">
        <summary>三大阶段总览</summary>
        <p class="course-more-hint">第8天：4×15s + 末条勾选2×15s；其后多数日 4×15s + 1×30s</p>
        <div class="phase-grid">
          <article
            v-for="phase in (overview.course?.phases || fallbackPhases)"
            :key="phase.id"
            class="phase-card"
            :class="`phase-${phase.id}`"
          >
            <header class="phase-card-head">
              <span class="phase-days">{{ phase.days }}</span>
              <h3>{{ phase.name }}</h3>
            </header>
            <p class="phase-goal">{{ phase.goal }}</p>
            <ul class="phase-topics">
              <li v-for="(t, ti) in phase.topics" :key="ti">{{ t }}</li>
            </ul>
          </article>
        </div>
      </details>

      <details class="course-more card">
        <summary>{{ overview.course?.total_days || 30 }} 日课表<span v-if="enrollment?.track_short_label"> · {{ enrollment.track_short_label }}</span></summary>
        <p class="course-more-hint">
          <template v-if="isInstructor">讲师可预览全部日期课程；学员仅当天及以前可交作业</template>
          <template v-else>仅当天及以前可查看任务详情并交作业；之后日程待解锁</template>
        </p>
        <div class="day-grid">
          <button
            v-for="d in overview.days"
            :key="d.day"
            type="button"
            class="day-cell"
            :class="{
              today: d.day === enrollment?.current_day,
              unlocked: d.unlocked !== false,
              locked: d.unlocked === false,
              backlog: d.lock_kind === 'backlog',
              done: dayLearnDone(d),
              active: selectedDay === d.day,
            }"
            :title="dayCellTitle(d)"
            @click="selectDay(d.day)"
          >
            <div class="day-cell-top">
              <span class="day-num">{{ dayOrdinalLabel(d.day) }}</span>
              <div class="day-badges" aria-hidden="true">
                <span class="day-badge" :class="`open-${dayOpenStatus(d)}`">{{ dayOpenLabel(d) }}</span>
                <span class="day-badge" :class="`learn-${dayLearnDone(d) ? 'done' : 'todo'}`">{{ dayLearnDone(d) ? '已完成' : '未完成' }}</span>
              </div>
            </div>
            <span class="day-label">{{ d.lock_kind === 'backlog' ? '请先完成' : (d.unlocked === false ? '待解锁' : displayCourseTitle(d.title)) }}</span>
            <span v-if="d.unlocked !== false && d.can_submit !== false && d.progress" class="day-progress">
              <template v-if="d.progress.grade_enabled">
                {{ d.progress.grade || '—' }} · {{ d.progress.required_done || 0 }}/{{ d.progress.required_total || 0 }}
              </template>
              <template v-else>{{ d.progress.done }}/{{ d.progress.total }}</template>
            </span>
            <span v-else-if="d.unlocked !== false && d.is_future" class="day-progress muted">预览</span>
            <span v-else-if="d.lock_kind === 'backlog'" class="day-progress muted">补课锁</span>
            <span v-else class="day-progress muted">待解锁</span>
          </button>
        </div>
      </details>
      </template>
    </template>

    <div v-if="examplePreview" class="modal-mask" @click.self="closeExample">
      <div class="modal-card example-modal-card">
        <header class="modal-head">
          <h3>{{ examplePreview.title || '教材示例' }}</h3>
          <button type="button" class="btn btn-sm" @click="closeExample">关闭</button>
        </header>
        <video
          v-if="examplePreview.video_url"
          class="example-modal-video"
          :src="examplePreview.video_url"
          :poster="examplePreview.image_url || examplePreview.thumb_url"
          controls
          playsinline
          preload="metadata"
        />
        <a
          v-else-if="examplePreview.image_url"
          class="example-modal-img-link"
          :href="examplePreview.image_url"
          target="_blank"
          rel="noopener noreferrer"
          title="点击查看原图"
        >
          <img
            class="example-modal-img"
            :src="examplePreview.image_url"
            :alt="examplePreview.title"
          />
        </a>
        <p v-if="examplePreview.caption" class="example-modal-caption">{{ examplePreview.caption }}</p>
        <div v-if="examplePreview.prompt" class="example-prompt-block">
          <div class="example-prompt-head">
            <strong>{{ examplePreview.prompt_label || '可用提示词' }}</strong>
            <button type="button" class="btn btn-sm" @click="copyExampleText(examplePreview.prompt, `${examplePreview.prompt_label || '可用提示词'}已复制`)">复制</button>
          </div>
          <pre>{{ examplePreview.prompt }}</pre>
        </div>
        <div v-if="examplePreview.forbid_prompt" class="example-prompt-block example-prompt-forbid">
          <div class="example-prompt-head">
            <strong>限制提示词</strong>
            <button type="button" class="btn btn-sm" @click="copyExampleText(examplePreview.forbid_prompt, '限制提示词已复制')">复制</button>
          </div>
          <pre>{{ examplePreview.forbid_prompt }}</pre>
        </div>
      </div>
    </div>

    <div v-if="submitOpen" class="modal-mask" @click.self="closeSubmit">
      <div class="modal-card">
        <header class="modal-head">
          <h3>交作业 · {{ submitTask?.title }}</h3>
          <button type="button" class="btn btn-sm" @click="closeSubmit">关闭</button>
        </header>

        <p v-if="submitTask?.type === 'checklist'" class="modal-hint">确认任务后直接提交即可（无需选择素材）。</p>
        <template v-else-if="submitTask?.portfolio_upload">
          <p class="modal-hint">只能上传自己剪辑导出的成片文件（不可勾选本站历史生成）。至少 {{ submitTask?.require_count || 1 }} 条，最多 6 条。</p>
          <div class="portfolio-upload-box">
            <input
              ref="portfolioFileInput"
              type="file"
              accept="video/mp4,video/quicktime,video/webm,video/x-m4v,.mp4,.mov,.webm,.m4v"
              multiple
              hidden
              @change="onPortfolioFilesPicked"
            />
            <button
              type="button"
              class="btn btn-primary btn-sm"
              :disabled="portfolioUploading || !dayCanSubmit"
              @click="portfolioFileInput?.click()"
            >{{ portfolioUploading ? `上传中 ${portfolioUploadPct}%…` : '选择剪辑成片上传' }}</button>
            <p v-if="portfolioUploadError" class="course-error">{{ portfolioUploadError }}</p>
            <ul v-if="portfolioUploads.length" class="portfolio-upload-list">
              <li v-for="(item, idx) in portfolioUploads" :key="item.path">
                <strong>{{ item.name }}</strong>
                <button type="button" class="btn btn-sm" @click="removePortfolioUpload(idx)">移除</button>
              </li>
            </ul>
            <p v-else class="dim">尚未添加文件</p>
          </div>
        </template>
        <template v-else>
          <p class="modal-hint">请选择生成记录，需要 {{ submitTask?.require_count || 1 }} 条。</p>
          <p v-if="eligibleLoading" class="dim">加载可选记录…</p>
          <p v-else-if="eligibleError" class="course-error">{{ eligibleError }}</p>
          <div v-else class="eligible-list">
            <label
              v-for="item in eligibleItems"
              :key="item.id"
              class="eligible-item"
              :class="{ selected: selectedIds.includes(item.id) }"
            >
              <input v-model="selectedIds" type="checkbox" :value="item.id" class="eligible-check" />
              <div class="eligible-preview">
                <video
                  v-if="isVideoKind(item.kind || submitTask?.type) && mediaPlayUrl(item.media_url || item.video_url)"
                  :src="mediaPlayUrl(item.media_url || item.video_url)"
                  muted
                  playsinline
                  preload="metadata"
                  controls
                  @click.stop
                />
                <img
                  v-else-if="isImageKind(item.kind || submitTask?.type) && mediaPlayUrl(item.media_url || item.image_url)"
                  class="eligible-preview-img"
                  :src="mediaPlayUrl(item.media_url || item.image_url)"
                  alt=""
                  @click.stop
                />
                <audio
                  v-else-if="isAudioKind(item.kind || submitTask?.type) && mediaPlayUrl(item.media_url)"
                  :src="mediaPlayUrl(item.media_url)"
                  controls
                  preload="metadata"
                  @click.stop
                />
                <div v-else class="eligible-preview-empty">无预览</div>
              </div>
              <span class="eligible-copy">
                <strong>{{ item.label || `#${item.id}` }}</strong>
                <em>{{ item.prompt || item.status || '' }}</em>
                <small v-if="item.duration">{{ item.duration }}s</small>
                <small v-if="item.order_no">{{ item.order_no }}</small>
              </span>
            </label>
            <p v-if="!eligibleItems.length" class="dim">
              <template v-if="submitTask?.type === 'video' && submitMinVideoSec > 0">今天还没有 ≥{{ submitMinVideoSec }} 秒的可选成片，请先在本站生成后再勾选。</template>
              <template v-else-if="submitTask?.type === 'video'">今天还没有可选成片，请先在本站生成后再勾选。</template>
              <template v-else>今天还没有可选记录，请先在本站生成后再勾选。</template>
            </p>
          </div>
        </template>

        <label class="note-field">
          <span>备注（可选）</span>
          <textarea v-model="submitNote" rows="2" placeholder="例如：用了参考脸 / 海外向" />
        </label>

        <p v-if="submitError" class="course-error">{{ submitError }}</p>
        <footer class="modal-foot">
          <button type="button" class="btn" @click="closeSubmit">取消</button>
          <button type="button" class="btn btn-primary" :disabled="submitting" @click="doSubmit">
            {{ submitting ? '提交中…' : '确认提交' }}
          </button>
        </footer>
      </div>
    </div>

    <p v-if="toast" class="course-toast">{{ toast }}</p>
  </div>
</template>

<script setup lang="ts">
import { courseAPI } from '~/composables/useApi'
import { mediaDisplayUrl, pickPlayableMediaSource, prefetchMediaUrlsInBackground, collectMediaPrefetchPaths, normalizeMediaPath } from '~/utils/media-url.js'
import { getAuthToken } from '~/utils/auth-token'

useHead({ title: '漫剧实战营' })

const { user } = useAuth()

const loading = ref(true)
const loadError = ref('')
const overview = ref<any>(null)
const leaderboard = ref<any[]>([])
const selectedDay = ref(1)

/** API 未带回 phases 时的兜底文案（与后端 COMIC_COURSE_PHASES 对齐） */
const fallbackPhases = [
  {
    id: 1,
    name: '第一阶段 · 基础筑基',
    days: '第1–8天',
    goal: '掌握漫剧制作基础知识，搭好「人·景·物·声」技能底盘，并学会分镜衔接再进主剧本。',
    topics: [
      '漫剧行业了解与赛道地图',
      '3D入门与七种风格/可变现（第3–4天拆分）',
      '场景 / 道具 / 声音资产',
      '分镜衔接：尾帧截图与切镜（第8天）',
    ],
  },
  {
    id: 2,
    name: '第二阶段 · 主剧本成片与对话调度',
    days: '第9–22天',
    goal: '复刻、锁资产、按主剧本出片；景别/角度/运镜；过肩与双人/三人/多人对话调度。',
    topics: [
      '第9天：一键复刻爆款视频（4条）',
      '本剧资产（3D横屏）与人物/场景/声音/站位一致性',
      '第14–16天：景别 / 镜头角度 / 运镜',
      '第17–22天：过肩 / 双人①② / 三人①②·多人（《当场说清楚》）',
    ],
  },
  {
    id: 3,
    name: '第三阶段 · 专项强化 + 作品集',
    days: '第23–38天',
    goal: '光线、构图；第29–30天整理个人作品集；第31天起情绪专项（第二个月）。',
    topics: [
      '第23–28天：光线 + 构图景深',
      '第29–30天：整理个人作品集（29准备 / 30上传）',
      '第31–38天：情绪 / 微表情 / 验收',
    ],
  },
  {
    id: 4,
    name: '第四阶段 · 干货 + 精品导演与剪辑',
    days: '第39–57天',
    goal: '人脸闪回、精品提质、剪辑结营。第39天起可选做评级。',
    topics: [
      '第39–47天：综合对照、人脸、闪回、音效等',
      '第48–53天：精品导演',
      '第54–57天：剪辑 + 结营',
    ],
  },
]
const toast = ref('')
let toastTimer: ReturnType<typeof setTimeout> | null = null

const examplePreview = ref<any>(null)
const portfolioFileInput = ref<HTMLInputElement | null>(null)
const portfolioUploads = ref<Array<{ path: string; name: string; url?: string }>>([])
const portfolioUploading = ref(false)
const portfolioUploadPct = ref(0)
const portfolioUploadError = ref('')

const submitOpen = ref(false)
const submitDay = ref(0)
const submitTask = ref<any>(null)
const eligibleItems = ref<any[]>([])
const eligibleLoading = ref(false)
const eligibleError = ref('')
const selectedIds = ref<number[]>([])
const submitNote = ref('')
const submitError = ref('')
const submitting = ref(false)
const submittingKey = ref('')

const dayDetail = ref<any>(null)
const videosLoading = ref(false)

const viewMode = ref<'mine' | 'instructor'>('mine')
const instructorLoading = ref(false)
const instructorError = ref('')
const instructorStudents = ref<any[]>([])
const instructorStudentId = ref<number | null>(null)
const instructorOverview = ref<any>(null)
const instructorDay = ref<any>(null)
const instructorDayNum = ref(1)
const instructorStudentLoading = ref(false)
const instructorStudentMeta = ref<any>(null)
const instructorViewTab = ref<'day' | 'videos'>('day')
const instructorVideos = ref<any[]>([])
const instructorVideosLoading = ref(false)
const reviewingKey = ref('')

const isInstructor = computed(() => !!overview.value?.is_instructor)
const schedulePause = computed(() => overview.value?.course?.schedule_pause || null)
const bingeUnlock = computed(() => overview.value?.course?.binge_unlock || null)

const enrollment = computed(() => overview.value?.enrollment || null)
const weekDays = computed(() => {
  const days = (overview.value?.days || []).filter((d: any) => d && d.day != null)
  if (!days.length) return []
  const focus = Number(selectedDay.value || enrollment.value?.current_day || 1)
  const idx = Math.max(0, days.findIndex((d: any) => Number(d.day) === focus))
  const start = Math.min(Math.max(0, idx - 3), Math.max(0, days.length - 7))
  return days.slice(start, start + 7)
})
const activeDay = computed(() => {
  if (dayDetail.value && dayDetail.value.day === selectedDay.value) return dayDetail.value
  return (overview.value?.days || []).find((d: any) => d && d.day === selectedDay.value) || null
})

const month2Preview = computed(() => {
  return dayDetail.value?.next_track_preview || overview.value?.next_track_preview || null
})
const month2PosterUrl = computed(() => {
  const raw = String(month2Preview.value?.poster_url || '/course/month2-poster.png').trim()
  return raw || '/course/month2-poster.png'
})
const topbarKicker = computed(() => {
  if (viewMode.value === 'instructor') return '讲师工作台'
  const d = activeDay.value
  if (!d || d.day == null) return '影光工场 · 学员实战'
  if (d.is_today || d.day === enrollment.value?.current_day) return `今日 · ${dayOrdinalLabel(d.day)}`
  return dayOrdinalLabel(d.day)
})
function displayCourseTitle(raw) {
  return String(raw || '').replace(/（\d+视频）/g, '').replace(/\s+/g, ' ').trim()
}
const topbarTitle = computed(() => {
  if (viewMode.value === 'instructor') return '查看学员作品'
  return displayCourseTitle(activeDay.value?.title || overview.value?.course?.title || '漫剧实战营')
})
const dayVideoItems = computed(() => activeDay.value?.day_videos?.items || [])
const dayCanSubmit = computed(() => {
  const d = activeDay.value
  if (!d) return false
  if (d.unlocked === false || d.can_submit === false || d.is_future) return false
  return true
})

function taskKeyId(day: number, key: string) {
  return `${day}:${key}`
}

const homeworkDurationCfg = computed(() => {
  const raw = overview.value?.course?.homework_duration || {}
  return {
    early_through_day: Number(raw.early_through_day) > 0 ? Number(raw.early_through_day) : 9,
    early_min_sec: Number(raw.early_min_sec) > 0 ? Number(raw.early_min_sec) : 10,
    later_min_sec: Number(raw.later_min_sec) > 0 ? Number(raw.later_min_sec) : 15,
  }
})

function homeworkMinVideoSec(day: number, durationSec?: number | null) {
  const cfg = homeworkDurationCfg.value
  const floor = Number(day) > cfg.early_through_day ? cfg.later_min_sec : cfg.early_min_sec
  const target = Number(durationSec)
  if (Number.isFinite(target) && target > 0) return Math.max(floor, Math.floor(target))
  return floor
}

const submitMinVideoSec = computed(() => {
  const raw = submitTask.value?.min_video_sec
  if (raw != null && raw !== '') {
    const fromTask = Number(raw)
    if (Number.isFinite(fromTask)) return Math.max(0, fromTask)
  }
  const taskDur = Number(submitTask.value?.duration_sec)
  if (Number.isFinite(taskDur) && taskDur > 0) return Math.max(1, Math.floor(taskDur))
  return homeworkMinVideoSec(submitDay.value, submitTask.value?.duration_sec)
})

function statusLabel(s: string) {
  const map: Record<string, string> = {
    completed: '已完成',
    processing: '生成中',
    pending: '排队中',
    failed: '失败',
  }
  return map[s] || s || '未知'
}

function mediaPlayUrl(raw: string | null | undefined) {
  return mediaDisplayUrl(raw || '') || ''
}

function clipPlayUrl(clip: any) {
  const source = pickPlayableMediaSource(clip) || clip?.video_url || clip?.media_url || ''
  let url = mediaPlayUrl(source)
  const pathOnly = normalizeMediaPath(url || source)
  // OSS 未签出时，课程页回退本站 /static，避免「已完成」无画面
  if (!url && pathOnly.startsWith('static/')) url = `/${pathOnly}`
  // 未落盘成片：同源代理播放，给 <video> 拼 access_token（无法带 Authorization 头）
  if (pathOnly.startsWith('api/media/download-video/') || pathOnly.startsWith('api/media/play-video/')) {
    const token = getAuthToken()
    const base = url || `/${pathOnly}`
    if (token && !/[?&]access_token=/.test(base)) {
      url = `${base}${base.includes('?') ? '&' : '?'}access_token=${encodeURIComponent(token)}`
    } else if (!url) {
      url = `/${pathOnly}`
    }
  }
  return url
}

function clipPlayPlaceholder(clip: any) {
  if (clip?.status === 'completed' && !clipPlayUrl(clip)) return '成片未转存'
  return statusLabel(clip?.status)
}

function isVideoKind(kind: string | null | undefined) {
  const k = String(kind || '')
  return k === 'video' || k === 'video_generation' || k === 'subtitle_erase'
}

function isImageKind(kind: string | null | undefined) {
  const k = String(kind || '')
  return k === 'image' || k === 'image_generation'
}

function isAudioKind(kind: string | null | undefined) {
  const k = String(kind || '')
  return k === 'tts' || k === 'music'
}

function themeLabel(t: string) {
  const map: Record<string, string> = {
    bootstrap: '入门',
    '2d': '2D',
    '3d': '3D',
    live: '仿真人',
    overseas: '海外',
    mix: '混搭',
    pipeline: '工具闭环',
  }
  return map[t] || t
}

function styleLabel(s: string) {
  return themeLabel(s)
}

function typeLabel(t: string) {
  const map: Record<string, string> = {
    video: '视频镜头',
    image: '资产图片',
    subtitle_erase: '去字幕',
    tts: '旁白配音',
    music: '音乐生成',
    checklist: '确认项',
  }
  return map[t] || t
}

function progressPct(day: any) {
  if (day?.progress?.grade_enabled) {
    const total = Number(day?.progress?.required_total || 0)
    const done = Number(day?.progress?.required_done || 0)
    if (!total) return day?.progress?.complete ? '100%' : '0%'
    return `${Math.round((done / total) * 100)}%`
  }
  const total = Number(day?.progress?.total || 0)
  const done = Number(day?.progress?.done || 0)
  if (!total) return day?.progress?.complete ? '100%' : '0%'
  return `${Math.round((done / total) * 100)}%`
}

const activeDisplayTasks = computed(() => {
  const tasks = (activeDay.value?.tasks || []).filter((t: any) => t && t.key)
  if (!activeDay.value?.progress?.grade_enabled) return tasks
  const required = tasks.filter((t: any) => t.tier !== 'optional')
  const optional = tasks.filter((t: any) => t.tier === 'optional')
  return [...required, ...optional]
})

function isFirstOptionalTask(task: any, idx: number) {
  if (!activeDay.value?.progress?.grade_enabled) return false
  if (task?.tier !== 'optional') return false
  if (idx <= 0) return true
  return activeDisplayTasks.value[idx - 1]?.tier !== 'optional'
}

function taskOrderLabel(task: any, idx: number) {
  if (!activeDay.value?.progress?.grade_enabled) return `任务 ${idx + 1}`
  if (task?.tier === 'optional') {
    const firstOpt = activeDisplayTasks.value.findIndex((t: any) => t.tier === 'optional')
    return `选做 ${idx - firstOpt + 1}`
  }
  return `必做 ${idx + 1}`
}

function gradeLabel(grade: string | null | undefined) {
  if (grade === 'A+') return 'A+'
  if (grade === 'A') return 'A'
  if (grade === 'B') return 'B · 合格'
  return '未合格'
}

function gradeClass(grade: string | null | undefined) {
  if (grade === 'A+' || grade === 'A') return 'grade-a'
  if (grade === 'B') return 'grade-b'
  return 'grade-none'
}

function gradeHint(progress: any) {
  if (!progress?.grade_enabled) return ''
  const next = progress.grade_next
  if (!next) {
    if (progress.grade === 'A+') return '今日已达 A+，继续保持。'
    return ''
  }
  if (next.target === 'B') return `再完成 ${next.need_required || 0} 条必做即可合格（B）。`
  if (next.target === 'A') return `再完成 ${next.need_optional || 0} 条选做可升到 A。`
  if (next.target === 'A+') return `再完成 ${next.need_optional || 0} 条选做可升到 A+。`
  return ''
}

/** D1 → 第一天 */
function dayOrdinalLabel(n: number | string | null | undefined) {
  const num = Number(n) || 0
  const units = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九']
  let cn = String(num)
  if (num >= 1 && num <= 10) cn = num === 10 ? '十' : units[num]
  else if (num > 10 && num < 20) cn = `十${units[num - 10]}`
  else if (num === 20) cn = '二十'
  else if (num > 20 && num < 30) cn = `二十${units[num - 20]}`
  else if (num === 30) cn = '三十'
  return `第${cn}天`
}

/** 开课角标：进行中 / 已开课 / 未开课 */
function dayOpenStatus(d: any): 'ongoing' | 'opened' | 'locked' {
  if (d?.is_today || d?.day === enrollment.value?.current_day) return 'ongoing'
  if (d?.can_submit !== false && d?.unlocked !== false && !d?.is_future) return 'opened'
  return 'locked'
}

function dayOpenLabel(d: any) {
  const s = dayOpenStatus(d)
  return s === 'ongoing' ? '进行中' : s === 'opened' ? '已开课' : '未开课'
}

/** 学习完成角标：以后端 progress.complete 为准（老用户第1天仍由后端记为已完成） */
function dayLearnDone(d: any) {
  return !!(d?.unlocked !== false && d?.can_submit !== false && d?.progress?.complete)
}

/** 全员（非讲师）：已完成日不可再进，点开只提示「已完成」 */
const blockCompletedDays = computed(() => !!overview.value?.block_completed_days)

function firstIncompleteOpenDay(days: any[], fallback: number, preferred?: number | null) {
  const list = Array.isArray(days) ? days : []
  const prefer = Number(preferred)
  if (Number.isFinite(prefer) && prefer > 0) {
    const want = list.find((d: any) => (
      d
      && d.day === prefer
      && d.unlocked !== false
      && d.can_submit !== false
      && !d.is_future
      && !d?.progress?.complete
    ))
    if (want?.day) return want.day
  }
  const hit = list.find((d: any) => (
    d
    && d.unlocked !== false
    && d.can_submit !== false
    && !d.is_future
    && !d?.progress?.complete
  ))
  return hit?.day || fallback
}

function dayCellTitle(d: any) {
  if (d?.lock_kind === 'backlog') {
    return `第 ${d.day} 天 · 已累计2天未完成，请先补完`
  }
  const base = d?.unlocked === false ? `第 ${d.day} 天（待解锁）` : d?.title
  return `${base} · ${dayOpenLabel(d)} · ${dayLearnDone(d) ? '已完成' : '未完成'}`
}

function showToast(msg: string) {
  toast.value = msg
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => { toast.value = '' }, 2200)
}

function examplesHeading(day: any) {
  const list = Array.isArray(day?.examples) ? day.examples : []
  if (list.some((ex: any) => ex?.video_url)) return '镜头教材（点开看示范片）'
  return '出图示例（先看再做）'
}

function groupedExamples(list: any[]) {
  const items = Array.isArray(list) ? list : []
  const groups: { name: string; items: any[] }[] = []
  for (const ex of items) {
    const name = String(ex?.group || '').trim()
    const last = groups[groups.length - 1]
    if (last && last.name === name) last.items.push(ex)
    else groups.push({ name, items: [ex] })
  }
  return groups
}

function openExample(ex: any) {
  examplePreview.value = ex
}

function closeExample() {
  examplePreview.value = null
}

function openClipPreview(clip: any, owner?: string) {
  const url = clipPlayUrl(clip) || mediaPlayUrl(clip.image_url || clip.media_url || clip.video_url)
  const image = isImageKind(clip.kind)
  examplePreview.value = {
    title: [owner, clip.label || `视频 #${clip.id}`].filter(Boolean).join(' · '),
    video_url: image ? '' : url,
    image_url: image ? url : '',
    caption: [
      clip.duration ? `${clip.duration}s` : '',
      clip.status && clip.status !== 'completed' ? statusLabel(clip.status) : '',
      clip.created_at ? new Date(clip.created_at).toLocaleString('zh-CN', { hour12: false }) : '',
    ].filter(Boolean).join(' · '),
    prompt: clip.prompt || '（无提示词）',
    prompt_label: '生成提示词',
  }
}

function onExampleKey(e: KeyboardEvent) {
  if (e.key === 'Escape') closeExample()
}

watch(examplePreview, (v) => {
  if (v) window.addEventListener('keydown', onExampleKey)
  else window.removeEventListener('keydown', onExampleKey)
})

async function copyExampleText(text: string, ok = '已复制') {
  try {
    await navigator.clipboard.writeText(text)
    showToast(ok)
  } catch {
    showToast('复制失败，请手动选择')
  }
}

async function copyPrompt(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    showToast('提示词已复制，请到生成视频页粘贴')
  } catch {
    showToast('复制失败，请手动选择')
  }
}

async function copySourceLink(text: string) {
  const link = String(text || '').trim()
  if (!link) return
  try {
    await navigator.clipboard.writeText(link)
    showToast('抖音原片链接已复制')
  } catch {
    showToast('复制失败，请手动选择')
  }
}

async function loadDayDetail(day: number) {
  try {
    const res: any = await courseAPI.day(day)
    if (res?.completed || res?.error === 'completed') {
      showToast(res?.message || '已完成')
      const fallback = firstIncompleteOpenDay(
        overview.value?.days || [],
        overview.value?.enrollment?.current_day || 1,
        overview.value?.preferred_day,
      )
      if (fallback !== day) {
        selectedDay.value = fallback
        const again: any = await courseAPI.day(fallback)
        dayDetail.value = again.day
          ? { ...again.day, next_track_preview: again.next_track_preview || null }
          : again.day
      } else {
        dayDetail.value = null
      }
      return
    }
    dayDetail.value = res.day
      ? { ...res.day, next_track_preview: res.next_track_preview || null }
      : res.day
  } catch (err: any) {
    showToast(err?.message || '加载当日详情失败')
  }
}

async function refreshDayVideos() {
  if (!selectedDay.value) return
  videosLoading.value = true
  try {
    const pack = await courseAPI.dayVideos(selectedDay.value)
    if (dayDetail.value && dayDetail.value.day === selectedDay.value) {
      dayDetail.value = {
        ...dayDetail.value,
        day_videos: { date: pack.date, items: pack.items || [], count: pack.count || 0 },
      }
    }
  } catch (err: any) {
    showToast(err?.message || '刷新视频失败')
  } finally {
    videosLoading.value = false
  }
}

function selectDay(day: number) {
  if (blockCompletedDays.value) {
    const d = (overview.value?.days || []).find((x: any) => x && x.day === day)
    if (d && dayLearnDone(d)) {
      showToast('已完成')
      return
    }
  }
  selectedDay.value = day
  void loadDayDetail(day)
}

async function openInstructor() {
  viewMode.value = 'instructor'
  if (instructorStudents.value.length) return
  instructorLoading.value = true
  instructorError.value = ''
  try {
    const res = await courseAPI.instructorStudents()
    instructorStudents.value = res.items || []
  } catch (err: any) {
    instructorError.value = err?.message || '加载讲师工作台失败'
  } finally {
    instructorLoading.value = false
  }
}

async function openInstructorFromLeaderboard(userId: number) {
  if (!isInstructor.value) return
  viewMode.value = 'instructor'
  instructorLoading.value = true
  instructorError.value = ''
  try {
    if (!instructorStudents.value.length) {
      const res = await courseAPI.instructorStudents()
      instructorStudents.value = res.items || []
    }
    await selectInstructorStudent(userId, 'videos')
  } catch (err: any) {
    instructorError.value = err?.message || '加载讲师工作台失败'
  } finally {
    instructorLoading.value = false
  }
}

async function selectInstructorStudent(userId: number, tab: 'day' | 'videos' = 'day') {
  instructorStudentId.value = userId
  instructorStudentLoading.value = true
  instructorDay.value = null
  instructorViewTab.value = tab
  instructorVideos.value = []
  try {
    const res: any = await courseAPI.instructorStudent(userId)
    instructorStudentMeta.value = res.student
    instructorOverview.value = res.overview
    const cur = res.overview?.enrollment?.current_day || 1
    instructorDayNum.value = cur
    if (tab === 'videos') {
      await loadInstructorVideos(userId)
    } else {
      await loadInstructorDay(cur)
    }
  } catch (err: any) {
    showToast(err?.message || '加载学员失败')
  } finally {
    instructorStudentLoading.value = false
  }
}

async function openInstructorVideos() {
  instructorViewTab.value = 'videos'
  if (!instructorStudentId.value) return
  await loadInstructorVideos(instructorStudentId.value)
}

async function loadInstructorVideos(userId: number) {
  instructorVideosLoading.value = true
  try {
    const res = await courseAPI.instructorStudentVideos(userId, 40)
    instructorVideos.value = res.items || []
    const paths = collectMediaPrefetchPaths(
      ...instructorVideos.value.flatMap((c: any) => [c.video_url, c.media_url, c.local_path]),
    )
    prefetchMediaUrlsInBackground(paths)
  } catch (err: any) {
    showToast(err?.message || '加载学员视频失败')
    instructorVideos.value = []
  } finally {
    instructorVideosLoading.value = false
  }
}

function reviewMatchLabel(match: string) {
  if (match === 'match') return '与课程相符'
  if (match === 'mismatch') return '与课程不符'
  return ''
}

function taskStatusLabel(task: any) {
  if (task?.requires_homework === false) return '练习 · 不用交'
  const st = String(task?.submission?.status || '')
  if (st === 'checking') return '检查中'
  if (st === 'needs_revision') return '请重交'
  if (task?.counts_as_done || st === 'passed' || st === 'submitted') return '已提交'
  if (task?.submitted) return '已提交'
  return '待完成'
}

function submitActionLabel(task: any) {
  const st = String(task?.submission?.status || '')
  if (st === 'needs_revision') return '重新交作业'
  if (st === 'checking') return '更新提交'
  if (task?.submitted || task?.counts_as_done) return '更新提交'
  return '交作业'
}

async function saveInstructorReview(task: any, match: 'match' | 'mismatch') {
  if (!instructorStudentId.value || !task?.key) return
  if (!task.submitted) {
    showToast('该任务尚未提交')
    return
  }
  const key = taskKeyId(instructorDayNum.value, task.key)
  reviewingKey.value = key
  task.review_match = match
  try {
    await courseAPI.instructorReview(instructorStudentId.value, instructorDayNum.value, task.key, {
      match,
      note: String(task.review_note || '').trim(),
    })
    showToast(match === 'match' ? '已标记：与课程相符' : '已标记：与课程不符')
    await loadInstructorDay(instructorDayNum.value, { quiet: true })
  } catch (err: any) {
    showToast(err?.message || '点评失败')
  } finally {
    reviewingKey.value = ''
  }
}

async function loadInstructorDay(day: number, opts?: { quiet?: boolean }) {
  if (!instructorStudentId.value) return
  instructorDayNum.value = day
  if (!opts?.quiet) instructorStudentLoading.value = true
  try {
    const res: any = await courseAPI.instructorStudentDay(instructorStudentId.value, day)
    instructorDay.value = res.day
    for (const task of instructorDay.value?.tasks || []) {
      task.review_match = task.submission?.review_match || ''
      task.review_note = task.submission?.review_note || ''
    }
    if (res.student) instructorStudentMeta.value = res.student
  } catch (err: any) {
    showToast(err?.message || '加载学员日程失败')
  } finally {
    instructorStudentLoading.value = false
  }
}

async function reload() {
  loading.value = true
  loadError.value = ''
  try {
    const [me, lb] = await Promise.all([
      courseAPI.me(),
      courseAPI.leaderboard().catch(() => ({ items: [] })),
    ])
    overview.value = me
    leaderboard.value = lb.items || []
    const cur = me.enrollment?.current_day || 1
    selectedDay.value = (me.block_completed_days || me.preferred_day)
      ? firstIncompleteOpenDay(me.days || [], cur, me.preferred_day)
      : cur
    // 先出课表骨架，当天详情异步补齐
    loading.value = false
    await loadDayDetail(selectedDay.value)
    if (me.is_instructor && viewMode.value === 'instructor') {
      await openInstructor()
    }
  } catch (err: any) {
    loadError.value = err?.message || '加载失败'
    loading.value = false
  }
}

async function openSubmit(day: number, task: any) {
  if (task?.requires_homework === false) {
    showToast(task?.type === 'checklist' ? '准备项不用交作业' : '资产图练习不用交作业')
    return
  }
  if (!dayCanSubmit.value) {
    showToast('未到开课日，暂不可交作业')
    return
  }
  submitDay.value = day
  submitTask.value = task
  submitOpen.value = true
  submitError.value = ''
  submitNote.value = ''
  selectedIds.value = task.submission?.resource_ids || []
  eligibleItems.value = []
  eligibleError.value = ''
  portfolioUploadError.value = ''
  portfolioUploadPct.value = 0
  portfolioUploads.value = (task.submission?.resources || [])
    .filter((r: any) => r?.media_url)
    .map((r: any) => ({
      path: String(r.media_url || '').replace(/^\/+/, ''),
      name: r.label || '剪辑成片',
      url: r.media_url,
    }))

  if (task.type === 'checklist' || task.portfolio_upload) return

  eligibleLoading.value = true
  try {
    const except = { day, taskKey: task.key }
    if (task.type === 'video') {
      // 以接口下发的 min_video_sec 为准（含临时放宽）；勿只用 duration_sec 卡住可选列表
      const minSec = task.min_video_sec != null && task.min_video_sec !== ''
        ? Number(task.min_video_sec)
        : homeworkMinVideoSec(day, task.duration_sec)
      const res = await courseAPI.eligibleVideos(50, minSec, except)
      eligibleItems.value = res.items || []
    } else if (task.type === 'image') {
      const res = await courseAPI.eligibleImages(50, except)
      eligibleItems.value = res.items || []
    } else if (task.type === 'subtitle_erase' || task.type === 'tts' || task.type === 'music') {
      const res = await courseAPI.eligibleTools(task.type, except)
      eligibleItems.value = res.items || []
    }
    const visible = new Set((eligibleItems.value || []).map((x: any) => x.id))
    selectedIds.value = selectedIds.value.filter((id) => visible.has(id))
  } catch (err: any) {
    eligibleError.value = err?.message || '加载可选记录失败'
  } finally {
    eligibleLoading.value = false
  }
}

function closeSubmit() {
  submitOpen.value = false
  submitTask.value = null
  portfolioUploading.value = false
  portfolioUploadError.value = ''
}

function removePortfolioUpload(idx: number) {
  portfolioUploads.value = portfolioUploads.value.filter((_, i) => i !== idx)
}

async function onPortfolioFilesPicked(ev: Event) {
  const input = ev.target as HTMLInputElement
  const files = Array.from(input.files || [])
  input.value = ''
  if (!files.length || !submitTask.value) return
  portfolioUploadError.value = ''
  const room = Math.max(0, 6 - portfolioUploads.value.length)
  if (!room) {
    portfolioUploadError.value = '作品集最多上传 6 条'
    return
  }
  const picked = files.slice(0, room)
  portfolioUploading.value = true
  portfolioUploadPct.value = 0
  try {
    for (let i = 0; i < picked.length; i++) {
      const file = picked[i]!
      const saved: any = await courseAPI.uploadPortfolio(
        submitDay.value,
        submitTask.value.key,
        file,
        {
          onProgress: (pct) => {
            portfolioUploadPct.value = Math.round(((i + pct / 100) / picked.length) * 100)
          },
        },
      )
      portfolioUploads.value.push({
        path: String(saved.path || '').replace(/^\/+/, ''),
        name: saved.name || file.name,
        url: saved.url,
      })
    }
    portfolioUploadPct.value = 100
  } catch (err: any) {
    portfolioUploadError.value = err?.message || '上传失败'
  } finally {
    portfolioUploading.value = false
  }
}

async function doSubmit() {
  if (!submitTask.value) return
  submitError.value = ''
  const need = Number(submitTask.value.require_count || 1)
  if (submitTask.value.portfolio_upload) {
    if (portfolioUploads.value.length < need) {
      submitError.value = `请至少上传 ${need} 条自己剪辑后的成片`
      return
    }
  } else if (submitTask.value.type !== 'checklist') {
    const visible = new Set((eligibleItems.value || []).map((x: any) => x.id))
    selectedIds.value = selectedIds.value.filter((id) => visible.has(id))
    if (selectedIds.value.length < need) {
      submitError.value = `请至少选择 ${need} 条本站记录`
      return
    }
  }
  submitting.value = true
  submittingKey.value = taskKeyId(submitDay.value, submitTask.value.key)
  try {
    const res = await courseAPI.submit(submitDay.value, submitTask.value.key, {
      resource_ids: submitTask.value.type === 'checklist' || submitTask.value.portfolio_upload
        ? []
        : selectedIds.value,
      uploaded_paths: submitTask.value.portfolio_upload
        ? portfolioUploads.value.map((x) => x.path)
        : undefined,
      uploaded_names: submitTask.value.portfolio_upload
        ? portfolioUploads.value.map((x) => x.name)
        : undefined,
      note: submitNote.value || undefined,
    })
    if (res.overview) overview.value = res.overview
    await loadDayDetail(submitDay.value)
    const st = String(res.submission?.status || '')
    const eta = Number(res.submission?.check_eta_minutes)
      || Number(overview.value?.course?.auto_check_eta_minutes)
      || 3
    closeSubmit()
    if (st === 'checking') {
      showToast(`已收到，系统检查中，预计约 ${eta} 分钟`)
      startCheckPolling(submitDay.value)
    } else {
      showToast('提交成功')
    }
  } catch (err: any) {
    submitError.value = err?.message || '提交失败'
  } finally {
    submitting.value = false
    submittingKey.value = ''
  }
}

let checkPollTimer: ReturnType<typeof setInterval> | null = null
function stopCheckPolling() {
  if (checkPollTimer) {
    clearInterval(checkPollTimer)
    checkPollTimer = null
  }
}
function startCheckPolling(day: number) {
  stopCheckPolling()
  let ticks = 0
  checkPollTimer = setInterval(async () => {
    ticks += 1
    try {
      await loadDayDetail(day)
      const tasks = activeDay.value?.tasks || []
      const stillChecking = tasks.some((t: any) => t?.submission?.status === 'checking')
      if (!stillChecking || ticks >= 40) stopCheckPolling()
    } catch {
      if (ticks >= 40) stopCheckPolling()
    }
  }, 8000)
}

onMounted(reload)
onUnmounted(() => {
  window.removeEventListener('keydown', onExampleKey)
  stopCheckPolling()
})
</script>

<style scoped>
.course-page {
  /* 文字强调色 + 按钮：对齐 LibTV / studio.css 品牌青 */
  --course-ink: #e8e8e8;
  --course-muted: #a8a8a8;
  --course-card: rgba(23, 23, 23, 0.94);
  --course-line: rgba(255, 255, 255, 0.08);
  --course-accent: var(--accent, #09caf5);
  --course-accent-end: var(--accent-dark, #05a3c5);
  --course-accent-gradient: var(--accent-gradient, linear-gradient(135deg, #5ddcff 0%, #09caf5 48%, #05a3c5 100%));
  --course-accent-soft: var(--accent-bg, rgba(9, 202, 245, 0.14));
  --course-accent-line: rgba(9, 202, 245, 0.35);
  --course-accent-shadow: var(--accent-shadow, 0 8px 22px rgba(9, 202, 245, 0.28));
  --course-ok: #6fbf8a;
  --course-hero-bg:
    radial-gradient(120% 80% at 0% 0%, rgba(9, 202, 245, 0.16), transparent 55%),
    linear-gradient(160deg, #14161a 0%, #1a1d24 55%, #12141a 100%);
  --course-surface: rgba(255, 255, 255, 0.04);
  --course-phase-bg:
    linear-gradient(165deg, rgba(255, 255, 255, 0.04), transparent 42%),
    rgba(0, 0, 0, 0.18);
  --course-topic: rgba(232, 232, 232, 0.82);
  --course-input-bg: #111111;
  --course-toast-bg: #1c1c1c;
  --course-lock: #5ddcff;
  --course-ring-hole: #16181c;
  /* layout .content > * 限高且 overflow:hidden，页面根节点必须自己滚 */
  flex: 1 1 auto;
  min-height: 0;
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior-y: contain;
  -webkit-overflow-scrolling: touch;
  box-sizing: border-box;
  width: 100%;
  max-width: 1180px;
  margin: 0 auto;
  padding: 24px 20px 64px;
  color: var(--course-ink);
}

.course-page :deep(h1),
.course-page :deep(h2),
.course-page :deep(h3),
.course-page :deep(p),
.course-page :deep(li),
.course-page :deep(strong) {
  color: inherit;
}

.course-topbar {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 12px 20px;
  border-radius: 16px;
  padding: 16px 18px;
  margin-bottom: 14px;
  background: var(--course-hero-bg);
  border: 1px solid var(--course-line);
  color: var(--course-ink);
}

.course-kicker {
  margin: 0 0 4px;
  font-size: 12px;
  letter-spacing: 0.08em;
  color: var(--course-accent);
}

.course-title {
  margin: 0;
  font-size: clamp(1.15rem, 2.4vw, 1.45rem);
  font-weight: 700;
  letter-spacing: 0.01em;
  color: var(--course-ink);
}

.course-topbar-meta {
  margin: 6px 0 0;
  font-size: 13px;
  color: var(--course-muted);
}

.course-topbar-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

.course-week {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 8px;
  margin-bottom: 14px;
}

.week-cell {
  text-align: left;
  border: 1px solid var(--course-line);
  background: var(--course-surface);
  color: var(--course-ink);
  border-radius: 10px;
  padding: 8px 10px;
  cursor: pointer;
  min-height: 58px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.week-cell.active,
.week-cell.today {
  border-color: var(--course-accent);
  background: color-mix(in srgb, var(--course-accent) 14%, var(--course-card));
}

.week-cell.locked {
  opacity: 0.7;
}

.week-cell.backlog {
  border-color: rgba(220, 140, 90, 0.45);
}

.week-num {
  font-size: 12px;
  font-weight: 650;
  color: var(--course-accent);
}

.week-state {
  font-size: 11px;
  color: var(--course-muted);
}

.course-more {
  margin-top: 14px;
}

.course-more summary {
  cursor: pointer;
  font-weight: 650;
  color: var(--course-ink);
}

.course-more-hint {
  margin: 8px 0 12px;
  font-size: 13px;
  color: var(--course-muted);
}

.course-mode-tabs {
  display: flex;
  gap: 8px;
}

.mode-tab {
  border: 1px solid var(--course-line);
  background: var(--bg-0, var(--course-surface));
  color: var(--course-muted);
  border-radius: 999px;
  padding: 6px 14px;
  cursor: pointer;
  font-size: 13px;
}

.mode-tab.on {
  color: #fff;
  background: var(--course-accent-gradient);
  border-color: transparent;
  box-shadow: var(--course-accent-shadow);
}

/* 实战营主按钮：LibTV 青蓝渐变 */
.course-page :deep(.btn-primary),
.course-page :deep(a.btn-primary) {
  background: var(--course-accent-gradient) !important;
  border-color: transparent !important;
  color: #fff !important;
  box-shadow: var(--course-accent-shadow);
}
.course-page :deep(.btn-primary:hover),
.course-page :deep(a.btn-primary:hover) {
  filter: brightness(1.06);
  box-shadow: var(--accent-shadow-hover, 0 12px 28px rgba(9, 202, 245, 0.36));
}

.instructor-panel {
  margin-top: 16px;
}

.instructor-layout {
  display: grid;
  grid-template-columns: 260px minmax(0, 1fr);
  gap: 14px;
}

.student-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-height: 70vh;
  overflow: auto;
}

.student-row {
  text-align: left;
  border: 1px solid var(--course-line);
  background: var(--course-surface);
  color: inherit;
  border-radius: 10px;
  padding: 10px 12px;
  cursor: pointer;
}

.student-row strong {
  display: block;
  margin-bottom: 4px;
}

.student-row span {
  font-size: 12px;
  color: var(--course-muted);
}

.student-row.on {
  border-color: rgba(9, 202, 245, 0.55);
  background: rgba(9, 202, 245, 0.1);
}

.instructor-day-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 12px;
}

.day-pill {
  border: 1px solid var(--course-line);
  background: transparent;
  color: var(--course-muted);
  border-radius: 999px;
  padding: 4px 10px;
  cursor: pointer;
  font-size: 12px;
}

.day-pill.on {
  color: var(--course-accent);
  border-color: rgba(9, 202, 245, 0.5);
}

.instructor-task {
  margin-top: 12px;
  padding: 12px;
  border: 1px solid var(--course-line);
  border-radius: 12px;
}

.instructor-task-head {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 8px;
}

.instructor-task-head span.on {
  color: var(--course-ok);
}

.instructor-review {
  margin-top: 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.instructor-review-label {
  font-size: 12px;
  color: var(--course-muted);
}
.instructor-review-input {
  width: 100%;
  resize: vertical;
  min-height: 56px;
  padding: 8px 10px;
  border-radius: 10px;
  border: 1px solid var(--course-line);
  background: var(--course-input-bg, transparent);
  color: inherit;
  font: inherit;
}
.instructor-review-opts {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.review-opt {
  appearance: none;
  border: 1px solid var(--course-line);
  background: transparent;
  color: inherit;
  border-radius: 999px;
  padding: 6px 12px;
  font-size: 13px;
  cursor: pointer;
}
.review-opt.match.on {
  color: var(--course-ok, #6fbf8a);
  border-color: rgba(111, 191, 138, 0.55);
  background: rgba(111, 191, 138, 0.12);
}
.review-opt.mismatch.on {
  color: #d26a6a;
  border-color: rgba(210, 106, 106, 0.5);
  background: rgba(210, 106, 106, 0.12);
}
.instructor-review-state {
  margin: 0;
  font-size: 12px;
}
.instructor-review-state.match { color: var(--course-ok, #6fbf8a); }
.instructor-review-state.mismatch { color: #d26a6a; }

.student-review-hint {
  margin: 8px 0 0;
  padding: 10px 12px;
  border-radius: 10px;
  border: 1px solid var(--course-line);
  font-size: 13px;
}
.student-review-hint strong {
  display: block;
}
.student-review-hint p {
  margin: 6px 0 0;
  color: var(--course-muted);
  line-height: 1.5;
}
.student-review-hint.match {
  border-color: rgba(111, 191, 138, 0.45);
  background: rgba(111, 191, 138, 0.1);
  color: var(--course-ok, #2f7a4a);
}
.student-review-hint.mismatch {
  border-color: rgba(210, 106, 106, 0.45);
  background: rgba(210, 106, 106, 0.1);
  color: #b44545;
}
.student-review-hint.checking {
  border-color: rgba(9, 202, 245, 0.45);
  background: rgba(9, 202, 245, 0.12);
  color: #b8894a;
}

.task-status.checking {
  color: #b8894a;
  border-color: rgba(9, 202, 245, 0.45);
}
.task-status.revise {
  color: #b44545;
  border-color: rgba(210, 106, 106, 0.45);
}

.day-grade-banner {
  margin: 0 0 14px;
  padding: 12px 14px;
  border-radius: 12px;
  border: 1px solid var(--course-line);
  background: var(--course-surface);
}
.day-grade-banner.grade-b {
  border-color: rgba(111, 191, 138, 0.4);
  background: rgba(111, 191, 138, 0.1);
}
.day-grade-banner.grade-a {
  border-color: rgba(9, 202, 245, 0.5);
  background: rgba(9, 202, 245, 0.14);
}
.day-grade-banner.grade-none {
  border-color: rgba(255, 255, 255, 0.1);
}
.day-grade-main {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 16px;
  align-items: baseline;
}
.day-grade-main strong {
  font-size: 15px;
}
.day-grade-main span,
.day-grade-hint {
  color: var(--course-muted);
  font-size: 13px;
}
.day-grade-hint {
  margin: 6px 0 0;
}
.task-tier-heading {
  margin: 8px 0 10px;
  font-size: 14px;
  color: var(--course-accent);
  font-weight: 600;
}
.task-tier-heading.optional {
  margin-top: 22px;
  color: #c4a06a;
}
.task-card.optional {
  border-style: dashed;
}

@media (max-width: 900px) {
  .instructor-layout {
    grid-template-columns: 1fr;
  }
}

.card {
  background: var(--course-card);
  border: 1px solid var(--course-line);
  border-radius: 16px;
  padding: 18px;
  color: var(--course-ink);
}

.course-backlog-banner {
  margin-bottom: 14px;
  border-color: rgba(220, 140, 90, 0.45);
  background:
    linear-gradient(165deg, rgba(220, 140, 90, 0.12), transparent 55%),
    var(--course-card);
}

.course-backlog-banner strong {
  display: block;
  margin-bottom: 6px;
  color: #e8b48a;
  font-size: 0.95rem;
}

.course-backlog-banner p {
  margin: 0;
  font-size: 13px;
  line-height: 1.55;
  color: var(--course-muted);
}

.course-binge-banner {
  margin-bottom: 14px;
  border-color: rgba(111, 191, 138, 0.45);
  background:
    linear-gradient(165deg, rgba(111, 191, 138, 0.12), transparent 55%),
    var(--course-card);
}

.course-binge-banner strong {
  display: block;
  margin-bottom: 6px;
  color: #8fd4a6;
  font-size: 0.95rem;
}

.course-binge-banner p {
  margin: 0;
  font-size: 13px;
  line-height: 1.55;
  color: var(--course-muted);
}

.course-pause-banner {
  margin-bottom: 14px;
  border-color: rgba(9, 202, 245, 0.4);
  background:
    linear-gradient(165deg, rgba(9, 202, 245, 0.12), transparent 55%),
    var(--course-card);
}

.course-pause-banner strong {
  display: block;
  margin-bottom: 6px;
  color: #5ddcff;
  font-size: 0.95rem;
}

.course-pause-banner p {
  margin: 0;
  font-size: 13px;
  line-height: 1.55;
  color: var(--course-muted);
}

.locked-panel.backlog h2 {
  color: #e8b48a;
}

.course-phases {
  margin-bottom: 14px;
}

.phase-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}

@media (max-width: 960px) {
  .phase-grid {
    grid-template-columns: 1fr;
  }
}

.phase-card {
  border: 1px solid var(--course-line);
  border-radius: 14px;
  padding: 14px 14px 12px;
  background: var(--course-phase-bg);
  color: var(--course-ink);
}

.phase-card.phase-1 {
  border-color: rgba(9, 202, 245, 0.35);
}

.phase-card.phase-2 {
  border-color: rgba(140, 180, 160, 0.4);
}

.phase-card.phase-3 {
  border-color: rgba(160, 150, 200, 0.4);
}

.phase-card-head {
  margin-bottom: 8px;
}

.phase-days {
  display: inline-block;
  font-size: 11px;
  letter-spacing: 0.04em;
  color: var(--course-accent);
  margin-bottom: 4px;
}

.phase-card h3 {
  margin: 0;
  font-size: 1rem;
  font-weight: 650;
  line-height: 1.35;
  color: var(--course-ink);
}

.phase-goal {
  margin: 0 0 10px;
  font-size: 13px;
  line-height: 1.55;
  color: var(--course-muted);
}

.phase-topics {
  margin: 0;
  padding: 0 0 0 1.1em;
  font-size: 12.5px;
  line-height: 1.55;
  color: var(--course-topic);
}

.phase-topics li {
  margin-bottom: 3px;
}

.section-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 8px 16px;
  margin-bottom: 14px;
}

.section-head h2 {
  margin: 0;
  font-size: 1.05rem;
  color: var(--course-ink);
}

.section-head p {
  margin: 0;
  color: var(--course-muted);
  font-size: 13px;
}

.day-grid {
  display: grid;
  /* 加宽格子：大屏约 4 列，中屏约 3 列，避免一行挤太多 */
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: 10px;
}

@media (max-width: 720px) {
  .day-grid {
    grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  }
}

.day-cell {
  text-align: left;
  padding: 12px 14px;
  border-radius: 12px;
  border: 1px solid var(--course-line);
  background: var(--course-surface);
  color: inherit;
  cursor: pointer;
  min-height: 96px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  transition: border-color 0.15s, background 0.15s;
}

.day-cell-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.day-badges {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 4px;
  pointer-events: none;
  flex-shrink: 0;
}

.day-badge {
  font-size: 10px;
  line-height: 1.2;
  padding: 2px 6px;
  border-radius: 999px;
  font-weight: 600;
  letter-spacing: 0.02em;
  white-space: nowrap;
  border: 1px solid transparent;
}

/* 开课状态 */
.day-badge.open-ongoing {
  color: #1a1208;
  background: var(--course-accent);
  border-color: rgba(9, 202, 245, 0.9);
}

.day-badge.open-opened {
  color: #b8e0c8;
  background: rgba(111, 191, 138, 0.18);
  border-color: rgba(111, 191, 138, 0.45);
}

.day-badge.open-locked {
  color: #a8a49c;
  background: rgba(255, 255, 255, 0.06);
  border-color: rgba(255, 255, 255, 0.12);
}

/* 学习完成状态 */
.day-badge.learn-done {
  color: #8fd4a8;
  background: rgba(111, 191, 138, 0.22);
  border-color: rgba(111, 191, 138, 0.55);
}

.day-badge.learn-todo {
  color: #f0c080;
  background: rgba(212, 140, 70, 0.16);
  border-color: rgba(212, 140, 70, 0.4);
}

.day-cell:hover {
  border-color: rgba(9, 202, 245, 0.45);
}

.day-cell.today {
  border-color: var(--course-accent);
  box-shadow: 0 0 0 1px rgba(9, 202, 245, 0.25);
}

.day-cell.active {
  background: rgba(9, 202, 245, 0.12);
}

.day-cell.locked {
  opacity: 0.72;
}

.day-cell.backlog {
  border-color: rgba(220, 140, 90, 0.4);
  background: rgba(220, 140, 90, 0.08);
}

.day-cell.done .day-progress {
  color: var(--course-ok);
}

.day-num {
  font-size: 12px;
  letter-spacing: 0.04em;
  color: var(--course-accent);
  font-weight: 600;
  flex-shrink: 0;
}

.day-label {
  font-size: 13px;
  line-height: 1.4;
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
  flex: 1;
}

.day-progress {
  font-size: 11px;
  color: var(--course-muted);
}

.day-progress.muted {
  opacity: 0.8;
}

.course-main {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 280px;
  gap: 16px;
  margin-top: 16px;
}

.detail-head {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 16px;
}

.detail-head h2 {
  margin: 6px 0 8px;
  font-size: 1.35rem;
  color: var(--course-ink);
}

.detail-eyebrow {
  margin: 0;
  font-size: 12px;
  color: var(--course-muted);
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
}

.theme-pill,
.diff-pill,
.focus-tag {
  display: inline-flex;
  padding: 2px 8px;
  border-radius: 999px;
  border: 1px solid var(--course-line);
  font-size: 11px;
}

.theme-pill {
  color: var(--course-accent);
  border-color: rgba(9, 202, 245, 0.35);
}

.day-purpose {
  margin: 10px 0 4px;
}

.day-purpose strong {
  display: block;
  margin-bottom: 4px;
  font-size: 12px;
  letter-spacing: 0.04em;
  color: var(--course-accent);
  font-weight: 600;
}

.detail-summary {
  margin: 0;
  color: var(--course-muted);
  line-height: 1.55;
}

.portfolio-upload-box {
  display: grid;
  gap: 10px;
  margin: 8px 0 12px;
}
.portfolio-upload-list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: grid;
  gap: 8px;
}
.portfolio-upload-list li {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 10px;
  border: 1px solid var(--course-line);
  border-radius: 10px;
}

.month2-preview {
  margin: 16px 0 4px;
  padding: 14px;
  border-radius: 12px;
  border: 1px solid rgba(9, 202, 245, 0.45);
  background: linear-gradient(160deg, rgba(9, 202, 245, 0.14), rgba(255, 255, 255, 0.02));
}
.month2-preview-head h3 {
  margin: 4px 0 8px;
  font-size: 18px;
}
.month2-preview-head p {
  margin: 0 0 6px;
  color: var(--course-muted);
  line-height: 1.5;
}
.month2-poster-link {
  display: block;
  margin-top: 12px;
  border-radius: 12px;
  overflow: hidden;
  border: 1px solid var(--course-accent-line, rgba(9, 202, 245, 0.35));
  background: #0a0a0a;
}
.month2-poster {
  display: block;
  width: 100%;
  height: auto;
}

.day-materials {
  margin: 14px 0 4px;
  padding: 12px;
  border-radius: 12px;
  border: 1px solid var(--course-line);
  background: rgba(9, 202, 245, 0.08);
}
.day-materials > strong {
  display: block;
  margin-bottom: 10px;
  font-size: 13px;
  color: var(--course-accent);
}
.day-materials-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.day-materials-note {
  margin: 12px 0 0;
  padding: 10px 12px;
  border-radius: 10px;
  border: 1px dashed rgba(9, 202, 245, 0.45);
  background: rgba(0, 0, 0, 0.18);
  color: var(--course-muted);
  font: inherit;
  font-size: 13px;
  line-height: 1.55;
  white-space: pre-wrap;
  word-break: break-word;
}

.day-examples {
  margin: 14px 0 4px;
  padding: 12px;
  border-radius: 12px;
  border: 1px solid var(--course-line);
  background: var(--course-surface);
}

.day-examples > strong {
  display: block;
  margin-bottom: 10px;
  font-size: 13px;
  color: var(--course-accent);
}

.day-example-group + .day-example-group {
  margin-top: 14px;
}

.day-example-group-title {
  margin: 0 0 8px;
  font-size: 13px;
  font-weight: 650;
  color: var(--course-text);
}

.day-examples-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: 10px;
}

.day-example-card {
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.day-example-link {
  position: relative;
  display: block;
  width: 100%;
  padding: 0;
  border-radius: 10px;
  overflow: hidden;
  border: 1px solid var(--course-line);
  background: #ececec;
  aspect-ratio: 16 / 9;
  cursor: pointer;
}

.day-example-link img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  display: block;
}

.day-example-placeholder {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  padding: 12px;
  font-size: 16px;
  font-weight: 650;
  color: var(--course-text);
  text-align: center;
}

.day-example-play {
  position: absolute;
  left: 8px;
  bottom: 8px;
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(12, 13, 16, 0.78);
  color: #fff;
  font-size: 11px;
}

.day-example-title {
  display: block;
  font-size: 12px;
  font-weight: 600;
  color: var(--course-ink);
}

.day-example-caption {
  display: block;
  margin-top: 2px;
  font-size: 11px;
  line-height: 1.45;
  color: var(--course-muted);
  white-space: pre-line;
}

.day-req,
.task-req {
  margin-top: 12px;
  padding: 10px 12px;
  border-radius: 10px;
  background: rgba(9, 202, 245, 0.08);
  border: 1px solid rgba(9, 202, 245, 0.22);
}

.day-req strong,
.task-req strong {
  display: block;
  font-size: 12px;
  color: var(--course-accent);
  margin-bottom: 4px;
}

.day-req p,
.task-req p {
  margin: 0;
  font-size: 13px;
  line-height: 1.55;
  color: var(--course-ink);
  white-space: pre-wrap;
}

.task-req-body {
  margin: 0;
  white-space: pre-wrap;
  word-break: break-word;
  font-size: 12.5px;
  line-height: 1.6;
  color: var(--course-ink);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}

.day-videos {
  margin: 0 0 18px;
  padding: 14px;
  border-radius: 14px;
  border: 1px solid var(--course-line);
  background: var(--course-surface);
}

.day-videos-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  margin-bottom: 4px;
}

.day-videos-head h3 {
  margin: 0;
  font-size: 0.95rem;
}

.day-videos-meta {
  margin: 0 0 12px;
  font-size: 12px;
  color: var(--course-muted);
}

.day-video-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
  gap: 10px;
}

.day-video-card {
  border: 1px solid var(--course-line);
  border-radius: 12px;
  overflow: hidden;
  background: var(--course-input-bg);
}

.day-video-player,
.day-video-placeholder {
  width: 100%;
  aspect-ratio: 9 / 16;
  max-height: 260px;
  object-fit: cover;
  background: #000;
  display: block;
}

.day-video-placeholder {
  display: grid;
  place-items: center;
  color: var(--course-muted);
  font-size: 12px;
}

.day-video-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 10px;
  padding: 8px 10px 0;
  font-size: 12px;
  color: var(--course-muted);
}

.day-video-meta strong {
  color: var(--course-ink);
}

.day-video-prompt {
  margin: 6px 10px 10px;
  font-size: 11px;
  line-height: 1.4;
  color: var(--course-muted);
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.day-video-prompt-btn {
  width: calc(100% - 20px);
  padding: 0;
  border: 0;
  background: none;
  font-family: inherit;
  text-align: left;
  cursor: zoom-in;
}

.day-video-prompt-btn:hover {
  color: var(--course-ink);
}

.day-video-open {
  margin-left: auto;
  padding: 0;
  border: 0;
  background: none;
  font: inherit;
  color: var(--course-accent);
  cursor: pointer;
}

.day-video-open:hover {
  text-decoration: underline;
}

.day-videos-empty {
  margin: 0;
  font-size: 13px;
}

.focus-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 10px;
}

.focus-tag {
  color: var(--course-ink);
}

.detail-progress-ring {
  width: 72px;
  height: 72px;
  border-radius: 50%;
  flex-shrink: 0;
  display: grid;
  place-items: center;
  background:
    radial-gradient(circle at center, var(--course-ring-hole) 58%, transparent 59%),
    conic-gradient(var(--course-accent) var(--p), color-mix(in srgb, var(--course-ink) 12%, transparent) 0);
  font-size: 13px;
  font-weight: 600;
}

.task-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.task-card {
  border: 1px solid var(--course-line);
  border-radius: 14px;
  padding: 14px;
  background: var(--course-surface);
}

.task-card.done {
  border-color: rgba(111, 191, 138, 0.35);
}

.task-top {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 10px;
}

.task-type {
  margin: 0 0 4px;
  font-size: 12px;
  color: var(--course-accent);
}

.task-card h3 {
  margin: 0 0 6px;
  font-size: 1rem;
  color: var(--course-ink);
}

.task-brief {
  margin: 0;
  color: var(--course-muted);
  font-size: 13px;
  line-height: 1.5;
}

.task-status {
  flex-shrink: 0;
  align-self: flex-start;
  font-size: 12px;
  padding: 4px 8px;
  border-radius: 999px;
  border: 1px solid var(--course-line);
  color: var(--course-muted);
}

.task-status.on {
  color: var(--course-ok);
  border-color: rgba(111, 191, 138, 0.4);
}

.prompt-box {
  margin: 10px 0;
  border-radius: 10px;
  background: var(--course-input-bg);
  border: 1px solid var(--course-line);
  overflow: hidden;
}

.source-link-box {
  border-color: color-mix(in srgb, var(--course-accent, #6aa8ff) 35%, var(--course-line));
}

.source-link-text {
  word-break: break-all !important;
  white-space: pre-wrap !important;
}

.prompt-box-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 8px 10px;
  border-bottom: 1px solid var(--course-line);
  font-size: 12px;
  color: var(--course-muted);
}

.prompt-box pre {
  margin: 0;
  padding: 10px 12px;
  white-space: pre-wrap;
  word-break: break-word;
  font-size: 12.5px;
  line-height: 1.5;
  color: var(--course-ink);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}

.lock-in {
  margin: 0 0 10px;
  font-size: 12px;
  color: var(--course-lock);
}

.task-actions {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.locked-panel {
  padding: 28px 8px 20px;
  text-align: left;
}

.locked-panel h2 {
  margin: 8px 0 12px;
}

.locked-msg {
  margin: 0;
  color: var(--course-muted);
  line-height: 1.6;
  max-width: 36em;
}

.course-side {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.side-card h3 {
  margin: 0 0 4px;
  font-size: 0.95rem;
}

.side-desc {
  margin: 0 0 12px;
  font-size: 12px;
  color: var(--course-muted);
}

.lb-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.lb-list li {
  display: grid;
  grid-template-columns: 24px 1fr auto;
  gap: 8px;
  align-items: center;
  font-size: 13px;
}

.lb-list li.me {
  color: var(--course-accent);
}

.lb-rank {
  color: var(--course-muted);
}

.lb-name-btn {
  appearance: none;
  border: 0;
  background: transparent;
  padding: 0;
  margin: 0;
  text-align: left;
  color: inherit;
  font: inherit;
  cursor: pointer;
  text-decoration: underline;
  text-underline-offset: 2px;
}

.lb-name-btn:hover {
  color: var(--course-accent);
}

.instructor-view-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 12px;
}

.lb-score {
  color: var(--course-muted);
  font-size: 12px;
}

.course-error {
  color: #e58b8b;
  font-size: 13px;
}

.course-loading,
.dim {
  color: var(--course-muted);
}

.modal-mask {
  position: fixed;
  inset: 0;
  z-index: 80;
  background: rgba(0, 0, 0, 0.55);
  display: grid;
  place-items: center;
  padding: 20px;
}

.modal-card {
  width: min(560px, 100%);
  max-height: min(80vh, 720px);
  overflow: auto;
  background: var(--course-card);
  color: var(--course-ink);
  border: 1px solid var(--course-line);
  border-radius: 16px;
  padding: 16px;
}

.modal-head,
.modal-foot {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
}

.modal-head h3 {
  margin: 0;
  font-size: 1rem;
}

.modal-hint {
  margin: 12px 0;
  font-size: 13px;
  color: var(--course-muted);
}

.example-modal-card {
  width: min(920px, 100%);
  max-height: min(90vh, 980px);
}

.example-modal-img-link {
  display: block;
  margin: 10px 0 8px;
  cursor: zoom-in;
}

.example-modal-img {
  display: block;
  width: 100%;
  max-height: 52vh;
  object-fit: contain;
  background: #0c0d10;
  border-radius: 10px;
}

.example-modal-video {
  display: block;
  width: 100%;
  max-height: 52vh;
  margin: 10px 0 8px;
  background: #0c0d10;
  border-radius: 10px;
}

.example-modal-caption {
  margin: 0 0 10px;
  font-size: 13px;
  line-height: 1.55;
  color: var(--course-muted);
  white-space: pre-line;
}

.example-prompt-block {
  margin-top: 10px;
  padding: 10px 12px;
  border: 1px solid var(--course-line);
  border-radius: 10px;
  background: var(--course-bg, transparent);
}

.example-prompt-forbid {
  border-color: color-mix(in srgb, #c45c26 45%, var(--course-line));
}

.example-prompt-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 6px;
}

.example-prompt-head strong {
  font-size: 13px;
}

.example-prompt-block pre {
  margin: 0;
  white-space: pre-wrap;
  word-break: break-word;
  font-size: 12px;
  line-height: 1.5;
  font-family: inherit;
}

.eligible-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  max-height: min(52vh, 420px);
  overflow: auto;
  margin-bottom: 12px;
}

.eligible-item {
  display: grid;
  grid-template-columns: 18px 108px minmax(0, 1fr);
  gap: 10px;
  align-items: start;
  padding: 10px;
  border-radius: 12px;
  border: 1px solid var(--course-line);
  cursor: pointer;
  font-size: 13px;
  background: var(--course-surface);
}

.eligible-item.selected {
  border-color: rgba(9, 202, 245, 0.55);
  background: rgba(9, 202, 245, 0.08);
}

.eligible-check {
  margin-top: 4px;
}

.eligible-preview {
  width: 108px;
  aspect-ratio: 9 / 16;
  border-radius: 8px;
  overflow: hidden;
  background: #000;
  border: 1px solid var(--course-line);
}

.eligible-preview video,
.eligible-preview-img,
.eligible-preview-empty {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  background: #000;
}

.eligible-preview audio {
  width: 100%;
  margin-top: 36px;
}

.eligible-preview-empty {
  display: grid;
  place-items: center;
  color: var(--course-muted);
  font-size: 11px;
}

.eligible-copy {
  min-width: 0;
}

.eligible-item em {
  display: block;
  font-style: normal;
  color: var(--course-muted);
  margin-top: 4px;
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.eligible-item small {
  display: inline-block;
  margin: 6px 8px 0 0;
  color: var(--course-accent);
  font-size: 11px;
}

.submitted-media {
  margin: 12px 0;
  padding: 12px;
  border-radius: 12px;
  border: 1px solid rgba(111, 191, 138, 0.28);
  background: rgba(111, 191, 138, 0.06);
}

.submitted-media-head {
  font-size: 12px;
  color: var(--course-ok);
  margin-bottom: 8px;
}

.submitted-media-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
  gap: 10px;
}

.submitted-media-card {
  border: 1px solid var(--course-line);
  border-radius: 10px;
  overflow: hidden;
  background: var(--course-input-bg);
}

.submitted-media-player,
.submitted-media-placeholder {
  width: 100%;
  aspect-ratio: 9 / 16;
  max-height: 240px;
  object-fit: cover;
  display: block;
  background: #000;
}

.submitted-media-placeholder {
  display: grid;
  place-items: center;
  color: var(--course-muted);
  font-size: 12px;
}

.submitted-media-audio {
  width: 100%;
  display: block;
  margin: 18px 8px;
}

.submitted-media-meta {
  display: flex;
  gap: 8px;
  padding: 8px 10px;
  font-size: 12px;
  color: var(--course-muted);
}

.submitted-media-meta strong {
  color: var(--course-ink);
}

.submitted-media-meta + .day-video-prompt {
  margin-top: 0;
}

.note-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 12px;
  color: var(--course-muted);
  margin-bottom: 12px;
}

.note-field textarea {
  resize: vertical;
  border-radius: 10px;
  border: 1px solid var(--course-line);
  background: var(--course-input-bg);
  color: var(--course-ink);
  padding: 8px 10px;
  font: inherit;
}

.modal-foot {
  justify-content: flex-end;
}

.course-toast {
  position: fixed;
  left: 50%;
  bottom: 28px;
  transform: translateX(-50%);
  z-index: 90;
  padding: 10px 16px;
  border-radius: 999px;
  background: var(--course-toast-bg);
  border: 1px solid rgba(9, 202, 245, 0.35);
  color: var(--course-ink);
  font-size: 13px;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.35);
}

@media (max-width: 900px) {
  .course-main {
    grid-template-columns: 1fr;
  }
  .course-week {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}

</style>

<style>
html[data-theme="light"] .course-page {
  --course-ink: #1c1916;
  --course-muted: #5c564f;
  --course-card: #ffffff;
  --course-line: rgba(28, 25, 22, 0.12);
  --course-accent: #05a3c5;
  --course-ok: #2d7a48;
  --course-hero-bg:
    radial-gradient(120% 80% at 0% 0%, rgba(9, 202, 245, 0.22), transparent 55%),
    linear-gradient(160deg, #f4fbfe 0%, #eef7fb 55%, #f7fcfe 100%);
  --course-surface: #f2f8fb;
  --course-phase-bg:
    linear-gradient(165deg, rgba(9, 202, 245, 0.12), transparent 42%),
    #fff;
  --course-topic: #3f3a34;
  --course-input-bg: #fff;
  --course-toast-bg: #fff;
  --course-lock: #037a94;
  --course-ring-hole: #ffffff;
  color: #1c1916;
}
html[data-theme="light"] .day-badge.open-opened,
html[data-theme="light"] .day-badge.learn-done {
  color: #1f6b3a;
  background: rgba(111, 191, 138, 0.18);
}
html[data-theme="light"] .day-badge.open-locked {
  color: #6b6560;
  background: rgba(28, 25, 22, 0.05);
  border-color: rgba(28, 25, 22, 0.12);
}
html[data-theme="light"] .day-badge.learn-todo {
  color: #037a94;
}
html[data-theme="light"] .mode-tab.on {
  color: #fff;
}
html[data-theme="light"] .course-page .btn-primary,
html[data-theme="light"] .course-page a.btn-primary {
  color: #fff !important;
}
html[data-theme="light"] .detail-progress-ring {
  background:
    radial-gradient(circle at center, #fff 58%, transparent 59%),
    conic-gradient(var(--course-accent) var(--p), rgba(28, 25, 22, 0.1) 0);
}
</style>
