package com.flymap.dsa;

/**
 * Custom Fixed-Capacity Circular Queue (Ring Buffer) built from scratch over a raw array
 * (zero java.util collection shortcuts).
 *
 * <p>Overflow Policy: {@code OVERWRITE_OLDEST} in O(1) time so rolling telemetry
 * never suffers unbounded memory growth.
 * <p>Complexity: enqueue O(1), dequeue O(1), peek O(1).
 */
public final class TelemetryRingBuffer {
    public static final int DEFAULT_CAPACITY = 64;

    private final TelemetryEntry[] buffer;
    private int head;
    private int tail;
    private int size;

    private long totalWrites;
    private long wrapCount;
    private long overwrittenCount;

    public TelemetryRingBuffer() {
        this(DEFAULT_CAPACITY);
    }

    public TelemetryRingBuffer(int capacity) {
        if (capacity <= 0) {
            throw new IllegalArgumentException("Ring buffer capacity must be positive: " + capacity);
        }
        this.buffer = new TelemetryEntry[capacity];
        this.head = 0;
        this.tail = 0;
        this.size = 0;
    }

    /**
     * Writes an entry into the circular buffer in O(1).
     * When full, overwrites the oldest slot and advances {@code head}.
     */
    public boolean enqueue(TelemetryEntry entry) {
        if (entry == null) {
            throw new IllegalArgumentException("Cannot enqueue null telemetry entry");
        }
        boolean overwrote = false;
        if (size == buffer.length) {
            buffer[tail] = entry;
            head = (head + 1) % buffer.length;
            overwrittenCount++;
            overwrote = true;
        } else {
            buffer[tail] = entry;
            size++;
        }

        if (tail + 1 == buffer.length) {
            tail = 0;
            wrapCount++;
        } else {
            tail++;
        }
        totalWrites++;
        return overwrote;
    }

    /**
     * Removes and returns the oldest entry in O(1), or {@code null} when empty.
     */
    public TelemetryEntry dequeue() {
        if (size == 0) {
            return null;
        }
        TelemetryEntry out = buffer[head];
        buffer[head] = null;
        head = (head + 1) % buffer.length;
        size--;
        return out;
    }

    public TelemetryEntry peekOldest() {
        return size == 0 ? null : buffer[head];
    }

    public TelemetryEntry peekNewest() {
        if (size == 0) {
            return null;
        }
        int lastIdx = (tail == 0) ? (buffer.length - 1) : (tail - 1);
        return buffer[lastIdx];
    }

    /**
     * Returns all active entries in chronological order (oldest -> newest).
     */
    public TelemetryEntry[] toChronologicalArray() {
        TelemetryEntry[] out = new TelemetryEntry[size];
        for (int i = 0; i < size; i++) {
            out[i] = buffer[(head + i) % buffer.length];
        }
        return out;
    }

    public int size() {
        return size;
    }

    public int capacity() {
        return buffer.length;
    }

    public boolean isEmpty() {
        return size == 0;
    }

    public boolean isFull() {
        return size == buffer.length;
    }

    public int getHead() {
        return head;
    }

    public int getTail() {
        return tail;
    }

    public long getTotalWrites() {
        return totalWrites;
    }

    public long getWrapCount() {
        return wrapCount;
    }

    public long getOverwrittenCount() {
        return overwrittenCount;
    }

    public void clear() {
        for (int i = 0; i < buffer.length; i++) {
            buffer[i] = null;
        }
        head = 0;
        tail = 0;
        size = 0;
        totalWrites = 0;
        wrapCount = 0;
        overwrittenCount = 0;
    }
}
