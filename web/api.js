/**
 * Lightweight bridge client enforcing strict monotonic (epochId, seqId) snapshot
 * ordering and AbortController cancellation so fast speeds or rapid Reset/Step
 * clicks never flash stale HUD state.
 */
export function createBridgeClient({ onSnapshot, onConnectionChange }) {
    // Support both native FlyMapServer origin and static previews (e.g. Live Server :5500)
    const isStaticPreview =
        window.location.protocol === 'file:' ||
        window.location.port === '5500' ||
        window.location.port === '5501';
    const apiBase = isStaticPreview ? 'http://127.0.0.1:8080' : '';

    let currentEpochId = -1;
    let currentSeqId = -1;
    let pollController = null;
    let pollTimerId = null;
    let disposed = false;

    async function parseJsonResponse(res) {
        const text = await res.text();
        if (!text) {
            throw new Error(
                `Java engine not responding (HTTP ${res.status}). Start FlyMAP with .\\run.ps1`
            );
        }
        try {
            return JSON.parse(text);
        } catch {
            throw new Error(
                `Non-JSON response (HTTP ${res.status}). Open http://127.0.0.1:8080 via .\\run.ps1`
            );
        }
    }

    function acceptSnapshot(snap) {
        if (!snap || typeof snap.epochId !== 'number' || typeof snap.seqId !== 'number') {
            return false;
        }
        if (snap.epochId < currentEpochId) {
            return false;
        }
        if (snap.epochId === currentEpochId && snap.seqId <= currentSeqId) {
            return false;
        }
        currentEpochId = snap.epochId;
        currentSeqId = snap.seqId;
        onSnapshot(snap);
        return true;
    }

    function abortPendingPoll() {
        if (pollController) {
            pollController.abort();
            pollController = null;
        }
    }

    async function fetchState() {
        if (disposed) return;
        abortPendingPoll();
        pollController = new AbortController();
        try {
            const res = await fetch(`${apiBase}/api/state`, {
                cache: 'no-store',
                signal: pollController.signal
            });
            if (!res.ok) throw new Error('HTTP ' + res.status);
            const snap = await parseJsonResponse(res);
            onConnectionChange(true);
            acceptSnapshot(snap);
        } catch (err) {
            if (err.name !== 'AbortError') {
                onConnectionChange(false);
            }
        }
    }

    async function postMutation(path, payload) {
        abortPendingPoll();
        let res;
        try {
            res = await fetch(`${apiBase}${path}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: payload ? JSON.stringify(payload) : '{}',
                cache: 'no-store'
            });
        } catch {
            onConnectionChange(false);
            throw new Error('Java engine offline. Run .\\run.ps1 in terminal first.');
        }
        const data = await parseJsonResponse(res);
        if (!res.ok) {
            throw new Error(data.error || ('Request failed: ' + res.status));
        }
        onConnectionChange(true);
        acceptSnapshot(data);
        return data;
    }

    async function searchBst(gx, gz) {
        let res;
        try {
            res = await fetch(`${apiBase}/api/bst/search?gx=${encodeURIComponent(gx)}&gz=${encodeURIComponent(gz)}`, {
                cache: 'no-store'
            });
        } catch {
            throw new Error('Java engine offline. Run .\\run.ps1 in terminal first.');
        }
        const data = await parseJsonResponse(res);
        if (!res.ok) throw new Error(data.error || 'BST search failed');
        await fetchState();
        return data;
    }

    async function deleteBst(gx, gz) {
        let res;
        try {
            res = await fetch(`${apiBase}/api/bst/delete`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ gx, gz }),
                cache: 'no-store'
            });
        } catch {
            throw new Error('Java engine offline. Run .\\run.ps1 in terminal first.');
        }
        const data = await parseJsonResponse(res);
        if (!res.ok) throw new Error(data.error || 'BST delete failed');
        await fetchState();
        return data;
    }

    async function clearCues() {
        let res;
        try {
            res = await fetch(`${apiBase}/api/cues/clear`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: '{}',
                cache: 'no-store'
            });
        } catch {
            throw new Error('Java engine offline. Run .\\run.ps1 in terminal first.');
        }
        const data = await parseJsonResponse(res);
        if (!res.ok) throw new Error(data.error || 'Clear cues failed');
        await fetchState();
        return data;
    }

    async function clearDangerMemory() {
        let res;
        try {
            res = await fetch(`${apiBase}/api/bst/clear-danger`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: '{}',
                cache: 'no-store'
            });
        } catch {
            throw new Error('Java engine offline. Run .\\run.ps1 in terminal first.');
        }
        const data = await parseJsonResponse(res);
        if (!res.ok) throw new Error(data.error || 'Clear danger memory failed');
        await fetchState();
        return data;
    }

    async function fetchSortedReport(target, metric) {
        let res;
        try {
            res = await fetch(
                `${apiBase}/api/report/sorted?target=${encodeURIComponent(target)}&by=${encodeURIComponent(metric)}`,
                { cache: 'no-store' }
            );
        } catch {
            throw new Error('Java engine offline. Run .\\run.ps1 in terminal first.');
        }
        const data = await parseJsonResponse(res);
        if (!res.ok) throw new Error(data.error || 'Sort report failed');
        return data;
    }

    function startPolling(intervalMs = 75) {
        fetchState();
        pollTimerId = window.setInterval(fetchState, intervalMs);
    }

    function dispose() {
        disposed = true;
        if (pollTimerId !== null) {
            window.clearInterval(pollTimerId);
            pollTimerId = null;
        }
        abortPendingPoll();
    }

    return {
        startPolling,
        fetchState,
        play: () => postMutation('/api/control', { action: 'play' }),
        pause: () => postMutation('/api/control', { action: 'pause' }),
        step: () => postMutation('/api/control', { action: 'step' }),
        setSpeed: (speed) => postMutation('/api/control', { action: 'speed', speed }),
        spawnStimulus: (type, gx, gz, priority = 0) =>
            postMutation('/api/stimulus', { type, gx, gz, priority }),
        loadPreset: (presetId, autoStart = true) =>
            postMutation('/api/preset', { presetId, autoStart }),
        reset: () => postMutation('/api/reset', {}),
        clearCues,
        clearDangerMemory,
        searchBst,
        deleteBst,
        fetchSortedReport,
        dispose
    };
}
