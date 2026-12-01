package com.flymap.test;

import com.flymap.bridge.FlyMapServer;
import com.flymap.dsa.MergeSorter;
import com.flymap.dsa.SensoryPriorityQueue;
import com.flymap.dsa.SpatialBST;
import com.flymap.dsa.SpatialNode;
import com.flymap.dsa.StimulusEvent;
import com.flymap.dsa.TelemetryEntry;
import com.flymap.dsa.TelemetryRingBuffer;
import com.flymap.model.BrainRegion;
import com.flymap.sim.PresetRegistry;
import com.flymap.sim.SimulationEngine;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Paths;

/**
 * Standalone Stage 1 verification suite (zero JUnit / external JARs).
 * Verifies DSA invariants, skew guardrail, edge cases, preset reproducibility,
 * and live HTTP bridge lifecycle (startup -> control -> search -> sort -> reset
 * -> shutdown).
 */
public final class FlyMapTestSuite {
    private static int passed = 0;

    public static void main(String[] args) throws Exception {
        testSpatialBstBijectionAndSkew();
        testSpatialBstEdgeCasesAndDelete();
        testSensoryPriorityQueueInvariants();
        testTelemetryRingBufferWrapAndOverwrite();
        testMergeSorterStabilityAndOrder();
        testSimulationEngineAndPresetDeterminism();
        testHttpBridgeEndToEndLifecycle();

        System.out.println("\n[PASS] All " + passed + " Stage 1 assertions succeeded.");
    }

    private static void testSpatialBstBijectionAndSkew() {
        // 1. Verify strict 1-to-1 bijection across all 1024 grid cells
        boolean[] seen = new boolean[1024];
        for (int gx = 0; gx < SpatialBST.ARENA_SIZE; gx++) {
            for (int gz = 0; gz < SpatialBST.ARENA_SIZE; gz++) {
                int key = SpatialBST.encodeKey(gx, gz);
                assertTrue(key >= 0 && key < 1024, "Encoded key in [0..1023]");
                assertTrue(!seen[key], "Unique spatial key without collision");
                seen[key] = true;
                int[] decoded = SpatialBST.decodeKey(key);
                assertTrue(decoded[0] == gx && decoded[1] == gz, "Lossless decode round-trip");
            }
        }

        // 2. Verify straight-line walk skew mitigation (32 sequential cells along +x)
        SpatialBST bst = new SpatialBST();
        for (int gx = 0; gx < SpatialBST.ARENA_SIZE; gx++) {
            bst.insert(gx, 16, 20.0 + gx, gx, "CORRIDOR");
        }
        assertTrue(bst.size() == 32, "32 corridor nodes inserted");
        int height = bst.getHeight();
        assertTrue(height <= 8, "Bit-reversed Morton prevents O(n) chain on straight walk (h=" + height + ")");
        assertTrue(bst.getSkewRatio() <= 1.5, "Low skew ratio on straight-line walk (" + bst.getSkewRatio() + ")");

        // 3. Verify in-order traversal is strictly ascending by key
        SpatialNode[] ordered = bst.inOrderTraversal();
        assertTrue(ordered.length == 32, "In-order array matches size");
        for (int i = 1; i < ordered.length; i++) {
            assertTrue(ordered[i - 1].key < ordered[i].key, "Strict ascending BST in-order key order");
        }
        System.out
                .println("  [ok] SpatialBST bijection & straight-line skew mitigation (32-cell height=" + height + ")");
    }

    private static void testSpatialBstEdgeCasesAndDelete() {
        SpatialBST bst = new SpatialBST();

        // Empty tree checks
        assertTrue(bst.isEmpty() && bst.getHeight() == 0 && bst.getIdealHeight() == 0, "Empty BST metrics");
        assertTrue(!bst.search(5, 5).found, "Search miss on empty BST");
        assertTrue(!bst.delete(5, 5), "Delete miss on empty BST");

        // Out-of-bounds guard
        boolean threw = false;
        try {
            bst.insert(-1, 0, 10, 1, "BAD");
        } catch (IllegalArgumentException expected) {
            threw = true;
        }
        assertTrue(threw, "Negative coordinate rejected");

        // Duplicate coordinate updates visitCount instead of adding duplicate key
        bst.insert(10, 10, 25.0, 1, "A");
        SpatialBST.InsertResult dup = bst.insert(10, 10, 40.0, 5, "B");
        assertTrue(!dup.created && bst.size() == 1 && dup.node.visitCount == 2 && dup.node.salience == 40.0,
                "Duplicate coordinate increments visitCount & retains max salience");

        // Insert multiple nodes and delete leaf, 1-child, 2-child, and root
        int[][] coords = {
                { 16, 16 }, { 8, 8 }, { 24, 24 }, { 4, 12 }, { 12, 4 }, { 20, 28 }, { 28, 20 }, { 15, 17 }
        };
        for (int i = 0; i < coords.length; i++) {
            bst.insert(coords[i][0], coords[i][1], 10 + i, i, "NODE");
        }
        int initialSize = bst.size();
        for (int i = 0; i < coords.length; i++) {
            assertTrue(bst.delete(coords[i][0], coords[i][1]),
                    "Delete existing node (" + coords[i][0] + "," + coords[i][1] + ")");
            assertTrue(!bst.search(coords[i][0], coords[i][1]).found, "Deleted node no longer searchable");
            SpatialNode[] rem = bst.inOrderTraversal();
            for (int k = 1; k < rem.length; k++) {
                assertTrue(rem[k - 1].key < rem[k].key, "BST ordering invariant preserved after delete");
            }
        }
        assertTrue(bst.size() == initialSize - coords.length, "Exact size after deletions");
        bst.clear();
        assertTrue(bst.isEmpty() && bst.size() == 0, "Clear resets BST cleanly");
        System.out.println("  [ok] SpatialBST edge cases, duplicates & 0/1/2-child delete");
    }

    private static void testSensoryPriorityQueueInvariants() {
        SensoryPriorityQueue pq = new SensoryPriorityQueue(4);
        assertTrue(pq.isEmpty() && pq.peek() == null && pq.pop() == null, "Empty PQ safety");

        assertTrue(pq.push(new StimulusEvent(1, "ODOR_PLUME", 40, 10, 10, 1, "MANUAL")), "Push 1");
        assertTrue(pq.push(new StimulusEvent(2, "LIGHT_FLASH", 70, 12, 12, 2, "MANUAL")), "Push 2 (tie first)");
        assertTrue(pq.push(new StimulusEvent(3, "THERMAL_SPIKE", 70, 14, 14, 3, "MANUAL")), "Push 3 (tie second)");
        assertTrue(pq.push(new StimulusEvent(4, "PREDATOR_SHADOW", 95, 16, 16, 4, "MANUAL")), "Push 4 (highest)");
        assertTrue(pq.isFull(), "PQ full at capacity 4");

        // Capacity guard rejects 5th push cleanly
        assertTrue(!pq.push(new StimulusEvent(5, "ODOR_PLUME", 99, 1, 1, 5, "MANUAL")),
                "5th push rejected at capacity");
        assertTrue(pq.getCapacityRejected() == 1, "Capacity rejection counter incremented");

        // Extract order: 95 -> 70 (seq 2) -> 70 (seq 3) -> 40
        StimulusEvent e1 = pq.pop();
        StimulusEvent e2 = pq.pop();
        StimulusEvent e3 = pq.pop();
        StimulusEvent e4 = pq.pop();
        assertTrue(e1.priority == 95 && e1.arrivalSeq == 4, "Highest priority popped first");
        assertTrue(e2.priority == 70 && e2.arrivalSeq == 2, "Equal priority FIFO tie-break #1");
        assertTrue(e3.priority == 70 && e3.arrivalSeq == 3, "Equal priority FIFO tie-break #2");
        assertTrue(e4.priority == 40 && e4.arrivalSeq == 1, "Lowest priority popped last");
        assertTrue(pq.isEmpty() && pq.pop() == null, "Empty after draining");
        System.out.println("  [ok] SensoryPriorityQueue max-heap, FIFO tie-breaking & capacity guard");
    }

    private static void testTelemetryRingBufferWrapAndOverwrite() {
        TelemetryRingBuffer ring = new TelemetryRingBuffer(4);
        assertTrue(ring.isEmpty() && ring.dequeue() == null && ring.peekOldest() == null, "Empty ring safety");

        for (int i = 1; i <= 6; i++) {
            boolean overwrote = ring
                    .enqueue(new TelemetryEntry(i, i, "CENTRAL_COMPLEX", "RING", "ENQUEUE", "E" + i, i, i, i * 10));
            if (i <= 4) {
                assertTrue(!overwrote, "No overwrite before full");
            } else {
                assertTrue(overwrote, "Overwrites oldest once full");
            }
        }
        assertTrue(ring.size() == 4 && ring.isFull(), "Ring size stays bounded at 4");
        assertTrue(ring.getOverwrittenCount() == 2, "Exact overwritten count = 2");
        assertTrue(ring.getWrapCount() == 1, "Exact wrap count = 1 after 6 writes on cap 4");

        TelemetryEntry[] chron = ring.toChronologicalArray();
        assertTrue(chron.length == 4, "Chronological length = 4");
        assertTrue(chron[0].tick == 3 && chron[1].tick == 4 && chron[2].tick == 5 && chron[3].tick == 6,
                "Chronological order preserves newest 4 entries [3,4,5,6]");

        TelemetryEntry oldest = ring.dequeue();
        assertTrue(oldest.tick == 3 && ring.size() == 3, "Dequeue removes oldest entry (tick 3)");
        ring.clear();
        assertTrue(ring.isEmpty() && ring.getWrapCount() == 0 && ring.getOverwrittenCount() == 0, "Clear resets ring");
        System.out.println("  [ok] TelemetryRingBuffer O(1) wrap-around & overwrite-oldest policy");
    }

    private static void testMergeSorterStabilityAndOrder() {
        SpatialNode[] nodes = new SpatialNode[] {
                new SpatialNode(100, 1, 1, 50.0, 1, "A"),
                new SpatialNode(200, 2, 2, 95.0, 2, "B"),
                new SpatialNode(50, 3, 3, 50.0, 3, "C"),
                new SpatialNode(300, 4, 4, 10.0, 4, "D")
        };
        MergeSorter.SpatialSortResult bySalience = MergeSorter.sortSpatialNodes(nodes, "salience");
        assertTrue(bySalience.items.length == 4 && bySalience.comparisons > 0,
                "MergeSort produced result & counted comparisons");
        assertTrue(bySalience.items[0].key == 200, "Highest salience first");
        assertTrue(bySalience.items[1].key == 50 && bySalience.items[2].key == 100,
                "Equal salience tie-broken by key ASC");
        assertTrue(bySalience.items[3].key == 300, "Lowest salience last");
        assertTrue(nodes[0].key == 100, "MergeSort does not mutate caller array");
        System.out.println("  [ok] MergeSorter O(n log n) ordering, tie-breaking & non-mutation");
    }

    private static void testSimulationEngineAndPresetDeterminism() {
        PresetRegistry.PresetDef[] presets = PresetRegistry.allPresets();
        assertTrue(presets.length == 3, "Exactly 3 deterministic presets defined");

        for (int p = 0; p < presets.length; p++) {
            String pid = presets[p].id;
            SimulationEngine e1 = new SimulationEngine();
            SimulationEngine e2 = new SimulationEngine();

            assertTrue(e1.loadPreset(pid, false), "Loaded preset " + pid + " run 1");
            assertTrue(e2.loadPreset(pid, false), "Loaded preset " + pid + " run 2");

            StringBuilder trace1 = new StringBuilder();
            StringBuilder trace2 = new StringBuilder();
            boolean sawGiantFiber = false;
            for (int t = 0; t < 80; t++) {
                e1.stepOnce();
                e2.stepOnce();
                trace1.append(e1.getActiveRegion().regionId).append(',');
                trace2.append(e2.getActiveRegion().regionId).append(',');
                if (e1.getActiveRegion() == BrainRegion.GIANT_FIBER_SYSTEM) {
                    sawGiantFiber = true;
                }
            }
            long h1 = e1.computeDeterministicHash();
            long h2 = e2.computeDeterministicHash();
            assertTrue(h1 == h2, "Preset " + pid + " reproduces byte-for-byte identical state hash (" + h1 + ")");
            assertTrue(trace1.toString().equals(trace2.toString()),
                    "Preset " + pid + " reproduces exact BrainRegion sequence");

            if (PresetRegistry.PRESET_THREAT.equals(pid)) {
                assertTrue(sawGiantFiber, "Threat preset activates GIANT_FIBER_SYSTEM");
                assertTrue(e1.getPreemptionCount() >= 2, "Threat preset triggers >=2 Priority Queue preemptions");
            }
            if (PresetRegistry.PRESET_OVERLOAD.equals(pid)) {
                assertTrue(e1.getTelemetryRing().getWrapCount() >= 1, "Overload preset triggers ring wrap-around");
                assertTrue(e1.getTelemetryRing().getOverwrittenCount() >= 1,
                        "Overload preset overwrites oldest slots cleanly");
            }
            if (PresetRegistry.PRESET_SWEEP.equals(pid)) {
                assertTrue(e1.getSpatialBst().size() >= 15, "Spatial sweep populates 15+ BST cells");
            }

            // Verify obstacle collision clearance and brain analytics tracking
            assertTrue(e1.getTotalActivations() >= 80, "Brain analytics tracks all activations");
            SimulationEngine.ObstacleDef[] obsList = SimulationEngine.getObstacles();
            com.flymap.model.FlyState pos = e1.getFlySnapshotCopy();
            for (int o = 0; o < obsList.length; o++) {
                double d = Math.hypot(pos.x - obsList[o].cx, pos.z - obsList[o].cz);
                assertTrue(d >= obsList[o].radius + 0.40, "Fly never penetrates obstacle " + obsList[o].id);
            }
        }

        // Verify Reset increments epochId and clears all 3 DSA structures cleanly
        SimulationEngine engine = new SimulationEngine();
        engine.loadPreset(PresetRegistry.PRESET_THREAT, false);
        for (int i = 0; i < 30; i++) {
            engine.stepOnce();
        }
        long epochBefore = engine.getEpochId();
        engine.reset();
        assertTrue(engine.getEpochId() == epochBefore + 1, "Reset increments epochId");
        assertTrue(engine.getTick() == 0, "Reset zeroes tick");
        assertTrue(engine.getSpatialBst().size() == 1, "Reset leaves only origin node in BST");
        assertTrue(engine.getSensoryPq().isEmpty(), "Reset clears Priority Queue");
        assertTrue(engine.getTelemetryRing().size() == 1, "Reset clears Ring Buffer to initial entry");
        assertTrue(BrainRegion.values().length == 6, "Single-source BrainRegion enum defines 6 lobes");
        assertTrue(SimulationEngine.getObstacles().length == 3, "Exactly 3 tabletop obstacles configured");

        // Verify simultaneous multi-predator escape + learned DANGER_MEMORY + Clear Fear BST delete
        engine.reset();
        engine.triggerManualStimulus("PREDATOR_SHADOW", 18, 16, 95);
        engine.triggerManualStimulus("PREDATOR_SHADOW", 14, 18, 95);
        int wallPinnedTicks = 0;
        for (int t = 0; t < 40; t++) {
            engine.stepOnce();
            com.flymap.model.FlyState f = engine.getFlySnapshotCopy();
            if (f.x <= 1.5 || f.x >= 30.5 || f.z <= 1.5 || f.z >= 30.5) {
                wallPinnedTicks++;
            }
        }
        assertTrue(engine.getActiveCueCount() == 2, "Both predators coexist simultaneously in active world field");
        assertTrue(wallPinnedTicks == 0, "Fly never pins to border during 2-predator escape");
        assertTrue(engine.getSpatialBst().search(18, 16).found, "Predator 1 recorded as DANGER_MEMORY in SpatialBST");
        String clearedFear = engine.clearDangerMemoryJson();
        assertTrue(clearedFear.contains("\"removed\":2"), "Clear Fear removes both DANGER_MEMORY nodes via BST.delete");
        assertTrue(!engine.getSpatialBst().search(18, 16).found, "Cleared danger node removed from SpatialBST");

        // Verify multi-odor habituation switches focus naturally from Odor #1 to Odor #2
        engine.reset();
        engine.triggerManualStimulus("ODOR_PLUME", 17, 16, 35);
        engine.triggerManualStimulus("ODOR_PLUME", 20, 18, 35);
        long firstFocus = -1;
        boolean switchedFocus = false;
        for (int t = 0; t < 45; t++) {
            engine.stepOnce();
            long cur = engine.getPrimaryFocusArrivalSeq();
            if (cur > 0) {
                if (firstFocus < 0) firstFocus = cur;
                else if (cur != firstFocus) switchedFocus = true;
            }
        }
        assertTrue(switchedFocus, "Multi-odor sensory habituation shifts focus naturally from Odor #1 to Odor #2");
        String clearedCues = engine.clearActiveCuesJson();
        assertTrue(clearedCues.contains("\"cleared\":2") && engine.getActiveCueCount() == 0, "Clear Cues removes all live stimuli");

        // Verify organic 72-sector wooden stump contour boundary & snapshot contract
        engine.reset();
        engine.triggerManualStimulus("ODOR_PLUME", 0, 0, 35); // far corner outside stump must clamp inside
        engine.stepOnce();
        String snapJson = engine.toSnapshotJson();
        assertTrue(snapJson.contains("\"tableContour\""), "Snapshot includes 72-sector tableContour geometry");
        assertTrue(snapJson.contains("\"landed\":"), "Snapshot includes fly landed physics state");
        assertTrue(snapJson.contains("\"surfaceY\":"), "Snapshot includes fly surfaceY contact height");
        for (int t = 0; t < 80; t++) {
            engine.stepOnce();
            com.flymap.model.FlyState f = engine.getFlySnapshotCopy();
            assertTrue(SimulationEngine.isInsideTableContour(f.x, f.z, -0.05),
                "Fly strictly stays inside organic wooden stump contour at tick " + t);
        }
        System.out.println("  [ok] SimulationEngine stump contour bounds, multi-stimulus AI & 3-preset determinism");
    }

    private static void testHttpBridgeEndToEndLifecycle() throws Exception {
        int testPort = 18089;
        FlyMapServer server = new FlyMapServer(testPort, Paths.get("web"));
        server.start();
        try {
            HttpClient client = HttpClient.newHttpClient();
            String base = "http://127.0.0.1:" + testPort;

            HttpResponse<String> health = client.send(
                    HttpRequest.newBuilder(URI.create(base + "/api/health")).GET().build(),
                    HttpResponse.BodyHandlers.ofString());
            assertTrue(health.statusCode() == 200 && health.body().contains("\"status\":\"ok\""), "GET /api/health");

            HttpResponse<byte[]> stumpGlb = client.send(
                    HttpRequest.newBuilder(URI.create(base + "/assets/stump-table.glb")).GET().build(),
                    HttpResponse.BodyHandlers.ofByteArray());
            assertTrue(stumpGlb.statusCode() == 200
                    && stumpGlb.headers().firstValue("Content-Type").orElse("").equals("model/gltf-binary")
                    && stumpGlb.body().length > 50000, "GET /assets/stump-table.glb serves valid GLB with model/gltf-binary");

            HttpResponse<String> missingAsset = client.send(
                    HttpRequest.newBuilder(URI.create(base + "/assets/missing.glb")).GET().build(),
                    HttpResponse.BodyHandlers.ofString());
            assertTrue(missingAsset.statusCode() == 404, "Missing /assets/* returns HTTP 404");

            HttpResponse<byte[]> introFull = client.send(
                    HttpRequest.newBuilder(URI.create(base + "/assets/intro.mp4")).GET().build(),
                    HttpResponse.BodyHandlers.ofByteArray());
            assertTrue(introFull.statusCode() == 200
                    && introFull.headers().firstValue("Content-Type").orElse("").equals("video/mp4")
                    && introFull.headers().firstValue("Accept-Ranges").orElse("").equals("bytes")
                    && introFull.body().length > 100000, "GET /assets/intro.mp4 serves valid video/mp4 with Accept-Ranges");

            HttpResponse<byte[]> introRange = client.send(
                    HttpRequest.newBuilder(URI.create(base + "/assets/intro.mp4"))
                            .header("Range", "bytes=0-1023")
                            .GET().build(),
                    HttpResponse.BodyHandlers.ofByteArray());
            assertTrue(introRange.statusCode() == 206
                    && introRange.body().length == 1024
                    && introRange.headers().firstValue("Content-Range").orElse("").startsWith("bytes 0-1023/"),
                    "GET /assets/intro.mp4 Range request returns HTTP 206 Partial Content");

            HttpResponse<String> preset = client.send(
                    HttpRequest.newBuilder(URI.create(base + "/api/preset"))
                            .header("Content-Type", "application/json")
                            .POST(HttpRequest.BodyPublishers
                                    .ofString("{\"presetId\":\"THREAT_PREEMPTION\",\"autoStart\":false}"))
                            .build(),
                    HttpResponse.BodyHandlers.ofString());
            assertTrue(preset.statusCode() == 200 && preset.body().contains("\"THREAT_PREEMPTION\""),
                    "POST /api/preset");

            HttpResponse<String> step = client.send(
                    HttpRequest.newBuilder(URI.create(base + "/api/control"))
                            .header("Content-Type", "application/json")
                            .POST(HttpRequest.BodyPublishers.ofString("{\"action\":\"step\"}"))
                            .build(),
                    HttpResponse.BodyHandlers.ofString());
            assertTrue(step.statusCode() == 200 && step.body().contains("\"tick\":1"), "POST /api/control step");

            HttpResponse<String> search = client.send(
                    HttpRequest.newBuilder(URI.create(base + "/api/bst/search?gx=16&gz=16")).GET().build(),
                    HttpResponse.BodyHandlers.ofString());
            assertTrue(search.statusCode() == 200 && search.body().contains("\"found\":true"),
                    "GET /api/bst/search hit");

            HttpResponse<String> report = client.send(
                    HttpRequest.newBuilder(URI.create(base + "/api/report/sorted?target=spatial&by=salience")).GET()
                            .build(),
                    HttpResponse.BodyHandlers.ofString());
            assertTrue(report.statusCode() == 200 && report.body().contains("\"algorithm\":\"MergeSort\""),
                    "GET /api/report/sorted");

            HttpResponse<String> reset = client.send(
                    HttpRequest.newBuilder(URI.create(base + "/api/reset"))
                            .POST(HttpRequest.BodyPublishers.noBody())
                            .build(),
                    HttpResponse.BodyHandlers.ofString());
            assertTrue(reset.statusCode() == 200 && reset.body().contains("\"tick\":0"), "POST /api/reset");
        } finally {
            server.shutdown();
        }
        System.out.println("  [ok] FlyMapServer HTTP bridge & clean shutdown lifecycle");
    }

    private static void assertTrue(boolean condition, String label) {
        if (!condition) {
            throw new AssertionError("FAILED: " + label);
        }
        passed++;
    }
}
