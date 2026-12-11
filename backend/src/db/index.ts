import Database from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import * as schema from './schema.js'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { hashPassword } from '../utils/password.js'
import { IP_NOVEL_SEEDS, countNovelWords } from '../data/ip-novels-seed.js'
import { SPARK_HUB_ERROR_MAP_SEEDS } from '../data/spark-hub-error-map-seeds.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const DB_PATH = process.env.DB_PATH || path.resolve(__dirname, '../../../data/huobao_drama.db')

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true })

const sqlite = new Database(DB_PATH, { timeout: 30000 })
sqlite.pragma('journal_mode = WAL')
sqlite.pragma('busy_timeout = 30000')

sqlite.exec(`
  CREATE TABLE IF NOT EXISTS dramas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    description TEXT,
    genre TEXT,
    style TEXT DEFAULT 'realistic',
    total_episodes INTEGER DEFAULT 1,
    total_duration INTEGER DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'draft',
    thumbnail TEXT,
    tags TEXT,
    metadata TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );

  CREATE TABLE IF NOT EXISTS episodes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    drama_id INTEGER NOT NULL,
    episode_number INTEGER NOT NULL,
    title TEXT NOT NULL,
    content TEXT,
    script_content TEXT,
    description TEXT,
    duration INTEGER DEFAULT 0,
    status TEXT DEFAULT 'draft',
    video_url TEXT,
    thumbnail TEXT,
    image_config_id INTEGER,
    video_config_id INTEGER,
    audio_config_id INTEGER,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );

  CREATE TABLE IF NOT EXISTS characters (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    drama_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    role TEXT,
    description TEXT,
    appearance TEXT,
    personality TEXT,
    voice_style TEXT,
    image_url TEXT,
    reference_images TEXT,
    seed_value TEXT,
    sort_order INTEGER,
    local_path TEXT,
    voice_sample_url TEXT,
    voice_provider TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );

  CREATE TABLE IF NOT EXISTS scenes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    drama_id INTEGER NOT NULL,
    episode_id INTEGER,
    location TEXT NOT NULL,
    time TEXT NOT NULL,
    prompt TEXT NOT NULL,
    storyboard_count INTEGER DEFAULT 1,
    image_url TEXT,
    status TEXT DEFAULT 'pending',
    local_path TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );

  CREATE TABLE IF NOT EXISTS storyboards (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    episode_id INTEGER NOT NULL,
    scene_id INTEGER,
    storyboard_number INTEGER NOT NULL,
    title TEXT,
    location TEXT,
    time TEXT,
    shot_type TEXT,
    angle TEXT,
    movement TEXT,
    action TEXT,
    result TEXT,
    atmosphere TEXT,
    image_prompt TEXT,
    video_prompt TEXT,
    bgm_prompt TEXT,
    sound_effect TEXT,
    dialogue TEXT,
    description TEXT,
    duration INTEGER DEFAULT 0,
    composed_image TEXT,
    first_frame_image TEXT,
    last_frame_image TEXT,
    reference_images TEXT,
    video_url TEXT,
    tts_audio_url TEXT,
    subtitle_url TEXT,
    composed_video_url TEXT,
    status TEXT DEFAULT 'pending',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );

  CREATE TABLE IF NOT EXISTS episode_characters (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    episode_id INTEGER NOT NULL,
    character_id INTEGER NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_episode_characters_episode_id
    ON episode_characters (episode_id);
  CREATE INDEX IF NOT EXISTS idx_episode_characters_character_id
    ON episode_characters (character_id);

  CREATE TABLE IF NOT EXISTS episode_scenes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    episode_id INTEGER NOT NULL,
    scene_id INTEGER NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_episode_scenes_episode_id
    ON episode_scenes (episode_id);
  CREATE INDEX IF NOT EXISTS idx_episode_scenes_scene_id
    ON episode_scenes (scene_id);

  CREATE TABLE IF NOT EXISTS storyboard_characters (
    storyboard_id INTEGER NOT NULL,
    character_id INTEGER NOT NULL,
    PRIMARY KEY (storyboard_id, character_id)
  );
  CREATE INDEX IF NOT EXISTS idx_storyboard_characters_storyboard_id
    ON storyboard_characters (storyboard_id);
  CREATE INDEX IF NOT EXISTS idx_storyboard_characters_character_id
    ON storyboard_characters (character_id);

  CREATE TABLE IF NOT EXISTS storyboard_props (
    storyboard_id INTEGER NOT NULL,
    prop_id INTEGER NOT NULL,
    PRIMARY KEY (storyboard_id, prop_id)
  );
  CREATE INDEX IF NOT EXISTS idx_storyboard_props_storyboard_id
    ON storyboard_props (storyboard_id);
  CREATE INDEX IF NOT EXISTS idx_storyboard_props_prop_id
    ON storyboard_props (prop_id);

  CREATE TABLE IF NOT EXISTS video_prompt_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    storyboard_id INTEGER NOT NULL,
    before_prompt TEXT NOT NULL,
    after_prompt TEXT NOT NULL,
    source TEXT NOT NULL,
    label TEXT,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_video_prompt_history_storyboard_id
    ON video_prompt_history (storyboard_id);

  CREATE TABLE IF NOT EXISTS ai_service_configs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    service_type TEXT NOT NULL,
    provider TEXT,
    name TEXT NOT NULL,
    base_url TEXT NOT NULL,
    api_key TEXT NOT NULL,
    model TEXT,
    endpoint TEXT,
    query_endpoint TEXT,
    priority INTEGER DEFAULT 0,
    is_default INTEGER DEFAULT 0,
    is_active INTEGER DEFAULT 1,
    settings TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS ai_service_providers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    display_name TEXT,
    service_type TEXT NOT NULL,
    provider TEXT NOT NULL,
    default_url TEXT,
    preset_models TEXT,
    description TEXT,
    is_active INTEGER DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS ai_voices (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    voice_id TEXT NOT NULL UNIQUE,
    voice_name TEXT NOT NULL,
    description TEXT,
    language TEXT,
    provider TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS agent_configs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    agent_type TEXT NOT NULL,
    name TEXT NOT NULL,
    description TEXT,
    model TEXT,
    system_prompt TEXT,
    temperature REAL,
    max_tokens INTEGER,
    max_iterations INTEGER,
    is_active INTEGER DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );

  CREATE TABLE IF NOT EXISTS image_generations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    storyboard_id INTEGER,
    drama_id INTEGER,
    scene_id INTEGER,
    character_id INTEGER,
    prop_id INTEGER,
    image_type TEXT,
    frame_type TEXT,
    provider TEXT,
    prompt TEXT,
    negative_prompt TEXT,
    model TEXT,
    size TEXT,
    quality TEXT,
    style TEXT,
    steps INTEGER,
    cfg_scale REAL,
    seed INTEGER,
    image_url TEXT,
    minio_url TEXT,
    local_path TEXT,
    status TEXT DEFAULT 'pending',
    task_id TEXT,
    error_msg TEXT,
    width INTEGER,
    height INTEGER,
    reference_images TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    completed_at TEXT
  );

  CREATE TABLE IF NOT EXISTS video_generations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    storyboard_id INTEGER,
    drama_id INTEGER,
    provider TEXT,
    prompt TEXT,
    model TEXT,
    image_gen_id INTEGER,
    reference_mode TEXT,
    image_url TEXT,
    first_frame_url TEXT,
    last_frame_url TEXT,
    reference_image_urls TEXT,
    duration INTEGER,
    fps INTEGER,
    resolution TEXT,
    aspect_ratio TEXT,
    style TEXT,
    motion_level INTEGER,
    camera_motion TEXT,
    seed INTEGER,
    video_url TEXT,
    minio_url TEXT,
    local_path TEXT,
    status TEXT DEFAULT 'pending',
    task_id TEXT,
    error_msg TEXT,
    width INTEGER,
    height INTEGER,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    completed_at TEXT,
    deleted_at TEXT
  );

  CREATE TABLE IF NOT EXISTS video_merges (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    episode_id INTEGER,
    drama_id INTEGER,
    title TEXT,
    provider TEXT NOT NULL,
    model TEXT NOT NULL,
    status TEXT DEFAULT 'pending',
    scenes TEXT,
    merged_url TEXT,
    duration INTEGER,
    task_id TEXT,
    error_msg TEXT,
    created_at TEXT NOT NULL,
    completed_at TEXT,
    deleted_at TEXT
  );

  CREATE TABLE IF NOT EXISTS props (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    drama_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    type TEXT,
    description TEXT,
    prompt TEXT,
    image_url TEXT,
    reference_images TEXT,
    local_path TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );

  CREATE TABLE IF NOT EXISTS assets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    drama_id INTEGER,
    episode_id INTEGER,
    storyboard_id INTEGER,
    storyboard_num INTEGER,
    name TEXT,
    description TEXT,
    type TEXT,
    category TEXT,
    url TEXT,
    thumbnail_url TEXT,
    local_path TEXT,
    file_size INTEGER,
    mime_type TEXT,
    width INTEGER,
    height INTEGER,
    duration INTEGER,
    format TEXT,
    image_gen_id INTEGER,
    video_gen_id INTEGER,
    is_favorite INTEGER DEFAULT 0,
    view_count INTEGER DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );
`)

function ensureColumn(table: string, column: string, definition: string) {
  const tableExists = sqlite.prepare(
    `SELECT 1 as ok FROM sqlite_master WHERE type='table' AND name=? LIMIT 1`,
  ).get(table) as { ok: number } | undefined
  if (!tableExists) return
  const columns = sqlite.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>
  if (!columns.some(col => col.name === column)) {
    sqlite.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`)
  }
}

ensureColumn('characters', 'image_prompt', 'TEXT')
ensureColumn('distribution_ip_catalog', 'cover_oss_key', "TEXT NOT NULL DEFAULT ''")
ensureColumn('distribution_ip_catalog', 'chapters_json', "TEXT NOT NULL DEFAULT '[]'")
ensureColumn('characters', 'portrait_type', "TEXT DEFAULT 'ai'")
ensureColumn('characters', 'seedance_asset_id', 'TEXT')
ensureColumn('characters', 'seedance_asset_group_id', 'TEXT')
ensureColumn('characters', 'seedance_asset_status', 'TEXT')
ensureColumn('characters', 'spark_hub_asset_id', 'TEXT')
ensureColumn('characters', 'spark_hub_asset_status', 'TEXT')
ensureColumn('video_generations', 'reference_payload', 'TEXT')
ensureColumn('video_generations', 'submit_after_at', 'TEXT')
ensureColumn('dramas', 'image_aspect_ratio', "TEXT DEFAULT '9:16'")
ensureColumn('dramas', 'director_style', "TEXT DEFAULT 'hongguo_director'")
ensureColumn('dramas', 'team_id', 'INTEGER')
ensureColumn('episodes', 'image_config_id', 'INTEGER')
ensureColumn('episodes', 'video_config_id', 'INTEGER')
ensureColumn('assistant_messages', 'attachments', 'TEXT')
ensureColumn('storyboards', 'character_image_refs', 'TEXT')
ensureColumn('storyboards', 'prop_image_refs', 'TEXT')
ensureColumn('storyboards', 'blocking_image', 'TEXT')
ensureColumn('storyboards', 'blocking_layout', 'TEXT')
ensureColumn('storyboards', 'scene_angle_id', 'TEXT')
ensureColumn('storyboards', 'prompt_status', "TEXT DEFAULT 'empty'")
ensureColumn('storyboards', 'clip_source', 'TEXT')
ensureColumn('storyboards', 'voice_refs', 'TEXT')
ensureColumn('scenes', 'reference_images', 'TEXT')

sqlite.exec(`
  CREATE TABLE IF NOT EXISTS shot_plans (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    episode_id INTEGER NOT NULL,
    shot_number INTEGER NOT NULL,
    title TEXT,
    scene_id INTEGER,
    location TEXT,
    time TEXT,
    action TEXT,
    dialogue TEXT,
    dialogue_type TEXT DEFAULT 'dialogue',
    duration REAL DEFAULT 2,
    description TEXT,
    industrial_block TEXT,
    source TEXT DEFAULT 'manual',
    status TEXT DEFAULT 'draft',
    sort_order INTEGER DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );

  CREATE INDEX IF NOT EXISTS idx_shot_plans_episode_id ON shot_plans (episode_id);

  CREATE TABLE IF NOT EXISTS shot_plan_characters (
    shot_plan_id INTEGER NOT NULL,
    character_id INTEGER NOT NULL,
    PRIMARY KEY (shot_plan_id, character_id)
  );

  CREATE INDEX IF NOT EXISTS idx_shot_plan_characters_plan_id ON shot_plan_characters (shot_plan_id);

  CREATE TABLE IF NOT EXISTS video_repaint_jobs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    drama_id INTEGER,
    episode_id INTEGER,
    user_id INTEGER NOT NULL,
    team_id INTEGER,
    status TEXT NOT NULL DEFAULT 'uploaded',
    stage TEXT NOT NULL DEFAULT 'upload',
    source_video_path TEXT,
    source_duration REAL,
    merged_video_path TEXT,
    analysis_json TEXT,
    error_msg TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_video_repaint_jobs_user_id ON video_repaint_jobs (user_id);
  CREATE INDEX IF NOT EXISTS idx_video_repaint_jobs_team_id ON video_repaint_jobs (team_id);

  CREATE TABLE IF NOT EXISTS video_repaint_segments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    job_id INTEGER NOT NULL,
    segment_index INTEGER NOT NULL,
    start_sec REAL NOT NULL,
    end_sec REAL NOT NULL,
    duration_sec REAL NOT NULL,
    shot_ids TEXT,
    video_prompt TEXT,
    content_refs TEXT,
    video_generation_id INTEGER,
    status TEXT DEFAULT 'draft',
    error_msg TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_video_repaint_segments_job_id ON video_repaint_segments (job_id);

  CREATE TABLE IF NOT EXISTS narration_jobs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    novel_text TEXT,
    drama_id INTEGER,
    episode_id INTEGER,
    user_id INTEGER NOT NULL,
    team_id INTEGER,
    status TEXT NOT NULL DEFAULT 'draft',
    stage TEXT NOT NULL DEFAULT 'upload',
    analysis_json TEXT,
    narrator_voice TEXT,
    tts_config_id INTEGER,
    grok_channel TEXT DEFAULT 'geeknow',
    grok_model TEXT DEFAULT 'grok-video-3-pro',
    aspect_ratio TEXT DEFAULT '9:16',
    jianying_draft_path TEXT,
    error_msg TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_narration_jobs_user_id ON narration_jobs (user_id);
  CREATE INDEX IF NOT EXISTS idx_narration_jobs_team_id ON narration_jobs (team_id);

  CREATE TABLE IF NOT EXISTS narration_segments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    job_id INTEGER NOT NULL,
    segment_index INTEGER NOT NULL,
    text TEXT NOT NULL,
    tts_audio_path TEXT,
    tts_duration_sec REAL,
    video_prompt TEXT,
    content_refs TEXT,
    scene_id TEXT,
    character_ids TEXT,
    prop_ids TEXT,
    video_generation_id INTEGER,
    video_path TEXT,
    video_duration_sec REAL,
    status TEXT DEFAULT 'draft',
    error_msg TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_narration_segments_job_id ON narration_segments (job_id);

  CREATE TABLE IF NOT EXISTS tts_generations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    team_id INTEGER,
    drama_id INTEGER,
    text TEXT NOT NULL,
    voice_asset_id INTEGER,
    voice_path TEXT,
    voice_preset_id TEXT,
    voice_name TEXT,
    emotion_mode TEXT DEFAULT 'same',
    emotion_text TEXT,
    emotion_vector TEXT,
    emotion_weight REAL,
    audio_path TEXT,
    duration_sec REAL,
    status TEXT DEFAULT 'completed',
    error_msg TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_tts_generations_user_id ON tts_generations (user_id);
  CREATE INDEX IF NOT EXISTS idx_tts_generations_team_id ON tts_generations (team_id);

  CREATE TABLE IF NOT EXISTS music_generations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    team_id INTEGER,
    drama_id INTEGER,
    order_no TEXT,
    prompt TEXT NOT NULL,
    title TEXT,
    style TEXT,
    negative_tags TEXT,
    vocal_gender TEXT,
    instrumental INTEGER DEFAULT 0,
    custom_mode INTEGER DEFAULT 0,
    version TEXT,
    audio_path TEXT,
    cover_path TEXT,
    duration_sec REAL,
    clips_json TEXT,
    status TEXT DEFAULT 'pending',
    error_msg TEXT,
    provider TEXT,
    remote_task_id TEXT,
    credit_tx_id INTEGER,
    visibility TEXT DEFAULT 'public',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_music_generations_user_id ON music_generations (user_id);
  CREATE INDEX IF NOT EXISTS idx_music_generations_team_id ON music_generations (team_id);
  CREATE INDEX IF NOT EXISTS idx_music_generations_status ON music_generations (status);

  CREATE TABLE IF NOT EXISTS subtitle_removal_jobs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    user_id INTEGER NOT NULL,
    team_id INTEGER,
    status TEXT NOT NULL DEFAULT 'uploaded',
    source_video_path TEXT,
    output_video_path TEXT,
    remote_job_id TEXT,
    inpaint_mode TEXT DEFAULT 'sttn-auto',
    subtitle_areas_json TEXT,
    progress INTEGER DEFAULT 0,
    error_msg TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_subtitle_removal_jobs_user_id ON subtitle_removal_jobs (user_id);
  CREATE INDEX IF NOT EXISTS idx_subtitle_removal_jobs_team_id ON subtitle_removal_jobs (team_id);

  CREATE TABLE IF NOT EXISTS video_upscale_jobs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    user_id INTEGER NOT NULL,
    team_id INTEGER,
    video_generation_id INTEGER,
    status TEXT NOT NULL DEFAULT 'queued',
    source_video_path TEXT,
    output_video_path TEXT,
    remote_task_id TEXT,
    duration_sec REAL,
    file_size INTEGER,
    instance_type TEXT DEFAULT 'plus',
    credit_transaction_id INTEGER,
    progress INTEGER DEFAULT 0,
    error_msg TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_video_upscale_jobs_user_id ON video_upscale_jobs (user_id);
  CREATE INDEX IF NOT EXISTS idx_video_upscale_jobs_team_id ON video_upscale_jobs (team_id);
  CREATE INDEX IF NOT EXISTS idx_video_upscale_jobs_status ON video_upscale_jobs (status);

  CREATE TABLE IF NOT EXISTS subtitle_erase_jobs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    user_id INTEGER NOT NULL,
    team_id INTEGER,
    status TEXT NOT NULL DEFAULT 'queued',
    erase_mode TEXT DEFAULT 'subtitle',
    source_video_path TEXT,
    output_video_path TEXT,
    remote_task_id TEXT,
    duration_sec REAL,
    max_side INTEGER,
    file_size INTEGER,
    instance_type TEXT DEFAULT 'plus',
    credit_transaction_id INTEGER,
    progress INTEGER DEFAULT 0,
    error_msg TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_subtitle_erase_jobs_user_id ON subtitle_erase_jobs (user_id);
  CREATE INDEX IF NOT EXISTS idx_subtitle_erase_jobs_team_id ON subtitle_erase_jobs (team_id);
  CREATE INDEX IF NOT EXISTS idx_subtitle_erase_jobs_status ON subtitle_erase_jobs (status);

  CREATE TABLE IF NOT EXISTS shot_clip_plans (
    storyboard_id INTEGER NOT NULL,
    shot_plan_id INTEGER NOT NULL,
    order_in_clip INTEGER NOT NULL,
    PRIMARY KEY (storyboard_id, shot_plan_id)
  );

  CREATE INDEX IF NOT EXISTS idx_shot_clip_plans_storyboard_id ON shot_clip_plans (storyboard_id);
  CREATE INDEX IF NOT EXISTS idx_shot_clip_plans_shot_plan_id ON shot_clip_plans (shot_plan_id);
`)
ensureColumn('assets', 'source_type', 'TEXT')
ensureColumn('narration_segments', 'tts_voice', 'TEXT')
ensureColumn('narration_jobs', 'grok_channel', "TEXT DEFAULT 'geeknow'")
ensureColumn('assets', 'source_id', 'INTEGER')
ensureColumn('assets', 'created_by', 'INTEGER')
ensureColumn('activity_logs', 'credit_cost', 'INTEGER')
ensureColumn('image_generations', 'credit_transaction_id', 'INTEGER')
ensureColumn('image_generations', 'is_pinned', 'INTEGER DEFAULT 0')
ensureColumn('image_generations', 'pinned_at', 'TEXT')
ensureColumn('video_generations', 'credit_transaction_id', 'INTEGER')
ensureColumn('video_generations', 'user_id', 'INTEGER')
ensureColumn('video_generations', 'config_id', 'INTEGER')
ensureColumn('video_generations', 'upstream_estimated_cost_yuan', 'REAL')
ensureColumn('video_generations', 'upstream_actual_cost_yuan', 'REAL')
ensureColumn('video_generations', 'upstream_bill_id', 'TEXT')
ensureColumn('video_generations', 'upstream_bill_synced_at', 'TEXT')
try {
  sqlite.exec(`
    UPDATE video_generations
    SET config_id = (
      SELECT id FROM ai_service_configs
      WHERE service_type = 'video' AND provider = 'chengmeng'
      ORDER BY id ASC
      LIMIT 1
    )
    WHERE config_id IS NULL AND provider = 'chengmeng'
  `)
} catch { /* ignore backfill errors */ }
try {
  sqlite.exec(`
    UPDATE video_generations
    SET user_id = (
      SELECT user_id FROM credit_transactions
      WHERE credit_transactions.id = video_generations.credit_transaction_id
    )
    WHERE user_id IS NULL AND credit_transaction_id IS NOT NULL
  `)
} catch { /* ignore backfill errors */ }
ensureColumn('characters', 'oss_object_key', 'TEXT')
ensureColumn('scenes', 'oss_object_key', 'TEXT')

sqlite.exec(`
  CREATE TABLE IF NOT EXISTS oss_static_mappings (
    local_path TEXT PRIMARY KEY,
    object_key TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
`)

sqlite.exec(`
  CREATE TABLE IF NOT EXISTS credit_pricing (
    action TEXT PRIMARY KEY,
    label TEXT NOT NULL,
    description TEXT,
    cost INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS credit_transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    amount INTEGER NOT NULL,
    balance_after INTEGER NOT NULL,
    type TEXT NOT NULL,
    action TEXT NOT NULL,
    summary TEXT,
    drama_id INTEGER,
    episode_id INTEGER,
    resource_type TEXT,
    resource_id INTEGER,
    metadata TEXT,
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_credit_transactions_user_id ON credit_transactions(user_id);
  CREATE INDEX IF NOT EXISTS idx_credit_transactions_created_at ON credit_transactions(created_at);
  CREATE INDEX IF NOT EXISTS idx_credit_transactions_user_created ON credit_transactions(user_id, created_at);

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    display_name TEXT,
    id_card_number TEXT,
    role TEXT NOT NULL DEFAULT 'user',
    is_active INTEGER DEFAULT 1,
    last_login_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sms_codes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    phone TEXT NOT NULL,
    purpose TEXT NOT NULL DEFAULT 'register',
    code_hash TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    consumed_at TEXT,
    attempts INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_sms_codes_phone_purpose ON sms_codes(phone, purpose);
  CREATE INDEX IF NOT EXISTS idx_sms_codes_created_at ON sms_codes(created_at);

  CREATE TABLE IF NOT EXISTS activity_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    action TEXT NOT NULL,
    summary TEXT,
    resource_type TEXT,
    resource_id INTEGER,
    drama_id INTEGER,
    episode_id INTEGER,
    metadata TEXT,
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_activity_logs_user_id ON activity_logs(user_id);
  CREATE INDEX IF NOT EXISTS idx_activity_logs_created_at ON activity_logs(created_at);

  CREATE TABLE IF NOT EXISTS assistant_threads (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    episode_id INTEGER NOT NULL,
    step_key TEXT NOT NULL,
    agent_type TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE(user_id, episode_id, step_key)
  );

  CREATE TABLE IF NOT EXISTS assistant_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    thread_id INTEGER NOT NULL,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    tool_summary TEXT,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_assistant_messages_thread_id ON assistant_messages(thread_id);

  CREATE TABLE IF NOT EXISTS teams (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS team_members (
    team_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    role TEXT NOT NULL DEFAULT 'member',
    created_at TEXT NOT NULL,
    PRIMARY KEY (team_id, user_id)
  );

  CREATE INDEX IF NOT EXISTS idx_team_members_user_id ON team_members(user_id);

  CREATE TABLE IF NOT EXISTS drama_team_shares (
    drama_id INTEGER NOT NULL,
    team_id INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (drama_id, team_id)
  );

  CREATE INDEX IF NOT EXISTS idx_drama_team_shares_team_id ON drama_team_shares(team_id);

  CREATE TABLE IF NOT EXISTS payment_orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_no TEXT NOT NULL UNIQUE,
    user_id INTEGER NOT NULL,
    provider TEXT NOT NULL DEFAULT 'wechat',
    package_id TEXT,
    amount_yuan INTEGER NOT NULL,
    amount_fen INTEGER NOT NULL,
    credits INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    code_url TEXT,
    wx_prepay_id TEXT,
    wx_transaction_id TEXT,
    credit_transaction_id INTEGER,
    error_msg TEXT,
    paid_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_payment_orders_user_id ON payment_orders(user_id);
  CREATE INDEX IF NOT EXISTS idx_payment_orders_status ON payment_orders(status);

  CREATE TABLE IF NOT EXISTS canvas_boards (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    drama_id INTEGER NOT NULL UNIQUE,
    title TEXT NOT NULL,
    team_id INTEGER,
    created_by INTEGER NOT NULL,
    focus_episode_id INTEGER,
    viewport_json TEXT,
    thumbnail TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );

  CREATE INDEX IF NOT EXISTS idx_canvas_boards_team_id ON canvas_boards(team_id);
  CREATE INDEX IF NOT EXISTS idx_canvas_boards_deleted_at ON canvas_boards(deleted_at);

  CREATE TABLE IF NOT EXISTS canvas_nodes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    board_id INTEGER NOT NULL,
    node_key TEXT NOT NULL,
    kind TEXT NOT NULL,
    ref_type TEXT,
    ref_id INTEGER,
    x REAL NOT NULL DEFAULT 0,
    y REAL NOT NULL DEFAULT 0,
    w REAL NOT NULL DEFAULT 200,
    h REAL NOT NULL DEFAULT 120,
    z_index INTEGER NOT NULL DEFAULT 0,
    layout_json TEXT,
    content_json TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    UNIQUE(board_id, node_key)
  );

  CREATE INDEX IF NOT EXISTS idx_canvas_nodes_board_id ON canvas_nodes(board_id);
  CREATE INDEX IF NOT EXISTS idx_canvas_nodes_ref ON canvas_nodes(ref_type, ref_id);

  CREATE TABLE IF NOT EXISTS canvas_edges (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    board_id INTEGER NOT NULL,
    edge_key TEXT NOT NULL,
    from_node_key TEXT NOT NULL,
    to_node_key TEXT NOT NULL,
    edge_type TEXT NOT NULL DEFAULT 'link',
    layout_json TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE(board_id, edge_key)
  );

  CREATE INDEX IF NOT EXISTS idx_canvas_edges_board_id ON canvas_edges(board_id);

  CREATE TABLE IF NOT EXISTS course_enrollments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    course_id TEXT NOT NULL,
    track TEXT NOT NULL DEFAULT 'month1',
    start_date TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'active',
    note TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE UNIQUE INDEX IF NOT EXISTS idx_course_enrollments_user_course
    ON course_enrollments (user_id, course_id);
  CREATE INDEX IF NOT EXISTS idx_course_enrollments_course_id ON course_enrollments (course_id);

  CREATE TABLE IF NOT EXISTS course_task_submissions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    enrollment_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    course_id TEXT NOT NULL,
    day INTEGER NOT NULL,
    task_key TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'submitted',
    resource_type TEXT,
    resource_ids TEXT,
    note TEXT,
    meta TEXT,
    review_match TEXT,
    review_note TEXT,
    reviewed_by INTEGER,
    reviewed_at TEXT,
    submitted_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE UNIQUE INDEX IF NOT EXISTS idx_course_task_submissions_unique
    ON course_task_submissions (enrollment_id, day, task_key);
  CREATE INDEX IF NOT EXISTS idx_course_task_submissions_user_id ON course_task_submissions (user_id);
  CREATE INDEX IF NOT EXISTS idx_course_task_submissions_day ON course_task_submissions (enrollment_id, day);
`)
ensureColumn('course_enrollments', 'track', "TEXT NOT NULL DEFAULT 'month1'")
ensureColumn('course_task_submissions', 'review_match', 'TEXT')
ensureColumn('course_task_submissions', 'review_note', 'TEXT')
ensureColumn('course_task_submissions', 'reviewed_by', 'INTEGER')
ensureColumn('course_task_submissions', 'reviewed_at', 'TEXT')
/** 历史报名默认归入 1 个月班 */
try {
  sqlite.exec(`UPDATE course_enrollments SET track = 'month1' WHERE track IS NULL OR TRIM(track) = ''`)
} catch {
  /* ignore */
}

ensureColumn('canvas_boards', 'focus_episode_id', 'INTEGER')
ensureColumn('users', 'credits_balance', 'INTEGER DEFAULT 1000')
ensureColumn('users', 'access_tier', "TEXT DEFAULT 'full'")
ensureColumn('users', 'allowed_ips', 'TEXT')
ensureColumn('users', 'last_login_ip', 'TEXT')
ensureColumn('users', 'id_card_number', 'TEXT')
ensureColumn('users', 'id_card_image_path', 'TEXT')
ensureColumn('users', 'membership_expires_at', 'TEXT')
ensureColumn('users', 'signup_source', 'TEXT')
ensureColumn('users', 'auth_epoch', 'INTEGER NOT NULL DEFAULT 0')

sqlite.exec(`
  CREATE TABLE IF NOT EXISTS user_login_sessions (
    id TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    ip TEXT,
    user_agent TEXT,
    created_at TEXT NOT NULL,
    last_seen_at TEXT NOT NULL,
    revoked_at TEXT,
    revoked_by INTEGER,
    revoke_reason TEXT
  );
`)
sqlite.exec(`CREATE INDEX IF NOT EXISTS idx_user_login_sessions_user ON user_login_sessions(user_id, revoked_at, last_seen_at)`)
sqlite.prepare(`UPDATE users SET access_tier = 'full' WHERE access_tier IS NULL OR access_tier = ''`).run()
ensureColumn('teams', 'allowed_ips', 'TEXT')
ensureColumn('tts_generations', 'provider', 'TEXT')
ensureColumn('tts_generations', 'remote_task_id', 'TEXT')
ensureColumn('tts_generations', 'emotion_audio_path', 'TEXT')
ensureColumn('music_generations', 'visibility', "TEXT DEFAULT 'public'")
ensureColumn('music_generations', 'order_no', 'TEXT')
ensureColumn('music_generations', 'scene_note', 'TEXT')
ensureColumn('video_upscale_jobs', 'video_generation_id', 'INTEGER')
sqlite.exec(`CREATE INDEX IF NOT EXISTS idx_video_upscale_jobs_video_generation_id ON video_upscale_jobs (video_generation_id)`)
sqlite.prepare(`UPDATE music_generations SET visibility = 'public' WHERE visibility IS NULL OR visibility = ''`).run()
sqlite.exec(`CREATE INDEX IF NOT EXISTS idx_music_generations_visibility ON music_generations (visibility)`)
sqlite.exec(`CREATE UNIQUE INDEX IF NOT EXISTS idx_music_generations_order_no ON music_generations (order_no) WHERE order_no IS NOT NULL AND order_no != ''`)

// 历史配乐补齐订单编号
;(() => {
  const rows = sqlite.prepare(`
    SELECT id, created_at FROM music_generations
    WHERE order_no IS NULL OR order_no = ''
  `).all() as { id: number; created_at: string }[]
  if (!rows.length) return
  const upd = sqlite.prepare('UPDATE music_generations SET order_no = ? WHERE id = ?')
  for (const row of rows) {
    const d = row.created_at ? new Date(row.created_at) : new Date()
    const y = d.getFullYear()
    const mo = String(d.getMonth() + 1).padStart(2, '0')
    const day = String(d.getDate()).padStart(2, '0')
    const seq = String(Math.max(1, Math.floor(row.id))).padStart(6, '0')
    upd.run(`YG-BGM-${y}${mo}${day}-${seq}`, row.id)
  }
})()

function seedDefaultAdmin() {
  const count = sqlite.prepare('SELECT COUNT(*) as c FROM users').get() as { c: number }
  if (count.c > 0) return
  const password = process.env.ADMIN_PASSWORD || 'admin123'
  const ts = new Date().toISOString()
  sqlite.prepare(`
    INSERT INTO users (username, password_hash, display_name, role, is_active, created_at, updated_at)
    VALUES (?, ?, ?, 'admin', 1, ?, ?)
  `).run('admin', hashPassword(password), '管理员', ts, ts)
  console.log('🔐 已创建默认管理员账号 admin（初始密码由 ADMIN_PASSWORD 环境变量指定，未设置时使用内置默认值）')
  console.log('   请仅在服务端查看日志，勿将初始密码展示给终端用户')
}

seedDefaultAdmin()
sqlite.prepare('UPDATE users SET credits_balance = 1000 WHERE credits_balance IS NULL').run()

sqlite.exec(`CREATE TABLE IF NOT EXISTS app_meta (key TEXT PRIMARY KEY, value TEXT)`)

sqlite.exec(`
  CREATE TABLE IF NOT EXISTS upstream_error_maps (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    match_mode TEXT NOT NULL DEFAULT 'contains',
    match_text TEXT NOT NULL,
    error_code TEXT,
    user_message TEXT NOT NULL,
    note TEXT,
    enabled INTEGER NOT NULL DEFAULT 1,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )
`)
sqlite.exec(`CREATE INDEX IF NOT EXISTS idx_upstream_error_maps_sort ON upstream_error_maps(enabled, sort_order, id)`)
{
  const existingMaps = sqlite.prepare(
    'SELECT match_text FROM upstream_error_maps',
  ).all() as Array<{ match_text: string }>
  const existingTexts = new Set(existingMaps.map(row => String(row.match_text || '')))
  const insertMap = sqlite.prepare(`
    INSERT INTO upstream_error_maps (
      match_mode, match_text, error_code, user_message, note, enabled, sort_order, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, 1, ?, datetime('now'), datetime('now'))
  `)
  const updateSort = sqlite.prepare(`
    UPDATE upstream_error_maps SET sort_order = ?, updated_at = datetime('now')
    WHERE match_text = ? AND sort_order != ?
  `)
  for (const seed of SPARK_HUB_ERROR_MAP_SEEDS) {
    if (existingTexts.has(seed.matchText)) {
      updateSort.run(seed.sortOrder, seed.matchText, seed.sortOrder)
      continue
    }
    insertMap.run(
      seed.matchMode,
      seed.matchText,
      seed.errorCode || '',
      seed.userMessage,
      seed.note,
      seed.sortOrder,
    )
    existingTexts.add(seed.matchText)
  }
}

sqlite.exec(`
  CREATE TABLE IF NOT EXISTS portrait_cert_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    character_id INTEGER NOT NULL,
    drama_id INTEGER,
    outfit_id TEXT,
    scope TEXT NOT NULL DEFAULT 'primary',
    character_name TEXT,
    outfit_label TEXT,
    drama_title TEXT,
    image_url TEXT,
    seedance_asset_id TEXT,
    seedance_asset_group_id TEXT,
    status TEXT NOT NULL DEFAULT 'processing',
    failed_reason TEXT,
    config_id INTEGER,
    config_name TEXT,
    api_key_masked TEXT,
    created_by INTEGER,
    created_by_name TEXT,
    cancelled_by INTEGER,
    cancelled_by_name TEXT,
    created_at TEXT NOT NULL,
    activated_at TEXT,
    cancelled_at TEXT,
    cancel_reason TEXT,
    replaced_by_id INTEGER,
    metadata TEXT
  )
`)
sqlite.exec(`CREATE INDEX IF NOT EXISTS idx_portrait_cert_status ON portrait_cert_records(status)`)
sqlite.exec(`CREATE INDEX IF NOT EXISTS idx_portrait_cert_character ON portrait_cert_records(character_id, outfit_id)`)
sqlite.exec(`CREATE INDEX IF NOT EXISTS idx_portrait_cert_config ON portrait_cert_records(config_id)`)
ensureColumn('portrait_cert_records', 'provider', "TEXT NOT NULL DEFAULT 'volcengine'")

sqlite.exec(`
  CREATE TABLE IF NOT EXISTS director_desk_scenes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    instance_id TEXT NOT NULL,
    user_id INTEGER NOT NULL,
    drama_id INTEGER,
    episode_id INTEGER,
    storyboard_id INTEGER,
    state_json TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )
`)
sqlite.exec(`CREATE UNIQUE INDEX IF NOT EXISTS idx_director_desk_scenes_user_instance ON director_desk_scenes(user_id, instance_id)`)
sqlite.exec(`CREATE INDEX IF NOT EXISTS idx_director_desk_scenes_drama ON director_desk_scenes(drama_id)`)
sqlite.exec(`CREATE INDEX IF NOT EXISTS idx_director_desk_scenes_storyboard ON director_desk_scenes(storyboard_id)`)

sqlite.exec(`
  CREATE TABLE IF NOT EXISTS episode_review_submissions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    drama_id INTEGER NOT NULL,
    episode_id INTEGER NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    title TEXT,
    video_path TEXT NOT NULL,
    video_url TEXT,
    status TEXT NOT NULL DEFAULT 'pending',
    note TEXT,
    uploaded_by INTEGER,
    uploaded_by_name TEXT,
    reviewed_by INTEGER,
    reviewed_by_name TEXT,
    reviewed_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );

  CREATE TABLE IF NOT EXISTS episode_review_comments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    submission_id INTEGER NOT NULL,
    time_sec REAL NOT NULL DEFAULT 0,
    body TEXT NOT NULL,
    resolved INTEGER NOT NULL DEFAULT 0,
    author_id INTEGER,
    author_name TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );
`)
sqlite.exec(`CREATE INDEX IF NOT EXISTS idx_episode_review_submissions_episode ON episode_review_submissions(episode_id)`)
sqlite.exec(`CREATE INDEX IF NOT EXISTS idx_episode_review_submissions_drama ON episode_review_submissions(drama_id)`)
sqlite.exec(`CREATE INDEX IF NOT EXISTS idx_episode_review_comments_submission ON episode_review_comments(submission_id)`)

ensureColumn('episode_review_submissions', 'thumbnail_url', 'TEXT')
ensureColumn('episode_review_submissions', 'duration_sec', 'REAL')
ensureColumn('episode_review_submissions', 'color_mark', 'TEXT')
ensureColumn('episode_review_submissions', 'package_id', 'INTEGER')
ensureColumn('episode_review_comments', 'drawing_json', 'TEXT')
ensureColumn('episode_review_comments', 'parent_id', 'INTEGER')
ensureColumn('episode_review_comments', 'visibility', "TEXT DEFAULT 'internal'")
ensureColumn('episode_review_comments', 'tags_json', 'TEXT')

sqlite.exec(`
  CREATE TABLE IF NOT EXISTS review_project_stars (
    user_id INTEGER NOT NULL,
    drama_id INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (user_id, drama_id)
  )
`)

sqlite.exec(`
  CREATE TABLE IF NOT EXISTS episode_review_shares (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    token TEXT NOT NULL UNIQUE,
    drama_id INTEGER NOT NULL,
    episode_id INTEGER NOT NULL,
    submission_id INTEGER NOT NULL,
    permission TEXT NOT NULL DEFAULT 'comment',
    title TEXT,
    created_by INTEGER,
    created_by_name TEXT,
    expires_at TEXT,
    revoked_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )
`)
sqlite.exec(`CREATE UNIQUE INDEX IF NOT EXISTS idx_episode_review_shares_token ON episode_review_shares(token)`)
sqlite.exec(`CREATE INDEX IF NOT EXISTS idx_episode_review_shares_drama ON episode_review_shares(drama_id)`)
sqlite.exec(`CREATE INDEX IF NOT EXISTS idx_episode_review_shares_submission ON episode_review_shares(submission_id)`)

ensureColumn('episode_review_shares', 'package_id', 'INTEGER')
ensureColumn('episode_review_shares', 'password_hash', 'TEXT')
ensureColumn('episode_review_shares', 'allow_download', 'INTEGER NOT NULL DEFAULT 1')
ensureColumn('episode_review_shares', 'enable_watermark', 'INTEGER NOT NULL DEFAULT 0')
ensureColumn('episode_review_shares', 'watermark_text', 'TEXT')
ensureColumn('episode_review_shares', 'enable_autoplay', 'INTEGER NOT NULL DEFAULT 0')
ensureColumn('episode_review_shares', 'max_view_count', 'INTEGER')
ensureColumn('episode_review_shares', 'view_count', 'INTEGER NOT NULL DEFAULT 0')

sqlite.exec(`
  CREATE TABLE IF NOT EXISTS review_drama_settings (
    drama_id INTEGER PRIMARY KEY,
    color_mark TEXT,
    brand_name TEXT,
    brand_logo TEXT,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS review_status_defs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    drama_id INTEGER NOT NULL,
    key TEXT NOT NULL,
    label TEXT NOT NULL,
    color TEXT,
    sort_order INTEGER NOT NULL DEFAULT 0,
    is_builtin INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS review_comment_tags (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    drama_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    color TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS episode_review_packages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    drama_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    note TEXT,
    created_by INTEGER,
    created_by_name TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );

  CREATE TABLE IF NOT EXISTS episode_review_package_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    package_id INTEGER NOT NULL,
    submission_id INTEGER NOT NULL,
    rank INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS review_notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    drama_id INTEGER,
    episode_id INTEGER,
    submission_id INTEGER,
    type TEXT NOT NULL,
    title TEXT NOT NULL,
    body TEXT,
    path TEXT,
    read_at TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS review_activity_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    drama_id INTEGER NOT NULL,
    episode_id INTEGER,
    submission_id INTEGER,
    actor_id INTEGER,
    actor_name TEXT,
    action TEXT NOT NULL,
    detail TEXT,
    created_at TEXT NOT NULL
  );
`)
sqlite.exec(`CREATE UNIQUE INDEX IF NOT EXISTS idx_review_status_defs_drama_key ON review_status_defs(drama_id, key)`)
sqlite.exec(`CREATE INDEX IF NOT EXISTS idx_review_comment_tags_drama ON review_comment_tags(drama_id)`)
sqlite.exec(`CREATE INDEX IF NOT EXISTS idx_episode_review_packages_drama ON episode_review_packages(drama_id)`)
sqlite.exec(`CREATE INDEX IF NOT EXISTS idx_episode_review_package_items_pkg ON episode_review_package_items(package_id)`)
sqlite.exec(`CREATE INDEX IF NOT EXISTS idx_review_notifications_user ON review_notifications(user_id, created_at)`)
sqlite.exec(`CREATE INDEX IF NOT EXISTS idx_review_activity_logs_drama ON review_activity_logs(drama_id, created_at)`)

sqlite.exec(`
  CREATE TABLE IF NOT EXISTS review_drama_members (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    drama_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    role TEXT NOT NULL DEFAULT 'reviewer',
    can_upload INTEGER NOT NULL DEFAULT 1,
    can_download INTEGER NOT NULL DEFAULT 1,
    can_share INTEGER NOT NULL DEFAULT 1,
    can_delete INTEGER NOT NULL DEFAULT 0,
    can_manage_flow INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS review_flow_templates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    drama_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    is_default INTEGER NOT NULL DEFAULT 0,
    created_by INTEGER,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS review_flow_nodes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    template_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0,
    sign_mode TEXT NOT NULL DEFAULT 'or',
    target_status TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS review_flow_instances (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    drama_id INTEGER NOT NULL,
    episode_id INTEGER NOT NULL,
    submission_id INTEGER NOT NULL,
    template_id INTEGER NOT NULL,
    current_node_id INTEGER,
    status TEXT NOT NULL DEFAULT 'running',
    created_by INTEGER,
    created_by_name TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    completed_at TEXT
  );

  CREATE TABLE IF NOT EXISTS review_flow_tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    instance_id INTEGER NOT NULL,
    node_id INTEGER NOT NULL,
    drama_id INTEGER NOT NULL,
    episode_id INTEGER NOT NULL,
    submission_id INTEGER NOT NULL,
    assignee_id INTEGER NOT NULL,
    assignee_name TEXT,
    status TEXT NOT NULL DEFAULT 'pending',
    note TEXT,
    decided_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
`)
sqlite.exec(`CREATE UNIQUE INDEX IF NOT EXISTS idx_review_drama_members_uniq ON review_drama_members(drama_id, user_id)`)
sqlite.exec(`CREATE INDEX IF NOT EXISTS idx_review_flow_templates_drama ON review_flow_templates(drama_id)`)
sqlite.exec(`CREATE INDEX IF NOT EXISTS idx_review_flow_nodes_template ON review_flow_nodes(template_id)`)
sqlite.exec(`CREATE INDEX IF NOT EXISTS idx_review_flow_instances_sub ON review_flow_instances(submission_id)`)
sqlite.exec(`CREATE INDEX IF NOT EXISTS idx_review_flow_tasks_assignee ON review_flow_tasks(assignee_id, status)`)
sqlite.exec(`CREATE INDEX IF NOT EXISTS idx_review_flow_tasks_instance ON review_flow_tasks(instance_id)`)

sqlite.exec(`
  CREATE TABLE IF NOT EXISTS script_master_projects (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    author TEXT NOT NULL DEFAULT '',
    type TEXT NOT NULL DEFAULT 'script',
    remote_updated_at TEXT,
    local_synced_at TEXT,
    snapshot_relpath TEXT,
    snapshot_bytes INTEGER NOT NULL DEFAULT 0,
    episode_count INTEGER NOT NULL DEFAULT 0,
    dirty INTEGER NOT NULL DEFAULT 0,
    chat_session_id TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
`)
sqlite.exec(`CREATE INDEX IF NOT EXISTS idx_script_master_projects_synced ON script_master_projects(local_synced_at)`)

sqlite.exec(`
  CREATE TABLE IF NOT EXISTS script_master_chat_sessions (
    project_id TEXT NOT NULL,
    session_id TEXT NOT NULL,
    turn_count INTEGER NOT NULL DEFAULT 0,
    file_bytes INTEGER NOT NULL DEFAULT 0,
    last_turn_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (project_id, session_id)
  );
`)
sqlite.exec(`CREATE INDEX IF NOT EXISTS idx_sm_chat_sessions_project ON script_master_chat_sessions(project_id, last_turn_at)`)

sqlite.exec(`
  CREATE TABLE IF NOT EXISTS ip_novels (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    slug TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    author TEXT NOT NULL,
    genre TEXT NOT NULL,
    tags TEXT,
    synopsis TEXT,
    cover TEXT,
    cover_theme TEXT,
    content TEXT NOT NULL,
    word_count INTEGER NOT NULL DEFAULT 0,
    preview_ratio INTEGER NOT NULL DEFAULT 30,
    status TEXT NOT NULL DEFAULT 'published',
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );
`)
sqlite.exec(`CREATE INDEX IF NOT EXISTS idx_ip_novels_status ON ip_novels(status, sort_order)`)
sqlite.exec(`CREATE UNIQUE INDEX IF NOT EXISTS idx_ip_novels_slug ON ip_novels(slug)`)

sqlite.exec(`
  CREATE TABLE IF NOT EXISTS script_workshop_scripts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    slug TEXT NOT NULL UNIQUE,
    tier TEXT NOT NULL,
    title TEXT NOT NULL,
    cover TEXT,
    market TEXT,
    target_audience TEXT,
    theme_type TEXT,
    script_type TEXT,
    core_setting TEXT,
    tropes TEXT,
    world_view TEXT,
    core_highlights TEXT,
    character_profile TEXT,
    content TEXT,
    episode_count INTEGER NOT NULL DEFAULT 0,
    word_count INTEGER NOT NULL DEFAULT 0,
    rating_score INTEGER,
    rating_level TEXT,
    buyout INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'published',
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );
`)
sqlite.exec(`CREATE INDEX IF NOT EXISTS idx_sw_scripts_tier ON script_workshop_scripts(tier, status, sort_order)`)
sqlite.exec(`CREATE UNIQUE INDEX IF NOT EXISTS idx_sw_scripts_slug ON script_workshop_scripts(slug)`)
ensureColumn('script_workshop_scripts', 'buyout', 'INTEGER NOT NULL DEFAULT 0')

sqlite.exec(`
  CREATE TABLE IF NOT EXISTS script_workshop_orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_no TEXT NOT NULL UNIQUE,
    user_id INTEGER NOT NULL,
    script_id INTEGER NOT NULL,
    script_title TEXT NOT NULL,
    tier TEXT NOT NULL,
    price_yuan INTEGER NOT NULL,
    credits_cost INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending_rights',
    user_hint TEXT,
    admin_note TEXT,
    credit_transaction_id INTEGER,
    fulfilled_by INTEGER,
    fulfilled_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
`)
sqlite.exec(`CREATE INDEX IF NOT EXISTS idx_sw_orders_user ON script_workshop_orders(user_id, created_at)`)
sqlite.exec(`CREATE INDEX IF NOT EXISTS idx_sw_orders_status ON script_workshop_orders(status, created_at)`)
sqlite.exec(`
  CREATE TABLE IF NOT EXISTS partners (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    user_id INTEGER NOT NULL,
    drama_id INTEGER,
    site_name TEXT,
    logo_url TEXT,
    public_base_url TEXT,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
`)
sqlite.exec(`CREATE UNIQUE INDEX IF NOT EXISTS idx_partners_code ON partners(code)`)
sqlite.exec(`CREATE UNIQUE INDEX IF NOT EXISTS idx_partners_user_id ON partners(user_id)`)

sqlite.exec(`
  CREATE TABLE IF NOT EXISTS partner_api_tokens (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    partner_id INTEGER NOT NULL,
    name TEXT NOT NULL DEFAULT 'default',
    token_prefix TEXT NOT NULL,
    token_hash TEXT NOT NULL UNIQUE,
    last_used_at TEXT,
    revoked_at TEXT,
    created_at TEXT NOT NULL
  );
`)
sqlite.exec(`CREATE INDEX IF NOT EXISTS idx_partner_api_tokens_partner ON partner_api_tokens(partner_id, revoked_at)`)

sqlite.exec(`
  CREATE TABLE IF NOT EXISTS agent_api_tokens (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    name TEXT NOT NULL DEFAULT 'default',
    token_prefix TEXT NOT NULL,
    token_hash TEXT NOT NULL UNIQUE,
    last_used_at TEXT,
    revoked_at TEXT,
    created_at TEXT NOT NULL
  );
`)
sqlite.exec(`CREATE INDEX IF NOT EXISTS idx_agent_api_tokens_user ON agent_api_tokens(user_id, revoked_at)`)

sqlite.exec(`
  CREATE TABLE IF NOT EXISTS agent_project_bindings (
    user_id INTEGER PRIMARY KEY,
    drama_id INTEGER NOT NULL,
    project_uuid TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
`)

sqlite.exec(`
  CREATE TABLE IF NOT EXISTS agent_sessions (
    id TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    drama_id INTEGER NOT NULL,
    project_uuid TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
`)
sqlite.exec(`CREATE INDEX IF NOT EXISTS idx_agent_sessions_user ON agent_sessions(user_id, updated_at)`)

sqlite.exec(`
  CREATE TABLE IF NOT EXISTS agent_session_messages (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    seq INTEGER NOT NULL,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    meta TEXT,
    created_at TEXT NOT NULL
  );
`)
sqlite.exec(`CREATE INDEX IF NOT EXISTS idx_agent_session_messages_session ON agent_session_messages(session_id, seq)`)

sqlite.exec(`
  CREATE TABLE IF NOT EXISTS oauth_clients (
    client_id TEXT PRIMARY KEY,
    client_name TEXT,
    redirect_uris TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
`)

sqlite.exec(`
  CREATE TABLE IF NOT EXISTS oauth_auth_codes (
    code TEXT PRIMARY KEY,
    client_id TEXT NOT NULL,
    user_id INTEGER NOT NULL,
    redirect_uri TEXT NOT NULL,
    code_challenge TEXT NOT NULL,
    code_challenge_method TEXT NOT NULL DEFAULT 'S256',
    scope TEXT,
    expires_at TEXT NOT NULL,
    used_at TEXT,
    created_at TEXT NOT NULL
  );
`)

sqlite.exec(`
  CREATE TABLE IF NOT EXISTS oauth_tokens (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    token_hash TEXT NOT NULL UNIQUE,
    token_prefix TEXT NOT NULL,
    kind TEXT NOT NULL,
    user_id INTEGER NOT NULL,
    client_id TEXT NOT NULL,
    scope TEXT,
    expires_at TEXT NOT NULL,
    revoked_at TEXT,
    created_at TEXT NOT NULL
  );
`)
sqlite.exec(`CREATE INDEX IF NOT EXISTS idx_oauth_tokens_hash ON oauth_tokens(token_hash, kind, revoked_at)`)

sqlite.exec(`
  CREATE TABLE IF NOT EXISTS credit_batches (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    amount_original INTEGER NOT NULL,
    amount_remaining INTEGER NOT NULL,
    source TEXT NOT NULL,
    expires_at TEXT,
    grant_transaction_id INTEGER,
    metadata TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
`)
sqlite.exec(`CREATE INDEX IF NOT EXISTS idx_credit_batches_user_remain ON credit_batches(user_id, amount_remaining, expires_at)`)
sqlite.exec(`CREATE INDEX IF NOT EXISTS idx_credit_batches_expire ON credit_batches(expires_at, amount_remaining)`)
sqlite.exec(`CREATE INDEX IF NOT EXISTS idx_credit_transactions_user_created ON credit_transactions(user_id, created_at)`)
sqlite.exec(`CREATE INDEX IF NOT EXISTS idx_credit_transactions_action_created ON credit_transactions(action, created_at)`)

sqlite.exec(`
  CREATE TABLE IF NOT EXISTS partner_jobs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    partner_id INTEGER NOT NULL,
    partner_user_id TEXT NOT NULL,
    idempotency_key TEXT,
    resource_type TEXT NOT NULL DEFAULT 'video',
    resource_id INTEGER NOT NULL,
    request_meta TEXT,
    created_at TEXT NOT NULL
  );
`)
sqlite.exec(`CREATE UNIQUE INDEX IF NOT EXISTS idx_partner_jobs_idem ON partner_jobs(partner_id, idempotency_key) WHERE idempotency_key IS NOT NULL AND idempotency_key != ''`)
sqlite.exec(`CREATE INDEX IF NOT EXISTS idx_partner_jobs_resource ON partner_jobs(partner_id, resource_type, resource_id)`)

sqlite.exec(`CREATE INDEX IF NOT EXISTS idx_video_generations_ledger_list ON video_generations (deleted_at, provider, created_at, id)`)
sqlite.exec(`CREATE INDEX IF NOT EXISTS idx_video_generations_user_id ON video_generations (user_id, deleted_at)`)
sqlite.exec(`CREATE INDEX IF NOT EXISTS idx_video_generations_drama_id ON video_generations (drama_id, deleted_at)`)
sqlite.exec(`CREATE INDEX IF NOT EXISTS idx_storyboards_episode_id ON storyboards (episode_id)`)
sqlite.exec(`CREATE INDEX IF NOT EXISTS idx_image_generations_ledger_list ON image_generations (is_pinned, created_at, id)`)
sqlite.exec(`CREATE INDEX IF NOT EXISTS idx_image_generations_drama_id ON image_generations (drama_id, created_at)`)
sqlite.exec(`CREATE INDEX IF NOT EXISTS idx_image_generations_credit_tx ON image_generations (credit_transaction_id)`)
sqlite.exec(`
  CREATE TABLE IF NOT EXISTS asset_image_owners (
    path TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    created_at TEXT NOT NULL
  )
`)

function seedIpNovels() {
  const insert = sqlite.prepare(`
    INSERT OR IGNORE INTO ip_novels (
      slug, title, author, genre, tags, synopsis, cover, cover_theme, content,
      word_count, preview_ratio, status, sort_order, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'published', ?, ?, ?)
  `)
  const update = sqlite.prepare(`
    UPDATE ip_novels SET
      title = ?, author = ?, genre = ?, tags = ?, synopsis = ?, cover_theme = ?,
      content = ?, word_count = ?, preview_ratio = ?, sort_order = ?, updated_at = ?
    WHERE slug = ? AND deleted_at IS NULL
  `)
  const ts = new Date().toISOString()
  const tx = sqlite.transaction(() => {
    for (const novel of IP_NOVEL_SEEDS) {
      const tags = JSON.stringify(novel.tags)
      const theme = JSON.stringify(novel.coverTheme)
      const words = countNovelWords(novel.content)
      insert.run(
        novel.slug,
        novel.title,
        novel.author,
        novel.genre,
        tags,
        novel.synopsis,
        '',
        theme,
        novel.content,
        words,
        novel.previewRatio,
        novel.sortOrder,
        ts,
        ts,
      )
      update.run(
        novel.title,
        novel.author,
        novel.genre,
        tags,
        novel.synopsis,
        theme,
        novel.content,
        words,
        novel.previewRatio,
        novel.sortOrder,
        ts,
        novel.slug,
      )
    }
  })
  tx()
}

sqlite.exec(`
  CREATE TABLE IF NOT EXISTS wedding_film_orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    template_id TEXT NOT NULL,
    groom_name TEXT NOT NULL,
    bride_name TEXT NOT NULL,
    groom_photo TEXT NOT NULL,
    bride_photo TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'queued',
    credit_action TEXT NOT NULL,
    credit_cost INTEGER NOT NULL DEFAULT 0,
    credit_transaction_id INTEGER,
    output_path TEXT,
    error_msg TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    completed_at TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_wedding_film_orders_user ON wedding_film_orders(user_id, id);
  CREATE TABLE IF NOT EXISTS wedding_film_shots (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL,
    shot_index INTEGER NOT NULL,
    era TEXT NOT NULL,
    title TEXT NOT NULL,
    narration TEXT NOT NULL,
    image_prompt TEXT NOT NULL,
    video_prompt TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    image_generation_id INTEGER,
    video_generation_id INTEGER,
    still_path TEXT,
    video_path TEXT,
    error_msg TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_wedding_film_shots_order ON wedding_film_shots(order_id, shot_index);

  CREATE TABLE IF NOT EXISTS distribution_profiles (
    user_id INTEGER PRIMARY KEY,
    entity_type TEXT NOT NULL DEFAULT 'personal',
    contact_name TEXT,
    phone TEXT,
    wechat TEXT,
    email TEXT,
    company_name TEXT,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS distribution_titles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    source_ip TEXT,
    title TEXT NOT NULL DEFAULT '',
    audience TEXT,
    categories_json TEXT NOT NULL DEFAULT '[]',
    creation_type TEXT,
    directors_json TEXT NOT NULL DEFAULT '[]',
    characters_json TEXT NOT NULL DEFAULT '[]',
    total_episodes INTEGER NOT NULL DEFAULT 1,
    paywall_episode INTEGER NOT NULL DEFAULT 0,
    serial_status TEXT,
    channel_scope TEXT,
    aspect_ratio TEXT,
    synopsis TEXT,
    platforms_json TEXT NOT NULL DEFAULT '[]',
    covers_json TEXT NOT NULL DEFAULT '{}',
    proofs_json TEXT NOT NULL DEFAULT '{}',
    note TEXT,
    status TEXT NOT NULL DEFAULT 'draft',
    reject_reason TEXT,
    platform_status_json TEXT NOT NULL DEFAULT '{}',
    terms_accepted_at TEXT,
    submitted_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_distribution_titles_user ON distribution_titles(user_id, id);

  CREATE TABLE IF NOT EXISTS distribution_episodes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title_id INTEGER NOT NULL,
    episode_number INTEGER NOT NULL,
    name TEXT,
    duration_sec INTEGER NOT NULL DEFAULT 0,
    video_path TEXT,
    status TEXT NOT NULL DEFAULT 'uploaded',
    safety_status TEXT NOT NULL DEFAULT 'pending',
    copyright_status TEXT NOT NULL DEFAULT 'pending',
    reject_reason TEXT,
    highlight INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE UNIQUE INDEX IF NOT EXISTS idx_distribution_episodes_title_no
    ON distribution_episodes(title_id, episode_number);

  CREATE TABLE IF NOT EXISTS distribution_revenues (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    title_id INTEGER NOT NULL,
    title_name TEXT NOT NULL,
    platform_id TEXT NOT NULL,
    platform_name TEXT NOT NULL,
    month TEXT NOT NULL,
    gross_cents INTEGER NOT NULL,
    creator_cents INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'confirmed',
    note TEXT,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_distribution_revenues_user ON distribution_revenues(user_id, month);

  CREATE TABLE IF NOT EXISTS distribution_payout_accounts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    bank_name TEXT NOT NULL,
    account_name TEXT NOT NULL,
    account_no TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS distribution_withdrawals (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    account_id INTEGER NOT NULL,
    amount_cents INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    reject_reason TEXT,
    requested_at TEXT NOT NULL,
    processed_at TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_distribution_withdrawals_user ON distribution_withdrawals(user_id, id);

  CREATE TABLE IF NOT EXISTS distribution_team_members (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_user_id INTEGER NOT NULL,
    member_user_id INTEGER NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE UNIQUE INDEX IF NOT EXISTS idx_distribution_team_pair
    ON distribution_team_members(owner_user_id, member_user_id);

  CREATE TABLE IF NOT EXISTS distribution_channel_accounts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    platform TEXT NOT NULL,
    account_name TEXT NOT NULL,
    account_uid TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_distribution_channel_accounts_user
    ON distribution_channel_accounts(user_id, id);

  CREATE TABLE IF NOT EXISTS distribution_activities (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    summary TEXT NOT NULL DEFAULT '',
    starts_on TEXT,
    ends_on TEXT,
    status TEXT NOT NULL DEFAULT 'open',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS distribution_activity_signups (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    activity_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    title_id INTEGER,
    note TEXT,
    status TEXT NOT NULL DEFAULT 'submitted',
    created_at TEXT NOT NULL
  );
  CREATE UNIQUE INDEX IF NOT EXISTS idx_distribution_activity_signup
    ON distribution_activity_signups(activity_id, user_id);

  CREATE TABLE IF NOT EXISTS distribution_ip_applies (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    book_name TEXT NOT NULL,
    source TEXT NOT NULL,
    note TEXT,
    status TEXT NOT NULL DEFAULT 'submitted',
    review_note TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_distribution_ip_applies_user ON distribution_ip_applies(user_id, id);

  CREATE TABLE IF NOT EXISTS distribution_ip_catalog (
    ip_id TEXT PRIMARY KEY,
    ip_book_id TEXT NOT NULL DEFAULT '',
    ip_name TEXT NOT NULL,
    author_name TEXT NOT NULL DEFAULT '',
    book_desc TEXT NOT NULL DEFAULT '',
    book_score TEXT NOT NULL DEFAULT '',
    category_list TEXT NOT NULL DEFAULT '',
    creation_status INTEGER NOT NULL DEFAULT 0,
    gender INTEGER NOT NULL DEFAULT 2,
    ip_source INTEGER NOT NULL DEFAULT 0,
    ip_tier_level INTEGER NOT NULL DEFAULT 0,
    word_num INTEGER NOT NULL DEFAULT 0,
    read_count INTEGER NOT NULL DEFAULT 0,
    selected_count INTEGER NOT NULL DEFAULT 0,
    shelved_count INTEGER NOT NULL DEFAULT 0,
    young_rate REAL NOT NULL DEFAULT 0,
    middle_rate REAL NOT NULL DEFAULT 0,
    old_rate REAL NOT NULL DEFAULT 0,
    novel_source TEXT NOT NULL DEFAULT '',
    thumb_url TEXT NOT NULL DEFAULT '',
    cover_oss_key TEXT NOT NULL DEFAULT '',
    chapters_json TEXT NOT NULL DEFAULT '[]',
    first_online_month TEXT NOT NULL DEFAULT '',
    sort_index INTEGER NOT NULL DEFAULT 0,
    synced_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_distribution_ip_catalog_sort ON distribution_ip_catalog(sort_index);
  CREATE INDEX IF NOT EXISTS idx_distribution_ip_catalog_name ON distribution_ip_catalog(ip_name);

  CREATE TABLE IF NOT EXISTS distribution_ip_catalog_meta (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS distribution_ip_chapters (
    ip_id TEXT NOT NULL,
    chapter_id TEXT NOT NULL,
    title TEXT NOT NULL DEFAULT '',
    content TEXT NOT NULL DEFAULT '',
    PRIMARY KEY (ip_id, chapter_id)
  );

  CREATE TABLE IF NOT EXISTS distribution_collects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    language TEXT NOT NULL DEFAULT '',
    episodes INTEGER NOT NULL DEFAULT 1,
    link TEXT,
    note TEXT,
    status TEXT NOT NULL DEFAULT 'submitted',
    review_note TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_distribution_collects_user ON distribution_collects(user_id, id);

  CREATE TABLE IF NOT EXISTS distribution_play_stats (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    title_id INTEGER NOT NULL,
    platform_id TEXT NOT NULL,
    stat_date TEXT NOT NULL,
    play_count INTEGER NOT NULL DEFAULT 0,
    revenue_cents INTEGER NOT NULL DEFAULT 0,
    note TEXT,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_distribution_play_stats_user
    ON distribution_play_stats(user_id, platform_id, stat_date);

  CREATE TABLE IF NOT EXISTS order_producers (
    user_id INTEGER PRIMARY KEY,
    team_name TEXT NOT NULL DEFAULT '',
    contact_name TEXT,
    phone TEXT,
    wechat TEXT,
    team_size INTEGER NOT NULL DEFAULT 1,
    intro TEXT,
    specialties_json TEXT NOT NULL DEFAULT '[]',
    portfolio_json TEXT NOT NULL DEFAULT '[]',
    trial_json TEXT NOT NULL DEFAULT '[]',
    status TEXT NOT NULL DEFAULT 'draft',
    level TEXT,
    review_note TEXT,
    applied_at TEXT,
    rated_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS order_projects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    subtitle TEXT,
    category TEXT NOT NULL,
    tags_json TEXT NOT NULL DEFAULT '[]',
    synopsis TEXT,
    script_source TEXT,
    attachments_json TEXT NOT NULL DEFAULT '[]',
    total_episodes INTEGER NOT NULL DEFAULT 1,
    episode_seconds INTEGER NOT NULL DEFAULT 60,
    aspect_ratio TEXT NOT NULL DEFAULT '9:16',
    cycle_days INTEGER NOT NULL DEFAULT 30,
    mode TEXT NOT NULL,
    price_unit TEXT,
    unit_price_cents INTEGER NOT NULL DEFAULT 0,
    total_price_cents INTEGER NOT NULL DEFAULT 0,
    share_basis TEXT,
    share_bps INTEGER NOT NULL DEFAULT 0,
    min_level TEXT NOT NULL DEFAULT 'C',
    max_applicants INTEGER NOT NULL DEFAULT 20,
    trial_requirements TEXT,
    apply_deadline TEXT,
    urgent INTEGER NOT NULL DEFAULT 0,
    featured INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'draft',
    awarded_user_id INTEGER,
    awarded_at TEXT,
    due_at TEXT,
    completed_at TEXT,
    created_by INTEGER NOT NULL,
    published_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_order_projects_status ON order_projects(status, id);

  CREATE TABLE IF NOT EXISTS order_applications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'applied',
    pitch TEXT,
    trial_json TEXT NOT NULL DEFAULT '[]',
    trial_note TEXT,
    score INTEGER,
    review_note TEXT,
    submitted_at TEXT,
    reviewed_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE UNIQUE INDEX IF NOT EXISTS idx_order_applications_project_user
    ON order_applications(project_id, user_id);
  CREATE INDEX IF NOT EXISTS idx_order_applications_user ON order_applications(user_id, id);

  CREATE TABLE IF NOT EXISTS order_deliveries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    episode_number INTEGER NOT NULL,
    video_path TEXT NOT NULL,
    duration_sec INTEGER NOT NULL DEFAULT 0,
    note TEXT,
    status TEXT NOT NULL DEFAULT 'submitted',
    reject_reason TEXT,
    revision INTEGER NOT NULL DEFAULT 1,
    submitted_at TEXT NOT NULL,
    reviewed_at TEXT
  );
  CREATE UNIQUE INDEX IF NOT EXISTS idx_order_deliveries_project_no
    ON order_deliveries(project_id, episode_number);

  CREATE TABLE IF NOT EXISTS order_settlements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    kind TEXT NOT NULL,
    episode_number INTEGER,
    month TEXT,
    base_cents INTEGER NOT NULL DEFAULT 0,
    amount_cents INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'confirmed',
    note TEXT,
    created_by INTEGER,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_order_settlements_user ON order_settlements(user_id, id);
  CREATE INDEX IF NOT EXISTS idx_order_settlements_project ON order_settlements(project_id, id);
`)

ensureColumn('wedding_film_orders', 'music_mode', "TEXT NOT NULL DEFAULT 'none'")
ensureColumn('wedding_film_orders', 'music_track', 'TEXT')
ensureColumn('wedding_film_orders', 'music_disclaimer_at', 'TEXT')
ensureColumn('wedding_film_orders', 'music_note', 'TEXT')
ensureColumn('wedding_film_orders', 'quality', "TEXT NOT NULL DEFAULT 'standard'")
ensureColumn('wedding_film_orders', 'order_mode', "TEXT NOT NULL DEFAULT 'skill'")
ensureColumn('wedding_film_orders', 'story_text', 'TEXT')
ensureColumn('wedding_film_orders', 'price_yuan', 'INTEGER NOT NULL DEFAULT 0')
ensureColumn('wedding_film_orders', 'package_span', "TEXT NOT NULL DEFAULT 'full'")
ensureColumn('wedding_film_orders', 'coupon_id', 'INTEGER')
ensureColumn('wedding_film_orders', 'creator_work_id', 'INTEGER')
ensureColumn('wedding_film_orders', 'list_price_yuan', 'INTEGER NOT NULL DEFAULT 0')

sqlite.exec(`
  CREATE TABLE IF NOT EXISTS experience_coupons (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL UNIQUE,
    product TEXT NOT NULL DEFAULT 'both',
    yuan_off INTEGER NOT NULL DEFAULT 49,
    max_uses INTEGER NOT NULL DEFAULT 1,
    used_count INTEGER NOT NULL DEFAULT 0,
    user_id INTEGER,
    note TEXT,
    expires_at TEXT,
    revoked_at TEXT,
    created_by INTEGER,
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS creator_profiles (
    user_id INTEGER PRIMARY KEY,
    status TEXT NOT NULL DEFAULT 'active',
    real_name TEXT NOT NULL,
    id_number TEXT NOT NULL,
    phone TEXT NOT NULL,
    wechat TEXT,
    payout_account TEXT NOT NULL,
    payout_name TEXT NOT NULL,
    bio TEXT,
    agreement_version TEXT NOT NULL,
    agreement_accepted_at TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS creator_works (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    video_path TEXT NOT NULL,
    public_url TEXT,
    duration_sec INTEGER NOT NULL DEFAULT 30,
    source_kind TEXT NOT NULL,
    source_id INTEGER,
    status TEXT NOT NULL DEFAULT 'pending',
    reject_reason TEXT,
    listed_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_creator_works_user ON creator_works(user_id, id);
  CREATE TABLE IF NOT EXISTS creator_revenues (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    creator_user_id INTEGER NOT NULL,
    work_id INTEGER NOT NULL,
    buyer_user_id INTEGER NOT NULL,
    order_kind TEXT NOT NULL,
    order_id TEXT NOT NULL,
    order_yuan INTEGER NOT NULL DEFAULT 0,
    share_yuan INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'accrued',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_creator_revenues_user ON creator_revenues(creator_user_id, id);
  CREATE TABLE IF NOT EXISTS agent_accounts (
    user_id INTEGER PRIMARY KEY,
    tier_id TEXT NOT NULL,
    deposit_yuan INTEGER NOT NULL,
    pay_percent INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
`)

sqlite.exec(`
  CREATE TABLE IF NOT EXISTS drama_ranking_ingest_keys (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    token_prefix TEXT NOT NULL,
    token_hash TEXT NOT NULL,
    created_by INTEGER,
    last_used_at TEXT,
    revoked_at TEXT,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_drama_ranking_ingest_keys_hash ON drama_ranking_ingest_keys(token_hash);
  CREATE TABLE IF NOT EXISTS drama_ranking_snapshots (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ranking_date TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL DEFAULT '红果短剧榜单总表',
    html_path TEXT NOT NULL,
    payload_json TEXT NOT NULL DEFAULT '{}',
    source_filename TEXT,
    byte_size INTEGER NOT NULL DEFAULT 0,
    board_count INTEGER NOT NULL DEFAULT 0,
    item_count INTEGER NOT NULL DEFAULT 0,
    uploaded_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_drama_ranking_snapshots_date ON drama_ranking_snapshots(ranking_date);

  CREATE TABLE IF NOT EXISTS drama_catalog (
    series_id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    series_base_title TEXT,
    season_no INTEGER,
    content_type TEXT,
    genre TEXT,
    tags TEXT,
    characters TEXT,
    synopsis TEXT,
    episodes INTEGER,
    episodes_total INTEGER,
    series_status TEXT,
    record_no TEXT,
    filer TEXT,
    series_group_id TEXT,
    online_date TEXT,
    rating TEXT,
    rating_count INTEGER,
    favorites INTEGER,
    likes INTEGER,
    latest_rank INTEGER,
    latest_heat INTEGER,
    boards_on TEXT,
    board_count INTEGER,
    is_new INTEGER NOT NULL DEFAULT 0,
    first_seen TEXT,
    days_on_board INTEGER NOT NULL DEFAULT 0,
    detail_url TEXT,
    source TEXT,
    snapshot_date TEXT,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_drama_catalog_title ON drama_catalog(title);
  CREATE INDEX IF NOT EXISTS idx_drama_catalog_type ON drama_catalog(content_type);
  CREATE INDEX IF NOT EXISTS idx_drama_catalog_online ON drama_catalog(online_date);
  CREATE INDEX IF NOT EXISTS idx_drama_catalog_heat ON drama_catalog(latest_heat);
  CREATE INDEX IF NOT EXISTS idx_drama_catalog_group ON drama_catalog(series_group_id);

  CREATE TABLE IF NOT EXISTS drama_rank_facts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT NOT NULL,
    board_key TEXT NOT NULL,
    board_name TEXT,
    content_type TEXT,
    rank INTEGER,
    series_id TEXT NOT NULL,
    heat INTEGER,
    score TEXT,
    favorites INTEGER,
    likes INTEGER,
    expectation INTEGER,
    booking_count INTEGER,
    is_new INTEGER NOT NULL DEFAULT 0,
    online_eta TEXT,
    rank_delta INTEGER,
    heat_delta INTEGER,
    days_on_board INTEGER,
    source_updated_date TEXT,
    UNIQUE(date, board_key, series_id)
  );
  CREATE INDEX IF NOT EXISTS idx_drama_rank_facts_date_board ON drama_rank_facts(date, board_key, rank);
  CREATE INDEX IF NOT EXISTS idx_drama_rank_facts_series ON drama_rank_facts(series_id, date);
`)

sqlite.exec(`
  CREATE TABLE IF NOT EXISTS home_campaigns (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    status_label TEXT NOT NULL DEFAULT '进行中',
    poster_kicker TEXT NOT NULL DEFAULT '',
    poster_amount TEXT NOT NULL DEFAULT '',
    poster_unit TEXT NOT NULL DEFAULT '元',
    summary TEXT NOT NULL DEFAULT '',
    period_label TEXT NOT NULL DEFAULT '',
    seats_json TEXT NOT NULL DEFAULT '[]',
    rules_json TEXT NOT NULL DEFAULT '[]',
    published INTEGER NOT NULL DEFAULT 0,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
`)

seedHomeCampaigns()
seedIpNovels()
// 剧本工场样本：默认不写生产库。仅当显式 SEED_SCRIPT_WORKSHOP=1 时灌入（INSERT OR IGNORE，不 UPDATE）。
seedScriptWorkshopScripts()

function seedScriptWorkshopScripts() {
  if (String(process.env.SEED_SCRIPT_WORKSHOP || '').trim() !== '1') return
  const seedPath = path.resolve(__dirname, '../data/script-workshop-seed.json')
  if (!fs.existsSync(seedPath)) return
  let seeds: any[] = []
  try {
    seeds = JSON.parse(fs.readFileSync(seedPath, 'utf8'))
  } catch {
    return
  }
  if (!Array.isArray(seeds) || !seeds.length) return

  const insert = sqlite.prepare(`
    INSERT OR IGNORE INTO script_workshop_scripts (
      slug, tier, title, cover, market, target_audience, theme_type, script_type,
      core_setting, tropes, world_view, core_highlights, character_profile, content,
      episode_count, word_count, rating_score, rating_level, buyout, status, sort_order, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'published', ?, ?, ?)
  `)
  const ts = new Date().toISOString()
  const tx = sqlite.transaction(() => {
    for (const item of seeds) {
      const slug = String(item.slug || '').trim()
      if (!slug) continue
      const tropesRaw = item.tropes
      const tropesArr = Array.isArray(tropesRaw)
        ? tropesRaw
        : String(tropesRaw || '')
            .split(/[、,，]/)
            .map((s: string) => s.trim())
            .filter(Boolean)
      const tropes = JSON.stringify(tropesArr)
      const profiles = JSON.stringify(item.characterProfile ?? [])
      const content = JSON.stringify(item.content ?? [])
      insert.run(
        slug,
        item.tier,
        item.title,
        item.cover || '',
        item.market || '',
        item.targetAudience || '',
        item.themeType || '',
        item.scriptType || '',
        item.coreSetting || '',
        tropes,
        item.worldView || '',
        item.coreHighlights || '',
        profiles,
        content,
        Number(item.episodeCount) || 0,
        Number(item.wordCount) || 0,
        item.ratingScore ?? null,
        item.ratingLevel || '',
        item.buyout ? 1 : 0,
        Number(item.sortOrder) || 0,
        ts,
        ts,
      )
    }
  })
  tx()
}

function seedHomeCampaigns() {
  const PACK = '2026-12-four'
  if (getAppMeta('home_campaigns_pack') === PACK) return
  const now = new Date().toISOString()
  const items = [
    {
      title: '12月导演席',
      status: '进行中',
      kicker: '现金',
      amount: '2万',
      unit: '元',
      summary: '这个月交一部在影光工场做完的短剧。过审的那一部给 2 万，只要 1 部。',
      period: '12月1日—12月29日',
      seats: [
        { name: '导演席', quota: '1 部', amount: '20,000 元', when: '整部过审' },
      ],
      rules: [
        '12月1日开始收片，29日截止。',
        '交一部在站里做完的短剧。每个镜头都要对得上你这个账号里的生成记录，对不上的不看。',
        '只丢一个成片、站里没有工程的，不收。',
        '过审 2 万，只要 1 部。没有过审，这个位置空着，不顺延，剩下的钱也不分。',
        '和「入选剧目」算在同一个月里，两档加起来最多 4 万。同一部剧不能两头拿。一个身份证、一个收款账户只结一次。',
        '注册、拉人、多开小号、刷赞、报播放量，都不发钱。',
        '名单先挂 7 天，这 7 天里可以撤。之后 15 天内打款。',
        '页面上没有领取。做完把项目名发给运营。',
      ],
    },
    {
      title: '入选剧目',
      status: '进行中',
      kicker: '单部',
      amount: '5千',
      unit: '元',
      summary: '拍满 3 集，每集至少 60 秒。过审一部 5,000，最多收 4 部。',
      period: '12月1日—12月29日',
      seats: [
        { name: '入选', quota: '最多 4 部', amount: '5,000 元 / 部', when: '3 集都过审' },
      ],
      rules: [
        '至少 3 集，每集不少于 60 秒。集数不够的不收。',
        '过审一部 5,000，这一档最多 4 部。',
        '镜头要对上站内工程。对不上，或者只有成片、没有工程的，不收。',
        '跟「12月导演席」共用这个月 4 万上限。同一部剧拿了导演席，就不能再拿这一档。',
        '没评上的空着。不满 4 部，也不把剩下的钱分掉。',
        '一个身份证、一个收款账户只结一次。',
        '做完把项目名发给运营，页面上不能自己领。',
      ],
    },
    {
      title: '过审补算力',
      status: '进行中',
      kicker: '站内使用',
      amount: '算力',
      unit: '',
      summary: '导演席或入选剧目过审之后，再补一笔站内算力，接着把这部剧做完。',
      period: '12月1日—12月29日',
      seats: [
        { name: '算力', quota: '只跟过审的项目', amount: '站内使用', when: '过审后到账' },
      ],
      rules: [
        '没进导演席、也没进选剧目的，没有这笔。',
        '算力记在这个项目上，用来继续在站里做片。',
        '不折现金，不能提现，不能转到别的账号，也不会提前发。',
      ],
    },
    {
      title: '结果公示',
      status: '截稿后',
      kicker: '先挂名单',
      amount: '7',
      unit: '天',
      summary: '12月29日截稿。过审名单挂 7 天，有问题这 7 天里说。挂完再打款。',
      period: '截稿后 7 天',
      seats: [
        { name: '公示', quota: '过审名单', amount: '不另发现金', when: '挂满 7 天后打款' },
      ],
      rules: [
        '12月29日截稿，过审名单随后挂出。',
        '名单挂 7 天。这 7 天里可以提出异议，也可以撤下。',
        '7 天过完，15 天内打到登记的账户。',
        '挂名单不另外发钱。钱只在导演席和入选剧目里。',
      ],
    },
  ]
  const update = sqlite.prepare(`
    UPDATE home_campaigns SET
      title = ?, status_label = ?, poster_kicker = ?, poster_amount = ?, poster_unit = ?,
      summary = ?, period_label = ?, seats_json = ?, rules_json = ?, published = 1,
      sort_order = ?, updated_at = ?
    WHERE id = ?
  `)
  const insert = sqlite.prepare(`
    INSERT INTO home_campaigns (
      title, status_label, poster_kicker, poster_amount, poster_unit,
      summary, period_label, seats_json, rules_json, published, sort_order,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
  `)
  const tx = sqlite.transaction(() => {
    const rows = sqlite.prepare('SELECT id FROM home_campaigns ORDER BY id ASC').all() as { id: number }[]
    items.forEach((item, index) => {
      const seats = JSON.stringify(item.seats)
      const rules = JSON.stringify(item.rules)
      const existing = rows[index]
      if (existing) {
        update.run(
          item.title, item.status, item.kicker, item.amount, item.unit,
          item.summary, item.period, seats, rules, index, now, existing.id,
        )
      } else {
        insert.run(
          item.title, item.status, item.kicker, item.amount, item.unit,
          item.summary, item.period, seats, rules, index, now, now,
        )
      }
    })
    setAppMeta('home_campaigns_pack', PACK)
  })
  tx()
}

export function getAppMeta(key: string): string | null {
  const row = sqlite.prepare('SELECT value FROM app_meta WHERE key = ?').get(key) as { value: string } | undefined
  return row?.value ?? null
}

export function setAppMeta(key: string, value: string) {
  sqlite.prepare('INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)').run(key, value)
}

export const db = drizzle(sqlite, { schema })
export { schema, sqlite }
export type DB = typeof db
