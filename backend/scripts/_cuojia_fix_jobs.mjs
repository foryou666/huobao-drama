import { STYLE_CHAR, SHEET_CHAR, STYLE_PROP } from './_cuojia_3d_jobs.mjs'

const ADULT = [
  '祝小萤，十八岁刚成年的中国少女，身高约一六零，七头身成年比例，锁骨与肩宽是青年女性。',
  '瓜子脸但下颌已经成型，不是婴儿肥儿童脸；眼睛是正常东亚成年少女大小。',
  '心智未开所以表情空静闭嘴，但身体必须是十八岁，不是十二岁，不是幼童。',
  '禁止儿童脸，禁止小学生身材，禁止二次元幼态大眼，禁止Q版，禁止网红脸。',
].join('')

const FACE_LOCK = [
  '图片1是同一位十八岁祝小萤的三维定妆，只作五官骨相与年龄参考。',
  '必须是同一个十八岁成年少女，头身比例、脸型、瞳色保持一致。禁止画成幼童。',
].join('')

export const FIX_JOBS = [
  {
    code: 'R08', type: 'character', entity_name: '喜娘', group_label: '定妆', set_default: true,
    filename: '喜娘.jpg',
    look: [
      '婚礼喜娘，四十岁已婚中年中国妇人，圆脸，法令纹，不是新娘，不是十八岁。',
      '喜娘佣人装：桃红色或枣红色交领短袄，配深藏青或深褐色长裙，可系浅色布围裙，金边极窄。',
      '绝对禁止大红金绣嫁衣，禁止凤纹霞帔，禁止盖头，禁止凤冠，禁止新娘喜服。',
      '头发挽普通中年妇人髻，只插一朵小红绒花，不是满头金钗。',
      '这是搀扶新娘的喜娘，不是新娘本人。双手空垂，无表情。',
      STYLE_CHAR, SHEET_CHAR,
    ].join(''),
  },
  {
    code: 'RXY0', type: 'character', entity_name: '祝小萤', group_label: '鹅黄徐家日常', set_default: true,
    filename: '祝小萤·鹅黄徐家日常.jpg', first_face: true,
    look: [
      ADULT,
      '发式：黑发双丫髻，长发中分垂肩，浅金小花钗，不是儿童抓髻。',
      '浅鹅黄色交领袄裙，干净柔软，米白里衣，浅金细绣边但不华贵，绣花软鞋。裙摆干净。',
      '识别色鹅黄。禁止绿色，禁止大红嫁衣。双手空垂，无表情。',
      STYLE_CHAR, SHEET_CHAR,
    ].join(''),
  },
  {
    code: 'RXY1', type: 'character', entity_name: '祝小萤', group_label: '替嫁红嫁衣', set_default: false,
    filename: '祝小萤·替嫁红嫁衣.jpg', use_face: true,
    look: [
      FACE_LOCK, ADULT,
      '发式改为成年女子喜髻，金钗红绒花，盖头掀到脑后完全露出整张脸，禁止蒙脸，禁止儿童双丫髻。',
      '大红金绣喜服交领袄裙，金线牡丹，多层裙摆。绣花喜鞋。',
      '这是十八岁新娘，不是童养媳幼童。双手空垂，无表情。',
      STYLE_CHAR, SHEET_CHAR,
    ].join(''),
  },
  {
    code: 'RXY2', type: 'character', entity_name: '祝小萤', group_label: '徐家大婚', set_default: false,
    filename: '祝小萤·徐家大婚.jpg', use_face: true,
    look: [
      FACE_LOCK, ADULT,
      '发式成年喜髻金钗，盖头掀到脑后露出整张脸。禁止儿童双丫髻，禁止蒙脸。',
      '第80集合卺正娶喜服：大红金绣更华贵整齐，袖口内侧可有极小萤火虫暗纹。',
      '十八岁成年新娘体态。双手空垂，无表情。',
      STYLE_CHAR, SHEET_CHAR,
    ].join(''),
  },
  {
    code: 'RXY3', type: 'character', entity_name: '祝小萤', group_label: '许家藕粉旧衣', set_default: false,
    filename: '祝小萤·许家藕粉旧衣.jpg', use_face: true,
    look: [
      FACE_LOCK, ADULT,
      '双丫髻长发垂肩。洗旧浅藕粉色交领长裙，米白里衣，旧布鞋。衣料旧但不脏。禁止豆绿色。双手空垂。',
      STYLE_CHAR, SHEET_CHAR,
    ].join(''),
  },
  {
    code: 'RXY4', type: 'character', entity_name: '祝小萤', group_label: '许家藕粉沾泥', set_default: false,
    filename: '祝小萤·许家藕粉沾泥.jpg', use_face: true,
    look: [
      FACE_LOCK, ADULT,
      '同一套浅藕粉交领旧裙，仅裙角鞋面有湿泥点。禁止整件糊泥。禁止豆绿色。双手空垂。',
      STYLE_CHAR, SHEET_CHAR,
    ].join(''),
  },
  {
    code: 'RXY5', type: 'character', entity_name: '祝小萤', group_label: '青灰披风', set_default: false,
    filename: '祝小萤·青灰披风.jpg', use_face: true,
    look: [
      FACE_LOCK, ADULT,
      '内穿鹅黄交领袄裙，外罩一件偏大的青灰色男子披风，系带于颈前，不要帽子不要蒙脸。双手空垂。',
      STYLE_CHAR, SHEET_CHAR,
    ].join(''),
  },
  {
    code: 'RXY6', type: 'character', entity_name: '祝小萤', group_label: '立春月白', set_default: false,
    filename: '祝小萤·立春月白.jpg', use_face: true,
    look: [
      FACE_LOCK, ADULT,
      '一年后立春新衣：月白色交领长裙，素银簪，干净布靴。体面但不堆金银。成年十八岁体态。双手空垂。',
      STYLE_CHAR, SHEET_CHAR,
    ].join(''),
  },
  {
    code: 'RP01', type: 'prop', entity_name: '喜糖', filename: '喜糖.jpg',
    look: [
      '明清婚礼喜果：一只粗瓷小碟里盛着冰糖、蜜饯、桂圆，另有两三个用红棉纸或红绢布简单包裹的果子。',
      '禁止现代扭结糖果纸，禁止塑料包装，禁止巧克力，禁止超市喜糖，禁止缎面锦囊礼袋。',
      STYLE_PROP,
    ].join(''),
  },
  {
    code: 'RP02', type: 'prop', entity_name: '红灯笼', filename: '红灯笼.jpg',
    look: [
      '一只明清竹骨糊红棉纸的宫灯，可见竹条骨架与纸筋，上下木口，红穗流苏，未点蜡烛。',
      '禁止塑料，禁止电镀金圈，禁止现代灯具，禁止LED，禁止光滑化纤面料灯笼。',
      STYLE_PROP,
    ].join(''),
  },
  {
    code: 'RP03', type: 'prop', entity_name: '黑靴子', filename: '黑靴子.jpg',
    look: [
      '一双明清男子皂靴，黑色布面或薄皮，方头，厚布底或薄木底，靴筒中高。',
      '禁止现代皮靴，禁止橡胶底，禁止马靴，禁止拉链，禁止西装皮鞋。',
      STYLE_PROP,
    ].join(''),
  },
  {
    code: 'RP04', type: 'prop', entity_name: '库房钥匙', filename: '库房钥匙.jpg',
    look: [
      '一串明清中国铜钥匙，扁平片状带齿，黄铜包浆，用麻绳或铜环串起，可带一块小铜牌。',
      '禁止西式圆杆骷髅钥匙，禁止现代钥匙圈，禁止汽车钥匙。',
      STYLE_PROP,
    ].join(''),
  },
  {
    code: 'RP05', type: 'prop', entity_name: '药包', filename: '药包.jpg',
    look: [
      '一包中药：黄草纸或桑皮纸折叠成长条药包，麻绳十字捆，纸上毛笔药名用抽象笔触不要乱码。',
      '禁止现代牛皮纸礼盒，禁止快递包装，禁止塑料袋。',
      STYLE_PROP,
    ].join(''),
  },
  {
    code: 'RP06', type: 'prop', entity_name: '书信', filename: '书信.jpg',
    look: [
      '一封明清书札：宣纸信笺对折，外裹素纸，朱砂印，红绳捆扎，不是西式信封。',
      '禁止红色火漆蜡封，禁止欧洲蜡印，禁止现代信封邮票。文字意象化。',
      STYLE_PROP,
    ].join(''),
  },
]
