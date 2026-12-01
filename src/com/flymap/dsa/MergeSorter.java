package com.flymap.dsa;

/**
 * Algorithm 2: Custom stable top-down Merge Sort built from scratch
 * (zero java.util.Arrays.sort or Collections.sort shortcuts).
 *
 * <p>Complexity: O(n log n) best, average, and worst-case time; O(n) auxiliary space.
 */
public final class MergeSorter {

    public static final class SpatialSortResult {
        public final SpatialNode[] items;
        public final long comparisons;
        public final String metric;

        SpatialSortResult(SpatialNode[] items, long comparisons, String metric) {
            this.items = items;
            this.comparisons = comparisons;
            this.metric = metric;
        }
    }

    public static final class TelemetrySortResult {
        public final TelemetryEntry[] items;
        public final long comparisons;
        public final String metric;

        TelemetrySortResult(TelemetryEntry[] items, long comparisons, String metric) {
            this.items = items;
            this.comparisons = comparisons;
            this.metric = metric;
        }
    }

    private MergeSorter() {
    }

    /**
     * Sorts a copy of spatial nodes by {@code salience} (DESC), {@code visits} (DESC),
     * or {@code key} (ASC) with deterministic key ASC tie-breaking.
     */
    public static SpatialSortResult sortSpatialNodes(SpatialNode[] input, String metric) {
        String normalized = normalizeSpatialMetric(metric);
        if (input == null || input.length == 0) {
            return new SpatialSortResult(new SpatialNode[0], 0L, normalized);
        }
        SpatialNode[] copy = new SpatialNode[input.length];
        for (int i = 0; i < input.length; i++) {
            copy[i] = input[i];
        }
        SpatialNode[] aux = new SpatialNode[input.length];
        long[] comparisons = new long[] { 0L };
        if (copy.length > 1) {
            mergeSortSpatial(copy, aux, 0, copy.length - 1, normalized, comparisons);
        }
        return new SpatialSortResult(copy, comparisons[0], normalized);
    }

    private static void mergeSortSpatial(
        SpatialNode[] arr,
        SpatialNode[] aux,
        int left,
        int right,
        String metric,
        long[] comparisons
    ) {
        if (left >= right) {
            return;
        }
        int mid = left + ((right - left) >>> 1);
        mergeSortSpatial(arr, aux, left, mid, metric, comparisons);
        mergeSortSpatial(arr, aux, mid + 1, right, metric, comparisons);
        mergeSpatial(arr, aux, left, mid, right, metric, comparisons);
    }

    private static void mergeSpatial(
        SpatialNode[] arr,
        SpatialNode[] aux,
        int left,
        int mid,
        int right,
        String metric,
        long[] comparisons
    ) {
        for (int i = left; i <= right; i++) {
            aux[i] = arr[i];
        }
        int i = left;
        int j = mid + 1;
        int k = left;
        while (i <= mid && j <= right) {
            comparisons[0]++;
            if (compareSpatial(aux[i], aux[j], metric) <= 0) {
                arr[k++] = aux[i++];
            } else {
                arr[k++] = aux[j++];
            }
        }
        while (i <= mid) {
            arr[k++] = aux[i++];
        }
    }

    private static int compareSpatial(SpatialNode a, SpatialNode b, String metric) {
        if ("visits".equals(metric)) {
            if (a.visitCount != b.visitCount) {
                return Integer.compare(b.visitCount, a.visitCount);
            }
        } else if ("salience".equals(metric)) {
            int cmp = Double.compare(b.salience, a.salience);
            if (cmp != 0) {
                return cmp;
            }
        }
        return Integer.compare(a.key, b.key);
    }

    private static String normalizeSpatialMetric(String metric) {
        if ("visits".equalsIgnoreCase(metric)) {
            return "visits";
        }
        if ("key".equalsIgnoreCase(metric)) {
            return "key";
        }
        return "salience";
    }

    /**
     * Sorts stimuli non-destructively by priority DESC, arrivalSeq ASC.
     */
    public static StimulusEvent[] sortStimuliByPriority(StimulusEvent[] input) {
        if (input == null || input.length == 0) {
            return new StimulusEvent[0];
        }
        StimulusEvent[] copy = new StimulusEvent[input.length];
        for (int i = 0; i < input.length; i++) {
            copy[i] = input[i];
        }
        if (copy.length > 1) {
            StimulusEvent[] aux = new StimulusEvent[copy.length];
            mergeSortStimuli(copy, aux, 0, copy.length - 1);
        }
        return copy;
    }

    private static void mergeSortStimuli(StimulusEvent[] arr, StimulusEvent[] aux, int left, int right) {
        if (left >= right) {
            return;
        }
        int mid = left + ((right - left) >>> 1);
        mergeSortStimuli(arr, aux, left, mid);
        mergeSortStimuli(arr, aux, mid + 1, right);
        for (int i = left; i <= right; i++) {
            aux[i] = arr[i];
        }
        int i = left;
        int j = mid + 1;
        int k = left;
        while (i <= mid && j <= right) {
            if (SensoryPriorityQueue.hasHigherPriority(aux[i], aux[j]) ||
                (aux[i].priority == aux[j].priority && aux[i].arrivalSeq == aux[j].arrivalSeq)) {
                arr[k++] = aux[i++];
            } else {
                arr[k++] = aux[j++];
            }
        }
        while (i <= mid) {
            arr[k++] = aux[i++];
        }
    }

    /**
     * Sorts telemetry entries by {@code priority} (DESC) or {@code tick} (DESC).
     */
    public static TelemetrySortResult sortTelemetry(TelemetryEntry[] input, String metric) {
        String normalized = "tick".equalsIgnoreCase(metric) ? "tick" : "priority";
        if (input == null || input.length == 0) {
            return new TelemetrySortResult(new TelemetryEntry[0], 0L, normalized);
        }
        TelemetryEntry[] copy = new TelemetryEntry[input.length];
        for (int i = 0; i < input.length; i++) {
            copy[i] = input[i];
        }
        TelemetryEntry[] aux = new TelemetryEntry[copy.length];
        long[] comparisons = new long[] { 0L };
        if (copy.length > 1) {
            mergeSortTelemetry(copy, aux, 0, copy.length - 1, normalized, comparisons);
        }
        return new TelemetrySortResult(copy, comparisons[0], normalized);
    }

    private static void mergeSortTelemetry(
        TelemetryEntry[] arr,
        TelemetryEntry[] aux,
        int left,
        int right,
        String metric,
        long[] comparisons
    ) {
        if (left >= right) {
            return;
        }
        int mid = left + ((right - left) >>> 1);
        mergeSortTelemetry(arr, aux, left, mid, metric, comparisons);
        mergeSortTelemetry(arr, aux, mid + 1, right, metric, comparisons);
        for (int i = left; i <= right; i++) {
            aux[i] = arr[i];
        }
        int i = left;
        int j = mid + 1;
        int k = left;
        while (i <= mid && j <= right) {
            comparisons[0]++;
            if (compareTelemetry(aux[i], aux[j], metric) <= 0) {
                arr[k++] = aux[i++];
            } else {
                arr[k++] = aux[j++];
            }
        }
        while (i <= mid) {
            arr[k++] = aux[i++];
        }
    }

    private static int compareTelemetry(TelemetryEntry a, TelemetryEntry b, String metric) {
        if ("priority".equals(metric) && a.priority != b.priority) {
            return Integer.compare(b.priority, a.priority);
        }
        if (a.tick != b.tick) {
            return Long.compare(b.tick, a.tick);
        }
        return Long.compare(b.seqId, a.seqId);
    }
}
