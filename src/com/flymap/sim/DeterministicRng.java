package com.flymap.sim;

/**
 * Deterministic 64-bit SplitMix64 PRNG so presets and resets reproduce identically
 * across runs without relying on wall-clock entropy or java.util.Random.
 */
public final class DeterministicRng {
    private long state;

    public DeterministicRng(long seed) {
        this.state = seed;
    }

    public void reseed(long seed) {
        this.state = seed;
    }

    public long nextLong() {
        long z = (state += 0x9E3779B97F4A7C15L);
        z = (z ^ (z >>> 30)) * 0xBF58476D1CE4E5B9L;
        z = (z ^ (z >>> 27)) * 0x94D049BB133111EBL;
        return z ^ (z >>> 31);
    }

    public double nextDouble() {
        return ((nextLong() >>> 11) * 0x1.0p-53);
    }

    public int nextInt(int bound) {
        if (bound <= 0) {
            throw new IllegalArgumentException("Bound must be positive: " + bound);
        }
        long r = nextLong() >>> 1;
        return (int) (r % bound);
    }
}
