package com.flymap.dsa;

/**
 * Node record stored inside {@link SpatialBST}.
 * Represents a quantized arena cell indexed by a center-anchored bit-reversed Morton key.
 */
public final class SpatialNode {
    public final int key;
    public final int gx;
    public final int gz;
    public int visitCount;
    public double salience;
    public long lastVisitedTick;
    public String zoneTag;

    SpatialNode left;
    SpatialNode right;

    public SpatialNode(int key, int gx, int gz, double salience, long tick, String zoneTag) {
        this.key = key;
        this.gx = gx;
        this.gz = gz;
        this.visitCount = 1;
        this.salience = salience;
        this.lastVisitedTick = tick;
        this.zoneTag = zoneTag == null ? "EXPLORED" : zoneTag;
    }
}
