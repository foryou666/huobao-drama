/**
 * 《请别叫醒我》（原著《听不懂人话的空乘》）角色/场景/道具资产提示词
 * 风格锚定：用户提供的都市短剧 2.5D CGI 参考图（瓷感皮肤、大眼硬高光、理想化五官、数字人锐利感）
 */

export const STYLE_REF_REL = 'static/kongcheng-refs/style_3d_ref_user.jpg'

export const STYLE_CHAR = [
  '严格匹配参考图画风：都市短剧2.5D三维CG数字人（国漫/红果短剧过场、高质量游戏过场），一看就是渲染角色，不是真人。',
  '瓷感光滑皮肤、几乎无毛孔；眼睛明显偏大、虹膜清晰、高光硬亮；五官理想化、下颌利落；发丝根根分明带CG高光。',
  '干净轮廓光与电影级柔光，边缘有数字角色锐利感，像「画出来的短剧数字人」。',
  '禁止真人实拍、禁止真人写真、禁止直播感、禁止纪录片皮肤毛孔皱纹斑点、禁止过度写实摄影棚人脸。',
  '禁止二次元平涂、禁止Q版、禁止2D插画、禁止网红精修假脸、禁止恐怖畸形、禁止儿童化。',
  '现代都市服装与航空制服语境，禁止古装。中年角色也用同一套2.5D数字人风格，可保留年龄气场但不要做成真人老人照片。',
].join('')

export const SHEET_CHAR = [
  '纯白色无缝背景，横构图16:9一张图。',
  '从左到右四格同一人物同一服装同一发型：①近身正面半身照（头肩胸，正面平视镜头）；②全身正面照；③全身左侧侧面照；④全身背面照。',
  '人物站直，正面面向屏幕（侧面与背面按标准三视图），双臂自然垂于身侧，双手空着，无表情，平静中性，闭嘴，五官清晰无遮挡。',
  '不要微笑，不要皱眉，不要手持道具，不要抱物，不要手挡脸，不要帽子口罩墨镜挡脸，不要文字水印，不要画面标注，不要分格线文字，不要彩色背景。',
].join('')

export const STYLE_SCENE = [
  '严格匹配参考图同款半写实三维CG画风：现代都市/航空场景，精致材质，电影级柔光，干净高清。',
  '这是3D场景概念图，不是真人实拍照片。',
  '画面中不出现任何人物，不出现动物，不出现动态主体。禁止文字水印，禁止无法阅读的乱码招牌与乱码屏幕。',
].join('')

export const STYLE_PROP = [
  '严格匹配参考图同款半写实三维CG画风：白色纯净无缝背景，完整展示道具主体，无人物无场景，高清材质与结构细节，棚拍柔光。',
  '不是真人照片。禁止文字水印，禁止手持手臂入画。',
].join('')

export const JOBS = [
  // —— 角色（出场可拍） ——
  {
    code: 'C01', type: 'character', entity_name: '苏然', group_label: '出差商务装', set_default: true,
    filename: '苏然.jpg',
    look: '苏然，30岁中国年轻女性，明昇咨询顾问，理性干练，气质疲惫但体面。鹅蛋脸，眉眼清冷，薄唇，黑发中长微卷披肩，略显熬夜但皮肤干净。身穿浅米色修身职业衬衫，深灰西裤，简约黑色平底鞋，无首饰或极简银耳环。双手空着自然下垂。无表情正面。现代都市职场女性，不是空乘。',
  },
  {
    code: 'C02', type: 'character', entity_name: '周晓', group_label: '乘务员制服', set_default: true,
    filename: '周晓.jpg',
    look: '周晓，24岁中国年轻女性，H航乘务员试用期，长相偏甜美，五官精致，眉眼无辜，气质情绪化但不笑。黑发盘成空乘标准发髻，发网整齐。身穿深蓝红配色现代空乘制服：深蓝短外套与裙装、白衬衫、丝巾、肤色丝袜、黑色矮跟制服鞋，胸前名牌意象化不可读。双手空着自然下垂。无表情。漂亮但业务一般的年轻空姐。',
  },
  {
    code: 'C03', type: 'character', entity_name: '周岚', group_label: '乘务长制服', set_default: true,
    filename: '周岚.jpg',
    look: '周岚，33岁中国女性，H航乘务长，周晓的表姐，面容更成熟精明，眉眼锐利，护短气场。黑发盘成更利落的空乘发髻。深蓝红配色空乘长制服外套与裙，白衬衫，乘务长丝巾与肩章细节更正式，肤色丝袜，黑色制服鞋。双手空着自然下垂。无表情。与周晓不是同一人，年龄与气场更稳更老练。',
  },
  {
    code: 'C04', type: 'character', entity_name: '王翠兰', group_label: '邻座大姐', set_default: true,
    filename: '王翠兰.jpg',
    look: '王翠兰，55岁中国中年女性，同机邻座大姐，圆脸带褶，短烫发染深棕，爱管闲事的市井气。穿花色短袖衬衫、深色九分裤、布鞋，戴金耳环与玉镯。双手空着自然下垂。无表情，不要夸张笑。真实中年体态，不是年轻网红脸。',
  },
  {
    code: 'C05', type: 'character', entity_name: '刘总', group_label: '客户方负责人', set_default: true,
    filename: '刘总.jpg',
    look: '刘总，50岁中国中年男性，H城客户方负责人，认专业不认情绪。国字脸，短发微白，眉宇严肃。深灰商务西装、白衬衫、深蓝领带、黑皮鞋。双手空着自然下垂。无表情。成功企业家气质。',
  },
  {
    code: 'C06', type: 'character', entity_name: '顾明远', group_label: '客舱服务总监', set_default: true,
    filename: '顾明远.jpg',
    look: '顾明远，48岁中国中年男性，H航总部客舱服务总监，铁面冷峻。清瘦脸，短发整齐，眼神锐利。深藏青商务西装、白衬衫、无花哨领带、黑皮鞋，胸前工作证件意象化不可读。双手空着自然下垂。无表情。航司高管气场。',
  },
  {
    code: 'C07', type: 'character', entity_name: '郑主任', group_label: '服务质量管理', set_default: true,
    filename: '郑主任.jpg',
    look: '郑主任，50岁中国中年男性，H航服务质量管理部，公务气质，面容中正。黑框眼镜可选，短发。深蓝夹克或西装便装、白衬衫、深蓝长裤、黑皮鞋。双手空着自然下垂。无表情。机关干部感，不是时尚网红。',
  },
  {
    code: 'C08', type: 'character', entity_name: '何主管', group_label: '培训基地行政', set_default: true,
    filename: '何主管.jpg',
    look: '何主管，40岁中国男性，H航培训基地行政主管，在机场维持秩序。方脸，短发，务实。深灰行政夹克、白衬衫、黑裤、黑皮鞋，胸卡意象化。双手空着自然下垂。无表情。',
  },
  {
    code: 'C09', type: 'character', entity_name: '方小雨', group_label: '商务总监', set_default: true,
    filename: '方小雨.jpg',
    look: '方小雨，30岁中国年轻女性，苏然同事兼闺蜜，明昇咨询商务总监。清爽干练，长发扎低马尾，妆容淡。黑色西装外套内搭白衬衫、黑色西裤、低跟皮鞋。双手空着自然下垂。无表情。与苏然年龄相仿但发型服装不同，不是同一人。',
  },
  {
    code: 'C18', type: 'character', entity_name: '乘务同事', group_label: '乘务员制服', set_default: true,
    filename: '乘务同事.jpg',
    look: '乘务同事，26岁中国年轻女性，H航乘务员，周晓同航班同事。五官端正清爽，眉眼比周晓更平淡，气质克制。黑发盘成标准空乘发髻。深蓝红配色空乘制服：深蓝短外套与裙、白衬衫、丝巾、肤色丝袜、黑色矮跟鞋，胸前名牌意象化不可读。双手空着自然下垂。无表情。必须与周晓不是同一张脸，年龄气质更沉稳一点。',
  },
  {
    code: 'C10', type: 'character', entity_name: '张总', group_label: '明昇老板', set_default: true,
    filename: '张总.jpg',
    look: '张总，45岁中国中年男性，明昇咨询老板，看钱说话。微胖，短发，精明市侩但不猥琐。深色商务西装、白衬衫、红条纹领带、黑皮鞋。双手空着自然下垂。无表情。',
  },
  {
    code: 'C11', type: 'character', entity_name: '陈棒', group_label: '短视频博主', set_default: true,
    filename: '陈棒.jpg',
    look: '陈棒，26岁中国年轻男性，短视频博主，都市潮男。黑发微乱，五官偏网感。宽松白T恤、牛仔裤、运动鞋，颈间细链。双手空着自然下垂。无表情。现代都市年轻人。',
  },
  {
    code: 'C12', type: 'character', entity_name: '李广发', group_label: '客舱部副经理', set_default: true,
    filename: '李广发.jpg',
    look: '李广发，46岁中国中年男性，通称李经理，H城分公司客舱部副经理。方脸微油，短发整齐，精明圆滑的中层干部气场。深藏青西装外套、白衬衫、深蓝领带、黑皮鞋，胸卡意象化。双手空着自然下垂。无表情。航司中层领导，不是空乘。',
  },
  {
    code: 'C13', type: 'character', entity_name: '同事小吴', group_label: '明昇同事', set_default: true,
    filename: '同事小吴.jpg',
    look: '同事小吴，28岁中国年轻女性，明昇咨询普通员工，苏然同事。清爽职场助理感，黑发马尾，圆脸亲和。浅灰衬衫、黑色西裤、平底鞋。双手空着自然下垂。无表情。配角龙套，不要与方小雨撞脸。',
  },
  {
    code: 'C14', type: 'character', entity_name: '王翠兰同伴', group_label: '邻座乘客', set_default: true,
    filename: '王翠兰同伴.jpg',
    look: '王翠兰的同伴，50岁上下中国中年女性，同机邻座乘客龙套。短烫发，花衬衫，休闲裤，布鞋。真实中年体态。双手空着自然下垂。无表情。不要与王翠兰同一张脸。',
  },
  {
    code: 'C15', type: 'character', entity_name: '过道吃瓜乘客', group_label: '客舱龙套', set_default: true,
    filename: '过道吃瓜乘客.jpg',
    look: '过道吃瓜乘客，35岁左右中国男性旅客，爱看热闹的龙套。短发，格子衬衫，深色休闲裤，运动鞋。双手空着自然下垂。无表情。普通乘客，不是空乘。',
  },
  {
    code: 'C16', type: 'character', entity_name: '网约车司机', group_label: '司机龙套', set_default: true,
    filename: '网约车司机.jpg',
    look: '网约车司机，40岁中国男性，朴实司机龙套。短发，深色Polo衫，深灰长裤，运动鞋。双手空着自然下垂。无表情。不要戴墨镜帽子。',
  },
  {
    code: 'C17', type: 'character', entity_name: '客户前台', group_label: '前台龙套', set_default: true,
    filename: '客户前台.jpg',
    look: '客户公司前台，25岁中国年轻女性，商务前台龙套。黑发低马尾，职业妆淡。黑色职业套裙、白衬衫、低跟鞋。双手空着自然下垂。无表情。',
  },
  {
    code: 'C19', type: 'character', entity_name: '林姐', group_label: '带娃乘客', set_default: true,
    filename: '林姐.jpg',
    look: '林姐，32岁中国年轻母亲乘客，同机旅客。五官柔和疲惫，黑发低扎，素颜淡妆。米色开衫、白T恤、灰色长裤、运动鞋。双手空着自然下垂（成片可抱婴儿，立绘不抱娃）。无表情。现代都市年轻妈妈，不是空乘，不要与苏然/王翠兰撞脸。',
  },

  // —— 场景 ——
  {
    code: 'S01', type: 'scene', entity_name: '客机客舱', time: '日',
    filename: '客机客舱·日.jpg',
    look: '现代客机经济舱内部白日，舷窗有云层散射光，成排座椅与小桌板，过道地毯，顶部阅读灯关闭呈柔和日光，干净写实，无人物。',
  },
  {
    code: 'S02', type: 'scene', entity_name: '客机洗手间', time: '日',
    filename: '客机洗手间·日.jpg',
    look: '狭小客机洗手间内部，洗手池镜子照明冷白，门闩指示灯，壁挂纸巾与垃圾桶，金属与塑料质感，无人物。',
  },
  {
    code: 'S03', type: 'scene', entity_name: '客机客舱过道', time: '日',
    filename: '客机客舱过道·日.jpg',
    look: '客机客舱过道视角，两侧座椅一排排延伸，前方隔帘，服务车停靠痕迹，顶灯与地毯，无人物。',
  },
  {
    code: 'S04', type: 'scene', entity_name: '机场到达厅行李提取区', time: '日',
    filename: '机场到达厅行李提取区·日.jpg',
    look: '现代机场到达厅行李提取区，行李转盘、电子航班屏（抽象不可读）、玻璃幕墙日光，空旷干净，无人物。',
  },
  {
    code: 'S05', type: 'scene', entity_name: '机场到达大厅', time: '日',
    filename: '机场到达大厅·日.jpg',
    look: '现代机场到达大厅开阔空间，高挑天花板、指示牌抽象、座椅区与玻璃幕墙，明亮日光，无人物。',
  },
  {
    code: 'S06', type: 'scene', entity_name: '网约车后排', time: '日',
    filename: '网约车后排·日.jpg',
    look: '网约车轿车后排内景白日，窗外城市街道虚化，浅灰皮革座椅，前座头枕，干净简洁，无人物。',
  },
  {
    code: 'S07', type: 'scene', entity_name: '商务会议室', time: '日',
    filename: '客户会议室·日.jpg',
    look: '现代写字楼空会议室白日，长木纹会议桌、黑色办公椅、落地玻璃窗可见城市天际线、空白投影幕、角落绿植盆栽，明亮干净，无人。',
  },
  {
    code: 'S08', type: 'scene', entity_name: '酒店房间', time: '夜',
    filename: '酒店房间·夜.jpg',
    look: '现代商务酒店标间夜景，大床、床头暖光、窗帘半开见城市夜景灯光、书桌与电视，无人物。',
  },
  {
    code: 'S09', type: 'scene', entity_name: '酒店房间', time: '晨',
    filename: '酒店房间·晨.jpg',
    look: '同一风格商务酒店标间清晨，窗帘拉开，冷白晨光，床单整齐，书桌，无人物。',
  },
  {
    code: 'S12', type: 'scene', entity_name: '酒店房间', time: '日',
    filename: '酒店房间·日.jpg',
    look: '同一风格商务酒店标间白日，窗帘拉开，明亮日光，窗边书桌与笔记本位置，大床整齐，城市窗外，无人物。',
  },
  {
    code: 'S13', type: 'scene', entity_name: '机场到达厅', time: '日',
    filename: '机场到达厅·日.jpg',
    look: '现代机场到达厅内景白日（非行李转盘特写），玻璃幕墙、指示牌抽象、座椅与立柱，明亮开阔，无人物。与行李提取区不同，更偏到达通道与等候区。',
  },
  {
    code: 'S10', type: 'scene', entity_name: '苏然卧室', time: '夜',
    filename: '苏然卧室·夜.jpg',
    look: '都市年轻女性单人卧室夜，简约现代家具，床头灯暖光，书桌有笔记本与纸张，窗帘遮光，生活感但不凌乱，无人物。',
  },
  {
    code: 'S11', type: 'scene', entity_name: '苏然卧室', time: '日',
    filename: '苏然卧室·日.jpg',
    look: '同一卧室白日，窗帘拉开，柔和日光，书桌与衣柜，干净生活感，无人物。',
  },

  // —— 道具 ——
  {
    code: 'P01', type: 'prop', entity_name: '黄色便利贴', group_label: '主图',
    filename: '黄色便利贴.jpg',
    look: '一张黄色便利贴特写，红笔手写中文「发餐时不用叫醒我，谢谢」，字迹清晰可读，白底，胶带或粘贴边角微翘。',
  },
  {
    code: 'P02', type: 'prop', entity_name: '蒸汽眼罩', group_label: '主图',
    filename: '蒸汽眼罩.jpg',
    look: '一只可穿戴的蒸汽热敷眼罩，罩体为哑光中灰色（中性灰，不是粉色不是蓝色不是纯黑），两侧黑色松紧带，展开平放展示正面，罩体遮眼区域平整略厚，白底完整静物，无文字无包装袋，颜色必须明确锁定为中灰色。',
  },
  {
    code: 'P03', type: 'prop', entity_name: '充气颈枕', group_label: '主图',
    filename: '充气颈枕.jpg',
    look: '一只浅灰色U型充气旅行颈枕，充气饱满呈标准U形，开口朝前，表面哑光织物质感，白底完整静物，无人物无文字，颜色锁定浅灰。',
  },
  {
    code: 'P04', type: 'prop', entity_name: '入耳式耳机', group_label: '主图',
    filename: '入耳式耳机.jpg',
    look: '一对有线入耳式耳机或简洁无线耳机，黑色，白底静物。',
  },
  {
    code: 'P05', type: 'prop', entity_name: '问卷与笔', group_label: '主图',
    filename: '问卷与笔.jpg',
    look: '一张航空服务反馈问卷打印纸（题目抽象不可乱码）与一支蓝色圆珠笔并排放置，纸张边角锋利，白底。',
  },
  {
    code: 'P06', type: 'prop', entity_name: '纸杯咖啡', group_label: '主图',
    filename: '纸杯咖啡.jpg',
    look: '一杯航空纸杯热咖啡，杯盖可选打开可见液面，白底，无手。',
  },
  {
    code: 'P07', type: 'prop', entity_name: '保温瓶', group_label: '主图',
    filename: '保温瓶.jpg',
    look: '一只现代不锈钢保温杯/保温瓶，哑光银灰，瓶盖拧紧，白底完整展示。',
  },
  {
    code: 'P08', type: 'prop', entity_name: '录音笔', group_label: '主图',
    filename: '录音笔.jpg',
    look: '一支小型银色数码录音笔，麦克风孔可见，白底。',
  },
  {
    code: 'P09', type: 'prop', entity_name: '备用U盘', group_label: '主图',
    filename: '备用U盘.jpg',
    look: '一只小型金属U盘，挂绳可选，白底。',
  },
  {
    code: 'P10', type: 'prop', entity_name: '密封袋换洗衣物', group_label: '主图',
    filename: '密封袋换洗衣物.jpg',
    look: '透明密封袋内叠好的换洗衣物（衬衫/内衣折叠），白底静物，无人体。',
  },
  {
    code: 'P11', type: 'prop', entity_name: '手机', group_label: '主图',
    filename: '手机.jpg',
    look: '一部现代黑色直板智能手机，屏幕熄灭或抽象界面不可读，白底。',
  },
  {
    code: 'P12', type: 'prop', entity_name: '登机行李箱', group_label: '主图',
    filename: '登机行李箱.jpg',
    look: '一只20寸左右银色硬壳登机行李箱，拉杆收起，白底完整展示。',
  },
  {
    code: 'P13', type: 'prop', entity_name: '投诉信', group_label: '主图',
    filename: '投诉信.jpg',
    look: '一叠打印好的投诉信纸，首页可见「投诉」标题字样但正文抽象，白底。',
  },
  {
    code: 'P14', type: 'prop', entity_name: '航空咖啡壶', group_label: '主图',
    filename: '航空咖啡壶.jpg',
    look: '一只航空客舱银色金属咖啡壶/保温壶，圆筒带提手与壶嘴，哑光不锈钢质感，白底完整展示，无手。',
  },
  {
    code: 'P15', type: 'prop', entity_name: '笔记本电脑', group_label: '主图',
    filename: '笔记本电脑.jpg',
    look: '一台打开的现代超薄笔记本电脑，屏幕显示抽象商务PPT色块不可读文字，银灰色机身，白底静物，无手。',
  },
  {
    code: 'P16', type: 'prop', entity_name: '登机牌', group_label: '主图',
    filename: '登机牌.jpg',
    look: '一张纸质登机牌，条码与航班信息抽象不可乱码，白底特写。',
  },
  {
    code: 'P17', type: 'prop', entity_name: '证据文件夹', group_label: '主图',
    filename: '证据文件夹.jpg',
    look: '一只打开的深色文件夹，内有打印照片与文件边缘，航司质检证据感，白底，无手无人。',
  },
  {
    code: 'P18', type: 'prop', entity_name: '鲨鱼夹', group_label: '主图',
    filename: '鲨鱼夹.jpg',
    look: '一只黑色塑料鲨鱼发夹，张开展示，白底。',
  },
]

export function buildPrompt(job) {
  const styleLock = [
    '图片1是风格参考：都市短剧2.5D三维CG数字人（瓷感皮肤、明显偏大且硬高光的眼睛、理想化五官、发丝CG高光、干净轮廓光），必须严格迁移该画风。',
    '只迁移画风与材质质感，不要复制参考图里的人物身份、发型发色、服装、姿势、场景或字幕。',
    '成片角色必须是同款短剧数字人，不要像真人，禁止真人实拍写真。',
  ].join('')

  if (job.type === 'character') {
    return `${styleLock}${job.look}${STYLE_CHAR}${SHEET_CHAR}`
  }
  if (job.type === 'scene') {
    return `${styleLock}请按同一套2.5D短剧CG画风生成空场景。${job.look}${STYLE_SCENE}`
  }
  return `${styleLock}请按同一套2.5D短剧CG画风生成道具。${job.look}${STYLE_PROP}`
}
