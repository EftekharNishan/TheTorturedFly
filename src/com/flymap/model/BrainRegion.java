package com.flymap.model;

/**
 * Single-source-of-truth schema for FlyMAP brain regions, coupled DSA structures,
 * tasks, and UI accent tokens. Serialized directly into every snapshot so the
 * frontend HUD never drifts out of sync with backend simulation transitions.
 */
public enum BrainRegion {
    CENTRAL_COMPLEX(
        "CENTRAL_COMPLEX",
        "Central Complex",
        "Spatial heading & path integration",
        "Evaluating flight coordinates against indexed spatial memory",
        "BST",
        "SEARCH",
        "#38BDF8"
    ),
    MUSHROOM_BODY(
        "MUSHROOM_BODY",
        "Mushroom Body",
        "Associative & spatial memory encoding",
        "Indexing newly visited spatial cell into coordinate tree",
        "BST",
        "INSERT",
        "#F59E0B"
    ),
    OPTIC_LOBE(
        "OPTIC_LOBE",
        "Optic Lobe",
        "Visual looming & luminance sensing",
        "Registering visual stimulus into sensory priority heap",
        "PQ",
        "PUSH",
        "#FB7185"
    ),
    ANTENNAL_LOBE(
        "ANTENNAL_LOBE",
        "Antennal Lobe",
        "Chemosensory & thermal gradient sensing",
        "Queueing olfactory or thermal cue into sensory priority heap",
        "PQ",
        "PUSH",
        "#A3E635"
    ),
    GIANT_FIBER_SYSTEM(
        "GIANT_FIBER_SYSTEM",
        "Giant Fiber System",
        "Rapid escape & urgent motor preemption",
        "Preempting routine flight to execute high-priority evasive maneuver",
        "PQ",
        "POP",
        "#EF4444"
    ),
    SUBESOPHAGEAL_ZONE(
        "SUBESOPHAGEAL_ZONE",
        "Subesophageal Zone",
        "Homeostatic & bounded state-stream logging",
        "Committing rolling telemetry frame to fixed-capacity ring buffer",
        "RING",
        "ENQUEUE",
        "#2DD4BF"
    );

    public final String regionId;
    public final String displayName;
    public final String anatomicalRole;
    public final String defaultTask;
    public final String dsaSource;
    public final String dsaOperation;
    public final String accentHex;

    BrainRegion(
        String regionId,
        String displayName,
        String anatomicalRole,
        String defaultTask,
        String dsaSource,
        String dsaOperation,
        String accentHex
    ) {
        this.regionId = regionId;
        this.displayName = displayName;
        this.anatomicalRole = anatomicalRole;
        this.defaultTask = defaultTask;
        this.dsaSource = dsaSource;
        this.dsaOperation = dsaOperation;
        this.accentHex = accentHex;
    }
}
