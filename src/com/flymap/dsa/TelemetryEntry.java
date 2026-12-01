package com.flymap.dsa;

/**
 * Immutable telemetry event record stored in {@link TelemetryRingBuffer}.
 */
public final class TelemetryEntry {
    public final long tick;
    public final long seqId;
    public final String brainRegionId;
    public final String dsaSource;
    public final String operation;
    public final String summary;
    public final int flyGx;
    public final int flyGz;
    public final int priority;

    public TelemetryEntry(
        long tick,
        long seqId,
        String brainRegionId,
        String dsaSource,
        String operation,
        String summary,
        int flyGx,
        int flyGz,
        int priority
    ) {
        this.tick = tick;
        this.seqId = seqId;
        this.brainRegionId = brainRegionId == null ? "UNKNOWN" : brainRegionId;
        this.dsaSource = dsaSource == null ? "SIM" : dsaSource;
        this.operation = operation == null ? "TICK" : operation;
        this.summary = summary == null ? "" : summary;
        this.flyGx = flyGx;
        this.flyGz = flyGz;
        this.priority = priority;
    }
}
