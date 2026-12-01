package com.flymap.dsa;

/**
 * Custom Binary Search Tree (BST) built from scratch with raw node pointers
 * (zero java.util collection shortcuts).
 *
 * <p>Skew Guardrail:
 * Sequential straight-line flight across a 32x32 grid produces monotone row-major
 * and monotone plain-Morton keys, degrading an unbalanced BST toward O(n).
 * This tree uses a lossless, bijective 10-bit center-anchored bit-reversed Morton key:
 *   key(gx, gz) = reverseBits10(interleave5(gx, gz)) ^ 0x200
 * Straight-line traversals split across the keyspace near O(log n) height while
 * keeping this a genuine classic unbalanced BST (honestly reporting O(n) worst case
 * for adversarial key orderings).
 */
public final class SpatialBST {
    public static final int ARENA_SIZE = 32;
    private static final int KEY_BITS = 10;
    private static final int CENTER_MASK = 0x200; // 512: midpoint of [0..1023]

    public static final class InsertResult {
        public final boolean created;
        public final int key;
        public final int depth;
        public final SpatialNode node;

        InsertResult(boolean created, int key, int depth, SpatialNode node) {
            this.created = created;
            this.key = key;
            this.depth = depth;
            this.node = node;
        }
    }

    public static final class SearchResult {
        public final boolean found;
        public final int key;
        public final int hops;
        public final int[] pathKeys;
        public final SpatialNode node;

        SearchResult(boolean found, int key, int hops, int[] pathKeys, SpatialNode node) {
            this.found = found;
            this.key = key;
            this.hops = hops;
            this.pathKeys = pathKeys;
            this.node = node;
        }
    }

    private SpatialNode root;
    private int size;

    private int lastSearchHops;
    private int lastSearchKey = -1;
    private boolean lastSearchFound;
    private long totalInserts;
    private long totalSearches;
    private long totalDeletes;

    public static void validateCoords(int gx, int gz) {
        if (gx < 0 || gx >= ARENA_SIZE || gz < 0 || gz >= ARENA_SIZE) {
            throw new IllegalArgumentException(
                "Grid coordinates out of bounds [0.." + (ARENA_SIZE - 1) + "]: (" + gx + ", " + gz + ")");
        }
    }

    /**
     * Lossless 1-to-1 spatial key in [0..1023] that spreads axis-aligned walks across subtrees.
     */
    public static int encodeKey(int gx, int gz) {
        validateCoords(gx, gz);
        int morton = 0;
        for (int bit = 0; bit < 5; bit++) {
            morton |= ((gx >> bit) & 1) << (2 * bit);
            morton |= ((gz >> bit) & 1) << (2 * bit + 1);
        }
        int reversed = reverseBits10(morton);
        return reversed ^ CENTER_MASK;
    }

    /**
     * Exact inverse of {@link #encodeKey(int, int)}, proving bijection with zero collisions.
     */
    public static int[] decodeKey(int key) {
        if (key < 0 || key >= (1 << KEY_BITS)) {
            throw new IllegalArgumentException("Spatial key out of range [0..1023]: " + key);
        }
        int morton = reverseBits10(key ^ CENTER_MASK);
        int gx = 0;
        int gz = 0;
        for (int bit = 0; bit < 5; bit++) {
            gx |= ((morton >> (2 * bit)) & 1) << bit;
            gz |= ((morton >> (2 * bit + 1)) & 1) << bit;
        }
        return new int[] { gx, gz };
    }

    private static int reverseBits10(int value) {
        int out = 0;
        for (int i = 0; i < KEY_BITS; i++) {
            out = (out << 1) | ((value >> i) & 1);
        }
        return out;
    }

    /**
     * Inserts a spatial coordinate or updates visit metadata if already indexed.
     * Average: O(log n), Worst-case: O(n).
     */
    public InsertResult insert(int gx, int gz, double salience, long tick, String zoneTag) {
        int key = encodeKey(gx, gz);
        if (root == null) {
            root = new SpatialNode(key, gx, gz, salience, tick, zoneTag);
            size = 1;
            totalInserts++;
            return new InsertResult(true, key, 1, root);
        }

        SpatialNode current = root;
        int depth = 1;
        while (true) {
            if (key == current.key) {
                current.visitCount++;
                if (salience > current.salience) {
                    current.salience = salience;
                }
                current.lastVisitedTick = tick;
                if (zoneTag != null && !zoneTag.isEmpty()) {
                    current.zoneTag = zoneTag;
                }
                return new InsertResult(false, key, depth, current);
            } else if (key < current.key) {
                if (current.left == null) {
                    current.left = new SpatialNode(key, gx, gz, salience, tick, zoneTag);
                    size++;
                    totalInserts++;
                    return new InsertResult(true, key, depth + 1, current.left);
                }
                current = current.left;
                depth++;
            } else {
                if (current.right == null) {
                    current.right = new SpatialNode(key, gx, gz, salience, tick, zoneTag);
                    size++;
                    totalInserts++;
                    return new InsertResult(true, key, depth + 1, current.right);
                }
                current = current.right;
                depth++;
            }
        }
    }

    /**
     * Algorithm 1 (Primary): Iterative BST spatial lookup with exact traversal path trace.
     * Average: O(log n), Worst-case: O(n), Auxiliary Space: O(h) for trace array.
     */
    public SearchResult search(int gx, int gz) {
        int key = encodeKey(gx, gz);
        totalSearches++;
        int[] traceBuffer = new int[Math.max(1, size)];
        int hops = 0;

        SpatialNode current = root;
        while (current != null) {
            traceBuffer[hops++] = current.key;
            if (key == current.key) {
                int[] exactPath = copyPrefix(traceBuffer, hops);
                lastSearchHops = hops;
                lastSearchKey = key;
                lastSearchFound = true;
                return new SearchResult(true, key, hops, exactPath, current);
            }
            current = (key < current.key) ? current.left : current.right;
        }

        int[] exactPath = copyPrefix(traceBuffer, hops);
        lastSearchHops = hops;
        lastSearchKey = key;
        lastSearchFound = false;
        return new SearchResult(false, key, hops, exactPath, null);
    }

    /**
     * Removes a spatial node by coordinate, handling 0, 1, and 2-child cases
     * via in-order successor replacement.
     */
    public boolean delete(int gx, int gz) {
        int key = encodeKey(gx, gz);
        int before = size;
        root = deleteRecursive(root, key);
        if (size < before) {
            totalDeletes++;
            return true;
        }
        return false;
    }

    private SpatialNode deleteRecursive(SpatialNode node, int key) {
        if (node == null) {
            return null;
        }
        if (key < node.key) {
            node.left = deleteRecursive(node.left, key);
            return node;
        }
        if (key > node.key) {
            node.right = deleteRecursive(node.right, key);
            return node;
        }

        // Found target node
        size--;
        if (node.left == null) {
            return node.right;
        }
        if (node.right == null) {
            return node.left;
        }

        // Two children: replace with in-order successor (minimum of right subtree)
        SpatialNode successor = findMin(node.right);
        SpatialNode replacement = new SpatialNode(
            successor.key, successor.gx, successor.gz,
            successor.salience, successor.lastVisitedTick, successor.zoneTag
        );
        replacement.visitCount = successor.visitCount;
        replacement.left = node.left;
        replacement.right = removeMin(node.right);
        return replacement;
    }

    private SpatialNode findMin(SpatialNode node) {
        SpatialNode curr = node;
        while (curr.left != null) {
            curr = curr.left;
        }
        return curr;
    }

    private SpatialNode removeMin(SpatialNode node) {
        if (node.left == null) {
            return node.right;
        }
        node.left = removeMin(node.left);
        return node;
    }

    /**
     * Algorithm 1 (Companion): In-order traversal returning all nodes sorted by spatial key ASC.
     * Time: O(n), Space: O(n).
     */
    public SpatialNode[] inOrderTraversal() {
        SpatialNode[] out = new SpatialNode[size];
        int[] cursor = new int[] { 0 };
        inOrderFill(root, out, cursor);
        return out;
    }

    private void inOrderFill(SpatialNode node, SpatialNode[] out, int[] cursor) {
        if (node == null) {
            return;
        }
        inOrderFill(node.left, out, cursor);
        out[cursor[0]++] = node;
        inOrderFill(node.right, out, cursor);
    }

    public int getHeight() {
        return computeHeight(root);
    }

    private int computeHeight(SpatialNode node) {
        if (node == null) {
            return 0;
        }
        int lh = computeHeight(node.left);
        int rh = computeHeight(node.right);
        return 1 + (lh > rh ? lh : rh);
    }

    public int getIdealHeight() {
        if (size <= 0) {
            return 0;
        }
        return 32 - Integer.numberOfLeadingZeros(size); // floor(log2(size)) + 1
    }

    public double getSkewRatio() {
        int ideal = getIdealHeight();
        if (ideal == 0) {
            return 0.0;
        }
        return ((double) getHeight()) / ideal;
    }

    public int size() {
        return size;
    }

    public boolean isEmpty() {
        return size == 0;
    }

    public void clear() {
        root = null;
        size = 0;
        lastSearchHops = 0;
        lastSearchKey = -1;
        lastSearchFound = false;
        totalInserts = 0;
        totalSearches = 0;
        totalDeletes = 0;
    }

    public int getLastSearchHops() {
        return lastSearchHops;
    }

    public int getLastSearchKey() {
        return lastSearchKey;
    }

    public boolean isLastSearchFound() {
        return lastSearchFound;
    }

    public long getTotalInserts() {
        return totalInserts;
    }

    public long getTotalSearches() {
        return totalSearches;
    }

    public long getTotalDeletes() {
        return totalDeletes;
    }

    private static int[] copyPrefix(int[] src, int len) {
        int[] out = new int[len];
        for (int i = 0; i < len; i++) {
            out[i] = src[i];
        }
        return out;
    }
}
