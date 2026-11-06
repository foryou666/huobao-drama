import { STYLE_CHAR, SHEET_CHAR } from './_cuojia_3d_jobs.mjs'

const FACE = 'static/cuojia-refs/xiaoying-face.jpg'

const LOCK = [
  '图片1是祝小萤已有三维定妆，只作五官骨相参考。',
  '必须是同一个十八岁少女：瓜子稚气脸，深棕瞳，细眉浅唇，心智未开的空静眼神，不是网红脸。',
  '发式保持双丫髻长发中分垂肩，可换钗饰。禁止换成另一个人。',
].join('')

export const EXTRA_JOBS = [
  {
    code: 'X01', type: 'character', entity_name: '祝小萤', group_label: '许家藕粉旧衣', set_default: false,
    filename: '祝小萤·许家藕粉旧衣.jpg',
    ref_src_static: FACE, force: true,
    look: `${LOCK}服装改为洗旧浅藕粉色交领长裙，米白里衣，旧布鞋。衣料旧但不脏，无泥土。这是第一集许家厅堂、廊下、闺房用的识别色，禁止豆绿色，禁止和丫鬟绿衣撞色。双手空垂，无表情。${STYLE_CHAR}${SHEET_CHAR}`,
  },
  {
    code: 'X02', type: 'character', entity_name: '祝小萤', group_label: '许家藕粉沾泥', set_default: false,
    filename: '祝小萤·许家藕粉沾泥.jpg',
    ref_src_static: FACE, force: true,
    look: `${LOCK}同一套浅藕粉交领旧裙，仅裙角、鞋面、裤脚有湿泥点，像刚从院子跑进来。禁止整件衣服糊满泥。禁止豆绿色。双手空垂，无表情。${STYLE_CHAR}${SHEET_CHAR}`,
  },
  {
    code: 'X03', type: 'character', entity_name: '祝小萤', group_label: '鹅黄徐家日常', set_default: true,
    filename: '祝小萤·鹅黄徐家日常.jpg',
    ref_src_static: FACE, force: true,
    look: `${LOCK}入徐家后的主服装：浅鹅黄色交领袄裙，干净柔软，米白里衣，浅金细绣边但不华贵，绣花软鞋。裙摆干净无泥。识别色为鹅黄，对应剧本秋千上那角鹅黄。禁止绿色，禁止大红嫁衣。双手空垂，无表情。${STYLE_CHAR}${SHEET_CHAR}`,
  },
  {
    code: 'X04', type: 'character', entity_name: '祝小萤', group_label: '青灰披风', set_default: false,
    filename: '祝小萤·青灰披风.jpg',
    ref_src_static: FACE, force: true,
    look: `${LOCK}内穿鹅黄交领袄裙，外罩一件偏大的青灰色男子披风（徐风清给她的），系带于颈前，不要帽子，不要蒙脸。出城去医馆用。双手空垂，无表情。${STYLE_CHAR}${SHEET_CHAR}`,
  },
  {
    code: 'X05', type: 'character', entity_name: '祝小萤', group_label: '立春月白', set_default: false,
    filename: '祝小萤·立春月白.jpg',
    ref_src_static: FACE, force: true,
    look: `${LOCK}一年后立春新衣：月白色交领长裙，比鹅黄更新更整齐，素银簪，干净布靴。体面但不堆金银。禁止绿色大红。双手空垂，无表情。${STYLE_CHAR}${SHEET_CHAR}`,
  },
  {
    code: 'X06', type: 'character', entity_name: '祝小萤', group_label: '徐家大婚', set_default: false,
    filename: '祝小萤·徐家大婚.jpg',
    ref_src_static: FACE, force: true,
    look: `${LOCK}第80集合卺正娶喜服：大红金绣，袖口内侧可有极小萤火虫暗纹，喜髻金钗，盖头掀到脑后露出整张脸。比船上临时嫁衣更华贵整齐。禁止蒙脸，禁止用手掀盖头。双手空垂，无表情。${STYLE_CHAR}${SHEET_CHAR}`,
  },
  {
    code: 'X07', type: 'character', entity_name: '崔姑娘', group_label: '红嫁衣', set_default: true,
    filename: '崔姑娘.jpg', force: true,
    look: [
      '崔姑娘，二十三岁中国女子，顶替逃婚的新娘，与祝小萤、红雪都不是同一人。',
      '长窄脸，丹凤眼眼尾明显上挑，眉峰锐，高鼻梁，薄唇，颧骨略高，妆容更盛有胭脂。',
      '不是圆脸幼态，不是丫鬟脸，不是网红脸。',
      '黑发高挽喜髻，金步摇红绒花，大红金绣凤纹嫁衣，盖头掀至脑后露出整张脸。',
      '双手空垂，无表情。',
      STYLE_CHAR, SHEET_CHAR,
    ].join(''),
  },
  {
    code: 'X08', type: 'character', entity_name: '红雪', group_label: '徐家丫鬟', set_default: true,
    filename: '红雪.jpg', force: true,
    look: [
      '红雪，十九岁徐家贴身丫鬟，与崔姑娘、祝小萤都不是同一人。',
      '圆脸宽下颌，粗短眉，圆杏眼，鼻头圆，唇略厚，肤色比新娘暗一度，有劳作感。',
      '禁止精致长脸，禁止丹凤眼，禁止浓妆，禁止网红脸。',
      '偏左抓髻用一条暗红布条，小粉花钗即可，不是满头金器。',
      '豆沙红色交领短袄，米灰布围裙，深灰长裙，布鞋。',
      '双手空垂，无表情。朴实护主。',
      STYLE_CHAR, SHEET_CHAR,
    ].join(''),
  },
]

export function buildExtraPrompt(job) {
  return job.look
}
