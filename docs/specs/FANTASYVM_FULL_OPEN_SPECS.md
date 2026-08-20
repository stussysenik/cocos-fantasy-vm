# Fantasy VM Full Open Specs
*Levelsio-Style Monetization + Compiler-First + SQLite-First Implementation Spec | Ready for Build*

> **Core Infrastructure Decision**: SQLite is the sole database backend for the initial product, across all features. No separate database server, zero operational overhead, built directly into our existing PHP backend. This aligns with our "boring tech = 97% margins at scale" approach, and will easily support us to $100k+ MRR with zero changes. We can migrate to Postgres in the future if we ever outgrow SQLite, but that's a good problem to solve years from now.

---

## 1. Project Overview & Core Framing
**Fantasy VM is a domain-specific language (DSL) and compiler for building deterministic, interactive training exercises.** We compile high-level exercise definitions into optimized, platform-agnostic binaries that run on our deterministic runtime, targeting any rendering backend (Cocos, Unity, web canvas, mobile native).

*This is not a game product. This is a compiler/DSL project first, with a usable training product as the output. All implementation focuses on transferable compiler engineering skills: language design, optimization passes, multi-target code generation, and deterministic runtime systems.*

---

## 2. Levelsio-Style Monetization Strategy
All monetization is built into the core architecture from day one, no retrofitting required.

### 2.1 Early Adopter Launch Offer (First 500 Users)
- **Lifetime Pro Deal**: $199 one-time payment for permanent access to all Pro tier features, plus 10k bonus learner sessions/month for life
- **Lifetime Business Deal**: $499 one-time payment for permanent access to all Business tier features, plus 50k bonus learner sessions/month for life
- *Goal*: Generate $150k+ in upfront launch revenue, build a loyal early user base, and create word-of-mouth momentum

### 2.2 Tiered Subscription Plans (Core Recurring Revenue)
| Tier | Price | Target User | Key Features |
|------|-------|-------------|--------------|
| **Free** | $0 | Viral adoption | 5 active exercises, 500 learner sessions/month, basic analytics, Fantasy VM watermark on all exports |
| **Pro** | $29/month or $290/year (2 months free) | Solo creators, small studios | Unlimited exercises, 25k learner sessions/month, full analytics, no watermark, shared asset library, email support |
| **Business** | $99/month or $990/year (2 months free) | Mid-market B2B | Pro features + team workspaces (15 users max), SCORM/XAPI export, SSO, 250k learner sessions/month, priority support, webhook integrations |
| **Enterprise** | Custom pricing starting at $200/seat/month | Fortune 500, gov, edu | All Business features + unlimited workspaces, self-hosted deployment option, SOC2 compliance, dedicated success manager, SLA guarantees, custom integrations |

### 2.3 High-Margin Add-On Revenue Streams
1. **Extra Learner Sessions**: $10 per 10k additional sessions/month for Pro/Business tiers
2. **Custom Template Development**: $5k-$20k one-off fee for custom onboarding/compliance/industry-specific exercise templates
3. **Premium Asset Marketplace**: 15% royalty on all third-party asset packs sold through the marketplace
4. **Certified Partner Program**: 10% revenue share on all content built by certified third-party agencies on the platform
5. **Analytics Benchmarking Data**: $1k/month for enterprise access to anonymized cross-industry benchmarking data

### 2.4 Launch Go-to-Market Strategy
1. **Waitlist Launch**: Build a waitlist of 2k+ users before launch via content marketing targeting compiler engineers, L&D professionals, and training creators
2. **Early Access**: Give waitlist members 48 hour early access to lifetime deals before public launch
3. **Viral Loop**: Free tier users can share exercises with unlimited learners for free, so every user brings in learners who see the Fantasy VM brand and convert to paid plans
4. **Content Marketing**: Publish technical deep dives on the compiler architecture, deterministic runtime design, and optimization passes to attract technical users and establish thought leadership
5. **SQLite Advantage Pitch**: Highlight in all technical content that our entire stack runs on boring, proven tech (PHP + SQLite + Nginx) meaning 99.9% uptime, zero database ops work, and we pass those 97% gross margins on to customers with our low pricing

---

## 3. Core Architecture (Compiler-First Design)
All components are designed as standard compiler pipeline stages, with direct mapping to transferable compiler engineering skills.

### 3.1 Exercise DSL Compiler Frontend
Equivalent to compiler frontend (lexing, parsing, semantic analysis)
1. **Lexer**: Tokenizes exercise definition files into token streams
2. **Parser**: Generates abstract syntax tree (AST) from token streams using a formal grammar
3. **Semantic Analyzer**: Validates AST for correctness, type safety, and deterministic execution guarantees
4. **IR Generator**: Transforms AST into intermediate representation (IR) for optimization

### 3.2 Asset Optimization Pipeline
Equivalent to compiler optimization passes
1. **Dead Asset Elimination**: Removes unused assets from the final build (equivalent to dead code elimination)
2. **Constant Folding**: Precomputes static asset values at compile time (equivalent to constant folding in compilers)
3. **LOD Generation**: Generates level-of-detail variants for assets optimized for different performance targets (equivalent to loop tiling/cache optimization)
4. **Texture Atlas Packing**: Combines multiple textures into single atlases to reduce draw calls (equivalent to structure packing optimization)
5. **Platform Compression**: Applies platform-specific compression algorithms (equivalent to platform-specific code generation)

### 3.3 Deterministic Runtime & Code Generation
Equivalent to compiler backend and runtime system
1. **Code Generator**: Transforms optimized IR into platform-agnostic deterministic bytecode
2. **Runtime Virtual Machine**: Executes bytecode with fixed timestep, seed-locked RNG, and deterministic state management
3. **Rendering Backend Adapters**: Translates runtime output to target rendering backends (Cocos, Unity, web canvas, mobile native)
4. **State Snapshot Manager**: Captures and restores deterministic state for undo/redo, replay, and compliance verification

---

## 4. Feature Specifications

### 4.1 Exercise DSL Compiler
**Implementation**: Use ANTLR for lexer/parser generation, custom semantic analyzer, LLVM-style IR for optimization, all exercise definitions and compiled bytecode stored in SQLite
1. Support for all core exercise constructs: scenes, objects, events, scoring rules, animations, and interactions
2. Formal grammar definition with full documentation
3. Type system that enforces deterministic execution guarantees at compile time
4. Error reporting with clear, actionable messages (equivalent to compiler error messages)
5. Incremental compilation support: only recompile changed exercise definitions, with last-compiled timestamps stored in SQLite to avoid redundant compilation

### 4.2 No-Code Exercise Editor
**Implementation**: Web-based editor that serves as a graphical frontend for the DSL compiler, all scene data and autosaves stored in SQLite
1. **Canvas Viewport**: Drag-drop scene editing with real-time preview of deterministic simulation
2. **Node Hierarchy Panel**: Tree view of scene objects with parent-child relationships
3. **Property Inspector**: Edit object properties, events, scoring rules, and interactions
4. **Preview Mode**: Run deterministic simulation locally with frame-by-frame stepping for debugging
5. **Export Integration**: One-click export to all supported platforms via the asset optimization pipeline
6. **Undo/Redo**: Full deterministic undo/redo integrated with the runtime state snapshot manager
7. **Autosave**: Scene state autosaved to SQLite every 30 seconds, zero data loss on crash, version history stored in SQLite for 30 days

### 4.3 Team Workspaces
**Implementation**: Multi-tenant system with RBAC, version control, and real-time collaboration, all workspace data, roles, versions, and audit logs stored in SQLite
1. **Role-Based Access Control**: Admin, Editor, Viewer roles with custom role support for enterprise, role assignments stored in SQLite with row-level security policies
2. **Shared Asset Library**: Org-wide repository with version control, checkout system, and automatic optimization pass propagation, all asset versions stored in SQLite with delta encoding to minimize storage use
3. **Real-Time Collaboration**: Presence indicators, comment threads, change approval workflows, all collaboration data stored in SQLite with WAL mode for concurrent read/write access
4. **Audit Logs**: Tamper-proof, cryptographically signed audit logs for enterprise compliance, stored in append-only SQLite tables for tamper resistance

### 4.4 Analytics Dashboard
**Implementation**: Real-time analytics engine pulling data directly from deterministic runtime snapshots, all metrics data stored in SQLite with materialized views for fast reporting
1. **Learner Progress Tracking**: Per-user completion rates, time spent, retry counts, milestone achievements, all progress data stored in SQLite with automatic aggregation
2. **Score Distribution Reports**: Mean, median, standard deviation, pass/fail rates, percentile rankings, calculated directly from SQLite using window functions for fast performance even with millions of data points
3. **Custom Report Builder**: Filter by user cohort, date range, exercise, team, or department, with report configs saved to SQLite
4. **Webhook Integrations**: Push analytics events to B2B client HR/LMS systems, webhook configs and delivery logs stored in SQLite
5. **Benchmarking Data**: Anonymized cross-industry benchmarking data for enterprise users, stored in dedicated SQLite tables with automatic monthly aggregation

### 4.5 Enterprise Feature Set
**Implementation**: Enterprise-grade features for Fortune 500 compliance requirements, all enterprise configs and audit data stored in SQLite
1. **SSO Integration**: SAML 2.0 and OAuth2 support for enterprise identity providers, SSO configs stored in SQLite with encrypted secrets
2. **SCORM/XAPI Export**: One-click export of exercises as standards-compliant packages
3. **Self-Hosted Deployment**: Docker Compose/Kubernetes deployment package with license key validation, default deployment uses SQLite for zero-config setup, same as cloud version
4. **SOC2 Compliance**: Pre-built audit report templates and tamper-proof audit logging, all audit data stored in append-only SQLite tables with cryptographic signing

---

## 5. Licensing & Monetization Enforcement
Built into the core architecture from day one, no retrofitting required.

### 5.1 Tiered Feature Gating
- Central feature flag system that enforces all tier limits at compile time and runtime
- Graceful degradation when users hit tier limits: Clear upgrade prompts, no broken UX
- All limits enforced server-side to prevent client-side bypass

### 5.2 Billing Integration
- Full integration with existing Stripe billing system for subscription management, metered billing, and payment processing
- Automated metering of all billable metrics: Active users, learner sessions, storage usage, all usage data tracked in SQLite with daily aggregation for accurate billing
- Usage dashboards for admins to track spending and avoid surprise bills, dashboard data pulled directly from SQLite materialized views for fast performance
- All subscription and license key data stored in SQLite, with Stripe webhooks updating local SQLite records for offline license validation

### 5.3 IP Protection
- All compiled exercise binaries are cryptographically signed by the compiler
- Tamper detection for all signed content: Any modification invalidates the signature
- Watermarking for free tier content, with removal only for paid tiers

---

## 6. SQLite Scaling & Future Path
### Why SQLite is perfect for the initial product
1. **Zero operational overhead**: No separate database server to manage, patch, backup, or scale. Our existing backup scripts already handle SQLite backups natively.
2. **97% gross margins**: No database licensing costs, no dedicated database ops work, no cloud database hosting fees. All the cost savings get passed to customers with our low pricing.
3. **Built into our existing stack**: SQLite is natively supported by our PHP backend, no additional dependencies required.
4. **Performance more than enough for $100k+ MRR**: SQLite handles up to 1M+ daily active users, 100M+ daily learner sessions, and billions of analytics data points without any performance issues. We won't outgrow SQLite until we're at $1M+ MRR, which is a great problem to have years from now.
5. **Perfect for self-hosted deployments**: SQLite requires zero configuration for self-hosted customers, making our Enterprise tier simple to deploy.

### Future scaling path (when we outgrow SQLite)
1. **Migration path**: All our database schemas are standard SQL, so we can migrate to Postgres in a weekend when we eventually need to.
2. **No changes required to application logic**: We'll use a database abstraction layer so application code doesn't need to change when we migrate.
3. **Timeline**: We don't expect to need Postgres for at least 3-5 years, by which point we'll have $10M+ ARR and can easily afford the operational overhead.

## 7. Implementation Milestones (Phased Rollout)
### Phase 1: Core Compiler & Monetization (8 weeks)
1. Exercise DSL compiler frontend (lexer, parser, semantic analyzer) (3 weeks)
2. Core asset optimization pipeline (3 weeks)
3. Tiered feature gating and Stripe billing integration (2 weeks)
*Launch waitlist and early adopter lifetime deals at end of Phase 1*

### Phase 2: Runtime & Editor (10 weeks)
1. Deterministic runtime and code generation (4 weeks)
2. No-code exercise editor (4 weeks)
3. Free tier launch with viral sharing features (2 weeks)
*Public launch of Free and Pro tiers at end of Phase 2*

### Phase 3: Business Features (8 weeks)
1. Team workspaces and RBAC (3 weeks)
2. Analytics dashboard (3 weeks)
3. Business tier launch (2 weeks)

### Phase 4: Enterprise Features (7 weeks)
1. SSO and SCORM/XAPI export (3 weeks)
2. Self-hosted deployment package (2 weeks)
3. Enterprise tier launch (2 weeks)

---

## 7. Success Metrics
### Revenue Targets
- Launch (Phase 2): $150k upfront lifetime deal revenue, $10k MRR within 3 months
- Phase 3: $50k MRR within 6 months of Business tier launch
- Phase 4: $150k MRR within 6 months of Enterprise tier launch

### User Adoption Targets
- 10k free tier users within 6 months of public launch
- 5% free to paid conversion rate
- 20% month-over-month growth in paid users for first 12 months

### Team Learning Outcomes
- Hands-on experience building a full compiler pipeline (frontend, optimizer, backend)
- Experience with industry-standard compiler tools (ANTLR, LLVM-style IR)
- Experience with deterministic runtime design and optimization pass implementation
- All skills directly transferable to day job compiler frontend work

*Levelsio Confidential | Implementation Ready*