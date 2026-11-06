import { STYLE_CHAR, SHEET_CHAR, STYLE_GROUP, SHEET_GROUP, STYLE_PROP, STYLE_SCENE } from './_cuojia_3d_jobs.mjs'

const PERIOD_CLOTH = [
  '明清中国服装与织物：苎麻、棉布、丝绸，交领或圆领，布盘扣或系带。',
  '禁止牛仔布，禁止牛仔裤，禁止西式尖领衬衫，禁止金属纽扣，禁止橡胶底，禁止凯尔特纹，禁止欧洲斗篷，禁止民国立领秀禾，禁止现代旗袍当主结构。',
].join('')

/**
 * 第二轮：剧本出场仍缺的具名配角 + 过现代的衣物道具。
 */
export const FILL2_JOBS = [
  {
    code: 'F23', type: 'character', entity_name: '仆妇甲', group_label: '定妆', set_default: true,
    filename: '仆妇甲.jpg',
    look: '徐府仆妇甲，三十八岁中国妇人，长脸，薄唇，爱嚼舌。黑发包髻布巾。深青交领短袄，洗旧灰围裙，深褐长裙，布鞋。与已有「仆妇」不是同一人，脸更长更尖。双手空垂，无表情。',
  },
  {
    code: 'F24', type: 'character', entity_name: '仆妇乙', group_label: '定妆', set_default: true,
    filename: '仆妇乙.jpg',
    look: '徐府仆妇乙，四十二岁中国妇人，圆脸微胖，犹豫胆怯。黑发低髻。土黄交领短袄，米灰围裙，布鞋。与仆妇、仆妇甲都不是同一人。双手空垂，无表情。',
  },
  {
    code: 'F25', type: 'character', entity_name: '下人甲', group_label: '定妆', set_default: true,
    filename: '下人甲.jpg',
    look: '徐府男下人甲，三十二岁中国男子，瘦长脸，爱低声议论。青布巾。洗旧深灰短褐束腰，灯笼裤，布鞋。府中杂役，不是管家也不是洒墨。双手空垂，无表情。',
  },
  {
    code: 'F26', type: 'character', entity_name: '下人乙', group_label: '定妆', set_default: true,
    filename: '下人乙.jpg',
    look: '徐府男下人乙，二十八岁中国男子，圆脸短须，声音更低。青布短褐，束腰，灯笼裤。与下人甲不是同一人。双手空垂，无表情。',
  },
  {
    code: 'F27', type: 'character', entity_name: '衙役甲', group_label: '定妆', set_default: true,
    filename: '衙役甲.jpg',
    look: '曲州衙役甲，三十五岁中国男子，方脸爱笑但不笑（定妆闭嘴），爱看热闹。黑布包头。暗青公门短袍，束带，绑腿，皂靴。与已有「衙役」不是同一人，脸更宽。双手空垂，无表情，不要持棍。',
  },
  {
    code: 'F28', type: 'character', entity_name: '衙役乙', group_label: '定妆', set_default: true,
    filename: '衙役乙.jpg',
    look: '曲州衙役乙，二十九岁中国男子，瘦高，爱打量人。黑布包头。暗青短袍束带，皂靴。与衙役、衙役甲都不是同一人。双手空垂，无表情，不要持棍。',
  },
  {
    code: 'F29', type: 'character', entity_name: '船夫甲', group_label: '定妆', set_default: true,
    filename: '船夫甲.jpg',
    look: '运河船夫甲，四十岁中国男子，晒黑，络腮短须，摇头摆手的市井气但定妆闭嘴。粗布土黄短褐，束腰，灯笼裤，草鞋。与已有「船夫」不是同一人。双手空垂，不要握桨。',
  },
  {
    code: 'F30', type: 'character', entity_name: '船夫乙', group_label: '定妆', set_default: true,
    filename: '船夫乙.jpg',
    look: '运河船夫乙，三十三岁中国男子，精瘦，挠头的气质但定妆闭嘴。青灰短褐束腰，赤脚草鞋。与船夫、船夫甲都不是同一人。双手空垂，无表情。',
  },
  {
    code: 'F31', type: 'character', entity_name: '妇人乙', group_label: '定妆', set_default: true,
    filename: '妇人乙.jpg',
    look: '曲州街坊妇人乙，四十岁中国妇人，圆眼，爱打量人。土黄交领短袄，花布长裙，包髻。与已有「妇人甲」不是同一人，更矮更圆。双手空垂，无表情。',
  },
  {
    code: 'F32', type: 'character', entity_name: '围观妇人', group_label: '定妆', set_default: true,
    filename: '围观妇人.jpg',
    look: '曲州街头围观妇人，三十岁中国妇人，尖下巴，爱看热闹。绛色交领短袄，深色长裙，包髻红绳。市井妇人，不是丫鬟不是贵妇。与妇人甲、妇人乙都不是同一人。双手空垂，无表情。',
  },
  {
    code: 'F33', type: 'character', entity_name: '围观众甲', group_label: '定妆', set_default: true,
    filename: '围观众甲.jpg',
    look: '徐府门口围观男众甲，四十五岁中国男子，瘦削，爱低声议论。青色长衫，布靴。中等人家街坊，不是官差。双手空垂，无表情。',
  },
  {
    code: 'F34', type: 'character', entity_name: '匠人', group_label: '定妆', set_default: true,
    filename: '匠人.jpg',
    look: '徐府雇来的木匠，五十岁中国男子，晒黑，额纹深，短花白须，老实手艺人。青布巾。洗旧褐短褐挽袖，束腰，灯笼裤，布鞋。栽树架秋千的匠人，不是管家。双手空垂，不要持斧锯。无表情。',
  },
  {
    code: 'F35', type: 'character', entity_name: '许家长辈', group_label: '定妆', set_default: true,
    filename: '许家长辈.jpg',
    look: '许家堂上长辈，六十五岁中国男子，银白短须，面容古板。深青长袍暗纹，方巾，黑靴。乡绅族长气，不是知府，与许家族叔不是同一人（更老更瘦）。双手空垂，无表情。',
  },
  {
    code: 'F36', type: 'character', entity_name: '家丁乙', group_label: '定妆', set_default: true,
    filename: '家丁乙.jpg',
    look: '许家族叔身边家丁乙，二十六岁中国壮汉，短须，国字脸比家丁甲更年轻。深灰短褐束腰，灯笼裤，布靴。私宅打手，不是衙役。与家丁甲不是同一人。双手空垂，无表情。',
  },
  {
    code: 'F37', type: 'character', entity_name: '轿夫', group_label: '定妆', set_default: true,
    filename: '轿夫.jpg',
    look: '婚礼轿夫，三十四岁中国男子，晒黑精瘦，肩宽。红布抹额，洗旧暗红短褐束腰，灯笼裤，布鞋。抬花轿的人。双手空垂，不要抬轿杆。无表情。',
  },
  {
    code: 'G05', type: 'character', entity_name: '满院下人', group_label: '群像', set_default: true, group: true,
    filename: '满院下人群像.jpg',
    look: '四名明清徐府下人并排全身合影：两名男杂役短褐束腰，一名中年仆妇围裙，一名年轻女下人交领短袄。不同面孔，不是红雪绿烟洒墨管家。',
  },

  {
    code: 'RP07', type: 'prop', entity_name: '补好的衣裳', filename: '补好的衣裳.jpg', force: true,
    look: [
      '一件明清男子交领短褐平铺白底：平纹苎麻或粗棉土布，深青灰色，交领右衽，布结盘扣。',
      '肩肘有同色旧布补丁，针脚可见。袖口翻开内侧绣两只极小金线萤火虫。',
      '必须是平纹土布，绝对禁止斜纹牛仔，禁止水洗猫须，禁止靛蓝牛仔裤面料，禁止尖领衬衫，禁止金属纽扣。无人体。',
      PERIOD_CLOTH, STYLE_PROP,
    ].join(''),
  },
  {
    code: 'RP08', type: 'prop', entity_name: '男士青衣', filename: '男士青衣.jpg', force: true,
    look: [
      '一件明清男子洗旧交领青布长袍，悬挂或平铺三视图，苎麻棉布，交领右衽，布带束腰痕迹，不是牛仔。',
      '袖口内侧隐约两只小小萤火虫金线绣。衣料旧有补丁感但不破烂。',
      '禁止牛仔布水洗纹，禁止西式西装，禁止尖领衬衫。无人体。',
      PERIOD_CLOTH, STYLE_PROP,
    ].join(''),
  },
  {
    code: 'RP09', type: 'prop', entity_name: '女士披风', filename: '女士披风.jpg', force: true,
    look: [
      '一件明清女子青灰色交领斗篷，中式立领或交领，前襟布盘扣或丝带系结，可有风帽但是中式连帽不是尖巫师帽。',
      '素净素织，可有暗云纹，不是欧洲丝绒。',
      '禁止凯尔特纹金属扣，禁止欧洲斗篷，禁止拉链，禁止羊绒大衣。无人体。',
      PERIOD_CLOTH, STYLE_PROP,
    ].join(''),
  },
  {
    code: 'RP10', type: 'prop', entity_name: '许家喜服', filename: '许家的喜服.jpg', force: true,
    look: [
      '许家女子大红交领袄裙喜服平铺或悬挂，金绣牡丹，交领右衽，比知府家嫁衣略旧略素。',
      '必须是明清交领袄裙，不是民国立领秀禾，不是旗袍领盘扣短袄配马面裙现代款。',
      '禁止西装立领，禁止现代秀禾照，禁止西式蕾丝。无人体。',
      PERIOD_CLOTH, STYLE_PROP,
    ].join(''),
  },
  {
    code: 'RP11', type: 'prop', entity_name: '库房钥匙', filename: '库房钥匙.jpg', force: true,
    look: [
      '一串中国古代铜锁钥匙：每把都是扁平薄铜片，像小铲或直尺，一端开孔穿麻绳，一端有简单缺齿，不是圆柱。',
      '可挂一枚方孔铜钱。包浆黄铜。',
      '绝对禁止西式圆杆钥匙，禁止欧洲城堡钥匙，禁止现代齿槽钥匙，禁止钥匙圈金属环。',
      STYLE_PROP,
    ].join(''),
  },
  {
    code: 'FP06', type: 'prop', entity_name: '红盖头', filename: '红盖头.jpg',
    look: '一方明清新娘红盖头，红绸金穗，叠放或半展开，白底无人体。禁止蕾丝头纱，禁止西式白婚纱。',
  },
  {
    code: 'FP07', type: 'prop', entity_name: '花轿', filename: '花轿.jpg',
    look: '一顶明清红绸花轿完整展示，竹木轿身，红绸帷，金黄流苏，空轿无轿夫无人。白底。禁止汽车，禁止西式马车。',
  },
  {
    code: 'FP08', type: 'prop', entity_name: '油灯', filename: '油灯.jpg',
    look: '一盏明清铜油灯或瓷灯盏，灯芯，未点或微焰，白底。禁止煤油灯玻璃罩现代款，禁止电灯泡。',
  },
  {
    code: 'FP09', type: 'prop', entity_name: '茶碗', filename: '茶碗.jpg',
    look: '一只明清粗瓷茶碗，青白釉，可配木托，白底。禁止玻璃杯，禁止马克杯，禁止咖啡杯。',
  },
  {
    code: 'RP12', type: 'prop', entity_name: '针线笸箩', filename: '竹编针线笸箩.jpg', force: true,
    look: [
      '一只明清浅口圆形竹编针线笸箩，沿口矮，细竹篾编织，不要西式野餐篮高提手。',
      '筐内：一把中国老式铁打交股剪（张小泉一类：两片熟铁交叉铆接，柄上两个很小的圆铁环，刀身较短，黑铁包浆生锈感），几个棉线线球，红绳络子，碎布头，铜顶针，布针插。',
      '剪刀必须是中国古式小环铁剪，柄环又小又圆。',
      '绝对禁止现代办公剪，禁止塑料柄，禁止不锈钢厨房剪，禁止西洋大椭圆环裁缝剪，禁止木芯工业线轴，禁止塑料线轴。',
      STYLE_PROP,
    ].join(''),
  },
  {
    code: 'FS21R', type: 'scene', entity_name: '洞房', time: '白日', filename: '洞房·白日.jpg', force: true,
    look: [
      '明清知府家洞房白日，窗格大开，充足明亮的日光均匀洒满全屋，暖金色清晰可见家具细节，不是阴暗恐怖片。',
      '红帐红被叠放整齐，架子床，喜字窗花，红烛未点。青砖地面干净空旷，可有整洁红地毯。',
      '禁止地上扔鞋、碎布、杂物，禁止凌乱被褥，禁止烟雾体积光，禁止灰尘丁达尔，禁止恐怖片打光，禁止水印文字。无人物无动物。',
      STYLE_SCENE,
    ].join(''),
  },
  {
    code: 'G06', type: 'character', entity_name: '满院宾客', group_label: '群像', set_default: true, group: true,
    filename: '满院宾客群像.jpg',
    look: '五名明清许家酒宴宾客并排全身合影：三名中年男宾青褐长衫，两名女眷深色袄裙。中等人家体面，不是官宦不是新郎新娘。不同面孔，与宾客甲、宾客乙不是同一批人。双手空垂，无表情。',
  },
  {
    code: 'G07', type: 'character', entity_name: '满堂宾客', group_label: '群像', set_default: true, group: true,
    filename: '满堂宾客群像.jpg',
    look: '五名明清知府喜堂观礼宾客并排全身合影：男宾绸袍玉带，女眷喜庆但不穿嫁衣，比许家宾客更体面。不是新郎新娘不是礼官族老。不同面孔。双手空垂，无表情。',
  },
  {
    code: 'F38', type: 'character', entity_name: '孩童甲', group_label: '定妆', set_default: true,
    filename: '孩童甲.jpg',
    look: '明清街巷少年甲，个头只到成人胸口，圆脸短眉，未束冠，青布巾。洗旧土黄短褐，灯笼裤，布鞋。徐府院子里跟着祝小萤荡秋千的邻家少年。不是祝小萤，不是成人官员。双手空垂，无表情。',
  },
  {
    code: 'F39', type: 'character', entity_name: '孩童乙', group_label: '定妆', set_default: true,
    filename: '孩童乙.jpg',
    ref_src_static: 'static/cuojia-refs/kid-a.jpg',
    look: [
      '图片1只作年龄和身高体型参考。必须是另一个明清街巷少年乙，瘦长脸，比参考图略瘦，同一矮小个头。',
      '未束冠，洗旧青灰短褐，布鞋。禁止青年长脸，禁止偶像脸，禁止成人身高，禁止复制参考图的五官。',
      '与孩童甲不是同一人。双手空垂，无表情。',
    ].join(''),
  },
  {
    code: 'F40', type: 'character', entity_name: '车夫', group_label: '定妆', set_default: true,
    filename: '车夫.jpg',
    look: '明清马车车夫，四十岁中国男子，晒黑方脸，短须。青布巾。洗旧褐短褐束腰，灯笼裤，布鞋。解缰绳赶车的人，不是随从不是洒墨。双手空垂，不要持鞭。无表情。',
  },
]

export function buildFill2Prompt(job) {
  if (job.look && (job.look.includes(STYLE_PROP) || job.look.includes(STYLE_CHAR) || job.look.includes(STYLE_SCENE))) return job.look
  if (job.type === 'character' && job.group) return `${job.look}${STYLE_GROUP}${SHEET_GROUP}`
  if (job.type === 'character') return `${job.look}${STYLE_CHAR}${SHEET_CHAR}`
  if (job.type === 'scene') return `${job.look}`
  return `${job.look}${STYLE_PROP}`
}
