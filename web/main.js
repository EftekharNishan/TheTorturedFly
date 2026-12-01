import { createBridgeClient } from './api.js';
import { createArenaScene } from './scene.js';
import { createHudController } from './hud.js';
import { createTortureModeController } from './tortureMode.js';

const canvas = document.getElementById('arena-canvas');

let hud = null;
let scene = null;
let lastKnownRunning = false;
let resumeAfterTorture = false;

const bridge = createBridgeClient({
    onSnapshot(snap) {
        if (snap && typeof snap.running === 'boolean') {
            lastKnownRunning = snap.running;
        }
        if (scene) scene.applySnapshot(snap);
        if (hud) hud.renderSnapshot(snap);
    },
    onConnectionChange(online) {
        if (hud) hud.setConnected(online);
    }
});

scene = createArenaScene(canvas, {
    async onFloorClick(gx, gz) {
        if (!hud) return;
        const type = hud.getSelectedStimulusType();
        try {
            await bridge.spawnStimulus(type, gx, gz, 0);
            hud.showToast(`Spawned ${type} at (${gx}, ${gz})`);
        } catch (err) {
            hud.showToast(err.message);
        }
    },
    async onDangerCellShiftClick(gx, gz) {
        if (!hud) return;
        try {
            const res = await bridge.deleteBst(gx, gz);
            if (res.deleted) {
                hud.showToast(`Erased danger memory (${gx}, ${gz}) via SpatialBST delete`);
            }
        } catch (err) {
            hud.showToast(err.message);
        }
    }
});

hud = createHudController({ bridge, scene });

/**
 * Fullscreen intro loading screen controller.
 * Decodes ./assets/intro.mp4 at native 2560x1440 resolution and blits each frame
 * 1-to-1 onto a full-viewport canvas so browsers (Edge, Opera, Firefox) never show
 * floating Picture-in-Picture or Video Enhance hover overlays. Fades cleanly into
 * the live simulation when playback ends, with safe error and watchdog fallbacks.
 */
function setupIntroLoadingScreen() {
    const overlay = document.getElementById('intro-overlay');
    const introCanvas = document.getElementById('intro-canvas');
    const video = document.getElementById('intro-video');
    if (!overlay || !introCanvas || !video) return { dismiss: () => {}, isActive: () => false };

    const ctx = introCanvas.getContext('2d', { alpha: false });
    let dismissed = false;
    let watchdogId = null;
    let rafId = null;
    let vfcId = null;
    let framesPainted = 0;

    function paintFrame() {
        if (dismissed || !ctx) return;
        if (video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0) {
            if (introCanvas.width !== video.videoWidth || introCanvas.height !== video.videoHeight) {
                introCanvas.width = video.videoWidth;
                introCanvas.height = video.videoHeight;
            }
            ctx.drawImage(video, 0, 0, introCanvas.width, introCanvas.height);
            framesPainted += 1;
        }
    }

    function scheduleNextFrame() {
        if (dismissed) return;
        if (typeof video.requestVideoFrameCallback === 'function') {
            vfcId = video.requestVideoFrameCallback(() => {
                paintFrame();
                scheduleNextFrame();
            });
        } else {
            rafId = window.requestAnimationFrame(() => {
                paintFrame();
                scheduleNextFrame();
            });
        }
    }

    function stopFrameLoop() {
        if (vfcId !== null && typeof video.cancelVideoFrameCallback === 'function') {
            try {
                video.cancelVideoFrameCallback(vfcId);
            } catch (_) {
                // ignore cancellation errors
            }
            vfcId = null;
        }
        if (rafId !== null) {
            window.cancelAnimationFrame(rafId);
            rafId = null;
        }
    }

    function dismiss(autoStartSim = true) {
        if (dismissed) return;
        dismissed = true;
        if (watchdogId) window.clearTimeout(watchdogId);
        stopFrameLoop();

        overlay.classList.add('is-exiting');
        if (autoStartSim) {
            bridge.play().catch(() => {});
        }
        window.setTimeout(() => {
            try {
                video.pause();
                video.removeAttribute('src');
                video.load();
            } catch (_) {
                // ignore cleanup errors
            }
            if (overlay.parentNode) {
                overlay.parentNode.removeChild(overlay);
            }
        }, 500);
    }

    video.addEventListener('loadeddata', paintFrame, { once: true });
    video.addEventListener('ended', () => dismiss(true), { once: true });
    video.addEventListener('error', () => dismiss(true), { once: true });

    // Explicit muted play attempt with safe catch if browser blocks or lacks H.264 decode
    video.muted = true;
    scheduleNextFrame();
    const playPromise = video.play();
    if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
            dismiss(true);
        });
    }

    // Hard 8.0s watchdog (video duration is 4.91s) so no system ever stalls on intro
    watchdogId = window.setTimeout(() => dismiss(true), 8000);

    return {
        dismiss,
        isActive: () => !dismissed,
        getFramesPainted: () => framesPainted
    };
}

const intro = setupIntroLoadingScreen();

const torture = createTortureModeController({
    onEnter() {
        resumeAfterTorture = lastKnownRunning;
        if (scene) scene.setPaused(true);
        if (lastKnownRunning) {
            bridge.pause().catch(() => {});
        }
    },
    onExit() {
        if (scene) scene.setPaused(false);
        if (resumeAfterTorture) {
            bridge.play().catch(() => {});
        }
    }
});

window.__flymap = {
    getCameraElevationDeg: () => scene.getCameraElevationDeg(),
    getRenderStats: () => scene.getRenderStats(),
    setFollowMode: (v) => scene.setFollowMode(v),
    setQualityMode: (m) => scene.setQualityMode(m),
    recenter30: () => scene.recenter30(),
    isIntroActive: () => intro.isActive(),
    getIntroFramesPainted: () => intro.getFramesPainted(),
    torture: {
        enter: () => torture.enter(),
        exit: () => torture.exit(),
        lash: () => torture.lash(),
        reset: () => torture.reset(),
        isActive: () => torture.isActive(),
        getState: () => torture.getState()
    }
};

bridge.startPolling(75);

// Clean client-side teardown on window close
window.addEventListener('beforeunload', () => {
    torture.dispose();
    bridge.dispose();
    scene.dispose();
});
