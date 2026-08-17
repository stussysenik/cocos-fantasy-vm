# Cocos Fantasy VM + Boring Stack Company OS Spec

## Project Overview
Build a lightweight, cross-platform visual understanding focused alternative to levelsio's Fantasy VM using Cocos Creator, paired with a 24/7 self-hosted company OS built on proven vanilla stack technologies for maximum reliability and minimal maintenance.

## Core Principles
1. **Boring stack first**: Only use proven, stable, low-maintenance technologies, no unnecessary frameworks or dependencies
2. **24/7 reliability**: All systems designed for auto-recovery, minimal manual intervention
3. **Product focus**: Spend >90% of development time on core product value (visual understanding features, cross-platform exports) not infrastructure
4. **Full ownership**: All code and infrastructure self-hosted, no external SaaS dependencies for core functions

---

## Product Spec: Fantasy VM Alternative
### Core Features
1. Lightweight 2D/3D visual scene editor for building interactive visual understanding exercises
2. Cross-platform export: Web (HTML5), iOS, Android, Windows, Mac out of the box
3. Visual understanding processing: Server-side inference support for image/video analysis, optional on-device lightweight inference
4. User management: Account system for creators to save, share, and publish their visual exercises
5. Hosting: Public hosting for published exercises with custom domain support

### Product Tech Stack
- Game engine: Cocos Creator 3.x with TypeScript scripting (no Lua, aligns with web stack)
- Frontend: Vanilla JS + jQuery for editor UI, no heavy frameworks
- Backend: Vanilla PHP 8.3 LTS for API, user management, and inference task processing
- Database: SQLite for all product data (no separate DB server)
- Inference: Optional ONNX runtime server-side for visual processing, no complex game-engine side ML pipelines

---

## Company OS & 24/7 Hosting Spec
### Infrastructure
- Primary VPS: 4 vCPU, 8GB RAM, 160GB SSD (Hetzner/Equinix Metal for reliability)
- Backup VPS: Smaller instance for failover, daily sync from primary
- All services managed via systemd auto-restart, no orchestration tools

### Company Tech Stack
- Frontend: Vanilla JS + jQuery for all internal tools
- Backend: Vanilla PHP 8.3 LTS for all APIs and internal services
- Database: SQLite for all internal data (billing, user management, monitoring)
- Web server: Nginx with simple static file serving and PHP-FPM
- Monitoring: Custom bash scripts for uptime, disk usage, service health, alerts via email/webhook

### Internal Tools
1. User management: Admin panel for managing product users, roles, permissions
2. Billing: Simple subscription management, invoice generation, payment processing (Stripe/PayPal integration via vanilla PHP)
3. Monitoring: Dashboard for server health, service uptime, traffic metrics
4. Backup: Automated daily backups to offsite storage, one-click restore

---

## Repository Structure
```
/
├── SPECS.md (this document)
├── product/ (Cocos Fantasy VM product code)
│   ├── editor/ (Cocos Creator editor project)
│   ├── web-export/ (Web export build files)
│   ├── backend/ (Vanilla PHP API code)
│   └── database/ (SQLite schema files)
├── company-os/ (Internal company tools)
│   ├── user-management/
│   ├── billing/
│   ├── monitoring/
│   └── backup-scripts/
├── infrastructure/ (Server config files)
│   ├── nginx/
│   ├── systemd/
│   └── bash-scripts/
└── README.md (Project overview and setup instructions)
```

---

## Implementation Phases
### Phase 1 (MVP - 4 weeks)
1. Set up repository structure and base server infrastructure
2. Build core Cocos editor with basic scene editing and web export
3. Implement user authentication API and admin panel
4. Deploy MVP to primary VPS with auto-recovery setup

### Phase 2 (Core features - 8 weeks)
1. Add cross-platform export support (mobile/desktop)
2. Integrate server-side visual understanding inference
3. Build billing and subscription management tool
4. Set up backup VPS and failover system

### Phase 3 (Scaling - ongoing)
1. Add advanced visual understanding features
2. Optimize performance for high traffic
3. Build out public hosting for published exercises
4. Add advanced monitoring and alerting
