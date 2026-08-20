/**
 * Fantasy VM Asset Pipeline
 * 
 * Automated import → process → optimize → platform-specific output
 * 
 * Design principles:
 * - Zero manual steps: creator imports, pipeline handles everything
 * - Platform-aware: same source → optimal output per target
 * - Budget-enforced: exercises have performance budgets, pipeline enforces them
 * - Metadata-rich: every asset tagged for AI generation layer
 * 
 * This is what separates "game dev tool" from "B2B training authoring tool."
 * B2B creators don't know what ASTC is. They shouldn't have to.
 */

import { _decorator, Component, Asset, ImageAsset, Texture2D, SpriteFrame } from 'cc';

// ═══════════════════════════════════════════════════════════════
// ASSET METADATA — Tagged for generation layer discovery
// ═══════════════════════════════════════════════════════════════

export interface AssetMetadata {
    id: string;
    name: string;
    type: 'model' | 'texture' | 'audio' | 'animation' | 'prefab' | 'material';
    sourceFormat: string;       // Original file format
    tags: string[];             // Semantic tags for AI discovery
    category: string;           // 'character' | 'environment' | 'prop' | 'ui' | 'effect'
    polyCount?: number;         // For 3D models
    textureSize?: { w: number; h: number };
    duration?: number;          // For audio/animation
    fileSize: number;           // Bytes (source file)
    optimizedSize: number;      // Bytes (after pipeline)
    platforms: PlatformSpecific[];
    lodLevels?: LODLevel[];
    collisionMesh?: boolean;
    importedAt: number;
    version: number;
}

export interface PlatformSpecific {
    platform: 'web' | 'ios' | 'android' | 'windows' | 'mac';
    format: string;             // 'astc' | 'etc2' | 'bc7' | 'basis' | 'mp3' | 'ogg'
    size: number;               // Bytes
    dimensions?: { w: number; h: number };
    quality: number;            // 0-1 normalized quality score
}

export interface LODLevel {
    level: number;              // 0 = highest detail
    polyCount: number;
    screenSize: number;         // Minimum screen coverage to use this LOD
    distance: number;           // Distance from camera to switch
}

// ═══════════════════════════════════════════════════════════════
// PERFORMANCE BUDGET — Enforced per exercise
// ═══════════════════════════════════════════════════════════════

export interface PerformanceBudget {
    maxDrawCalls: number;
    maxTextureMemory: number;    // MB
    maxTriangleCount: number;
    maxAudioMemory: number;      // MB
    targetFPS: number;
    targetLoadTime: number;      // Seconds
}

export const BUDGETS: Record<string, PerformanceBudget> = {
    web: {
        maxDrawCalls: 100,
        maxTextureMemory: 64,
        maxTriangleCount: 100000,
        maxAudioMemory: 8,
        targetFPS: 60,
        targetLoadTime: 3,
    },
    mobile: {
        maxDrawCalls: 50,
        maxTextureMemory: 32,
        maxTriangleCount: 50000,
        maxAudioMemory: 4,
        targetFPS: 30,
        targetLoadTime: 5,
    },
    desktop: {
        maxDrawCalls: 200,
        maxTextureMemory: 128,
        maxTriangleCount: 200000,
        maxAudioMemory: 16,
        targetFPS: 60,
        targetLoadTime: 2,
    },
};

// ═══════════════════════════════════════════════════════════════
// IMPORT PROCESSOR — Handles raw file ingestion
// ═══════════════════════════════════════════════════════════════

export interface ImportResult {
    success: boolean;
    assetId: string;
    metadata: AssetMetadata;
    warnings: string[];
    errors: string[];
}

export class AssetImporter {
    private assetRegistry: Map<string, AssetMetadata> = new Map();
    private tagIndex: Map<string, Set<string>> = new Map(); // tag -> assetIds

    /** Import a file and auto-detect type, generate metadata */
    async importFile(
        fileData: ArrayBuffer,
        fileName: string,
        mimeType: string
    ): Promise<ImportResult> {
        const warnings: string[] = [];
        const errors: string[] = [];
        const assetId = this.generateAssetId(fileName);

        // Auto-detect type from extension/mime
        const type = this.detectAssetType(fileName, mimeType);
        if (!type) {
            return {
                success: false,
                assetId,
                metadata: null as any,
                warnings,
                errors: [`Unsupported file format: ${fileName} (${mimeType})`],
            };
        }

        // Auto-generate tags from filename and content
        const tags = this.autoTag(fileName, type);

        // Build metadata
        const metadata: AssetMetadata = {
            id: assetId,
            name: fileName,
            type,
            sourceFormat: this.getExtension(fileName),
            tags,
            category: this.inferCategory(fileName, tags),
            fileSize: fileData.byteLength,
            optimizedSize: 0,
            platforms: [],
            importedAt: Date.now(),
            version: 1,
        };

        // Type-specific processing
        switch (type) {
            case 'texture':
                await this.processTexture(fileData, metadata, warnings, errors);
                break;
            case 'model':
                await this.processModel(fileData, metadata, warnings, errors);
                break;
            case 'audio':
                await this.processAudio(fileData, metadata, warnings, errors);
                break;
        }

        // Register in index
        this.registerAsset(metadata);

        return {
            success: errors.length === 0,
            assetId,
            metadata,
            warnings,
            errors,
        };
    }

    private async processTexture(
        data: ArrayBuffer,
        meta: AssetMetadata,
        warnings: string[],
        errors: string[]
    ): Promise<void> {
        // Check dimensions
        const dims = this.getImageDimensions(data);
        if (dims) {
            meta.textureSize = dims;

            // Warn if not power-of-two (performance impact)
            if (!this.isPowerOfTwo(dims.w) || !this.isPowerOfTwo(dims.h)) {
                warnings.push(`Texture dimensions ${dims.w}x${dims.h} are not power-of-two. Will be padded during optimization.`);
            }

            // Warn if very large
            if (dims.w > 2048 || dims.h > 2048) {
                warnings.push(`Large texture (${dims.w}x${dims.h}). Will be downscaled for mobile targets.`);
            }
        }

        // Estimate poly count (textures don't have this)
        meta.polyCount = undefined;
    }

    private async processModel(
        data: ArrayBuffer,
        meta: AssetMetadata,
        warnings: string[],
        errors: string[]
    ): Promise<void> {
        // Parse GLTF/FBX to extract poly count
        const polyCount = this.estimatePolyCount(data);
        meta.polyCount = polyCount;

        if (polyCount > 50000) {
            warnings.push(`High poly count (${polyCount}). LOD generation recommended.`);
        }

        // Check for existing collision mesh
        meta.collisionMesh = false; // Will be auto-generated
    }

    private async processAudio(
        data: ArrayBuffer,
        meta: AssetMetadata,
        warnings: string[],
        errors: string[]
    ): Promise<void> {
        // Estimate duration from file size (rough)
        meta.duration = data.byteLength / 176400; // ~176KB per second for CD quality

        if (meta.duration && meta.duration > 60) {
            warnings.push(`Long audio (${meta.duration.toFixed(1)}s). Consider streaming for web target.`);
        }
    }

    private registerAsset(meta: AssetMetadata): void {
        this.assetRegistry.set(meta.id, meta);

        // Index by tags
        for (const tag of meta.tags) {
            if (!this.tagIndex.has(tag)) {
                this.tagIndex.set(tag, new Set());
            }
            this.tagIndex.get(tag)!.add(meta.id);
        }
    }

    /** Search assets by tags (used by generation layer) */
    searchByTags(tags: string[], matchAll: boolean = false): AssetMetadata[] {
        if (tags.length === 0) return [];

        const sets = tags.map(t => this.tagIndex.get(t) || new Set<string>());
        
        let resultIds: Set<string>;
        if (matchAll) {
            // Intersection: asset must have ALL tags
            resultIds = sets.reduce((acc, set) => {
                return new Set([...acc].filter(x => set.has(x)));
            });
        } else {
            // Union: asset can have ANY tag
            resultIds = sets.reduce((acc, set) => {
                return new Set([...acc, ...set]);
            });
        }

        return [...resultIds].map(id => this.assetRegistry.get(id)!).filter(Boolean);
    }

    /** Get all assets of a category */
    getByCategory(category: string): AssetMetadata[] {
        return [...this.assetRegistry.values()].filter(a => a.category === category);
    }

    /** Get asset by ID */
    getAsset(id: string): AssetMetadata | undefined {
        return this.assetRegistry.get(id);
    }

    /** Get all registered assets */
    getAllAssets(): AssetMetadata[] {
        return [...this.assetRegistry.values()];
    }

    // ─── Helpers ───────────────────────────────────────────────

    private generateAssetId(fileName: string): string {
        const ext = this.getExtension(fileName);
        const base = fileName.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9]/g, '_');
        return `${base}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    }

    private detectAssetType(fileName: string, mimeType: string): AssetMetadata['type'] | null {
        const ext = this.getExtension(fileName).toLowerCase();
        const typeMap: Record<string, AssetMetadata['type']> = {
            'png': 'texture', 'jpg': 'texture', 'jpeg': 'texture', 'webp': 'texture',
            'tga': 'texture', 'bmp': 'texture', 'gif': 'texture',
            'gltf': 'model', 'glb': 'model', 'fbx': 'model', 'obj': 'model',
            'mp3': 'audio', 'wav': 'audio', 'ogg': 'audio', 'm4a': 'audio',
            'prefab': 'prefab',
        };
        return typeMap[ext] || null;
    }

    private autoTag(fileName: string, type: AssetMetadata['type']): string[] {
        const tags: string[] = [type];
        const lower = fileName.toLowerCase();

        // Semantic tags from filename
        const semanticMap: Record<string, string[]> = {
            'warehouse': ['indoor', 'industrial', 'workplace'],
            'office': ['indoor', 'workplace', 'corporate'],
            'hospital': ['indoor', 'medical', 'healthcare'],
            'outdoor': ['outdoor', 'nature'],
            'character': ['character', 'person', 'human'],
            'worker': ['character', 'worker', 'employee'],
            'forklift': ['vehicle', 'industrial', 'hazard'],
            'sprite': ['2d', 'ui'],
            'button': ['ui', 'interactive'],
            'background': ['environment', 'background'],
            'music': ['audio', 'background'],
            'sfx': ['audio', 'effect'],
            'alert': ['audio', 'ui', 'feedback'],
        };

        for (const [keyword, keywordTags] of Object.entries(semanticMap)) {
            if (lower.includes(keyword)) {
                tags.push(...keywordTags);
            }
        }

        return [...new Set(tags)];
    }

    private inferCategory(fileName: string, tags: string[]): AssetMetadata['category'] {
        if (tags.includes('character')) return 'character';
        if (tags.includes('environment') || tags.includes('background')) return 'environment';
        if (tags.includes('ui')) return 'ui';
        if (tags.includes('effect')) return 'effect';
        return 'prop';
    }

    private getExtension(fileName: string): string {
        return fileName.split('.').pop() || '';
    }

    private isPowerOfTwo(n: number): boolean {
        return n > 0 && (n & (n - 1)) === 0;
    }

    private getImageDimensions(data: ArrayBuffer): { w: number; h: number } | null {
        // Simplified — production would parse actual image headers
        // PNG: bytes 16-24 contain width/height
        // JPEG: requires segment parsing
        return null; // Placeholder
    }

    private estimatePolyCount(data: ArrayBuffer): number {
        // Simplified — production would parse mesh data
        return 0; // Placeholder
    }
}

// ═══════════════════════════════════════════════════════════════
// PLATFORM OPTIMIZER — Generates platform-specific outputs
// ═══════════════════════════════════════════════════════════════

export class PlatformOptimizer {
    /** Generate all platform variants for an asset */
    optimizeForAllPlatforms(
        sourceData: ArrayBuffer,
        metadata: AssetMetadata,
        targetPlatforms: ('web' | 'ios' | 'android' | 'windows' | 'mac')[]
    ): PlatformSpecific[] {
        const results: PlatformSpecific[] = [];

        for (const platform of targetPlatforms) {
            results.push(this.optimizeForPlatform(sourceData, metadata, platform));
        }

        metadata.platforms = results;
        return results;
    }

    private optimizeForPlatform(
        sourceData: ArrayBuffer,
        metadata: AssetMetadata,
        platform: 'web' | 'ios' | 'android' | 'windows' | 'mac'
    ): PlatformSpecific {
        const budget = BUDGETS[platform === 'ios' || platform === 'android' ? 'mobile' : platform === 'web' ? 'web' : 'desktop'];

        switch (metadata.type) {
            case 'texture':
                return this.optimizeTexture(sourceData, metadata, platform, budget);
            case 'model':
                return this.optimizeModel(sourceData, metadata, platform, budget);
            case 'audio':
                return this.optimizeAudio(sourceData, metadata, platform, budget);
            default:
                return {
                    platform,
                    format: metadata.sourceFormat,
                    size: sourceData.byteLength,
                    quality: 1.0,
                };
        }
    }

    private optimizeTexture(
        data: ArrayBuffer,
        meta: AssetMetadata,
        platform: string,
        budget: PerformanceBudget
    ): PlatformSpecific {
        // Platform-specific texture format selection
        const formatMap: Record<string, string> = {
            web: 'basis',       // Basis Universal — smallest, transcodes at runtime
            ios: 'astc',        // ASTC — native on all iOS since A8
            android: 'etc2',    // ETC2 — universal Android support
            windows: 'bc7',     // BC7 — highest quality desktop
            mac: 'bc7',         // BC7 — highest quality desktop
        };

        // Calculate target dimensions based on platform budget
        let targetW = meta.textureSize?.w || 512;
        let targetH = meta.textureSize?.h || 512;

        if (platform === 'ios' || platform === 'android') {
            // Cap mobile textures at 1024
            if (targetW > 1024) { targetW = 1024; targetH = Math.round(targetH * 1024 / targetW); }
            if (targetH > 1024) { targetH = 1024; targetW = Math.round(targetW * 1024 / targetH); }
        }

        // Estimate compressed size (rough: ~1 byte per pixel for block compression)
        const estimatedSize = (targetW * targetH) / 2; // 2:1 compression ratio avg

        return {
            platform: platform as any,
            format: formatMap[platform] || 'png',
            size: estimatedSize,
            dimensions: { w: targetW, h: targetH },
            quality: platform === 'web' ? 0.85 : platform === 'ios' || platform === 'android' ? 0.75 : 0.95,
        };
    }

    private optimizeModel(
        data: ArrayBuffer,
        meta: AssetMetadata,
        platform: string,
        budget: PerformanceBudget
    ): PlatformSpecific {
        // Generate LOD chain
        const lods: LODLevel[] = [
            { level: 0, polyCount: meta.polyCount || 10000, screenSize: 0.5, distance: 0 },
            { level: 1, polyCount: Math.round((meta.polyCount || 10000) * 0.5), screenSize: 0.2, distance: 10 },
            { level: 2, polyCount: Math.round((meta.polyCount || 10000) * 0.1), screenSize: 0.05, distance: 30 },
        ];

        meta.lodLevels = lods;

        // Mobile gets fewer triangles
        const targetPolys = (platform === 'ios' || platform === 'android')
            ? Math.min(meta.polyCount || 10000, budget.maxTriangleCount)
            : meta.polyCount || 10000;

        return {
            platform: platform as any,
            format: 'glb', // GLTF binary — universal
            size: targetPolys * 32, // ~32 bytes per triangle (position + normal + uv)
            quality: targetPolys / (meta.polyCount || 1),
        };
    }

    private optimizeAudio(
        data: ArrayBuffer,
        meta: AssetMetadata,
        platform: string,
        budget: PerformanceBudget
    ): PlatformSpecific {
        const formatMap: Record<string, string> = {
            web: 'ogg',         // OGG Vorbis — best web support
            ios: 'm4a',         // AAC — native iOS
            android: 'ogg',     // OGG — best Android support
            windows: 'mp3',     // MP3 — universal
            mac: 'm4a',         // AAC — native macOS
        };

        // Estimate compressed size (~10:1 compression)
        const estimatedSize = data.byteLength / 10;

        return {
            platform: platform as any,
            format: formatMap[platform] || 'mp3',
            size: estimatedSize,
            quality: 0.9,
        };
    }
}

// ═══════════════════════════════════════════════════════════════
// BUDGET ENFORCER — Validates exercise stays within performance budget
// ═══════════════════════════════════════════════════════════════

export interface BudgetReport {
    platform: string;
    withinBudget: boolean;
    drawCalls: { current: number; max: number };
    textureMemory: { current: number; max: number };
    triangleCount: { current: number; max: number };
    audioMemory: { current: number; max: number };
    estimatedLoadTime: { current: number; max: number };
    violations: string[];
    recommendations: string[];
}

export class BudgetEnforcer {
    /** Check if an exercise's assets are within budget for a platform */
    checkBudget(assets: AssetMetadata[], platform: 'web' | 'mobile' | 'desktop'): BudgetReport {
        const budget = BUDGETS[platform];
        const violations: string[] = [];
        const recommendations: string[] = [];

        // Sum up resource usage
        let totalTextureMemory = 0;
        let totalTriangleCount = 0;
        let totalAudioMemory = 0;
        let estimatedDrawCalls = 0;

        for (const asset of assets) {
            const platformData = asset.platforms.find(p => {
                if (platform === 'mobile') return p.platform === 'ios' || p.platform === 'android';
                return p.platform === platform;
            });

            if (platformData) {
                if (asset.type === 'texture') {
                    totalTextureMemory += platformData.size;
                    estimatedDrawCalls++;
                }
                if (asset.type === 'model') {
                    totalTriangleCount += asset.polyCount || 0;
                    estimatedDrawCalls++;
                }
                if (asset.type === 'audio') {
                    totalAudioMemory += platformData.size;
                }
            }
        }

        // Check violations
        if (estimatedDrawCalls > budget.maxDrawCalls) {
            violations.push(`Draw calls (${estimatedDrawCalls}) exceed budget (${budget.maxDrawCalls}). Use texture atlasing.`);
        }
        if (totalTextureMemory > budget.maxTextureMemory * 1024 * 1024) {
            violations.push(`Texture memory (${(totalTextureMemory / 1024 / 1024).toFixed(1)}MB) exceeds budget (${budget.maxTextureMemory}MB).`);
        }
        if (totalTriangleCount > budget.maxTriangleCount) {
            violations.push(`Triangle count (${totalTriangleCount}) exceeds budget (${budget.maxTriangleCount}). Generate LODs.`);
        }

        // Recommendations
        if (estimatedDrawCalls > budget.maxDrawCalls * 0.8) {
            recommendations.push('Consider texture atlasing to reduce draw calls.');
        }
        if (totalTextureMemory > budget.maxTextureMemory * 1024 * 1024 * 0.8) {
            recommendations.push('Consider reducing texture resolutions for mobile.');
        }

        // Estimate load time (rough: 1MB per second on mobile, 5MB/s on desktop/web)
        const totalSize = totalTextureMemory + totalAudioMemory;
        const loadSpeed = platform === 'mobile' ? 1024 * 1024 : 5 * 1024 * 1024;
        const estimatedLoadTime = totalSize / loadSpeed;

        return {
            platform,
            withinBudget: violations.length === 0,
            drawCalls: { current: estimatedDrawCalls, max: budget.maxDrawCalls },
            textureMemory: { current: totalTextureMemory, max: budget.maxTextureMemory * 1024 * 1024 },
            triangleCount: { current: totalTriangleCount, max: budget.maxTriangleCount },
            audioMemory: { current: totalAudioMemory, max: budget.maxAudioMemory * 1024 * 1024 },
            estimatedLoadTime: { current: estimatedLoadTime, max: budget.targetLoadTime },
            violations,
            recommendations,
        };
    }
}
