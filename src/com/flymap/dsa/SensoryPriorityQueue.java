package com.flymap.dsa;

/**
 * Custom Max-Heap Priority Queue built from scratch over a fixed-capacity raw array
 * (zero java.util collection shortcuts).
 *
 * <p>Ordering: higher {@code priority} first; equal priorities break ties deterministically
 * by lower {@code arrivalSeq} (FIFO).
 * <p>Complexity: push O(log n), pop O(log n), peek O(1).
 */
public final class SensoryPriorityQueue {
    public static final int DEFAULT_CAPACITY = 64;

    private final StimulusEvent[] heap;
    private int size;

    private long totalPushed;
    private long totalPopped;
    private long capacityRejected;
    private int lastHeapSwaps;

    public SensoryPriorityQueue() {
        this(DEFAULT_CAPACITY);
    }

    public SensoryPriorityQueue(int capacity) {
        if (capacity <= 0) {
            throw new IllegalArgumentException("Priority queue capacity must be positive: " + capacity);
        }
        this.heap = new StimulusEvent[capacity];
        this.size = 0;
    }

    /**
     * Inserts a stimulus into the binary max-heap.
     * Returns {@code false} without mutating the heap if already at capacity.
     */
    public boolean push(StimulusEvent event) {
        if (event == null) {
            throw new IllegalArgumentException("Cannot push null stimulus event");
        }
        if (size >= heap.length) {
            capacityRejected++;
            lastHeapSwaps = 0;
            return false;
        }
        heap[size] = event;
        size++;
        totalPushed++;
        siftUp(size - 1);
        return true;
    }

    /**
     * Extracts and returns the highest-priority stimulus, or {@code null} if empty.
     */
    public StimulusEvent pop() {
        if (size == 0) {
            lastHeapSwaps = 0;
            return null;
        }
        StimulusEvent top = heap[0];
        size--;
        heap[0] = heap[size];
        heap[size] = null;
        totalPopped++;
        if (size > 0) {
            siftDown(0);
        } else {
            lastHeapSwaps = 0;
        }
        return top;
    }

    public StimulusEvent peek() {
        return size == 0 ? null : heap[0];
    }

    private void siftUp(int index) {
        int swaps = 0;
        int current = index;
        while (current > 0) {
            int parent = (current - 1) >>> 1;
            if (hasHigherPriority(heap[current], heap[parent])) {
                swap(current, parent);
                swaps++;
                current = parent;
            } else {
                break;
            }
        }
        lastHeapSwaps = swaps;
    }

    private void siftDown(int index) {
        int swaps = 0;
        int current = index;
        while (true) {
            int left = (current << 1) + 1;
            int right = left + 1;
            int best = current;

            if (left < size && hasHigherPriority(heap[left], heap[best])) {
                best = left;
            }
            if (right < size && hasHigherPriority(heap[right], heap[best])) {
                best = right;
            }
            if (best == current) {
                break;
            }
            swap(current, best);
            swaps++;
            current = best;
        }
        lastHeapSwaps = swaps;
    }

    public static boolean hasHigherPriority(StimulusEvent a, StimulusEvent b) {
        if (a.priority != b.priority) {
            return a.priority > b.priority;
        }
        return a.arrivalSeq < b.arrivalSeq;
    }

    private void swap(int i, int j) {
        StimulusEvent tmp = heap[i];
        heap[i] = heap[j];
        heap[j] = tmp;
    }

    /**
     * Non-destructive snapshot ordered by extraction priority using manual MergeSorter.
     */
    public StimulusEvent[] toOrderedSnapshot() {
        StimulusEvent[] copy = new StimulusEvent[size];
        for (int i = 0; i < size; i++) {
            copy[i] = heap[i];
        }
        return MergeSorter.sortStimuliByPriority(copy);
    }

    public int size() {
        return size;
    }

    public int capacity() {
        return heap.length;
    }

    public boolean isEmpty() {
        return size == 0;
    }

    public boolean isFull() {
        return size == heap.length;
    }

    public void clear() {
        for (int i = 0; i < size; i++) {
            heap[i] = null;
        }
        size = 0;
        totalPushed = 0;
        totalPopped = 0;
        capacityRejected = 0;
        lastHeapSwaps = 0;
    }

    public long getTotalPushed() {
        return totalPushed;
    }

    public long getTotalPopped() {
        return totalPopped;
    }

    public long getCapacityRejected() {
        return capacityRejected;
    }

    public int getLastHeapSwaps() {
        return lastHeapSwaps;
    }
}
