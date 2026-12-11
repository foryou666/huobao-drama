const ERA_PHRASES = {
  '童年': '小时候',
  '求学': '读书那几年',
  '年轻工作': '刚工作那会儿',
  '成家育儿': '成家以后',
  '退休以后': '退休以后'
}

const PERSON_FALLBACK = {
  '其他': '那个人'
}

function answerOf(answers, key, fallback) {
  const value = answers && answers[key]
  return value && String(value).trim() ? String(value).trim() : fallback
}

function clean(value) {
  return String(value || '').replace(/[。！？!?，,；;]+$/, '')
}

function hash(value) {
  let h = 0
  const text = String(value || '')
  for (let i = 0; i < text.length; i++) {
    h = (h * 31 + text.charCodeAt(i)) | 0
  }
  return Math.abs(h)
}

function pick(variants, seed, offset) {
  return variants[(seed + offset) % variants.length]
}

const OPENINGS = [
  function (era, place) { return era + '在' + place + '，那阵子日子过得慢。' },
  function (era, place) { return '说起' + place + '，我就想起' + era + '。' },
  function (era, place) { return '我的' + era + '，是在' + place + '过的。' },
  function (era, place) { return era + '，我还住在' + place + '。现在闭着眼都能想起来。' }
]

const SOUNDS = [
  function (sound) { return sound + '的声音，到现在还常在我耳朵里响。' },
  function (sound) { return '那时候最忘不掉的，是' + sound + '。' },
  function (sound) { return '闭上眼，先听见的还是' + sound + '。' },
  function (sound) { return sound + '一响，那几年就回来了。' }
]

const CRAFTS = [
  function (craft) { return '日子没什么花样，我就' + craft + '，一天天过。' },
  function (craft) { return '那时候我最常做的事，就是' + craft + '。' },
  function (craft) { return '别的都记不清了，只记得自己总在' + craft + '。' },
  function (craft) { return '一年一年，靠的就是' + craft + '这件事。' }
]

const PERSONS = [
  function (person) { return '人到这岁数，最想跟' + person + '说句话。' },
  function (person) { return '心里最惦记的，还是' + person + '。' },
  function (person) { return '有几句话，我一直留给' + person + '。' },
  function (person) { return '要是只能跟一个人说，那就是' + person + '。' }
]

const DETAILS = [
  function (detail) { return detail + '。这些事，我一直记着。' },
  function (detail) { return detail + '。当时只觉得平常，现在才知道珍贵。' },
  function (detail) { return '我还记得，' + detail + '。' },
  function (detail) { return detail + '，想起来就像在昨天。' }
]

const ENDINGS = [
  function (line) { return line + '。这句话，我攒了一辈子。' },
  function (line) { return line + '。只是以前，总说不出口。' },
  function (line) { return line + '。你听见了吗？' },
  function (line) { return line + '。今天，我终于说出来了。' }
]

function buildShots(seed, era, place, sound, craft, person, detail, line) {
  const structures = [
    [
      function () { return place + '的老屋里，老人翻到一张旧合照，手指停住。' },
      function () { return '镜头推进照片，照片铺满画面，变成' + era + '的' + place + '。' },
      function () { return sound + '响起，年轻时的我在' + craft + '，光落在手边。' },
      function () { return person + '坐在一旁，我看着他，没说话。' },
      function () { return detail + '。' },
      function () { return '回到现在，老人慢慢说完最后一句，镜头停在照片上。' }
    ],
    [
      function () { return sound + '先响起来，画面还是暗的。' },
      function () { return '画面亮起：' + era + '的' + place + '，我在' + craft + '。' },
      function () { return '一个年轻的背影转过身，是' + person + '。' },
      function () { return detail + '。' },
      function () { return '声音淡下去，画面回到现在的老人。' },
      function () { return '老人看着' + person + '，把那句话轻轻说完。' }
    ],
    [
      function () { return '桌上一只旧物件，老人的手慢慢擦过它。' },
      function () { return '切到' + era + '的' + place + '，我正' + craft + '。' },
      function () { return sound + '从远处传来。' },
      function () { return person + '走进画面，站在我旁边。' },
      function () { return detail + '。' },
      function () { return '回到那只旧物件，老人抬起头，话音落下。' }
    ],
    [
      function () { return '现在的老人坐在' + place + '，窗外是' + sound + '。' },
      function () { return '切到' + era + '：年轻时的我在' + craft + '。' },
      function () { return person + '在旁边，年轻得不像话。' },
      function () { return detail + '。' },
      function () { return '两个时间在同一画面里交叠，老人看着年轻时的自己。' },
      function () { return '镜头落回老人手里的旧照片，话音轻轻落下。' }
    ]
  ]
  const structure = pick(structures, seed, 3)
  return structure.map(function (make) { return make() })
}

function buildScript(data) {
  const payload = data || {}
  const answers = payload.answers || {}
  const seed = hash(JSON.stringify(answers)) + (Number(payload.nonce) || 0)

  const eraKey = answerOf(answers, 'era', '年轻的时候')
  const era = ERA_PHRASES[eraKey] || eraKey
  const place = answerOf(answers, 'place', '江南老巷')
  const soundRaw = answerOf(answers, 'sound', '巷子里的叫卖声')
  const craft = answerOf(answers, 'craft', '把手艺一点点做熟')
  const personRaw = answerOf(answers, 'person', '女儿')
  const person = PERSON_FALLBACK[personRaw] || personRaw
  const detail = clean(answerOf(answers, 'detail', '她总在我回头的时候，才悄悄坐下'))
  const finalLine = clean(answerOf(answers, 'line', '有些话我一直没来得及说'))
  const accent = answerOf(answers, 'accent', '苏州话口音')
  const sound = soundRaw.replace(/(的)?声音$/, '')

  const lines = [
    pick(OPENINGS, seed, 0)(era, place),
    pick(SOUNDS, seed, 1)(sound),
    pick(CRAFTS, seed, 2)(craft),
    pick(PERSONS, seed, 3)(person),
    pick(DETAILS, seed, 4)(detail),
    finalLine.length <= 10 ? pick(ENDINGS, seed, 5)(finalLine) : finalLine + '。'
  ]

  const titles = [
    place + ' · 那句话我一直没说',
    era + '的' + place,
    '写给' + person + '的一段回忆',
    place + ' · 一幕旧时光'
  ]

  return {
    id: 'script_' + Date.now(),
    title: pick(titles, seed, 6),
    subtitle: era + '的故事',
    duration: 25,
    resolution: '480p',
    ratio: '9:16',
    accent: accent,
    speaker: '现在的老人本人（第一人称）',
    lines: lines,
    shots: buildShots(seed, era, place, sound, craft, person, detail, finalLine),
    voice: accent + '，语速慢，尾音轻；说话人始终是现在的老人，回忆里的人物不说话'
  }
}

module.exports = { buildScript: buildScript }
