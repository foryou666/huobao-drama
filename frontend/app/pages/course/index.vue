<template>
  <div class="course-page">
    <header class="course-topbar">
      <div class="course-topbar-copy">
        <p class="course-kicker">{{ topbarKicker }}</p>
        <h1 class="course-title">{{ topbarTitle }}</h1>
        <p class="course-topbar-meta">
          已完成 {{ overview?.stats?.completed_days || 0 }}/{{ overview?.course?.total_days || 30 }} 天
          · 已交 {{ overview?.stats?.submitted_tasks || 0 }}
          <template v-if="enrollment?.start_date"> · 开营 {{ enrollment.start_date }}</template>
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
              <span>{{ s.username }} · D{{ s.current_day }} · 已交 {{ s.submitted_tasks }} · 完成 {{ s.completed_days }} 天</span>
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
                      v-if="mediaPlayUrl(clip.video_url || clip.media_url)"
                      class="day-video-player"
                      :src="mediaPlayUrl(clip.video_url || clip.media_url)"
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
                <div v-for="task in instructorDay.tasks || []" :key="task.key" class="instructor-task">
                  <div class="instructor-task-head">
                    <strong>{{ task.title }}</strong>
                    <span v-if="task.requires_homework === false" class="dim">练习 · 不用交</span>
                    <span v-else :class="{ on: task.submitted }">{{ task.submitted ? '已提交' : '未提交' }}</span>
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
                  <span class="diff-pill">{{ activeDay.tasks?.length || 4 }} 个任务</span>
                </p>
                <h2>{{ displayCourseTitle(activeDay.title) }}</h2>
                <div v-if="activeDay.summary" class="day-purpose">
                  <strong>今日学习目的</strong>
                  <p class="detail-summary">{{ activeDay.summary }}</p>
                </div>
                <div v-if="activeDay.materials?.length" class="day-materials">
                  <strong>今日资料（点击下载）</strong>
                  <div class="day-materials-row">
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
              </div>
              <div class="detail-progress-ring" :style="{ '--p': progressPct(activeDay) }">
                <span>{{ activeDay.progress?.done || 0 }}/{{ activeDay.progress?.total || 0 }}</span>
              </div>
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
                    v-if="mediaPlayUrl(clip.video_url || clip.media_url) && clip.status === 'completed'"
                    class="day-video-player"
                    :src="mediaPlayUrl(clip.video_url || clip.media_url)"
                    controls
                    preload="metadata"
                    playsinline
                  />
                  <div v-else class="day-video-placeholder">{{ statusLabel(clip.status) }}</div>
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
              <article
                v-for="(task, idx) in (activeDay.tasks || []).filter((t: any) => t && t.key)"
                :key="task.key"
                class="task-card"
                :class="{ done: task.submitted }"
              >
                <div class="task-top">
                  <div>
                    <p class="task-type">任务 {{ idx + 1 }} · {{ typeLabel(task.type) }}<span v-if="task.style"> · {{ styleLabel(task.style) }}</span></p>
                    <h3>{{ task.title }}</h3>
                    <p class="task-brief">{{ task.brief }}</p>
                  </div>
                  <span
                    class="task-status"
                    :class="{ on: task.submitted || task.requires_homework === false }"
                  >{{ task.requires_homework === false ? '练习 · 不用交' : (task.submitted ? '已提交' : '待完成') }}</span>
                </div>
                <div
                  v-if="task.submitted && task.submission?.review_match"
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

                <div v-if="task.submitted && task.submission?.resources?.length" class="submitted-media">
                  <div class="submitted-media-head">已提交素材</div>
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
                    {{ !dayCanSubmit ? '未开课' : (task.submitted ? '更新提交' : '交作业') }}
                  </button>
                </div>
              </article>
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
        <p class="course-more-hint">第8天起每天5条视频（4×15s + 1×30s）</p>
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
        <summary>30 日课表</summary>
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
            <span v-if="d.unlocked !== false && d.can_submit !== false && d.progress" class="day-progress">{{ d.progress.done }}/{{ d.progress.total }}</span>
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
        <template v-else>
          <p class="modal-hint">请选择尚未交过作业的生成记录。每条只能用一次。需要 {{ submitTask?.require_count || 1 }} 条。</p>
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
              暂无未使用过的记录。已提交过的图片/视频不会再出现；请先在本站新生成后再勾选。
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
import { mediaDisplayUrl } from '~/utils/media-url.js'

useHead({ title: '35天漫剧实战营' })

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
    name: '第二阶段 · 主剧本成片与镜头干货',
    days: '第9–25天',
    goal: '复刻、锁资产、按主剧本出片；第14–16天拆开景别/镜头角度/运镜。剪辑放到第32天以后。',
    topics: [
      '第9天：一键复刻爆款视频（4条）',
      '本剧资产（3D横屏）与人物/场景/声音/站位一致性',
      '第11–13天：参考素材 / 风格回炉 / 声音+站位',
      '第14–16天：景别（7条）/ 镜头角度（9条）/ 运镜（9条），一天一集',
      '第17–21天：正反打、人脸、回忆OS、音效、轴线',
      '第22–25天：钩子类型、剧本格式、夹帧跳帧穿模、字幕净版',
    ],
  },
  {
    id: 3,
    name: '第三阶段 · 精品导演与剪辑交付',
    days: '第26–35天',
    goal: '先精品提质（26–31），再剪辑交付（32–34），最后结营封面与全书证明（35）。',
    topics: [
      '第26–31天：有效运镜/禁带镜空镜、轴线视线、情绪层次、爽点兑现、开场提质、连载钩子',
      '第32–34天：粗剪看懂、色调轴线夹帧检查、声画贴点字幕净版',
      '第35天：封面图、工程/生成过程截图、全书证明、结营汇报',
    ],
  },
]
const toast = ref('')
let toastTimer: ReturnType<typeof setTimeout> | null = null

const examplePreview = ref<any>(null)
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
  return displayCourseTitle(activeDay.value?.title || overview.value?.course?.title || '35天漫剧实战营')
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
  const total = Number(day?.progress?.total || 0)
  const done = Number(day?.progress?.done || 0)
  if (!total) return '0%'
  return `${Math.round((done / total) * 100)}%`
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
  const url = mediaPlayUrl(clip.video_url || clip.media_url)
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
    dayDetail.value = res.day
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
    selectedDay.value = me.enrollment?.current_day || 1
    await loadDayDetail(selectedDay.value)
    if (me.is_instructor && viewMode.value === 'instructor') {
      await openInstructor()
    }
  } catch (err: any) {
    loadError.value = err?.message || '加载失败'
  } finally {
    loading.value = false
  }
}

async function openSubmit(day: number, task: any) {
  if (task?.requires_homework === false) {
    showToast('资产图练习不用交作业')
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

  if (task.type === 'checklist') return

  eligibleLoading.value = true
  try {
    const except = { day, taskKey: task.key }
    if (task.type === 'video') {
      const res = await courseAPI.eligibleVideos(50, undefined, except)
      eligibleItems.value = res.items || []
    } else if (task.type === 'image') {
      const res = await courseAPI.eligibleImages(50, except)
      eligibleItems.value = res.items || []
    } else if (task.type === 'subtitle_erase' || task.type === 'tts' || task.type === 'music') {
      const res = await courseAPI.eligibleTools(task.type)
      eligibleItems.value = res.items || []
    }
  } catch (err: any) {
    eligibleError.value = err?.message || '加载可选记录失败'
  } finally {
    eligibleLoading.value = false
  }
}

function closeSubmit() {
  submitOpen.value = false
  submitTask.value = null
}

async function doSubmit() {
  if (!submitTask.value) return
  submitError.value = ''
  const need = Number(submitTask.value.require_count || 1)
  if (submitTask.value.type !== 'checklist' && selectedIds.value.length < need) {
    submitError.value = `请至少选择 ${need} 条本站记录`
    return
  }
  submitting.value = true
  submittingKey.value = taskKeyId(submitDay.value, submitTask.value.key)
  try {
    const res = await courseAPI.submit(submitDay.value, submitTask.value.key, {
      resource_ids: submitTask.value.type === 'checklist' ? [] : selectedIds.value,
      note: submitNote.value || undefined,
    })
    if (res.overview) overview.value = res.overview
    await loadDayDetail(submitDay.value)
    closeSubmit()
    showToast('提交成功')
  } catch (err: any) {
    submitError.value = err?.message || '提交失败'
  } finally {
    submitting.value = false
    submittingKey.value = ''
  }
}

onMounted(reload)
onUnmounted(() => window.removeEventListener('keydown', onExampleKey))
</script>

<style scoped>
.course-page {
  --course-ink: #e8e4dc;
  --course-muted: #9a958c;
  --course-card: rgba(22, 24, 28, 0.92);
  --course-line: rgba(255, 255, 255, 0.08);
  --course-accent: #d4a574;
  --course-ok: #6fbf8a;
  --course-hero-bg:
    radial-gradient(120% 80% at 0% 0%, rgba(212, 165, 116, 0.18), transparent 55%),
    linear-gradient(160deg, #14161a 0%, #1a1d24 55%, #12141a 100%);
  --course-surface: rgba(255, 255, 255, 0.04);
  --course-phase-bg:
    linear-gradient(165deg, rgba(255, 255, 255, 0.04), transparent 42%),
    rgba(0, 0, 0, 0.18);
  --course-topic: rgba(232, 228, 220, 0.82);
  --course-input-bg: #0f1115;
  --course-toast-bg: #1e2229;
  --course-lock: #cbb79a;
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
  background: var(--course-surface);
  color: var(--course-muted);
  border-radius: 999px;
  padding: 6px 14px;
  cursor: pointer;
  font-size: 13px;
}

.mode-tab.on {
  color: #fff;
  background: var(--course-accent);
  border-color: var(--course-accent);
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
  border-color: rgba(212, 165, 116, 0.55);
  background: rgba(212, 165, 116, 0.1);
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
  border-color: rgba(212, 165, 116, 0.5);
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
  border-color: rgba(212, 165, 116, 0.35);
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
  border-color: rgba(212, 165, 116, 0.9);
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
  border-color: rgba(212, 165, 116, 0.45);
}

.day-cell.today {
  border-color: var(--course-accent);
  box-shadow: 0 0 0 1px rgba(212, 165, 116, 0.25);
}

.day-cell.active {
  background: rgba(212, 165, 116, 0.12);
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
  border-color: rgba(212, 165, 116, 0.35);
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

.day-materials {
  margin: 14px 0 4px;
  padding: 12px;
  border-radius: 12px;
  border: 1px solid var(--course-line);
  background: rgba(212, 165, 116, 0.08);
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
  line-height: 1.35;
  color: var(--course-muted);
}

.day-req,
.task-req {
  margin-top: 12px;
  padding: 10px 12px;
  border-radius: 10px;
  background: rgba(212, 165, 116, 0.08);
  border: 1px solid rgba(212, 165, 116, 0.22);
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
  line-height: 1.45;
  color: var(--course-muted);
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
  border-color: rgba(212, 165, 116, 0.55);
  background: rgba(212, 165, 116, 0.08);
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
  border: 1px solid rgba(212, 165, 116, 0.35);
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

:global(html[data-theme="light"]) .day-badge.open-opened,
:global(html[data-theme="light"]) .day-badge.learn-done {
  color: #1f6b3a;
  background: rgba(111, 191, 138, 0.18);
}

:global(html[data-theme="light"]) .day-badge.open-locked {
  color: #6b6560;
  background: rgba(28, 25, 22, 0.05);
  border-color: rgba(28, 25, 22, 0.12);
}

:global(html[data-theme="light"]) .day-badge.learn-todo {
  color: #8a4b12;
}

:global(html[data-theme="light"]) .mode-tab.on {
  color: #fff;
}

:global(html[data-theme="light"]) .course-page .btn-primary,
:global(html[data-theme="light"]) .course-page a.btn-primary {
  color: #fff !important;
}

:global(html[data-theme="light"]) .detail-progress-ring {
  background:
    radial-gradient(circle at center, #fff 58%, transparent 59%),
    conic-gradient(var(--course-accent) var(--p), rgba(28, 25, 22, 0.1) 0);
}
</style>

<style>
html[data-theme="light"] .course-page {
  --course-ink: #1c1916;
  --course-muted: #5c564f;
  --course-card: #ffffff;
  --course-line: rgba(28, 25, 22, 0.12);
  --course-accent: #8a5424;
  --course-ok: #2d7a48;
  --course-hero-bg:
    radial-gradient(120% 80% at 0% 0%, rgba(212, 165, 116, 0.22), transparent 55%),
    linear-gradient(160deg, #fff8ef 0%, #f6efe6 55%, #fbf7f1 100%);
  --course-surface: #f7f1e8;
  --course-phase-bg:
    linear-gradient(165deg, rgba(212, 165, 116, 0.12), transparent 42%),
    #fff;
  --course-topic: #3f3a34;
  --course-input-bg: #fff;
  --course-toast-bg: #fff;
  --course-lock: #8a6234;
  --course-ring-hole: #ffffff;
  color: #1c1916;
}
</style>
