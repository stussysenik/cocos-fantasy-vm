/**
 * Fantasy VM Kernel — Deterministic Simulation Core
 * 
 * Architecture inspired by Lean4's trusted kernel philosophy:
 * - Every computation is pure: same input → same output, always
 * - Fixed-point arithmetic eliminates cross-platform float drift
 * - Fixed-timestep simulation ensures identical behavior on all devices
 * - Seed-locked RNG guarantees reproducible randomness
 * - Event queue is strictly ordered for deterministic replay
 * 
 * This kernel wraps Cocos Creator's engine loop with determinism guarantees.
 * Everything built on top (asset pipeline, generation, B2B features) inherits
 * these properties automatically.
 */

import { _decorator, Component, director, game, Game } from 'cc';

// ═══════════════════════════════════════════════════════════════
// FIXED-POINT ARITHMETIC
// Eliminates floating-point divergence across platforms
// ═══════════════════════════════════════════════════════════════

export const FP_SHIFT = 16;
export const FP_ONE = 1 << FP_SHIFT;
export const FP_HALF = 1 << (FP_SHIFT - 1);

/** Convert float to fixed-point integer representation */
export function fpFromFloat(n: number): number {
    return Math.round(n * FP_ONE);
}

/** Convert fixed-point back to float (for rendering only) */
export function fpToFloat(n: number): number {
    return n / FP_ONE;
}

/** Fixed-point multiply */
export function fpMul(a: number, b: number): number {
    return (a * b) >> FP_SHIFT;
}

/** Fixed-point divide */
export function fpDiv(a: number, b: number): number {
    return (a << FP_SHIFT) / b;
}

/** Fixed-point sqrt (integer method) */
export function fpSqrt(n: number): number {
    if (n <= 0) return 0;
    let x = n << FP_SHIFT;
    let y = (x + 1) >> 1;
    while (y < x) {
        x = y;
        y = (x + fpDiv(n << FP_SHIFT, x)) >> 1;
    }
    return x;
}

/** Fixed-point abs */
export function fpAbs(n: number): number {
    return n < 0 ? -n : n;
}

// ═══════════════════════════════════════════════════════════════
// DETERMINISTIC RNG (Mulberry32)
// Same seed = same sequence, on every device, forever
// ═══════════════════════════════════════════════════════════════

export class DeterministicRNG {
    private state: number;
    private initialSeed: number;

    constructor(seed: number) {
        this.initialSeed = seed >>> 0;
        this.state = this.initialSeed;
    }

    /** Reset to initial state (for replay) */
    reset(): void {
        this.state = this.initialSeed;
    }

    /** Get current state (for serialization) */
    getState(): number {
        return this.state;
    }

    /** Set state (for deserialization) */
    setState(s: number): void {
        this.state = s >>> 0;
    }

    /** Get seed */
    getSeed(): number {
        return this.initialSeed;
    }

    /** Next random float [0, 1) in fixed-point */
    nextFP(): number {
        this.state = (this.state + 0x6D2B79F5) >>> 0;
        let t = this.state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296 * FP_ONE | 0;
    }

    /** Next random float [0, 1) for rendering */
    nextFloat(): number {
        return fpToFloat(this.nextFP());
    }

    /** Next random integer [min, max] inclusive */
    nextInt(min: number, max: number): number {
        return Math.floor(this.nextFloat() * (max - min + 1)) + min;
    }

    /** Pick random element from array */
    pick<T>(arr: T[]): T {
        return arr[this.nextInt(0, arr.length - 1)];
    }

    /** Shuffle array in-place (Fisher-Yates) */
    shuffle<T>(arr: T[]): T[] {
        for (let i = arr.length - 1; i > 0; i--) {
            const j = this.nextInt(0, i);
            [arr[i], arr[j]] = [arr[j], arr[i]];
        }
        return arr;
    }
}

// ═══════════════════════════════════════════════════════════════
// FIXED TIMESTEP GAME LOOP
// Decouples simulation rate from render rate for determinism
// ═══════════════════════════════════════════════════════════════

export interface TimestepConfig {
    fixedDeltaTime: number;    // Simulation step in seconds (e.g., 1/60)
    maxAccumulator: number;    // Max steps per frame (prevents spiral of death)
    maxFrameTime: number;      // Max frame time before clamp (in seconds)
}

export const DEFAULT_TIMESTEP: TimestepConfig = {
    fixedDeltaTime: 1 / 60,
    maxAccumulator: 5,
    maxFrameTime: 0.25,
};

export class FixedTimestepLoop {
    private config: TimestepConfig;
    private accumulator: number = 0;
    private simulationTime: number = 0;
    private stepCount: number = 0;
    private running: boolean = false;

    /** Called every fixed step (deterministic logic goes here) */
    onStep: ((dt: number) => void) | null = null;

    /** Called every frame (rendering, visual updates) */
    onFrame: ((alpha: number) => void) | null = null;

    constructor(config: TimestepConfig = DEFAULT_TIMESTEP) {
        this.config = config;
    }

    start(): void {
        this.running = true;
        this.accumulator = 0;
        this.simulationTime = 0;
        this.stepCount = 0;
    }

    stop(): void {
        this.running = false;
    }

    /** Advance the loop. Call once per frame with elapsed time. */
    tick(frameTime: number): void {
        if (!this.running) return;

        // Clamp frame time to prevent spiral of death
        const clamped = Math.min(frameTime, this.config.maxFrameTime);
        this.accumulator += clamped;

        let steps = 0;
        while (this.accumulator >= this.config.fixedDeltaTime && steps < this.config.maxAccumulator) {
            this.stepCount++;
            this.simulationTime += this.config.fixedDeltaTime;
            if (this.onStep) {
                this.onStep(this.config.fixedDeltaTime);
            }
            this.accumulator -= this.config.fixedDeltaTime;
            steps++;
        }

        // If we hit the accumulator cap, drop the remainder
        if (steps >= this.config.maxAccumulator) {
            this.accumulator = 0;
        }

        // Alpha = interpolation factor between previous and current state
        const alpha = this.accumulator / this.config.fixedDeltaTime;
        if (this.onFrame) {
            this.onFrame(alpha);
        }
    }

    getSimulationTime(): number { return this.simulationTime; }
    getStepCount(): number { return this.stepCount; }
    isRunning(): boolean { return this.running; }

    /** Serialize loop state for save/replay */
    serialize(): { simulationTime: number; stepCount: number; accumulator: number } {
        return {
            simulationTime: this.simulationTime,
            stepCount: this.stepCount,
            accumulator: this.accumulator,
        };
    }

    deserialize(data: { simulationTime: number; stepCount: number; accumulator: number }): void {
        this.simulationTime = data.simulationTime;
        this.stepCount = data.stepCount;
        this.accumulator = data.accumulator;
    }
}

// ═══════════════════════════════════════════════════════════════
// EVENT SYSTEM — Strictly ordered, serializable, replayable
// ═══════════════════════════════════════════════════════════════

export interface SimulationEvent {
    type: string;
    timestamp: number;      // Simulation time when event occurred
    step: number;           // Step number when event occurred
    payload: Record<string, any>;
    hash: string;           // Integrity hash for verification
}

export class EventQueue {
    private events: SimulationEvent[] = [];
    private eventHandlers: Map<string, ((e: SimulationEvent) => void)[]> = new Map();
    private stepCount: number = 0;
    private simTime: number = 0;

    /** Register an event handler */
    on(type: string, handler: (e: SimulationEvent) => void): void {
        if (!this.eventHandlers.has(type)) {
            this.eventHandlers.set(type, []);
        }
        this.eventHandlers.get(type)!.push(handler);
    }

    /** Emit an event (queued for ordered processing) */
    emit(type: string, payload: Record<string, any> = {}): SimulationEvent {
        const event: SimulationEvent = {
            type,
            timestamp: this.simTime,
            step: this.stepCount,
            payload,
            hash: this.computeHash(type, payload),
        };
        this.events.push(event);

        // Fire handlers immediately (deterministic since step is fixed)
        const handlers = this.eventHandlers.get(type);
        if (handlers) {
            for (const h of handlers) h(event);
        }

        return event;
    }

    /** Advance time (called by FixedTimestepLoop) */
    advanceTime(dt: number): void {
        this.simTime += dt;
        this.stepCount++;
    }

    /** Get all events (for replay serialization) */
    getEvents(): SimulationEvent[] {
        return [...this.events];
    }

    /** Get events since a specific step (for partial replay) */
    getEventsSince(step: number): SimulationEvent[] {
        return this.events.filter(e => e.step >= step);
    }

    /** Verify event chain integrity */
    verifyIntegrity(): boolean {
        for (const event of this.events) {
            const expectedHash = this.computeHash(event.type, event.payload);
            if (event.hash !== expectedHash) return false;
        }
        return true;
    }

    private computeHash(type: string, payload: Record<string, any>): string {
        // Simple deterministic hash — production would use proper hash
        const str = type + JSON.stringify(payload);
        let hash = 0;
        for (let i = 0; i < str.length; i++) {
            const char = str.charCodeAt(i);
            hash = ((hash << 5) - hash + char) | 0;
        }
        return hash.toString(16);
    }

    reset(): void {
        this.events = [];
        this.stepCount = 0;
        this.simTime = 0;
    }

    serialize(): { events: SimulationEvent[]; stepCount: number; simTime: number } {
        return {
            events: this.events,
            stepCount: this.stepCount,
            simTime: this.simTime,
        };
    }

    deserialize(data: { events: SimulationEvent[]; stepCount: number; simTime: number }): void {
        this.events = data.events;
        this.stepCount = data.stepCount;
        this.simTime = data.simTime;
    }
}

// ═══════════════════════════════════════════════════════════════
// STATE MACHINE — Explicit transitions only, no hidden state
// ═══════════════════════════════════════════════════════════════

export interface StateTransition {
    from: string;
    to: string;
    condition: () => boolean;
    onTransition?: () => void;
}

export class DeterministicStateMachine {
    private currentState: string;
    private transitions: StateTransition[] = [];
    private stateHistory: { state: string; step: number; time: number }[] = [];
    private stepCount: number = 0;
    private simTime: number = 0;

    constructor(initialState: string) {
        this.currentState = initialState;
        this.stateHistory.push({ state: initialState, step: 0, time: 0 });
    }

    addTransition(t: StateTransition): void {
        this.transitions.push(t);
    }

    /** Evaluate transitions (called once per fixed step) */
    update(): void {
        for (const t of this.transitions) {
            if (t.from === this.currentState && t.condition()) {
                this.currentState = t.to;
                this.stateHistory.push({
                    state: t.to,
                    step: this.stepCount,
                    time: this.simTime,
                });
                if (t.onTransition) t.onTransition();
                break; // Only one transition per step (deterministic priority)
            }
        }
    }

    advanceTime(dt: number): void {
        this.simTime += dt;
        this.stepCount++;
    }

    getState(): string { return this.currentState; }
    getHistory() { return [...this.stateHistory]; }

    serialize(): { currentState: string; stateHistory: typeof this.stateHistory; stepCount: number; simTime: number } {
        return {
            currentState: this.currentState,
            stateHistory: this.stateHistory,
            stepCount: this.stepCount,
            simTime: this.simTime,
        };
    }

    deserialize(data: ReturnType<typeof this.serialize>): void {
        this.currentState = data.currentState;
        this.stateHistory = data.stateHistory;
        this.stepCount = data.stepCount;
        this.simTime = data.simTime;
    }
}

// ═══════════════════════════════════════════════════════════════
// SCENE STATE SNAPSHOT — Binary serialization for save/replay
// ═══════════════════════════════════════════════════════════════

export interface SceneSnapshot {
    version: number;         // Kernel version (for compatibility)
    seed: number;            // RNG seed
    simTime: number;         // Total simulation time
    stepCount: number;       // Total steps executed
    stateMachine: any;       // Serialized state machine
    eventQueue: any;         // Serialized event queue
    custom: Record<string, any>; // Exercise-specific state
}

export class SnapshotManager {
    private static readonly VERSION = 1;
    private snapshots: SceneSnapshot[] = [];
    private maxSnapshots: number;

    constructor(maxSnapshots: number = 300) {
        // 300 snapshots = ~5 minutes at 1 snapshot/second
        this.maxSnapshots = maxSnapshots;
    }

    capture(seed: number, simTime: number, stepCount: number, 
            stateMachine: any, eventQueue: any, custom: Record<string, any>): SceneSnapshot {
        const snapshot: SceneSnapshot = {
            version: SnapshotManager.VERSION,
            seed,
            simTime,
            stepCount,
            stateMachine: stateMachine.serialize(),
            eventQueue: eventQueue.serialize(),
            custom,
        };

        this.snapshots.push(snapshot);
        if (this.snapshots.length > this.maxSnapshots) {
            this.snapshots.shift();
        }

        return snapshot;
    }

    /** Get snapshot closest to a given simulation time */
    getAtTime(time: number): SceneSnapshot | null {
        if (this.snapshots.length === 0) return null;
        let closest = this.snapshots[0];
        let minDiff = Math.abs(time - closest.simTime);
        for (const s of this.snapshots) {
            const diff = Math.abs(time - s.simTime);
            if (diff < minDiff) {
                minDiff = diff;
                closest = s;
            }
        }
        return closest;
    }

    /** Get all snapshots (for replay export) */
    getAll(): SceneSnapshot[] {
        return [...this.snapshots];
    }

    clear(): void {
        this.snapshots = [];
    }

    getCount(): number {
        return this.snapshots.length;
    }
}

// ═══════════════════════════════════════════════════════════════
// MAIN KERNEL COMPONENT — Mount on a scene root node
// ═══════════════════════════════════════════════════════════════

const { ccclass, property } = _decorator;

@ccclass('FantasyVMKernel')
export class FantasyVMKernel extends Component {
    @property
    seed: number = 12345;

    @property
    fixedDeltaTime: number = 1 / 60;

    @property
    enableSnapshots: boolean = true;

    @property
    snapshotInterval: number = 1.0; // Seconds between snapshots

    private timestepLoop: FixedTimestepLoop;
    private rng: DeterministicRNG;
    private events: EventQueue;
    private snapshots: SnapshotManager;
    private snapshotTimer: number = 0;
    private exerciseState: Record<string, any> = {};

    // Public accessors
    get RNG(): DeterministicRNG { return this.rng; }
    get Events(): EventQueue { return this.events; }
    get Snapshots(): SnapshotManager { return this.snapshots; }
    get SimulationTime(): number { return this.timestepLoop.getSimulationTime(); }
    get StepCount(): number { return this.timestepLoop.getStepCount(); }

    onLoad(): void {
        // Seed from exercise config or generate deterministic seed
        this.rng = new DeterministicRNG(this.seed);
        this.events = new EventQueue();
        this.snapshots = new SnapshotManager();
        this.timestepLoop = new FixedTimestepLoop({
            fixedDeltaTime: this.fixedDeltaTime,
            maxAccumulator: 5,
            maxFrameTime: 0.25,
        });

        // Wire up the deterministic step
        this.timestepLoop.onStep = (dt) => {
            this.onFixedStep(dt);
        };

        this.timestepLoop.onFrame = (alpha) => {
            this.onRenderFrame(alpha);
        };

        this.timestepLoop.start();

        // Register kernel-level events
        this.events.on('kernel:step', (e) => {
            this.events.advanceTime(this.fixedDeltaTime);
        });
    }

    update(deltaTime: number): void {
        // Feed Cocos's variable delta time into fixed timestep loop
        this.timestepLoop.tick(deltaTime);

        // Periodic snapshots
        if (this.enableSnapshots) {
            this.snapshotTimer += deltaTime;
            if (this.snapshotTimer >= this.snapshotInterval) {
                this.snapshotTimer = 0;
                this.takeSnapshot();
            }
        }
    }

    /** Override this in exercise-specific scripts */
    protected onFixedStep(dt: number): void {
        // Exercise logic goes here — called at fixed 60Hz
        // This is where B2B compliance happens: every step is deterministic
    }

    /** Override this for visual interpolation */
    protected onRenderFrame(alpha: number): void {
        // Visual updates, interpolation between fixed states
        // Never put simulation logic here — rendering only
    }

    private takeSnapshot(): void {
        this.snapshots.capture(
            this.seed,
            this.SimulationTime,
            this.StepCount,
            { currentState: '', stateHistory: [], stepCount: 0, simTime: 0 }, // Placeholder
            this.events.serialize(),
            { ...this.exerciseState }
        );
    }

    /** Set exercise-specific state (tracked in snapshots) */
    setExerciseState(key: string, value: any): void {
        this.exerciseState[key] = value;
    }

    getExerciseState(key: string): any {
        return this.exerciseState[key];
    }

    /** Get full kernel state for serialization (save/load) */
    serializeKernelState(): {
        seed: number;
        simTime: number;
        stepCount: number;
        exerciseState: Record<string, any>;
        rngState: number;
    } {
        return {
            seed: this.seed,
            simTime: this.SimulationTime,
            stepCount: this.StepCount,
            exerciseState: { ...this.exerciseState },
            rngState: this.rng.getState(),
        };
    }

    /** Restore kernel state (load/replay) */
    deserializeKernelState(data: ReturnType<typeof this.serializeKernelState>): void {
        this.seed = data.seed;
        this.rng = new DeterministicRNG(data.seed);
        this.rng.setState(data.rngState);
        this.exerciseState = { ...data.exerciseState };
    }

    onDestroy(): void {
        this.timestepLoop.stop();
    }
}
