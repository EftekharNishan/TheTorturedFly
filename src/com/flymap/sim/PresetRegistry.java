package com.flymap.sim;

/**
 * Registry of 3 deterministic, tick-indexed demo presets.
 * Loading any preset atomically resets all DSA structures and reseeds the PRNG
 * so every live demo run reproduces exact brain-region shifts and heap orderings.
 */
public final class PresetRegistry {

    public static final class ScheduledCue {
        public final long tick;
        public final String type;
        public final int priority;
        public final int gx;
        public final int gz;

        public ScheduledCue(long tick, String type, int priority, int gx, int gz) {
            this.tick = tick;
            this.type = type;
            this.priority = priority;
            this.gx = gx;
            this.gz = gz;
        }
    }

    public static final class PresetDef {
        public final String id;
        public final String label;
        public final String description;
        public final long seed;
        public final ScheduledCue[] cues;
        public final int[][] waypoints;

        public PresetDef(
            String id,
            String label,
            String description,
            long seed,
            ScheduledCue[] cues,
            int[][] waypoints
        ) {
            this.id = id;
            this.label = label;
            this.description = description;
            this.seed = seed;
            this.cues = cues;
            this.waypoints = waypoints;
        }
    }

    public static final String PRESET_THREAT = "THREAT_PREEMPTION";
    public static final String PRESET_SWEEP = "SPATIAL_MAPPING_SWEEP";
    public static final String PRESET_OVERLOAD = "SENSORY_OVERLOAD_BURST";

    private static final PresetDef[] PRESETS = new PresetDef[] {
        new PresetDef(
            PRESET_THREAT,
            "Threat Preemption",
            "Escalating stimuli (35 -> 60 -> 95) proving max-heap preemption and Giant Fiber escape",
            104729L,
            new ScheduledCue[] {
                new ScheduledCue(14, "ODOR_PLUME", 35, 22, 16),
                new ScheduledCue(20, "LIGHT_FLASH", 60, 12, 22),
                new ScheduledCue(24, "PREDATOR_SHADOW", 95, 17, 15)
            },
            new int[][] {
                { 22, 16 }, { 21, 22 }, { 11, 22 }, { 10, 11 }, { 23, 11 }
            }
        ),
        new PresetDef(
            PRESET_SWEEP,
            "Spatial Sweep",
            "Structured multi-corridor flight highlighting BST bit-reversed key balance and lookups",
            224737L,
            new ScheduledCue[] {
                new ScheduledCue(35, "ODOR_PLUME", 30, 20, 12)
            },
            new int[][] {
                { 6, 16 }, { 26, 16 }, { 23, 8 }, { 9, 8 }, { 9, 24 }, { 23, 24 }, { 16, 16 }
            }
        ),
        new PresetDef(
            PRESET_OVERLOAD,
            "Overload Burst",
            "Rapid 6-cue burst with equal-priority ties (prio 70) and 64-slot ring buffer wrap-around",
            350377L,
            new ScheduledCue[] {
                new ScheduledCue(4, "ODOR_PLUME", 40, 20, 18),
                new ScheduledCue(6, "LIGHT_FLASH", 55, 12, 14),
                new ScheduledCue(8, "LIGHT_FLASH", 70, 23, 20),
                new ScheduledCue(10, "THERMAL_SPIKE", 70, 9, 21),
                new ScheduledCue(12, "PREDATOR_SHADOW", 98, 16, 16),
                new ScheduledCue(14, "THERMAL_SPIKE", 82, 24, 11)
            },
            new int[][] {
                { 23, 16 }, { 22, 22 }, { 10, 22 }, { 10, 10 }, { 22, 10 }
            }
        )
    };

    private PresetRegistry() {
    }

    public static PresetDef[] allPresets() {
        return PRESETS;
    }

    public static PresetDef findPreset(String id) {
        if (id == null) {
            return null;
        }
        for (int i = 0; i < PRESETS.length; i++) {
            if (PRESETS[i].id.equalsIgnoreCase(id.trim())) {
                return PRESETS[i];
            }
        }
        return null;
    }
}
