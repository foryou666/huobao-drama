/** 企业微短剧行业剧本。来源：9 个行业 × 3 种风格。画面不配音、不上字幕。示例店名只供后台对照。 */

export interface EnterpriseIndustryStyle {
  id: 'talk' | 'story' | 'doc'
  label: string
  speakers: string[]
  lines: string[]
  shots: string[]
  sample: Record<string, string>
}

export interface EnterpriseIndustryScript {
  id: string
  label: string
  styles: EnterpriseIndustryStyle[]
}

export const DEFAULT_ENTERPRISE_INDUSTRY_SCRIPTS: EnterpriseIndustryScript[] = [
  {
    "id": "apparel",
    "label": "服装门店",
    "styles": [
      {
        "id": "talk",
        "label": "口播型",
        "speakers": [],
        "lines": [
          "显瘦不靠修图，靠版型。",
          "【品牌名】这季的【产品】，肩线落在这里，腰线收在这里。",
          "面料用的是【证据】，穿一天也不塌。",
          "今天到店试三件，不合适不用买。",
          "【品牌名】，【定位语】。",
          "你先穿上，照镜子那一下就有答案。"
        ],
        "shots": [
          "侧面全身，衣服自然垂落",
          "手指沿肩线滑到腰线，慢特写",
          "双手揉捏面料，纹理可见",
          "试衣间挂杆上三件衣服依次取下",
          "门头与品牌标识，停留两秒",
          "顾客侧身照镜子，嘴角上扬"
        ],
        "sample": {
          "【品牌名】": "拾光里",
          "【产品】": "通勤衬衫",
          "【证据】": "百分之八十精梳棉",
          "【定位语】": "通勤穿搭研究所"
        }
      },
      {
        "id": "story",
        "label": "剧情型",
        "speakers": [
          "顾客",
          "店员",
          "店员",
          "顾客",
          "旁白",
          "顾客"
        ],
        "lines": [
          "这件我穿显胖吗？",
          "你先看肩线，它落在这里，就不显。",
          "【产品】用的是【证据】，不扎人。",
          "那我试三件？试，不合适不买。",
          "【品牌名】，【定位语】。",
          "照镜子那一下，你自己就知道。"
        ],
        "shots": [
          "顾客拿起衣服在身前比划",
          "店员手指肩线位置，顾客点头",
          "面料贴着手臂的特写",
          "试衣间门口递出三件衣服",
          "店门口顾客走出，镜头跟拍",
          "镜中身影转身，定格"
        ],
        "sample": {
          "【品牌名】": "拾光里",
          "【产品】": "通勤衬衫",
          "【证据】": "百分之八十精梳棉",
          "【定位语】": "通勤穿搭研究所"
        }
      },
      {
        "id": "doc",
        "label": "纪实型",
        "speakers": [],
        "lines": [
          "一件衣服好不好，看它穿了一天之后。",
          "【品牌名】的【产品】，肩线按【证据】做。",
          "我们只做能上身看版型的款。",
          "到店试穿不收钱，不合适就放回去。",
          "【品牌名】，【定位语】。",
          "你看这件，边角没有一根多余线头。"
        ],
        "shots": [
          "清晨店员挂上新到的货",
          "裁剪台上的版型纸样",
          "模特走动，衣摆自然摆动",
          "试衣间空镜，衣钩上挂着衣服",
          "店内陈列全景，缓慢推镜",
          "手指拂过衣服下摆的锁边"
        ],
        "sample": {
          "【品牌名】": "拾光里",
          "【产品】": "通勤衬衫",
          "【证据】": "三千次真人试穿数据",
          "【定位语】": "通勤穿搭研究所"
        }
      }
    ]
  },
  {
    "id": "food",
    "label": "餐饮门店",
    "styles": [
      {
        "id": "talk",
        "label": "口播型",
        "speakers": [],
        "lines": [
          "别急着拍照，趁热吃。",
          "【产品】是【时间】现做的，出锅到上桌【数字】分钟。",
          "每天只做【证据】份，卖完就收。",
          "今天到店说「视频来的」，送【赠品】。",
          "【品牌名】，【定位语】。",
          "这一口是刚出锅的，凉了就不是这个味。"
        ],
        "shots": [
          "锅盖掀开，蒸汽扑向镜头",
          "厨师把【产品】装盘，计时器入画",
          "空盘与空锅，写着卖完不补的手写牌",
          "服务员端上小碟赠品",
          "门头招牌与排队的人",
          "筷子夹起一口，热气未散"
        ],
        "sample": {
          "【品牌名】": "老周面馆",
          "【产品】": "招牌牛肉面",
          "【证据】": "两百份",
          "【时间】": "早上五点",
          "【数字】": "四",
          "【赠品】": "一份卤蛋",
          "【定位语】": "只做现煮的一碗面"
        }
      },
      {
        "id": "story",
        "label": "剧情型",
        "speakers": [
          "顾客",
          "店员",
          "店员",
          "顾客",
          "旁白",
          "顾客"
        ],
        "lines": [
          "老板，今天还有吗？",
          "有，【时间】刚出锅，就这些，卖完不补。",
          "一天就【证据】份，我自己盯着火。",
          "给我来一份，再加那个小菜？",
          "【品牌名】，【定位语】。",
          "你尝一口就知道，不用我说。"
        ],
        "shots": [
          "顾客推门进店，看向柜台",
          "店员揭开保温盖，露出成品",
          "灶台前厨师翻锅，火光清晰",
          "托盘上多出一份小菜",
          "门口灯箱亮起",
          "顾客闭眼咀嚼，点头"
        ],
        "sample": {
          "【品牌名】": "老周面馆",
          "【产品】": "招牌牛肉面",
          "【证据】": "两百份",
          "【时间】": "早上五点",
          "【赠品】": "一份卤蛋",
          "【定位语】": "只做现煮的一碗面"
        }
      },
      {
        "id": "doc",
        "label": "纪实型",
        "speakers": [],
        "lines": [
          "后厨的锅，从【时间】就没停过。",
          "【产品】按【证据】做，不提前预制。",
          "出锅到上桌，我们只算分钟。",
          "到店说一句「视频来的」，有【赠品】。",
          "【品牌名】，【定位语】。",
          "热气散掉之前，这一口最好。"
        ],
        "shots": [
          "凌晨后厨，第一锅起锅",
          "案板上原料分切，刀工连贯",
          "传菜口到餐桌的跟拍",
          "柜台上放着赠品小碟",
          "店员擦拭桌面，客人落座",
          "碗边热气升腾，特写收尾"
        ],
        "sample": {
          "【品牌名】": "老周面馆",
          "【产品】": "招牌牛肉面",
          "【证据】": "一锅一煮",
          "【时间】": "凌晨四点",
          "【赠品】": "一份卤蛋",
          "【定位语】": "只做现煮的一碗面"
        }
      }
    ]
  },
  {
    "id": "factory",
    "label": "工厂制造",
    "styles": [
      {
        "id": "talk",
        "label": "口播型",
        "speakers": [],
        "lines": [
          "做工好不好，翻到背面看。",
          "这条线上，【产品】正在过第【数字】道质检。",
          "每件出厂前都过【证据】，不合格不出厂。",
          "要货直接找【品牌名】，【交期】发货。",
          "【品牌名】，【定位语】。",
          "你看这一件，走线是直的，没有跳针。"
        ],
        "shots": [
          "手把成品翻面，露出背面走线",
          "产线运转，质检员拿起一件检查",
          "检测报告与合格章特写",
          "打包箱贴上发货单",
          "厂区外景，货车驶出",
          "针脚沿直线推进的微距"
        ],
        "sample": {
          "【品牌名】": "恒晟精密",
          "【产品】": "精密连接件",
          "【证据】": "三道质检",
          "【数字】": "三",
          "【交期】": "三天内",
          "【定位语】": "把工序做到可追溯"
        }
      },
      {
        "id": "story",
        "label": "剧情型",
        "speakers": [
          "采购",
          "厂长",
          "厂长",
          "采购",
          "旁白",
          "采购"
        ],
        "lines": [
          "这批货能按【交期】交吗？",
          "能，产线今天就在跑【产品】。",
          "每件过【证据】，报告随货给。",
          "那我下单，你给我排产。",
          "【品牌名】，【定位语】。",
          "你拿在手里，做工自己会说话。"
        ],
        "shots": [
          "会议室里采购翻看样品",
          "厂长带采购走进车间",
          "质检台上的仪器读数",
          "双方在排产表上签字",
          "厂房门头与logo墙",
          "采购用手指摸过产品边缘"
        ],
        "sample": {
          "【品牌名】": "恒晟精密",
          "【产品】": "精密连接件",
          "【证据】": "三道质检",
          "【交期】": "三天内",
          "【定位语】": "把工序做到可追溯"
        }
      },
      {
        "id": "doc",
        "label": "纪实型",
        "speakers": [],
        "lines": [
          "一台机器，一天出【数字】件，靠的是不返工。",
          "【品牌名】的【产品】，在这条线上完成。",
          "我们按【证据】做检验，记录留档。",
          "要货找我们，【交期】内排产。",
          "【品牌名】，【定位语】。",
          "翻到背面，针脚不会骗人。"
        ],
        "shots": [
          "计数器跳动的数字特写",
          "产线全景，机械臂重复动作",
          "质检记录本翻页",
          "计划表上被圈出的交期",
          "厂区航拍缓缓下降",
          "成品背面针脚的微距推进"
        ],
        "sample": {
          "【品牌名】": "恒晟精密",
          "【产品】": "精密连接件",
          "【证据】": "出厂检验规范",
          "【数字】": "八百",
          "【交期】": "三天内",
          "【定位语】": "把工序做到可追溯"
        }
      }
    ]
  },
  {
    "id": "farm",
    "label": "农产品",
    "styles": [
      {
        "id": "talk",
        "label": "口播型",
        "speakers": [],
        "lines": [
          "新鲜不看广告，看成色。",
          "【产品】是今天【时间】刚收下的。",
          "从地头到手里，只过【数字】个小时。",
          "想要就来【品牌名】，今天现发。",
          "【品牌名】，【定位语】。",
          "你看这个成色，掰开就知道水分。"
        ],
        "shots": [
          "手捧刚采下的【产品】，露水可见",
          "田间采收，筐里渐渐装满",
          "打包台到快递箱的连贯动作",
          "快递面单贴上箱体",
          "产地远景与品牌标牌",
          "双手掰开，断面水润"
        ],
        "sample": {
          "【品牌名】": "田小满",
          "【产品】": "阳光玫瑰葡萄",
          "【时间】": "早上五点",
          "【数字】": "十二",
          "【定位语】": "当天收当天发"
        }
      },
      {
        "id": "story",
        "label": "剧情型",
        "speakers": [
          "顾客",
          "农户",
          "农户",
          "顾客",
          "旁白",
          "顾客"
        ],
        "lines": [
          "这是今天早上摘的吗？",
          "是，【时间】下地，【数字】小时就到家。",
          "我们只发【证据】的，坏的挑掉。",
          "给我来一箱，今天能发吧？能。",
          "【品牌名】，【定位语】。",
          "你咬一口，甜不甜自己知道。"
        ],
        "shots": [
          "顾客在摊前拿起一枚细看",
          "农户从筐里挑出次品放到一边",
          "分级台按大小排开",
          "封箱胶带拉过",
          "果园里农户挥手",
          "顾客咬下一口，表情舒展"
        ],
        "sample": {
          "【品牌名】": "田小满",
          "【产品】": "阳光玫瑰葡萄",
          "【证据】": "果径达到标准",
          "【数字】": "十二",
          "【时间】": "早上五点",
          "【定位语】": "当天收当天发"
        }
      },
      {
        "id": "doc",
        "label": "纪实型",
        "speakers": [],
        "lines": [
          "地里的【产品】，天没亮就开始收。",
          "【品牌名】只做当天收、当天发。",
          "按【证据】分级，不合格的不装箱。",
          "今天下单，今天从产地发出。",
          "【品牌名】，【定位语】。",
          "看这个断面，水气还在。"
        ],
        "shots": [
          "天色微亮，手电光扫过田垄",
          "采收动作连续，露珠抖落",
          "分级秤与标准样照并排",
          "箱子依次送上小车",
          "产地牌子与远山",
          "刀切开果实，断面特写"
        ],
        "sample": {
          "【品牌名】": "田小满",
          "【产品】": "阳光玫瑰葡萄",
          "【证据】": "果径和糖度",
          "【数字】": "三",
          "【定位语】": "当天收当天发"
        }
      }
    ]
  },
  {
    "id": "shop",
    "label": "电商零售",
    "styles": [
      {
        "id": "talk",
        "label": "口播型",
        "speakers": [],
        "lines": [
          "别猜尺寸，我直接给你看。",
          "【产品】就这款，细节我一件件拆给你看。",
          "用的是【证据】，不是图片上好看。",
          "现在下单，今天安排发货。",
          "【品牌名】，【定位语】。",
          "收到不满意，退回来不用你掏运费。"
        ],
        "shots": [
          "手拿商品正面对镜头",
          "逐处指向细节，镜头跟随",
          "材质标签与参数特写",
          "打包台贴单，快递员取件",
          "店铺标识与货架",
          "拆开包装，商品完好"
        ],
        "sample": {
          "【品牌名】": "好物仓",
          "【产品】": "收纳箱",
          "【证据】": "加厚塑料材质",
          "【定位语】": "看得见的细节"
        }
      },
      {
        "id": "story",
        "label": "剧情型",
        "speakers": [
          "顾客",
          "主播",
          "主播",
          "顾客",
          "旁白",
          "顾客"
        ],
        "lines": [
          "网上看着挺好，收到不一样？",
          "我直接拆给你看，【产品】就是这个。",
          "【证据】写在这儿，不玩文字游戏。",
          "那我现在拍？拍，今天发。",
          "【品牌名】，【定位语】。",
          "你收到货，对比一下就明白。"
        ],
        "shots": [
          "顾客拿着手机比对实物",
          "主播拆开封箱，取出商品",
          "参数卡举到镜头前",
          "手机下单页面与包裹并置",
          "仓库货架缓慢横移",
          "顾客把实物与图片并排看"
        ],
        "sample": {
          "【品牌名】": "好物仓",
          "【产品】": "收纳箱",
          "【证据】": "加厚塑料材质",
          "【定位语】": "看得见的细节"
        }
      },
      {
        "id": "doc",
        "label": "纪实型",
        "speakers": [],
        "lines": [
          "一单一件，我们按【证据】发货。",
          "【产品】从货架到打包，全程不过第二只手。",
          "详情页写的，和手里的是同一件。",
          "今天下单，今天安排。",
          "【品牌名】，【定位语】。",
          "拆开看看，边角没有一点毛刺。"
        ],
        "shots": [
          "货架上取下一件商品",
          "扫码枪嘀一声，屏幕显示订单",
          "详情页与实物同框",
          "包裹滑入出库口",
          "仓库全景，灯光明亮",
          "手指划过商品边角"
        ],
        "sample": {
          "【品牌名】": "好物仓",
          "【产品】": "收纳箱",
          "【证据】": "逐件质检",
          "【定位语】": "看得见的细节"
        }
      }
    ]
  },
  {
    "id": "local",
    "label": "本地生活",
    "styles": [
      {
        "id": "talk",
        "label": "口播型",
        "speakers": [],
        "lines": [
          "同城的人，今天就能到。",
          "【产品】就在店里，进门随手就能碰到。",
          "【证据】，不用预约，来了就做。",
          "就来【品牌名】，【城市】的都方便。",
          "【品牌名】，【定位语】。",
          "你要是路过，进来试一下就知道。"
        ],
        "shots": [
          "店门推开，街景带入",
          "店内近处摆放着【产品】",
          "无需排队的接待台",
          "店员递上手牌或号码",
          "门头与街道指示牌同框",
          "路人停下脚步走进店里"
        ],
        "sample": {
          "【品牌名】": "巷里",
          "【产品】": "洗车服务",
          "【证据】": "一人一车",
          "【城市】": "杭州",
          "【定位语】": "楼下就能找到的放心店"
        }
      },
      {
        "id": "story",
        "label": "剧情型",
        "speakers": [
          "顾客",
          "朋友",
          "店员",
          "顾客",
          "旁白",
          "朋友"
        ],
        "lines": [
          "周末有空吗？",
          "有，去【品牌名】吧，就在【城市】。",
          "【产品】现做，不用等预约。",
          "那走，顺路。",
          "【品牌名】，【定位语】。",
          "来过的客人，大多会带朋友再来。"
        ],
        "shots": [
          "两人街头并肩走路",
          "手机地图显示目的地",
          "到店直接落座，店员上前",
          "两人对视点头",
          "门店灯箱亮起",
          "桌边两人笑着聊天"
        ],
        "sample": {
          "【品牌名】": "巷里",
          "【产品】": "洗车服务",
          "【城市】": "杭州",
          "【定位语】": "楼下就能找到的放心店"
        }
      },
      {
        "id": "doc",
        "label": "纪实型",
        "speakers": [],
        "lines": [
          "这家店在【城市】开了【数字】年。",
          "【产品】每天都在做，街坊都熟。",
          "按【证据】做，不因为熟客就省步骤。",
          "今天来，不用提前约。",
          "【品牌名】，【定位语】。",
          "门口那张桌子，常坐满了人。"
        ],
        "shots": [
          "老店门头，街坊路过打招呼",
          "师傅重复做同一个动作",
          "操作步骤逐一展示",
          "空位与即将落座的客人",
          "店内全景，灯光温暖",
          "门口桌边坐满人，杯子碰在一起"
        ],
        "sample": {
          "【品牌名】": "巷里",
          "【产品】": "洗车服务",
          "【证据】": "标准流程",
          "【数字】": "六",
          "【城市】": "杭州",
          "【定位语】": "楼下就能找到的放心店"
        }
      }
    ]
  },
  {
    "id": "home",
    "label": "家居建材",
    "styles": [
      {
        "id": "talk",
        "label": "口播型",
        "speakers": [],
        "lines": [
          "材料好不好，看切口。",
          "【产品】摆在这边，你看这个做工。",
          "用的是【证据】，不是贴皮给你看。",
          "要装就找【品牌名】，尺寸上门量。",
          "【品牌名】，【定位语】。",
          "尺寸、用料，当着面给你说清楚。"
        ],
        "shots": [
          "手指划过板材切口",
          "样板依次排开，手抚过表面",
          "截面材质与标签特写",
          "量尺人员在客厅比划",
          "门店样品间全景",
          "两人对坐看图纸与料单"
        ],
        "sample": {
          "【品牌名】": "木言整装",
          "【产品】": "全屋定制柜",
          "【证据】": "整块原木",
          "【定位语】": "把用料写进合同"
        }
      },
      {
        "id": "story",
        "label": "剧情型",
        "speakers": [
          "顾客",
          "店员",
          "店员",
          "顾客",
          "旁白",
          "顾客"
        ],
        "lines": [
          "这个板子看着都一样？",
          "你摸切口，【证据】在这儿。",
          "【产品】装完是这个效果，不缩水。",
          "那我家客厅，你们上门量吗？量。",
          "【品牌名】，【定位语】。",
          "装完你拿手敲，声音不一样。"
        ],
        "shots": [
          "顾客拿起两块样板对比",
          "店员把截面转向顾客",
          "样板间成品效果展示",
          "量尺人员进客厅",
          "门店外立面与招牌",
          "手指轻敲装好的板材"
        ],
        "sample": {
          "【品牌名】": "木言整装",
          "【产品】": "全屋定制柜",
          "【证据】": "整块原木",
          "【定位语】": "把用料写进合同"
        }
      },
      {
        "id": "doc",
        "label": "纪实型",
        "speakers": [],
        "lines": [
          "一套【产品】，从量尺到装完，走【数字】步。",
          "【品牌名】用【证据】，不用替代料。",
          "每道工序都留照片，业主随时能看。",
          "要装找我们，尺寸上门量。",
          "【品牌名】，【定位语】。",
          "看这个收口，缝隙均匀。"
        ],
        "shots": [
          "量尺、下单、安装的连续画面",
          "材料包装上的标识特写",
          "手机相册里的施工照片",
          "卷尺沿墙面向前推",
          "完工房间缓缓推进",
          "缝隙处的均匀收口"
        ],
        "sample": {
          "【品牌名】": "木言整装",
          "【产品】": "全屋定制柜",
          "【证据】": "整块原木",
          "【数字】": "六",
          "【定位语】": "把用料写进合同"
        }
      }
    ]
  },
  {
    "id": "edu",
    "label": "教育培训",
    "styles": [
      {
        "id": "talk",
        "label": "口播型",
        "speakers": [],
        "lines": [
          "一节课能不能学会，听这段就知道。",
          "【产品】就按这个讲，不绕弯子。",
          "老师用的是【证据】，不是照着课件念。",
          "想学就来【品牌名】，先试听一节。",
          "【品牌名】，【定位语】。",
          "听完这一段，你就知道这里教什么。"
        ],
        "shots": [
          "老师板书第一笔落下",
          "白板上步骤一条条写出",
          "老师俯身看学生练习",
          "试听席位与空着的座位",
          "教室门牌与品牌标识",
          "学生抬头，眼神明亮"
        ],
        "sample": {
          "【品牌名】": "启点课堂",
          "【产品】": "初中数学课",
          "【证据】": "分步拆解法",
          "【定位语】": "听懂再往下"
        }
      },
      {
        "id": "story",
        "label": "剧情型",
        "speakers": [
          "家长",
          "学员",
          "老师",
          "家长",
          "旁白",
          "学员"
        ],
        "lines": [
          "这课真能学会吗？",
          "你先听十分钟，【产品】就这么讲。",
          "老师会【证据】，不是照着课件念。",
          "那我报名，先试听？可以。",
          "【品牌名】，【定位语】。",
          "下课后你自己做一遍，就会了。"
        ],
        "shots": [
          "家长在教室外张望",
          "学员坐在前排记笔记",
          "老师示范动作，学生跟着做",
          "家长在报名台前签字",
          "教学楼外景与招牌",
          "学员独立完成作品"
        ],
        "sample": {
          "【品牌名】": "启点课堂",
          "【产品】": "初中数学课",
          "【证据】": "分步拆解法",
          "【定位语】": "听懂再往下"
        }
      },
      {
        "id": "doc",
        "label": "纪实型",
        "speakers": [],
        "lines": [
          "一节课【数字】分钟，讲透一个点。",
          "【品牌名】的【产品】，按【证据】来教。",
          "我们不赶进度，听懂再往下。",
          "想学先来试听，不收钱。",
          "【品牌名】，【定位语】。",
          "看学员的作业，进步写在那儿。"
        ],
        "shots": [
          "计时器与板书同框",
          "课程大纲一页页翻过",
          "老师停在一道题旁讲解",
          "试听课堂后排空位",
          "教室全景，光线明亮",
          "作业本上前后两次笔迹对比"
        ],
        "sample": {
          "【品牌名】": "启点课堂",
          "【产品】": "初中数学课",
          "【证据】": "分步拆解法",
          "【数字】": "四十五",
          "【定位语】": "听懂再往下"
        }
      }
    ]
  },
  {
    "id": "service",
    "label": "企业服务",
    "styles": [
      {
        "id": "talk",
        "label": "口播型",
        "speakers": [],
        "lines": [
          "需求说不清也没关系，我们先给方案。",
          "【产品】我们就是这么做的，不外包。",
          "服务过【证据】，交付写进合同。",
          "找【品牌名】，今天有人回你。",
          "【品牌名】，【定位语】。",
          "你把难点说出来，我们当场拆给你看。"
        ],
        "shots": [
          "会议室白板上写下客户问题",
          "团队围桌讨论，便签贴满一墙",
          "合同页上的交付条款特写",
          "手机收到回复消息",
          "公司前台与标识墙",
          "双方在桌前摊开方案逐条看"
        ],
        "sample": {
          "【品牌名】": "知行顾问",
          "【产品】": "财税合规服务",
          "【证据】": "六十家企业",
          "【定位语】": "不转包，有交付"
        }
      },
      {
        "id": "story",
        "label": "剧情型",
        "speakers": [
          "客户",
          "顾问",
          "顾问",
          "客户",
          "旁白",
          "顾问"
        ],
        "lines": [
          "我们这个需求，你们接吗？",
          "接，【产品】我们自己做。",
          "做过【证据】，合同里写交付时间。",
          "那今天先聊？好，今天有人回。",
          "【品牌名】，【定位语】。",
          "你把问题说完，我们接着办。"
        ],
        "shots": [
          "客户走进会议室坐下",
          "顾问翻开案例册",
          "合同上的日期被手指点住",
          "双方握手或点头",
          "办公区全景，工位整齐",
          "顾问在纸上写下下一步"
        ],
        "sample": {
          "【品牌名】": "知行顾问",
          "【产品】": "财税合规服务",
          "【证据】": "六十家企业",
          "【定位语】": "不转包，有交付"
        }
      },
      {
        "id": "doc",
        "label": "纪实型",
        "speakers": [],
        "lines": [
          "一个需求，从沟通到交付，我们走【数字】步。",
          "【品牌名】做【产品】，按【证据】执行。",
          "不转包，进度每周给你看。",
          "留一句话需求，今天内有人回。",
          "【品牌名】，【定位语】。",
          "看这份交付件，标准写得很清楚。"
        ],
        "shots": [
          "流程图从第一格走到最后一格",
          "执行手册翻页，标准条目清晰",
          "周报邮件在屏幕上打开",
          "输入框里打出一行需求",
          "公司门牌与前台",
          "交付文件摊开，手指划过目录"
        ],
        "sample": {
          "【品牌名】": "知行顾问",
          "【产品】": "财税合规服务",
          "【证据】": "标准服务流程",
          "【数字】": "五",
          "【定位语】": "不转包，有交付"
        }
      }
    ]
  }
]

function cleanText(value: unknown, fallback: string, max: number) {
  const text = String(value ?? '').trim().slice(0, max)
  return text || fallback
}

export function normalizeEnterpriseIndustryScripts(raw: unknown): EnterpriseIndustryScript[] {
  const incoming = Array.isArray(raw) ? raw : []
  return DEFAULT_ENTERPRISE_INDUSTRY_SCRIPTS.map((def) => {
    const found = incoming.find((item) => item && typeof item === 'object' && (item as { id?: string }).id === def.id) as { styles?: unknown } | undefined
    const stylesIn = Array.isArray(found?.styles) ? found.styles : []
    const styles = def.styles.map((style) => {
      const hit = stylesIn.find((item) => item && typeof item === 'object' && (item as { id?: string }).id === style.id) as { lines?: unknown; shots?: unknown; speakers?: unknown } | undefined
      const linesIn = Array.isArray(hit?.lines) ? hit.lines : []
      const shotsIn = Array.isArray(hit?.shots) ? hit.shots : []
      const speakersIn = Array.isArray(hit?.speakers) ? hit.speakers : []
      return {
        id: style.id,
        label: style.label,
        lines: style.lines.map((line, index) => cleanText(linesIn[index], line, 120)),
        shots: style.shots.map((shot, index) => cleanText(shotsIn[index], shot, 80)),
        speakers: style.speakers.map((name, index) => cleanText(speakersIn[index], name, 8)),
        sample: style.sample,
      }
    })
    return { id: def.id, label: def.label, styles }
  })
}

const SOFTEN: Array<[RegExp, string]> = [
  [/面料用的是【证据】/g, '面料你上手就能摸到'],
  [/老师用的是【证据】/g, '老师按听得懂的步骤讲'],
  [/用的是【证据】/g, '用料你上手就能看出来'],
  [/今天【时间】/g, '今天'],
  [/【证据】在这儿/g, '料就在这儿'],
  [/【证据】写在这儿/g, '参数写在这儿'],
  [/【证据】，不用预约/g, '不用预约'],
  [/会【证据】/g, '会把步骤讲明白'],
  [/一节课【数字】分钟/g, '这一节课'],
  [/每天只做【证据】份/g, '每天就做当天这些'],
  [/一天就【证据】份/g, '一天就这些'],
  [/只发【证据】的/g, '只发成色好的'],
  [/服务过【证据】/g, '服务过不少同行'],
  [/做过【证据】/g, '做过不少同类客户'],
  [/按【证据】分级/g, '按成色分级'],
  [/按【证据】来教/g, '按听得懂的步骤来教'],
  [/按【证据】执行/g, '按说好的步骤执行'],
  [/按【证据】发货/g, '按你下单的那一件发货'],
  [/按【证据】做/g, '按你能看见的做法做'],
  [/过【证据】/g, '过质检'],
  [/用【证据】/g, '用实在的料'],
  [/是【证据】/g, '是你能看见的做工'],
  [/有【证据】/g, '有你能核对的说法'],
  [/出锅到上桌【数字】分钟/g, '出锅到上桌不用等太久'],
  [/第【数字】道/g, '下一道'],
  [/【数字】分钟/g, '一会儿'],
  [/【数字】个小时/g, '几个小时'],
  [/【数字】小时/g, '几个小时'],
  [/【数字】件/g, '一批'],
  [/【数字】年/g, '好几年'],
  [/【数字】步/g, '这几步'],
  [/【数字】/g, '几'],
  [/【证据】/g, '做工看得见'],
  [/【时间】/g, '今天'],
  [/【赠品】/g, '一份小心意'],
  [/【交期】/g, '约定的时间'],
  [/【城市】/g, '这边'],
  [/【定位语】/g, '欢迎来看看'],
  [/【行业坑】/g, '不靠谱的做法'],
]

function speakLine(line: string, company: string, product: string, extra: string, used: { value: boolean }) {
  let text = line.split('【品牌名】').join(company || '这家店').split('【产品】').join(product || '这个')
  if (extra && !used.value && text.includes('【定位语】')) {
    text = text.split('【定位语】').join(extra)
    used.value = true
  }
  for (const [pattern, value] of SOFTEN) text = text.replace(pattern, value)
  return text
    .replace(/【[^】]{1,16}】/g, '')
    .replace(/[，,]{2,}/g, '，')
    .replace(/^[，,\s]+|[，,\s]+$/g, '')
    .trim()
}

export interface FilledEnterpriseScript {
  styleId: 'talk' | 'story' | 'doc'
  styleLabel: string
  lines: string[]
  shots: string[]
  speakers: string[]
}

function genericScript(company: string, product: string, remarks: string[]): FilledEnterpriseScript {
  const point = remarks[0] ? (/[。！？]$/.test(remarks[0]) ? remarks[0] : `${remarks[0]}。`) : '你看这个做工。'
  return {
    styleId: 'talk',
    styleLabel: '口播型',
    speakers: [],
    shots: ['走进店里', '货在眼前', '把货拿到镜头前', '看着镜头', '店里的全貌', '停在货前'],
    lines: [
      `这里是${company}。`,
      `${product}就在你面前。`,
      point,
      `今天就来${company}看看。`,
      `${company}，欢迎来看看。`,
      '看完这一眼，你就知道找谁。',
    ],
  }
}

function claimRank(line: string) {
  if (line.includes('【定位语】')) return 1
  if (line.includes('【证据】')) return 2
  if (line.includes('【赠品】') || line.includes('【交期】')) return 3
  if (/【数字】|【时间】|【城市】|【行业坑】/.test(line)) return 4
  return 0
}

function spokenRemark(company: string, remark: string, keepBrand: boolean) {
  const text = /[。！？]$/.test(remark) ? remark : `${remark}。`
  if (keepBrand && company && !text.includes(company)) return `${company}，${text}`
  return text
}

export function fillEnterpriseIndustryScript(
  scripts: EnterpriseIndustryScript[],
  industry: string,
  company: string,
  product: string,
  remarks: string[],
  styleLabel: string,
): FilledEnterpriseScript {
  const shop = company || '这家店'
  const goods = product || '这个'
  const points = remarks.map((item) => item.trim()).filter(Boolean)
  const row = scripts.find((item) => item.label === industry)
  if (!row) return genericScript(shop, goods, points)
  const wanted = styleLabel.includes('剧情') ? 'story' : styleLabel.includes('纪实') ? 'doc' : 'talk'
  const style = row.styles.find((item) => item.id === wanted) || row.styles[0]
  const slots = style.lines
    .map((line, index) => ({ index, rank: claimRank(line) }))
    .filter((slot) => slot.rank > 0)
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
  const placed = new Map<number, string>()
  points.forEach((remark, index) => {
    const slot = slots[index]
    if (!slot) return
    placed.set(slot.index, spokenRemark(shop, remark, style.lines[slot.index].includes('【品牌名】')))
  })
  const used = { value: false }
  const lines = style.lines.map((line, index) => placed.get(index) || speakLine(line, shop, goods, '', used)).filter(Boolean)
  points.slice(slots.length).forEach((remark) => {
    const text = spokenRemark(shop, remark, false)
    if (!lines.some((line) => line.includes(remark))) lines.splice(Math.max(0, lines.length - 1), 0, text)
  })
  const quiet = { value: true }
  const shots = style.shots.map((shot) => speakLine(shot, shop, goods, '', quiet)).filter(Boolean)
  return {
    styleId: style.id,
    styleLabel: style.label,
    lines,
    shots,
    speakers: style.speakers.slice(),
  }
}

export function previewEnterpriseStyle(style: EnterpriseIndustryStyle) {
  return style.lines.map((line) => {
    let text = line
    for (const [key, value] of Object.entries(style.sample || {})) text = text.split(key).join(value)
    return text
  })
}
