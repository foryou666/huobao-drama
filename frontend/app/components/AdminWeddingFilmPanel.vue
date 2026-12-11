<template>
  <div class="settings-scroll admin-channel-panel">
    <div class="settings-head">
      <h2 class="settings-title">{{ title }}</h2>
      <p class="settings-desc">{{ description }}</p>
    </div>

    <p v-if="error" class="aistarslab-remote-error">{{ error }}</p>
    <p v-else-if="loading" class="dim setup-desc">加载中…</p>

    <section v-if="form" class="setup-panel card">
      <div class="setup-panel-head compact">
        <div>
          <div class="setup-kicker">开关</div>
          <div class="setup-title">是否接单</div>
        </div>
      </div>
      <label class="wf-admin-check">
        <input v-model="form.enabled" type="checkbox" />
        <span>{{ enabledLabel }}</span>
      </label>
    </section>

    <section v-if="form" class="setup-panel card">
      <div class="setup-panel-head compact">
        <div>
          <div class="setup-kicker">样片复刻</div>
          <div class="setup-title">按时长一口价（元）</div>
          <div class="setup-desc">时长不超过该档秒数时，按这一档整部收费。标清是页面主价格。</div>
        </div>
      </div>
      <div class="wf-admin-table">
        <div class="wf-admin-row wf-admin-head">
          <span>不超过（秒）</span>
          <span>标清（元）</span>
          <span>高清（元）</span>
        </div>
        <div v-for="(tier, index) in form.tiers" :key="index" class="wf-admin-row">
          <input v-model.number="tier.max_sec" type="number" min="15" max="600" />
          <input v-model.number="tier.sd_yuan" type="number" min="1" />
          <input v-model.number="tier.hd_yuan" type="number" min="1" />
        </div>
      </div>
    </section>

    <section v-if="form" class="setup-panel card">
      <div class="setup-panel-head compact">
        <div>
          <div class="setup-kicker">定制剧情</div>
          <div class="setup-title">按分钟一口价</div>
        </div>
      </div>
      <div class="wf-admin-grid">
        <label>标清（元/分钟）<input v-model.number="form.custom_sd_yuan_per_min" type="number" min="1" /></label>
        <label>高清（元/分钟）<input v-model.number="form.custom_hd_yuan_per_min" type="number" min="1" /></label>
        <label>最长分钟<input v-model.number="form.custom_max_minutes" type="number" min="1" max="20" /></label>
        <label>客服联系方式<input v-model="form.service_contact" maxlength="80" placeholder="微信号或手机号" /></label>
        <label>样片最短秒数<input v-model.number="form.min_source_sec" type="number" min="4" max="120" /></label>
        <label>单段最长秒数<input v-model.number="form.segment_max_sec" type="number" min="4" max="30" /></label>
      </div>
    </section>

    <section v-if="form" class="setup-panel card">
      <div class="setup-panel-head compact">
        <div>
          <div class="setup-kicker">出片限制</div>
          <div class="setup-title">只走通道4当前启用账号</div>
          <div class="setup-desc">仅企业微短剧和婚礼微电影。通道固定为通道4，账号用通道4里当前启用的上游老号，积分不够也不改分到其它号。标清默认 S 2.5 Flash 480p。用户页面看不到这些。</div>
        </div>
      </div>
      <div class="wf-admin-grid">
        <label>出片通道<input value="通道4" type="text" readonly /></label>
        <label>上游账号<input :value="form.active_jimeng_label || '未启用'" type="text" readonly /></label>
        <label>模型
          <select v-model="form.model">
            <option value="jimeng-video-seedance-2.5-flash">S 2.5 Flash</option>
            <option value="jimeng-video-seedance-2.5">S 2.5</option>
            <option value="jimeng-video-seedance-2.0-fast">S 2.0 Fast</option>
            <option value="jimeng-video-seedance-2.0">S 2.0</option>
          </select>
        </label>
        <label>标清分辨率
          <select v-model="form.sd_resolution">
            <option value="480p">480p</option>
            <option value="720p">720p</option>
          </select>
        </label>
        <label>高清分辨率
          <select v-model="form.hd_resolution">
            <option value="480p">480p</option>
            <option value="720p">720p</option>
          </select>
        </label>
      </div>
    </section>

    <section v-if="showScripts && form?.industry_scripts" class="setup-panel card">
      <div class="setup-panel-head compact">
        <div>
          <div class="setup-kicker">行业剧本</div>
          <div class="setup-title">九个行业，每种三套口播</div>
          <div class="setup-desc">共 27 条。出片时【品牌名】填用户的店，【产品】填货。用户多写的卖点填进【定位语】。没写到的【证据】【数字】【时间】【赠品】【交期】【城市】用中性说法，不套示例里的店名。画面只指导镜头，不配音，不上字幕。改完点保存，下一条片子就用新词。</div>
        </div>
      </div>
      <details v-for="item in form.industry_scripts" :key="item.id" class="wf-script" :open="scriptOpen.has(item.id)" @toggle="onScriptToggle(item.id, $event)">
        <summary>{{ item.label }} · 3 种风格</summary>
        <div v-for="style in item.styles" :key="style.id" class="wf-style">
          <div class="setup-title">{{ style.label }}</div>
          <label v-for="(_, lineIndex) in style.lines" :key="`${style.id}-line-${lineIndex}`">
            第 {{ lineIndex + 1 }} 句
            <input v-if="style.speakers.length" v-model="style.speakers[lineIndex]" maxlength="8" placeholder="谁说" />
            <textarea v-model="style.lines[lineIndex]" rows="2" maxlength="120" />
          </label>
          <label v-for="(_, shotIndex) in style.shots" :key="`${style.id}-shot-${shotIndex}`">画面 {{ shotIndex + 1 }}（不配音、不上字幕）
            <input v-model="style.shots[shotIndex]" maxlength="80" />
          </label>
          <div class="wf-example">
            <div>示例口播</div>
            <p v-for="(line, lineIndex) in exampleLines(style)" :key="`${style.id}-ex-${lineIndex}`">{{ line }}</p>
          </div>
        </div>
      </details>
    </section>

    <div v-if="form" class="studio-upstream-actions">
      <button type="button" class="btn btn-sm" :disabled="saving" @click="save">
        {{ saving ? '保存中…' : '保存设置' }}
      </button>
    </div>
  </div>
</template>

<script setup>
import { onMounted, ref } from 'vue'
import { toast } from 'vue-sonner'
import { api } from '~/composables/useApi'

const props = defineProps({
  apiPath: { type: String, default: '/admin/wedding-film' },
  title: { type: String, default: '婚礼微电影' },
  description: {
    type: String,
    default: '用户只看到标清、高清和一口价。出片只走通道4当前启用的上游老号：标清 S 2.5 Flash 480p，高清按下面的高清分辨率。30 秒以内直接出一条，更长的成片才切段再拼接。',
  },
  enabledLabel: { type: String, default: '开放婚礼微电影下单' },
  showScripts: { type: Boolean, default: false },
})

const loading = ref(true)
const saving = ref(false)
const error = ref('')
const form = ref(null)
const scriptOpen = ref(new Set())

function onScriptToggle(id, event) {
  const next = new Set(scriptOpen.value)
  if (event.target.open) next.add(id)
  else next.delete(id)
  scriptOpen.value = next
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    form.value = await api.get(props.apiPath)
    const first = form.value?.industry_scripts?.[0]?.id
    if (first && !scriptOpen.value.size) scriptOpen.value = new Set([first])
  } catch (err) {
    error.value = err?.message || '读取失败'
  } finally {
    loading.value = false
  }
}

function exampleLines(style) {
  return (style?.lines || []).map((line) => {
    let text = String(line || '')
    for (const [key, value] of Object.entries(style?.sample || {})) text = text.split(key).join(value)
    return text
  })
}

async function save() {
  if (!form.value) return
  saving.value = true
  error.value = ''
  try {
    form.value = await api.put(props.apiPath, form.value)
    toast.success(`${props.title}设置已保存`)
  } catch (err) {
    error.value = err?.message || '保存失败'
    toast.error(error.value)
  } finally {
    saving.value = false
  }
}

onMounted(load)
</script>

<style scoped>
.wf-admin-check { display: flex; align-items: center; gap: 8px; margin-top: 8px; }
.wf-admin-table { display: grid; gap: 8px; margin-top: 12px; }
.wf-admin-row { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 8px; }
.wf-admin-head { color: var(--text-3); font-size: 12px; }
.wf-admin-row input, .wf-admin-grid input, .wf-admin-grid select {
  width: 100%;
  margin-top: 4px;
  padding: 8px 10px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--bg-input);
  color: var(--text-0);
}
.wf-admin-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; margin-top: 12px; }
.wf-admin-grid label { display: grid; color: var(--text-2); font-size: 13px; }
.wf-script { margin-top: 12px; border-top: 1px solid var(--border); }
.wf-script summary { cursor: pointer; padding: 12px 0; font-weight: 600; }
.wf-style { display: grid; gap: 8px; margin: 0 0 16px; padding-top: 8px; }
.wf-script label, .wf-style label { display: grid; color: var(--text-2); font-size: 13px; }
.wf-example { margin-top: 4px; padding: 10px 12px; border-radius: 8px; background: var(--bg-soft, rgba(0,0,0,.04)); color: var(--text-2); font-size: 13px; }
.wf-example p { margin: 4px 0; }
.wf-script textarea, .wf-script input, .wf-style textarea, .wf-style input {
  width: 100%;
  margin-top: 4px;
  padding: 8px 10px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--bg-input);
  color: var(--text-0);
  font: inherit;
}
.studio-upstream-actions { margin-top: 16px; }
</style>
