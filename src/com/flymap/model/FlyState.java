package com.flymap.model;

/**
 * Kinematic and behavioral state of the autonomous fly agent in the 32x32 arena.
 */
public final class FlyState {
    public double x;
    public double y;
    public double z;
    public int gx;
    public int gz;
    public double headingRad;
    public double velocity;
    public double wingFreqHz;
    public String behaviorMode;
    public int targetGx;
    public int targetGz;
    public boolean landed;
    public double surfaceY;
    public String perchSurface;

    public FlyState() {
        resetToCenter();
    }

    public void resetToCenter() {
        this.x = 16.0;
        this.y = 2.0;
        this.z = 16.0;
        this.gx = 16;
        this.gz = 16;
        this.headingRad = 0.0;
        this.velocity = 0.45;
        this.wingFreqHz = 210.0;
        this.behaviorMode = "EXPLORE";
        this.targetGx = 20;
        this.targetGz = 16;
        this.landed = false;
        this.surfaceY = 0.0;
        this.perchSurface = "NONE";
    }
}
