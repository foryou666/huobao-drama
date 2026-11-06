/** 《错嫁有喜》3D 写实资产提示词（角色四视图 + 场景 + 道具） */

export const STYLE_CHAR = [
  '电影级写实三维CG人物渲染，虚幻引擎5，高精度数字人，真实人体比例和五官比例，次表面散射皮肤，真实丝绸纱布褶皱。',
  '这是3D角色定妆设定图，不是真人照片，不是真人实拍，可见轻微CG材质与轮廓光。',
  '不要二次元，不要动漫大眼，不要Q版，不要洋娃娃，不要2D插画，不要网红精修脸。',
  '明清古装，禁止现代服装、禁止西装高跟鞋针织衫。',
].join('')

export const SHEET_CHAR = [
  '纯白色无缝背景，一张图左右构图，影棚柔光。',
  '左侧：正面近身半身照（胸部以上），镜头完全正面平视，人物直视镜头，无表情，平静中性，闭嘴，五官清晰无遮挡。',
  '右侧：全身三视图，从左到右依次全身正面照、全身侧面照、全身背面照，站直，双臂自然垂于身侧，从头到脚完整入画，服装发型与左侧完全一致。',
  '不要微笑，不要皱眉，不要手持道具，不要抱物，不要用手当动作，不要帽子口罩墨镜挡脸，不要文字水印，不要画面标注，不要彩色背景。',
].join('')

export const STYLE_GROUP = [
  '电影级写实三维CG群像定妆照，虚幻引擎5，高精度数字人。不是真人照片。',
  '不要二次元，不要Q版，不要2D插画。明清古装。',
].join('')

export const SHEET_GROUP = [
  '纯白色无缝背景，所有人物在同一画面里并排站立全身入画，左右排布，像一张合影。',
  '镜头平视正面，所有人无表情，双手自然下垂。',
  '禁止上下分成两层，禁止三视图拼板，禁止把每个人拆成独立格子，禁止文字水印。',
].join('')

export const STYLE_SCENE = [
  '电影级写实三维CG场景设定图，虚幻引擎5环境渲染，明清古装建筑与陈设，真实木质、砖石、青瓦、布料材质，电影灯光。',
  '这是3D场景概念图，不是真人实拍照片。',
  '画面中不出现任何人物，不出现动物，不出现动态主体。禁止文字水印，禁止无法阅读的乱码招牌。',
].join('')

export const STYLE_PROP = [
  '电影级写实三维CG道具设定图，白色纯净无缝背景，完整展示道具主体，无人物无场景，高清材质与结构细节。',
  '不是真人照片。禁止文字水印，禁止手持，禁止现代工业制品外观。',
].join('')

export const JOBS = [
  // —— 角色 ——
  {
    code: 'C01', type: 'character', entity_name: '祝小萤', group_label: '幼年', set_default: false,
    filename: '祝小萤·九岁.jpg',
    ref_src: 'C:\\lingjing\\错嫁有喜\\人物\\祝小萤 九岁.jpg',
    look: '保持参考图中的同一人物与同一套豆绿色古装、双丫髻、珍珠花钗与颈间小银锁。双手空着自然下垂。',
  },
  {
    code: 'C02', type: 'character', entity_name: '祝小萤', group_label: '豆绿色日常', set_default: true,
    filename: '祝小萤·豆绿色日常.jpg',
    look: '祝小萤，十八岁中国少女，心智未开、清秀稚气，不是网红脸也不是贵女。瓜子脸，深棕瞳，眼尾微垂，细眉浅唇，表情完全空白平静。黑发双丫髻，珍珠花钗，长发中分垂肩。洗旧的豆绿色交领长裙，米白里衣，裙摆与袖口微旧微脏有泥土感，绣花布鞋。双手空着自然下垂，不要抱包袱。气质痴傻认死理，安静站立。',
  },
  {
    code: 'C03', type: 'character', entity_name: '祝小萤', group_label: '替嫁红嫁衣', set_default: false,
    filename: '祝小萤·替嫁红嫁衣.jpg',
    look: '祝小萤，十八岁，与日常版同一张脸同一骨相同一双丫髻。身穿大红金绣喜服交领袄裙，金线牡丹纹，多层裙摆，红色流苏耳饰。红盖头掀到脑后完全露出整张脸，不要蒙脸，不要用手掀盖头。双手空着自然下垂。无表情，平静中性。绣花喜鞋。',
  },
  {
    code: 'C04', type: 'character', entity_name: '徐风清', group_label: '知府常服', set_default: true,
    filename: '徐风清·知府常服.jpg',
    look: '徐风清，二十八岁中国男子，曲州知府，清俊沉稳，剑眉星目，高鼻薄唇，下颌利落，气质把妻子当宝但不轻佻。黑发束冠，青玉冠饰。深青色织金山水纹圆领常服，米白交领里衣，青玉带，黑色官靴。袖口外侧不要绣萤火虫。双手空着自然下垂。无表情正面。与许非墨不是同一人，面容更温润成熟。',
  },
  {
    code: 'C05', type: 'character', entity_name: '许非墨', group_label: '青年官员常服', set_default: true,
    filename: '许非墨·青年官员常服.jpg',
    look: '许非墨，二十四岁中国青年官员，面容冷清俊美但眼神薄凉傲慢，薄唇，眉峰更锐。黑发高束金冠。深黑色圆领官常服，暗纹云纹不要山水，不要萤火虫刺绣，白里衣，冷色玉带，黑靴。新官服挺括。双手空着自然下垂。无表情。与徐风清不是同一人，更冷更薄。',
  },
  {
    code: 'C06', type: 'character', entity_name: '许非墨', group_label: '少年', set_default: false,
    filename: '许非墨·少年.jpg',
    ref_src: 'C:\\lingjing\\错嫁有喜\\人物\\许非墨少年.jpg',
    look: '保持参考图中的同一人物与浅灰蓝竹纹交领袍、束发玉冠。双手空着自然下垂。不要复制参考图上的任何文字标注。',
  },
  {
    code: 'C07', type: 'character', entity_name: '徐老夫人', group_label: '定妆', set_default: true,
    filename: '徐老夫人.jpg',
    look: '徐老夫人，七十岁上下中国老年贵妇，银白发髻，金珠点翠凤钗，面容慈中带威，法令纹明显，不是笑脸。深褐色织金牡丹袄裙，米白交领里衣，暗金滚边，绣花鞋。双手空着自然下垂，不要拄拐杖，不要手持茶杯。张嘴就凶、心里最软的祖母气质，但定妆无表情。',
  },
  {
    code: 'C08', type: 'character', entity_name: '崔姑娘', group_label: '红嫁衣', set_default: true,
    filename: '崔姑娘.jpg',
    look: '崔姑娘，二十岁中国女子，五官比祝小萤更精致世故，眉眼利落，不是痴傻气质。黑发挽喜髻。大红金绣嫁衣交领袄裙，金线花纹，红色流苏额饰。红盖头掀到脑后完全露出整张脸，不要蒙脸。双手空着自然下垂。无表情。船上顶替逃婚的新娘。',
  },
  {
    code: 'C09', type: 'character', entity_name: '红雪', group_label: '徐家丫鬟', set_default: true,
    filename: '红雪.jpg',
    look: '红雪，十九岁中国女子，徐家丫鬟，清秀护主，眉眼温顺。黑发双丫髻粉花钗。豆沙红色交领短袄，米灰色布围裙系腰，深色长裙，布鞋。双手空着自然下垂。无表情。处处护着小萤的贴身丫鬟。',
  },
  {
    code: 'C10', type: 'character', entity_name: '绿烟', group_label: '徐家丫鬟', set_default: true,
    filename: '绿烟.jpg',
    look: '绿烟，二十岁中国女子，徐家丫鬟，圆脸微胖真实比例，右唇下一颗小痣，心思活但不是恶毒脸。黑发双丫髻淡绿花钗。豆绿色交领短袄，灰色短围裙，米白里衣，布鞋。双手空着自然下垂。无表情，不要微笑。爱攀高枝的市井气，仍是丫鬟装束。',
  },
  {
    code: 'C11', type: 'character', entity_name: '绿梅', group_label: '许家丫鬟', set_default: true,
    filename: '绿梅.jpg',
    look: '绿梅，十八岁中国女子，许家丫鬟，清秀瘦削，眉眼机灵但不笑。黑发双丫髻白花钗。青绿色交领短袄，米白围腰，深青绿长裙，布鞋。双手空着自然下垂。无表情。与绿烟不是同一人，脸更瘦更秀。',
  },
  {
    code: 'C12', type: 'character', entity_name: '白眉大夫', group_label: '定妆', set_default: true,
    filename: '白眉大夫.jpg',
    look: '白眉大夫，六十岁中国老医者，眉毛全白，花白长须，发髻用木簪束起，面容清癯严厉。米白交领医袍，褐边深色腰带，布鞋。双手空着自然下垂。无表情。古装民间大夫，不要现代白大褂。',
  },
  {
    code: 'C13', type: 'character', entity_name: '洒墨', group_label: '徐府小厮', set_default: true,
    filename: '洒墨.jpg',
    look: '洒墨，二十岁中国男子，徐风清小厮，瘦高，嘴快但定妆不笑。黑发束高髻青布巾。洗旧蓝灰色短褐，束腰，灯笼裤，布裹腿，布鞋。双手空着自然下垂。无表情，不要嬉皮笑脸。府中小厮，不是公子。',
  },
  {
    code: 'G01', type: 'character', entity_name: '船夫与力夫', group_label: '群像', set_default: true, group: true,
    filename: '船夫与力夫群像.jpg',
    look: '三名明清运河船工并排站立：一名中年船夫粗布短褐持空（手仍下垂不要真握桨），两名力夫甲乙，肤色晒黑，短褐束腰，灯笼裤布鞋。不同面孔。全身合影。',
  },
  {
    code: 'G02', type: 'character', entity_name: '许家亲族仆从', group_label: '群像', set_default: true, group: true,
    filename: '许家亲族仆从群像.jpg',
    look: '五名明清许家宾客与仆从并排：两名中年男宾客青衫，一名女眷深色袄裙，两名男仆短褐。不同面孔。体面但不是皇亲。全身合影。',
  },
  {
    code: 'G03', type: 'character', entity_name: '宗族老和摊主', group_label: '群像', set_default: true, group: true,
    filename: '宗族老和摊主群像.jpg',
    look: '四名明清市井人物并排：两名花白胡须宗族老人长袍，两名街头摊主短褐围裙。不同面孔。全身合影。',
  },
  {
    code: 'G04', type: 'character', entity_name: '老虔婆与仆妇', group_label: '群像', set_default: true, group: true,
    filename: '老虔婆与仆妇群像.jpg',
    look: '两名明清女性并排：左侧老虔婆卖糖人，五十余岁，深色短袄围裙；右侧中年仆妇，深色交领，双手空垂不要怀抱匣子。不同面孔。全身合影。',
  },

  // —— 道具 ——
  { code: 'P01', type: 'prop', entity_name: '小银锁', group_label: '主图', filename: '小银锁.jpg', look: '一只古装儿童长命银锁，椭圆锁片，边角烧黑了一块，银链，白底特写。' },
  { code: 'P02', type: 'prop', entity_name: '同心络', group_label: '主图', filename: '同心络.jpg', look: '祝小萤手打的红色同心结络子，红绳编结，金铃铛与流苏，白底特写。' },
  { code: 'P03', type: 'prop', entity_name: '碎花包袱', group_label: '主图', filename: '碎花包.jpg', look: '褪色碎花布小包袱，打结，旧布，明清民间，白底。' },
  { code: 'P04', type: 'prop', entity_name: '库房钥匙', group_label: '主图', filename: '库房钥匙.jpg', look: '一串明清铜钥匙，老旧铜绿，环扣，白底。' },
  { code: 'P05', type: 'prop', entity_name: '库房账本', group_label: '主图', filename: '库房账本.jpg', look: '线装旧账本，黄纸墨字，封面深褐，白底。账本合上，字迹不要乱码。' },
  { code: 'P06', type: 'prop', entity_name: '三根绳结', group_label: '主图', filename: '三根绳结.jpg', look: '三根打了结的麻绳，并排，白底。' },
  { code: 'P07', type: 'prop', entity_name: '秋千架', group_label: '主图', filename: '秋千架.jpg', look: '明清庭院木质秋千架，深色木，麻绳坐板，白底完整展示。' },
  { code: 'P08', type: 'prop', entity_name: '衙门账册', group_label: '主图', filename: '衙门账册.jpg', look: '官府线装账册，封面更规整，白底。合上不要乱码。' },
  { code: 'P09', type: 'prop', entity_name: '男士青衣', group_label: '主图', filename: '男士青衣.jpg', look: '一件男子旧青衣平铺或立体悬挂，袖口内侧隐约两只小小萤火虫刺绣，洗旧，白底，无人体。' },
  { code: 'P10', type: 'prop', entity_name: '草兔子', group_label: '主图', filename: '草兔子.jpg', look: '用干草扎成的小兔子手工艺，粗糙可爱，白底。' },
  { code: 'P11', type: 'prop', entity_name: '书信', group_label: '主图', filename: '书信.jpg', look: '一封折好的古装书信，宣纸红泥印，白底。不要可阅读的现代字。' },
  { code: 'P12', type: 'prop', entity_name: '食盒', group_label: '主图', filename: '食盒.jpg', look: '多层朱漆提梁食盒，明清，白底。' },
  { code: 'P13', type: 'prop', entity_name: '许家喜服', group_label: '主图', filename: '许家的喜服.jpg', look: '许家女子大红喜服平铺或悬挂，金绣，比徐家嫁衣略旧，白底无人体。' },
  { code: 'P14', type: 'prop', entity_name: '女士披风', group_label: '主图', filename: '女士披风.jpg', look: '古装女子深色斗篷披风，有帽兜，素净，白底无人体。' },
  { code: 'P15', type: 'prop', entity_name: '药方', group_label: '主图', filename: '药方.jpg', look: '一张中医药方纸，毛笔字，压镇纸，白底。字迹意象化不要乱码。' },
  { code: 'P16', type: 'prop', entity_name: '黑靴子', group_label: '主图', filename: '黑靴子.jpg', look: '一双明清男子黑色官靴，侧面立体，白底。' },
  { code: 'P17', type: 'prop', entity_name: '跨火盆', group_label: '主图', filename: '跨火盆.jpg', look: '婚礼用铜火盆，盆中炭火，白底。' },
  { code: 'P18', type: 'prop', entity_name: '针线笸箩', group_label: '主图', filename: '竹编针线笸箩.jpg', look: '竹编针线笸箩，内有剪刀络子碎布线团，白底。' },
  { code: 'P19', type: 'prop', entity_name: '合卺酒具', group_label: '主图', filename: '龙凤雕花蜡烛合卺酒杯.jpg', look: '一对龙凤雕花红烛与一对合卺酒杯，白底组合静物。' },
  { code: 'P20', type: 'prop', entity_name: '补好的衣裳', group_label: '主图', filename: '补好的衣裳.jpg', look: '一件男子旧衣补好叠放，袖口内侧两只小萤火虫绣，白底无人体。' },
  { code: 'P21', type: 'prop', entity_name: '婚书', group_label: '主图', filename: '婚书.jpg', look: '一张展开的古装婚书，红纸金边，印章，白底。文字意象化。' },
  { code: 'P22', type: 'prop', entity_name: '文房四宝', group_label: '主图', filename: '文房四宝.jpg', look: '笔墨纸砚文房四宝一套，白底静物。' },
  { code: 'P23', type: 'prop', entity_name: '红木匣子', group_label: '主图', filename: '红木匣子.jpg', look: '一只红木首饰匣，雕花铜锁，半开，白底。' },
  { code: 'P24', type: 'prop', entity_name: '首饰匣', group_label: '主图', filename: '首饰匣.jpg', look: '漆器首饰匣，打开可见简单钗环，白底。' },

  // —— 场景 ——
  { code: 'S01', type: 'scene', entity_name: '许家后院', time: '白日', filename: '许家后院·白日.jpg', look: '许家老宅后院，白日，青石板，月亮门，灰瓦白墙，略显陈旧的中等人家，不是豪门。' },
  { code: 'S02', type: 'scene', entity_name: '许家廊下', time: '黄昏', filename: '许家廊下·黄昏.jpg', look: '许家回廊，黄昏灯影初上，红灯笼，廊柱，青石地面。' },
  { code: 'S03', type: 'scene', entity_name: '祝小萤的屋子', time: '夜', filename: '祝小萤的屋子.jpg', look: '狭小空荡闺房，一张木床一张桌，油灯，几乎没有陈设，夜。' },
  { code: 'S04', type: 'scene', entity_name: '许家角门', time: '夜', filename: '许家角门·夜.jpg', look: '许家侧门角门，夜，灯笼，巷口青石路。' },
  { code: 'S05', type: 'scene', entity_name: '渡口', time: '清晨', filename: '渡口·清晨.jpg', look: '江南运河渡口清晨，木跳板，客船桅杆，薄雾江面，石阶。' },
  { code: 'S06', type: 'scene', entity_name: '客船船舱', time: '白日', filename: '客船船舱·白日.jpg', look: '古装客船内舱，木窗可见河面，条凳，炉边，白日散射光。' },
  { code: 'S07', type: 'scene', entity_name: '曲州码头', time: '白日', filename: '曲州码头.jpg', look: '曲州码头白日，石埠头，货船，岸边商铺灰瓦。' },
  { code: 'S08', type: 'scene', entity_name: '运河喜船', time: '白日', filename: '运河水面·喜船·白日.jpg', look: '运河水面白日，一艘扎红绸的喜船，红灯笼，波光。' },
  { code: 'S09', type: 'scene', entity_name: '曲州街头迎亲', time: '白日', filename: '曲州街头迎亲·白日.jpg', look: '曲州街道白日迎亲布置，红绸花轿停在街心，两边铺面，无人物。' },
  { code: 'S10', type: 'scene', entity_name: '徐家知府喜堂', time: '夜', filename: '徐家知府府邸喜堂·夜.jpg', look: '知府府邸喜堂夜，红烛成排，喜字，红绸，高堂太师椅，华贵但不宫廷。' },
  { code: 'S11', type: 'scene', entity_name: '徐家内室', time: '夜', filename: '徐家内室·夜.jpg', look: '徐家洞房内室夜，红帐红烛，架子床，喜被，暖光。' },
  { code: 'S12', type: 'scene', entity_name: '徐家内室', time: '雨夜', filename: '徐家内室·雨夜.jpg', look: '同一内室雨夜，窗纸被雨打湿，烛火摇，地面反光，更冷更湿。' },
  { code: 'S13', type: 'scene', entity_name: '徐家正厅', time: '夜', filename: '徐家正厅·夜.jpg', look: '知府正厅夜，楠木梁柱，匾额山水中堂，宫灯，太师椅，庄重。匾额文字用抽象笔触不要乱码。' },
  { code: 'S14', type: 'scene', entity_name: '徐家正院', time: '白日', filename: '徐家正院·白日.jpg', look: '徐府正院白日，四方天井，金鱼缸，太湖石，海棠。' },
  { code: 'S15', type: 'scene', entity_name: '徐家前厅', time: '白日', filename: '徐家前厅·白日.jpg', look: '徐家前厅会客，白日，红木家具，茶几屏风。' },
  { code: 'S16', type: 'scene', entity_name: '徐家前厅', time: '傍晚', filename: '徐家前厅·傍晚.jpg', look: '徐家前厅傍晚，斜阳入堂，灯未全上。' },
  { code: 'S17', type: 'scene', entity_name: '徐家书房', time: '白日', filename: '徐家书房·白日.jpg', look: '知府书房白日，书架，书案笔架，窗边绿植。' },
  { code: 'S18', type: 'scene', entity_name: '徐家二门院落', time: '下午', filename: '徐家二门院落·下午.jpg', look: '二门内院落下午，垂花门，影壁，地砖。' },
  { code: 'S19', type: 'scene', entity_name: '徐家偏院廊下', time: '白日', filename: '徐家偏院廊下·白日.jpg', look: '偏院抄手游廊白日，美人靠，花木。' },
  { code: 'S20', type: 'scene', entity_name: '徐家东院秋千', time: '傍晚', filename: '徐家东院·秋千·傍晚.jpg', look: '东院空地傍晚，一座木秋千，银杏或海棠，暖霞。' },
  { code: 'S21', type: 'scene', entity_name: '徐家后院游廊', time: '白日', filename: '徐家后院游廊·白日.jpg', look: '后院游廊白日，花窗漏光，盆景。' },
  { code: 'S22', type: 'scene', entity_name: '徐家喜房', time: '夜', filename: '徐家喜房·夜晚.jpg', look: '另间喜房夜，红帐较简，烛光。' },
  { code: 'S23', type: 'scene', entity_name: '徐家窗边', time: '下午', filename: '徐家窗边·下午.jpg', look: '绣楼窗边下午，花窗木榻，可见院中树。' },
  { code: 'S24', type: 'scene', entity_name: '徐家门外', time: '黄昏', filename: '徐家门外·黄昏.jpg', look: '知府府门外黄昏，石狮，红灯笼，青石官道。' },
  { code: 'S25', type: 'scene', entity_name: '徐家院中梅树', time: '白日', filename: '徐家院中·梅子树·白日.jpg', look: '院中一棵梅子树白日，青梅，石桌。' },
  { code: 'S26', type: 'scene', entity_name: '徐府厨房', time: '白日', filename: '徐府厨房.jpg', look: '府中大厨房，灶台铁锅，蒸笼，木案，白日。' },
  { code: 'S27', type: 'scene', entity_name: '徐府客房', time: '白日', filename: '徐府客房.jpg', look: '整洁客房，木床屏风茶桌，待客。' },
  { code: 'S28', type: 'scene', entity_name: '徐府库房', time: '白日', filename: '徐府库房.jpg', look: '库房，货架账箱粮袋布匹，微暗。' },
  { code: 'S29', type: 'scene', entity_name: '徐府正堂廊下', time: '白日', filename: '徐府正堂廊下.jpg', look: '正堂外宽廊下，红柱石阶。' },
  { code: 'S30', type: 'scene', entity_name: '徐府老宅', time: '白日', filename: '徐府老宅.jpg', look: '徐家老宅远景，深宅大院灰瓦连绵。' },
  { code: 'S31', type: 'scene', entity_name: '徐府西厢房', time: '白日', filename: '徐府西厢房.jpg', look: '西厢房内，闺房陈设比内室更日常。' },
  { code: 'S32', type: 'scene', entity_name: '曲州城外湖边', time: '黄昏', filename: '曲州城外湖边柳树下·黄昏.jpg', look: '城外湖边柳树下黄昏，长堤，晚霞倒影。' },
  { code: 'S33', type: 'scene', entity_name: '曲州客栈', time: '白日', filename: '曲州客栈.jpg', look: '曲州客栈大堂，柜台楼梯，木桌。' },
  { code: 'S34', type: 'scene', entity_name: '曲州府衙', time: '白日', filename: '曲州府衙.jpg', look: '府衙大门与仪门，石狮戒石，白日庄严。' },
  { code: 'S35', type: 'scene', entity_name: '曲州府衙二堂', time: '白日', filename: '曲州府衙2堂.jpg', look: '府衙二堂内部，公案惊堂木，侧厢。' },
  { code: 'S36', type: 'scene', entity_name: '曲州府衙后堂书房', time: '白日', filename: '曲州府衙后堂书房.jpg', look: '衙后签押房书房，公文案卷。' },
  { code: 'S37', type: 'scene', entity_name: '曲州街道', time: '白日', filename: '曲州街道.jpg', look: '曲州街市白日，青石路，绸缎铺药铺幌子，无人物。' },
  { code: 'S38', type: 'scene', entity_name: '官道', time: '白日', filename: '16集官道.jpg', look: '城外官道白日，杨树，土路车辙，远山。' },
  { code: 'S39', type: 'scene', entity_name: '医馆诊堂', time: '白日', filename: '医馆诊堂·白日.jpg', look: '民间医馆诊堂，药柜抽屉，诊桌脉枕，白日。药柜文字意象化。' },
  { code: 'S40', type: 'scene', entity_name: '医馆门外', time: '白日', filename: '医馆门外·白日.jpg', look: '医馆门脸，药葫芦幌子，街沿。' },
  { code: 'S41', type: 'scene', entity_name: '花街', time: '白日', filename: '街口·花街·白日.jpg', look: '回忆中花街白日，花担，青石街口。无人物。' },
  { code: 'S42', type: 'scene', entity_name: '衙门内景', time: '白日', filename: '衙门内景.jpg', look: '衙门大堂内景，公堂肃穆。' },
  { code: 'S43', type: 'scene', entity_name: '许家书房', time: '夜', filename: '许家书房·夜.jpg', look: '许家书房夜，油灯，比徐府更小更旧。' },
  { code: 'S44', type: 'scene', entity_name: '许家后院大石', time: '黄昏', filename: '许家后院大石头旁·黄昏.jpg', look: '许家后院大石头旁黄昏，青梅树影，回忆感暖光。' },
  { code: 'S45', type: 'scene', entity_name: '许家堂屋', time: '白日', filename: '许家堂屋·白日.jpg', look: '许家堂屋白日，中等人家祖宗牌位，方桌。' },
  { code: 'S46', type: 'scene', entity_name: '许家正厅', time: '白日', filename: '许家正厅·白日.jpg', look: '许家正厅待客，比徐府朴素。' },
  { code: 'S47', type: 'scene', entity_name: '许家青梅树下', time: '白日', filename: '许家老院·青梅树下·白日.jpg', look: '许家老院青梅树下白日，石凳，青梅果。' },
  { code: 'S48', type: 'scene', entity_name: '许家饭厅', time: '夜', filename: '许家饭厅·夜.jpg', look: '许家饭厅夜，方桌碗筷，油灯。' },
  { code: 'S49', type: 'scene', entity_name: '马车内', time: '白日', filename: '马车内·白日.jpg', look: '古装马车车厢内部白日，帘子透光，木座。无人物。' },
  { code: 'S50', type: 'scene', entity_name: '马车内', time: '黄昏', filename: '马车内·黄昏.jpg', look: '马车车厢内部黄昏，帘缝暖光。无人物。' },
]

export function buildPrompt(job) {
  if (job.ref_src && job.type === 'character') {
    return [
      '图片1是已有角色定妆设计图。请转绘为电影级写实三维CG人物定妆照，虚幻引擎5，高精度数字人。',
      '必须保持参考图中的同一人物、五官、发型、体态、服装与构图：左侧正面近身半身照，右侧全身正面、全身侧面、全身背面。',
      '只改画风为3D数字人，次表面散射皮肤，真实布料褶皱，可见轻微CG材质与轮廓光。不是真人照片，不是真人实拍。',
      '纯白色无缝背景。镜头完全正面平视，无表情，平静中性，闭嘴，双手自然垂于身侧。',
      '不要二次元，不要动漫大眼，不要复制参考图上的任何文字、标注、水印。',
      job.look,
    ].join('')
  }
  if (job.type === 'character' && job.group) {
    return `${job.look}${STYLE_GROUP}${SHEET_GROUP}`
  }
  if (job.type === 'character') {
    return `${job.look}${STYLE_CHAR}${SHEET_CHAR}`
  }
  if (job.type === 'scene') {
    return `${job.look}${STYLE_SCENE}`
  }
  return `${job.look}${STYLE_PROP}`
}
