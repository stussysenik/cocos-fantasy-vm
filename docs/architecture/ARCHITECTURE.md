# Fantasy VM — Architecture Document

## Overview

Fantasy VM is a deterministic interactive training platform built on a "boring stack" (PHP 8.3, SQLite, Nginx, systemd) with a Cocos Creator 3.x game engine frontend. The architecture is designed around one principle: **same input always produces same output**, which is what makes it sellable to B2B buyers (medical, safety, compliance, defense).

## Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────────────┐
│                           CLIENTS                                      │
│                                                                         │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐  ┌────────────┐ │
│  │  Web Browser │  │   iOS App    │  │ Android App  │  │  Desktop   │ │
│  │  (HTML5)     │  │  (Cocos)     │  │  (Cocos)     │  │  (Cocos)   │ │
│  └──────┬───────┘  └──────┬───────┘  └──────┬───────┘  └─────┬──────┘ │
│         │                 │                 │                │         │
│         └─────────────────┴────────┬────────┴────────────────┘         │
│                                    │                                   │
└────────────────────────────────────┼───────────────────────────────────┘
                                     │
                                     ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                         NGINX (Reverse Proxy)                          │
│                                                                         │
│  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────────────┐ │
│  │ fantasyvm.io    │  │ editor.fantasy  │  │ status.fantasyvm.io     │ │
│  │ (API + Static)  │  │ vm.io (SPA)     │  │ (Health Dashboard)      │ │
│  └────────┬────────┘  └────────┬────────┘  └─────────────────────────┘ │
│           │                    │                                        │
└───────────┼────────────────────┼────────────────────────────────────────┘
            │                    │
            ▼                    │
┌───────────────────────┐       │
│   PHP-FPM Pool        │       │
│   (fantasyvm)         │       │
│                       │       │
│  ┌─────────────────┐  │       │
│  │ index.php       │  │       │
│  │ (Router)        │  │       │
│  └────────┬────────┘  │       │
│           │            │       │
│  ┌────────▼────────┐  │       │
│  │ Controllers     │  │       │
│  │ - Auth          │  │       │
│  │ - Billing       │  │       │
│  │ - Exercises     │  │       │
│  │ - Inference     │  │       │
│  └────────┬────────┘  │       │
│           │            │       │
│  ┌────────▼────────┐  │       │
│  │ SQLite          │  │       │
│  │ (fantasyvm.db)  │  │       │
│  └─────────────────┘  │       │
│                       │       │
└───────────────────────┘       │
                                │
┌───────────────────────────────┼─────────────────────────────────────────┐
│                      EXTERNAL SERVICES                                │
│                               │                                         │
│  ┌──────────────┐    ┌────────▼─────────┐    ┌──────────────────────┐ │
│  │   Cerebras   │    │     Stripe       │    │   Let's Encrypt      │ │
│  │   AI API     │    │   (Billing)      │    │   (SSL)              │ │
│  │              │    │                  │    │                      │ │
│  │ Used for:    │    │ Used for:        │    │ Used for:            │ │
│  │ - Scene      │    │ - Subscriptions  │    │ - HTTPS everywhere   │ │
│  │   suggestions│    │ - Seat billing   │    │                      │ │
│  │ - Asset tags │    │ - Usage billing  │    │                      │ │
│  │ - Hints      │    │ - Webhooks       │    │                      │ │
│  └──────────────┘    └──────────────────┘    └──────────────────────┘ │
│                                                                         │
└─────────────────────────────────────────────────────────────────────────┘
```

## The Kernel — Deterministic Simulation Core

The kernel is the heart of the system. It's a TypeScript module that runs inside Cocos Creator and provides:

### Fixed-Point Arithmetic
- All simulation math uses 16.16 fixed-point integers
- Eliminates floating-point divergence between platforms (iOS ARM vs x86 desktop)
- Same scene produces identical results on every device

### Fixed-Timestep Loop
- Simulation runs at fixed 60Hz regardless of render framerate
- Render interpolates between simulation states
- Prevents "faster device = higher score" (critical for B2B compliance)

### Deterministic RNG (Mulberry32)
- Same seed = same random sequence, forever, on every device
- Used for: hazard placement, scenario variation, assessment randomization
- Seeded per-learner-session for reproducibility

### Event Queue
- All game events are strictly ordered and timestamped
- Full event log = complete audit trail (B2B requirement)
- Supports deterministic replay for compliance verification

### State Machine
- Explicit transitions only (no hidden state changes)
- Full history of every state change
- Used for: exercise flow, branching scenarios, decision trees

### Snapshot Manager
- Periodic state snapshots (configurable interval)
- Enables save/resume, undo, replay
- Last 300 snapshots kept (~5 minutes at 1 snapshot/sec)

### Why This Matters for B2B

| Requirement | How Kernel Delivers |
|---|---|
| Same result on every device | Fixed-point + fixed timestep |
| Audit trail of learner actions | Event queue with timestamps |
| Compliance evidence | State machine history + snapshots |
| Save/resume anywhere | Snapshot manager |
| Fair assessment (no hardware bias) | Deterministic simulation |

## Asset Pipeline

The asset pipeline is what makes the tool usable by non-game-developers (L&D teams, safety officers, HR departments).

### Import → Process → Optimize → Platform Output

```
Creator uploads ──▶ Auto-detect type ──▶ Generate metadata
    │                                        │
    ▼                                        ▼
File stored                            Tags auto-generated
    │                                  Category inferred
    │                                  Performance estimated
    ▼
Platform variants generated:
  ┌─────────────────────────────────────────────┐
  │ Web:     Basis Universal textures, GLB     │
  │ iOS:     ASTC textures, optimized mesh     │
  │ Android: ETC2 textures, reduced mesh       │
  │ Desktop: BC7 textures, full quality mesh   │
  └─────────────────────────────────────────────┘
    │
    ▼
Budget enforced:
  - Draw calls < limit
  - Texture memory < limit
  - Triangle count < limit
  - Estimated load time < limit
```

### Key Design Decisions

1. **Zero manual steps**: Creator uploads a file, everything else is automatic
2. **Platform-aware**: Same source → optimal output per target
3. **Budget-enforced**: Every exercise has a performance budget per platform
4. **Metadata-rich**: Every asset tagged for AI-assisted discovery

## Generation Layer

The generation layer is the "v0 for interactive training" — it helps creators build exercises faster using AI (Cerebras).

### Architecture

```
Creator prompt ──▶ Intent parsing ──▶ Template selection
                                         │
                                         ▼
                              Asset library search (by tags)
                                         │
                                         ▼
                              Scene assembly (deterministic)
                                         │
                                         ▼
                              Interaction wiring
                                         │
                                         ▼
                              Scoring setup
                                         │
                                         ▼
                              Validation (budget + determinism)
                                         │
                                         ▼
                              Ready to preview & publish
```

### AI Assistance Points (Cerebras)

| Task | Input | Output |
|---|---|---|
| Scene suggestion | Training topic text | Scene layout JSON with asset tags |
| Asset tagging | Asset description/thumbnail | Semantic tags array |
| Hint generation | Current exercise state + learner progress | Gentle hint text (no spoilers) |
| Compliance check | Exercise content + framework rules | Gap analysis report |

**Critical design**: AI is only used during AUTHORING. The runtime is fully deterministic. This is what makes it B2B-compliant — you can't have AI randomness affecting assessment outcomes.

## Backend API

### Authentication
- API key based (X-API-Key header)
- Keys are hashed (SHA-256) in database
- Multiple keys per user, with expiration
- Rate limiting on auth endpoints

### Endpoints

| Method | Path | Description |
|---|---|---|
| POST | /api/auth/register | Create account |
| POST | /api/auth/login | Login, get API key |
| GET | /api/auth/me | Current user info |
| POST | /api/billing/checkout | Create Stripe checkout |
| GET | /api/billing/info | Current plan info |
| POST | /api/billing/webhook | Stripe webhooks |
| GET | /api/exercises | List exercises |
| POST | /api/exercises | Create exercise |
| GET | /api/exercises/:id | Get exercise |
| POST | /api/exercises/:id/publish | Publish exercise |
| PUT | /api/exercises/:id/save | Auto-save state |
| POST | /api/inference/generate | AI generation (Cerebras) |
| GET | /api/templates | List templates |
| GET | /health | Health check |

## Database Schema

Single SQLite file (`fantasyvm.db`):

- **users** — Accounts with tier (free/pro/team/enterprise)
- **api_keys** — Hashed API keys for authentication
- **organizations** — Teams/enterprises
- **organization_members** — Team membership
- **exercises** — Exercise data (JSON blobs for scene graph)
- **exercise_versions** — Version history
- **assets** — Asset metadata + platform variants
- **learner_sessions** — Training session tracking + audit
- **inference_usage** — AI quota tracking
- **audit_log** — Compliance audit trail
- **system_config** — Key-value config

## 24/7 Reliability

### Layer 1: Infrastructure
- **systemd**: All services auto-restart on failure (< 2s downtime)
- **Nginx**: Static cache serves exercises even if PHP is down
- **Dedicated PHP-FPM pool**: Isolated from other sites on server

### Layer 2: Application
- **Graceful degradation**: AI down? Exercise still works (no AI hints)
- **Read-only mode**: Database down? Exercises still playable from cache
- **Separation**: Editor down? Published exercises still hosted

### Layer 3: Visual Status
- **Health endpoint**: /health returns JSON status
- **Monitor daemon**: Checks all services every 10s
- **Status page**: status.fantasyvm.io shows real-time status
- **Auto-alerts**: Webhook alerts on degradation
- **Public uptime**: Historical uptime tracking

### Backup Strategy
- **Daily full backups**: SQLite hot backup + storage archive
- **Incremental**: Between full backups
- **Offsite sync**: rsync to backup VPS
- **30-day retention**: Auto-cleanup old backups
- **One-click restore**: Rollback script included

## Security

- Prepared statements on all DB queries (no SQL injection)
- Argon2id password hashing
- API keys hashed (SHA-256)
- Input validation/sanitization on all endpoints
- CORS whitelist
- Rate limiting on auth endpoints
- PHP disable_functions for dangerous operations
- systemd security hardening (PrivateTmp, ProtectSystem, NoNewPrivileges)
- fail2ban for SSH brute force protection

## Scaling Path

### Stage 1: Single VPS (0-10K users)
- Everything on one server
- SQLite handles this easily with proper indexing
- Cost: ~$20-40/month

### Stage 2: Separate DB (10K-100K users)
- Move SQLite to dedicated VPS (or switch to PostgreSQL)
- Add Redis for caching/sessions
- Cost: ~$60-100/month

### Stage 3: Multi-region (100K+ users)
- CDN for static assets (exercises)
- Multiple API servers behind load balancer
- Read replicas for analytics
- Cost: ~$200-500/month

The boring stack means you can stay at Stage 1 for a very long time. SQLite handles millions of rows. PHP-FPM handles thousands of requests per second. Nginx handles tens of thousands of concurrent connections.
