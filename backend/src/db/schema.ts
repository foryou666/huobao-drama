/**
 * Drizzle schema — 精确匹配现有 SQLite 数据库列名
 * 从 PRAGMA table_info() 逆向生成
 */
import { sqliteTable, text, integer, real, primaryKey } from 'drizzle-orm/sqlite-core'

export const dramas = sqliteTable('dramas', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  title: text('title').notNull(),
  description: text('description'),
  genre: text('genre'),
  style: text('style').default('realistic'),
  totalEpisodes: integer('total_episodes').default(1),
  totalDuration: integer('total_duration').default(0),
  status: text('status').notNull().default('draft'),
  thumbnail: text('thumbnail'),
  tags: text('tags'),
  metadata: text('metadata'),
  imageAspectRatio: text('image_aspect_ratio').default('9:16'),
  directorStyle: text('director_style').default('hongguo_director'),
  teamId: integer('team_id'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
  deletedAt: text('deleted_at'),
})

export const episodes = sqliteTable('episodes', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  dramaId: integer('drama_id').notNull(),
  episodeNumber: integer('episode_number').notNull(),
  title: text('title').notNull(),
  content: text('content'),
  scriptContent: text('script_content'),
  description: text('description'),
  duration: integer('duration').default(0),
  status: text('status').default('draft'),
  videoUrl: text('video_url'),
  thumbnail: text('thumbnail'),
  imageConfigId: integer('image_config_id'),
  videoConfigId: integer('video_config_id'),
  audioConfigId: integer('audio_config_id'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
  deletedAt: text('deleted_at'),
})

export const characters = sqliteTable('characters', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  dramaId: integer('drama_id').notNull(),
  name: text('name').notNull(),
  role: text('role'),
  description: text('description'),
  appearance: text('appearance'),
  imagePrompt: text('image_prompt'),
  personality: text('personality'),
  voiceStyle: text('voice_style'),
  imageUrl: text('image_url'),
  referenceImages: text('reference_images'),
  seedValue: text('seed_value'),
  sortOrder: integer('sort_order'),
  localPath: text('local_path'),
  voiceSampleUrl: text('voice_sample_url'),
  voiceProvider: text('voice_provider'),
  portraitType: text('portrait_type').default('ai'),
  seedanceAssetId: text('seedance_asset_id'),
  seedanceAssetGroupId: text('seedance_asset_group_id'),
  seedanceAssetStatus: text('seedance_asset_status'),
  /** 通道10 · 星火社区人像审核 */
  sparkHubAssetId: text('spark_hub_asset_id'),
  sparkHubAssetStatus: text('spark_hub_asset_status'),
  ossObjectKey: text('oss_object_key'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
  deletedAt: text('deleted_at'),
})

// Episode-Character many-to-many
export const episodeCharacters = sqliteTable('episode_characters', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  episodeId: integer('episode_id').notNull(),
  characterId: integer('character_id').notNull(),
  createdAt: text('created_at').notNull(),
})

// Episode-Scene many-to-many
export const episodeScenes = sqliteTable('episode_scenes', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  episodeId: integer('episode_id').notNull(),
  sceneId: integer('scene_id').notNull(),
  createdAt: text('created_at').notNull(),
})

export const scenes = sqliteTable('scenes', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  dramaId: integer('drama_id').notNull(),
  episodeId: integer('episode_id'),
  location: text('location').notNull(),
  time: text('time').notNull(),
  prompt: text('prompt').notNull(),
  storyboardCount: integer('storyboard_count').default(1),
  imageUrl: text('image_url'),
  referenceImages: text('reference_images'),
  status: text('status').default('pending'),
  localPath: text('local_path'),
  ossObjectKey: text('oss_object_key'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
  deletedAt: text('deleted_at'),
})

export const storyboards = sqliteTable('storyboards', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  episodeId: integer('episode_id').notNull(),
  sceneId: integer('scene_id'),
  storyboardNumber: integer('storyboard_number').notNull(),
  title: text('title'),
  location: text('location'),
  time: text('time'),
  shotType: text('shot_type'),
  angle: text('angle'),
  movement: text('movement'),
  action: text('action'),
  result: text('result'),
  atmosphere: text('atmosphere'),
  imagePrompt: text('image_prompt'),
  videoPrompt: text('video_prompt'),
  bgmPrompt: text('bgm_prompt'),
  soundEffect: text('sound_effect'),
  dialogue: text('dialogue'),
  description: text('description'),
  duration: integer('duration').default(0),
  composedImage: text('composed_image'),
  firstFrameImage: text('first_frame_image'),
  lastFrameImage: text('last_frame_image'),
  blockingImage: text('blocking_image'),
  blockingLayout: text('blocking_layout'),
  sceneAngleId: text('scene_angle_id'),
  referenceImages: text('reference_images'),
  characterImageRefs: text('character_image_refs'),
  propImageRefs: text('prop_image_refs'),
  voiceRefs: text('voice_refs'),
  videoUrl: text('video_url'),
  ttsAudioUrl: text('tts_audio_url'),
  subtitleUrl: text('subtitle_url'),
  composedVideoUrl: text('composed_video_url'),
  status: text('status').default('pending'),
  promptStatus: text('prompt_status').default('empty'),
  clipSource: text('clip_source'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
  deletedAt: text('deleted_at'),
})

export const shotPlans = sqliteTable('shot_plans', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  episodeId: integer('episode_id').notNull(),
  shotNumber: integer('shot_number').notNull(),
  title: text('title'),
  sceneId: integer('scene_id'),
  location: text('location'),
  time: text('time'),
  action: text('action'),
  dialogue: text('dialogue'),
  dialogueType: text('dialogue_type').default('dialogue'),
  duration: real('duration').default(2),
  description: text('description'),
  industrialBlock: text('industrial_block'),
  source: text('source').default('manual'),
  status: text('status').default('draft'),
  sortOrder: integer('sort_order').default(0),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
  deletedAt: text('deleted_at'),
})

export const shotPlanCharacters = sqliteTable('shot_plan_characters', {
  shotPlanId: integer('shot_plan_id').notNull(),
  characterId: integer('character_id').notNull(),
}, (table) => ({
  pk: primaryKey({ columns: [table.shotPlanId, table.characterId] }),
}))

export const shotClipPlans = sqliteTable('shot_clip_plans', {
  storyboardId: integer('storyboard_id').notNull(),
  shotPlanId: integer('shot_plan_id').notNull(),
  orderInClip: integer('order_in_clip').notNull(),
}, (table) => ({
  pk: primaryKey({ columns: [table.storyboardId, table.shotPlanId] }),
}))

export const storyboardCharacters = sqliteTable('storyboard_characters', {
  storyboardId: integer('storyboard_id').notNull(),
  characterId: integer('character_id').notNull(),
}, (table) => ({
  pk: primaryKey({ columns: [table.storyboardId, table.characterId] }),
}))

export const storyboardProps = sqliteTable('storyboard_props', {
  storyboardId: integer('storyboard_id').notNull(),
  propId: integer('prop_id').notNull(),
}, (table) => ({
  pk: primaryKey({ columns: [table.storyboardId, table.propId] }),
}))

export const videoPromptHistory = sqliteTable('video_prompt_history', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  storyboardId: integer('storyboard_id').notNull(),
  beforePrompt: text('before_prompt').notNull(),
  afterPrompt: text('after_prompt').notNull(),
  source: text('source').notNull(),
  label: text('label'),
  createdAt: text('created_at').notNull(),
})

export const aiServiceConfigs = sqliteTable('ai_service_configs', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  serviceType: text('service_type').notNull(),
  provider: text('provider'),
  name: text('name').notNull(),
  baseUrl: text('base_url').notNull(),
  apiKey: text('api_key').notNull(),
  model: text('model'),
  endpoint: text('endpoint'),
  queryEndpoint: text('query_endpoint'),
  priority: integer('priority').default(0),
  isDefault: integer('is_default', { mode: 'boolean' }).default(false),
  isActive: integer('is_active', { mode: 'boolean' }).default(true),
  settings: text('settings'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
  // 注意: 此表无 deleted_at
})

export const aiServiceProviders = sqliteTable('ai_service_providers', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  displayName: text('display_name'),
  serviceType: text('service_type').notNull(),
  provider: text('provider').notNull(),
  defaultUrl: text('default_url'),
  presetModels: text('preset_models'),
  description: text('description'),
  isActive: integer('is_active', { mode: 'boolean' }).default(true),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
})

export const aiVoices = sqliteTable('ai_voices', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  voiceId: text('voice_id').notNull().unique(),   // MiniMax voice_id
  voiceName: text('voice_name').notNull(),         // 中文名
  description: text('description'),                // 描述数组 JSON
  language: text('language'),                     // 语言标签
  provider: text('provider').notNull(),           // minimax
  createdAt: text('created_at').notNull(),
})

export const agentConfigs = sqliteTable('agent_configs', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  agentType: text('agent_type').notNull(),
  name: text('name').notNull(),
  description: text('description'),
  model: text('model'),
  systemPrompt: text('system_prompt'),
  temperature: real('temperature'),
  maxTokens: integer('max_tokens'),
  maxIterations: integer('max_iterations'),
  isActive: integer('is_active', { mode: 'boolean' }).default(true),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
  deletedAt: text('deleted_at'),
})

export const imageGenerations = sqliteTable('image_generations', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  storyboardId: integer('storyboard_id'),
  dramaId: integer('drama_id'),
  sceneId: integer('scene_id'),
  characterId: integer('character_id'),
  propId: integer('prop_id'),
  imageType: text('image_type'),
  frameType: text('frame_type'),
  provider: text('provider'),
  prompt: text('prompt'),
  negativePrompt: text('negative_prompt'),
  model: text('model'),
  size: text('size'),
  quality: text('quality'),
  style: text('style'),
  steps: integer('steps'),
  cfgScale: real('cfg_scale'),
  seed: integer('seed'),
  imageUrl: text('image_url'),
  minioUrl: text('minio_url'),
  localPath: text('local_path'),
  status: text('status').default('pending'),
  taskId: text('task_id'),
  errorMsg: text('error_msg'),
  width: integer('width'),
  height: integer('height'),
  referenceImages: text('reference_images'),
  creditTransactionId: integer('credit_transaction_id'),
  isPinned: integer('is_pinned').default(0),
  pinnedAt: text('pinned_at'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
  completedAt: text('completed_at'),
})

export const videoGenerations = sqliteTable('video_generations', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  storyboardId: integer('storyboard_id'),
  dramaId: integer('drama_id'),
  provider: text('provider'),
  prompt: text('prompt'),
  model: text('model'),
  imageGenId: integer('image_gen_id'),
  referenceMode: text('reference_mode'),
  imageUrl: text('image_url'),
  firstFrameUrl: text('first_frame_url'),
  lastFrameUrl: text('last_frame_url'),
  referenceImageUrls: text('reference_image_urls'),
  referencePayload: text('reference_payload'),
  duration: integer('duration'),
  fps: integer('fps'),
  resolution: text('resolution'),
  aspectRatio: text('aspect_ratio'),
  style: text('style'),
  motionLevel: integer('motion_level'),
  cameraMotion: text('camera_motion'),
  seed: integer('seed'),
  videoUrl: text('video_url'),
  minioUrl: text('minio_url'),
  localPath: text('local_path'),
  status: text('status').default('pending'),
  taskId: text('task_id'),
  errorMsg: text('error_msg'),
  creditTransactionId: integer('credit_transaction_id'),
  upstreamEstimatedCostYuan: real('upstream_estimated_cost_yuan'),
  upstreamActualCostYuan: real('upstream_actual_cost_yuan'),
  upstreamBillId: text('upstream_bill_id'),
  upstreamBillSyncedAt: text('upstream_bill_synced_at'),
  configId: integer('config_id'),
  userId: integer('user_id'),
  width: integer('width'),
  height: integer('height'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
  completedAt: text('completed_at'),
  deletedAt: text('deleted_at'),
  submitAfterAt: text('submit_after_at'),
})

export const videoMerges = sqliteTable('video_merges', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  episodeId: integer('episode_id'),
  dramaId: integer('drama_id'),
  title: text('title'),
  provider: text('provider'),
  model: text('model'),
  status: text('status').default('pending'),
  scenes: text('scenes'), // JSON
  mergedUrl: text('merged_url'),
  duration: integer('duration'),
  taskId: text('task_id'),
  errorMsg: text('error_msg'),
  createdAt: text('created_at').notNull(),
  completedAt: text('completed_at'),
  deletedAt: text('deleted_at'),
})

export const props = sqliteTable('props', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  dramaId: integer('drama_id').notNull(),
  name: text('name').notNull(),
  type: text('type'),
  description: text('description'),
  prompt: text('prompt'),
  imageUrl: text('image_url'),
  referenceImages: text('reference_images'),
  localPath: text('local_path'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
  deletedAt: text('deleted_at'),
})

export const users = sqliteTable('users', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  username: text('username').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  /** 管理端作「姓名」使用 */
  displayName: text('display_name'),
  /** 身份证号（实名信息，仅管理端维护） */
  idCardNumber: text('id_card_number'),
  /** 身份证照片（static/...，仅管理端维护） */
  idCardImagePath: text('id_card_image_path'),
  /** 学员有效期截止时间（ISO）；空=不限期 */
  membershipExpiresAt: text('membership_expires_at'),
  role: text('role').notNull().default('user'),
  isActive: integer('is_active', { mode: 'boolean' }).default(true),
  creditsBalance: integer('credits_balance').default(0),
  /** public=仅「生成视频(新)」；full=完整通道（存量/管理员创建默认） */
  accessTier: text('access_tier').default('full'),
  /** special_invite=特价邀请；api_invite=API用户邀请（活动+HappyWan、专属价上游+10%） */
  signupSource: text('signup_source'),
  /** JSON string[] of allowed login IPs/CIDRs; null/empty = unrestricted */
  allowedIps: text('allowed_ips'),
  lastLoginAt: text('last_login_at'),
  lastLoginIp: text('last_login_ip'),
  /** 登录会话世代：全部强制退出 / 改密时 +1，旧 JWT 立即失效 */
  authEpoch: integer('auth_epoch').notNull().default(0),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
})

/** 用户登录设备会话（每端登录一条；强制退出写 revoked_at） */
export const userLoginSessions = sqliteTable('user_login_sessions', {
  id: text('id').primaryKey(),
  userId: integer('user_id').notNull(),
  ip: text('ip'),
  userAgent: text('user_agent'),
  createdAt: text('created_at').notNull(),
  lastSeenAt: text('last_seen_at').notNull(),
  revokedAt: text('revoked_at'),
  revokedBy: integer('revoked_by'),
  revokeReason: text('revoke_reason'),
})

/** 短信验证码（注册等）；code_hash 存 scrypt 哈希，不存明文 */
export const smsCodes = sqliteTable('sms_codes', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  phone: text('phone').notNull(),
  purpose: text('purpose').notNull().default('register'),
  codeHash: text('code_hash').notNull(),
  expiresAt: text('expires_at').notNull(),
  consumedAt: text('consumed_at'),
  attempts: integer('attempts').notNull().default(0),
  createdAt: text('created_at').notNull(),
})

export const teams = sqliteTable('teams', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  /** JSON string[] applied to all members at login (merged with user allowlist) */
  allowedIps: text('allowed_ips'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
})

export const teamMembers = sqliteTable('team_members', {
  teamId: integer('team_id').notNull(),
  userId: integer('user_id').notNull(),
  role: text('role').notNull().default('member'),
  createdAt: text('created_at').notNull(),
}, (table) => ({
  pk: primaryKey({ columns: [table.teamId, table.userId] }),
}))

export const dramaTeamShares = sqliteTable('drama_team_shares', {
  dramaId: integer('drama_id').notNull(),
  teamId: integer('team_id').notNull(),
  createdAt: text('created_at').notNull(),
}, (table) => ({
  pk: primaryKey({ columns: [table.dramaId, table.teamId] }),
}))

export const creditPricing = sqliteTable('credit_pricing', {
  action: text('action').primaryKey(),
  label: text('label').notNull(),
  description: text('description'),
  cost: integer('cost').notNull().default(0),
  updatedAt: text('updated_at').notNull(),
})

export const creditTransactions = sqliteTable('credit_transactions', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: integer('user_id').notNull(),
  amount: integer('amount').notNull(),
  balanceAfter: integer('balance_after').notNull(),
  type: text('type').notNull(),
  action: text('action').notNull(),
  summary: text('summary'),
  dramaId: integer('drama_id'),
  episodeId: integer('episode_id'),
  resourceType: text('resource_type'),
  resourceId: integer('resource_id'),
  metadata: text('metadata'),
  createdAt: text('created_at').notNull(),
})

/**
 * 积分批次：入账带有效期；扣费按「先到期先扣」消耗 remaining。
 * expires_at 为空表示永不过期（存量/管理员赠送等）。
 */
export const creditBatches = sqliteTable('credit_batches', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: integer('user_id').notNull(),
  amountOriginal: integer('amount_original').notNull(),
  amountRemaining: integer('amount_remaining').notNull(),
  source: text('source').notNull(),
  expiresAt: text('expires_at'),
  grantTransactionId: integer('grant_transaction_id'),
  metadata: text('metadata'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
})

export type CreditTransactionType = 'charge' | 'grant' | 'refund' | 'recharge' | 'expire'

/** 合作商（白标代理）：主站钱包用户 + 独立品牌域名配置 */
export const partners = sqliteTable('partners', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  code: text('code').notNull(),
  name: text('name').notNull(),
  /** 主站代理钱包 users.id（role=partner） */
  userId: integer('user_id').notNull(),
  /** 成片默认归属剧本 */
  dramaId: integer('drama_id'),
  siteName: text('site_name'),
  logoUrl: text('logo_url'),
  publicBaseUrl: text('public_base_url'),
  isActive: integer('is_active', { mode: 'boolean' }).default(true),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
})

/** 合作商 Agent API Token（仅存 hash，明文只在签发时返回一次） */
export const partnerApiTokens = sqliteTable('partner_api_tokens', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  partnerId: integer('partner_id').notNull(),
  name: text('name').notNull().default('default'),
  tokenPrefix: text('token_prefix').notNull(),
  tokenHash: text('token_hash').notNull(),
  lastUsedAt: text('last_used_at'),
  revokedAt: text('revoked_at'),
  createdAt: text('created_at').notNull(),
})

/** 合作商调用幂等与归属（成片仍在 video_generations，归主站） */
export const partnerJobs = sqliteTable('partner_jobs', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  partnerId: integer('partner_id').notNull(),
  partnerUserId: text('partner_user_id').notNull(),
  idempotencyKey: text('idempotency_key'),
  resourceType: text('resource_type').notNull().default('video'),
  resourceId: integer('resource_id').notNull(),
  requestMeta: text('request_meta'),
  createdAt: text('created_at').notNull(),
})

export const paymentOrders = sqliteTable('payment_orders', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  orderNo: text('order_no').notNull().unique(),
  userId: integer('user_id').notNull(),
  provider: text('provider').notNull().default('wechat'),
  packageId: text('package_id'),
  amountYuan: integer('amount_yuan').notNull(),
  amountFen: integer('amount_fen').notNull(),
  credits: integer('credits').notNull(),
  status: text('status').notNull().default('pending'),
  codeUrl: text('code_url'),
  wxPrepayId: text('wx_prepay_id'),
  wxTransactionId: text('wx_transaction_id'),
  creditTransactionId: integer('credit_transaction_id'),
  errorMsg: text('error_msg'),
  paidAt: text('paid_at'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
})

/** static/ 本地路径 → OSS objectKey，角色/场景图在生成或上传时写入 */
export const ossStaticMappings = sqliteTable('oss_static_mappings', {
  localPath: text('local_path').primaryKey(),
  objectKey: text('object_key').notNull(),
  updatedAt: text('updated_at').notNull(),
})

export const activityLogs = sqliteTable('activity_logs', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: integer('user_id').notNull(),
  action: text('action').notNull(),
  summary: text('summary'),
  resourceType: text('resource_type'),
  resourceId: integer('resource_id'),
  dramaId: integer('drama_id'),
  episodeId: integer('episode_id'),
  metadata: text('metadata'),
  creditCost: integer('credit_cost'),
  createdAt: text('created_at').notNull(),
})

export const assets = sqliteTable('assets', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  dramaId: integer('drama_id'),
  episodeId: integer('episode_id'),
  storyboardId: integer('storyboard_id'),
  storyboardNum: integer('storyboard_num'),
  name: text('name'),
  description: text('description'),
  type: text('type'),
  category: text('category'),
  sourceType: text('source_type'),
  sourceId: integer('source_id'),
  url: text('url'),
  thumbnailUrl: text('thumbnail_url'),
  localPath: text('local_path'),
  fileSize: integer('file_size'),
  mimeType: text('mime_type'),
  width: integer('width'),
  height: integer('height'),
  duration: integer('duration'),
  format: text('format'),
  imageGenId: integer('image_gen_id'),
  videoGenId: integer('video_gen_id'),
  isFavorite: integer('is_favorite', { mode: 'boolean' }).default(false),
  viewCount: integer('view_count').default(0),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
  deletedAt: text('deleted_at'),
  /** 把这条资产加进库的人。同步进来的角色/场景可能为空。 */
  createdBy: integer('created_by'),
})

/** 资产库单张图片的添加人。path 为去掉前导斜杠的站内路径。 */
export const assetImageOwners = sqliteTable('asset_image_owners', {
  path: text('path').primaryKey(),
  userId: integer('user_id').notNull(),
  createdAt: text('created_at').notNull(),
})

export const assistantThreads = sqliteTable('assistant_threads', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: integer('user_id').notNull(),
  episodeId: integer('episode_id').notNull(),
  stepKey: text('step_key').notNull(),
  agentType: text('agent_type').notNull(),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
})

export const assistantMessages = sqliteTable('assistant_messages', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  threadId: integer('thread_id').notNull(),
  role: text('role').notNull(),
  content: text('content').notNull(),
  toolSummary: text('tool_summary'),
  attachments: text('attachments'),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: text('created_at').notNull(),
})

export const videoRepaintJobs = sqliteTable('video_repaint_jobs', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  title: text('title').notNull(),
  dramaId: integer('drama_id'),
  episodeId: integer('episode_id'),
  userId: integer('user_id').notNull(),
  teamId: integer('team_id'),
  status: text('status').notNull().default('uploaded'),
  stage: text('stage').notNull().default('upload'),
  sourceVideoPath: text('source_video_path'),
  sourceDuration: real('source_duration'),
  mergedVideoPath: text('merged_video_path'),
  analysisJson: text('analysis_json'),
  errorMsg: text('error_msg'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
  deletedAt: text('deleted_at'),
})

export const videoRepaintSegments = sqliteTable('video_repaint_segments', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  jobId: integer('job_id').notNull(),
  segmentIndex: integer('segment_index').notNull(),
  startSec: real('start_sec').notNull(),
  endSec: real('end_sec').notNull(),
  durationSec: real('duration_sec').notNull(),
  shotIds: text('shot_ids'),
  videoPrompt: text('video_prompt'),
  contentRefs: text('content_refs'),
  videoGenerationId: integer('video_generation_id'),
  status: text('status').default('draft'),
  errorMsg: text('error_msg'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
})

export const narrationJobs = sqliteTable('narration_jobs', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  title: text('title').notNull(),
  novelText: text('novel_text'),
  dramaId: integer('drama_id'),
  episodeId: integer('episode_id'),
  userId: integer('user_id').notNull(),
  teamId: integer('team_id'),
  status: text('status').notNull().default('draft'),
  stage: text('stage').notNull().default('upload'),
  analysisJson: text('analysis_json'),
  narratorVoice: text('narrator_voice'),
  ttsConfigId: integer('tts_config_id'),
  grokChannel: text('grok_channel').default('geeknow'),
  grokModel: text('grok_model').default('grok-video-3-pro'),
  aspectRatio: text('aspect_ratio').default('9:16'),
  jianyingDraftPath: text('jianying_draft_path'),
  errorMsg: text('error_msg'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
  deletedAt: text('deleted_at'),
})

export const narrationSegments = sqliteTable('narration_segments', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  jobId: integer('job_id').notNull(),
  segmentIndex: integer('segment_index').notNull(),
  text: text('text').notNull(),
  ttsAudioPath: text('tts_audio_path'),
  ttsDurationSec: real('tts_duration_sec'),
  ttsVoice: text('tts_voice'),
  videoPrompt: text('video_prompt'),
  contentRefs: text('content_refs'),
  sceneId: text('scene_id'),
  characterIds: text('character_ids'),
  propIds: text('prop_ids'),
  videoGenerationId: integer('video_generation_id'),
  videoPath: text('video_path'),
  videoDurationSec: real('video_duration_sec'),
  status: text('status').default('draft'),
  errorMsg: text('error_msg'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
})

export const subtitleRemovalJobs = sqliteTable('subtitle_removal_jobs', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  title: text('title').notNull(),
  userId: integer('user_id').notNull(),
  teamId: integer('team_id'),
  status: text('status').notNull().default('uploaded'),
  sourceVideoPath: text('source_video_path'),
  outputVideoPath: text('output_video_path'),
  remoteJobId: text('remote_job_id'),
  inpaintMode: text('inpaint_mode').default('sttn-auto'),
  subtitleAreasJson: text('subtitle_areas_json'),
  progress: integer('progress').default(0),
  errorMsg: text('error_msg'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
  deletedAt: text('deleted_at'),
})

export const ttsGenerations = sqliteTable('tts_generations', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: integer('user_id').notNull(),
  teamId: integer('team_id'),
  dramaId: integer('drama_id'),
  text: text('text').notNull(),
  voiceAssetId: integer('voice_asset_id'),
  voicePath: text('voice_path'),
  voicePresetId: text('voice_preset_id'),
  voiceName: text('voice_name'),
  emotionMode: text('emotion_mode').default('same'),
  emotionText: text('emotion_text'),
  emotionVector: text('emotion_vector'),
  emotionWeight: real('emotion_weight'),
  /** 情感参考音频本地路径（IndexTTS2 第二路音频，可选） */
  emotionAudioPath: text('emotion_audio_path'),
  audioPath: text('audio_path'),
  durationSec: real('duration_sec'),
  status: text('status').default('completed'),
  errorMsg: text('error_msg'),
  provider: text('provider'),
  remoteTaskId: text('remote_task_id'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
})

/** 配乐生成记录（MiniMax 官方；历史可能为 APIMart Suno） */
export const musicGenerations = sqliteTable('music_generations', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: integer('user_id').notNull(),
  teamId: integer('team_id'),
  dramaId: integer('drama_id'),
  /** 备注集数场景，如 8-1 */
  sceneNote: text('scene_note'),
  /** 权属订单编号，如 YG-BGM-20260801-000123 */
  orderNo: text('order_no'),
  prompt: text('prompt').notNull(),
  title: text('title'),
  style: text('style'),
  negativeTags: text('negative_tags'),
  vocalGender: text('vocal_gender'),
  instrumental: integer('instrumental', { mode: 'boolean' }).default(false),
  customMode: integer('custom_mode', { mode: 'boolean' }).default(false),
  version: text('version'),
  audioPath: text('audio_path'),
  coverPath: text('cover_path'),
  durationSec: real('duration_sec'),
  clipsJson: text('clips_json'),
  status: text('status').default('pending'),
  errorMsg: text('error_msg'),
  provider: text('provider'),
  remoteTaskId: text('remote_task_id'),
  creditTxId: integer('credit_tx_id'),
  /** private=本人可见 team=团队可见 public=全站可见 */
  visibility: text('visibility').default('public'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
})

/** RunningHub 去字幕/去水印任务 */
export const subtitleEraseJobs = sqliteTable('subtitle_erase_jobs', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  title: text('title').notNull(),
  userId: integer('user_id').notNull(),
  teamId: integer('team_id'),
  status: text('status').notNull().default('queued'),
  /** subtitle | watermark */
  eraseMode: text('erase_mode').default('subtitle'),
  sourceVideoPath: text('source_video_path'),
  outputVideoPath: text('output_video_path'),
  remoteTaskId: text('remote_task_id'),
  durationSec: real('duration_sec'),
  maxSide: integer('max_side'),
  fileSize: integer('file_size'),
  instanceType: text('instance_type').default('plus'),
  creditTransactionId: integer('credit_transaction_id'),
  progress: integer('progress').default(0),
  errorMsg: text('error_msg'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
  deletedAt: text('deleted_at'),
})

/** RunningHub Seedvr2 视频超分任务 */
export const videoUpscaleJobs = sqliteTable('video_upscale_jobs', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  title: text('title').notNull(),
  userId: integer('user_id').notNull(),
  teamId: integer('team_id'),
  /** 关联 video_generations.id（通道2卡片超分） */
  videoGenerationId: integer('video_generation_id'),
  status: text('status').notNull().default('queued'),
  sourceVideoPath: text('source_video_path'),
  outputVideoPath: text('output_video_path'),
  remoteTaskId: text('remote_task_id'),
  durationSec: real('duration_sec'),
  fileSize: integer('file_size'),
  instanceType: text('instance_type').default('plus'),
  creditTransactionId: integer('credit_transaction_id'),
  progress: integer('progress').default(0),
  errorMsg: text('error_msg'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
  deletedAt: text('deleted_at'),
})

/** 项目画布：一剧一板，实体指针归项目，布局归画布 */
export const canvasBoards = sqliteTable('canvas_boards', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  dramaId: integer('drama_id').notNull().unique(),
  title: text('title').notNull(),
  teamId: integer('team_id'),
  createdBy: integer('created_by').notNull(),
  focusEpisodeId: integer('focus_episode_id'),
  viewportJson: text('viewport_json'),
  thumbnail: text('thumbnail'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
  deletedAt: text('deleted_at'),
})

export const canvasNodes = sqliteTable('canvas_nodes', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  boardId: integer('board_id').notNull(),
  nodeKey: text('node_key').notNull(),
  kind: text('kind').notNull(),
  refType: text('ref_type'),
  refId: integer('ref_id'),
  x: real('x').notNull().default(0),
  y: real('y').notNull().default(0),
  w: real('w').notNull().default(200),
  h: real('h').notNull().default(120),
  zIndex: integer('z_index').notNull().default(0),
  layoutJson: text('layout_json'),
  contentJson: text('content_json'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
  deletedAt: text('deleted_at'),
})

export const canvasEdges = sqliteTable('canvas_edges', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  boardId: integer('board_id').notNull(),
  edgeKey: text('edge_key').notNull(),
  fromNodeKey: text('from_node_key').notNull(),
  toNodeKey: text('to_node_key').notNull(),
  edgeType: text('edge_type').notNull().default('link'),
  layoutJson: text('layout_json'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
})

/** 虚拟人像认证流水（软取消保留，便于误操作后重新认证） */
export const portraitCertRecords = sqliteTable('portrait_cert_records', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  characterId: integer('character_id').notNull(),
  dramaId: integer('drama_id'),
  outfitId: text('outfit_id'),
  scope: text('scope').notNull().default('primary'),
  characterName: text('character_name'),
  outfitLabel: text('outfit_label'),
  dramaTitle: text('drama_title'),
  imageUrl: text('image_url'),
  seedanceAssetId: text('seedance_asset_id'),
  seedanceAssetGroupId: text('seedance_asset_group_id'),
  /** volcengine | spark_hub */
  provider: text('provider').notNull().default('volcengine'),
  status: text('status').notNull().default('processing'),
  failedReason: text('failed_reason'),
  configId: integer('config_id'),
  configName: text('config_name'),
  apiKeyMasked: text('api_key_masked'),
  createdBy: integer('created_by'),
  createdByName: text('created_by_name'),
  cancelledBy: integer('cancelled_by'),
  cancelledByName: text('cancelled_by_name'),
  createdAt: text('created_at').notNull(),
  activatedAt: text('activated_at'),
  cancelledAt: text('cancelled_at'),
  cancelReason: text('cancel_reason'),
  replacedById: integer('replaced_by_id'),
  metadata: text('metadata'),
})

/** 3D 导演台场景快照（按用户 + instance_id） */
export const directorDeskScenes = sqliteTable('director_desk_scenes', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  instanceId: text('instance_id').notNull(),
  userId: integer('user_id').notNull(),
  dramaId: integer('drama_id'),
  episodeId: integer('episode_id'),
  storyboardId: integer('storyboard_id'),
  stateJson: text('state_json').notNull(),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
})

/** OPC 审片：整集上传版本 */
export const episodeReviewSubmissions = sqliteTable('episode_review_submissions', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  dramaId: integer('drama_id').notNull(),
  episodeId: integer('episode_id').notNull(),
  version: integer('version').notNull().default(1),
  title: text('title'),
  videoPath: text('video_path').notNull(),
  videoUrl: text('video_url'),
  thumbnailUrl: text('thumbnail_url'),
  durationSec: real('duration_sec'),
  status: text('status').notNull().default('pending'), // pending | approved | rejected | custom key
  note: text('note'),
  colorMark: text('color_mark'),
  packageId: integer('package_id'),
  uploadedBy: integer('uploaded_by'),
  uploadedByName: text('uploaded_by_name'),
  reviewedBy: integer('reviewed_by'),
  reviewedByName: text('reviewed_by_name'),
  reviewedAt: text('reviewed_at'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
  deletedAt: text('deleted_at'),
})

/** OPC 审片：时间点批注 */
export const episodeReviewComments = sqliteTable('episode_review_comments', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  submissionId: integer('submission_id').notNull(),
  parentId: integer('parent_id'),
  timeSec: real('time_sec').notNull().default(0),
  body: text('body').notNull(),
  drawingJson: text('drawing_json'),
  visibility: text('visibility').notNull().default('internal'), // internal | external
  tagsJson: text('tags_json'),
  resolved: integer('resolved', { mode: 'boolean' }).notNull().default(false),
  authorId: integer('author_id'),
  authorName: text('author_name'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
  deletedAt: text('deleted_at'),
})

/** OPC 审片：项目星标 */
export const reviewProjectStars = sqliteTable('review_project_stars', {
  userId: integer('user_id').notNull(),
  dramaId: integer('drama_id').notNull(),
  createdAt: text('created_at').notNull(),
}, (table) => ({
  pk: primaryKey({ columns: [table.userId, table.dramaId] }),
}))

/** OPC 审片：项目设置（色标/品牌） */
export const reviewDramaSettings = sqliteTable('review_drama_settings', {
  dramaId: integer('drama_id').primaryKey(),
  colorMark: text('color_mark'),
  brandName: text('brand_name'),
  brandLogo: text('brand_logo'),
  updatedAt: text('updated_at').notNull(),
})

/** OPC 审片：自定义审阅状态 */
export const reviewStatusDefs = sqliteTable('review_status_defs', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  dramaId: integer('drama_id').notNull(),
  key: text('key').notNull(),
  label: text('label').notNull(),
  color: text('color'),
  sortOrder: integer('sort_order').notNull().default(0),
  isBuiltin: integer('is_builtin', { mode: 'boolean' }).notNull().default(false),
  createdAt: text('created_at').notNull(),
})

/** OPC 审片：评论标签 */
export const reviewCommentTags = sqliteTable('review_comment_tags', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  dramaId: integer('drama_id').notNull(),
  name: text('name').notNull(),
  color: text('color'),
  createdAt: text('created_at').notNull(),
})

/** OPC 审片：多文件审片包 */
export const episodeReviewPackages = sqliteTable('episode_review_packages', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  dramaId: integer('drama_id').notNull(),
  title: text('title').notNull(),
  note: text('note'),
  createdBy: integer('created_by'),
  createdByName: text('created_by_name'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
  deletedAt: text('deleted_at'),
})

export const episodeReviewPackageItems = sqliteTable('episode_review_package_items', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  packageId: integer('package_id').notNull(),
  submissionId: integer('submission_id').notNull(),
  rank: integer('rank').notNull().default(0),
  createdAt: text('created_at').notNull(),
})

/** OPC 审片：通知 */
export const reviewNotifications = sqliteTable('review_notifications', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: integer('user_id').notNull(),
  dramaId: integer('drama_id'),
  episodeId: integer('episode_id'),
  submissionId: integer('submission_id'),
  type: text('type').notNull(),
  title: text('title').notNull(),
  body: text('body'),
  path: text('path'),
  readAt: text('read_at'),
  createdAt: text('created_at').notNull(),
})

/** OPC 审片：操作日志 */
export const reviewActivityLogs = sqliteTable('review_activity_logs', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  dramaId: integer('drama_id').notNull(),
  episodeId: integer('episode_id'),
  submissionId: integer('submission_id'),
  actorId: integer('actor_id'),
  actorName: text('actor_name'),
  action: text('action').notNull(),
  detail: text('detail'),
  createdAt: text('created_at').notNull(),
})

/** OPC 审片：免登分享链 */
export const episodeReviewShares = sqliteTable('episode_review_shares', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  token: text('token').notNull(),
  dramaId: integer('drama_id').notNull(),
  episodeId: integer('episode_id').notNull(),
  submissionId: integer('submission_id').notNull(),
  packageId: integer('package_id'),
  permission: text('permission').notNull().default('comment'), // view | comment
  title: text('title'),
  passwordHash: text('password_hash'),
  allowDownload: integer('allow_download', { mode: 'boolean' }).notNull().default(true),
  enableWatermark: integer('enable_watermark', { mode: 'boolean' }).notNull().default(false),
  watermarkText: text('watermark_text'),
  enableAutoplay: integer('enable_autoplay', { mode: 'boolean' }).notNull().default(false),
  maxViewCount: integer('max_view_count'),
  viewCount: integer('view_count').notNull().default(0),
  createdBy: integer('created_by'),
  createdByName: text('created_by_name'),
  expiresAt: text('expires_at'),
  revokedAt: text('revoked_at'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
})

/** OPC 审片：项目成员角色 ACL */
export const reviewDramaMembers = sqliteTable('review_drama_members', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  dramaId: integer('drama_id').notNull(),
  userId: integer('user_id').notNull(),
  role: text('role').notNull().default('reviewer'), // admin | editor | reviewer | viewer | external
  canUpload: integer('can_upload', { mode: 'boolean' }).notNull().default(true),
  canDownload: integer('can_download', { mode: 'boolean' }).notNull().default(true),
  canShare: integer('can_share', { mode: 'boolean' }).notNull().default(true),
  canDelete: integer('can_delete', { mode: 'boolean' }).notNull().default(false),
  canManageFlow: integer('can_manage_flow', { mode: 'boolean' }).notNull().default(false),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
})

/** OPC 审片：流程模板 */
export const reviewFlowTemplates = sqliteTable('review_flow_templates', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  dramaId: integer('drama_id').notNull(),
  name: text('name').notNull(),
  isDefault: integer('is_default', { mode: 'boolean' }).notNull().default(false),
  createdBy: integer('created_by'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
})

/** OPC 审片：流程节点 */
export const reviewFlowNodes = sqliteTable('review_flow_nodes', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  templateId: integer('template_id').notNull(),
  name: text('name').notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
  signMode: text('sign_mode').notNull().default('or'), // or | and
  targetStatus: text('target_status'),
  createdAt: text('created_at').notNull(),
})

/** OPC 审片：成片流程实例 */
export const reviewFlowInstances = sqliteTable('review_flow_instances', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  dramaId: integer('drama_id').notNull(),
  episodeId: integer('episode_id').notNull(),
  submissionId: integer('submission_id').notNull(),
  templateId: integer('template_id').notNull(),
  currentNodeId: integer('current_node_id'),
  status: text('status').notNull().default('running'), // running | completed | cancelled
  createdBy: integer('created_by'),
  createdByName: text('created_by_name'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
  completedAt: text('completed_at'),
})

/** OPC 审片：流程待办任务 */
export const reviewFlowTasks = sqliteTable('review_flow_tasks', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  instanceId: integer('instance_id').notNull(),
  nodeId: integer('node_id').notNull(),
  dramaId: integer('drama_id').notNull(),
  episodeId: integer('episode_id').notNull(),
  submissionId: integer('submission_id').notNull(),
  assigneeId: integer('assignee_id').notNull(),
  assigneeName: text('assignee_name'),
  status: text('status').notNull().default('pending'), // pending | approved | rejected | cancelled
  note: text('note'),
  decidedAt: text('decided_at'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
})

/** 上游失败原文 → 用户可见文案。未命中仍走通用失败提示 */
export const upstreamErrorMaps = sqliteTable('upstream_error_maps', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  matchMode: text('match_mode').notNull().default('contains'), // contains | exact | regex
  matchText: text('match_text').notNull(),
  errorCode: text('error_code'),
  userMessage: text('user_message').notNull(),
  note: text('note'),
  enabled: integer('enabled', { mode: 'boolean' }).notNull().default(true),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
})

/** 小说 IP 库：书城书目，阅读页仅返回试读片段（保留兼容；剧本工场已独立表） */
export const ipNovels = sqliteTable('ip_novels', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  slug: text('slug').notNull(),
  title: text('title').notNull(),
  author: text('author').notNull(),
  genre: text('genre').notNull(),
  tags: text('tags'),
  synopsis: text('synopsis'),
  cover: text('cover'),
  coverTheme: text('cover_theme'),
  content: text('content').notNull(),
  wordCount: integer('word_count').notNull().default(0),
  previewRatio: integer('preview_ratio').notNull().default(30),
  status: text('status').notNull().default('published'),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
  deletedAt: text('deleted_at'),
})

/** 剧本工场 · 剧本目录（初级/中级/高级） */
export const scriptWorkshopScripts = sqliteTable('script_workshop_scripts', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  slug: text('slug').notNull(),
  /** junior | middle | senior */
  tier: text('tier').notNull(),
  title: text('title').notNull(),
  cover: text('cover'),
  market: text('market'),
  targetAudience: text('target_audience'),
  themeType: text('theme_type'),
  scriptType: text('script_type'),
  coreSetting: text('core_setting'),
  tropes: text('tropes'),
  worldView: text('world_view'),
  coreHighlights: text('core_highlights'),
  characterProfile: text('character_profile'),
  /** 试读正文 JSON：[{episode,title,content}] */
  content: text('content'),
  episodeCount: integer('episode_count').notNull().default(0),
  wordCount: integer('word_count').notNull().default(0),
  ratingScore: integer('rating_score'),
  ratingLevel: text('rating_level'),
  /** 1 = 源站已买断，仅展示不可购买 */
  buyout: integer('buyout').notNull().default(0),
  status: text('status').notNull().default('published'),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
  deletedAt: text('deleted_at'),
})

/** 剧本工场 · 用户订单（扣积分后待人工确权下发） */
export const scriptWorkshopOrders = sqliteTable('script_workshop_orders', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  orderNo: text('order_no').notNull(),
  userId: integer('user_id').notNull(),
  scriptId: integer('script_id').notNull(),
  scriptTitle: text('script_title').notNull(),
  tier: text('tier').notNull(),
  priceYuan: integer('price_yuan').notNull(),
  creditsCost: integer('credits_cost').notNull(),
  /** pending_rights | fulfilled | cancelled */
  status: text('status').notNull().default('pending_rights'),
  userHint: text('user_hint'),
  adminNote: text('admin_note'),
  creditTransactionId: integer('credit_transaction_id'),
  fulfilledBy: integer('fulfilled_by'),
  fulfilledAt: text('fulfilled_at'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
})

/** 漫剧实战营报名 */
export const courseEnrollments = sqliteTable('course_enrollments', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: integer('user_id').notNull(),
  courseId: text('course_id').notNull(),
  /** month1 | month2 | month3：1/2/3个月班 */
  track: text('track').notNull().default('month1'),
  startDate: text('start_date').notNull(),
  status: text('status').notNull().default('active'),
  note: text('note'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
})

/** 漫剧实战营任务提交（绑定本站生成记录） */
export const courseTaskSubmissions = sqliteTable('course_task_submissions', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  enrollmentId: integer('enrollment_id').notNull(),
  userId: integer('user_id').notNull(),
  courseId: text('course_id').notNull(),
  day: integer('day').notNull(),
  taskKey: text('task_key').notNull(),
  status: text('status').notNull().default('submitted'),
  resourceType: text('resource_type'),
  resourceIds: text('resource_ids'),
  note: text('note'),
  meta: text('meta'),
  reviewMatch: text('review_match'),
  reviewNote: text('review_note'),
  reviewedBy: integer('reviewed_by'),
  reviewedAt: text('reviewed_at'),
  submittedAt: text('submitted_at').notNull(),
  updatedAt: text('updated_at').notNull(),
})

/** 用户 Agent Access Key（WorkBuddy / MCP；仅存 hash，明文只在签发时返回一次） */
export const agentApiTokens = sqliteTable('agent_api_tokens', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: integer('user_id').notNull(),
  name: text('name').notNull().default('default'),
  tokenPrefix: text('token_prefix').notNull(),
  tokenHash: text('token_hash').notNull(),
  lastUsedAt: text('last_used_at'),
  revokedAt: text('revoked_at'),
  createdAt: text('created_at').notNull(),
})

/** 用户当前 Agent 项目绑定（change_project / create_session） */
export const agentProjectBindings = sqliteTable('agent_project_bindings', {
  userId: integer('user_id').primaryKey(),
  dramaId: integer('drama_id').notNull(),
  projectUuid: text('project_uuid').notNull(),
  updatedAt: text('updated_at').notNull(),
})

/** Agent-IM 会话（对齐 LibTV /openapi/session） */
export const agentSessions = sqliteTable('agent_sessions', {
  id: text('id').primaryKey(),
  userId: integer('user_id').notNull(),
  dramaId: integer('drama_id').notNull(),
  projectUuid: text('project_uuid').notNull(),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
})

export const agentSessionMessages = sqliteTable('agent_session_messages', {
  id: text('id').primaryKey(),
  sessionId: text('session_id').notNull(),
  seq: integer('seq').notNull(),
  role: text('role').notNull(),
  content: text('content').notNull(),
  meta: text('meta'),
  createdAt: text('created_at').notNull(),
})

/** OAuth 动态客户端（WorkBuddy MCP OAuth） */
export const oauthClients = sqliteTable('oauth_clients', {
  clientId: text('client_id').primaryKey(),
  clientName: text('client_name'),
  redirectUris: text('redirect_uris').notNull(),
  createdAt: text('created_at').notNull(),
})

export const oauthAuthCodes = sqliteTable('oauth_auth_codes', {
  code: text('code').primaryKey(),
  clientId: text('client_id').notNull(),
  userId: integer('user_id').notNull(),
  redirectUri: text('redirect_uri').notNull(),
  codeChallenge: text('code_challenge').notNull(),
  codeChallengeMethod: text('code_challenge_method').notNull().default('S256'),
  scope: text('scope'),
  expiresAt: text('expires_at').notNull(),
  usedAt: text('used_at'),
  createdAt: text('created_at').notNull(),
})

/** 婚礼微电影订单。未上线时不会写入；开放后按模板一口价扣费。 */
export const weddingFilmOrders = sqliteTable('wedding_film_orders', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: integer('user_id').notNull(),
  templateId: text('template_id').notNull(),
  groomName: text('groom_name').notNull(),
  brideName: text('bride_name').notNull(),
  groomPhoto: text('groom_photo').notNull(),
  bridePhoto: text('bride_photo').notNull(),
  status: text('status').notNull().default('queued'),
  creditAction: text('credit_action').notNull(),
  creditCost: integer('credit_cost').notNull().default(0),
  creditTransactionId: integer('credit_transaction_id'),
  outputPath: text('output_path'),
  errorMsg: text('error_msg'),
  /** none | original | ai | library */
  musicMode: text('music_mode').notNull().default('none'),
  musicTrack: text('music_track'),
  /** 用户勾选音乐版权声明的时间；声明版本见 musicNote 前缀 */
  musicDisclaimerAt: text('music_disclaimer_at'),
  musicNote: text('music_note'),
  /** standard=标清 | hd=高清 */
  quality: text('quality').notNull().default('standard'),
  /** skill=样片复刻 | custom=定制剧情 */
  orderMode: text('order_mode').notNull().default('skill'),
  storyText: text('story_text'),
  priceYuan: integer('price_yuan').notNull().default(0),
  /** full=按全片档 | preview30=只做 30 秒体验档 */
  packageSpan: text('package_span').notNull().default('full'),
  couponId: integer('coupon_id'),
  creatorWorkId: integer('creator_work_id'),
  listPriceYuan: integer('list_price_yuan').notNull().default(0),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
  completedAt: text('completed_at'),
})

export const weddingFilmShots = sqliteTable('wedding_film_shots', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  orderId: integer('order_id').notNull(),
  shotIndex: integer('shot_index').notNull(),
  era: text('era').notNull(),
  title: text('title').notNull(),
  narration: text('narration').notNull(),
  imagePrompt: text('image_prompt').notNull(),
  videoPrompt: text('video_prompt').notNull(),
  status: text('status').notNull().default('pending'),
  imageGenerationId: integer('image_generation_id'),
  videoGenerationId: integer('video_generation_id'),
  stillPath: text('still_path'),
  videoPath: text('video_path'),
  errorMsg: text('error_msg'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
})

export const experienceCoupons = sqliteTable('experience_coupons', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  code: text('code').notNull().unique(),
  /** wedding | enterprise | both */
  product: text('product').notNull().default('both'),
  yuanOff: integer('yuan_off').notNull().default(49),
  maxUses: integer('max_uses').notNull().default(1),
  usedCount: integer('used_count').notNull().default(0),
  userId: integer('user_id'),
  note: text('note'),
  expiresAt: text('expires_at'),
  revokedAt: text('revoked_at'),
  createdBy: integer('created_by'),
  createdAt: text('created_at').notNull(),
})

export const creatorProfiles = sqliteTable('creator_profiles', {
  userId: integer('user_id').primaryKey(),
  status: text('status').notNull().default('active'),
  realName: text('real_name').notNull(),
  idNumber: text('id_number').notNull(),
  phone: text('phone').notNull(),
  wechat: text('wechat'),
  payoutAccount: text('payout_account').notNull(),
  payoutName: text('payout_name').notNull(),
  bio: text('bio'),
  agreementVersion: text('agreement_version').notNull(),
  agreementAcceptedAt: text('agreement_accepted_at').notNull(),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
})

export const creatorWorks = sqliteTable('creator_works', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: integer('user_id').notNull(),
  title: text('title').notNull(),
  videoPath: text('video_path').notNull(),
  publicUrl: text('public_url'),
  durationSec: integer('duration_sec').notNull().default(30),
  sourceKind: text('source_kind').notNull(),
  sourceId: integer('source_id'),
  /** pending | listed | rejected */
  status: text('status').notNull().default('pending'),
  rejectReason: text('reject_reason'),
  listedAt: text('listed_at'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
})

export const creatorRevenues = sqliteTable('creator_revenues', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  creatorUserId: integer('creator_user_id').notNull(),
  workId: integer('work_id').notNull(),
  buyerUserId: integer('buyer_user_id').notNull(),
  orderKind: text('order_kind').notNull(),
  orderId: text('order_id').notNull(),
  orderYuan: integer('order_yuan').notNull().default(0),
  shareYuan: integer('share_yuan').notNull().default(0),
  /** accrued | paid | void */
  status: text('status').notNull().default('accrued'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
})

export const agentAccounts = sqliteTable('agent_accounts', {
  userId: integer('user_id').primaryKey(),
  tierId: text('tier_id').notNull(),
  depositYuan: integer('deposit_yuan').notNull(),
  payPercent: integer('pay_percent').notNull(),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
})

export const oauthTokens = sqliteTable('oauth_tokens', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  tokenHash: text('token_hash').notNull(),
  tokenPrefix: text('token_prefix').notNull(),
  kind: text('kind').notNull(),
  userId: integer('user_id').notNull(),
  clientId: text('client_id').notNull(),
  scope: text('scope'),
  expiresAt: text('expires_at').notNull(),
  revokedAt: text('revoked_at'),
  createdAt: text('created_at').notNull(),
})

export const distributionProfiles = sqliteTable('distribution_profiles', {
  userId: integer('user_id').primaryKey(),
  entityType: text('entity_type').notNull().default('personal'),
  contactName: text('contact_name'),
  phone: text('phone'),
  wechat: text('wechat'),
  email: text('email'),
  companyName: text('company_name'),
  updatedAt: text('updated_at').notNull(),
})

export const distributionTitles = sqliteTable('distribution_titles', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: integer('user_id').notNull(),
  sourceIp: text('source_ip'),
  title: text('title').notNull().default(''),
  audience: text('audience'),
  categoriesJson: text('categories_json').notNull().default('[]'),
  creationType: text('creation_type'),
  directorsJson: text('directors_json').notNull().default('[]'),
  charactersJson: text('characters_json').notNull().default('[]'),
  totalEpisodes: integer('total_episodes').notNull().default(1),
  paywallEpisode: integer('paywall_episode').notNull().default(0),
  serialStatus: text('serial_status'),
  channelScope: text('channel_scope'),
  aspectRatio: text('aspect_ratio'),
  synopsis: text('synopsis'),
  platformsJson: text('platforms_json').notNull().default('[]'),
  coversJson: text('covers_json').notNull().default('{}'),
  proofsJson: text('proofs_json').notNull().default('{}'),
  note: text('note'),
  status: text('status').notNull().default('draft'),
  rejectReason: text('reject_reason'),
  platformStatusJson: text('platform_status_json').notNull().default('{}'),
  termsAcceptedAt: text('terms_accepted_at'),
  submittedAt: text('submitted_at'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
})

export const distributionEpisodes = sqliteTable('distribution_episodes', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  titleId: integer('title_id').notNull(),
  episodeNumber: integer('episode_number').notNull(),
  name: text('name'),
  durationSec: integer('duration_sec').notNull().default(0),
  videoPath: text('video_path'),
  status: text('status').notNull().default('uploaded'),
  safetyStatus: text('safety_status').notNull().default('pending'),
  copyrightStatus: text('copyright_status').notNull().default('pending'),
  rejectReason: text('reject_reason'),
  highlight: integer('highlight').notNull().default(0),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
})

export const distributionRevenues = sqliteTable('distribution_revenues', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: integer('user_id').notNull(),
  titleId: integer('title_id').notNull(),
  titleName: text('title_name').notNull(),
  platformId: text('platform_id').notNull(),
  platformName: text('platform_name').notNull(),
  month: text('month').notNull(),
  grossCents: integer('gross_cents').notNull(),
  creatorCents: integer('creator_cents').notNull(),
  status: text('status').notNull().default('confirmed'),
  note: text('note'),
  createdAt: text('created_at').notNull(),
})

export const distributionPayoutAccounts = sqliteTable('distribution_payout_accounts', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: integer('user_id').notNull(),
  bankName: text('bank_name').notNull(),
  accountName: text('account_name').notNull(),
  accountNo: text('account_no').notNull(),
  createdAt: text('created_at').notNull(),
})

export const distributionWithdrawals = sqliteTable('distribution_withdrawals', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: integer('user_id').notNull(),
  accountId: integer('account_id').notNull(),
  amountCents: integer('amount_cents').notNull(),
  status: text('status').notNull().default('pending'),
  rejectReason: text('reject_reason'),
  requestedAt: text('requested_at').notNull(),
  processedAt: text('processed_at'),
})

export const distributionTeamMembers = sqliteTable('distribution_team_members', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  ownerUserId: integer('owner_user_id').notNull(),
  memberUserId: integer('member_user_id').notNull(),
  createdAt: text('created_at').notNull(),
})

export const distributionChannelAccounts = sqliteTable('distribution_channel_accounts', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: integer('user_id').notNull(),
  platform: text('platform').notNull(),
  accountName: text('account_name').notNull(),
  accountUid: text('account_uid').notNull().default(''),
  createdAt: text('created_at').notNull(),
})

export const distributionActivities = sqliteTable('distribution_activities', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  title: text('title').notNull(),
  summary: text('summary').notNull().default(''),
  startsOn: text('starts_on'),
  endsOn: text('ends_on'),
  status: text('status').notNull().default('open'),
  createdAt: text('created_at').notNull(),
})

export const distributionActivitySignups = sqliteTable('distribution_activity_signups', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  activityId: integer('activity_id').notNull(),
  userId: integer('user_id').notNull(),
  titleId: integer('title_id'),
  note: text('note'),
  status: text('status').notNull().default('submitted'),
  createdAt: text('created_at').notNull(),
})

export const distributionIpApplies = sqliteTable('distribution_ip_applies', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: integer('user_id').notNull(),
  bookName: text('book_name').notNull(),
  source: text('source').notNull(),
  note: text('note'),
  status: text('status').notNull().default('submitted'),
  reviewNote: text('review_note'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
})

/** 字字动画番茄 IP 库的本地副本，只给发行管理员挑选。 */
export const distributionIpCatalog = sqliteTable('distribution_ip_catalog', {
  ipId: text('ip_id').primaryKey(),
  ipBookId: text('ip_book_id').notNull().default(''),
  ipName: text('ip_name').notNull(),
  authorName: text('author_name').notNull().default(''),
  bookDesc: text('book_desc').notNull().default(''),
  bookScore: text('book_score').notNull().default(''),
  categoryList: text('category_list').notNull().default(''),
  creationStatus: integer('creation_status').notNull().default(0),
  gender: integer('gender').notNull().default(2),
  ipSource: integer('ip_source').notNull().default(0),
  ipTierLevel: integer('ip_tier_level').notNull().default(0),
  wordNum: integer('word_num').notNull().default(0),
  readCount: integer('read_count').notNull().default(0),
  selectedCount: integer('selected_count').notNull().default(0),
  shelvedCount: integer('shelved_count').notNull().default(0),
  youngRate: real('young_rate').notNull().default(0),
  middleRate: real('middle_rate').notNull().default(0),
  oldRate: real('old_rate').notNull().default(0),
  novelSource: text('novel_source').notNull().default(''),
  thumbUrl: text('thumb_url').notNull().default(''),
  coverOssKey: text('cover_oss_key').notNull().default(''),
  chaptersJson: text('chapters_json').notNull().default('[]'),
  firstOnlineMonth: text('first_online_month').notNull().default(''),
  sortIndex: integer('sort_index').notNull().default(0),
  syncedAt: text('synced_at').notNull(),
})

export const distributionIpCatalogMeta = sqliteTable('distribution_ip_catalog_meta', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
})

export const distributionIpChapters = sqliteTable('distribution_ip_chapters', {
  ipId: text('ip_id').notNull(),
  chapterId: text('chapter_id').notNull(),
  title: text('title').notNull().default(''),
  content: text('content').notNull().default(''),
}, (table) => ({
  pk: primaryKey({ columns: [table.ipId, table.chapterId] }),
}))

export const distributionCollects = sqliteTable('distribution_collects', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: integer('user_id').notNull(),
  title: text('title').notNull(),
  language: text('language').notNull().default(''),
  episodes: integer('episodes').notNull().default(1),
  link: text('link'),
  note: text('note'),
  status: text('status').notNull().default('submitted'),
  reviewNote: text('review_note'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
})

export const distributionPlayStats = sqliteTable('distribution_play_stats', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: integer('user_id').notNull(),
  titleId: integer('title_id').notNull(),
  platformId: text('platform_id').notNull(),
  statDate: text('stat_date').notNull(),
  playCount: integer('play_count').notNull().default(0),
  revenueCents: integer('revenue_cents').notNull().default(0),
  note: text('note'),
  createdAt: text('created_at').notNull(),
})

export const orderProducers = sqliteTable('order_producers', {
  userId: integer('user_id').primaryKey(),
  teamName: text('team_name').notNull().default(''),
  contactName: text('contact_name'),
  phone: text('phone'),
  wechat: text('wechat'),
  teamSize: integer('team_size').notNull().default(1),
  intro: text('intro'),
  specialtiesJson: text('specialties_json').notNull().default('[]'),
  portfolioJson: text('portfolio_json').notNull().default('[]'),
  trialJson: text('trial_json').notNull().default('[]'),
  status: text('status').notNull().default('draft'),
  level: text('level'),
  reviewNote: text('review_note'),
  appliedAt: text('applied_at'),
  ratedAt: text('rated_at'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
})

export const orderProjects = sqliteTable('order_projects', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  title: text('title').notNull(),
  subtitle: text('subtitle'),
  category: text('category').notNull(),
  tagsJson: text('tags_json').notNull().default('[]'),
  synopsis: text('synopsis'),
  scriptSource: text('script_source'),
  attachmentsJson: text('attachments_json').notNull().default('[]'),
  totalEpisodes: integer('total_episodes').notNull().default(1),
  episodeSeconds: integer('episode_seconds').notNull().default(60),
  aspectRatio: text('aspect_ratio').notNull().default('9:16'),
  cycleDays: integer('cycle_days').notNull().default(30),
  mode: text('mode').notNull(),
  priceUnit: text('price_unit'),
  unitPriceCents: integer('unit_price_cents').notNull().default(0),
  totalPriceCents: integer('total_price_cents').notNull().default(0),
  shareBasis: text('share_basis'),
  shareBps: integer('share_bps').notNull().default(0),
  minLevel: text('min_level').notNull().default('C'),
  maxApplicants: integer('max_applicants').notNull().default(20),
  trialRequirements: text('trial_requirements'),
  applyDeadline: text('apply_deadline'),
  urgent: integer('urgent').notNull().default(0),
  featured: integer('featured').notNull().default(0),
  status: text('status').notNull().default('draft'),
  awardedUserId: integer('awarded_user_id'),
  awardedAt: text('awarded_at'),
  dueAt: text('due_at'),
  completedAt: text('completed_at'),
  createdBy: integer('created_by').notNull(),
  publishedAt: text('published_at'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
})

export const orderApplications = sqliteTable('order_applications', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  projectId: integer('project_id').notNull(),
  userId: integer('user_id').notNull(),
  status: text('status').notNull().default('applied'),
  pitch: text('pitch'),
  trialJson: text('trial_json').notNull().default('[]'),
  trialNote: text('trial_note'),
  score: integer('score'),
  reviewNote: text('review_note'),
  submittedAt: text('submitted_at'),
  reviewedAt: text('reviewed_at'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
})

export const orderDeliveries = sqliteTable('order_deliveries', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  projectId: integer('project_id').notNull(),
  userId: integer('user_id').notNull(),
  episodeNumber: integer('episode_number').notNull(),
  videoPath: text('video_path').notNull(),
  durationSec: integer('duration_sec').notNull().default(0),
  note: text('note'),
  status: text('status').notNull().default('submitted'),
  rejectReason: text('reject_reason'),
  revision: integer('revision').notNull().default(1),
  submittedAt: text('submitted_at').notNull(),
  reviewedAt: text('reviewed_at'),
})

export const orderSettlements = sqliteTable('order_settlements', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  projectId: integer('project_id').notNull(),
  userId: integer('user_id').notNull(),
  kind: text('kind').notNull(),
  episodeNumber: integer('episode_number'),
  month: text('month'),
  baseCents: integer('base_cents').notNull().default(0),
  amountCents: integer('amount_cents').notNull(),
  status: text('status').notNull().default('confirmed'),
  note: text('note'),
  createdBy: integer('created_by'),
  createdAt: text('created_at').notNull(),
})

/** 数据榜单上传通讯 Key（仅后台管理；明文只在创建时返回一次） */
export const dramaRankingIngestKeys = sqliteTable('drama_ranking_ingest_keys', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  tokenPrefix: text('token_prefix').notNull(),
  tokenHash: text('token_hash').notNull(),
  createdBy: integer('created_by'),
  lastUsedAt: text('last_used_at'),
  revokedAt: text('revoked_at'),
  createdAt: text('created_at').notNull(),
})

/** 按日一份红果短剧榜单快照 */
export const dramaRankingSnapshots = sqliteTable('drama_ranking_snapshots', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  rankingDate: text('ranking_date').notNull().unique(),
  title: text('title').notNull().default('红果短剧榜单总表'),
  htmlPath: text('html_path').notNull(),
  payloadJson: text('payload_json').notNull().default('{}'),
  sourceFilename: text('source_filename'),
  byteSize: integer('byte_size').notNull().default(0),
  boardCount: integer('board_count').notNull().default(0),
  itemCount: integer('item_count').notNull().default(0),
  uploadedAt: text('uploaded_at').notNull(),
  updatedAt: text('updated_at').notNull(),
})

/** L2 剧目维表：一剧一行，跨榜去重 */
export const dramaCatalog = sqliteTable('drama_catalog', {
  seriesId: text('series_id').primaryKey(),
  title: text('title').notNull(),
  seriesBaseTitle: text('series_base_title'),
  seasonNo: integer('season_no'),
  contentType: text('content_type'),
  genre: text('genre'),
  tags: text('tags'),
  characters: text('characters'),
  synopsis: text('synopsis'),
  episodes: integer('episodes'),
  episodesTotal: integer('episodes_total'),
  seriesStatus: text('series_status'),
  recordNo: text('record_no'),
  filer: text('filer'),
  seriesGroupId: text('series_group_id'),
  onlineDate: text('online_date'),
  rating: text('rating'),
  ratingCount: integer('rating_count'),
  favorites: integer('favorites'),
  likes: integer('likes'),
  latestRank: integer('latest_rank'),
  latestHeat: integer('latest_heat'),
  boardsOn: text('boards_on'),
  boardCount: integer('board_count'),
  isNew: integer('is_new').notNull().default(0),
  firstSeen: text('first_seen'),
  daysOnBoard: integer('days_on_board').notNull().default(0),
  detailUrl: text('detail_url'),
  source: text('source'),
  snapshotDate: text('snapshot_date'),
  updatedAt: text('updated_at').notNull(),
})

/** L2 榜单快照事实表：每天 × 榜种 × 剧 */
export const dramaRankFacts = sqliteTable('drama_rank_facts', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  date: text('date').notNull(),
  boardKey: text('board_key').notNull(),
  boardName: text('board_name'),
  contentType: text('content_type'),
  rank: integer('rank'),
  seriesId: text('series_id').notNull(),
  heat: integer('heat'),
  score: text('score'),
  favorites: integer('favorites'),
  likes: integer('likes'),
  expectation: integer('expectation'),
  bookingCount: integer('booking_count'),
  isNew: integer('is_new').notNull().default(0),
  onlineEta: text('online_eta'),
  rankDelta: integer('rank_delta'),
  heatDelta: integer('heat_delta'),
  daysOnBoard: integer('days_on_board'),
  sourceUpdatedDate: text('source_updated_date'),
})

/** LLM Token 用量台账（剧本助手等；先统计后限额） */
export const llmTokenUsage = sqliteTable('llm_token_usage', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: integer('user_id').notNull(),
  feature: text('feature').notNull(),
  model: text('model'),
  inputTokens: integer('input_tokens').notNull().default(0),
  outputTokens: integer('output_tokens').notNull().default(0),
  totalTokens: integer('total_tokens').notNull().default(0),
  cachedInputTokens: integer('cached_input_tokens').notNull().default(0),
  estimated: integer('estimated').notNull().default(0),
  threadId: integer('thread_id'),
  dramaId: integer('drama_id'),
  episodeId: integer('episode_id'),
  metadata: text('metadata'),
  createdAt: text('created_at').notNull(),
})

/** 用户月度 Token 额度（预留；空=不限制） */
export const userTokenQuotas = sqliteTable('user_token_quotas', {
  userId: integer('user_id').primaryKey(),
  monthlyQuotaTokens: integer('monthly_quota_tokens'),
  note: text('note'),
  updatedAt: text('updated_at').notNull(),
})
