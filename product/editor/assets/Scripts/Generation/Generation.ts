/**
 * Fantasy VM Generation Layer
 * 
 * The "v0 for interactive training" — generates exercises from templates,
 * prompts, and asset libraries. Powered by Cerebras for fast inference.
 * 
 * Architecture:
 * - Templates define structure (safety drill, compliance quiz, onboarding)
 * - Scoring rules define assessment logic (deterministic!)
 * - Scene builder assembles assets into interactive scenes
 * - AI enhancement layer uses Cerebras for generation assistance
 * 
 * Key insight: AI helps BUILD the exercise, but the RUNTIME is fully
 * deterministic. This is what makes it B2B-compliant. The AI is an
 * authoring aid, not part of the simulation.
 */

import { AssetMetadata, AssetImporter, PlatformOptimizer, BudgetEnforcer } from '../AssetPipeline/AssetPipeline';
import { DeterministicRNG, DeterministicStateMachine, EventQueue } from '../Kernel/Kernel';

// ═══════════════════════════════════════════════════════════════
// EXERCISE TEMPLATES — Structural blueprints for common B2B use cases
// ═══════════════════════════════════════════════════════════════

export interface ExerciseTemplate {
    id: string;
    name: string;
    description: string;
    category: 'safety' | 'compliance' | 'onboarding' | 'technical' | 'soft-skills' | 'assessment';
    thumbnail: string;
    scenes: SceneTemplate[];
    scoring: ScoringTemplate;
    interactionPatterns: InteractionPattern[];
    requiredAssetCategories: string[];
    estimatedBuildTime: number; // Minutes
    difficulty: 'beginner' | 'intermediate' | 'advanced';
    complianceFrameworks?: string[]; // 'OSHA', 'HIPAA', 'ISO', etc.
}

export interface SceneTemplate {
    id: string;
    name: string;
    description: string;
    environment: string;        // 'warehouse' | 'office' | 'hospital' | 'outdoor' | 'custom'
    requiredAssets: { category: string; count: number; tags: string[] }[];
    spawnPoints: { id: string; position: { x: number; y: number; z: number } }[];
    cameraSetup: { position: { x: number; y: number; z: number }; target: { x: number; y: number; z: number } };
    lighting: 'indoor-warm' | 'indoor-cool' | 'outdoor-day' | 'outdoor-night' | 'emergency';
    ambientAudio?: string;
}

export interface InteractionPattern {
    id: string;
    name: string;
    type: 'click' | 'drag' | 'sequence' | 'decision' | 'timed' | 'observation' | 'multi-select';
    description: string;
    configFields: ConfigField[];
}

export interface ConfigField {
    key: string;
    label: string;
    type: 'string' | 'number' | 'boolean' | 'select' | 'color' | 'asset-ref';
    default: any;
    options?: string[];
    min?: number;
    max?: number;
}

export interface ScoringTemplate {
    maxScore: number;
    passingScore: number;
    timeLimit?: number;         // Seconds, undefined = untimed
    rules: ScoringRule[];
    penalties: PenaltyRule[];
    bonuses: BonusRule[];
}

export interface ScoringRule {
    id: string;
    name: string;
    event: string;              // Event type that triggers scoring
    points: number;
    condition?: string;         // Optional condition expression
    maxOccurrences?: number;    // Cap on how many times this can fire
}

export interface PenaltyRule {
    id: string;
    name: string;
    event: string;
    points: number;             // Negative value
    condition?: string;
}

export interface BonusRule {
    id: string;
    name: string;
    condition: string;          // Condition for earning bonus
    points: number;
}

// ═══════════════════════════════════════════════════════════════
// TEMPLATE LIBRARY — Pre-built B2B exercise templates
// ═══════════════════════════════════════════════════════════════

export const TEMPLATES: ExerciseTemplate[] = [
    {
        id: 'workplace-safety-walkthrough',
        name: 'Workplace Safety Walkthrough',
        description: 'Guide employees through a virtual workplace identifying safety hazards. OSHA-compliant scoring.',
        category: 'safety',
        thumbnail: 'templates/safety-walkthrough.png',
        scenes: [
            {
                id: 'warehouse-floor',
                name: 'Warehouse Floor',
                description: 'A busy warehouse with multiple safety hazards to identify',
                environment: 'warehouse',
                requiredAssets: [
                    { category: 'environment', count: 1, tags: ['warehouse', 'indoor'] },
                    { category: 'prop', count: 5, tags: ['hazard', 'safety'] },
                    { category: 'character', count: 2, tags: ['worker', 'employee'] },
                    { category: 'prop', count: 3, tags: ['equipment', 'industrial'] },
                ],
                spawnPoints: [
                    { id: 'start', position: { x: 0, y: 0, z: -5 } },
                ],
                cameraSetup: { position: { x: 0, y: 2, z: -8 }, target: { x: 0, y: 1, z: 0 } },
                lighting: 'indoor-cool',
                ambientAudio: 'ambient-warehouse',
            },
        ],
        scoring: {
            maxScore: 100,
            passingScore: 80,
            timeLimit: 600,
            rules: [
                { id: 'hazard-found', name: 'Hazard Identified', event: 'interaction:correct', points: 10, maxOccurrences: 8 },
                { id: 'sequence-bonus', name: 'Correct Sequence', event: 'sequence:complete', points: 20 },
            ],
            penalties: [
                { id: 'false-positive', name: 'False Alarm', event: 'interaction:incorrect', points: -5 },
                { id: 'timeout', name: 'Time Penalty', event: 'time:exceeded', points: -10 },
            ],
            bonuses: [
                { id: 'perfect-score', name: 'Perfect Score Bonus', condition: 'score == 100', points: 10 },
                { id: 'speed-bonus', name: 'Speed Bonus', condition: 'time < 300 && score >= 80', points: 15 },
            ],
        },
        interactionPatterns: [
            {
                id: 'click-to-identify',
                name: 'Click to Identify Hazard',
                type: 'click',
                description: 'User clicks on hazards they identify in the scene',
                configFields: [
                    { key: 'targetTag', label: 'Target Tag', type: 'string', default: 'hazard' },
                    { key: 'feedbackCorrect', label: 'Correct Feedback', type: 'string', default: 'Correct! This is a safety hazard.' },
                    { key: 'feedbackIncorrect', label: 'Incorrect Feedback', type: 'string', default: 'This is not a hazard. Look again.' },
                ],
            },
        ],
        requiredAssetCategories: ['environment', 'prop', 'character'],
        estimatedBuildTime: 30,
        difficulty: 'beginner',
        complianceFrameworks: ['OSHA'],
    },
    {
        id: 'medical-patient-assessment',
        name: 'Patient Assessment Simulation',
        description: 'Clinical decision-making exercise for healthcare workers. HIPAA-aligned.',
        category: 'compliance',
        thumbnail: 'templates/patient-assessment.png',
        scenes: [
            {
                id: 'exam-room',
                name: 'Examination Room',
                description: 'A patient examination room with medical equipment',
                environment: 'hospital',
                requiredAssets: [
                    { category: 'environment', count: 1, tags: ['hospital', 'medical', 'indoor'] },
                    { category: 'character', count: 1, tags: ['patient', 'medical'] },
                    { category: 'prop', count: 4, tags: ['medical', 'equipment'] },
                ],
                spawnPoints: [
                    { id: 'nurse-start', position: { x: -2, y: 0, z: -3 } },
                ],
                cameraSetup: { position: { x: 0, y: 1.5, z: -5 }, target: { x: 0, y: 1, z: 0 } },
                lighting: 'indoor-warm',
            },
        ],
        scoring: {
            maxScore: 100,
            passingScore: 85,
            rules: [
                { id: 'correct-assessment', name: 'Correct Assessment', event: 'decision:correct', points: 25, maxOccurrences: 4 },
                { id: 'correct-sequence', name: 'Correct Sequence', event: 'sequence:complete', points: 20 },
            ],
            penalties: [
                { id: 'wrong-assessment', name: 'Incorrect Assessment', event: 'decision:incorrect', points: -15 },
            ],
            bonuses: [],
        },
        interactionPatterns: [
            {
                id: 'decision-tree',
                name: 'Clinical Decision Tree',
                type: 'decision',
                description: 'Branching decisions based on patient presentation',
                configFields: [
                    { key: 'promptText', label: 'Decision Prompt', type: 'string', default: 'What is your first action?' },
                    { key: 'maxDecisions', label: 'Max Decisions', type: 'number', default: 5, min: 2, max: 10 },
                ],
            },
        ],
        requiredAssetCategories: ['environment', 'character', 'prop'],
        estimatedBuildTime: 45,
        difficulty: 'intermediate',
        complianceFrameworks: ['HIPAA', 'Joint Commission'],
    },
    {
        id: 'employee-onboarding',
        name: 'New Hire Onboarding',
        description: 'Interactive company onboarding with culture, policies, and role-specific paths.',
        category: 'onboarding',
        thumbnail: 'templates/onboarding.png',
        scenes: [
            {
                id: 'office-lobby',
                name: 'Office Lobby',
                description: 'Welcome area with company branding',
                environment: 'office',
                requiredAssets: [
                    { category: 'environment', count: 1, tags: ['office', 'indoor', 'corporate'] },
                    { category: 'character', count: 1, tags: ['guide', 'hr'] },
                    { category: 'prop', count: 3, tags: ['branding', 'signage'] },
                ],
                spawnPoints: [
                    { id: 'entrance', position: { x: 0, y: 0, z: -6 } },
                ],
                cameraSetup: { position: { x: 0, y: 1.8, z: -8 }, target: { x: 0, y: 1.2, z: 0 } },
                lighting: 'indoor-warm',
            },
        ],
        scoring: {
            maxScore: 100,
            passingScore: 70,
            rules: [
                { id: 'module-complete', name: 'Module Completed', event: 'module:complete', points: 20, maxOccurrences: 5 },
            ],
            penalties: [],
            bonuses: [
                { id: 'explorer', name: 'Explorer Bonus', condition: 'allOptionalModules == true', points: 10 },
            ],
        },
        interactionPatterns: [
            {
                id: 'guided-tour',
                name: 'Guided Tour',
                type: 'sequence',
                description: 'Step-by-step guided tour through the scene',
                configFields: [
                    { key: 'waypoints', label: 'Tour Stops', type: 'number', default: 5, min: 2, max: 15 },
                    { key: 'allowSkip', label: 'Allow Skip', type: 'boolean', default: true },
                ],
            },
        ],
        requiredAssetCategories: ['environment', 'character', 'prop'],
        estimatedBuildTime: 20,
        difficulty: 'beginner',
    },
];

// ═══════════════════════════════════════════════════════════════
// SCENE GENERATOR — Builds interactive scenes from templates
// ═══════════════════════════════════════════════════════════════

export interface GeneratedScene {
    templateId: string;
    sceneData: any;             // Cocos scene data
    placedAssets: PlacedAsset[];
    interactionPoints: InteractionPoint[];
    spawnConfig: any;
    cameraConfig: any;
    lightingConfig: any;
    metadata: {
        generatedAt: number;
        generationSeed: number;
        template: string;
        aiAssisted: boolean;
    };
}

export interface PlacedAsset {
    assetId: string;
    position: { x: number; y: number; z: number };
    rotation: { x: number; y: number; z: number };
    scale: { x: number; y: number; z: number };
    metadata: AssetMetadata;
}

export interface InteractionPoint {
    id: string;
    assetId: string;
    position: { x: number; y: number; z: number };
    type: string;
    config: Record<string, any>;
}

export class SceneGenerator {
    private assetImporter: AssetImporter;
    private platformOptimizer: PlatformOptimizer;
    private budgetEnforcer: BudgetEnforcer;
    private rng: DeterministicRNG;

    constructor(assetImporter: AssetImporter, seed: number = 42) {
        this.assetImporter = assetImporter;
        this.platformOptimizer = new PlatformOptimizer();
        this.budgetEnforcer = new BudgetEnforcer();
        this.rng = new DeterministicRNG(seed);
    }

    /** Generate a scene from a template using the asset library */
    generateFromTemplate(template: ExerciseTemplate, sceneIndex: number = 0): GeneratedScene {
        const sceneTemplate = template.scenes[sceneIndex];
        const generationSeed = this.rng.nextInt(0, 2147483647);
        const sceneRng = new DeterministicRNG(generationSeed);

        // Find matching assets from library
        const placedAssets: PlacedAsset[] = [];
        const interactionPoints: InteractionPoint[] = [];

        for (const req of sceneTemplate.requiredAssets) {
            const matchingAssets = this.assetImporter.searchByTags(req.tags, false);
            const selectedAssets = sceneRng.shuffle([...matchingAssets]).slice(0, req.count);

            for (let i = 0; i < selectedAssets.length; i++) {
                const asset = selectedAssets[i];
                const spawnPoint = sceneTemplate.spawnPoints[i % sceneTemplate.spawnPoints.length];

                placedAssets.push({
                    assetId: asset.id,
                    position: {
                        x: spawnPoint.position.x + sceneRng.nextFloat() * 2 - 1,
                        y: spawnPoint.position.y,
                        z: spawnPoint.position.z + sceneRng.nextFloat() * 2 - 1,
                    },
                    rotation: { x: 0, y: sceneRng.nextFloat() * 360, z: 0 },
                    scale: { x: 1, y: 1, z: 1 },
                    metadata: asset,
                });

                // Create interaction points for props
                if (asset.category === 'prop') {
                    interactionPoints.push({
                        id: `interaction_${asset.id}`,
                        assetId: asset.id,
                        position: placedAssets[placedAssets.length - 1].position,
                        type: 'click-to-identify',
                        config: {},
                    });
                }
            }
        }

        // Build scene data structure
        const sceneData = {
            name: sceneTemplate.name,
            environment: sceneTemplate.environment,
            assets: placedAssets,
            interactions: interactionPoints,
            camera: sceneTemplate.cameraSetup,
            lighting: sceneTemplate.lighting,
        };

        return {
            templateId: template.id,
            sceneData,
            placedAssets,
            interactionPoints,
            spawnConfig: sceneTemplate.spawnPoints[0],
            cameraConfig: sceneTemplate.cameraSetup,
            lightingConfig: { type: sceneTemplate.lighting },
            metadata: {
                generatedAt: Date.now(),
                generationSeed,
                template: template.id,
                aiAssisted: false,
            },
        };
    }

    /** Check generated scene against performance budget */
    validateScene(scene: GeneratedScene, platform: 'web' | 'mobile' | 'desktop') {
        const assets = scene.placedAssets.map(p => p.metadata);
        return this.budgetEnforcer.checkBudget(assets, platform);
    }

    /** Get available templates filtered by category */
    static getTemplatesByCategory(category?: string): ExerciseTemplate[] {
        if (!category) return TEMPLATES;
        return TEMPLATES.filter(t => t.category === category);
    }

    /** Get templates by compliance framework */
    static getTemplatesByCompliance(framework: string): ExerciseTemplate[] {
        return TEMPLATES.filter(t => t.complianceFrameworks?.includes(framework));
    }
}

// ═══════════════════════════════════════════════════════════════
// SCORING ENGINE — Deterministic assessment evaluation
// ═══════════════════════════════════════════════════════════════

export interface ScoreResult {
    totalScore: number;
    maxScore: number;
    passed: boolean;
    percentage: number;
    timeSpent: number;          // Seconds
    breakdown: ScoreBreakdown[];
    events: string[];           // Events that affected score
}

export interface ScoreBreakdown {
    ruleId: string;
    ruleName: string;
    occurrences: number;
    pointsEarned: number;
}

export class DeterministicScoringEngine {
    private template: ExerciseTemplate;
    private eventLog: { event: string; step: number; time: number }[] = [];
    private ruleOccurrences: Map<string, number> = new Map();
    private startTime: number = 0;
    private endTime: number = 0;

    constructor(template: ExerciseTemplate) {
        this.template = template;
    }

    start(): void {
        this.startTime = Date.now();
        this.eventLog = [];
        this.ruleOccurrences = new Map();
    }

    stop(): void {
        this.endTime = Date.now();
    }

    /** Record an event and calculate score impact */
    recordEvent(eventType: string, step: number, simTime: number): number {
        this.eventLog.push({ event: eventType, step, time: simTime });
        let scoreDelta = 0;

        // Check scoring rules
        for (const rule of this.template.scoring.rules) {
            if (rule.event === eventType) {
                const occurrences = this.ruleOccurrences.get(rule.id) || 0;
                if (!rule.maxOccurrences || occurrences < rule.maxOccurrences) {
                    scoreDelta += rule.points;
                    this.ruleOccurrences.set(rule.id, occurrences + 1);
                }
            }
        }

        // Check penalties
        for (const penalty of this.template.scoring.penalties) {
            if (penalty.event === eventType) {
                const occurrences = this.ruleOccurrences.get(penalty.id) || 0;
                scoreDelta += penalty.points; // penalty.points is negative
                this.ruleOccurrences.set(penalty.id, occurrences + 1);
            }
        }

        return scoreDelta;
    }

    /** Calculate final score (deterministic — same events = same score) */
    calculateScore(): ScoreResult {
        const timeSpent = (this.endTime - this.startTime) / 1000;
        let totalScore = 0;
        const breakdown: ScoreBreakdown[] = [];

        // Sum up rule scores
        for (const rule of this.template.scoring.rules) {
            const occurrences = this.ruleOccurrences.get(rule.id) || 0;
            const pointsEarned = occurrences * rule.points;
            totalScore += pointsEarned;
            if (occurrences > 0) {
                breakdown.push({
                    ruleId: rule.id,
                    ruleName: rule.name,
                    occurrences,
                    pointsEarned,
                });
            }
        }

        // Sum up penalties
        for (const penalty of this.template.scoring.penalties) {
            const occurrences = this.ruleOccurrences.get(penalty.id) || 0;
            const pointsEarned = occurrences * penalty.points;
            totalScore += pointsEarned;
            if (occurrences > 0) {
                breakdown.push({
                    ruleId: penalty.id,
                    ruleName: penalty.name,
                    occurrences,
                    pointsEarned,
                });
            }
        }

        // Apply bonuses (simplified — production would evaluate conditions)
        for (const bonus of this.template.scoring.bonuses) {
            // Bonus evaluation would go here
        }

        // Clamp to [0, maxScore]
        totalScore = Math.max(0, Math.min(totalScore, this.template.scoring.maxScore));

        return {
            totalScore,
            maxScore: this.template.scoring.maxScore,
            passed: totalScore >= this.template.scoring.passingScore,
            percentage: (totalScore / this.template.scoring.maxScore) * 100,
            timeSpent,
            breakdown,
            events: this.eventLog.map(e => e.event),
        };
    }

    /** Serialize scoring state (for save/resume) */
    serializeState(): any {
        return {
            eventLog: this.eventLog,
            ruleOccurrences: [...this.ruleOccurrences.entries()],
            startTime: this.startTime,
            endTime: this.endTime,
        };
    }
}
