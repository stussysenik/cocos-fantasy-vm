# Fantasy VM Next Phase Open Specs
*Levelsio Internal Product Specifications | Implementation-Ready for New Session*

---

## 0. Core Licensing & Value Capture Enforcement
*First implementation priority to ensure all billing, tiering, and IP protection is built into features from day one*

### Overview
Central licensing and billing enforcement system that integrates with all product features to enforce tiered pricing, capture usage data, and enable ancillary revenue streams.

### Functional Requirements
1. **Tiered Feature Gating**
   - Central feature flag system that enforces tier limits for all features:
     - **Free Tier**: 3 active exercises, 100 learner sessions/month, basic analytics, Fantasy VM watermark
     - **Pro Tier ($29/seat/month)**: Unlimited exercises, 10k learner sessions/month, full analytics, no watermark
     - **Business Tier ($99/seat/month)**: Pro features + team workspaces (10 users max), SCORM/XAPI export, 100k learner sessions/month
     - **Enterprise Tier ($200/seat/month)**: All Business features + unlimited users/workspaces, self-hosting, SOC2 compliance, benchmarking data
   - Graceful degradation when users hit tier limits: Clear upgrade prompts, feature restrictions with no broken UX

2. **Usage Metering & Billing Integration**
   - Automated metering of all billable metrics: Active users, learner sessions, storage usage
   - Integration with existing Stripe billing system for automated invoicing, metered billing, and upgrade/downgrade processing
   - Usage dashboards for admins to track spending and avoid surprise bills

3. **IP Protection & Content Signing**
   - All generated exercises and assets are cryptographically signed by the Kernel, with signatures verified on export and playback
   - Tamper detection for all signed content: Any modification to generated content invalidates the signature, preventing unauthorized use
   - Watermarking for free tier content, with removal only for paid tiers

4. **Ancillary Revenue Stream Enablement**
   - Custom template billing integration: One-off $5k-$20k invoices automatically generated for custom template work
   - Asset marketplace royalty tracking: Automatic 15% royalty calculation and payout for third-party asset sales
   - Partner program tracking: Automatic 10% revenue share calculation for certified partner content

### Non-Functional Requirements
- **Performance**: License validation adds <100ms overhead to all operations, no impact on user experience
- **Reliability**: 99.9% uptime for license validation service, with graceful degradation if service is temporarily unavailable
- **Security**: All license keys and billing data encrypted at rest and in transit

### Integration Points
- **Stripe**: Full integration with existing Stripe billing system for subscription management, invoicing, and payment processing
- **All Product Features**: Feature gating integrated into Cocos Editor, Workspaces, Analytics, and Enterprise features
- **Database**: New tables: `license_keys`, `usage_metrics`, `billing_events`, `partner_royalties`

### Milestones (4 weeks total)
1. Tiered Feature Gating & Usage Metering (2 weeks)
2. IP Protection & Content Signing (1 week)
3. Ancillary Revenue Stream Integration (1 week)

---

## 1. Fantasy VM No-Code Cocos Scene Editor
*Highest priority feature: Turns technical foundation into a creator-facing product*

### Overview
Drag-drop visual editor for building deterministic interactive exercises, integrated directly with the Fantasy VM Kernel for deterministic simulation and the Asset Pipeline for automatic platform optimization. No coding required for creators, outputs B2B-compliant exercises by default.

### Functional Requirements
1. **Canvas Viewport**
   - Render interactive 2D/3D scene viewport using Cocos rendering engine, support pan/zoom/rotate camera
   - Drag-drop insertion of assets from the asset library panel onto the canvas
   - Transform tools: Move, scale, rotate, flip objects, with numeric input for precise positioning
   - Multi-select objects for batch operations, align/distribute tools
   - Real-time visualization of collision bounds and event trigger zones

2. **Node Hierarchy Panel**
   - Tree view of all scene objects, with parent-child relationships
   - Drag-drop to reorder objects, nest objects under parent objects
   - Toggle object visibility, lock objects to prevent accidental edits
   - Right-click context menu: Duplicate, delete, convert to reusable prefab, edit properties

3. **Property Inspector Panel**
   - Edit properties for selected object:
     - **Transform**: Position (x,y,z), rotation, scale
     - **Asset**: Swap asset, adjust LOD settings, override texture atlasing for specific objects
     - **Physics**: Collision shape, mass, friction, static/dynamic toggle
     - **Events**: Add event triggers (on click, collision, proximity, timer) and linked actions (play animation, update score, move object, trigger sound, show/hide UI element)
     - **Scoring**: Add deterministic scoring rules directly integrated with the Generation scoring engine (points for interaction, accuracy-based points, time bonuses)

4. **Undo/Redo System**
   - Full undo/redo stack for all editor operations, integrated with the Kernel state machine for deterministic, reproducible undo operations
   - Shared undo stack across team members in workspaces for consistent collaborator state

5. **Preview Mode**
   - Run the deterministic Kernel simulation locally in-editor, no deployment required to test
   - Step through simulation frame by frame for debugging
   - View event queue state, score calculations, and state machine transitions in real time during preview
   - Record preview sessions as QA test cases, stored in SQLite per exercise

6. **Export Integration**
   - One-click export runs the Asset Pipeline to generate platform-specific builds (Web, iOS, Android, Desktop) with automatic LOD generation, texture atlasing, and compression
   - Enforce asset budget limits per platform (max texture size, polygon count, audio size) with automatic downgrade for over-budget assets
   - Output cryptographically signed exercise packages using the Kernel signature API for enterprise compliance verification

### Non-Functional Requirements
- **Performance**: Editor runs at 60fps on mid-range hardware (16GB RAM, integrated GPU) for scenes up to 10k objects
- **Reliability**: Autosave scene state to SQLite every 30 seconds, zero data loss on crash
- **Security**: All scene data encrypted at rest, role-based access control for team workspaces
- **Accessibility**: Editor UI meets WCAG 2.1 AA compliance, fully keyboard navigable for all core operations

### Integration Points
- **Kernel**: Direct integration for preview simulation, undo/redo state management, and exercise package signing
- **Asset Pipeline**: Generation API call on export with platform targets and budget limits passed as parameters
- **Database**: Extend existing SQLite schema with new tables: `scene_nodes`, `scene_properties`, `scene_events`, `scene_versions`, `scene_test_cases`
- **Auth**: Integration with existing auth system for role-based access control and enterprise SSO

### Milestones (9 weeks total)
1. Core Canvas & Transform Tools (2 weeks)
2. Property Inspector & Event System (3 weeks)
3. Preview & Undo/Redo (2 weeks)
4. Export & Asset Pipeline Integration (1 week)
5. QA & Polish (1 week)

---

## 2. Fantasy VM Team Workspaces
*Multi-user collaboration features required for B2B sales*

### Overview
Multi-user collaboration system with role-based access control, shared asset libraries, and version control, enabling enterprise teams to build exercise libraries together without risking asset corruption.

### Functional Requirements
1. **Role-Based Access Control**
   - Three default roles:
     - **Admin**: Full workspace management, user role assignment, billing access, delete workspace
     - **Editor**: Create/edit exercises and assets, invite viewers, submit changes for approval
     - **Viewer**: View and preview exercises, add comments, no edit access
   - Custom role creation for enterprise clients (e.g., QA role with preview + test case access only)

2. **Shared Asset Library**
   - Org-wide repository for reusable assets, prefabs, and templates
   - Version control for all assets: Track changes, roll back to previous versions, view diff for asset property changes
   - Asset checkout system to prevent concurrent edit conflicts
   - Automatic LOD/texture atlasing regeneration when assets are updated, propagating changes to all exercises using the asset

3. **Real-Time Collaboration Features**
   - Real-time presence indicators showing which team members are viewing/editing which scenes/exercises
   - Comment threads attached to specific objects, events, or scoring rules in exercises
   - Change approval workflow: Editors submit changes for admin approval before merging to production library
   - Activity feed showing all workspace actions with filtering by user, date, and action type

4. **Org-Level Audit Logs**
   - Track all workspace actions: Asset edits, exercise publishes, user role changes, exports, logins
   - Exportable audit logs in CSV/PDF format for enterprise compliance reporting
   - Audit logs cryptographically signed to prevent tampering

### Non-Functional Requirements
- **Scalability**: Support up to 100 concurrent users per enterprise workspace without performance degradation
- **Latency**: Real-time presence and comment updates delivered in <200ms
- **Data Isolation**: Strict data separation between org workspaces, no cross-org data leakage

### Integration Points
- **Auth**: Extend existing user/org database schema with `workspace_roles`, `workspace_members` tables
- **Kernel**: Integrate with Kernel state machine for shared undo/redo across collaborators
- **Database**: New tables: `workspace_comments`, `workspace_versions`, `workspace_activity`, `workspace_asset_checkouts`

### Milestones (6 weeks total)
1. Role-Based Access Control & Workspace Management (2 weeks)
2. Shared Asset Library & Version Control (2 weeks)
3. Real-Time Collaboration Features & Audit Logs (2 weeks)

---

## 3. Fantasy VM Analytics Dashboard
*B2B buyers require this for procurement, critical for accelerating enterprise sales*

### Overview
Learner progress, completion rate, and score distribution reporting system, integrated with the deterministic Kernel scoring engine for 100% accurate, tamper-proof metrics.

### Functional Requirements
1. **Learner Progress Tracking**
   - Per-user dashboard: Exercises completed, time spent per exercise, retry counts, milestone achievements, score history
   - Progress visualizations: Completion rate trends, time-to-competency curves, learning path progress

2. **Score Distribution Reports**
   - Per-exercise score distributions: Mean, median, standard deviation, pass/fail rates, percentile rankings
   - Cross-exercise benchmarking: Compare scores across teams, departments, or org-wide
   - Exportable reports in CSV/PDF format for B2B client ROI tracking

3. **Custom Report Builder**
   - Filter analytics by user cohort, date range, exercise, team, or department
   - Custom metric creation (e.g., "average time to complete compliance training with >80% score")
   - Scheduled report delivery via email or webhook

4. **Webhook Integrations**
   - Push analytics events to B2B client HR/LMS systems:
     - Exercise completed
     - Score threshold passed
     - Learner progress milestone reached
   - Pre-built integrations for common LMS platforms (Canvas, Blackboard, Cornerstone)

5. **Benchmarking Data (Enterprise Only)**
   - Anonymized cross-industry benchmarking data: Average completion rates, score distributions, time-to-competency by industry vertical
   - Custom benchmarking comparisons for enterprise clients against their industry peers

### Non-Functional Requirements
- **Data Freshness**: Analytics updated within 5s of exercise completion
- **Scalability**: Support 1M+ data points per enterprise org without query performance degradation
- **Security**: All learner data encrypted at rest, accessible only to authorized org admins

### Integration Points
- **Kernel**: Pull deterministic score data directly from Kernel state snapshots for 100% accurate metrics
- **Database**: New tables: `learner_progress`, `exercise_metrics`, `webhook_configs`, `benchmarking_data` (anonymized aggregate data)
- **Webhooks**: Extend existing webhook alert system for analytics event delivery

### Milestones (5 weeks total)
1. Learner Progress Tracking & Basic Reporting (2 weeks)
2. Custom Report Builder & Export Features (1 week)
3. Webhook Integrations & Benchmarking Data (2 weeks)

---

## 4. Fantasy VM Enterprise Feature Set
*Final feature set to lock in Fortune 500 B2B contracts*

### Overview
Enterprise-grade features including SSO, SCORM/XAPI export, self-hosted deployment, and SOC2-compliant audit logging to meet Fortune 500 procurement requirements.

### Functional Requirements
1. **SSO Integration**
   - SAML 2.0 and OAuth2 support for enterprise identity providers (Okta, Azure AD, Google Workspace, etc.)
   - Just-in-time user provisioning: Automatically create user accounts and assign default roles when enterprise users log in via SSO
   - Multi-org SSO configuration: Support multiple SSO providers for enterprise clients with subsidiaries

2. **SCORM/XAPI Export**
   - One-click export of exercises as SCORM 1.2/2004 or XAPI (Tin Can) compliant packages
   - Pre-built templates for common LMS platforms to ensure seamless integration
   - Full tracking of all required SCORM/XAPI data points: Completion status, score, time spent, interaction data

3. **Self-Hosted Deployment Option**
   - Docker Compose/Kubernetes deployment package for on-premises deployment
   - Automated setup script: Deploys full Fantasy VM stack (Kernel, Asset Pipeline, PHP backend, SQLite, Nginx) in <30 minutes
   - License key validation service for self-hosted instances, with automated annual license renewal
   - Self-hosted update mechanism: One-click update to latest version with rollback support

4. **SOC2-Compliant Audit Logs**
   - Extended audit logging for all user actions, data access, and system changes
   - Tamper-proof audit log storage with cryptographic signing
   - Pre-built SOC2 audit report templates, exported automatically for annual audits

### Non-Functional Requirements
- **Self-Hosted Performance**: Identical performance to cloud deployment on equivalent hardware
- **Compliance**: SCORM/XAPI exports certified compliant with official standards
- **Security**: Self-hosted deployment includes all security features of cloud version, with optional air-gapped operation

### Integration Points
- **Auth**: Extend existing auth system with SAML/OAuth2 provider support
- **Database**: New tables: `sso_configs`, `self_hosted_licenses`, `soc2_audit_logs`
- **Kernel**: No changes required, self-hosted Kernel uses same deterministic execution engine

### Milestones (7 weeks total)
1. SSO Integration (3 weeks)
2. SCORM/XAPI Export (2 weeks)
3. Self-Hosted Deployment Package & SOC2 Audit Logs (2 weeks)

---

## Implementation Notes for New Session
1. **Start with Core Licensing & Value Capture spec first** to ensure all billing and IP protection is built into features from day one
2. **Implementation order**: Licensing > Cocos Editor > Workspaces > Analytics > Enterprise Features
3. All specs integrate directly with existing infrastructure (Kernel, Asset Pipeline, PHP backend, SQLite, Nginx, systemd) with no rework required
4. All specs include built-in licensing enforcement to ensure maximum value capture from day one of each feature launch
5. **Pricing enforcement**: All tier limits enforced via the central licensing system, no workarounds for users
6. **IP protection**: All generated content signed by Kernel, watermarked for free tier, full tamper detection for enterprise compliance

*Levelsio Confidential | Implementation Ready*