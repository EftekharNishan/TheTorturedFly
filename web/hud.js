/**
 * DOM controller for the Anatomical Drosophila Brain HUD (clickable lobes + neural tracts),
 * milestone-throttled Live Research Summary with Hold toggle, Inspector Drawer,
 * Clear Cues / Clear Fear controls, and Research Export.
 */
export function createHudController({ bridge, scene }) {
    const el = {
        connDot: document.getElementById('conn-dot'),
        tick: document.getElementById('hud-tick'),
        epoch: document.getElementById('hud-epoch'),
        presetName: document.getElementById('hud-preset-name'),

        brainName: document.getElementById('brain-region-name'),
        brainRole: document.getElementById('brain-role'),
        brainSvg: document.getElementById('brain-svg'),
        lobePinCard: document.getElementById('lobe-pin-card'),
        lobePinTitle: document.getElementById('lobe-pin-title'),
        lobePinBody: document.getElementById('lobe-pin-body'),
        btnLobePinClose: document.getElementById('btn-lobe-pin-close'),

        researchSummary: document.getElementById('research-summary'),
        btnHoldSummary: document.getElementById('btn-hold-summary'),
        brainTimeline: document.getElementById('brain-timeline'),
        aiDrives: document.getElementById('ai-drives'),
        brainBars: document.getElementById('brain-bars'),

        flyPos: document.getElementById('fly-pos'),
        flyMode: document.getElementById('fly-mode'),
        flyWings: document.getElementById('fly-wings'),

        drawer: document.getElementById('telemetry-drawer'),
        btnDrawer: document.getElementById('btn-drawer'),
        btnDrawerClose: document.getElementById('btn-drawer-close'),
        btnHeatmap: document.getElementById('btn-heatmap'),
        btnRecenter: document.getElementById('btn-recenter'),
        btnFollow: document.getElementById('btn-follow'),
        btnQuality: document.getElementById('btn-quality'),

        bstAlgoStatus: document.getElementById('bst-algo-status'),
        bstNodes: document.getElementById('bst-nodes'),
        bstDanger: document.getElementById('bst-danger'),
        bstHeight: document.getElementById('bst-height'),
        bstSkew: document.getElementById('bst-skew'),
        bstGx: document.getElementById('bst-gx'),
        bstGz: document.getElementById('bst-gz'),
        btnBstSearch: document.getElementById('btn-bst-search'),
        btnBstDelete: document.getElementById('btn-bst-delete'),
        bstSearchOut: document.getElementById('bst-search-out'),

        pqAlgoStatus: document.getElementById('pq-algo-status'),
        pqSize: document.getElementById('pq-size'),
        pqPreempt: document.getElementById('pq-preempt'),
        pqSwaps: document.getElementById('pq-swaps'),
        pqRejected: document.getElementById('pq-rejected'),
        pqList: document.getElementById('pq-list'),

        ringAlgoStatus: document.getElementById('ring-algo-status'),
        ringOcc: document.getElementById('ring-occ'),
        ringPtrs: document.getElementById('ring-ptrs'),
        ringWraps: document.getElementById('ring-wraps'),
        ringOverwritten: document.getElementById('ring-overwritten'),
        ringFeed: document.getElementById('ring-feed'),

        sortAlgoStatus: document.getElementById('sort-algo-status'),
        sortMetric: document.getElementById('sort-metric'),
        btnRunSort: document.getElementById('btn-run-sort'),
        sortOut: document.getElementById('sort-out'),
        analyticsTotal: document.getElementById('analytics-total'),
        actionMatrix: document.getElementById('action-matrix'),
        researchLog: document.getElementById('research-log'),
        btnExportJson: document.getElementById('btn-export-json'),
        btnExportCsv: document.getElementById('btn-export-csv'),

        btnPlay: document.getElementById('btn-play'),
        lblPlay: document.getElementById('lbl-play'),
        icoPlay: document.getElementById('ico-play'),
        btnStep: document.getElementById('btn-step'),
        speedBtns: Array.from(document.querySelectorAll('.btn-speed')),
        stimSelect: document.getElementById('stimulus-type'),
        btnTriggerStim: document.getElementById('btn-trigger-stim'),
        btnClearCues: document.getElementById('btn-clear-cues'),
        btnClearFear: document.getElementById('btn-clear-fear'),
        presetBtns: Array.from(document.querySelectorAll('.btn-preset')),
        btnReset: document.getElementById('btn-reset'),
        toast: document.getElementById('toast')
    };

    const REGION_CODES = {
        CENTRAL_COMPLEX: 'CX',
        MUSHROOM_BODY: 'MB',
        OPTIC_LOBE: 'OL',
        ANTENNAL_LOBE: 'AL',
        GIANT_FIBER_SYSTEM: 'GF',
        SUBESOPHAGEAL_ZONE: 'SEZ'
    };

    const REGION_COLORS = {
        CENTRAL_COMPLEX: '#38BDF8',
        MUSHROOM_BODY: '#F59E0B',
        OPTIC_LOBE: '#FB7185',
        ANTENNAL_LOBE: '#A3E635',
        GIANT_FIBER_SYSTEM: '#EF4444',
        SUBESOPHAGEAL_ZONE: '#2DD4BF'
    };

    let latestSnapshot = null;
    let toastTimer = null;
    let heatmapVisible = true;
    let followActive = false;
    let qualityHigh = true;
    let summaryHeld = false;
    let lastSummaryVersion = -1;
    let pinnedRegionId = null;

    function showToast(msg) {
        el.toast.textContent = msg;
        el.toast.hidden = false;
        if (toastTimer) window.clearTimeout(toastTimer);
        toastTimer = window.setTimeout(() => {
            el.toast.hidden = true;
        }, 2400);
    }

    function setConnected(online) {
        el.connDot.dataset.state = online ? 'online' : 'offline';
        el.connDot.textContent = online ? 'Live' : 'Disconnected';
    }

    function hexToRgba(hex, alpha) {
        if (!hex || hex.length !== 7 || hex[0] !== '#') return `rgba(56,189,248,${alpha})`;
        const r = parseInt(hex.slice(1, 3), 16);
        const g = parseInt(hex.slice(3, 5), 16);
        const b = parseInt(hex.slice(5, 7), 16);
        return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }

    function setAlgoStatus(targetEl, text, isActive) {
        if (!targetEl) return;
        targetEl.textContent = text;
        targetEl.classList.toggle('active', Boolean(isActive));
    }

    function renderSnapshot(snap) {
        latestSnapshot = snap;

        el.tick.textContent = String(snap.tick);
        el.epoch.textContent = String(snap.epochId);
        el.presetName.textContent = formatPresetLabel(snap.activePresetId, snap.presets);

        el.lblPlay.textContent = snap.running ? 'Pause' : 'Play';
        el.icoPlay.innerHTML = snap.running
            ? '<rect x="3.5" y="2.5" width="3.2" height="11" rx="0.8"></rect><rect x="9.3" y="2.5" width="3.2" height="11" rx="0.8"></rect>'
            : '<polygon points="4,2.5 13.5,8 4,13.5"></polygon>';

        el.speedBtns.forEach((btn) => {
            const sp = Number(btn.dataset.speed);
            btn.classList.toggle('active', Math.abs(sp - snap.speed) < 0.01);
        });

        el.presetBtns.forEach((btn) => {
            btn.classList.toggle('active', btn.dataset.preset === snap.activePresetId);
        });

        // Anatomical Brain SVG + Live Neural Tracts
        const brain = snap.activeBrainState;
        if (brain) {
            el.brainName.textContent = brain.displayName;
            el.brainRole.textContent = brain.anatomicalRole;
            el.brainSvg.style.setProperty('--active-lobe-color', brain.accentHex);
            el.brainSvg.style.setProperty('--active-lobe-fill', hexToRgba(brain.accentHex, 0.42));

            const intensityMap = new Map();
            if (snap.brainAnalytics && Array.isArray(snap.brainAnalytics.regions)) {
                for (const r of snap.brainAnalytics.regions) {
                    intensityMap.set(r.regionId, r);
                }
            }
            el.brainSvg.querySelectorAll('.lobe').forEach((g) => {
                const isActive = g.dataset.region === brain.regionId;
                g.classList.toggle('active', isActive);
                const info = intensityMap.get(g.dataset.region);
                if (!isActive && info && info.intensity > 0.04) {
                    const alpha = Math.min(0.34, info.intensity * 0.34);
                    g.querySelectorAll('ellipse, path, rect, circle, polygon').forEach((shape) => {
                        shape.style.fill = hexToRgba(info.accentHex, alpha);
                    });
                } else {
                    g.querySelectorAll('ellipse, path, rect, circle, polygon').forEach((shape) => {
                        shape.style.fill = '';
                    });
                }
            });

            // Pulse synaptic tracts connecting previous -> active region
            const prev = brain.prevRegionId || '';
            const curr = brain.regionId || '';
            el.brainSvg.querySelectorAll('.tract').forEach((tr) => {
                const pair = tr.dataset.tract || '';
                const firing = pair.includes(curr) && (prev === curr || pair.includes(prev));
                tr.classList.toggle('firing', firing);
            });
        }

        // Update pinned lobe inspector if open
        if (pinnedRegionId && snap.brainAnalytics) {
            renderPinnedLobe(snap.brainAnalytics, pinnedRegionId);
        }

        // Milestone-throttled Live Research Summary (only updates when summaryVersion changes and not Held)
        if (!summaryHeld && snap.researchSummary && snap.summaryVersion !== lastSummaryVersion) {
            lastSummaryVersion = snap.summaryVersion;
            el.researchSummary.style.opacity = '0.55';
            el.researchSummary.textContent = snap.researchSummary;
            window.requestAnimationFrame(() => {
                el.researchSummary.style.opacity = '1';
            });
        }

        if (Array.isArray(snap.researchLog)) {
            renderResearchLog(snap.researchLog);
        }

        if (snap.aiDrives) {
            renderDriveBars(snap.aiDrives);
        }

        if (snap.brainAnalytics) {
            renderBrainBars(snap.brainAnalytics);
            renderActionMatrix(snap.brainAnalytics);
        }

        if (snap.fly) {
            el.flyPos.textContent = `(${snap.fly.gx}, ${snap.fly.gz})`;
            el.flyMode.textContent = snap.fly.behaviorMode;
            el.flyWings.textContent = `${Math.round(snap.fly.wingFreqHz)} Hz`;
        }

        // Active algorithm status tags (no textbook Big-O clutter)
        const activeSrc = snap.lastDelta ? snap.lastDelta.dsaSource : '';
        const activeOp = snap.lastDelta ? snap.lastDelta.operation : '';
        setAlgoStatus(el.bstAlgoStatus, activeSrc === 'BST' ? `Active: BST ${activeOp}` : 'Standby', activeSrc === 'BST');
        setAlgoStatus(el.pqAlgoStatus, activeSrc === 'PQ' ? `Active: Heap ${activeOp}` : 'Standby', activeSrc === 'PQ');
        setAlgoStatus(el.ringAlgoStatus, activeSrc === 'RING' ? `Active: Ring ${activeOp}` : 'Active: Ring Log', activeSrc === 'RING');

        // BST & Fear Memory counts
        const dangerCount = snap.bst ? (snap.bst.dangerCount || 0) : 0;
        if (snap.bst) {
            el.bstNodes.textContent = String(snap.bst.nodeCount);
            el.bstDanger.textContent = String(dangerCount);
            el.bstHeight.textContent = String(snap.bst.height);
            el.bstSkew.textContent = `${Number(snap.bst.skewRatio).toFixed(2)}x`;
        }
        el.btnClearFear.textContent = `Clear Fear (${dangerCount})`;
        el.btnClearFear.disabled = dangerCount === 0;

        // Multi-Stimulus Active World Cues + Priority Queue Metrics
        const activeCues = Array.isArray(snap.activeCues) ? snap.activeCues : [];
        const totalCues = activeCues.length + (snap.pq ? snap.pq.size : 0);
        el.btnClearCues.textContent = `Clear Cues (${totalCues})`;
        el.btnClearCues.disabled = totalCues === 0;

        if (snap.pq) {
            el.pqSize.textContent = `${activeCues.length} / 16`;
            el.pqPreempt.textContent = String(snap.pq.preemptions);
            el.pqSwaps.textContent = String(snap.pq.lastHeapSwaps);
            el.pqRejected.textContent = String(snap.pq.capacityRejected);
            renderPqList(activeCues, snap.queuedStimuli || []);
        }

        // Circular Queue & 60-Tick Brain Timeline
        if (snap.ring) {
            el.ringOcc.textContent = `${snap.ring.size} / ${snap.ring.capacity}`;
            el.ringPtrs.textContent = `${snap.ring.head} / ${snap.ring.tail}`;
            el.ringWraps.textContent = String(snap.ring.wrapCount);
            el.ringOverwritten.textContent = String(snap.ring.overwrittenCount);
            const entries = snap.ring.entries || [];
            renderRingFeed(entries);
            renderBrainTimeline(entries);
        }
    }

    function renderPinnedLobe(analytics, regionId) {
        const region = (analytics.regions || []).find((r) => r.regionId === regionId);
        if (!region) return;
        el.lobePinCard.hidden = false;
        el.lobePinTitle.textContent = `${region.displayName} (${REGION_CODES[regionId] || ''})`;
        el.lobePinTitle.style.color = region.accentHex;

        // Determine top driving behavior for this lobe
        let topBehavior = 'None yet';
        let topCount = 0;
        const mat = analytics.actionMatrix || {};
        for (const [beh, data] of Object.entries(mat)) {
            const c = data && data.counts ? (data.counts[regionId] || 0) : 0;
            if (c > topCount) {
                topCount = c;
                topBehavior = `${beh} (${c})`;
            }
        }
        el.lobePinBody.textContent =
            `${region.anatomicalRole}. Fired ${region.count} times (${Math.round(region.percent)}%). Top action: ${topBehavior}. Engine module: ${region.dsaSource}.`;
    }

    function formatPresetLabel(id, presets) {
        if (!id || id === 'FREE_EXPLORE') return 'Free Explore';
        if (Array.isArray(presets)) {
            const match = presets.find((p) => p.id === id);
            if (match) return match.label;
        }
        return id;
    }

    function renderBrainTimeline(entries) {
        if (!el.brainTimeline) return;
        el.brainTimeline.replaceChildren();
        const slice = entries.slice(-60);
        for (let i = 0; i < slice.length; i++) {
            const item = slice[i];
            const bar = document.createElement('span');
            bar.className = 'timeline-tick';
            bar.style.background = REGION_COLORS[item.brainRegionId] || '#38bdf8';
            bar.title = `Tick ${item.tick}: ${item.brainRegionId} (${item.dsaSource} ${item.operation})`;
            el.brainTimeline.appendChild(bar);
        }
    }

    function renderDriveBars(drives) {
        if (!el.aiDrives) return;
        const list = [
            { label: 'Stress', value: drives.stress, color: '#ef4444' },
            { label: 'Hunger', value: drives.hunger, color: '#a3e635' },
            { label: 'Curiosity', value: drives.curiosity, color: '#38bdf8' }
        ];
        el.aiDrives.replaceChildren();
        for (const d of list) {
            const row = document.createElement('div');
            row.className = 'bar-row';
            row.title = drives.decisionReason || '';

            const code = document.createElement('span');
            code.className = 'bar-code';
            code.textContent = d.label;
            code.style.color = d.color;

            const track = document.createElement('div');
            track.className = 'bar-track';
            const fill = document.createElement('div');
            fill.className = 'bar-fill';
            fill.style.width = `${Math.max(0, Math.min(100, d.value)).toFixed(1)}%`;
            fill.style.background = d.color;
            track.appendChild(fill);

            const pct = document.createElement('span');
            pct.className = 'bar-pct';
            pct.textContent = `${Math.round(d.value)}%`;

            row.append(code, track, pct);
            el.aiDrives.appendChild(row);
        }
    }

    function renderBrainBars(analytics) {
        if (!el.brainBars || !Array.isArray(analytics.regions)) return;
        const sorted = [...analytics.regions].sort((a, b) => b.count - a.count);
        el.brainBars.replaceChildren();
        for (const r of sorted) {
            const row = document.createElement('div');
            row.className = 'bar-row';
            row.title = `${r.displayName}: ${r.count} activations (${r.percent.toFixed(1)}%)`;

            const code = document.createElement('span');
            code.className = 'bar-code';
            code.textContent = REGION_CODES[r.regionId] || r.regionId.slice(0, 3);
            code.style.color = r.accentHex;

            const track = document.createElement('div');
            track.className = 'bar-track';
            const fill = document.createElement('div');
            fill.className = 'bar-fill';
            fill.style.width = `${Math.max(0, Math.min(100, r.percent)).toFixed(1)}%`;
            fill.style.background = r.accentHex;
            track.appendChild(fill);

            const pct = document.createElement('span');
            pct.className = 'bar-pct';
            pct.textContent = `${Math.round(r.percent)}%`;

            row.append(code, track, pct);
            el.brainBars.appendChild(row);
        }
    }

    function renderActionMatrix(analytics) {
        if (!el.actionMatrix || !analytics.actionMatrix) return;
        el.analyticsTotal.textContent = `${analytics.totalActivations} events`;
        el.actionMatrix.replaceChildren();

        const behaviors = ['EXPLORE', 'INVESTIGATE', 'ESCAPE', 'FEEDING'];
        for (const b of behaviors) {
            const entry = analytics.actionMatrix[b];
            if (!entry || entry.total === 0) {
                el.actionMatrix.appendChild(makeRow(b, '0 events'));
                continue;
            }
            const topRegions = Object.entries(entry.counts || {})
                .filter(([, cnt]) => cnt > 0)
                .sort((a, b2) => b2[1] - a[1])
                .slice(0, 2)
                .map(([rid, cnt]) => `${REGION_CODES[rid] || rid} ${Math.round((cnt * 100) / entry.total)}%`)
                .join(', ');
            el.actionMatrix.appendChild(makeRow(`${b} (${entry.total})`, topRegions || '-', true));
        }
    }

    function renderResearchLog(entries) {
        if (!el.researchLog) return;
        el.researchLog.replaceChildren();
        if (entries.length === 0) {
            el.researchLog.textContent = 'Waiting for behavioral milestones.';
            return;
        }
        for (let i = entries.length - 1; i >= 0; i--) {
            const div = document.createElement('div');
            div.className = 'list-row';
            const span = document.createElement('span');
            span.textContent = entries[i];
            div.appendChild(span);
            el.researchLog.appendChild(div);
        }
    }

    function triggerDownload(filename, content, mimeType) {
        const blob = new Blob([content], { type: mimeType });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
    }

    function makeRow(leftText, rightText, boldLeft = false, monoLeft = false) {
        const row = document.createElement('div');
        row.className = 'list-row';
        const left = document.createElement(boldLeft ? 'strong' : 'span');
        if (monoLeft) left.className = 'num';
        left.textContent = leftText;
        const right = document.createElement('span');
        right.className = 'num';
        right.textContent = rightText;
        row.appendChild(left);
        row.appendChild(right);
        return row;
    }

    function renderPqList(activeCues, queued) {
        el.pqList.replaceChildren();
        if (activeCues.length === 0 && queued.length === 0) {
            el.pqList.textContent = 'No active sensory cues.';
            return;
        }
        for (let i = 0; i < Math.min(activeCues.length, 6); i++) {
            const c = activeCues[i];
            const tag = c.isThreat ? 'THREAT' : (c.isPrimary ? 'FOCUS' : 'LIVE');
            el.pqList.appendChild(
                makeRow(`${tag}: ${c.type} (${c.gx},${c.gz})`, `P${c.priority} ${c.ticksRemaining}t`, c.isThreat || c.isPrimary)
            );
        }
        for (let i = 0; i < Math.min(queued.length, 3); i++) {
            const q = queued[i];
            el.pqList.appendChild(
                makeRow(`QUEUED: ${q.type} (${q.gx},${q.gz})`, `P${q.priority} #${q.arrivalSeq}`)
            );
        }
    }

    function renderRingFeed(entries) {
        el.ringFeed.replaceChildren();
        if (entries.length === 0) {
            el.ringFeed.textContent = 'No telemetry entries yet.';
            return;
        }
        const start = Math.max(0, entries.length - 8);
        for (let i = entries.length - 1; i >= start; i--) {
            const item = entries[i];
            el.ringFeed.appendChild(
                makeRow(`T${item.tick} ${item.dsaSource}.${item.operation}`, item.brainRegionId, false, true)
            );
        }
    }

    // Clickable brain lobes on anatomical SVG
    el.brainSvg.querySelectorAll('.lobe').forEach((g) => {
        const openLobe = () => {
            pinnedRegionId = g.dataset.region;
            if (latestSnapshot && latestSnapshot.brainAnalytics) {
                renderPinnedLobe(latestSnapshot.brainAnalytics, pinnedRegionId);
            }
        };
        g.addEventListener('click', openLobe);
        g.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                openLobe();
            }
        });
    });

    el.btnLobePinClose.addEventListener('click', () => {
        pinnedRegionId = null;
        el.lobePinCard.hidden = true;
    });

    // Hold / Unhold Live Research Summary
    el.btnHoldSummary.addEventListener('click', () => {
        summaryHeld = !summaryHeld;
        el.btnHoldSummary.setAttribute('aria-pressed', String(summaryHeld));
        el.btnHoldSummary.textContent = summaryHeld ? 'Held' : 'Hold';
        if (!summaryHeld && latestSnapshot && latestSnapshot.researchSummary) {
            el.researchSummary.textContent = latestSnapshot.researchSummary;
            lastSummaryVersion = latestSnapshot.summaryVersion;
        }
    });

    function toggleDrawer(forceOpen) {
        const nextOpen = typeof forceOpen === 'boolean' ? forceOpen : el.drawer.hidden;
        el.drawer.hidden = !nextOpen;
        el.btnDrawer.setAttribute('aria-expanded', String(nextOpen));
    }

    el.btnDrawer.addEventListener('click', () => toggleDrawer());
    el.btnDrawerClose.addEventListener('click', () => toggleDrawer(false));

    el.btnHeatmap.addEventListener('click', () => {
        heatmapVisible = !heatmapVisible;
        scene.setHeatmapVisible(heatmapVisible);
        el.btnHeatmap.classList.toggle('active-toggle', heatmapVisible);
        el.btnHeatmap.setAttribute('aria-pressed', String(heatmapVisible));
    });

    el.btnRecenter.addEventListener('click', () => {
        followActive = false;
        if (el.btnFollow) {
            el.btnFollow.classList.remove('active-toggle');
            el.btnFollow.setAttribute('aria-pressed', 'false');
        }
        scene.recenter30();
        showToast('Camera locked to 30-degree elevated view');
    });

    if (el.btnFollow) {
        el.btnFollow.addEventListener('click', () => {
            followActive = !followActive;
            scene.setFollowMode(followActive);
            el.btnFollow.classList.toggle('active-toggle', followActive);
            el.btnFollow.setAttribute('aria-pressed', String(followActive));
            showToast(followActive ? 'Follow Fly close-up camera enabled' : 'Returned to tabletop camera');
        });
    }

    if (el.btnQuality) {
        el.btnQuality.addEventListener('click', () => {
            qualityHigh = !qualityHigh;
            scene.setQualityMode(qualityHigh ? 'high' : 'eco');
            el.btnQuality.textContent = qualityHigh ? 'High' : 'Eco';
            el.btnQuality.classList.toggle('active-toggle', qualityHigh);
            el.btnQuality.setAttribute('aria-pressed', String(qualityHigh));
            showToast(qualityHigh ? 'Graphics quality: High (1.5x DPR, 1024 shadows)' : 'Graphics quality: Eco (1.0x DPR, 512 shadows)');
        });
    }

    el.btnPlay.addEventListener('click', async () => {
        try {
            if (latestSnapshot && latestSnapshot.running) await bridge.pause();
            else await bridge.play();
        } catch (err) {
            showToast(err.message);
        }
    });

    el.btnStep.addEventListener('click', async () => {
        try {
            await bridge.step();
        } catch (err) {
            showToast(err.message);
        }
    });

    el.speedBtns.forEach((btn) => {
        btn.addEventListener('click', async () => {
            try {
                await bridge.setSpeed(Number(btn.dataset.speed));
            } catch (err) {
                showToast(err.message);
            }
        });
    });

    el.btnTriggerStim.addEventListener('click', async () => {
        try {
            const type = el.stimSelect.value;
            const fx = latestSnapshot && latestSnapshot.fly ? latestSnapshot.fly.gx : 16;
            const fz = latestSnapshot && latestSnapshot.fly ? latestSnapshot.fly.gz : 16;
            const gx = Math.max(3, Math.min(28, fx + 2));
            const gz = Math.max(3, Math.min(28, fz + 1));
            await bridge.spawnStimulus(type, gx, gz, 0);
            showToast(`Dropped ${type} at (${gx}, ${gz})`);
        } catch (err) {
            showToast(err.message);
        }
    });

    el.btnClearCues.addEventListener('click', async () => {
        try {
            const res = await bridge.clearCues();
            showToast(`Cleared ${res.cleared} active cues`);
        } catch (err) {
            showToast(err.message);
        }
    });

    el.btnClearFear.addEventListener('click', async () => {
        try {
            const res = await bridge.clearDangerMemory();
            showToast(`Erased ${res.removed} fear memory marks via SpatialBST delete`);
        } catch (err) {
            showToast(err.message);
        }
    });

    el.presetBtns.forEach((btn) => {
        btn.addEventListener('click', async () => {
            try {
                await bridge.loadPreset(btn.dataset.preset, true);
                showToast(`Armed deterministic preset: ${btn.textContent}`);
            } catch (err) {
                showToast(err.message);
            }
        });
    });

    el.btnReset.addEventListener('click', async () => {
        try {
            await bridge.reset();
            lastSummaryVersion = -1;
            el.bstSearchOut.textContent = 'Shift+Click any red AVOID mark on floor or use Delete.';
            el.sortOut.textContent = 'Click Sort to run MergeSort on live records.';
            setAlgoStatus(el.sortAlgoStatus, 'Ready: MergeSort', false);
            showToast('All 3 DSA structures, AI drives, and fly state reset');
        } catch (err) {
            showToast(err.message);
        }
    });

    function parseGridCoord(inputEl) {
        const val = Number.parseInt(inputEl.value, 10);
        if (Number.isNaN(val) || val < 0 || val > 31) return null;
        return val;
    }

    el.btnBstSearch.addEventListener('click', async () => {
        const gx = parseGridCoord(el.bstGx);
        const gz = parseGridCoord(el.bstGz);
        if (gx === null || gz === null) {
            el.bstSearchOut.textContent = 'Enter integer coordinates between 0 and 31.';
            return;
        }
        try {
            const res = await bridge.searchBst(gx, gz);
            scene.highlightCell(gx, gz, res.found);
            el.bstSearchOut.textContent = res.found
                ? `HIT key=${res.key} (${gx},${gz}) in ${res.hops} hops, tag=${res.node.zoneTag}, visits=${res.node.visitCount}`
                : `MISS key=${res.key} (${gx},${gz}) after ${res.hops} hops`;
        } catch (err) {
            el.bstSearchOut.textContent = `Error: ${err.message}`;
        }
    });

    el.btnBstDelete.addEventListener('click', async () => {
        const gx = parseGridCoord(el.bstGx);
        const gz = parseGridCoord(el.bstGz);
        if (gx === null || gz === null) {
            el.bstSearchOut.textContent = 'Enter integer coordinates between 0 and 31.';
            return;
        }
        try {
            const res = await bridge.deleteBst(gx, gz);
            el.bstSearchOut.textContent = res.deleted
                ? `DELETED (${gx},${gz}), remaining=${res.remainingNodes}, height=${res.height}`
                : `No node indexed at (${gx},${gz}) to delete`;
        } catch (err) {
            el.bstSearchOut.textContent = `Error: ${err.message}`;
        }
    });

    el.btnRunSort.addEventListener('click', async () => {
        const [target, metric] = el.sortMetric.value.split(':');
        try {
            const res = await bridge.fetchSortedReport(target, metric);
            setAlgoStatus(el.sortAlgoStatus, `Active: MergeSort (${res.comparisons} cmp)`, true);
            el.sortOut.replaceChildren();
            el.sortOut.appendChild(makeRow(`${res.algorithm} (${res.count} items)`, `${res.comparisons} cmp`, true));

            const items = res.items || [];
            if (items.length === 0) {
                const empty = document.createElement('div');
                empty.textContent = 'No records to sort.';
                el.sortOut.appendChild(empty);
                return;
            }
            for (let i = 0; i < Math.min(items.length, 6); i++) {
                const it = items[i];
                if (target === 'telemetry') {
                    el.sortOut.appendChild(makeRow(`T${it.tick} ${it.dsaSource}.${it.operation}`, `P${it.priority}`));
                } else {
                    el.sortOut.appendChild(makeRow(`(${it.gx},${it.gz}) ${it.zoneTag}`, `sal=${it.salience} v=${it.visitCount}`));
                }
            }
        } catch (err) {
            el.sortOut.textContent = `Error: ${err.message}`;
        }
    });

    el.btnExportJson.addEventListener('click', () => {
        if (!latestSnapshot) {
            showToast('No snapshot loaded yet');
            return;
        }
        const stamp = `tick-${latestSnapshot.tick}-epoch-${latestSnapshot.epochId}`;
        triggerDownload(`flymap-research-${stamp}.json`, JSON.stringify(latestSnapshot, null, 2), 'application/json');
        showToast(`Exported JSON (${stamp})`);
    });

    el.btnExportCsv.addEventListener('click', () => {
        if (!latestSnapshot || !latestSnapshot.brainAnalytics) {
            showToast('No analytics loaded yet');
            return;
        }
        const drives = latestSnapshot.aiDrives || { stress: 0, hunger: 0, curiosity: 0 };
        const summaryEscaped = (latestSnapshot.researchSummary || '').replace(/"/g, '""');
        const lines = [
            'section,key,label,value1,value2,value3,notes',
            `summary,live_narrative,"Live Research Summary",tick=${latestSnapshot.tick},epoch=${latestSnapshot.epochId},preset=${latestSnapshot.activePresetId},"${summaryEscaped}"`,
            `ai_drives,stress,"Stress Drive",${drives.stress.toFixed(1)},,,""`,
            `ai_drives,hunger,"Hunger Drive",${drives.hunger.toFixed(1)},,,""`,
            `ai_drives,curiosity,"Curiosity Drive",${drives.curiosity.toFixed(1)},,,"${(drives.decisionReason || '').replace(/"/g, '""')}"`
        ];
        for (const entry of latestSnapshot.researchLog || []) {
            lines.push(`milestone,log,"Research Milestone",,,,\"${entry.replace(/"/g, '""')}\"`);
        }
        lines.push('region,regionId,displayName,activations,percent,exploreCount,investigate_escape_feeding');
        const mat = latestSnapshot.brainAnalytics.actionMatrix || {};
        for (const r of latestSnapshot.brainAnalytics.regions || []) {
            const ex = mat.EXPLORE && mat.EXPLORE.counts ? mat.EXPLORE.counts[r.regionId] || 0 : 0;
            const inv = mat.INVESTIGATE && mat.INVESTIGATE.counts ? mat.INVESTIGATE.counts[r.regionId] || 0 : 0;
            const esc = mat.ESCAPE && mat.ESCAPE.counts ? mat.ESCAPE.counts[r.regionId] || 0 : 0;
            const feed = mat.FEEDING && mat.FEEDING.counts ? mat.FEEDING.counts[r.regionId] || 0 : 0;
            lines.push(`region,${r.regionId},"${r.displayName}",${r.count},${r.percent.toFixed(2)},${ex},"inv=${inv};esc=${esc};feed=${feed}"`);
        }
        const stamp = `tick-${latestSnapshot.tick}-epoch-${latestSnapshot.epochId}`;
        triggerDownload(`flymap-brain-analytics-${stamp}.csv`, lines.join('\n'), 'text/csv');
        showToast(`Exported CSV (${stamp})`);
    });

    return {
        renderSnapshot,
        setConnected,
        getSelectedStimulusType: () => el.stimSelect.value,
        showToast
    };
}
