import { STYLE_CHAR, SHEET_CHAR, STYLE_SCENE, STYLE_PROP } from './_cuojia_3d_jobs.mjs'

/**
 * 对照补台词剧本补全配角 / 高频场景 / 关键道具。
 * 已有主创与 3d资产 目录里的图不再重复。
 */
export const FILL_JOBS = [
  // —— 有台词的具名配角（剧本人物表未单列，但出场/对白很多）——
  {
    code: 'F01', type: 'character', entity_name: '随从', group_label: '定妆', set_default: true,
    filename: '随从.jpg',
    look: '许非墨贴身随从，三十余岁中国男子，精干清瘦，薄唇，眉眼机敏但不笑。黑发束巾。青灰色长随圆领袍，束腰，黑靴。明清随从，不是官老爷。双手空垂，无表情。',
  },
  {
    code: 'F02', type: 'character', entity_name: '管家', group_label: '定妆', set_default: true,
    filename: '管家.jpg',
    look: '徐府管家，五十余岁中国男子，圆脸微富态，花白短须，稳重谨慎。黑发冠巾。深褐色织暗纹圆领常服，牙色里衣，深色腰带，黑靴。府中总管，不是主人。双手空垂，无表情。',
  },
  {
    code: 'F03', type: 'character', entity_name: '厨娘', group_label: '定妆', set_default: true,
    filename: '厨娘.jpg',
    look: '徐府厨娘，四十余岁中国妇人，圆实面庞，法令纹，利落。黑发挽髻用布巾。深褐色交领短袄，洗旧米灰围裙，深色长裙，布鞋。厨房仆妇，不是贵妇。双手空垂，无表情。',
  },
  {
    code: 'F04', type: 'character', entity_name: '书吏', group_label: '定妆', set_default: true,
    filename: '书吏.jpg',
    look: '曲州衙门书吏，三十五岁中国文职男子，清瘦，戴圆框眼镜亦可无镜，文弱。黑发束冠。青色圆领公服，浅色里衣，墨色靴。案牍小吏，不是知府。双手空垂，无表情。',
  },
  {
    code: 'F05', type: 'character', entity_name: '许家族叔', group_label: '定妆', set_default: true,
    filename: '许家族叔.jpg',
    look: '许家管事族叔，五十岁中国男子，略富态，三角眼，薄唇下撇，刻薄霸道。黑发冠帽。深绛色暗纹长袍，玉带，黑靴。乡绅族长气，不是知府官服。双手空垂，无表情。',
  },
  {
    code: 'F06', type: 'character', entity_name: '门房', group_label: '定妆', set_default: true,
    filename: '门房.jpg',
    look: '宅门门房，四十余岁中国男子，晒黑脸，短须，老实。青布巾。洗旧深灰短褐，束腰，灯笼裤，布鞋。看门人，不是管家。双手空垂，无表情。',
  },
  {
    code: 'F07', type: 'character', entity_name: '门吏', group_label: '定妆', set_default: true,
    filename: '门吏.jpg',
    look: '衙门门吏，三十余岁中国男子，方脸，略横。黑布巾。暗青公门短袍，束带，黑靴。衙门口拦人的吏役，不是知府。双手空垂，无表情。',
  },
  {
    code: 'F08', type: 'character', entity_name: '喜娘', group_label: '定妆', set_default: true,
    filename: '喜娘.jpg',
    look: '婚礼喜娘，四十岁中国妇人，圆脸，喜气但不笑（定妆无表情）。黑发挽髻红绒花。大红交领袄裙金边，绣花鞋。民间喜娘，不是新娘。双手空垂。',
  },
  {
    code: 'F09', type: 'character', entity_name: '媒婆', group_label: '定妆', set_default: true,
    filename: '媒婆.jpg',
    look: '民间媒婆，五十岁中国妇人，颧骨高，嘴角纹深，精明。黑发髻金花钗。绛紫交领袄裙，深色披帛，绣花鞋。说媒的市井妇人。双手空垂，无表情。',
  },
  {
    code: 'F10', type: 'character', entity_name: '族老', group_label: '定妆', set_default: true,
    filename: '族老.jpg',
    look: '婚礼司礼族老，六十余岁中国男子，银白须，面容肃穆。深青长袍，鹤氅感但不夸张，黑靴。宗族长者。双手空垂，无表情。',
  },
  {
    code: 'F11', type: 'character', entity_name: '绣娘', group_label: '定妆', set_default: true,
    filename: '绣娘.jpg',
    look: '徐府绣娘，二十八岁中国女子，清瘦文静，不是丫鬟脸也不是贵女。黑发低髻。月白交领短袄，浅藕长裙，竹青围裙，布鞋。绣房女工。双手空垂，无表情。',
  },
  {
    code: 'F12', type: 'character', entity_name: '礼官', group_label: '定妆', set_default: true,
    filename: '礼官.jpg',
    look: '婚礼礼官，四十岁中国男子，长脸，声如洪钟的气质但定妆闭嘴。红底金边司仪袍，官帽式礼冠，黑靴。喜堂唱礼之人。双手空垂，无表情。',
  },
  {
    code: 'F13', type: 'character', entity_name: '衙役', group_label: '定妆', set_default: true,
    filename: '衙役.jpg',
    look: '曲州衙役，三十岁中国男子，壮实方脸。黑布包头。暗青短袍，束带，绑腿，皂靴。公门差役。双手空垂，无表情，不要持水火棍。',
  },
  {
    code: 'F14', type: 'character', entity_name: '宾客甲', group_label: '定妆', set_default: true,
    filename: '宾客甲.jpg',
    look: '许家宴席男宾客，四十岁中国男子，微胖，圆眼镜亦可无，爱嚼舌。青色绸袍，浅色里衣，布靴。体面中等人家宾客。双手空垂，无表情。',
  },
  {
    code: 'F15', type: 'character', entity_name: '宾客乙', group_label: '定妆', set_default: true,
    filename: '宾客乙.jpg',
    look: '许家宴席男宾客，三十五岁中国男子，瘦长脸，尖下巴，爱附和。茶褐色长袍，深色腰带。与宾客甲不是同一人。双手空垂，无表情。',
  },
  {
    code: 'F16', type: 'character', entity_name: '家丁甲', group_label: '定妆', set_default: true,
    filename: '家丁甲.jpg',
    look: '许家族叔身边家丁，三十岁中国壮汉，国字脸，短须。深灰短褐束腰，灯笼裤，布靴。私宅打手气，不是衙役。双手空垂，无表情。',
  },
  {
    code: 'F17', type: 'character', entity_name: '仆妇', group_label: '定妆', set_default: true,
    filename: '仆妇.jpg',
    look: '徐府中年仆妇，四十五岁中国妇人，面庞老实，微驼肩。深褐交领，灰围裙，布鞋。端茶传话的仆妇，与厨娘不是同一人，与丫鬟红雪绿烟不是同一人。双手空垂，无表情。',
  },
  {
    code: 'F18', type: 'character', entity_name: '摊主', group_label: '定妆', set_default: true,
    filename: '摊主.jpg',
    look: '曲州街头摊主，五十岁中国男子，晒黑，短须花白，热情市井。青布短褐，围裙，草鞋。卖糖人水果的摊贩。双手空垂，无表情，不要手持货物。',
  },
  {
    code: 'F19', type: 'character', entity_name: '船夫', group_label: '定妆', set_default: true,
    filename: '船夫.jpg',
    look: '运河船夫，四十五岁中国男子，皮肤黝黑，颧骨高，嗓门大的气质但定妆闭嘴。粗布短褐，束腰，灯笼裤，赤脚或草鞋。撑船的人，不是力夫少年。双手空垂，无表情，不要握桨。',
  },
  {
    code: 'F20', type: 'character', entity_name: '力夫甲', group_label: '定妆', set_default: true,
    filename: '力夫甲.jpg',
    look: '运河力夫甲，三十岁中国男子，精瘦晒黑，短发巾。洗旧土黄短褐，束腰，灯笼裤。搬货的船工。双手空垂，无表情。',
  },
  {
    code: 'F21', type: 'character', entity_name: '力夫乙', group_label: '定妆', set_default: true,
    filename: '力夫乙.jpg',
    look: '运河力夫乙，二十八岁中国男子，比力夫甲稍壮，圆脸，与力夫甲不是同一人。洗旧青灰短褐，束腰。双手空垂，无表情。',
  },
  {
    code: 'F22', type: 'character', entity_name: '妇人甲', group_label: '定妆', set_default: true,
    filename: '妇人甲.jpg',
    look: '曲州街坊妇人，三十五岁中国妇人，尖嘴圆腮，爱议论。深绿交领短袄，花布长裙，包髻。市井妇人，不是丫鬟。双手空垂，无表情。',
  },

  // —— 剧本高频场景（现有资产对不上徐府东院/门口/前院/夜景等）——
  { code: 'FS01', type: 'scene', entity_name: '徐府东院', time: '白日', filename: '徐府东院·白日.jpg', look: '徐府东院白日，空阔庭院，远处一座木秋千，海棠与石径，青砖地面，知府家院落但不宫廷。无人物。' },
  { code: 'FS02', type: 'scene', entity_name: '徐府东院', time: '夜', filename: '徐府东院·夜.jpg', look: '同一东院夜景，红灯笼，廊柱阴影，秋千剪影，月光。无人物。' },
  { code: 'FS03', type: 'scene', entity_name: '徐府门口', time: '白日', filename: '徐府门口·白日.jpg', look: '知府府门白日，朱红大门，石狮，门槛高，门额匾抽象笔触不要乱码，青石官道。无人物。' },
  { code: 'FS04', type: 'scene', entity_name: '徐府门口', time: '夜', filename: '徐府门口·夜.jpg', look: '知府府门夜，大红灯笼一对，门半掩，石阶，冷月光。无人物。' },
  { code: 'FS05', type: 'scene', entity_name: '徐府廊下', time: '白日', filename: '徐府廊下·白日.jpg', look: '徐府宽廊下白日，红柱，美人靠，地砖反光，可见院子。无人物。' },
  { code: 'FS06', type: 'scene', entity_name: '徐府前院', time: '白日', filename: '徐府前院·白日.jpg', look: '徐府前院白日，影壁，金鱼缸，太湖石，通往二门。无人物。' },
  { code: 'FS07', type: 'scene', entity_name: '徐府前院', time: '夜', filename: '徐府前院·夜.jpg', look: '徐府前院夜，灯笼，影壁投影，安静。无人物。' },
  { code: 'FS08', type: 'scene', entity_name: '徐府书房', time: '夜', filename: '徐府书房·夜.jpg', look: '知府书房夜，烛火，书架剪影，书案公文，窗纸暖光。无人物。' },
  { code: 'FS09', type: 'scene', entity_name: '徐府正堂', time: '白日', filename: '徐府正堂·白日.jpg', look: '徐府正堂白日，楠木梁柱，中堂山水，太师椅成排，庄重会客。匾额抽象不要乱码。无人物。' },
  { code: 'FS10', type: 'scene', entity_name: '曲州客栈', time: '夜', filename: '曲州客栈·夜.jpg', look: '曲州客栈客房与过道夜，油灯，木楼梯，窗外街灯。无人物。' },
  { code: 'FS11', type: 'scene', entity_name: '客船船舱', time: '夜', filename: '客船船舱·夜.jpg', look: '古装客船内舱夜，一盏油灯，窗外河面反光，木板铺位。无人物。' },
  { code: 'FS12', type: 'scene', entity_name: '医馆里间', time: '白日', filename: '医馆里间·白日.jpg', look: '医馆里间诊室白日，竹帘隔开，药柜一角，简陋木榻脉枕。无人物。' },
  { code: 'FS13', type: 'scene', entity_name: '医馆门口', time: '黄昏', filename: '医馆门口·黄昏.jpg', look: '医馆门脸黄昏，药葫芦幌子，台阶，晚霞照青石街。无人物。' },
  { code: 'FS14', type: 'scene', entity_name: '许家正厅', time: '夜', filename: '许家正厅·夜.jpg', look: '许家正厅夜，油灯，比知府家更小更旧的中等人家厅堂，祖宗牌位。无人物。' },
  { code: 'FS15', type: 'scene', entity_name: '徐府门房', time: '夜', filename: '徐府门房·夜.jpg', look: '府门内侧门房小间夜，木榻，灯笼，大门门闩可见。无人物。' },
  { code: 'FS16', type: 'scene', entity_name: '曲州衙门口', time: '白日', filename: '曲州衙门口·白日.jpg', look: '曲州衙门大门口白日，戒石，石狮，皂役班房，青天匾抽象笔触。无人物。' },
  { code: 'FS17', type: 'scene', entity_name: '宿州衙署', time: '白日', filename: '宿州衙署·白日.jpg', look: '外地宿州衙署白日，比曲州略简陋的官署院落，公堂外廊。无人物。' },
  { code: 'FS18', type: 'scene', entity_name: '宿州客栈', time: '夜', filename: '宿州客栈·夜.jpg', look: '宿州简陋客栈客房夜，木床，油灯，窗纸破一角。无人物。' },
  { code: 'FS19', type: 'scene', entity_name: '回府路上', time: '夜', filename: '回府路上·夜.jpg', look: '夜路回府，青石巷，远灯笼，柳树影，马车辙。无人物。' },
  { code: 'FS20', type: 'scene', entity_name: '徐府西厢', time: '夜', filename: '徐府西厢·夜.jpg', look: '徐府西厢闺房夜，烛火，木床屏风，窗可见院中树影。无人物。' },
  { code: 'FS21', type: 'scene', entity_name: '洞房', time: '白日', filename: '洞房·白日.jpg', look: '洞房白日，窗格大开日光充足均匀，红帐红被叠放整齐，地面干净无杂物，喜庆明亮空房。无人物。禁止阴暗恐怖打光。' },
  { code: 'FS22', type: 'scene', entity_name: '新房', time: '夜', filename: '新房·夜.jpg', look: '徐家另间新房夜，红烛，比正洞房略简，喜字。无人物。' },

  // —— 剧本里反复出现、现有目录没有的道具 ——
  { code: 'FP01', type: 'prop', entity_name: '银票', filename: '银票.jpg', look: '一叠明清银票，黄纸朱印，意象化文字不要乱码，白底静物。' },
  { code: 'FP02', type: 'prop', entity_name: '药包', filename: '药包.jpg', look: '一包用油纸扎好的中药包，麻绳，白底。' },
  { code: 'FP03', type: 'prop', entity_name: '断绳', filename: '断绳.jpg', look: '一截从中断裂的麻绳，断口毛糙，像秋千绳断了，白底。' },
  { code: 'FP04', type: 'prop', entity_name: '喜糖', filename: '喜糖.jpg', look: '几颗古装喜糖，红纸包裹，白底。' },
  { code: 'FP05', type: 'prop', entity_name: '红灯笼', filename: '红灯笼.jpg', look: '一只未点燃的明清大红灯笼，流苏，白底完整展示。' },
]

export function buildFillPrompt(job) {
  if (job.type === 'character') return `${job.look}${STYLE_CHAR}${SHEET_CHAR}`
  if (job.type === 'scene') return `${job.look}${STYLE_SCENE}`
  return `${job.look}${STYLE_PROP}`
}
