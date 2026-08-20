-- Fantasy VM Database Schema
-- SQLite 3 — single file, zero configuration
-- Migration version: 1.0.0

-- ═══════════════════════════════════════════════════════════════
-- USERS & AUTHENTICATION
-- ═══════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    name TEXT NOT NULL,
    avatar_url TEXT,
    
    -- Billing tier: free | pro | team | enterprise
    tier TEXT NOT NULL DEFAULT 'free',
    subscription_id TEXT,
    subscribed_at TEXT,
    
    -- Team/organization
    organization_id INTEGER,
    
    -- Status
    is_active INTEGER NOT NULL DEFAULT 1,
    email_verified INTEGER NOT NULL DEFAULT 0,
    
    -- Timestamps
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    last_login TEXT
);

CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_tier ON users(tier);
CREATE INDEX idx_users_org ON users(organization_id);

-- API Keys (hashed, multiple per user)
CREATE TABLE IF NOT EXISTS api_keys (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    key_hash TEXT NOT NULL UNIQUE,
    name TEXT DEFAULT 'default',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    expires_at TEXT,
    last_used_at TEXT,
    is_active INTEGER NOT NULL DEFAULT 1,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX idx_api_keys_hash ON api_keys(key_hash);
CREATE INDEX idx_api_keys_user ON api_keys(user_id);

-- Organizations (for team/enterprise tiers)
CREATE TABLE IF NOT EXISTS organizations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    slug TEXT NOT NULL UNIQUE,
    owner_id INTEGER NOT NULL,
    max_seats INTEGER DEFAULT 5,
    domain TEXT,                -- Custom domain for enterprise
    settings TEXT DEFAULT '{}', -- JSON settings
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (owner_id) REFERENCES users(id)
);

-- Organization members
CREATE TABLE IF NOT EXISTS organization_members (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organization_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    role TEXT NOT NULL DEFAULT 'member', -- owner | admin | member
    joined_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    UNIQUE(organization_id, user_id)
);

-- ═══════════════════════════════════════════════════════════════
-- EXERCISES
-- ═══════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS exercises (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    organization_id INTEGER,
    
    -- Basic info
    name TEXT NOT NULL,
    description TEXT,
    
    -- Template used
    template_id TEXT NOT NULL,
    
    -- Content (JSON: scene graph, interactions, scoring rules)
    data TEXT NOT NULL DEFAULT '{}',
    
    -- Runtime state (for save/resume)
    state TEXT,
    
    -- Status: draft | published | archived
    status TEXT NOT NULL DEFAULT 'draft',
    
    -- Publishing
    published_at TEXT,
    publish_url TEXT,
    custom_domain TEXT,
    
    -- Cross-platform export status
    export_web INTEGER DEFAULT 0,
    export_ios INTEGER DEFAULT 0,
    export_android INTEGER DEFAULT 0,
    export_windows INTEGER DEFAULT 0,
    export_mac INTEGER DEFAULT 0,
    
    -- Version
    version INTEGER NOT NULL DEFAULT 1,
    kernel_version TEXT NOT NULL DEFAULT '1.0.0',
    
    -- Timestamps
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE SET NULL
);

CREATE INDEX idx_exercises_user ON exercises(user_id);
CREATE INDEX idx_exercises_status ON exercises(status);
CREATE INDEX idx_exercises_template ON exercises(template_id);
CREATE INDEX idx_exercises_org ON exercises(organization_id);

-- Exercise versions (for history/rollback)
CREATE TABLE IF NOT EXISTS exercise_versions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    exercise_id INTEGER NOT NULL,
    version INTEGER NOT NULL,
    data TEXT NOT NULL,
    created_by INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (exercise_id) REFERENCES exercises(id) ON DELETE CASCADE
);

CREATE INDEX idx_exercise_versions ON exercise_versions(exercise_id, version);

-- ═══════════════════════════════════════════════════════════════
-- ASSETS
-- ═══════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS assets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    organization_id INTEGER,
    
    -- Basic info
    name TEXT NOT NULL,
    type TEXT NOT NULL,          -- model | texture | audio | animation | prefab | material
    category TEXT NOT NULL,     -- character | environment | prop | ui | effect
    tags TEXT DEFAULT '[]',     -- JSON array of semantic tags
    
    -- Source file
    source_filename TEXT,
    source_format TEXT,
    source_size INTEGER,        -- Bytes
    
    -- Optimized variants (JSON: {web: {...}, ios: {...}, ...})
    variants TEXT DEFAULT '{}',
    
    -- LOD info (for 3D models)
    lod_levels TEXT,            -- JSON array
    poly_count INTEGER,
    
    -- Metadata
    metadata TEXT DEFAULT '{}', -- JSON: extra info
    
    -- Storage paths
    storage_path TEXT NOT NULL,
    
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE SET NULL
);

CREATE INDEX idx_assets_user ON assets(user_id);
CREATE INDEX idx_assets_type ON assets(type);
CREATE INDEX idx_assets_category ON assets(category);
CREATE INDEX idx_assets_org ON assets(organization_id);

-- ═══════════════════════════════════════════════════════════════
-- LEARNER SESSIONS (Tracking)
-- ═══════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS learner_sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    exercise_id INTEGER NOT NULL,
    
    -- Anonymous or identified learner
    learner_id TEXT,            -- Could be email, employee ID, or anonymous hash
    learner_name TEXT,
    
    -- Session data
    seed INTEGER NOT NULL,      -- Deterministic seed for this session
    score INTEGER DEFAULT 0,
    max_score INTEGER DEFAULT 0,
    passed INTEGER DEFAULT 0,
    time_spent INTEGER DEFAULT 0, -- Seconds
    
    -- State snapshots (JSON array)
    snapshots TEXT,
    
    -- Event log (for replay)
    event_log TEXT,
    
    -- Platform
    platform TEXT DEFAULT 'web',
    
    -- Status: in-progress | completed | abandoned
    status TEXT NOT NULL DEFAULT 'in-progress',
    
    started_at TEXT NOT NULL DEFAULT (datetime('now')),
    completed_at TEXT,
    last_active_at TEXT NOT NULL DEFAULT (datetime('now')),
    
    FOREIGN KEY (exercise_id) REFERENCES exercises(id) ON DELETE CASCADE
);

CREATE INDEX idx_sessions_exercise ON learner_sessions(exercise_id);
CREATE INDEX idx_sessions_learner ON learner_sessions(learner_id);
CREATE INDEX idx_sessions_status ON learner_sessions(status);
CREATE INDEX idx_sessions_completed ON learner_sessions(completed_at);

-- ═══════════════════════════════════════════════════════════════
-- BILLING & USAGE
-- ═══════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS inference_usage (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    tokens INTEGER DEFAULT 0,
    task TEXT DEFAULT 'general',
    used_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX idx_inference_user ON inference_usage(user_id);
CREATE INDEX idx_inference_date ON inference_usage(used_at);

-- Audit log (for compliance)
CREATE TABLE IF NOT EXISTS audit_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    action TEXT NOT NULL,
    resource_type TEXT,
    resource_id INTEGER,
    details TEXT,
    ip_address TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_audit_user ON audit_log(user_id);
CREATE INDEX idx_audit_action ON audit_log(action);
CREATE INDEX idx_audit_date ON audit_log(created_at);

-- ═══════════════════════════════════════════════════════════════
-- SYSTEM
-- ═══════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS system_config (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Insert default config
INSERT INTO system_config (key, value) VALUES
    ('kernel_version', '1.0.0'),
    ('db_version', '1.0.0'),
    ('max_free_exercises', '3'),
    ('max_free_storage_mb', '100'),
    ('maintenance_mode', '0');
