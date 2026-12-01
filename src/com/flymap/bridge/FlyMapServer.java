package com.flymap.bridge;

import com.flymap.sim.SimulationEngine;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Minimal, self-contained local HTTP/JSON bridge powered by JDK 27's built-in
 * {@code com.sun.net.httpserver.HttpServer} (zero external JAR dependencies).
 *
 * <p>Lifecycle guarantees:
 * - Single daemon tick scheduler with synchronized accumulator honoring speed (0.5x..4x).
 * - Atomic Reset & Preset endpoints prevent stale HUD updates via epochId + seqId.
 * - Clean shutdown via JVM shutdown hook or POST /api/shutdown stops scheduler,
 *   HTTP worker pool, and HTTP server with zero orphaned threads or background processes.
 */
public final class FlyMapServer {
    public static final int DEFAULT_PORT = 8080;
    private static final long BASE_TICK_MS = 50L;

    private final int port;
    private final Path webRoot;
    private final SimulationEngine engine;
    private final HttpServer server;
    private final ScheduledExecutorService scheduler;
    private final ExecutorService httpExecutor;
    private final AtomicBoolean stopped = new AtomicBoolean(false);
    private final Object tickLock = new Object();
    private double tickAccumulator = 0.0;

    public FlyMapServer(int port, Path webRoot) throws IOException {
        this.port = port;
        this.webRoot = webRoot.toAbsolutePath().normalize();
        this.engine = new SimulationEngine();
        this.server = HttpServer.create(new InetSocketAddress("127.0.0.1", port), 0);
        this.scheduler = Executors.newSingleThreadScheduledExecutor(r -> {
            Thread t = new Thread(r, "flymap-sim-ticker");
            t.setDaemon(true);
            return t;
        });
        this.httpExecutor = Executors.newFixedThreadPool(4, r -> {
            Thread t = new Thread(r, "flymap-http-worker");
            t.setDaemon(true);
            return t;
        });
        registerRoutes();
        this.server.setExecutor(httpExecutor);
    }

    private void registerRoutes() {
        server.createContext("/api/health", this::handleHealth);
        server.createContext("/api/state", this::handleState);
        server.createContext("/api/control", this::handleControl);
        server.createContext("/api/stimulus", this::handleStimulus);
        server.createContext("/api/preset", this::handlePreset);
        server.createContext("/api/reset", this::handleReset);
        server.createContext("/api/bst/search", this::handleBstSearch);
        server.createContext("/api/bst/delete", this::handleBstDelete);
        server.createContext("/api/bst/clear-danger", this::handleClearDanger);
        server.createContext("/api/cues/clear", this::handleClearCues);
        server.createContext("/api/report/sorted", this::handleSortedReport);
        server.createContext("/api/shutdown", this::handleShutdown);
        server.createContext("/", this::handleStatic);
    }

    public void start() {
        server.start();
        scheduler.scheduleAtFixedRate(this::onSchedulerPulse, BASE_TICK_MS, BASE_TICK_MS, TimeUnit.MILLISECONDS);
        System.out.println("[FlyMapServer] Listening on http://127.0.0.1:" + port + " (webRoot=" + webRoot + ")");
    }

    private void onSchedulerPulse() {
        if (stopped.get() || !engine.isRunning()) {
            return;
        }
        try {
            int stepsToRun = 0;
            synchronized (tickLock) {
                tickAccumulator += engine.getSpeed();
                while (tickAccumulator >= 1.0 && stepsToRun < 4) {
                    tickAccumulator -= 1.0;
                    stepsToRun++;
                }
            }
            for (int i = 0; i < stepsToRun; i++) {
                if (stopped.get() || !engine.isRunning()) {
                    break;
                }
                engine.stepOnce();
            }
        } catch (Throwable t) {
            System.err.println("[FlyMapServer] Tick error: " + t.getMessage());
        }
    }

    private void resetTickAccumulator() {
        synchronized (tickLock) {
            tickAccumulator = 0.0;
        }
    }

    public void shutdown() {
        if (!stopped.compareAndSet(false, true)) {
            return;
        }
        engine.setRunning(false);
        scheduler.shutdownNow();
        try {
            scheduler.awaitTermination(1, TimeUnit.SECONDS);
        } catch (InterruptedException ignored) {
            Thread.currentThread().interrupt();
        }
        server.stop(0);
        httpExecutor.shutdownNow();
        try {
            httpExecutor.awaitTermination(1, TimeUnit.SECONDS);
        } catch (InterruptedException ignored) {
            Thread.currentThread().interrupt();
        }
        System.out.println("[FlyMapServer] Clean shutdown complete.");
    }

    private void handleHealth(HttpExchange ex) throws IOException {
        if (handleCorsPreflight(ex)) return;
        sendJson(ex, 200, "{\"status\":\"ok\",\"stage\":1,\"port\":" + port + "}");
    }

    private void handleState(HttpExchange ex) throws IOException {
        if (handleCorsPreflight(ex)) return;
        sendJson(ex, 200, engine.toSnapshotJson());
    }

    private void handleControl(HttpExchange ex) throws IOException {
        if (handleCorsPreflight(ex)) return;
        if (!"POST".equalsIgnoreCase(ex.getRequestMethod())) {
            sendJson(ex, 405, "{\"error\":\"Method not allowed\"}");
            return;
        }
        try {
            String body = readBody(ex);
            String action = extractJsonString(body, "action");
            if ("play".equalsIgnoreCase(action)) {
                engine.setRunning(true);
            } else if ("pause".equalsIgnoreCase(action)) {
                engine.setRunning(false);
                resetTickAccumulator();
            } else if ("step".equalsIgnoreCase(action)) {
                engine.setRunning(false);
                resetTickAccumulator();
                engine.stepOnce();
            } else if ("speed".equalsIgnoreCase(action)) {
                double sp = extractJsonDouble(body, "speed", 1.0);
                engine.setSpeed(sp);
            } else {
                sendJson(ex, 400, "{\"error\":\"Unknown control action\"}");
                return;
            }
            sendJson(ex, 200, engine.toSnapshotJson());
        } catch (IllegalArgumentException e) {
            sendJson(ex, 400, "{\"error\":\"" + escapeSimple(e.getMessage()) + "\"}");
        }
    }

    private void handleStimulus(HttpExchange ex) throws IOException {
        if (handleCorsPreflight(ex)) return;
        if (!"POST".equalsIgnoreCase(ex.getRequestMethod())) {
            sendJson(ex, 405, "{\"error\":\"Method not allowed\"}");
            return;
        }
        try {
            String body = readBody(ex);
            String type = extractJsonString(body, "type");
            int gx = extractJsonInt(body, "gx", 16);
            int gz = extractJsonInt(body, "gz", 16);
            int priority = extractJsonInt(body, "priority", 0);
            engine.triggerManualStimulus(type, gx, gz, priority);
            sendJson(ex, 200, engine.toSnapshotJson());
        } catch (IllegalArgumentException e) {
            sendJson(ex, 400, "{\"error\":\"" + escapeSimple(e.getMessage()) + "\"}");
        }
    }

    private void handlePreset(HttpExchange ex) throws IOException {
        if (handleCorsPreflight(ex)) return;
        if (!"POST".equalsIgnoreCase(ex.getRequestMethod())) {
            sendJson(ex, 405, "{\"error\":\"Method not allowed\"}");
            return;
        }
        String body = readBody(ex);
        String presetId = extractJsonString(body, "presetId");
        boolean autoStart = !"false".equalsIgnoreCase(extractJsonToken(body, "autoStart"));
        resetTickAccumulator();
        if (!engine.loadPreset(presetId, autoStart)) {
            sendJson(ex, 400, "{\"error\":\"Unknown presetId\"}");
            return;
        }
        sendJson(ex, 200, engine.toSnapshotJson());
    }

    private void handleReset(HttpExchange ex) throws IOException {
        if (handleCorsPreflight(ex)) return;
        if (!"POST".equalsIgnoreCase(ex.getRequestMethod())) {
            sendJson(ex, 405, "{\"error\":\"Method not allowed\"}");
            return;
        }
        resetTickAccumulator();
        engine.reset();
        sendJson(ex, 200, engine.toSnapshotJson());
    }

    private void handleBstSearch(HttpExchange ex) throws IOException {
        if (handleCorsPreflight(ex)) return;
        try {
            int gx = parseQueryInt(ex.getRequestURI().getRawQuery(), "gx", -1);
            int gz = parseQueryInt(ex.getRequestURI().getRawQuery(), "gz", -1);
            sendJson(ex, 200, engine.searchBstJson(gx, gz));
        } catch (IllegalArgumentException e) {
            sendJson(ex, 400, "{\"error\":\"" + escapeSimple(e.getMessage()) + "\"}");
        }
    }

    private void handleBstDelete(HttpExchange ex) throws IOException {
        if (handleCorsPreflight(ex)) return;
        if (!"POST".equalsIgnoreCase(ex.getRequestMethod()) && !"DELETE".equalsIgnoreCase(ex.getRequestMethod())) {
            sendJson(ex, 405, "{\"error\":\"Method not allowed\"}");
            return;
        }
        try {
            String body = readBody(ex);
            int gx = extractJsonInt(body, "gx", -1);
            int gz = extractJsonInt(body, "gz", -1);
            sendJson(ex, 200, engine.deleteBstJson(gx, gz));
        } catch (IllegalArgumentException e) {
            sendJson(ex, 400, "{\"error\":\"" + escapeSimple(e.getMessage()) + "\"}");
        }
    }

    private void handleClearDanger(HttpExchange ex) throws IOException {
        if (handleCorsPreflight(ex)) return;
        if (!"POST".equalsIgnoreCase(ex.getRequestMethod())) {
            sendJson(ex, 405, "{\"error\":\"Method not allowed\"}");
            return;
        }
        sendJson(ex, 200, engine.clearDangerMemoryJson());
    }

    private void handleClearCues(HttpExchange ex) throws IOException {
        if (handleCorsPreflight(ex)) return;
        if (!"POST".equalsIgnoreCase(ex.getRequestMethod())) {
            sendJson(ex, 405, "{\"error\":\"Method not allowed\"}");
            return;
        }
        sendJson(ex, 200, engine.clearActiveCuesJson());
    }

    private void handleSortedReport(HttpExchange ex) throws IOException {
        if (handleCorsPreflight(ex)) return;
        String q = ex.getRequestURI().getRawQuery();
        String target = parseQueryString(q, "target", "spatial");
        String metric = parseQueryString(q, "by", "salience");
        sendJson(ex, 200, engine.getSortedReportJson(target, metric));
    }

    private void handleShutdown(HttpExchange ex) throws IOException {
        if (handleCorsPreflight(ex)) return;
        if (!"POST".equalsIgnoreCase(ex.getRequestMethod())) {
            sendJson(ex, 405, "{\"error\":\"Method not allowed\"}");
            return;
        }
        sendJson(ex, 200, "{\"status\":\"shutting_down\"}");
        Thread stopper = new Thread(() -> {
            try {
                Thread.sleep(60);
            } catch (InterruptedException ignored) {
                Thread.currentThread().interrupt();
            }
            shutdown();
        }, "flymap-shutdown-trigger");
        stopper.start();
    }

    private void handleStatic(HttpExchange ex) throws IOException {
        String reqPath = ex.getRequestURI().getPath();
        if (reqPath == null || "/".equals(reqPath)) {
            reqPath = "/index.html";
        }
        Path candidate = webRoot.resolve(reqPath.substring(1)).normalize();
        if (!candidate.startsWith(webRoot) || !Files.isRegularFile(candidate)) {
            if (reqPath.startsWith("/assets/") || reqPath.startsWith("/vendor/")
                    || reqPath.endsWith(".glb") || reqPath.endsWith(".mp4")
                    || reqPath.endsWith(".js") || reqPath.endsWith(".wasm")) {
                sendJson(ex, 404, "{\"error\":\"Asset not found\"}");
                return;
            }
            sendJson(ex, 200, "{\"service\":\"FlyMAP Stage 1 Engine\",\"message\":\"Visual frontend (Stage 2) not mounted yet. Query /api/state or /api/health.\"}");
            return;
        }
        byte[] bytes = Files.readAllBytes(candidate);
        String fname = candidate.getFileName().toString();
        String lowName = fname.toLowerCase();
        ex.getResponseHeaders().set("Content-Type", contentTypeFor(fname));
        ex.getResponseHeaders().set("Accept-Ranges", "bytes");
        ex.getResponseHeaders().set("Access-Control-Allow-Origin", "*");
        if (lowName.endsWith(".glb") || lowName.endsWith(".wasm") || lowName.endsWith(".mp4")) {
            ex.getResponseHeaders().set("Cache-Control", "public, max-age=300");
        } else {
            ex.getResponseHeaders().set("Cache-Control", "no-store");
        }

        String rangeHeader = ex.getRequestHeaders().getFirst("Range");
        if (rangeHeader != null && rangeHeader.startsWith("bytes=") && bytes.length > 0) {
            String spec = rangeHeader.substring("bytes=".length()).trim();
            int comma = spec.indexOf(',');
            if (comma >= 0) spec = spec.substring(0, comma).trim();
            int dash = spec.indexOf('-');
            if (dash >= 0) {
                try {
                    long total = bytes.length;
                    long start;
                    long end;
                    String sPart = spec.substring(0, dash).trim();
                    String ePart = spec.substring(dash + 1).trim();
                    if (sPart.isEmpty()) {
                        long suffix = Long.parseLong(ePart);
                        start = Math.max(0L, total - suffix);
                        end = total - 1;
                    } else {
                        start = Long.parseLong(sPart);
                        end = ePart.isEmpty() ? (total - 1) : Math.min(total - 1, Long.parseLong(ePart));
                    }
                    if (start < 0 || start >= total || start > end) {
                        ex.getResponseHeaders().set("Content-Range", "bytes */" + total);
                        ex.sendResponseHeaders(416, -1);
                        ex.close();
                        return;
                    }
                    int len = (int) (end - start + 1);
                    ex.getResponseHeaders().set("Content-Range", "bytes " + start + "-" + end + "/" + total);
                    ex.sendResponseHeaders(206, len);
                    try (OutputStream os = ex.getResponseBody()) {
                        os.write(bytes, (int) start, len);
                    }
                    return;
                } catch (NumberFormatException ignored) {
                    // Fall through to full 200 response on malformed Range header
                }
            }
        }

        ex.sendResponseHeaders(200, bytes.length);
        try (OutputStream os = ex.getResponseBody()) {
            os.write(bytes);
        }
    }

    private static boolean handleCorsPreflight(HttpExchange ex) throws IOException {
        ex.getResponseHeaders().set("Access-Control-Allow-Origin", "*");
        ex.getResponseHeaders().set("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
        ex.getResponseHeaders().set("Access-Control-Allow-Headers", "Content-Type");
        if ("OPTIONS".equalsIgnoreCase(ex.getRequestMethod())) {
            ex.sendResponseHeaders(204, -1);
            ex.close();
            return true;
        }
        return false;
    }

    private static void sendJson(HttpExchange ex, int status, String json) throws IOException {
        byte[] data = json.getBytes(StandardCharsets.UTF_8);
        ex.getResponseHeaders().set("Content-Type", "application/json; charset=utf-8");
        ex.getResponseHeaders().set("Cache-Control", "no-store");
        ex.sendResponseHeaders(status, data.length);
        try (OutputStream os = ex.getResponseBody()) {
            os.write(data);
        }
    }

    private static String readBody(HttpExchange ex) throws IOException {
        try (InputStream is = ex.getRequestBody()) {
            return new String(is.readAllBytes(), StandardCharsets.UTF_8);
        }
    }

    private static String contentTypeFor(String name) {
        String low = name.toLowerCase();
        if (low.endsWith(".html")) return "text/html; charset=utf-8";
        if (low.endsWith(".js") || low.endsWith(".mjs")) return "application/javascript; charset=utf-8";
        if (low.endsWith(".css")) return "text/css; charset=utf-8";
        if (low.endsWith(".svg")) return "image/svg+xml";
        if (low.endsWith(".json")) return "application/json; charset=utf-8";
        if (low.endsWith(".glb")) return "model/gltf-binary";
        if (low.endsWith(".gltf")) return "model/gltf+json; charset=utf-8";
        if (low.endsWith(".wasm")) return "application/wasm";
        if (low.endsWith(".webp")) return "image/webp";
        if (low.endsWith(".png")) return "image/png";
        if (low.endsWith(".jpg") || low.endsWith(".jpeg")) return "image/jpeg";
        if (low.endsWith(".mp4")) return "video/mp4";
        if (low.endsWith(".webm")) return "video/webm";
        return "application/octet-stream";
    }

    private static String extractJsonString(String json, String key) {
        if (json == null) return null;
        String needle = "\"" + key + "\"";
        int idx = json.indexOf(needle);
        if (idx < 0) return null;
        int colon = json.indexOf(':', idx + needle.length());
        if (colon < 0) return null;
        int startQuote = json.indexOf('"', colon + 1);
        if (startQuote < 0) return null;
        int endQuote = json.indexOf('"', startQuote + 1);
        if (endQuote < 0) return null;
        return json.substring(startQuote + 1, endQuote);
    }

    private static String extractJsonToken(String json, String key) {
        if (json == null) return null;
        String needle = "\"" + key + "\"";
        int idx = json.indexOf(needle);
        if (idx < 0) return null;
        int colon = json.indexOf(':', idx + needle.length());
        if (colon < 0) return null;
        int pos = colon + 1;
        while (pos < json.length() && Character.isWhitespace(json.charAt(pos))) pos++;
        int end = pos;
        while (end < json.length() && ",}\r\n\t ".indexOf(json.charAt(end)) < 0) end++;
        return json.substring(pos, end).replace("\"", "");
    }

    private static int extractJsonInt(String json, String key, int fallback) {
        String tok = extractJsonToken(json, key);
        if (tok == null || tok.isEmpty()) return fallback;
        try {
            return Integer.parseInt(tok);
        } catch (NumberFormatException e) {
            return fallback;
        }
    }

    private static double extractJsonDouble(String json, String key, double fallback) {
        String tok = extractJsonToken(json, key);
        if (tok == null || tok.isEmpty()) return fallback;
        try {
            return Double.parseDouble(tok);
        } catch (NumberFormatException e) {
            return fallback;
        }
    }

    private static String parseQueryString(String query, String key, String fallback) {
        if (query == null || query.isEmpty()) return fallback;
        String[] pairs = query.split("&");
        for (int i = 0; i < pairs.length; i++) {
            int eq = pairs[i].indexOf('=');
            if (eq > 0 && key.equals(pairs[i].substring(0, eq))) {
                return URLDecoder.decode(pairs[i].substring(eq + 1), StandardCharsets.UTF_8);
            }
        }
        return fallback;
    }

    private static int parseQueryInt(String query, String key, int fallback) {
        String v = parseQueryString(query, key, null);
        if (v == null) return fallback;
        try {
            return Integer.parseInt(v);
        } catch (NumberFormatException e) {
            return fallback;
        }
    }

    private static String escapeSimple(String msg) {
        if (msg == null) return "Invalid request";
        return msg.replace("\\", "\\\\").replace("\"", "\\\"");
    }

    public static void main(String[] args) {
        int port = DEFAULT_PORT;
        Path webRoot = Paths.get("web");
        for (int i = 0; i < args.length; i++) {
            if ("--port".equals(args[i]) && i + 1 < args.length) {
                port = Integer.parseInt(args[++i]);
            } else if ("--web".equals(args[i]) && i + 1 < args.length) {
                webRoot = Paths.get(args[++i]);
            }
        }
        try {
            FlyMapServer app = new FlyMapServer(port, webRoot);
            Runtime.getRuntime().addShutdownHook(new Thread(app::shutdown, "flymap-shutdown-hook"));
            app.start();
        } catch (IOException e) {
            System.err.println("[FlyMapServer] Failed to start on port " + port + ": " + e.getMessage());
            System.exit(1);
        }
    }
}
