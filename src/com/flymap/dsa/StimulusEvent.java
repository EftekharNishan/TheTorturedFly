package com.flymap.dsa;

/**
 * Sensory stimulus payload queued in {@link SensoryPriorityQueue}.
 * Ordered by priority DESC, tie-broken deterministically by arrivalSeq ASC (FIFO).
 */
public final class StimulusEvent {
    public final long arrivalSeq;
    public final String type;
    public final int priority;
    public final int gx;
    public final int gz;
    public final long createdTick;
    public final String source;

    public StimulusEvent(
        long arrivalSeq,
        String type,
        int priority,
        int gx,
        int gz,
        long createdTick,
        String source
    ) {
        if (type == null || type.isEmpty()) {
            throw new IllegalArgumentException("Stimulus type must not be empty");
        }
        SpatialBST.validateCoords(gx, gz);
        this.arrivalSeq = arrivalSeq;
        this.type = type;
        this.priority = clampPriority(priority);
        this.gx = gx;
        this.gz = gz;
        this.createdTick = createdTick;
        this.source = (source == null || source.isEmpty()) ? "MANUAL" : source;
    }

    private static int clampPriority(int p) {
        if (p < 1) {
            return 1;
        }
        if (p > 100) {
            return 100;
        }
        return p;
    }
}
