package com.flymap.sim;

import com.flymap.bridge.JsonWriter;
import com.flymap.dsa.MergeSorter;
import com.flymap.dsa.SensoryPriorityQueue;
import com.flymap.dsa.SpatialBST;
import com.flymap.dsa.SpatialNode;
import com.flymap.dsa.StimulusEvent;
import com.flymap.dsa.TelemetryEntry;
import com.flymap.dsa.TelemetryRingBuffer;
import com.flymap.model.BrainRegion;
import com.flymap.model.DsaEventDelta;
import com.flymap.model.FlyState;

/**
 * Thread-safe, deterministic core simulation engine coupling an autonomous fly
 * and multi-stimulus Utility AI to 3 pure-Java DSA structures (SpatialBST,
 * SensoryPriorityQueue, TelemetryRingBuffer) and 2 manual algorithms (BST Search,
 * MergeSort), with learned aversive memory, Nectar Dish perching, and milestone
 * research summaries.
 */
public final class SimulationEngine {
    public static final long DEFAULT_SEED = 42069L;
    private static final double STUMP_CENTER_X = 16.0;
    private static final double STUMP_CENTER_Z = 16.0;
    private static final double EDGE_REPEL_MARGIN = 3.2;
    private static final int CONTOUR_SECTORS = 72;
    private static final int REGION_COUNT = BrainRegion.values().length;
    private static final int MAX_ACTIVE_WORLD_CUES = 16;
    private static final int MAX_RESEARCH_LOG = 5;

    // Exact 72-sector polar playable radii sampled every 5 deg (-pi..+pi) from leveled stump-table.glb
    private static final double[] STUMP_PLAYABLE_RADII = new double[] {
        14.256, 14.369, 14.379, 14.206, 13.801, 13.257, 12.742, 12.428, 12.457, 12.769, 13.106, 13.299,
        13.374, 13.406, 13.416, 13.388, 13.317, 13.244, 13.212, 13.206, 13.190, 13.149, 13.054, 12.866,
        12.557, 12.149, 11.787, 11.683, 11.890, 12.316, 12.887, 13.483, 13.876, 13.950, 13.832, 13.668,
        13.369, 12.780, 12.077, 11.652, 11.682, 12.103, 12.676, 13.079, 13.230, 13.289, 13.392, 13.534,
        13.660, 13.723, 13.640, 13.388, 13.099, 12.886, 12.756, 12.718, 12.755, 12.811, 12.855, 12.857,
        12.776, 12.654, 12.582, 12.619, 12.783, 13.007, 13.194, 13.342, 13.523, 13.744, 13.941, 14.104
    };

    private static final double[] STUMP_VISUAL_EDGE_RADII = new double[] {
        15.306, 15.419, 15.429, 15.256, 14.851, 14.307, 13.792, 13.478, 13.507, 13.819, 14.156, 14.349,
        14.424, 14.456, 14.466, 14.438, 14.367, 14.294, 14.262, 14.256, 14.240, 14.199, 14.104, 13.916,
        13.607, 13.199, 12.837, 12.733, 12.940, 13.366, 13.937, 14.533, 14.926, 15.000, 14.882, 14.718,
        14.419, 13.830, 13.127, 12.702, 12.732, 13.153, 13.726, 14.129, 14.280, 14.339, 14.442, 14.584,
        14.710, 14.773, 14.690, 14.438, 14.149, 13.936, 13.806, 13.768, 13.805, 13.861, 13.905, 13.907,
        13.826, 13.704, 13.632, 13.669, 13.833, 14.057, 14.244, 14.392, 14.573, 14.794, 14.991, 15.154
    };

    public static final class ObstacleDef {
        public final String id;
        public final String label;
        public final String kind;
        public final double cx;
        public final double cz;
        public final double radius;
        public final double height;

        ObstacleDef(String id, String label, String kind, double cx, double cz, double radius, double height) {
            this.id = id;
            this.label = label;
            this.kind = kind;
            this.cx = cx;
            this.cz = cz;
            this.radius = radius;
            this.height = height;
        }
    }

    private static final class ActiveCue {
        final StimulusEvent event;
        int ticksRemaining;
        final int maxTicks;
        int exposureTicks;

        ActiveCue(StimulusEvent event, int maxTicks) {
            this.event = event;
            this.ticksRemaining = maxTicks;
            this.maxTicks = maxTicks;
            this.exposureTicks = 0;
        }

        boolean isThreat() {
            return event.priority >= 70
                || "PREDATOR_SHADOW".equals(event.type)
                || "THERMAL_SPIKE".equals(event.type);
        }
    }

    // 3 color-graded wooden-stump tabletop props (verified clear of the live-edge contour)
    private static final ObstacleDef[] OBSTACLES = new ObstacleDef[] {
        new ObstacleDef("OBS_GLASS", "Tall Water Glass",   "GLASS", 10.5, 11.5, 1.40, 3.60),
        new ObstacleDef("OBS_JUG",   "Glass Honey Jar",    "JUG",   21.8, 11.8, 1.80, 4.20),
        new ObstacleDef("OBS_DISH",  "Ceramic Food Bowl",  "DISH",  16.0, 21.6, 1.75, 0.85)
    };

    private final Object engineLock = new Object();

    private final SpatialBST spatialBst = new SpatialBST();
    private final SensoryPriorityQueue sensoryPq = new SensoryPriorityQueue(64);
    private final TelemetryRingBuffer telemetryRing = new TelemetryRingBuffer(64);
    private final FlyState fly = new FlyState();
    private final DeterministicRng rng = new DeterministicRng(DEFAULT_SEED);

    // Fixed-size raw arrays (zero java.util collections)
    private final ActiveCue[] activeCues = new ActiveCue[MAX_ACTIVE_WORLD_CUES];
    private int activeCueCount = 0;
    private long primaryFocusArrivalSeq = -1;

    private final long[] regionCounts = new long[REGION_COUNT];
    private final double[] regionIntensity = new double[REGION_COUNT];
    // Behavior indices: 0 = EXPLORE, 1 = INVESTIGATE, 2 = ESCAPE, 3 = FEEDING
    private final long[][] actionRegionMatrix = new long[4][REGION_COUNT];
    private long totalActivations = 0;

    // Lightweight Utility AI homeostatic drives (0..100)
    private double driveStress = 10.0;
    private double driveHunger = 25.0;
    private double driveCuriosity = 65.0;
    private String aiDecisionReason = "Curiosity drive guides initial exploration into unmapped chamber cells.";

    // Feeding / multi-surface perching state
    private int feedingTicksRemaining = 0;
    private int feedingCooldownTicks = 0;
    private int restPerchTicksRemaining = 0;
    private int restPerchCooldownTicks = 55;
    private double restPerchX = 16.0;
    private double restPerchZ = 16.0;
    private double restPerchSurfaceY = 0.0;
    private String restPerchSurface = "NONE";

    // Learned aversive memory pulse (for 3D avoidance indicator)
    private int avoidedDangerGx = -1;
    private int avoidedDangerGz = -1;
    private int avoidedDangerPulseTicks = 0;

    // Milestone-throttled readable research summary (updates on real shifts, not 20x/sec)
    private String researchSummary = "Fly initialized above the wooden stump table around the Water Glass, Glass Honey Jar, and Ceramic Food Bowl. Spatial BST indexing is standing by to map coordinates as exploration begins.";
    private long summaryVersion = 1;
    private long lastSummaryTick = 0;
    private String lastSummaryMode = "EXPLORE";
    private final String[] researchLog = new String[MAX_RESEARCH_LOG];
    private int researchLogCount = 0;

    private long epochId = 1;
    private long seqId = 0;
    private long tick = 0;
    private boolean running = false;
    private double speed = 1.0;

    private String activePresetId = "FREE_EXPLORE";
    private PresetRegistry.PresetDef activePreset = null;
    private int waypointIndex = 0;

    private long arrivalSeq = 0;
    private long preemptionCount = 0;
    private double escapeTargetX = 16.0;
    private double escapeTargetZ = 16.0;
    private int escapeZigzagSign = 1;

    private BrainRegion prevRegion = BrainRegion.CENTRAL_COMPLEX;
    private BrainRegion activeRegion = BrainRegion.CENTRAL_COMPLEX;
    private String activeTask = BrainRegion.CENTRAL_COMPLEX.defaultTask;
    private String triggerReason = "Initialized at chamber origin (16, 16).";
    private DsaEventDelta lastDelta = new DsaEventDelta(
        "BST", "INSERT", "Indexed origin cell (16, 16)", "Spatial BST indexing"
    );

    public SimulationEngine() {
        resetInternal(DEFAULT_SEED, null, false);
    }

    public static ObstacleDef[] getObstacles() {
        return OBSTACLES;
    }

    public void reset() {
        synchronized (engineLock) {
            resetInternal(DEFAULT_SEED, null, false);
        }
    }

    public boolean loadPreset(String presetId, boolean autoStart) {
        PresetRegistry.PresetDef def = PresetRegistry.findPreset(presetId);
        if (def == null) {
            return false;
        }
        synchronized (engineLock) {
            resetInternal(def.seed, def, autoStart);
            return true;
        }
    }

    private void resetInternal(long seed, PresetRegistry.PresetDef preset, boolean autoStart) {
        spatialBst.clear();
        sensoryPq.clear();
        telemetryRing.clear();
        fly.resetToCenter();
        rng.reseed(seed);

        for (int i = 0; i < MAX_ACTIVE_WORLD_CUES; i++) {
            activeCues[i] = null;
        }
        activeCueCount = 0;
        primaryFocusArrivalSeq = -1;

        for (int i = 0; i < REGION_COUNT; i++) {
            regionCounts[i] = 0L;
            regionIntensity[i] = 0.0;
            for (int b = 0; b < 4; b++) {
                actionRegionMatrix[b][i] = 0L;
            }
        }
        totalActivations = 0;

        driveStress = 10.0;
        driveHunger = 25.0;
        driveCuriosity = 65.0;
        aiDecisionReason = "Curiosity drive guides initial exploration into unmapped chamber cells.";

        feedingTicksRemaining = 0;
        feedingCooldownTicks = 0;
        restPerchTicksRemaining = 0;
        restPerchCooldownTicks = 55;
        restPerchX = 16.0;
        restPerchZ = 16.0;
        restPerchSurfaceY = 0.0;
        restPerchSurface = "NONE";
        avoidedDangerGx = -1;
        avoidedDangerGz = -1;
        avoidedDangerPulseTicks = 0;

        epochId++;
        seqId = 1;
        tick = 0;
        running = autoStart;
        activePreset = preset;
        activePresetId = (preset == null) ? "FREE_EXPLORE" : preset.id;
        waypointIndex = 0;
        arrivalSeq = 0;
        preemptionCount = 0;
        escapeTargetX = 16.0;
        escapeTargetZ = 16.0;
        escapeZigzagSign = 1;

        for (int i = 0; i < MAX_RESEARCH_LOG; i++) {
            researchLog[i] = null;
        }
        researchLogCount = 0;
        lastSummaryTick = 0;
        lastSummaryMode = "EXPLORE";

        if (preset != null && preset.waypoints.length > 0) {
            fly.targetGx = preset.waypoints[0][0];
            fly.targetGz = preset.waypoints[0][1];
        } else {
            pickBstGuidedWaypoint();
        }

        SpatialBST.InsertResult originInsert = spatialBst.insert(fly.gx, fly.gz, 10.0, 0L, "ORIGIN");
        prevRegion = BrainRegion.CENTRAL_COMPLEX;
        activeRegion = BrainRegion.MUSHROOM_BODY;
        activeTask = "Anchored origin coordinate (16, 16) in spatial tree";
        triggerReason = (preset == null)
            ? "Clean simulation reset (epoch " + epochId + ")"
            : "Loaded deterministic preset " + preset.label + " (seed " + preset.seed + ")";
        lastDelta = new DsaEventDelta(
            "BST", "INSERT", "key=" + originInsert.key + " (16,16) depth=" + originInsert.depth, "Spatial BST indexing"
        );
        recordRegionActivationLocked(activeRegion, fly.behaviorMode);
        telemetryRing.enqueue(new TelemetryEntry(
            tick, seqId, activeRegion.regionId, "BST", "INSERT",
            "Origin indexed key=" + originInsert.key, fly.gx, fly.gz, 0
        ));
        publishResearchMilestoneLocked(
            preset == null
                ? "Tabletop reset at origin (16, 16). The fly is exploring the wooden stump around the Water Glass, Glass Honey Jar, and Ceramic Food Bowl while Mushroom Body indexes coordinates in the Spatial BST."
                : "Preset " + preset.label + " armed from a clean baseline. Sensory cues will pass through the priority max-heap as Spatial BST tracks wooden tabletop territory."
        );
    }

    public void setRunning(boolean running) {
        synchronized (engineLock) {
            this.running = running;
            this.seqId++;
        }
    }

    public void setSpeed(double newSpeed) {
        synchronized (engineLock) {
            if (newSpeed == 0.5 || newSpeed == 1.0 || newSpeed == 2.0 || newSpeed == 4.0) {
                this.speed = newSpeed;
                this.seqId++;
            } else {
                throw new IllegalArgumentException("Unsupported speed multiplier: " + newSpeed);
            }
        }
    }

    public boolean triggerManualStimulus(String type, int gx, int gz, int priority) {
        synchronized (engineLock) {
            String normalizedType = normalizeStimulusType(type);
            int resolvedPriority = priority > 0 ? priority : defaultPriorityFor(normalizedType);
            double[] clamped = clampPointToTable(gx + 0.5, gz + 0.5);
            int safeGx = clampGrid((int) Math.floor(clamped[0]));
            int safeGz = clampGrid((int) Math.floor(clamped[1]));
            return enqueueStimulusLocked(normalizedType, resolvedPriority, safeGx, safeGz, "MANUAL");
        }
    }

    /**
     * Clears all active and queued sensory stimuli without resetting SpatialBST or analytics.
     */
    public String clearActiveCuesJson() {
        synchronized (engineLock) {
            int cleared = activeCueCount + sensoryPq.size();
            for (int i = 0; i < MAX_ACTIVE_WORLD_CUES; i++) {
                activeCues[i] = null;
            }
            activeCueCount = 0;
            primaryFocusArrivalSeq = -1;
            sensoryPq.clear();
            if ("ESCAPE".equals(fly.behaviorMode) || "INVESTIGATE".equals(fly.behaviorMode)) {
                fly.behaviorMode = "EXPLORE";
                fly.velocity = 0.48;
                fly.wingFreqHz = 210.0;
                pickBstGuidedWaypoint();
            }
            seqId++;
            if (cleared > 0) {
                publishResearchMilestoneLocked(
                    "Cleared " + cleared + " active sensory cues. Fly returned to calm spatial exploration while retaining existing Spatial BST memory."
                );
            }
            JsonWriter j = new JsonWriter();
            j.beginObject()
                .key("cleared").numberValue(cleared).comma()
                .key("epochId").numberValue(epochId).comma()
                .key("seqId").numberValue(seqId)
                .endObject();
            return j.toString();
        }
    }

    /**
     * Erases all learned DANGER_MEMORY nodes from SpatialBST using manual SpatialBST.delete().
     */
    public String clearDangerMemoryJson() {
        synchronized (engineLock) {
            SpatialNode[] all = spatialBst.inOrderTraversal();
            int removed = 0;
            for (int i = 0; i < all.length; i++) {
                if ("DANGER_MEMORY".equals(all[i].zoneTag)) {
                    if (spatialBst.delete(all[i].gx, all[i].gz)) {
                        removed++;
                    }
                }
            }
            avoidedDangerGx = -1;
            avoidedDangerGz = -1;
            avoidedDangerPulseTicks = 0;
            seqId++;

            if (removed > 0) {
                setRegionLocked(BrainRegion.MUSHROOM_BODY);
                activeTask = "Erased " + removed + " learned danger coordinates via SpatialBST delete";
                triggerReason = "Manual aversive memory clearance reopened avoided territory";
                lastDelta = new DsaEventDelta(
                    "BST", "DELETE", "cleared " + removed + " danger nodes, size=" + spatialBst.size(),
                    "Spatial BST deletion"
                );
                recordRegionActivationLocked(activeRegion, fly.behaviorMode);
                publishResearchMilestoneLocked(
                    "Pruned " + removed + " remembered danger locations using Spatial BST deletion. The fly can now fly freely across those coordinates again."
                );
            }

            JsonWriter j = new JsonWriter();
            j.beginObject()
                .key("removed").numberValue(removed).comma()
                .key("remainingNodes").numberValue(spatialBst.size()).comma()
                .key("height").numberValue(spatialBst.getHeight())
                .endObject();
            return j.toString();
        }
    }

    private boolean enqueueStimulusLocked(String type, int priority, int gx, int gz, String source) {
        arrivalSeq++;
        StimulusEvent event = new StimulusEvent(arrivalSeq, type, priority, gx, gz, tick, source);
        boolean pushed = sensoryPq.push(event);
        seqId++;

        BrainRegion sensoryRegion = isVisualStimulus(type)
            ? BrainRegion.OPTIC_LOBE
            : BrainRegion.ANTENNAL_LOBE;

        if (!pushed) {
            setRegionLocked(BrainRegion.SUBESOPHAGEAL_ZONE);
            activeTask = "Sensory heap at full capacity (" + sensoryPq.capacity() + ")";
            triggerReason = "Priority queue guard rejected " + type + " (priority " + event.priority + ")";
            lastDelta = new DsaEventDelta(
                "PQ", "REJECT_FULL", "size=" + sensoryPq.size() + "/" + sensoryPq.capacity(), "Max-Heap capacity guard"
            );
            recordRegionActivationLocked(activeRegion, fly.behaviorMode);
            telemetryRing.enqueue(new TelemetryEntry(
                tick, seqId, activeRegion.regionId, "PQ", "REJECT_FULL",
                "Capacity limit reached for " + type, fly.gx, fly.gz, event.priority
            ));
            return false;
        }

        if ("PREDATOR_SHADOW".equals(type)) {
            driveStress = clampDrive(driveStress + 48.0);
        } else if ("THERMAL_SPIKE".equals(type)) {
            driveStress = clampDrive(driveStress + 35.0);
        } else if ("LIGHT_FLASH".equals(type)) {
            driveStress = clampDrive(driveStress + 12.0);
            driveCuriosity = clampDrive(driveCuriosity + 12.0);
        } else if ("ODOR_PLUME".equals(type)) {
            driveHunger = clampDrive(driveHunger + 14.0);
        }

        setRegionLocked(sensoryRegion);
        activeTask = "Queued " + formatStimulusName(type) + " at (" + gx + ", " + gz + ") with priority " + event.priority;
        triggerReason = source + " cue entered sensory max-heap (seq #" + event.arrivalSeq + ")";
        lastDelta = new DsaEventDelta(
            "PQ", "PUSH",
            type + " prio=" + event.priority + " seq=#" + event.arrivalSeq + " swaps=" + sensoryPq.getLastHeapSwaps(),
            "Max-Heap priority insertion"
        );
        recordRegionActivationLocked(activeRegion, fly.behaviorMode);
        telemetryRing.enqueue(new TelemetryEntry(
            tick, seqId, activeRegion.regionId, "PQ", "PUSH",
            type + " prio=" + event.priority + " @(" + gx + "," + gz + ")", fly.gx, fly.gz, event.priority
        ));
        return true;
    }

    /**
     * Advances the simulation by one deterministic tick (50 ms logical step).
     * Drains incoming cues from SensoryPriorityQueue in max-heap priority order into
     * the simultaneous multi-stimulus active field, updates Utility AI, kinematics,
     * learned BST danger avoidance, Nectar Dish perching, and milestone research summaries.
     */
    public void stepOnce() {
        synchronized (engineLock) {
            tick++;
            seqId++;

            for (int i = 0; i < REGION_COUNT; i++) {
                regionIntensity[i] *= 0.88;
            }
            if (avoidedDangerPulseTicks > 0) {
                avoidedDangerPulseTicks--;
            }
            if (feedingCooldownTicks > 0) {
                feedingCooldownTicks--;
            }
            if (restPerchCooldownTicks > 0) {
                restPerchCooldownTicks--;
            }

            updateDrivesLocked();
            boolean regionAssignedThisTick = false;

            // 1. Fire deterministic preset scheduled cues
            if (activePreset != null) {
                for (int i = 0; i < activePreset.cues.length; i++) {
                    PresetRegistry.ScheduledCue cue = activePreset.cues[i];
                    if (cue.tick == tick) {
                        enqueueStimulusLocked(cue.type, cue.priority, cue.gx, cue.gz, "PRESET");
                        regionAssignedThisTick = true;
                    }
                }
            }

            // 2. Drain Priority Queue in strict max-heap priority order into simultaneous active world field
            int prevMaxPriority = getMaxActivePriorityLocked();
            while (!sensoryPq.isEmpty()) {
                StimulusEvent next = sensoryPq.pop();
                boolean preempted = prevMaxPriority > 0 && next.priority > prevMaxPriority;
                if (preempted) {
                    preemptionCount++;
                }
                int lifeTicks = (next.priority >= 70) ? 105 : 135;
                addActiveWorldCueLocked(new ActiveCue(next, lifeTicks));
                prevMaxPriority = Math.max(prevMaxPriority, next.priority);

                // Threat cues immediately tag SpatialBST with learned aversive memory
                if (next.priority >= 70 || "PREDATOR_SHADOW".equals(next.type) || "THERMAL_SPIKE".equals(next.type)) {
                    spatialBst.insert(next.gx, next.gz, next.priority, tick, "DANGER_MEMORY");
                    feedingTicksRemaining = 0; // instant launch jump if perching!
                    restPerchTicksRemaining = 0;
                    fly.landed = false;
                    fly.perchSurface = "NONE";
                    setRegionLocked(BrainRegion.GIANT_FIBER_SYSTEM);
                    activeTask = "Dispatched escape from " + formatStimulusName(next.type)
                        + " (" + countActiveThreatsLocked() + " active threats)";
                    triggerReason = preempted
                        ? "Max-heap extraction preempted lower-priority cue (swaps=" + sensoryPq.getLastHeapSwaps() + ")"
                        : "Max-heap extraction activated Giant Fiber threat evasion";
                    publishResearchMilestoneLocked(
                        formatStimulusName(next.type) + " at (" + next.gx + ", " + next.gz
                            + ") triggered Giant Fiber System via max-heap priority triage. The fly is evading all "
                            + countActiveThreatsLocked() + " active threat zones and recording aversive memory in Spatial BST."
                    );
                } else {
                    BrainRegion sReg = isVisualStimulus(next.type) ? BrainRegion.OPTIC_LOBE : BrainRegion.ANTENNAL_LOBE;
                    setRegionLocked(sReg);
                    activeTask = "Added " + formatStimulusName(next.type) + " at (" + next.gx + ", " + next.gz + ") to sensory field";
                    triggerReason = "Max-heap promoted cue (priority " + next.priority + ", seq #" + next.arrivalSeq + ")";
                    if (countActiveThreatsLocked() == 0) {
                        publishResearchMilestoneLocked(
                            "Detected " + formatStimulusName(next.type) + " at (" + next.gx + ", " + next.gz
                                + ") via " + sReg.displayName + ". Utility AI is weighing all active chamber stimuli alongside internal hunger and curiosity."
                        );
                    }
                }

                lastDelta = new DsaEventDelta(
                    "PQ", "POP",
                    next.type + " prio=" + next.priority + " seq=#" + next.arrivalSeq + " active=" + activeCueCount,
                    "Max-Heap priority extraction"
                );
                regionAssignedThisTick = true;
            }

            // 3. Evaluate multi-stimulus Utility AI mode & kinematics
            String prevMode = fly.behaviorMode;
            ObstacleDef nearObstacle = evaluateMultiStimulusAiAndMoveLocked();

            // 4. Decay active world stimuli; threats leave persistent DANGER_MEMORY in SpatialBST
            decayActiveCuesLocked();

            // 5. Spatial BST lookup / insert when entering a new cell or sensing an obstacle
            int prevGx = fly.gx;
            int prevGz = fly.gz;
            fly.gx = clampGrid((int) Math.floor(fly.x));
            fly.gz = clampGrid((int) Math.floor(fly.z));
            boolean cellChanged = (fly.gx != prevGx || fly.gz != prevGz);

            if (nearObstacle != null) {
                int ox = clampGrid((int) Math.floor(nearObstacle.cx));
                int oz = clampGrid((int) Math.floor(nearObstacle.cz));
                SpatialBST.InsertResult obsIns = spatialBst.insert(ox, oz, 65.0, tick, "OBSTACLE");
                if (!regionAssignedThisTick && obsIns.created) {
                    setRegionLocked(BrainRegion.MUSHROOM_BODY);
                    activeTask = "Mapped obstacle " + nearObstacle.label + " at (" + ox + ", " + oz + ")";
                    triggerReason = "Steered around " + nearObstacle.label + " and indexed spatial node";
                    lastDelta = new DsaEventDelta(
                        "BST", "INSERT", "obstacle key=" + obsIns.key + " (" + ox + "," + oz + ") depth=" + obsIns.depth,
                        "Spatial BST indexing"
                    );
                    regionAssignedThisTick = true;
                }
            }

            if (cellChanged) {
                SpatialBST.SearchResult lookup = spatialBst.search(fly.gx, fly.gz);
                // Preserve existing DANGER_MEMORY tag when updating visits
                String existingTag = (lookup.found && lookup.node != null) ? lookup.node.zoneTag : null;
                String zoneTag = "DANGER_MEMORY".equals(existingTag)
                    ? "DANGER_MEMORY"
                    : ("ESCAPE".equals(fly.behaviorMode) ? "ESCAPE_PATH" : "EXPLORED");
                double salience = "ESCAPE".equals(fly.behaviorMode) ? 50.0 : (15.0 + (tick % 20));
                SpatialBST.InsertResult ins = spatialBst.insert(fly.gx, fly.gz, salience, tick, zoneTag);

                if (ins.created) {
                    driveCuriosity = clampDrive(driveCuriosity + 2.0);
                } else {
                    driveCuriosity = clampDrive(driveCuriosity - 1.0);
                }

                if (!regionAssignedThisTick) {
                    if (ins.created) {
                        setRegionLocked(BrainRegion.MUSHROOM_BODY);
                        activeTask = "Indexed new coordinate (" + fly.gx + ", " + fly.gz + ") into spatial tree";
                        triggerReason = "Cell unmapped after " + lookup.hops + " BST hops, inserted at depth " + ins.depth;
                        lastDelta = new DsaEventDelta(
                            "BST", "INSERT",
                            "key=" + ins.key + " (" + fly.gx + "," + fly.gz + ") depth=" + ins.depth + " h=" + spatialBst.getHeight(),
                            "Spatial BST indexing"
                        );
                    } else {
                        setRegionLocked(BrainRegion.CENTRAL_COMPLEX);
                        activeTask = "Confirmed mapped cell (" + fly.gx + ", " + fly.gz + ") via spatial lookup";
                        triggerReason = "Spatial BST hit in " + lookup.hops + " hops (visits=" + ins.node.visitCount + ")";
                        lastDelta = new DsaEventDelta(
                            "BST", "SEARCH",
                            "hit key=" + lookup.key + " hops=" + lookup.hops + " visits=" + ins.node.visitCount,
                            "Spatial BST lookup"
                        );
                    }
                    regionAssignedThisTick = true;
                }
            }

            // 6. Commit bounded telemetry frame to Circular Queue
            int highestPrio = getMaxActivePriorityLocked();
            boolean wrappedOverwrite = telemetryRing.enqueue(new TelemetryEntry(
                tick, seqId, activeRegion.regionId, lastDelta.dsaSource, lastDelta.operation,
                activeTask, fly.gx, fly.gz, highestPrio
            ));

            if (!regionAssignedThisTick) {
                if ("FEEDING".equals(fly.behaviorMode)) {
                    setRegionLocked(BrainRegion.SUBESOPHAGEAL_ZONE);
                    activeTask = "Perched on Nectar Petri Dish feeding (" + feedingTicksRemaining + " ticks left)";
                    triggerReason = "Subesophageal Zone active during calm nectar ingestion";
                } else if (avoidedDangerPulseTicks >= 4) {
                    setRegionLocked(BrainRegion.MUSHROOM_BODY);
                    activeTask = "Avoided remembered danger coordinate (" + avoidedDangerGx + ", " + avoidedDangerGz + ")";
                    triggerReason = "Spatial BST lookup recalled aversive memory and redirected flight";
                    lastDelta = new DsaEventDelta(
                        "BST", "SEARCH", "recalled DANGER_MEMORY (" + avoidedDangerGx + "," + avoidedDangerGz + ")",
                        "Spatial BST aversive recall"
                    );
                } else if ("ESCAPE".equals(fly.behaviorMode)) {
                    int threats = countActiveThreatsLocked();
                    setRegionLocked(BrainRegion.GIANT_FIBER_SYSTEM);
                    activeTask = "Evading " + threats + " active threat" + (threats == 1 ? "" : "s")
                        + " toward open space (" + fly.targetGx + ", " + fly.targetGz + ")";
                    triggerReason = "Combined threat-field repulsion steering away from all active hazards";
                } else if ("INVESTIGATE".equals(fly.behaviorMode)) {
                    ActiveCue focused = findCueBySeqLocked(primaryFocusArrivalSeq);
                    BrainRegion sReg = (focused != null && isVisualStimulus(focused.event.type))
                        ? BrainRegion.OPTIC_LOBE
                        : BrainRegion.ANTENNAL_LOBE;
                    setRegionLocked(sReg);
                    activeTask = focused != null
                        ? "Sampling " + formatStimulusName(focused.event.type) + " at ("
                            + focused.event.gx + ", " + focused.event.gz + ")"
                        : "Sampling active sensory cues in chamber";
                    triggerReason = aiDecisionReason;
                } else if (wrappedOverwrite || (tick % 6 == 0)) {
                    setRegionLocked(BrainRegion.SUBESOPHAGEAL_ZONE);
                    activeTask = wrappedOverwrite
                        ? "Ring buffer wrapped and overwrote oldest telemetry slot"
                        : "Recording homeostatic telemetry frame (" + telemetryRing.size() + "/" + telemetryRing.capacity() + ")";
                    triggerReason = "Circular queue tail=" + telemetryRing.getTail()
                        + ", wraps=" + telemetryRing.getWrapCount();
                    lastDelta = new DsaEventDelta(
                        "RING", wrappedOverwrite ? "OVERWRITE" : "ENQUEUE",
                        "occ=" + telemetryRing.size() + "/" + telemetryRing.capacity()
                            + " head=" + telemetryRing.getHead() + " tail=" + telemetryRing.getTail(),
                        "Circular queue ring log"
                    );
                } else {
                    setRegionLocked(BrainRegion.CENTRAL_COMPLEX);
                    activeTask = "Navigating toward (" + fly.targetGx + ", " + fly.targetGz + ")";
                    triggerReason = aiDecisionReason;
                }
            }

            recordRegionActivationLocked(activeRegion, fly.behaviorMode);

            // 7. Milestone-throttled Research Summary (updates on behavior shift or every 50 ticks = ~2.5s)
            boolean modeChanged = !fly.behaviorMode.equals(prevMode);
            if (modeChanged || (tick - lastSummaryTick >= 50)) {
                publishResearchMilestoneLocked(composeReadableMilestoneSentenceLocked());
            }
        }
    }

    private void setRegionLocked(BrainRegion next) {
        if (next != null && next != activeRegion) {
            prevRegion = activeRegion;
            activeRegion = next;
        }
    }

    private void addActiveWorldCueLocked(ActiveCue cue) {
        if (activeCueCount < MAX_ACTIVE_WORLD_CUES) {
            activeCues[activeCueCount++] = cue;
            return;
        }
        // Replace lowest-priority / oldest non-threat cue if active world field is full
        int replaceIdx = 0;
        for (int i = 1; i < activeCueCount; i++) {
            if (activeCues[i].event.priority < activeCues[replaceIdx].event.priority) {
                replaceIdx = i;
            }
        }
        activeCues[replaceIdx] = cue;
    }

    private void decayActiveCuesLocked() {
        int write = 0;
        for (int i = 0; i < activeCueCount; i++) {
            ActiveCue c = activeCues[i];
            c.ticksRemaining--;
            if (c.ticksRemaining > 0) {
                activeCues[write++] = c;
            } else {
                // Ensure threat location remains stamped as learned DANGER_MEMORY in SpatialBST
                if (c.isThreat()) {
                    spatialBst.insert(c.event.gx, c.event.gz, 90.0, tick, "DANGER_MEMORY");
                }
            }
        }
        for (int i = write; i < activeCueCount; i++) {
            activeCues[i] = null;
        }
        activeCueCount = write;
    }

    private int countActiveThreatsLocked() {
        int count = 0;
        for (int i = 0; i < activeCueCount; i++) {
            if (activeCues[i].isThreat()) count++;
        }
        return count;
    }

    private int getMaxActivePriorityLocked() {
        int max = 0;
        for (int i = 0; i < activeCueCount; i++) {
            if (activeCues[i].event.priority > max) {
                max = activeCues[i].event.priority;
            }
        }
        return max;
    }

    private ActiveCue findCueBySeqLocked(long seq) {
        for (int i = 0; i < activeCueCount; i++) {
            if (activeCues[i].event.arrivalSeq == seq) {
                return activeCues[i];
            }
        }
        return null;
    }

    /**
     * Simultaneous Multi-Stimulus Utility AI & Kinematics:
     * - Reacts to ALL active threats (Predators + Thermal Spikes) simultaneously via combined field repulsion.
     * - Dynamically rotates across multiple Odors and Lights using utility scoring + sensory habituation.
     * - Queries SpatialBST to avoid remembered DANGER_MEMORY zones during calm flight.
     * - Perches naturally on the Nectar Petri Dish when hungry and safe.
     */
    private ObstacleDef evaluateMultiStimulusAiAndMoveLocked() {
        int threatCount = countActiveThreatsLocked();

        // 1a. Feeding perch on the Ceramic Food Bowl rim (interrupted instantly by any threat!)
        if (feedingTicksRemaining > 0 && threatCount == 0) {
            ObstacleDef dish = OBSTACLES[2];
            fly.behaviorMode = "FEEDING";
            fly.velocity = 0.0;
            fly.wingFreqHz = 0.0;
            fly.landed = true;
            fly.surfaceY = dish.height;
            fly.perchSurface = "BOWL_RIM";
            // Rest neatly on the stoneware bowl rim overlooking the amber nectar & fruit
            fly.x = dish.cx + dish.radius * 0.78;
            fly.z = dish.cz - dish.radius * 0.56;
            fly.y = dish.height + 0.34;
            fly.headingRad = Math.atan2(dish.cz - fly.z, dish.cx - fly.x);
            driveHunger = clampDrive(driveHunger - 4.2);
            driveStress = clampDrive(driveStress - 2.0);
            feedingTicksRemaining--;
            if (feedingTicksRemaining <= 0) {
                feedingCooldownTicks = 65;
                fly.landed = false;
                fly.surfaceY = 0.0;
                fly.perchSurface = "NONE";
                fly.behaviorMode = "EXPLORE";
                fly.velocity = 0.48;
                fly.wingFreqHz = 210.0;
                pickBstGuidedWaypoint();
            }
            return null;
        }

        // 1b. Calm multi-surface resting & grooming perch (wooden stump tabletop, glass rim, or jar lid)
        if (restPerchTicksRemaining > 0 && threatCount == 0 && activeCueCount == 0) {
            fly.behaviorMode = "FEEDING";
            fly.velocity = 0.0;
            fly.wingFreqHz = 0.0;
            fly.landed = true;
            fly.surfaceY = restPerchSurfaceY;
            fly.perchSurface = restPerchSurface;
            fly.x = restPerchX;
            fly.z = restPerchZ;
            fly.y = restPerchSurfaceY + 0.34;
            driveStress = clampDrive(driveStress - 1.6);
            driveCuriosity = clampDrive(driveCuriosity + 0.9);
            restPerchTicksRemaining--;
            if (restPerchTicksRemaining <= 0) {
                restPerchCooldownTicks = 95;
                fly.landed = false;
                fly.surfaceY = 0.0;
                fly.perchSurface = "NONE";
                fly.behaviorMode = "EXPLORE";
                fly.velocity = 0.48;
                fly.wingFreqHz = 210.0;
                pickBstGuidedWaypoint();
            }
            return null;
        }

        // Airborne flight clears landed flag
        fly.landed = false;
        fly.surfaceY = 0.0;
        fly.perchSurface = "NONE";

        double desiredDx = 0.0;
        double desiredDz = 0.0;
        primaryFocusArrivalSeq = -1;

        if (threatCount > 0) {
            // SIMULTANEOUS MULTI-THREAT ESCAPE
            fly.behaviorMode = "ESCAPE";
            fly.velocity = 0.72;
            fly.wingFreqHz = 278.0;
            feedingTicksRemaining = 0;

            // Combined inverse-square repulsion from ALL active Predators & Thermal Spikes at once
            double repX = 0.0;
            double repZ = 0.0;
            for (int i = 0; i < activeCueCount; i++) {
                ActiveCue c = activeCues[i];
                if (!c.isThreat()) continue;
                double sx = c.event.gx + 0.5;
                double sz = c.event.gz + 0.5;
                double dx = fly.x - sx;
                double dz = fly.z - sz;
                double dist = Math.hypot(dx, dz);
                if (dist < 0.05) {
                    dx = Math.cos(fly.headingRad + 1.2 + i);
                    dz = Math.sin(fly.headingRad + 1.2 + i);
                    dist = 1.0;
                }
                double weight = (c.event.priority / 100.0) * (18.0 / (dist * dist + 3.5));
                repX += (dx / dist) * weight;
                repZ += (dz / dist) * weight;
            }

            // Pick a safe interior escape quadrant away from ALL active threats simultaneously
            if (Math.hypot(escapeTargetX - fly.x, escapeTargetZ - fly.z) < 2.4 || (tick % 14 == 0)) {
                pickSafeMultiThreatEscapeTargetLocked();
            }
            double toSafeX = escapeTargetX - fly.x;
            double toSafeZ = escapeTargetZ - fly.z;
            double safeNorm = Math.hypot(toSafeX, toSafeZ);
            if (safeNorm > 1e-4) {
                toSafeX /= safeNorm;
                toSafeZ /= safeNorm;
            }

            desiredDx = toSafeX * 1.35 + repX;
            desiredDz = toSafeZ * 1.35 + repZ;
            fly.targetGx = clampGrid((int) Math.floor(escapeTargetX));
            fly.targetGz = clampGrid((int) Math.floor(escapeTargetZ));
            aiDecisionReason = "Combined threat field from " + threatCount
                + " hazard" + (threatCount == 1 ? "" : "s") + " drives open-space evasive steering.";
        } else {
            // Check non-threat sensory cues (Odor Plumes & Light Flashes) with multi-cue habituation
            ActiveCue bestCue = null;
            double bestScore = -1e9;
            for (int i = 0; i < activeCueCount; i++) {
                ActiveCue c = activeCues[i];
                if (c.isThreat()) continue;
                double sx = c.event.gx + 0.5;
                double sz = c.event.gz + 0.5;
                double d = Math.hypot(sx - fly.x, sz - fly.z);
                double driveBoost = "ODOR_PLUME".equals(c.event.type)
                    ? (0.65 + driveHunger / 75.0)
                    : (0.60 + driveCuriosity / 90.0);
                // Sensory adaptation penalty makes the fly naturally move on to other odors/lights!
                double habituationPenalty = c.exposureTicks * 4.2;
                double score = (c.event.priority * driveBoost) / (d + 2.5) * 6.0 - habituationPenalty;
                if (score > bestScore) {
                    bestScore = score;
                    bestCue = c;
                }
            }

            if (bestCue != null && bestScore > 2.0) {
                fly.behaviorMode = "INVESTIGATE";
                fly.velocity = 0.54;
                fly.wingFreqHz = 236.0;
                primaryFocusArrivalSeq = bestCue.event.arrivalSeq;

                double sx = bestCue.event.gx + 0.5;
                double sz = bestCue.event.gz + 0.5;
                double dxTo = sx - fly.x;
                double dzTo = sz - fly.z;
                double dTo = Math.hypot(dxTo, dzTo);

                if (dTo < 2.2) {
                    bestCue.exposureTicks++;
                    if ("ODOR_PLUME".equals(bestCue.event.type)) {
                        driveHunger = clampDrive(driveHunger - 1.8);
                    }
                    // Gentle inspection orbit while sampling
                    desiredDx = -dzTo + dxTo * 0.25;
                    desiredDz = dxTo + dzTo * 0.25;
                } else {
                    desiredDx = dxTo;
                    desiredDz = dzTo;
                }
                fly.targetGx = bestCue.event.gx;
                fly.targetGz = bestCue.event.gz;
                aiDecisionReason = "Utility AI selected " + formatStimulusName(bestCue.event.type)
                    + " at (" + bestCue.event.gx + ", " + bestCue.event.gz
                    + ") while adapting to sampled cues.";
            } else {
                // Calm exploration or hungry approach to Nectar Petri Dish
                fly.behaviorMode = "EXPLORE";
                fly.velocity = 0.48;
                fly.wingFreqHz = 210.0;

                ObstacleDef dish = OBSTACLES[2];
                double distDish = Math.hypot(fly.x - dish.cx, fly.z - dish.cz);
                if (driveHunger >= 52.0 && driveStress < 28.0 && feedingCooldownTicks == 0 && distDish < dish.radius + 1.65) {
                    // Begin natural feeding perch on the Ceramic Food Bowl
                    feedingTicksRemaining = 20;
                    fly.behaviorMode = "FEEDING";
                    fly.wingFreqHz = 0.0;
                    fly.landed = true;
                    fly.surfaceY = dish.height;
                    fly.perchSurface = "BOWL_RIM";
                    aiDecisionReason = "High hunger and calm stress prompted perching on the Ceramic Food Bowl.";
                    publishResearchMilestoneLocked(
                        "The fly landed on the Ceramic Food Bowl rim to feed. Subesophageal Zone is active with wings folded and all six legs grounded."
                    );
                    return null;
                }

                // Multi-surface calm resting & grooming perch (wooden stump surface, glass rim, or jar lid)
                if (activeCueCount == 0 && driveStress < 22.0 && restPerchCooldownTicks == 0 && activePreset == null) {
                    ObstacleDef glass = OBSTACLES[0];
                    ObstacleDef jar = OBSTACLES[1];
                    double distGlass = Math.hypot(fly.x - glass.cx, fly.z - glass.cz);
                    double distJar = Math.hypot(fly.x - jar.cx, fly.z - jar.cz);
                    if (distGlass < glass.radius + 1.15) {
                        double ang = Math.atan2(fly.z - glass.cz, fly.x - glass.cx);
                        restPerchX = glass.cx + Math.cos(ang) * (glass.radius * 0.94);
                        restPerchZ = glass.cz + Math.sin(ang) * (glass.radius * 0.94);
                        restPerchSurfaceY = glass.height;
                        restPerchSurface = "GLASS_RIM";
                        restPerchTicksRemaining = 18;
                        fly.landed = true;
                        fly.surfaceY = restPerchSurfaceY;
                        fly.perchSurface = restPerchSurface;
                        fly.behaviorMode = "FEEDING";
                        fly.wingFreqHz = 0.0;
                        aiDecisionReason = "Calm state prompted brief grooming perch on the Tall Water Glass rim.";
                        publishResearchMilestoneLocked(
                            "The fly perched on the Tall Water Glass rim to rest and groom its forelegs while Stress remained calm."
                        );
                        return null;
                    } else if (distJar < jar.radius + 1.15) {
                        restPerchX = jar.cx + (rng.nextDouble() - 0.5) * 0.45;
                        restPerchZ = jar.cz + (rng.nextDouble() - 0.5) * 0.45;
                        restPerchSurfaceY = jar.height;
                        restPerchSurface = "JAR_LID";
                        restPerchTicksRemaining = 18;
                        fly.landed = true;
                        fly.surfaceY = restPerchSurfaceY;
                        fly.perchSurface = restPerchSurface;
                        fly.behaviorMode = "FEEDING";
                        fly.wingFreqHz = 0.0;
                        aiDecisionReason = "Calm state prompted brief vantage perch on the Glass Honey Jar cork lid.";
                        publishResearchMilestoneLocked(
                            "The fly landed atop the Glass Honey Jar cork lid to rest and scan the wooden stump tabletop."
                        );
                        return null;
                    } else if (!isInsideObstacle(fly.x, fly.z) && isInsideTableContour(fly.x, fly.z, 2.2) && rng.nextInt(14) == 0) {
                        restPerchX = fly.x;
                        restPerchZ = fly.z;
                        restPerchSurfaceY = 0.0;
                        restPerchSurface = "STUMP_TOP";
                        restPerchTicksRemaining = 16;
                        fly.landed = true;
                        fly.surfaceY = 0.0;
                        fly.perchSurface = "STUMP_TOP";
                        fly.behaviorMode = "FEEDING";
                        fly.wingFreqHz = 0.0;
                        aiDecisionReason = "Calm state prompted brief landing and foreleg grooming on the wooden stump tabletop.";
                        publishResearchMilestoneLocked(
                            "The fly touched down on the wooden stump surface to rest and groom while Spatial BST holds mapped coordinates."
                        );
                        return null;
                    }
                }

                double tx = fly.targetGx + 0.5;
                double tz = fly.targetGz + 0.5;
                desiredDx = tx - fly.x;
                desiredDz = tz - fly.z;
                if (Math.hypot(desiredDx, desiredDz) < 1.2) {
                    advanceWaypointTarget();
                    tx = fly.targetGx + 0.5;
                    tz = fly.targetGz + 0.5;
                    desiredDx = tx - fly.x;
                    desiredDz = tz - fly.z;
                }
            }
        }

        double steerX = 0.0;
        double steerZ = 0.0;
        double distNorm = Math.hypot(desiredDx, desiredDz);
        if (distNorm > 1e-6) {
            steerX = desiredDx / distNorm;
            steerZ = desiredDz / distNorm;
        }

        // Learned Aversive Memory avoidance via SpatialBST lookup during calm flight
        if (!"ESCAPE".equals(fly.behaviorMode)) {
            int probeX = clampGrid((int) Math.floor(fly.x + steerX * 2.2));
            int probeZ = clampGrid((int) Math.floor(fly.z + steerZ * 2.2));
            SpatialNode dangerFound = findNearbyDangerMemoryLocked(probeX, probeZ);
            if (dangerFound != null) {
                double dxD = fly.x - (dangerFound.gx + 0.5);
                double dzD = fly.z - (dangerFound.gz + 0.5);
                double dD = Math.hypot(dxD, dzD);
                if (dD > 1e-4 && dD < 3.6) {
                    double w = (3.6 - dD) / 3.6;
                    steerX += ((dxD / dD) * 1.4 - (dzD / dD) * 0.9) * w * 2.2;
                    steerZ += ((dzD / dD) * 1.4 + (dxD / dD) * 0.9) * w * 2.2;
                    avoidedDangerGx = dangerFound.gx;
                    avoidedDangerGz = dangerFound.gz;
                    avoidedDangerPulseTicks = 8;
                    if (tick - lastSummaryTick >= 22) {
                        publishResearchMilestoneLocked(
                            "Mushroom Body recalled aversive memory at (" + dangerFound.gx + ", " + dangerFound.gz
                                + ") via Spatial BST search and steered clear of the former threat zone."
                        );
                    }
                }
            }
        }

        // Smooth organic wooden-stump live-edge boundary repulsion
        double edgeDx = fly.x - STUMP_CENTER_X;
        double edgeDz = fly.z - STUMP_CENTER_Z;
        double radialDist = Math.hypot(edgeDx, edgeDz);
        double localMaxR = getTablePlayableRadius(edgeDx, edgeDz);
        if (radialDist > localMaxR - EDGE_REPEL_MARGIN && radialDist > 1e-5) {
            double w = (radialDist - (localMaxR - EDGE_REPEL_MARGIN)) / EDGE_REPEL_MARGIN;
            double inX = -edgeDx / radialDist;
            double inZ = -edgeDz / radialDist;
            // Tangent along curved bark edge prevents stalling against the organic perimeter
            double tanX = -inZ * escapeZigzagSign;
            double tanZ = inX * escapeZigzagSign;
            steerX += (inX * 2.5 + tanX * 0.95) * w;
            steerZ += (inZ * 2.5 + tanZ * 0.95) * w;
        }

        // Tangential avoidance around the 3 tabletop obstacles
        ObstacleDef closestObs = null;
        for (int i = 0; i < OBSTACLES.length; i++) {
            ObstacleDef obs = OBSTACLES[i];
            // Allow closer approach to the Ceramic Food Bowl when hungry and calm
            if (i == 2 && driveHunger >= 52.0 && threatCount == 0 && feedingCooldownTicks == 0) {
                continue;
            }
            double ox = fly.x - obs.cx;
            double oz = fly.z - obs.cz;
            double d = Math.hypot(ox, oz);
            double senseRadius = obs.radius + 1.5;
            if (d < senseRadius && d > 1e-6) {
                closestObs = obs;
                double weight = (senseRadius - d) / senseRadius;
                double rx = ox / d;
                double rz = oz / d;
                steerX += (rx * 1.45 - rz * 0.85) * weight * 1.9;
                steerZ += (rz * 1.45 + rx * 0.85) * weight * 1.9;
            }
        }

        double finalNorm = Math.hypot(steerX, steerZ);
        if (finalNorm > 1e-6) {
            double ux = steerX / finalNorm;
            double uz = steerZ / finalNorm;
            fly.headingRad = Math.atan2(uz, ux);
            double[] clamped = clampPointToTable(fly.x + ux * fly.velocity, fly.z + uz * fly.velocity);
            fly.x = clamped[0];
            fly.z = clamped[1];
        }

        // Hard obstacle clearance resolve + tabletop contour clamp
        for (int i = 0; i < OBSTACLES.length; i++) {
            ObstacleDef obs = OBSTACLES[i];
            double ox = fly.x - obs.cx;
            double oz = fly.z - obs.cz;
            double d = Math.hypot(ox, oz);
            double minClear = obs.radius + 0.45;
            if (d < minClear) {
                double nx = (d > 1e-6) ? (ox / d) : 1.0;
                double nz = (d > 1e-6) ? (oz / d) : 0.0;
                double[] clamped = clampPointToTable(obs.cx + nx * minClear, obs.cz + nz * minClear);
                fly.x = clamped[0];
                fly.z = clamped[1];
                closestObs = obs;
            }
        }

        // Approach descent altitude near Food Bowl when hungry
        double baseAlt = "ESCAPE".equals(fly.behaviorMode) ? 2.85 : 1.95;
        ObstacleDef dishObs = OBSTACLES[2];
        double dDish = Math.hypot(fly.x - dishObs.cx, fly.z - dishObs.cz);
        if (driveHunger >= 52.0 && threatCount == 0 && feedingCooldownTicks == 0 && dDish < 4.5) {
            double approach = Math.max(0.0, Math.min(1.0, (dDish - dishObs.radius) / 3.0));
            baseAlt = (dishObs.height + 0.45) + approach * 1.1;
        }
        fly.y = baseAlt + 0.22 * Math.sin(tick * 0.32);
        return closestObs;
    }

    /**
     * Queries SpatialBST around the projected path to detect learned DANGER_MEMORY cells.
     */
    private SpatialNode findNearbyDangerMemoryLocked(int centerGx, int centerGz) {
        for (int dx = -1; dx <= 1; dx++) {
            for (int dz = -1; dz <= 1; dz++) {
                int gx = centerGx + dx;
                int gz = centerGz + dz;
                if (gx < 0 || gx >= SpatialBST.ARENA_SIZE || gz < 0 || gz >= SpatialBST.ARENA_SIZE) {
                    continue;
                }
                SpatialBST.SearchResult res = spatialBst.search(gx, gz);
                if (res.found && res.node != null && "DANGER_MEMORY".equals(res.node.zoneTag)) {
                    return res.node;
                }
            }
        }
        return null;
    }

    /**
     * Selects the safest interior point maximizing minimum clearance from ALL active threats.
     */
    private void pickSafeMultiThreatEscapeTargetLocked() {
        double[][] candidates = new double[][] {
            { 8.5, 8.5 }, { 23.5, 8.5 }, { 8.5, 23.5 }, { 23.5, 23.5 },
            { 16.0, 6.5 }, { 16.0, 25.5 }, { 6.5, 16.0 }, { 25.5, 16.0 },
            { 16.0, 16.0 }
        };

        double bestScore = -1e9;
        double bestX = 16.0;
        double bestZ = 16.0;
        escapeZigzagSign = -escapeZigzagSign;

        for (int i = 0; i < candidates.length; i++) {
            double[] clamped = clampPointToTable(
                candidates[i][0] + escapeZigzagSign * 1.1,
                candidates[i][1] - escapeZigzagSign * 0.9
            );
            double cx = clamped[0];
            double cz = clamped[1];
            if (!isInsideTableContour(cx, cz, 1.2) || isInsideObstacle(cx, cz)) continue;
            double distFromFly = Math.hypot(cx - fly.x, cz - fly.z);
            if (distFromFly < 4.0) continue;

            // Maximize minimum distance from EVERY active threat simultaneously
            double minThreatDist = 1e9;
            double sumThreatDist = 0.0;
            for (int c = 0; c < activeCueCount; c++) {
                if (!activeCues[c].isThreat()) continue;
                double d = Math.hypot(cx - (activeCues[c].event.gx + 0.5), cz - (activeCues[c].event.gz + 0.5));
                if (d < minThreatDist) minThreatDist = d;
                sumThreatDist += d;
            }
            double score = minThreatDist * 2.2 + sumThreatDist * 0.35 - Math.abs(distFromFly - 13.0) * 0.3 + rng.nextDouble();
            if (score > bestScore) {
                bestScore = score;
                bestX = cx;
                bestZ = cz;
            }
        }
        escapeTargetX = bestX;
        escapeTargetZ = bestZ;
        fly.targetGx = clampGrid((int) Math.floor(bestX));
        fly.targetGz = clampGrid((int) Math.floor(bestZ));
    }

    private void updateDrivesLocked() {
        if ("ESCAPE".equals(fly.behaviorMode)) {
            driveStress = clampDrive(driveStress - 0.35);
            driveHunger = clampDrive(driveHunger + 0.45);
        } else if ("INVESTIGATE".equals(fly.behaviorMode)) {
            driveStress = clampDrive(driveStress - 1.1);
            driveCuriosity = clampDrive(driveCuriosity + 0.15);
        } else if ("FEEDING".equals(fly.behaviorMode)) {
            driveStress = clampDrive(driveStress - 1.8);
        } else {
            driveStress = clampDrive(driveStress - 1.5);
            driveHunger = clampDrive(driveHunger + 0.40);
            driveCuriosity = clampDrive(driveCuriosity + 0.35);
        }
    }

    private static double clampDrive(double v) {
        if (v < 0.0) return 0.0;
        if (v > 100.0) return 100.0;
        return v;
    }

    private void recordRegionActivationLocked(BrainRegion region, String behaviorMode) {
        int rIdx = region.ordinal();
        int bIdx = behaviorIndex(behaviorMode);
        regionCounts[rIdx]++;
        actionRegionMatrix[bIdx][rIdx]++;
        totalActivations++;
        regionIntensity[rIdx] = Math.min(1.0, regionIntensity[rIdx] + 0.42);
    }

    private static int behaviorIndex(String mode) {
        if ("ESCAPE".equals(mode)) return 2;
        if ("INVESTIGATE".equals(mode)) return 1;
        if ("FEEDING".equals(mode)) return 3;
        return 0;
    }

    private void advanceWaypointTarget() {
        if (activePreset != null && activePreset.waypoints.length > 0) {
            waypointIndex = (waypointIndex + 1) % activePreset.waypoints.length;
            fly.targetGx = activePreset.waypoints[waypointIndex][0];
            fly.targetGz = activePreset.waypoints[waypointIndex][1];
            aiDecisionReason = "Following preset survey route to (" + fly.targetGx + ", " + fly.targetGz + ").";
        } else {
            pickBstGuidedWaypoint();
        }
    }

    private void pickBstGuidedWaypoint() {
        if (driveHunger >= 52.0 && driveStress < 28.0 && feedingCooldownTicks == 0) {
            ObstacleDef dish = OBSTACLES[2];
            fly.targetGx = clampGrid((int) Math.floor(dish.cx + 1.5));
            fly.targetGz = clampGrid((int) Math.floor(dish.cz - 1.5));
            aiDecisionReason = "Elevated hunger steered flight toward the Ceramic Food Bowl to feed.";
            return;
        }

        int[][] offsets = { { 7, 2 }, { -7, -2 }, { 2, 7 }, { -2, -7 }, { 5, -5 }, { -5, 5 } };
        int bestGx = 16;
        int bestGz = 16;
        double bestScore = -1e9;
        boolean pickedUnmapped = false;

        for (int i = 0; i < offsets.length; i++) {
            double candX = fly.gx + offsets[i][0] + (rng.nextInt(5) - 2) + 0.5;
            double candZ = fly.gz + offsets[i][1] + (rng.nextInt(5) - 2) + 0.5;
            double[] clamped = clampPointToTable(candX, candZ);
            int gx = clampGrid((int) Math.floor(clamped[0]));
            int gz = clampGrid((int) Math.floor(clamped[1]));
            if (!isInsideTableContour(gx + 0.5, gz + 0.5, 0.8) || isInsideObstacle(gx + 0.5, gz + 0.5)) continue;
            SpatialBST.SearchResult probe = spatialBst.search(gx, gz);
            double dangerPenalty = (probe.found && "DANGER_MEMORY".equals(probe.node.zoneTag)) ? -80.0 : 0.0;
            double noveltyBonus = probe.found ? -probe.node.visitCount * 6.0 : 30.0;
            double score = noveltyBonus + dangerPenalty + (driveCuriosity * 0.25) + rng.nextDouble() * 5.0;
            if (score > bestScore) {
                bestScore = score;
                bestGx = gx;
                bestGz = gz;
                pickedUnmapped = !probe.found;
            }
        }
        fly.targetGx = bestGx;
        fly.targetGz = bestGz;
        aiDecisionReason = pickedUnmapped
            ? "Curiosity probed Spatial BST and chose unmapped wooden tabletop frontier (" + bestGx + ", " + bestGz + ")."
            : "Central Complex selected safe open tabletop waypoint (" + bestGx + ", " + bestGz + ").";
    }

    private void publishResearchMilestoneLocked(String sentence) {
        if (sentence == null || sentence.isEmpty()) return;
        this.researchSummary = sentence;
        this.summaryVersion++;
        this.lastSummaryTick = tick;
        this.lastSummaryMode = fly.behaviorMode;

        String entry = "[T" + tick + "] " + sentence;
        if (researchLogCount < MAX_RESEARCH_LOG) {
            researchLog[researchLogCount++] = entry;
        } else {
            for (int i = 1; i < MAX_RESEARCH_LOG; i++) {
                researchLog[i - 1] = researchLog[i];
            }
            researchLog[MAX_RESEARCH_LOG - 1] = entry;
        }
    }

    private String composeReadableMilestoneSentenceLocked() {
        BrainRegion[] regions = BrainRegion.values();
        int topIdx = 0;
        for (int i = 1; i < REGION_COUNT; i++) {
            if (regionCounts[i] > regionCounts[topIdx]) topIdx = i;
        }
        int threats = countActiveThreatsLocked();
        if ("ESCAPE".equals(fly.behaviorMode)) {
            return "The fly is actively evading " + threats + " live hazard" + (threats == 1 ? "" : "s")
                + " via Giant Fiber System steering away from both threats and walls. "
                + regions[topIdx].displayName + " leads cumulative session activity while Spatial BST records danger zones.";
        }
        if ("INVESTIGATE".equals(fly.behaviorMode)) {
            ActiveCue f = findCueBySeqLocked(primaryFocusArrivalSeq);
            String targetName = f != null ? formatStimulusName(f.event.type) : "sensory cues";
            return "Utility AI is sampling " + targetName + " across " + activeCueCount
                + " active chamber stimuli with sensory adaptation guiding rotation. "
                + regions[topIdx].displayName + " currently leads session activity.";
        }
        if ("FEEDING".equals(fly.behaviorMode)) {
            if ("BOWL_RIM".equals(fly.perchSurface)) {
                return "The fly is perched calmly on the Ceramic Food Bowl rim to replenish hunger. "
                    + "Subesophageal Zone drives feeding telemetry while Spatial BST maintains wooden tabletop memory.";
            }
            return "The fly is landed calmly to rest and groom its forelegs on the wooden stump environment. "
                + "All six legs are grounded while Spatial BST retains mapped territory.";
        }
        return "The fly is cruising calmly above the wooden stump table around the Water Glass, Glass Honey Jar, and Ceramic Food Bowl using Spatial BST frontier search. "
            + regions[topIdx].displayName + " leads overall activity across " + spatialBst.size() + " indexed coordinates.";
    }

    /**
     * Returns the exact interpolated playable radius of the wooden stump tabletop
     * along vector (dx, dz) relative to tabletop center (16, 16) in O(1) time.
     */
    public static double getTablePlayableRadius(double dx, double dz) {
        double angle = Math.atan2(dz, dx); // -pi .. +pi
        double norm = (angle + Math.PI) / (2.0 * Math.PI);
        double scaled = norm * CONTOUR_SECTORS;
        int idx0 = ((int) Math.floor(scaled)) % CONTOUR_SECTORS;
        if (idx0 < 0) idx0 += CONTOUR_SECTORS;
        int idx1 = (idx0 + 1) % CONTOUR_SECTORS;
        double frac = scaled - Math.floor(scaled);
        return STUMP_PLAYABLE_RADII[idx0] * (1.0 - frac) + STUMP_PLAYABLE_RADII[idx1] * frac;
    }

    public static boolean isInsideTableContour(double x, double z) {
        return isInsideTableContour(x, z, 0.0);
    }

    public static boolean isInsideTableContour(double x, double z, double extraInset) {
        double dx = x - STUMP_CENTER_X;
        double dz = z - STUMP_CENTER_Z;
        double maxR = Math.max(4.0, getTablePlayableRadius(dx, dz) - extraInset);
        return Math.hypot(dx, dz) <= maxR;
    }

    public static double[] clampPointToTable(double x, double z) {
        double dx = x - STUMP_CENTER_X;
        double dz = z - STUMP_CENTER_Z;
        double r = Math.hypot(dx, dz);
        double maxR = getTablePlayableRadius(dx, dz);
        if (r > maxR && r > 1e-6) {
            double scale = maxR / r;
            return new double[] { STUMP_CENTER_X + dx * scale, STUMP_CENTER_Z + dz * scale };
        }
        return new double[] { x, z };
    }

    private static boolean isInsideObstacle(double x, double z) {
        for (int i = 0; i < OBSTACLES.length; i++) {
            ObstacleDef obs = OBSTACLES[i];
            if (Math.hypot(x - obs.cx, z - obs.cz) < obs.radius + 0.9) return true;
        }
        return false;
    }

    private static int clampGrid(int v) {
        if (v < 0) return 0;
        if (v >= SpatialBST.ARENA_SIZE) return SpatialBST.ARENA_SIZE - 1;
        return v;
    }

    private static boolean isVisualStimulus(String type) {
        return "PREDATOR_SHADOW".equals(type) || "LIGHT_FLASH".equals(type);
    }

    private static String normalizeStimulusType(String type) {
        if (type == null) return "PREDATOR_SHADOW";
        String up = type.trim().toUpperCase();
        switch (up) {
            case "PREDATOR_SHADOW":
            case "THERMAL_SPIKE":
            case "LIGHT_FLASH":
            case "ODOR_PLUME":
                return up;
            default:
                return "ODOR_PLUME";
        }
    }

    private static String formatStimulusName(String type) {
        if ("PREDATOR_SHADOW".equals(type)) return "Predator Shadow";
        if ("THERMAL_SPIKE".equals(type)) return "Thermal Spike";
        if ("LIGHT_FLASH".equals(type)) return "Light Flash";
        if ("ODOR_PLUME".equals(type)) return "Odor Plume";
        return type;
    }

    private static int defaultPriorityFor(String type) {
        switch (type) {
            case "PREDATOR_SHADOW": return 95;
            case "THERMAL_SPIKE":   return 75;
            case "LIGHT_FLASH":     return 55;
            case "ODOR_PLUME":      return 35;
            default:                return 40;
        }
    }

    public String searchBstJson(int gx, int gz) {
        synchronized (engineLock) {
            SpatialBST.SearchResult res = spatialBst.search(gx, gz);
            seqId++;
            setRegionLocked(BrainRegion.CENTRAL_COMPLEX);
            activeTask = res.found
                ? "Manual BST lookup HIT at (" + gx + ", " + gz + ") in " + res.hops + " hops"
                : "Manual BST lookup MISS at (" + gx + ", " + gz + ") after " + res.hops + " hops";
            triggerReason = "Interactive Spatial BST Search query (key=" + res.key + ")";
            lastDelta = new DsaEventDelta(
                "BST", "SEARCH", "key=" + res.key + " found=" + res.found + " hops=" + res.hops, "Spatial BST lookup"
            );
            recordRegionActivationLocked(activeRegion, fly.behaviorMode);

            JsonWriter j = new JsonWriter();
            j.beginObject()
                .key("found").boolValue(res.found).comma()
                .key("key").numberValue(res.key).comma()
                .key("gx").numberValue(gx).comma()
                .key("gz").numberValue(gz).comma()
                .key("hops").numberValue(res.hops).comma()
                .key("pathKeys").beginArray();
            for (int i = 0; i < res.pathKeys.length; i++) {
                if (i > 0) j.comma();
                j.numberValue(res.pathKeys[i]);
            }
            j.endArray().comma()
                .key("algorithm").stringValue("Spatial BST Search").comma()
                .key("node");
            if (res.node == null) j.nullValue();
            else writeSpatialNode(j, res.node);
            j.endObject();
            return j.toString();
        }
    }

    public String deleteBstJson(int gx, int gz) {
        synchronized (engineLock) {
            SpatialBST.SearchResult before = spatialBst.search(gx, gz);
            boolean wasDanger = before.found && before.node != null && "DANGER_MEMORY".equals(before.node.zoneTag);
            boolean deleted = spatialBst.delete(gx, gz);
            seqId++;
            if (deleted) {
                setRegionLocked(BrainRegion.MUSHROOM_BODY);
                activeTask = "Pruned spatial node (" + gx + ", " + gz + ") from spatial tree";
                triggerReason = wasDanger
                    ? "Erased remembered danger cell via Spatial BST deletion"
                    : "Manual BST delete (in-order successor replacement)";
                lastDelta = new DsaEventDelta(
                    "BST", "DELETE", "pruned (" + gx + "," + gz + ") size=" + spatialBst.size(), "Spatial BST deletion"
                );
                recordRegionActivationLocked(activeRegion, fly.behaviorMode);
                if (wasDanger) {
                    publishResearchMilestoneLocked(
                        "Deleted danger memory at (" + gx + ", " + gz + ") via Spatial BST delete. Fly is now free to enter that coordinate."
                    );
                }
            }
            JsonWriter j = new JsonWriter();
            j.beginObject()
                .key("deleted").boolValue(deleted).comma()
                .key("wasDanger").boolValue(wasDanger).comma()
                .key("gx").numberValue(gx).comma()
                .key("gz").numberValue(gz).comma()
                .key("remainingNodes").numberValue(spatialBst.size()).comma()
                .key("height").numberValue(spatialBst.getHeight())
                .endObject();
            return j.toString();
        }
    }

    public String getSortedReportJson(String target, String metric) {
        synchronized (engineLock) {
            JsonWriter j = new JsonWriter();
            if ("telemetry".equalsIgnoreCase(target)) {
                TelemetryEntry[] raw = telemetryRing.toChronologicalArray();
                MergeSorter.TelemetrySortResult res = MergeSorter.sortTelemetry(raw, metric);
                j.beginObject()
                    .key("target").stringValue("telemetry").comma()
                    .key("metric").stringValue(res.metric).comma()
                    .key("algorithm").stringValue("MergeSort").comma()
                    .key("count").numberValue(res.items.length).comma()
                    .key("comparisons").numberValue(res.comparisons).comma()
                    .key("items").beginArray();
                for (int i = 0; i < res.items.length; i++) {
                    if (i > 0) j.comma();
                    writeTelemetryEntry(j, res.items[i]);
                }
                j.endArray().endObject();
            } else {
                SpatialNode[] raw = spatialBst.inOrderTraversal();
                MergeSorter.SpatialSortResult res = MergeSorter.sortSpatialNodes(raw, metric);
                j.beginObject()
                    .key("target").stringValue("spatial").comma()
                    .key("metric").stringValue(res.metric).comma()
                    .key("algorithm").stringValue("MergeSort").comma()
                    .key("count").numberValue(res.items.length).comma()
                    .key("comparisons").numberValue(res.comparisons).comma()
                    .key("items").beginArray();
                for (int i = 0; i < res.items.length; i++) {
                    if (i > 0) j.comma();
                    writeSpatialNode(j, res.items[i]);
                }
                j.endArray().endObject();
            }
            return j.toString();
        }
    }

    public String toSnapshotJson() {
        synchronized (engineLock) {
            JsonWriter j = new JsonWriter();
            j.beginObject()
                .key("epochId").numberValue(epochId).comma()
                .key("seqId").numberValue(seqId).comma()
                .key("tick").numberValue(tick).comma()
                .key("running").boolValue(running).comma()
                .key("speed").numberValue(speed).comma()
                .key("activePresetId").stringValue(activePresetId).comma()
                .key("arenaSize").numberValue(SpatialBST.ARENA_SIZE).comma()
                .key("researchSummary").stringValue(researchSummary).comma()
                .key("summaryVersion").numberValue(summaryVersion).comma();

            j.key("researchLog").beginArray();
            for (int i = 0; i < researchLogCount; i++) {
                if (i > 0) j.comma();
                j.stringValue(researchLog[i]);
            }
            j.endArray().comma();

            j.key("aiDrives").beginObject()
                .key("stress").numberValue(driveStress).comma()
                .key("hunger").numberValue(driveHunger).comma()
                .key("curiosity").numberValue(driveCuriosity).comma()
                .key("decisionReason").stringValue(aiDecisionReason)
                .endObject().comma();

            j.key("fly").beginObject()
                .key("x").numberValue(fly.x).comma()
                .key("y").numberValue(fly.y).comma()
                .key("z").numberValue(fly.z).comma()
                .key("gx").numberValue(fly.gx).comma()
                .key("gz").numberValue(fly.gz).comma()
                .key("headingRad").numberValue(fly.headingRad).comma()
                .key("velocity").numberValue(fly.velocity).comma()
                .key("wingFreqHz").numberValue(fly.wingFreqHz).comma()
                .key("behaviorMode").stringValue(fly.behaviorMode).comma()
                .key("targetGx").numberValue(fly.targetGx).comma()
                .key("targetGz").numberValue(fly.targetGz).comma()
                .key("landed").boolValue(fly.landed).comma()
                .key("surfaceY").numberValue(fly.surfaceY).comma()
                .key("perchSurface").stringValue(fly.perchSurface)
                .endObject().comma();

            j.key("tableContour").beginObject()
                .key("centerX").numberValue(STUMP_CENTER_X).comma()
                .key("centerZ").numberValue(STUMP_CENTER_Z).comma()
                .key("playableRadii").beginArray();
            for (int i = 0; i < CONTOUR_SECTORS; i++) {
                if (i > 0) j.comma();
                j.numberValue(STUMP_PLAYABLE_RADII[i]);
            }
            j.endArray().comma()
                .key("visualEdgeRadii").beginArray();
            for (int i = 0; i < CONTOUR_SECTORS; i++) {
                if (i > 0) j.comma();
                j.numberValue(STUMP_VISUAL_EDGE_RADII[i]);
            }
            j.endArray().endObject().comma();

            j.key("obstacles").beginArray();
            for (int i = 0; i < OBSTACLES.length; i++) {
                if (i > 0) j.comma();
                ObstacleDef o = OBSTACLES[i];
                j.beginObject()
                    .key("id").stringValue(o.id).comma()
                    .key("label").stringValue(o.label).comma()
                    .key("kind").stringValue(o.kind).comma()
                    .key("cx").numberValue(o.cx).comma()
                    .key("cz").numberValue(o.cz).comma()
                    .key("radius").numberValue(o.radius).comma()
                    .key("height").numberValue(o.height)
                    .endObject();
            }
            j.endArray().comma();

            j.key("activeBrainState").beginObject()
                .key("regionId").stringValue(activeRegion.regionId).comma()
                .key("prevRegionId").stringValue(prevRegion.regionId).comma()
                .key("displayName").stringValue(activeRegion.displayName).comma()
                .key("anatomicalRole").stringValue(activeRegion.anatomicalRole).comma()
                .key("activeTask").stringValue(activeTask).comma()
                .key("triggerReason").stringValue(triggerReason).comma()
                .key("dsaSource").stringValue(activeRegion.dsaSource).comma()
                .key("dsaOperation").stringValue(activeRegion.dsaOperation).comma()
                .key("accentHex").stringValue(activeRegion.accentHex)
                .endObject().comma();

            BrainRegion[] regions = BrainRegion.values();
            j.key("brainAnalytics").beginObject()
                .key("totalActivations").numberValue(totalActivations).comma()
                .key("regions").beginArray();
            for (int i = 0; i < regions.length; i++) {
                if (i > 0) j.comma();
                double pct = totalActivations == 0 ? 0.0 : (regionCounts[i] * 100.0) / totalActivations;
                j.beginObject()
                    .key("regionId").stringValue(regions[i].regionId).comma()
                    .key("displayName").stringValue(regions[i].displayName).comma()
                    .key("anatomicalRole").stringValue(regions[i].anatomicalRole).comma()
                    .key("dsaSource").stringValue(regions[i].dsaSource).comma()
                    .key("accentHex").stringValue(regions[i].accentHex).comma()
                    .key("count").numberValue(regionCounts[i]).comma()
                    .key("percent").numberValue(pct).comma()
                    .key("intensity").numberValue(regionIntensity[i])
                    .endObject();
            }
            j.endArray().comma()
                .key("actionMatrix").beginObject();
            String[] behaviorNames = { "EXPLORE", "INVESTIGATE", "ESCAPE", "FEEDING" };
            for (int b = 0; b < behaviorNames.length; b++) {
                if (b > 0) j.comma();
                j.key(behaviorNames[b]).beginObject();
                long bTotal = 0;
                for (int r = 0; r < regions.length; r++) {
                    bTotal += actionRegionMatrix[b][r];
                }
                j.key("total").numberValue(bTotal).comma()
                    .key("counts").beginObject();
                for (int r = 0; r < regions.length; r++) {
                    if (r > 0) j.comma();
                    j.key(regions[r].regionId).numberValue(actionRegionMatrix[b][r]);
                }
                j.endObject().endObject();
            }
            j.endObject().endObject().comma();

            j.key("lastDelta").beginObject()
                .key("dsaSource").stringValue(lastDelta.dsaSource).comma()
                .key("operation").stringValue(lastDelta.operation).comma()
                .key("detail").stringValue(lastDelta.detail).comma()
                .key("complexityNote").stringValue(lastDelta.complexityNote)
                .endObject().comma();

            // Simultaneous active world cues (multiple predators, odors, lights, thermal spikes!)
            j.key("activeCues").beginArray();
            for (int i = 0; i < activeCueCount; i++) {
                if (i > 0) j.comma();
                ActiveCue c = activeCues[i];
                writeStimulus(j, c.event, c.ticksRemaining, c.maxTicks,
                    c.isThreat(), c.event.arrivalSeq == primaryFocusArrivalSeq, c.exposureTicks);
            }
            j.endArray().comma();

            // Backward-compatible primary activeStimulus field
            j.key("activeStimulus");
            if (activeCueCount == 0) {
                j.nullValue();
            } else {
                ActiveCue primary = findCueBySeqLocked(primaryFocusArrivalSeq);
                if (primary == null) primary = activeCues[0];
                writeStimulus(j, primary.event, primary.ticksRemaining, primary.maxTicks,
                    primary.isThreat(), true, primary.exposureTicks);
            }
            j.comma();

            StimulusEvent[] queued = sensoryPq.toOrderedSnapshot();
            j.key("queuedStimuli").beginArray();
            for (int i = 0; i < queued.length; i++) {
                if (i > 0) j.comma();
                writeStimulus(j, queued[i], 0, 0, queued[i].priority >= 70, false, 0);
            }
            j.endArray().comma();

            // Learned aversive memory pulse & BST mapped cells
            j.key("avoidedDangerCell");
            if (avoidedDangerPulseTicks > 0 && avoidedDangerGx >= 0) {
                j.beginObject()
                    .key("gx").numberValue(avoidedDangerGx).comma()
                    .key("gz").numberValue(avoidedDangerGz)
                    .endObject();
            } else {
                j.nullValue();
            }
            j.comma();

            SpatialNode[] mapped = spatialBst.inOrderTraversal();
            int dangerCount = 0;
            for (int i = 0; i < mapped.length; i++) {
                if ("DANGER_MEMORY".equals(mapped[i].zoneTag)) dangerCount++;
            }

            j.key("bst").beginObject()
                .key("nodeCount").numberValue(spatialBst.size()).comma()
                .key("dangerCount").numberValue(dangerCount).comma()
                .key("height").numberValue(spatialBst.getHeight()).comma()
                .key("idealHeight").numberValue(spatialBst.getIdealHeight()).comma()
                .key("skewRatio").numberValue(spatialBst.getSkewRatio()).comma()
                .key("lastSearchHops").numberValue(spatialBst.getLastSearchHops()).comma()
                .key("lastSearchKey").numberValue(spatialBst.getLastSearchKey()).comma()
                .key("lastSearchFound").boolValue(spatialBst.isLastSearchFound()).comma()
                .key("totalInserts").numberValue(spatialBst.getTotalInserts()).comma()
                .key("totalSearches").numberValue(spatialBst.getTotalSearches()).comma()
                .key("totalDeletes").numberValue(spatialBst.getTotalDeletes())
                .endObject().comma();

            j.key("mappedCells").beginArray();
            for (int i = 0; i < mapped.length; i++) {
                if (i > 0) j.comma();
                writeSpatialNode(j, mapped[i]);
            }
            j.endArray().comma();

            StimulusEvent top = sensoryPq.peek();
            j.key("pq").beginObject()
                .key("size").numberValue(sensoryPq.size()).comma()
                .key("activeWorldCount").numberValue(activeCueCount).comma()
                .key("capacity").numberValue(sensoryPq.capacity()).comma()
                .key("totalPushed").numberValue(sensoryPq.getTotalPushed()).comma()
                .key("totalPopped").numberValue(sensoryPq.getTotalPopped()).comma()
                .key("capacityRejected").numberValue(sensoryPq.getCapacityRejected()).comma()
                .key("preemptions").numberValue(preemptionCount).comma()
                .key("lastHeapSwaps").numberValue(sensoryPq.getLastHeapSwaps()).comma()
                .key("topItem");
            if (top == null) j.nullValue();
            else writeStimulus(j, top, 0, 0, top.priority >= 70, false, 0);
            j.endObject().comma();

            TelemetryEntry[] logEntries = telemetryRing.toChronologicalArray();
            j.key("ring").beginObject()
                .key("size").numberValue(telemetryRing.size()).comma()
                .key("capacity").numberValue(telemetryRing.capacity()).comma()
                .key("head").numberValue(telemetryRing.getHead()).comma()
                .key("tail").numberValue(telemetryRing.getTail()).comma()
                .key("totalWrites").numberValue(telemetryRing.getTotalWrites()).comma()
                .key("wrapCount").numberValue(telemetryRing.getWrapCount()).comma()
                .key("overwrittenCount").numberValue(telemetryRing.getOverwrittenCount()).comma()
                .key("entries").beginArray();
            for (int i = 0; i < logEntries.length; i++) {
                if (i > 0) j.comma();
                writeTelemetryEntry(j, logEntries[i]);
            }
            j.endArray().endObject().comma();

            PresetRegistry.PresetDef[] presets = PresetRegistry.allPresets();
            j.key("presets").beginArray();
            for (int i = 0; i < presets.length; i++) {
                if (i > 0) j.comma();
                j.beginObject()
                    .key("id").stringValue(presets[i].id).comma()
                    .key("label").stringValue(presets[i].label).comma()
                    .key("description").stringValue(presets[i].description).comma()
                    .key("seed").numberValue(presets[i].seed)
                    .endObject();
            }
            j.endArray().endObject();

            return j.toString();
        }
    }

    private static void writeSpatialNode(JsonWriter j, SpatialNode n) {
        j.beginObject()
            .key("key").numberValue(n.key).comma()
            .key("gx").numberValue(n.gx).comma()
            .key("gz").numberValue(n.gz).comma()
            .key("visitCount").numberValue(n.visitCount).comma()
            .key("salience").numberValue(n.salience).comma()
            .key("lastVisitedTick").numberValue(n.lastVisitedTick).comma()
            .key("zoneTag").stringValue(n.zoneTag)
            .endObject();
    }

    private static void writeStimulus(
        JsonWriter j, StimulusEvent s, int ticksRem, int maxTicks,
        boolean isThreat, boolean isPrimary, int exposureTicks
    ) {
        j.beginObject()
            .key("arrivalSeq").numberValue(s.arrivalSeq).comma()
            .key("type").stringValue(s.type).comma()
            .key("priority").numberValue(s.priority).comma()
            .key("gx").numberValue(s.gx).comma()
            .key("gz").numberValue(s.gz).comma()
            .key("createdTick").numberValue(s.createdTick).comma()
            .key("source").stringValue(s.source).comma()
            .key("ticksRemaining").numberValue(ticksRem).comma()
            .key("maxTicks").numberValue(maxTicks).comma()
            .key("isThreat").boolValue(isThreat).comma()
            .key("isPrimary").boolValue(isPrimary).comma()
            .key("exposureTicks").numberValue(exposureTicks)
            .endObject();
    }

    private static void writeTelemetryEntry(JsonWriter j, TelemetryEntry t) {
        j.beginObject()
            .key("tick").numberValue(t.tick).comma()
            .key("seqId").numberValue(t.seqId).comma()
            .key("brainRegionId").stringValue(t.brainRegionId).comma()
            .key("dsaSource").stringValue(t.dsaSource).comma()
            .key("operation").stringValue(t.operation).comma()
            .key("summary").stringValue(t.summary).comma()
            .key("flyGx").numberValue(t.flyGx).comma()
            .key("flyGz").numberValue(t.flyGz).comma()
            .key("priority").numberValue(t.priority)
            .endObject();
    }

    public long computeDeterministicHash() {
        synchronized (engineLock) {
            long h = 0xcbf29ce484222325L;
            h = fnv(h, tick);
            h = fnv(h, fly.gx);
            h = fnv(h, fly.gz);
            h = fnv(h, Math.round(fly.x * 1000.0));
            h = fnv(h, Math.round(fly.z * 1000.0));
            h = fnv(h, activeRegion.ordinal());
            h = fnv(h, activeCueCount);
            h = fnv(h, totalActivations);
            h = fnv(h, Math.round(driveStress * 100.0));
            h = fnv(h, Math.round(driveHunger * 100.0));
            h = fnv(h, Math.round(driveCuriosity * 100.0));
            for (int i = 0; i < REGION_COUNT; i++) h = fnv(h, regionCounts[i]);
            h = fnv(h, spatialBst.size());
            h = fnv(h, spatialBst.getHeight());
            h = fnv(h, sensoryPq.size());
            h = fnv(h, preemptionCount);
            h = fnv(h, telemetryRing.size());
            h = fnv(h, telemetryRing.getHead());
            h = fnv(h, telemetryRing.getTail());
            h = fnv(h, telemetryRing.getWrapCount());
            h = fnv(h, telemetryRing.getOverwrittenCount());
            SpatialNode[] nodes = spatialBst.inOrderTraversal();
            for (int i = 0; i < nodes.length; i++) {
                h = fnv(h, nodes[i].key);
                h = fnv(h, nodes[i].visitCount);
            }
            return h;
        }
    }

    private static long fnv(long h, long value) {
        h ^= value;
        h *= 0x100000001b3L;
        return h;
    }

    public long getEpochId() { synchronized (engineLock) { return epochId; } }
    public long getSeqId() { synchronized (engineLock) { return seqId; } }
    public long getTick() { synchronized (engineLock) { return tick; } }
    public boolean isRunning() { synchronized (engineLock) { return running; } }
    public double getSpeed() { synchronized (engineLock) { return speed; } }
    public BrainRegion getActiveRegion() { synchronized (engineLock) { return activeRegion; } }
    public long getPreemptionCount() { synchronized (engineLock) { return preemptionCount; } }
    public long getTotalActivations() { synchronized (engineLock) { return totalActivations; } }
    public int getActiveCueCount() { synchronized (engineLock) { return activeCueCount; } }
    public long getPrimaryFocusArrivalSeq() { synchronized (engineLock) { return primaryFocusArrivalSeq; } }
    public FlyState getFlySnapshotCopy() {
        synchronized (engineLock) {
            FlyState copy = new FlyState();
            copy.x = fly.x; copy.y = fly.y; copy.z = fly.z;
            copy.gx = fly.gx; copy.gz = fly.gz;
            copy.behaviorMode = fly.behaviorMode;
            return copy;
        }
    }
    public SpatialBST getSpatialBst() { return spatialBst; }
    public SensoryPriorityQueue getSensoryPq() { return sensoryPq; }
    public TelemetryRingBuffer getTelemetryRing() { return telemetryRing; }
}
