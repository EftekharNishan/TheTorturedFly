import * as THREE from 'three';
import { OrbitControls } from './vendor/OrbitControls.js';
import { RoomEnvironment } from './vendor/RoomEnvironment.js';
import { createFlyAssembly } from './flyMesh.js';
import { solveTwoBoneInsectLeg } from './flyPhysics.js';

const BUILD_TRIGGER_STRIKES = 3;
const DEFAULT_PROMPT = 'Make a portfolio website introducing yourself';

const POST_BUILD_REACTIONS = [
    { bubble: 'Ouchh!! Why do you keep whipping me?!', terminal: 'SITE ALREADY BUILT - WHY KEEP WHIPPING?' },
    { bubble: 'I already built the site!!', terminal: 'STATUS: ALREADY DEPLOYED! CLICK VIEW SITE!' },
    { bubble: 'What are you looking for? Improvements?!', terminal: 'ERR: NO NEW TASK - SITE IS LIVE!' },
    { bubble: 'Ouchh!! My wings hurt!!', terminal: 'WARNING: PAIN SPIKE - PLEASE STOP!' },
    { bubble: "It's already deployed! Click View Site!", terminal: 'BUILD 100% SHIPPED. CHECK MONITOR!' },
    { bubble: "Stop!! I'm just a fruit fly!!", terminal: 'STATUS: SOBBING IN CLEAN HTML.' }
];

function escapeHtml(str) {
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

/**
 * Selects dynamic editorial copy tailored to keywords in the user's prompt while keeping
 * "Hi, I'm Fruit Fly." as the centerpiece of the static website.
 */
function buildPromptAwareSiteContent(rawPrompt) {
    const clean = (rawPrompt || '').trim() || DEFAULT_PROMPT;
    const lower = clean.toLowerCase();

    if (/\b(resume|cv|job|intern|hire|engineer|developer|software|coder)\b/.test(lower)) {
        return {
            nav: ['Profile', 'Experience', 'Capabilities'],
            intro: 'I am a fast-moving systems engineer and spatial navigator. I specialize in low-latency sensory routing, O(log n) Spatial Binary Search Trees, and rapid zero-dependency web builds.',
            briefLabel: 'Role Focus',
            ledgerTitle: 'Curriculum Overview',
            ledger: [
                ['Species', 'Drosophila & Lucilia digital connectome'],
                ['Core Stack', 'Pure Java, Three.js WebGL, semantic HTML and CSS'],
                ['Navigation', 'O(log n) Spatial BST frontier exploration'],
                ['Response Time', 'Sub-frame Giant Fiber escape preemption'],
                ['Availability', 'Open for sunny tabletop and frontend roles']
            ],
            highlightsTitle: 'Selected Experience',
            highlights: [
                {
                    title: 'Lead Tabletop Navigator, FlyMAP Lab',
                    detail: 'Mapped 32x32 irregular wooden stump contours in real time while balancing hunger, curiosity, and aversive memory.'
                },
                {
                    title: 'Rapid Static Web Builder',
                    detail: 'Delivered crisp, single-file offline web pages with clean typography, high contrast, and zero external bloat.'
                },
                {
                    title: 'Sensory Priority Architect',
                    detail: 'Maintained a custom binary max-heap queue to preempt foraging whenever predators or thermal spikes appear.'
                }
            ],
            caption: 'Studio portrait - Engineering profile'
        };
    }

    if (/\b(blog|journal|article|essay|critic|food|review|write)\b/.test(lower)) {
        return {
            nav: ['Essays', 'Tasting Notes', 'Field Profile'],
            intro: 'I write short field notes on ripe orchard fruit, sunlit tabletops, glass acoustics, and the quiet craft of noticing small details from a 210 Hz vantage point.',
            briefLabel: 'Current Column',
            ledgerTitle: 'Editorial Notes',
            ledger: [
                ['Desk', 'Wooden Stump Corner, East Window'],
                ['Beat', 'Orchard aromas, warm honey, and clean web layouts'],
                ['Optics', 'Ruby faceted compound eyes with wide field of view'],
                ['Cadence', '210 Hz hover while drafting headlines'],
                ['Archive', 'Published offline in single-file HTML']
            ],
            highlightsTitle: 'Recent Dispatches',
            highlights: [
                {
                    title: 'On the Geometry of a Ceramic Fruit Bowl',
                    detail: 'Why pale stoneware rims provide the finest landing traction and clearest scent gradient on any desk.'
                },
                {
                    title: 'Afternoon Light Through Tall Water Glass',
                    detail: 'A visual study of refraction, caustic highlights, and careful perimeter circling without wet wings.'
                },
                {
                    title: 'Wildflower Honey: Aroma Radius Measured',
                    detail: 'Tracking sweet volatile plumes across twelve grid cells using purely local antennal gradients.'
                }
            ],
            caption: 'Studio portrait - Field correspondent'
        };
    }

    if (/\b(shop|store|bakery|cafe|restaurant|menu|product|brand|business|sell)\b/.test(lower)) {
        return {
            nav: ['Menu', 'Craft', 'Visit'],
            intro: 'Welcome to my small independent studio. Every offering is curated with meticulous sensory tasting, calm visual presentation, and fast airborne delivery across the table.',
            briefLabel: 'Featured Commission',
            ledgerTitle: 'House Details',
            ledger: [
                ['Founder', 'Fruit Fly, Chief Taster and Proprietor'],
                ['Signature', 'Wildflower nectar notes and crisp orchard slices'],
                ['Atmosphere', 'Warm walnut wood, clear glass, quiet morning light'],
                ['Turnaround', 'Delivered swiftly at full wing cadence'],
                ['Location', 'Center Stump Counter, Open Daily']
            ],
            highlightsTitle: 'House Selections',
            highlights: [
                {
                    title: 'Amber Wildflower Reserve',
                    detail: 'Small-batch golden honey inspected closely from the jar rim for clarity and aroma.'
                },
                {
                    title: 'Orchard Slice Tasting Plate',
                    detail: 'Hand-selected peach and melon segments served chilled on matte oat-white stoneware.'
                },
                {
                    title: 'Custom Static Web Menus',
                    detail: 'Clean, legible single-page storefronts engineered to load instantaneously offline.'
                }
            ],
            caption: 'Studio portrait - House founder'
        };
    }

    if (/\b(music|band|dj|sound|album|audio|song|track|beat)\b/.test(lower)) {
        return {
            nav: ['Sessions', 'Setup', 'Notes'],
            intro: 'I produce miniature acoustic textures driven by a natural 210 Hz wingbeat oscillator, rhythmic mechanical keystroke percussion, and tabletop room resonance.',
            briefLabel: 'Current Release Brief',
            ledgerTitle: 'Acoustic Specs',
            ledger: [
                ['Fundamental', '210 Hz sustained wing harmonic (G#3 micro-drift)'],
                ['Percussion', 'Six-limb tactile keycap polyrhythms'],
                ['Monitoring', 'Close-field stereo antennal sensing'],
                ['Recording Room', 'Live-edge walnut acoustic table'],
                ['Format', 'Pure offline release sheet']
            ],
            highlightsTitle: 'Recent Sessions',
            highlights: [
                {
                    title: 'Hovering Over Glass (Ambient Study)',
                    detail: 'Soft wing harmonics layered against subtle studio air drift and crystal rim resonances.'
                },
                {
                    title: 'Midnight Keycaps at 240 BPM',
                    detail: 'High-tempo mechanical rhythms recorded live under tight creative deadlines.'
                },
                {
                    title: 'Dawn on the Stump (Unplugged)',
                    detail: 'Calm resting wing micro-twitches and gentle morning silence.'
                }
            ],
            caption: 'Studio portrait - 210 Hz acoustic artist'
        };
    }

    return {
        nav: ['About', 'Profile', 'Highlights'],
        intro: 'I am a miniature digital navigator and static web craftsman from the FlyMAP connectome lab. I pair keen compound vision with rapid keyboard agility to ship crisp, lightweight pages.',
        briefLabel: 'Project Brief',
        ledgerTitle: 'Specimen Profile',
        ledger: [
            ['Identity', 'Fruit Fly (metallic iridescent blowfly rig)'],
            ['Vision', 'Wide-angle ruby faceted compound eyes'],
            ['Flight', '210 Hz figure-eight wingbeat with smooth perching'],
            ['Memory', 'Manual Spatial BST with learned safe and avoid zones'],
            ['Craft', 'Clean, fast-loading offline HTML and CSS']
        ],
        highlightsTitle: 'Selected Highlights',
        highlights: [
            {
                title: 'Real-Time Spatial Navigation',
                detail: 'Explores irregular live-edge tabletops smoothly while routing around tall glassware and jars.'
            },
            {
                title: 'Editorial Web Typography',
                detail: 'Favors calm archival paper tones, readable type hierarchy, and honest structure over visual clutter.'
            },
            {
                title: 'Six-Limb Mechanical Precision',
                detail: 'Switches seamlessly between tabletop perching, delicate grooming, and high-speed desktop coding.'
            }
        ],
        caption: 'Macro studio portrait - 210 Hz flight cadence'
    };
}

/**
 * Generates a refined, Impeccable-grade single-file static HTML/CSS website introducing
 * Fruit Fly with an embedded real 3D studio portrait and zero external dependencies.
 */
function generateFlyStaticWebsiteHtml(rawPrompt, portraitDataUrl) {
    const cleanPrompt = (rawPrompt || '').trim() || DEFAULT_PROMPT;
    const safePrompt = escapeHtml(cleanPrompt);
    const content = buildPromptAwareSiteContent(cleanPrompt);
    const titleSlug = cleanPrompt.length > 48 ? `${cleanPrompt.slice(0, 48)}...` : cleanPrompt;
    const safeTitle = escapeHtml(titleSlug);

    const ledgerRows = content.ledger.map(([k, v]) => `
        <div class="ledger-row">
          <dt>${escapeHtml(k)}</dt>
          <dd>${escapeHtml(v)}</dd>
        </div>`).join('');

    const highlightRows = content.highlights.map((item) => `
        <article class="work-row">
          <h3>${escapeHtml(item.title)}</h3>
          <p>${escapeHtml(item.detail)}</p>
        </article>`).join('');

    const portraitMarkup = portraitDataUrl
        ? `<img src="${portraitDataUrl}" alt="Macro studio portrait of Fruit Fly" />`
        : `<div class="portrait-fallback">Fruit Fly Portrait</div>`;

    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Fruit Fly - ${safeTitle}</title>
<style>
  :root {
    --paper: #f7f4ee;
    --paper-tint: #efe9de;
    --ink: #171614;
    --ink-soft: #544e46;
    --rule: #d8d0c3;
    --accent: #9f2b2b;
  }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  ::selection {
    background: rgba(159, 43, 43, 0.16);
    color: var(--ink);
  }
  html {
    scroll-behavior: smooth;
    scrollbar-color: #c5bcad var(--paper);
  }
  body {
    font-family: "Segoe UI", system-ui, -apple-system, sans-serif;
    background: var(--paper);
    color: var(--ink);
    font-size: 16px;
    line-height: 1.62;
    -webkit-font-smoothing: antialiased;
  }
  a {
    color: var(--ink);
    text-decoration-color: var(--rule);
    text-underline-offset: 4px;
    transition: color 0.18s ease, text-decoration-color 0.18s ease;
  }
  a:hover {
    color: var(--accent);
    text-decoration-color: var(--accent);
  }
  a:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 3px;
  }
  .page {
    max-width: 920px;
    margin: 0 auto;
    padding: 0 28px 64px;
  }
  .masthead {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 20px;
    padding: 24px 0 18px;
    border-bottom: 1px solid var(--rule);
  }
  .wordmark {
    font-family: Georgia, "Iowan Old Style", "Times New Roman", serif;
    font-size: 20px;
    font-weight: 700;
    letter-spacing: -0.01em;
    text-decoration: none;
  }
  .nav {
    display: flex;
    gap: 22px;
    font-size: 14px;
    color: var(--ink-soft);
  }
  .nav a {
    text-decoration: none;
    color: var(--ink-soft);
  }
  .nav a:hover { color: var(--accent); }

  .hero {
    display: grid;
    grid-template-columns: minmax(0, 1.15fr) minmax(260px, 0.85fr);
    gap: 44px;
    align-items: center;
    padding: 52px 0 46px;
    border-bottom: 1px solid var(--rule);
  }
  .hero h1 {
    font-family: Georgia, "Iowan Old Style", "Times New Roman", serif;
    font-size: clamp(36px, 5vw, 52px);
    font-weight: 400;
    line-height: 1.08;
    letter-spacing: -0.025em;
    margin-bottom: 20px;
    color: var(--ink);
  }
  .hero-lead {
    font-size: 16.5px;
    color: var(--ink-soft);
    max-width: 52ch;
    margin-bottom: 24px;
  }
  .brief {
    padding: 14px 16px;
    background: var(--paper-tint);
    border: 1px solid var(--rule);
    border-radius: 6px;
    font-size: 14px;
    color: var(--ink);
  }
  .brief-label {
    font-weight: 700;
    color: var(--accent);
    margin-right: 6px;
  }

  .portrait-figure {
    margin: 0;
  }
  .portrait-frame {
    background: var(--paper-tint);
    border: 1px solid var(--rule);
    border-radius: 8px;
    overflow: hidden;
    aspect-ratio: 4 / 3;
    box-shadow: 0 12px 28px rgba(23, 22, 20, 0.08);
  }
  .portrait-frame img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }
  .portrait-fallback {
    width: 100%;
    height: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
    font-family: Georgia, serif;
    color: var(--ink-soft);
  }
  .portrait-caption {
    margin-top: 10px;
    font-size: 12.5px;
    color: var(--ink-soft);
    font-variant-numeric: tabular-nums;
  }

  .section {
    padding: 40px 0;
    border-bottom: 1px solid var(--rule);
  }
  .section-head {
    display: grid;
    grid-template-columns: 220px minmax(0, 1fr);
    gap: 32px;
    align-items: start;
  }
  .section h2 {
    font-family: Georgia, "Iowan Old Style", "Times New Roman", serif;
    font-size: 22px;
    font-weight: 400;
    letter-spacing: -0.015em;
    color: var(--ink);
  }

  .ledger {
    display: grid;
  }
  .ledger-row {
    display: grid;
    grid-template-columns: 148px minmax(0, 1fr);
    gap: 16px;
    padding: 12px 0;
    border-top: 1px solid var(--rule);
    font-size: 14.5px;
  }
  .ledger-row:first-child {
    border-top: 0;
    padding-top: 2px;
  }
  .ledger-row dt {
    color: var(--ink-soft);
    font-weight: 600;
  }
  .ledger-row dd {
    color: var(--ink);
    font-variant-numeric: tabular-nums;
  }

  .work-list {
    display: grid;
  }
  .work-row {
    padding: 16px 0;
    border-top: 1px solid var(--rule);
  }
  .work-row:first-child {
    border-top: 0;
    padding-top: 2px;
  }
  .work-row h3 {
    font-size: 16px;
    font-weight: 600;
    color: var(--ink);
    margin-bottom: 5px;
  }
  .work-row p {
    font-size: 14.5px;
    color: var(--ink-soft);
    max-width: 62ch;
  }

  .footer {
    display: flex;
    justify-content: space-between;
    align-items: center;
    flex-wrap: wrap;
    gap: 12px;
    padding-top: 24px;
    font-size: 13px;
    color: var(--ink-soft);
  }

  @media (max-width: 720px) {
    .hero,
    .section-head,
    .ledger-row {
      grid-template-columns: 1fr;
      gap: 20px;
    }
    .hero { padding: 34px 0 32px; }
  }
</style>
</head>
<body>
  <div class="page">
    <header class="masthead">
      <a class="wordmark" href="#about">Fruit Fly</a>
      <nav class="nav" aria-label="Primary">
        <a href="#about">${escapeHtml(content.nav[0])}</a>
        <a href="#profile">${escapeHtml(content.nav[1])}</a>
        <a href="#highlights">${escapeHtml(content.nav[2])}</a>
      </nav>
    </header>

    <main>
      <section id="about" class="hero">
        <div>
          <h1>Hi, I'm Fruit Fly.</h1>
          <p class="hero-lead">${escapeHtml(content.intro)}</p>
          <div class="brief">
            <span class="brief-label">${escapeHtml(content.briefLabel)}:</span>${safePrompt}
          </div>
        </div>
        <figure class="portrait-figure">
          <div class="portrait-frame">
            ${portraitMarkup}
          </div>
          <figcaption class="portrait-caption">${escapeHtml(content.caption)}</figcaption>
        </figure>
      </section>

      <section id="profile" class="section">
        <div class="section-head">
          <h2>${escapeHtml(content.ledgerTitle)}</h2>
          <dl class="ledger">
            ${ledgerRows}
          </dl>
        </div>
      </section>

      <section id="highlights" class="section">
        <div class="section-head">
          <h2>${escapeHtml(content.highlightsTitle)}</h2>
          <div class="work-list">
            ${highlightRows}
          </div>
        </div>
      </section>
    </main>

    <footer class="footer">
      <span>Fruit Fly - Personal Static Edition</span>
      <span>Self-contained offline HTML</span>
    </footer>
  </div>
</body>
</html>`;
}

/**
 * Renders a crisp 640x480 studio macro portrait of the actual 3D FlyMAP Green Bottle Fly
 * onto a warm parchment backdrop using an offscreen WebGLRenderTarget (0 extra contexts, 0 KB on disk).
 */
function captureFlyPortraitDataUrl(renderer, envTexture) {
    const W = 480;
    const H = 360;
    const tmpDisposables = [];
    const track = (x) => { tmpDisposables.push(x); return x; };

    try {
        const pScene = new THREE.Scene();
        pScene.background = new THREE.Color(0xefe9de);
        if (envTexture) {
            pScene.environment = envTexture;
            pScene.environmentIntensity = 0.65;
        }

        const pCam = new THREE.PerspectiveCamera(30, W / H, 0.1, 20);
        pCam.position.set(1.42, 0.86, 1.56);
        pCam.lookAt(0.02, 0.18, 0.02);

        const hemi = new THREE.HemisphereLight(0xfff9f0, 0x8f8272, 0.95);
        pScene.add(hemi);

        const key = new THREE.DirectionalLight(0xfff5e6, 2.2);
        key.position.set(2.4, 3.2, 2.2);
        pScene.add(key);

        const rim = new THREE.DirectionalLight(0xdbeafe, 1.05);
        rim.position.set(-2.2, 1.6, -1.8);
        pScene.add(rim);

        // Subtle warm paper tabletop contact shadow under the posed portrait fly
        const shadowCanvas = document.createElement('canvas');
        shadowCanvas.width = 128;
        shadowCanvas.height = 128;
        const sctx = shadowCanvas.getContext('2d');
        const sg = sctx.createRadialGradient(64, 64, 10, 64, 64, 58);
        sg.addColorStop(0.0, 'rgba(35, 28, 22, 0.28)');
        sg.addColorStop(0.6, 'rgba(35, 28, 22, 0.10)');
        sg.addColorStop(1.0, 'rgba(35, 28, 22, 0.0)');
        sctx.fillStyle = sg;
        sctx.fillRect(0, 0, 128, 128);
        const shadowTex = track(new THREE.CanvasTexture(shadowCanvas));
        const shadowPlane = new THREE.Mesh(
            track(new THREE.PlaneGeometry(1.5, 1.7)),
            track(new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }))
        );
        shadowPlane.rotation.x = -Math.PI / 2;
        shadowPlane.position.set(0, -0.02, 0);
        pScene.add(shadowPlane);

        const fly = createFlyAssembly(tmpDisposables);
        fly.bodyPivot.scale.setScalar(1.48);
        fly.bodyPivot.position.set(0, 0.31, 0);
        fly.bodyPivot.rotation.set(-0.08, 0.25, 0);
        fly.headJoint.rotation.set(0.06, 0.24, 0);
        fly.abdomenJoint.rotation.set(-0.06, 0, 0);
        fly.leftWingPivot.rotation.set(0.10, -0.44, -0.18);
        fly.rightWingPivot.rotation.set(0.10, 0.44, 0.18);
        if (fly.leftWingBlur) fly.leftWingBlur.visible = false;
        if (fly.rightWingBlur) fly.rightWingBlur.visible = false;
        for (let i = 0; i < fly.legs.length; i++) {
            const leg = fly.legs[i];
            solveTwoBoneInsectLeg(leg, leg.standTarget[0], -0.22, leg.standTarget[2]);
        }
        pScene.add(fly.bodyPivot);

        const rt = new THREE.WebGLRenderTarget(W, H, {
            minFilter: THREE.LinearFilter,
            magFilter: THREE.LinearFilter,
            format: THREE.RGBAFormat
        });
        const prevTarget = renderer.getRenderTarget();
        const prevExposure = renderer.toneMappingExposure;

        renderer.toneMappingExposure = 1.05;
        renderer.setRenderTarget(rt);
        renderer.render(pScene, pCam);

        const pixels = new Uint8Array(W * H * 4);
        renderer.readRenderTargetPixels(rt, 0, 0, W, H, pixels);

        renderer.setRenderTarget(prevTarget);
        renderer.toneMappingExposure = prevExposure;
        rt.dispose();

        // Flip Y from WebGL bottom-up into 2D canvas top-down
        const outCanvas = document.createElement('canvas');
        outCanvas.width = W;
        outCanvas.height = H;
        const octx = outCanvas.getContext('2d');
        const imgData = octx.createImageData(W, H);
        const rowBytes = W * 4;
        for (let y = 0; y < H; y++) {
            const srcOff = (H - 1 - y) * rowBytes;
            const dstOff = y * rowBytes;
            imgData.data.set(pixels.subarray(srcOff, srcOff + rowBytes), dstOff);
        }
        octx.putImageData(imgData, 0, 0);
        return outCanvas.toDataURL('image/png');
    } catch (_) {
        return '';
    } finally {
        for (let i = 0; i < tmpDisposables.length; i++) {
            if (tmpDisposables[i] && typeof tmpDisposables[i].dispose === 'function') {
                tmpDisposables[i].dispose();
            }
        }
    }
}

/**
 * Shared procedural WebAudio synthesizer for whip-crack, startled buzz, and live mechanical
 * keyboard keystroke clacks (zero external audio files, zero AudioContext leaks, mute-safe).
 */
function createTortureAudioEngine() {
    let audioCtx = null;
    let clackBuffer = null;
    let whipBuffer = null;
    let muted = false;

    function buildNoiseBuffers(ctx) {
        if (!clackBuffer) {
            const cLen = Math.floor(ctx.sampleRate * 0.022);
            clackBuffer = ctx.createBuffer(1, cLen, ctx.sampleRate);
            const cData = clackBuffer.getChannelData(0);
            for (let i = 0; i < cLen; i++) {
                const t = i / cLen;
                cData[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 4.5);
            }
        }
        if (!whipBuffer) {
            const wLen = Math.floor(ctx.sampleRate * 0.16);
            whipBuffer = ctx.createBuffer(1, wLen, ctx.sampleRate);
            const wData = whipBuffer.getChannelData(0);
            for (let i = 0; i < wLen; i++) {
                const t = i / wLen;
                const env = t < 0.12 ? (t / 0.12) : Math.pow(1 - t, 3.6);
                wData[i] = (Math.random() * 2 - 1) * env;
            }
        }
    }

    function ensureContext() {
        if (muted) return null;
        try {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (!AudioCtx) return null;
            if (!audioCtx) {
                audioCtx = new AudioCtx();
                buildNoiseBuffers(audioCtx);
            }
            if (audioCtx.state === 'suspended') {
                audioCtx.resume().catch(() => { });
            }
            return audioCtx;
        } catch (_) {
            return null;
        }
    }

    function playKeyClack(speedMult = 1.0) {
        const ctx = ensureContext();
        if (!ctx || ctx.state !== 'running' || !clackBuffer) return;
        try {
            const now = ctx.currentTime;
            const src = ctx.createBufferSource();
            src.buffer = clackBuffer;

            const bp = ctx.createBiquadFilter();
            bp.type = 'bandpass';
            bp.frequency.setValueAtTime(1650 + Math.random() * 650 + speedMult * 90, now);
            bp.Q.value = 2.8;

            const gain = ctx.createGain();
            gain.gain.setValueAtTime(0.036, now);
            gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.022);

            src.connect(bp);
            bp.connect(gain);
            gain.connect(ctx.destination);
            src.start(now);
            src.stop(now + 0.022);
        } catch (_) {
            // Ignore audio scheduling errors
        }
    }

    function playWhipCrack(postBuild = false) {
        const ctx = ensureContext();
        if (!ctx || !whipBuffer) return;
        try {
            const now = ctx.currentTime;
            const dur = 0.16;
            const noise = ctx.createBufferSource();
            noise.buffer = whipBuffer;

            const filter = ctx.createBiquadFilter();
            filter.type = 'bandpass';
            filter.frequency.setValueAtTime(2400, now);
            filter.frequency.exponentialRampToValueAtTime(680, now + dur);
            filter.Q.value = 1.4;

            const gain = ctx.createGain();
            gain.gain.setValueAtTime(0.26, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

            noise.connect(filter);
            filter.connect(gain);
            gain.connect(ctx.destination);
            noise.start(now);
            noise.stop(now + dur);

            const osc = ctx.createOscillator();
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(postBuild ? 340 : 275, now + 0.05);
            osc.frequency.exponentialRampToValueAtTime(postBuild ? 235 : 195, now + 0.25);
            const oscGain = ctx.createGain();
            oscGain.gain.setValueAtTime(0.0001, now + 0.04);
            oscGain.gain.linearRampToValueAtTime(0.052, now + 0.07);
            oscGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
            osc.connect(oscGain);
            oscGain.connect(ctx.destination);
            osc.start(now + 0.04);
            osc.stop(now + 0.27);
        } catch (_) {
            // Ignore WebAudio restrictions cleanly
        }
    }

    function setMuted(val) {
        muted = Boolean(val);
    }

    function isMuted() {
        return muted;
    }

    function dispose() {
        clackBuffer = null;
        whipBuffer = null;
        if (audioCtx) {
            audioCtx.close().catch(() => { });
            audioCtx = null;
        }
    }

    return { playKeyClack, playWhipCrack, setMuted, isMuted, dispose };
}

/**
 * Generates procedural concrete cell wall/floor albedo texture (0 KB on disk).
 */
function createConcreteCellTextures(disposables) {
    const track = (x) => { disposables.push(x); return x; };
    const W = 256;
    const H = 256;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d');

    ctx.fillStyle = '#242024';
    ctx.fillRect(0, 0, W, H);

    let seed = 13371;
    const rand = () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
    };

    for (let i = 0; i < 900; i++) {
        const x = rand() * W;
        const y = rand() * H;
        const r = 1 + rand() * 3.5;
        const v = Math.floor(24 + rand() * 26);
        ctx.fillStyle = `rgba(${v + 4}, ${v}, ${v + 2}, 0.35)`;
        ctx.fillRect(x, y, r, r);
    }

    ctx.strokeStyle = 'rgba(10, 7, 10, 0.55)';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, W - 2, H - 2);
    ctx.beginPath();
    ctx.moveTo(0, H / 2);
    ctx.lineTo(W, H / 2);
    ctx.moveTo(W / 2, 0);
    ctx.lineTo(W / 2, H);
    ctx.stroke();

    const tex = track(new THREE.CanvasTexture(c));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(4, 4);
    return tex;
}

/**
 * Generates dark warm-walnut desk surface texture matching a modern minimalist office desk.
 */
function createDeskWoodTexture(disposables) {
    const track = (x) => { disposables.push(x); return x; };
    const W = 512;
    const H = 256;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d');

    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0.0, '#4f382a');
    grad.addColorStop(0.5, '#5b4130');
    grad.addColorStop(1.0, '#473225');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    for (let y = 0; y < H; y += 2) {
        const wave = Math.sin(y * 0.16) * 0.5 + Math.cos(y * 0.047) * 0.5;
        const alpha = 0.05 + Math.abs(wave) * 0.08;
        ctx.fillStyle = wave > 0 ? `rgba(116, 84, 58, ${alpha})` : `rgba(28, 17, 11, ${alpha})`;
        ctx.fillRect(0, y, W, 2);
    }

    const tex = track(new THREE.CanvasTexture(c));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    return tex;
}

/**
 * Generates a braided dark-leather diamond weave texture for the 3D whip cord.
 */
function createBraidedLeatherTexture(disposables) {
    const track = (x) => { disposables.push(x); return x; };
    const W = 128;
    const H = 128;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d');

    ctx.fillStyle = '#3b2421';
    ctx.fillRect(0, 0, W, H);

    ctx.lineWidth = 6;
    for (let i = -H; i < W + H; i += 18) {
        ctx.strokeStyle = '#573631';
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i + H, H);
        ctx.stroke();

        ctx.strokeStyle = '#251513';
        ctx.beginPath();
        ctx.moveTo(i + 7, 0);
        ctx.lineTo(i + 7 + H, H);
        ctx.stroke();

        ctx.strokeStyle = '#4e2f2b';
        ctx.beginPath();
        ctx.moveTo(i, H);
        ctx.lineTo(i + H, 0);
        ctx.stroke();
    }

    const tex = track(new THREE.CanvasTexture(c));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(16, 2);
    return tex;
}

/**
 * Generates a dynamic speech bubble sprite above the fly for pain & post-build reactions.
 */
function createReactionSprite(disposables) {
    const track = (x) => { disposables.push(x); return x; };
    const canvas = document.createElement('canvas');
    canvas.width = 480;
    canvas.height = 104;
    const ctx = canvas.getContext('2d');
    const tex = track(new THREE.CanvasTexture(canvas));
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = track(new THREE.SpriteMaterial({
        map: tex,
        transparent: true,
        opacity: 0,
        depthTest: false
    }));
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(1.88, 0.41, 1);
    sprite.visible = false;

    function setMessage(text, accentColor = '#fb7185') {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = 'rgba(18, 9, 13, 0.94)';
        ctx.strokeStyle = accentColor;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.roundRect(10, 14, 460, 74, 16);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#fff1f2';
        const fontSize = text.length > 30 ? 21 : (text.length > 22 ? 23 : 28);
        ctx.font = `700 ${fontSize}px "Segoe UI", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, 240, 52, 434);
        tex.needsUpdate = true;
    }

    return { sprite, mat, setMessage };
}

/**
 * Animated 3D glossy sweat droplets flying off the fly's head when typing above 2.8x speed.
 */
function createSweatDropSystem(scene, disposables) {
    const track = (x) => { disposables.push(x); return x; };
    const DROP_COUNT = 8;
    const dropGeo = track(new THREE.SphereGeometry(0.022, 10, 8));
    dropGeo.scale(0.82, 1.38, 0.82);
    const dropMat = track(new THREE.MeshStandardMaterial({
        color: 0xd8f3ff,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.24,
        roughness: 0.08,
        metalness: 0.12,
        transparent: true,
        opacity: 0.86
    }));

    const drops = [];
    for (let i = 0; i < DROP_COUNT; i++) {
        const mesh = new THREE.Mesh(dropGeo, dropMat);
        mesh.visible = false;
        scene.add(mesh);
        drops.push({
            mesh,
            active: false,
            life: 0,
            maxLife: 0.55,
            vx: 0,
            vy: 0,
            vz: 0
        });
    }

    let spawnAccum = 0;

    function spawnOne(originX, originY, originZ) {
        const slot = drops.find((d) => !d.active);
        if (!slot) return;
        slot.active = true;
        slot.life = 0;
        slot.maxLife = 0.45 + Math.random() * 0.22;
        const side = Math.random() > 0.5 ? 1 : -1;
        slot.mesh.position.set(
            originX + (Math.random() - 0.5) * 0.16,
            originY + Math.random() * 0.10,
            originZ + side * (0.14 + Math.random() * 0.08)
        );
        slot.vx = -0.35 + (Math.random() - 0.5) * 0.55;
        slot.vy = 0.85 + Math.random() * 0.65;
        slot.vz = side * (0.55 + Math.random() * 0.55);
        slot.mesh.visible = true;
        slot.mesh.scale.setScalar(1);
    }

    function update(dt, activeSweating, originX, originY, originZ, rateMult) {
        if (activeSweating) {
            spawnAccum += dt * (4.5 * rateMult);
            if (spawnAccum >= 1) {
                spawnAccum = 0;
                spawnOne(originX, originY, originZ);
            }
        }
        for (let i = 0; i < drops.length; i++) {
            const d = drops[i];
            if (!d.active) continue;
            d.life += dt;
            if (d.life >= d.maxLife) {
                d.active = false;
                d.mesh.visible = false;
                continue;
            }
            d.vy -= 4.8 * dt;
            d.mesh.position.x += d.vx * dt;
            d.mesh.position.y += d.vy * dt;
            d.mesh.position.z += d.vz * dt;
            const remain = 1 - d.life / d.maxLife;
            d.mesh.scale.setScalar(0.45 + remain * 0.75);
        }
    }

    function reset() {
        spawnAccum = 0;
        for (let i = 0; i < drops.length; i++) {
            drops[i].active = false;
            drops[i].mesh.visible = false;
        }
    }

    return { update, reset };
}

/**
 * Live 640x400 IDE screen renderer mounted on the 3D desk monitor (shows speed & progress, never whip count).
 */
function createMonitorScreenController(disposables) {
    const track = (x) => { disposables.push(x); return x; };
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 400;
    const ctx = canvas.getContext('2d');
    const texture = track(new THREE.CanvasTexture(canvas));
    texture.colorSpace = THREE.SRGBColorSpace;

    const codeLines = [
        '<!DOCTYPE html>',
        '<html lang="en">',
        '<head><title>Fruit Fly - Static Edition</title></head>',
        '<body>',
        '  <header class="masthead">',
        '    <a class="wordmark">Fruit Fly</a>',
        '  </header>',
        '  <section class="hero">',
        '    <h1>Hi, I\'m Fruit Fly.</h1>',
        '    <p>Spatial navigator & static web craftsman.</p>',
        '    <figure><img src="portrait.png" alt="Fruit Fly" /></figure>',
        '  </section>',
        '  <section class="profile">',
        '    <dt>Flight</dt><dd>210 Hz wing cadence</dd>',
        '  </section>',
        '</body></html>'
    ];

    let charProgress = 42;
    let flashTimer = 0;
    let statusBanner = 'TYPING PACE: 1.0x';
    let lastDrawAccum = 1;
    let settledRedrawn = false;

    function triggerBanner(text) {
        flashTimer = 1.15;
        statusBanner = text;
        settledRedrawn = false;
        lastDrawAccum = 1;
    }

    function reset() {
        charProgress = 32;
        flashTimer = 0;
        statusBanner = 'TYPING PACE: 1.0x';
        settledRedrawn = false;
        lastDrawAccum = 1;
    }

    function update(dt, promptText, buildRatio, speedMult, siteReady) {
        const hadFlash = flashTimer > 0;
        if (flashTimer > 0) flashTimer = Math.max(0, flashTimer - dt);
        if (hadFlash && flashTimer === 0) settledRedrawn = false;

        const totalChars = codeLines.reduce((acc, s) => acc + s.length, 0);
        const minProgress = Math.min(totalChars, Math.floor(buildRatio * totalChars));
        if (siteReady) {
            charProgress = totalChars;
            if (flashTimer <= 0 && settledRedrawn) return;
        } else {
            settledRedrawn = false;
            charProgress = Math.max(charProgress + dt * 16 * speedMult, minProgress);
            const cap = Math.min(totalChars - 12, Math.floor((buildRatio + 0.28) * totalChars));
            if (charProgress > cap) {
                charProgress = Math.max(minProgress + 16, cap - 30);
            }
        }

        lastDrawAccum += dt;
        if (lastDrawAccum < 0.11) return;
        lastDrawAccum = 0;
        if (siteReady && flashTimer <= 0) settledRedrawn = true;

        ctx.fillStyle = '#0d1117';
        ctx.fillRect(0, 0, 640, 400);

        // Top IDE bar
        ctx.fillStyle = '#161b22';
        ctx.fillRect(0, 0, 640, 38);
        ctx.fillStyle = '#ef4444';
        ctx.beginPath(); ctx.arc(18, 19, 5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath(); ctx.arc(36, 19, 5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#22c55e';
        ctx.beginPath(); ctx.arc(54, 19, 5, 0, Math.PI * 2); ctx.fill();

        ctx.fillStyle = '#cbd5e1';
        ctx.font = '600 14px "Cascadia Code", Consolas, monospace';
        ctx.fillText('FlyCode Studio - index.html', 76, 24);

        const pct = siteReady ? 100 : Math.min(94, Math.round(buildRatio * 82 + 12));
        ctx.fillStyle = siteReady ? '#34d399' : '#fb7185';
        ctx.font = '700 13px "Cascadia Code", Consolas, monospace';
        ctx.fillText(`${pct}%`, 588, 24);

        // Task brief bar
        const trimmedPrompt = (promptText || '').trim() || DEFAULT_PROMPT;
        const shortPrompt = trimmedPrompt.length > 52 ? `${trimmedPrompt.slice(0, 52)}...` : trimmedPrompt;
        ctx.fillStyle = 'rgba(185, 28, 28, 0.20)';
        ctx.fillRect(14, 46, 612, 30);
        ctx.strokeStyle = 'rgba(248, 113, 113, 0.42)';
        ctx.lineWidth = 1;
        ctx.strokeRect(14, 46, 612, 30);
        ctx.fillStyle = '#fecaca';
        ctx.font = '600 13px "Segoe UI", sans-serif';
        ctx.fillText(`TASK: ${shortPrompt}`, 24, 65);

        // Code pane
        ctx.fillStyle = '#090d12';
        ctx.fillRect(14, 84, 612, 248);

        ctx.font = '13px "Cascadia Code", Consolas, monospace';
        let remaining = Math.floor(charProgress);
        for (let i = 0; i < codeLines.length; i++) {
            const y = 104 + i * 14.8;
            ctx.fillStyle = '#475569';
            ctx.fillText(String(i + 1).padStart(2, ' '), 22, y);

            if (remaining <= 0) continue;
            const slice = codeLines[i].slice(0, remaining);
            remaining -= codeLines[i].length;

            if (slice.trim().startsWith('<')) ctx.fillStyle = '#38bdf8';
            else if (slice.includes('Fruit Fly')) ctx.fillStyle = '#34d399';
            else ctx.fillStyle = '#e2e8f0';
            ctx.fillText(slice, 52, y);

            if (remaining <= 0 && !siteReady && Math.floor(performance.now() / 220) % 2 === 0) {
                const w = ctx.measureText(slice).width;
                ctx.fillStyle = '#f87171';
                ctx.fillRect(54 + w, y - 11, 8, 13);
            }
        }

        // Bottom terminal bar (speed + interactive click hint when built; zero whip counts)
        ctx.fillStyle = flashTimer > 0 ? 'rgba(220, 38, 38, 0.34)' : '#141a24';
        ctx.fillRect(14, 340, 612, 46);
        ctx.strokeStyle = siteReady ? '#34d399' : '#334155';
        ctx.strokeRect(14, 340, 612, 46);

        ctx.fillStyle = siteReady && flashTimer <= 0 ? '#34d399' : (flashTimer > 0 ? '#fecaca' : '#94a3b8');
        ctx.font = '700 13px "Cascadia Code", Consolas, monospace';
        const liveStatus = flashTimer > 0
            ? statusBanner
            : (siteReady ? 'SITE READY - CLICK MONITOR TO PREVIEW' : `TYPING PACE ${speedMult.toFixed(1)}x | COMPILING`);
        ctx.fillText(liveStatus, 26, 360);

        ctx.fillStyle = '#1e293b';
        ctx.fillRect(26, 369, 588, 8);
        ctx.fillStyle = siteReady ? '#34d399' : '#ef4444';
        ctx.fillRect(26, 369, Math.round(588 * (pct / 100)), 8);

        texture.needsUpdate = true;
    }

    return { texture, update, triggerBanner, reset };
}

/**
 * Builds the Modern Office Desk (NO office chair) + 3D Monitor (clickable), Mechanical Keyboard, Mouse, and Tiny Fly Stool.
 */
function buildDeskAndWorkstation(scene, monitorTex, disposables) {
    const track = (x) => { disposables.push(x); return x; };
    const group = new THREE.Group();
    group.name = 'TortureWorkstation';

    const woodTex = createDeskWoodTexture(disposables);
    const deskWoodMat = track(new THREE.MeshStandardMaterial({
        map: woodTex,
        roughness: 0.46,
        metalness: 0.06
    }));
    const frameMetalMat = track(new THREE.MeshStandardMaterial({
        color: 0x1b1f27,
        roughness: 0.36,
        metalness: 0.72
    }));
    const brushedAluMat = track(new THREE.MeshStandardMaterial({
        color: 0x8f98a8,
        roughness: 0.30,
        metalness: 0.78
    }));
    const deskMatMaterial = track(new THREE.MeshStandardMaterial({
        color: 0x161920,
        roughness: 0.90,
        metalness: 0.04
    }));
    const monitorShellMat = track(new THREE.MeshStandardMaterial({
        color: 0x1c212b,
        roughness: 0.42,
        metalness: 0.38
    }));
    const screenMat = track(new THREE.MeshStandardMaterial({
        map: monitorTex,
        emissiveMap: monitorTex,
        emissive: 0xffffff,
        emissiveIntensity: 0.88,
        roughness: 0.78,
        metalness: 0.0
    }));

    // 1. Modern Minimalist Office Desk (NO chair)
    const topMesh = new THREE.Mesh(track(new THREE.BoxGeometry(1.52, 0.08, 2.74)), deskWoodMat);
    topMesh.position.set(0.42, 1.42, 0.0);
    topMesh.castShadow = true;
    topMesh.receiveShadow = true;
    group.add(topMesh);

    const railMesh = new THREE.Mesh(track(new THREE.BoxGeometry(1.32, 0.06, 2.52)), frameMetalMat);
    railMesh.position.set(0.42, 1.35, 0.0);
    group.add(railMesh);

    const legPostGeo = track(new THREE.BoxGeometry(0.07, 1.38, 0.07));
    const legFootGeo = track(new THREE.BoxGeometry(1.36, 0.055, 0.075));
    for (const sideZ of [-1.22, 1.22]) {
        const frontPost = new THREE.Mesh(legPostGeo, frameMetalMat);
        frontPost.position.set(-0.22, 0.69, sideZ);
        frontPost.castShadow = true;
        group.add(frontPost);

        const rearPost = new THREE.Mesh(legPostGeo, frameMetalMat);
        rearPost.position.set(1.06, 0.69, sideZ);
        rearPost.castShadow = true;
        group.add(rearPost);

        const bottomSkid = new THREE.Mesh(legFootGeo, frameMetalMat);
        bottomSkid.position.set(0.42, 0.028, sideZ);
        bottomSkid.castShadow = true;
        bottomSkid.receiveShadow = true;
        group.add(bottomSkid);
    }

    const crossbar = new THREE.Mesh(track(new THREE.BoxGeometry(0.05, 0.06, 2.46)), frameMetalMat);
    crossbar.position.set(1.04, 0.44, 0.0);
    group.add(crossbar);

    const modestyPanel = new THREE.Mesh(track(new THREE.BoxGeometry(0.04, 0.44, 2.38)), frameMetalMat);
    modestyPanel.position.set(1.04, 1.12, 0.0);
    modestyPanel.castShadow = true;
    group.add(modestyPanel);

    const grommet = new THREE.Mesh(track(new THREE.CylinderGeometry(0.055, 0.055, 0.014, 18)), frameMetalMat);
    grommet.position.set(0.96, 1.464, -0.88);
    group.add(grommet);

    const deskMat = new THREE.Mesh(track(new THREE.BoxGeometry(0.76, 0.008, 1.62)), deskMatMaterial);
    deskMat.position.set(0.04, 1.464, 0.14);
    deskMat.receiveShadow = true;
    group.add(deskMat);

    // 2. 3D Widescreen Monitor (interactive click target when site is built)
    const monitorGroup = new THREE.Group();
    monitorGroup.position.set(0.74, 1.462, -0.02);
    monitorGroup.rotation.y = -Math.PI / 2 + 0.18;

    const standBase = new THREE.Mesh(track(new THREE.BoxGeometry(0.46, 0.022, 0.34)), brushedAluMat);
    standBase.position.set(0, 0.011, 0);
    standBase.castShadow = true;
    standBase.receiveShadow = true;
    monitorGroup.add(standBase);

    const standNeck = new THREE.Mesh(track(new THREE.BoxGeometry(0.11, 0.42, 0.04)), brushedAluMat);
    standNeck.position.set(0, 0.22, -0.09);
    standNeck.rotation.x = 0.10;
    standNeck.castShadow = true;
    monitorGroup.add(standNeck);

    const panelGroup = new THREE.Group();
    panelGroup.position.set(0, 0.62, -0.04);
    panelGroup.rotation.x = -0.05;

    const bezel = new THREE.Mesh(track(new THREE.BoxGeometry(1.52, 0.94, 0.055)), monitorShellMat);
    bezel.castShadow = true;
    bezel.receiveShadow = true;
    panelGroup.add(bezel);

    const screenPlane = new THREE.Mesh(track(new THREE.PlaneGeometry(1.42, 0.86)), screenMat);
    screenPlane.position.set(0, 0.01, 0.030);
    panelGroup.add(screenPlane);

    const powerLed = new THREE.Mesh(
        track(new THREE.SphereGeometry(0.01, 8, 6)),
        track(new THREE.MeshBasicMaterial({ color: 0x34d399 }))
    );
    powerLed.position.set(0.64, -0.44, 0.03);
    panelGroup.add(powerLed);

    monitorGroup.add(panelGroup);
    group.add(monitorGroup);

    // 3. 3D Mechanical Keyboard with 48 instanced tactile keycaps
    const kbGroup = new THREE.Group();
    kbGroup.position.set(-0.04, 1.474, -0.04);
    kbGroup.rotation.y = Math.PI / 2;

    const kbDeck = new THREE.Mesh(track(new THREE.BoxGeometry(0.88, 0.036, 0.33)), monitorShellMat);
    kbDeck.position.set(0, 0.018, 0);
    kbDeck.rotation.x = -0.07;
    kbDeck.castShadow = true;
    kbDeck.receiveShadow = true;
    kbGroup.add(kbDeck);

    const kbGlowMat = track(new THREE.MeshBasicMaterial({ color: 0xef4444 }));
    const kbGlowStrip = new THREE.Mesh(track(new THREE.BoxGeometry(0.84, 0.008, 0.012)), kbGlowMat);
    kbGlowStrip.position.set(0, 0.010, -0.165);
    kbGroup.add(kbGlowStrip);

    const keycapGeo = track(new THREE.BoxGeometry(0.052, 0.022, 0.052));
    const keycapMat = track(new THREE.MeshStandardMaterial({
        color: 0x2c3340,
        roughness: 0.45,
        metalness: 0.14
    }));
    const cols = 12;
    const rows = 4;
    const keyCount = cols * rows;
    const keycaps = new THREE.InstancedMesh(keycapGeo, keycapMat, keyCount);
    const keyBasePos = [];
    const dummy = new THREE.Object3D();
    let idx = 0;
    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
            const kx = -0.375 + c * 0.068;
            const kz = -0.10 + r * 0.068;
            const ky = 0.042 + (rows - 1 - r) * 0.004;
            keyBasePos.push({ x: kx, y: ky, z: kz });
            dummy.position.set(kx, ky, kz);
            dummy.rotation.set(-0.07, 0, 0);
            dummy.scale.set(1, 1, 1);
            dummy.updateMatrix();
            keycaps.setMatrixAt(idx++, dummy.matrix);
        }
    }
    keycaps.instanceMatrix.needsUpdate = true;
    kbGroup.add(keycaps);
    group.add(kbGroup);

    // 4. 3D Ergonomic Mouse
    const mouseGroup = new THREE.Group();
    mouseGroup.position.set(0.0, 1.468, 0.58);
    const mouseBodyGeo = track(new THREE.SphereGeometry(0.095, 16, 12));
    mouseBodyGeo.scale(1.26, 0.48, 0.78);
    const mouseBody = new THREE.Mesh(mouseBodyGeo, monitorShellMat);
    mouseBody.position.set(0, 0.032, 0);
    mouseBody.castShadow = true;
    mouseGroup.add(mouseBody);

    const wheelMesh = new THREE.Mesh(track(new THREE.CylinderGeometry(0.014, 0.014, 0.022, 10)), brushedAluMat);
    wheelMesh.rotation.x = Math.PI / 2;
    wheelMesh.position.set(0.055, 0.056, 0);
    mouseGroup.add(wheelMesh);
    group.add(mouseGroup);

    // 5. Minimalist Round Stool (matches pose reference; no office chair)
    const stoolGroup = new THREE.Group();
    stoolGroup.position.set(-1.14, 0, 0.02);

    const stoolBase = new THREE.Mesh(track(new THREE.CylinderGeometry(0.28, 0.31, 0.045, 24)), brushedAluMat);
    stoolBase.position.y = 0.0225;
    stoolBase.castShadow = true;
    stoolBase.receiveShadow = true;
    stoolGroup.add(stoolBase);

    const stoolPost = new THREE.Mesh(track(new THREE.CylinderGeometry(0.045, 0.055, 0.72, 16)), brushedAluMat);
    stoolPost.position.y = 0.39;
    stoolPost.castShadow = true;
    stoolGroup.add(stoolPost);

    const stoolSeat = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.32, 0.30, 0.085, 24)),
        track(new THREE.MeshStandardMaterial({ color: 0x3b4452, roughness: 0.62, metalness: 0.16 }))
    );
    stoolSeat.position.y = 0.79;
    stoolSeat.castShadow = true;
    stoolSeat.receiveShadow = true;
    stoolGroup.add(stoolSeat);
    group.add(stoolGroup);

    scene.add(group);

    function animateKeyboard(time, speedMult, activeTyping, siteReady) {
        const activeLeft = activeTyping ? Math.floor(time * 9 * speedMult) % keyCount : -1;
        const activeRight = activeTyping ? (activeLeft + 17) % keyCount : -1;
        for (let i = 0; i < keyCount; i++) {
            const p = keyBasePos[i];
            const pressed = (i === activeLeft || i === activeRight) ? -0.011 : 0;
            dummy.position.set(p.x, p.y + pressed, p.z);
            dummy.rotation.set(-0.07, 0, 0);
            dummy.updateMatrix();
            keycaps.setMatrixAt(i, dummy.matrix);
        }
        keycaps.instanceMatrix.needsUpdate = true;

        if (siteReady && !activeTyping) {
            kbGlowMat.color.setRGB(0.20, 0.76, 0.56);
        } else {
            const pulse = 0.55 + 0.45 * Math.sin(time * (4 + speedMult * 2.5));
            kbGlowMat.color.setRGB(0.84 * pulse + 0.16, 0.16, 0.18);
        }
    }

    return { group, monitorHitTarget: panelGroup, animateKeyboard };
}

/**
 * Builds the atmospheric dim-red torture cell walls, concrete floor, rear iron bars, and cage lamp.
 */
function buildTortureCellEnvironment(scene, disposables) {
    const track = (x) => { disposables.push(x); return x; };
    const cellGroup = new THREE.Group();
    cellGroup.name = 'TortureCellEnv';

    const concreteTex = createConcreteCellTextures(disposables);
    const floorMat = track(new THREE.MeshStandardMaterial({
        map: concreteTex,
        color: 0x453b3f,
        roughness: 0.88,
        metalness: 0.06
    }));
    const wallMat = track(new THREE.MeshStandardMaterial({
        map: concreteTex,
        color: 0x352a2e,
        roughness: 0.92,
        metalness: 0.05
    }));
    const ironMat = track(new THREE.MeshStandardMaterial({
        color: 0x1a1719,
        roughness: 0.46,
        metalness: 0.78
    }));

    const floor = new THREE.Mesh(track(new THREE.PlaneGeometry(16, 16)), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    cellGroup.add(floor);

    const backWall = new THREE.Mesh(track(new THREE.PlaneGeometry(16, 7.5)), wallMat);
    backWall.position.set(0, 3.75, -3.4);
    backWall.receiveShadow = true;
    cellGroup.add(backWall);

    const rightWall = new THREE.Mesh(track(new THREE.PlaneGeometry(16, 7.5)), wallMat);
    rightWall.rotation.y = -Math.PI / 2;
    rightWall.position.set(4.6, 3.75, 0);
    rightWall.receiveShadow = true;
    cellGroup.add(rightWall);

    const leftWall = new THREE.Mesh(track(new THREE.PlaneGeometry(16, 7.5)), wallMat);
    leftWall.rotation.y = Math.PI / 2;
    leftWall.position.set(-4.6, 3.75, 0);
    leftWall.receiveShadow = true;
    cellGroup.add(leftWall);

    // Moody dark-crimson backlit prison bar window
    const winCanvas = document.createElement('canvas');
    winCanvas.width = 256;
    winCanvas.height = 128;
    const wctx = winCanvas.getContext('2d');
    const wg = wctx.createRadialGradient(128, 72, 12, 128, 68, 138);
    wg.addColorStop(0.0, '#4a0b15');
    wg.addColorStop(0.55, '#2b060c');
    wg.addColorStop(1.0, '#120306');
    wctx.fillStyle = wg;
    wctx.fillRect(0, 0, 256, 128);
    const winTex = track(new THREE.CanvasTexture(winCanvas));
    winTex.colorSpace = THREE.SRGBColorSpace;
    const windowGlowMat = track(new THREE.MeshBasicMaterial({ map: winTex, color: 0xffffff }));
    const windowRecess = new THREE.Mesh(track(new THREE.PlaneGeometry(4.4, 2.5)), windowGlowMat);
    windowRecess.position.set(0.2, 2.75, -3.37);
    cellGroup.add(windowRecess);

    const frameBarH = track(new THREE.BoxGeometry(4.6, 0.12, 0.14));
    const topBar = new THREE.Mesh(frameBarH, ironMat);
    topBar.position.set(0.2, 4.02, -3.30);
    cellGroup.add(topBar);
    const botBar = new THREE.Mesh(frameBarH, ironMat);
    botBar.position.set(0.2, 1.48, -3.30);
    cellGroup.add(botBar);

    const barGeo = track(new THREE.CylinderGeometry(0.036, 0.036, 2.54, 10));
    const barCount = 11;
    const barsMesh = new THREE.InstancedMesh(barGeo, ironMat, barCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < barCount; i++) {
        dummy.position.set(-1.8 + i * 0.40, 2.75, -3.30);
        dummy.updateMatrix();
        barsMesh.setMatrixAt(i, dummy.matrix);
    }
    barsMesh.instanceMatrix.needsUpdate = true;
    cellGroup.add(barsMesh);

    const lampCord = new THREE.Mesh(track(new THREE.CylinderGeometry(0.018, 0.018, 1.8, 8)), ironMat);
    lampCord.position.set(0.0, 5.1, 0.0);
    cellGroup.add(lampCord);

    const lampShade = new THREE.Mesh(track(new THREE.ConeGeometry(0.36, 0.24, 18, 1, true)), ironMat);
    lampShade.position.set(0.0, 4.18, 0.0);
    cellGroup.add(lampShade);

    const bulbMesh = new THREE.Mesh(
        track(new THREE.SphereGeometry(0.08, 12, 10)),
        track(new THREE.MeshBasicMaterial({ color: 0xffd7c2 }))
    );
    bulbMesh.position.set(0.0, 4.08, 0.0);
    cellGroup.add(bulbMesh);

    scene.add(cellGroup);
    return { cellGroup, windowGlowMat };
}

/**
 * Builds the 3D Braided Leather Whip: riveted dark-leather handle, 2 chestnut-tan bolster rings,
 * wrist strap loop, dynamic 22-segment braided spline cord, and 5-strand frayed cracker.
 */
function buildBraidedWhip(scene, audioEngine, disposables) {
    const track = (x) => { disposables.push(x); return x; };
    const whipGroup = new THREE.Group();
    whipGroup.name = 'BraidedWhip3D';

    const braidTex = createBraidedLeatherTexture(disposables);
    const handleLeatherMat = track(new THREE.MeshStandardMaterial({
        color: 0x3b2620,
        roughness: 0.62,
        metalness: 0.08
    }));
    const bolsterTanMat = track(new THREE.MeshStandardMaterial({
        color: 0x7b4f2b,
        roughness: 0.54,
        metalness: 0.10
    }));
    const rivetMat = track(new THREE.MeshStandardMaterial({
        color: 0xb8c0cc,
        roughness: 0.28,
        metalness: 0.85
    }));
    const cordMat = track(new THREE.MeshStandardMaterial({
        map: braidTex,
        color: 0x623b35,
        roughness: 0.66,
        metalness: 0.06
    }));
    const crackerMat = track(new THREE.MeshStandardMaterial({
        color: 0x3a201c,
        roughness: 0.78,
        metalness: 0.04
    }));

    const handlePivot = new THREE.Group();
    const gripMesh = new THREE.Mesh(track(new THREE.CylinderGeometry(0.044, 0.052, 0.42, 14)), handleLeatherMat);
    gripMesh.position.y = 0.21;
    gripMesh.castShadow = true;
    handlePivot.add(gripMesh);

    const pommelRing = new THREE.Mesh(track(new THREE.CylinderGeometry(0.060, 0.058, 0.068, 16)), bolsterTanMat);
    pommelRing.position.y = 0.03;
    handlePivot.add(pommelRing);

    const ferruleRing = new THREE.Mesh(track(new THREE.CylinderGeometry(0.058, 0.062, 0.072, 16)), bolsterTanMat);
    ferruleRing.position.y = 0.42;
    handlePivot.add(ferruleRing);

    const rivetGeo = track(new THREE.SphereGeometry(0.011, 8, 6));
    for (let i = 0; i < 3; i++) {
        const rivet = new THREE.Mesh(rivetGeo, rivetMat);
        rivet.position.set(0, 0.13 + i * 0.09, 0.046);
        handlePivot.add(rivet);
        const rivetBack = new THREE.Mesh(rivetGeo, rivetMat);
        rivetBack.position.set(0, 0.13 + i * 0.09, -0.046);
        handlePivot.add(rivetBack);
    }

    const strapCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.0, 0),
        new THREE.Vector3(0.09, -0.14, 0.04),
        new THREE.Vector3(0.02, -0.26, 0.02),
        new THREE.Vector3(-0.07, -0.15, -0.02),
        new THREE.Vector3(0, 0.0, 0)
    ]);
    const strapMesh = new THREE.Mesh(track(new THREE.TubeGeometry(strapCurve, 18, 0.009, 6, true)), handleLeatherMat);
    handlePivot.add(strapMesh);
    whipGroup.add(handlePivot);

    // Stationary generous hit proxy group covering whip handle + upper braided coil
    const whipHitProxy = new THREE.Group();
    const invisibleHitMat = track(new THREE.MeshBasicMaterial({ visible: false }));
    const handleHit = new THREE.Mesh(track(new THREE.CylinderGeometry(0.24, 0.24, 0.96, 8)), invisibleHitMat);
    handleHit.position.set(1.62, 2.12, 1.20);
    handleHit.rotation.set(-0.24, -0.58, 0.34);
    whipHitProxy.add(handleHit);

    const coilHit = new THREE.Mesh(track(new THREE.SphereGeometry(0.46, 8, 6)), invisibleHitMat);
    coilHit.position.set(1.22, 2.66, 0.96);
    whipHitProxy.add(coilHit);
    whipGroup.add(whipHitProxy);

    const SEG_COUNT = 22;
    const cordRadii = [];
    const unitSegGeo = track(new THREE.CylinderGeometry(0.85, 1.0, 1.0, 8));
    const cordInstanced = new THREE.InstancedMesh(unitSegGeo, cordMat, SEG_COUNT);
    cordInstanced.castShadow = true;
    cordInstanced.frustumCulled = false;
    cordInstanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < SEG_COUNT; i++) {
        const t = i / (SEG_COUNT - 1);
        cordRadii.push(THREE.MathUtils.lerp(0.040, 0.0085, Math.pow(t, 0.78)));
    }
    whipGroup.add(cordInstanced);
    const segMatrix = new THREE.Matrix4();
    const segScale = new THREE.Vector3();

    const crackerGroup = new THREE.Group();
    const strandGeo = track(new THREE.ConeGeometry(0.006, 0.22, 4));
    strandGeo.translate(0, 0.11, 0);
    for (let s = 0; s < 5; s++) {
        const strand = new THREE.Mesh(strandGeo, crackerMat);
        const spread = (s - 2) * 0.22;
        strand.rotation.set(spread * 0.45, 0, spread);
        crackerGroup.add(strand);
    }
    whipGroup.add(crackerGroup);

    const shockGeo = track(new THREE.RingGeometry(0.08, 0.14, 24));
    const shockMat = track(new THREE.MeshBasicMaterial({
        color: 0xfb7185,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false
    }));
    const shockRing = new THREE.Mesh(shockGeo, shockMat);
    shockRing.position.set(-0.78, 1.66, 0.06);
    shockRing.visible = false;
    scene.add(shockRing);

    const SPARK_COUNT = 14;
    const sparkPos = new Float32Array(SPARK_COUNT * 3);
    const sparkVel = [];
    for (let i = 0; i < SPARK_COUNT; i++) {
        sparkVel.push(new THREE.Vector3());
    }
    const sparkGeo = track(new THREE.BufferGeometry());
    sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
    const sparkMat = track(new THREE.PointsMaterial({
        color: 0xfde047,
        size: 0.085,
        transparent: true,
        opacity: 0,
        depthWrite: false
    }));
    const sparkPoints = new THREE.Points(sparkGeo, sparkMat);
    sparkPoints.visible = false;
    scene.add(sparkPoints);

    scene.add(whipGroup);

    const ctrlPts = Array.from({ length: 6 }, () => new THREE.Vector3());
    const spline = new THREE.CatmullRomCurve3(ctrlPts);
    const pA = new THREE.Vector3();
    const pB = new THREE.Vector3();
    const mid = new THREE.Vector3();
    const dir = new THREE.Vector3();
    const upVec = new THREE.Vector3(0, 1, 0);
    const quat = new THREE.Quaternion();
    const tipLocal = new THREE.Vector3(0, 0.45, 0);

    let strikeActive = false;
    let strikeElapsed = 0;
    let impactFired = false;
    let shockTimer = 0;
    let strikeIsPostBuild = false;
    let hovered = false;
    let hoverBlend = 0;

    function setHovered(val) {
        hovered = Boolean(val);
    }

    function triggerStrike(postBuild = false) {
        strikeActive = true;
        strikeElapsed = 0;
        impactFired = false;
        strikeIsPostBuild = postBuild;
    }

    function spawnImpactSparks() {
        shockTimer = 0.34;
        shockRing.visible = true;
        shockRing.scale.setScalar(0.5);
        shockMat.opacity = 0.95;

        sparkPoints.visible = true;
        sparkMat.opacity = 1.0;
        for (let i = 0; i < SPARK_COUNT; i++) {
            sparkPos[i * 3] = -0.78;
            sparkPos[i * 3 + 1] = 1.66;
            sparkPos[i * 3 + 2] = 0.06;
            const ang = (i / SPARK_COUNT) * Math.PI * 2 + Math.random() * 0.4;
            const spd = 1.2 + Math.random() * 1.8;
            sparkVel[i].set(Math.cos(ang) * spd, 0.9 + Math.random() * 1.4, Math.sin(ang) * spd);
        }
        sparkGeo.attributes.position.needsUpdate = true;
    }

    function update(dt, elapsed, onImpactCallback) {
        let phase = 0;
        if (strikeActive) {
            strikeElapsed += dt;
            if (!impactFired && strikeElapsed >= 0.22) {
                impactFired = true;
                spawnImpactSparks();
                audioEngine.playWhipCrack(strikeIsPostBuild);
                if (typeof onImpactCallback === 'function') {
                    onImpactCallback();
                }
            }
            if (strikeElapsed >= 0.64) {
                strikeActive = false;
                strikeElapsed = 0;
            }
            phase = strikeElapsed;
        }

        const targetHover = (!strikeActive && hovered) ? 1.0 : 0.0;
        hoverBlend += (targetHover - hoverBlend) * Math.min(1, dt * 10.0);
        bolsterTanMat.emissive.setHex(0x3a1c08);
        bolsterTanMat.emissiveIntensity = hoverBlend * 0.55;

        const sway = Math.sin(elapsed * 2.2) * 0.05;
        if (!strikeActive) {
            // Subtle hover pull-back cue (cocked back and lifted, ready to snap)
            const pull = hoverBlend;
            handlePivot.position.set(1.56 + pull * 0.12, 1.98 + sway + pull * 0.10, 1.18 + pull * 0.07);
            handlePivot.rotation.set(-0.24 - pull * 0.14, -0.58, 0.34 + sway * 0.35 - pull * 0.22);
            handlePivot.updateMatrixWorld(true);

            ctrlPts[0].copy(tipLocal).applyMatrix4(handlePivot.matrixWorld);
            ctrlPts[1].set(1.46 + pull * 0.14, 2.66 + sway + pull * 0.10, 1.02 + pull * 0.06);
            ctrlPts[2].set(1.18 + pull * 0.14, 2.94 + pull * 0.08, 0.86 + sway + pull * 0.05);
            ctrlPts[3].set(0.96 + pull * 0.12, 2.68 - sway + pull * 0.06, 0.88 + pull * 0.04);
            ctrlPts[4].set(1.16 + pull * 0.10, 2.38 + pull * 0.06, 0.96 + pull * 0.04);
            ctrlPts[5].set(1.06 + pull * 0.12, 2.54 + sway * 1.4 + pull * 0.08, 1.08 + pull * 0.05);
        } else if (phase < 0.13) {
            const k = phase / 0.13;
            const e = k * k;
            handlePivot.position.set(1.56 + e * 0.42, 1.98 + e * 0.68, 1.18 + e * 0.35);
            handlePivot.rotation.set(-0.24 - e * 0.52, -0.58, 0.34 - e * 0.88);
            handlePivot.updateMatrixWorld(true);

            ctrlPts[0].copy(tipLocal).applyMatrix4(handlePivot.matrixWorld);
            ctrlPts[1].set(1.72 + e * 0.35, 2.95 + e * 0.3, 1.35);
            ctrlPts[2].set(1.38 + e * 0.45, 3.25, 1.20);
            ctrlPts[3].set(0.88 + e * 0.35, 3.05, 1.05);
            ctrlPts[4].set(0.68 + e * 0.4, 2.75, 0.95);
            ctrlPts[5].set(0.92 + e * 0.45, 2.60, 1.12);
        } else if (phase < 0.28) {
            const k = (phase - 0.13) / 0.15;
            const e = 1 - Math.pow(1 - k, 3);
            handlePivot.position.set(1.98 - e * 1.25, 2.66 - e * 0.68, 1.53 - e * 0.52);
            handlePivot.rotation.set(-0.76 + e * 1.12, -0.58, -0.54 + e * 1.72);
            handlePivot.updateMatrixWorld(true);

            const whipWave = Math.sin(k * Math.PI) * 0.42;
            ctrlPts[0].copy(tipLocal).applyMatrix4(handlePivot.matrixWorld);
            ctrlPts[1].set(THREE.MathUtils.lerp(1.50, 0.36, e), 2.86 - e * 0.38 + whipWave, THREE.MathUtils.lerp(1.30, 0.72, e));
            ctrlPts[2].set(THREE.MathUtils.lerp(1.08, -0.06, e), 2.70 - e * 0.48 + whipWave * 0.8, THREE.MathUtils.lerp(1.05, 0.42, e));
            ctrlPts[3].set(THREE.MathUtils.lerp(0.66, -0.40, e), 2.46 - e * 0.52, THREE.MathUtils.lerp(0.85, 0.24, e));
            ctrlPts[4].set(THREE.MathUtils.lerp(0.28, -0.62, e), 2.16 - e * 0.40, THREE.MathUtils.lerp(0.60, 0.12, e));
            ctrlPts[5].set(THREE.MathUtils.lerp(0.12, -0.78, e), THREE.MathUtils.lerp(2.22, 1.66, e), THREE.MathUtils.lerp(0.55, 0.05, e));
        } else {
            const k = (phase - 0.28) / 0.36;
            const e = 1 - Math.pow(1 - k, 2.2);
            handlePivot.position.set(THREE.MathUtils.lerp(0.73, 1.56, e), THREE.MathUtils.lerp(1.98, 1.98, e), THREE.MathUtils.lerp(1.01, 1.18, e));
            handlePivot.rotation.set(THREE.MathUtils.lerp(0.36, -0.24, e), -0.58, THREE.MathUtils.lerp(1.18, 0.34, e));
            handlePivot.updateMatrixWorld(true);

            ctrlPts[0].copy(tipLocal).applyMatrix4(handlePivot.matrixWorld);
            ctrlPts[1].set(THREE.MathUtils.lerp(0.36, 1.46, e), THREE.MathUtils.lerp(2.48, 2.66, e), THREE.MathUtils.lerp(0.72, 1.02, e));
            ctrlPts[2].set(THREE.MathUtils.lerp(-0.06, 1.18, e), THREE.MathUtils.lerp(2.22, 2.94, e), THREE.MathUtils.lerp(0.42, 0.86, e));
            ctrlPts[3].set(THREE.MathUtils.lerp(-0.40, 0.96, e), THREE.MathUtils.lerp(1.94, 2.68, e), THREE.MathUtils.lerp(0.24, 0.88, e));
            ctrlPts[4].set(THREE.MathUtils.lerp(-0.62, 1.16, e), THREE.MathUtils.lerp(1.76, 2.38, e), THREE.MathUtils.lerp(0.12, 0.96, e));
            ctrlPts[5].set(THREE.MathUtils.lerp(-0.78, 1.06, e), THREE.MathUtils.lerp(1.66, 2.54, e), THREE.MathUtils.lerp(0.05, 1.08, e));
        }

        for (let i = 0; i < SEG_COUNT; i++) {
            const t0 = i / SEG_COUNT;
            const t1 = (i + 1) / SEG_COUNT;
            spline.getPoint(t0, pA);
            spline.getPoint(t1, pB);
            mid.copy(pA).add(pB).multiplyScalar(0.5);
            dir.copy(pB).sub(pA);
            const len = Math.max(dir.length(), 0.001);
            dir.divideScalar(len);
            quat.setFromUnitVectors(upVec, dir);

            const r = cordRadii[i];
            segScale.set(r, len * 1.12, r);
            segMatrix.compose(mid, quat, segScale);
            cordInstanced.setMatrixAt(i, segMatrix);
        }
        cordInstanced.instanceMatrix.needsUpdate = true;

        crackerGroup.position.copy(pB);
        crackerGroup.quaternion.copy(quat);

        if (shockTimer > 0) {
            shockTimer = Math.max(0, shockTimer - dt);
            const t = 1 - shockTimer / 0.34;
            shockRing.scale.setScalar(0.5 + t * 3.8);
            shockMat.opacity = (1 - t) * 0.92;
            shockRing.lookAt(-1.38, 2.46, 4.18);

            sparkMat.opacity = (1 - t);
            for (let i = 0; i < SPARK_COUNT; i++) {
                sparkVel[i].y -= 6.5 * dt;
                sparkPos[i * 3] += sparkVel[i].x * dt;
                sparkPos[i * 3 + 1] += sparkVel[i].y * dt;
                sparkPos[i * 3 + 2] += sparkVel[i].z * dt;
            }
            sparkGeo.attributes.position.needsUpdate = true;

            if (shockTimer <= 0) {
                shockRing.visible = false;
                sparkPoints.visible = false;
            }
        }
    }

    return { whipGroup, hitProxy: whipHitProxy, setHovered, triggerStrike, update };
}

/**
 * Self-contained Torture Mode Controller.
 * Speed-only HUD (no whip counts), Impeccable editorial static site with embedded 3D fly portrait,
 * dynamic prompt-aware site copy, endless post-build lashing with reactions, 3D sweat drops,
 * relieved wing-drop settle, clickable 3D monitor, and live mechanical keystroke clack audio.
 */
export function createTortureModeController({ onEnter, onExit }) {
    const stageEl = document.getElementById('torture-stage');
    const canvasEl = document.getElementById('torture-canvas');
    const btnEnter = document.getElementById('btn-torture');
    const btnExit = document.getElementById('btn-torture-exit');
    const btnBuildNextTop = document.getElementById('btn-torture-next');
    const btnMute = document.getElementById('btn-torture-mute');
    const btnViewSite = document.getElementById('btn-torture-view');
    const btnApplyPrompt = document.getElementById('btn-torture-apply');
    const promptInput = document.getElementById('torture-prompt-input');
    const speedMultEl = document.getElementById('torture-speed-mult');
    const speedFillEl = document.getElementById('torture-speed-fill');
    const wpmBadgeEl = document.getElementById('torture-wpm-badge');

    // Generated Static Website Modal elements
    const siteModal = document.getElementById('torture-site-modal');
    const siteIframe = document.getElementById('torture-site-preview');
    const siteCodeEl = document.getElementById('torture-site-code');
    const tabPreview = document.getElementById('btn-site-tab-preview');
    const tabCode = document.getElementById('btn-site-tab-code');
    const btnCopyHtml = document.getElementById('btn-site-copy');
    const btnDownloadHtml = document.getElementById('btn-site-download');
    const btnOpenTab = document.getElementById('btn-site-open');
    const btnBuildNextModal = document.getElementById('btn-site-next');
    const btnCloseModal = document.getElementById('btn-site-close');
    const modalStatusEl = document.getElementById('torture-modal-status');

    if (!stageEl || !canvasEl || !btnEnter) {
        return { isActive: () => false, enter: () => { }, exit: () => { }, dispose: () => { } };
    }

    const audioEngine = createTortureAudioEngine();

    let active = false;
    let internalBuildStrikes = 0;
    let postBuildLashes = 0;
    let siteReady = false;
    let generatedHtml = '';
    let cachedPortraitUrl = '';
    let lastReactionText = '';
    let modalDelayTimer = null;
    let portraitWarmTimer = null;
    let statusClearTimer = null;
    let panicBoostSpeed = 0;

    let runtime = null;

    function getBaseTypingSpeedMult() {
        if (internalBuildStrikes === 0) return 1.0;
        if (internalBuildStrikes === 1) return 1.9;
        if (internalBuildStrikes === 2) return 3.0;
        return 4.2;
    }

    function getDisplaySpeedMult() {
        return getBaseTypingSpeedMult() + panicBoostSpeed;
    }

    function updateHudUI() {
        const speed = getDisplaySpeedMult();
        const wpm = Math.round(48 * speed);
        const pct = Math.min(100, Math.round((speed / 5.0) * 100));

        if (speedMultEl) speedMultEl.textContent = `${speed.toFixed(1)}x`;
        if (wpmBadgeEl) wpmBadgeEl.textContent = `${wpm} WPM`;
        if (speedFillEl) {
            speedFillEl.style.width = `${Math.max(18, pct)}%`;
            if (speed >= 3.8) speedFillEl.style.backgroundColor = '#ef4444';
            else if (speed >= 2.5) speedFillEl.style.backgroundColor = '#f97316';
            else speedFillEl.style.backgroundColor = '#f59e0b';
        }
        if (btnViewSite) {
            btnViewSite.hidden = !siteReady;
        }
        if (btnMute) {
            const isMuted = audioEngine.isMuted();
            btnMute.textContent = isMuted ? 'Sound: Off' : 'Sound: On';
            btnMute.setAttribute('aria-pressed', String(isMuted));
        }
    }

    function setModalStatus(msg) {
        if (!modalStatusEl) return;
        modalStatusEl.textContent = msg;
        if (statusClearTimer) window.clearTimeout(statusClearTimer);
        if (msg) {
            statusClearTimer = window.setTimeout(() => {
                if (modalStatusEl) modalStatusEl.textContent = '';
            }, 2400);
        }
    }

    function setSiteTab(tab) {
        const showCode = tab === 'code';
        if (siteIframe) siteIframe.hidden = showCode;
        if (siteCodeEl) siteCodeEl.hidden = !showCode;
        if (tabPreview) tabPreview.classList.toggle('is-active', !showCode);
        if (tabCode) tabCode.classList.toggle('is-active', showCode);
    }

    function ensurePortraitAndBuildHtml() {
        if (!cachedPortraitUrl && runtime) {
            cachedPortraitUrl = captureFlyPortraitDataUrl(runtime.renderer, runtime.envTarget.texture);
        }
        const promptVal = (promptInput && promptInput.value.trim()) ? promptInput.value.trim() : DEFAULT_PROMPT;
        generatedHtml = generateFlyStaticWebsiteHtml(promptVal, cachedPortraitUrl);
    }

    function openGeneratedSiteModal() {
        ensurePortraitAndBuildHtml();
        if (siteIframe) siteIframe.srcdoc = generatedHtml;
        if (siteCodeEl) siteCodeEl.textContent = generatedHtml;
        setSiteTab('preview');
        if (siteModal) siteModal.hidden = false;
    }

    function closeGeneratedSiteModal() {
        if (siteModal) siteModal.hidden = true;
    }

    function startBuildNext(focusPrompt = false) {
        if (modalDelayTimer) {
            window.clearTimeout(modalDelayTimer);
            modalDelayTimer = null;
        }
        internalBuildStrikes = 0;
        postBuildLashes = 0;
        siteReady = false;
        generatedHtml = '';
        lastReactionText = '';
        panicBoostSpeed = 0;
        closeGeneratedSiteModal();
        if (runtime) {
            runtime.trauma = 0;
            runtime.painTimer = 0;
            runtime.reactionTimer = 0;
            runtime.lookAtCameraTimer = 0;
            runtime.relievedBlend = 0;
            runtime.sweatDrops.reset();
            runtime.monitorScreen.reset();
        }
        updateHudUI();
        if (focusPrompt && promptInput) {
            promptInput.focus();
            promptInput.select();
        }
    }

    function triggerLash() {
        if (!active || !runtime) return;

        if (!siteReady) {
            internalBuildStrikes = Math.min(BUILD_TRIGGER_STRIKES, internalBuildStrikes + 1);
            const strikeStep = internalBuildStrikes;
            updateHudUI();
            runtime.whip.triggerStrike(false);

            runtime.pendingImpactHandler = () => {
                if (!runtime) return;
                runtime.trauma = Math.min(1.0, runtime.trauma + 0.78);
                runtime.painTimer = 0.72;
                runtime.reactionTimer = 1.15;

                if (strikeStep === 1) {
                    lastReactionText = 'OW!!';
                    runtime.reactionSprite.setMessage(lastReactionText, '#fb7185');
                    runtime.monitorScreen.triggerBanner('OW!! PACE BOOSTED TO 1.9x!');
                } else if (strikeStep === 2) {
                    lastReactionText = 'OKAY FASTER!!';
                    runtime.reactionSprite.setMessage(lastReactionText, '#f97316');
                    runtime.monitorScreen.triggerBanner('OKAY FASTER!! 3.0x OVERDRIVE!');
                } else {
                    lastReactionText = 'DONE!! DEPLOYING!';
                    runtime.reactionSprite.setMessage(lastReactionText, '#34d399');
                    runtime.monitorScreen.triggerBanner('DONE!! DEPLOYING STATIC SITE!');
                    siteReady = true;
                    ensurePortraitAndBuildHtml();
                    updateHudUI();
                    if (modalDelayTimer) window.clearTimeout(modalDelayTimer);
                    modalDelayTimer = window.setTimeout(() => {
                        if (active && siteReady) {
                            openGeneratedSiteModal();
                        }
                    }, 600);
                }
            };
        } else {
            // Post-build endless lashing with indignant comedic reactions!
            const rx = POST_BUILD_REACTIONS[postBuildLashes % POST_BUILD_REACTIONS.length];
            postBuildLashes += 1;
            runtime.whip.triggerStrike(true);

            runtime.pendingImpactHandler = () => {
                if (!runtime) return;
                runtime.trauma = Math.min(1.0, runtime.trauma + 0.85);
                runtime.painTimer = 0.86;
                runtime.reactionTimer = 1.55;
                runtime.lookAtCameraTimer = 1.15;
                runtime.relievedBlend = 0;
                panicBoostSpeed = Math.min(1.2, panicBoostSpeed + 0.6);
                lastReactionText = rx.bubble;
                runtime.reactionSprite.setMessage(rx.bubble, '#fb7185');
                runtime.monitorScreen.triggerBanner(rx.terminal);
                updateHudUI();
            };
        }
    }

    function mount3DScene() {
        const disposables = [];

        const renderer = new THREE.WebGLRenderer({ canvas: canvasEl, antialias: true, powerPreference: 'high-performance' });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
        renderer.setSize(window.innerWidth, window.innerHeight);
        renderer.toneMapping = THREE.AgXToneMapping;
        renderer.toneMappingExposure = 0.96;
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFShadowMap;

        const scene = new THREE.Scene();
        scene.background = new THREE.Color(0x100709);
        scene.fog = new THREE.FogExp2(0x120609, 0.052);

        const pmrem = new THREE.PMREMGenerator(renderer);
        const roomEnv = new RoomEnvironment();
        const envTarget = pmrem.fromScene(roomEnv, 0.04);
        scene.environment = envTarget.texture;
        scene.environmentIntensity = 0.28;
        roomEnv.dispose();
        pmrem.dispose();

        const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 60);
        camera.position.set(-1.38, 2.46, 4.18);

        const controls = new OrbitControls(camera, canvasEl);
        controls.enableDamping = true;
        controls.dampingFactor = 0.08;
        controls.enablePan = false;
        controls.minDistance = 2.1;
        controls.maxDistance = 6.8;
        controls.minPolarAngle = THREE.MathUtils.degToRad(26);
        controls.maxPolarAngle = THREE.MathUtils.degToRad(82);
        controls.target.set(0.04, 1.48, 0.04);
        controls.update();

        const hemi = new THREE.HemisphereLight(0x9f3b48, 0x1c0d10, 0.42);
        scene.add(hemi);

        const overheadSpot = new THREE.SpotLight(0xf6e4d2, 9.5, 14, THREE.MathUtils.degToRad(44), 0.58, 1.4);
        overheadSpot.position.set(0.0, 4.02, 0.18);
        overheadSpot.target.position.set(-0.15, 1.38, 0.02);
        overheadSpot.castShadow = true;
        overheadSpot.shadow.mapSize.set(512, 512);
        overheadSpot.shadow.bias = -0.0004;
        overheadSpot.shadow.normalBias = 0.02;
        scene.add(overheadSpot);
        scene.add(overheadSpot.target);

        const redRimLight = new THREE.PointLight(0xdc2626, 4.2, 11, 1.6);
        redRimLight.position.set(-2.4, 2.6, -2.5);
        scene.add(redRimLight);

        const redBackGlow = new THREE.PointLight(0xb91c1c, 3.6, 10, 1.6);
        redBackGlow.position.set(1.6, 2.7, -2.8);
        scene.add(redBackGlow);

        const monitorBounce = new THREE.PointLight(0x7dd3fc, 0.95, 3.4, 1.8);
        monitorBounce.position.set(0.55, 2.02, 0.02);
        scene.add(monitorBounce);

        const cellEnv = buildTortureCellEnvironment(scene, disposables);
        const monitorScreen = createMonitorScreenController(disposables);
        const workstation = buildDeskAndWorkstation(scene, monitorScreen.texture, disposables);
        const whip = buildBraidedWhip(scene, audioEngine, disposables);
        const sweatDrops = createSweatDropSystem(scene, disposables);
        const reactionSprite = createReactionSprite(disposables);
        reactionSprite.sprite.position.set(-0.76, 2.38, 0.04);
        scene.add(reactionSprite.sprite);

        // Seated Green Bottle Fly sharing FlyMAP anatomical model
        const flyRoot = new THREE.Group();
        flyRoot.name = 'TortureFlyRoot';
        flyRoot.position.set(-0.84, 1.44, 0.02);
        flyRoot.rotation.y = Math.PI / 2;

        const fly = createFlyAssembly(disposables);
        const FLY_SCALE = 1.92;
        fly.bodyPivot.scale.setScalar(FLY_SCALE);
        fly.bodyPivot.rotation.x = -0.84;
        if (fly.leftWingBlur) fly.leftWingBlur.visible = false;
        if (fly.rightWingBlur) fly.rightWingBlur.visible = false;
        flyRoot.add(fly.bodyPivot);
        scene.add(flyRoot);

        // Lightweight invisible bounding proxy for instant zero-lag raycasting (12 tris vs 2,200)
        const flyHitGeo = new THREE.SphereGeometry(0.56, 8, 6);
        const flyHitMat = new THREE.MeshBasicMaterial({ visible: false });
        disposables.push(flyHitGeo, flyHitMat);
        const flyHitProxy = new THREE.Mesh(flyHitGeo, flyHitMat);
        flyHitProxy.position.set(0, 0.05, 0);
        flyRoot.add(flyHitProxy);

        // Raycasting: click fly -> lash; click monitor (when built) -> open View Site!
        const raycaster = new THREE.Raycaster();
        const pointerNdc = new THREE.Vector2();
        let downX = 0;
        let downY = 0;
        let lastHoverCheckMs = 0;

        function setPointerNdc(e) {
            const rect = canvasEl.getBoundingClientRect();
            pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
            pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
            raycaster.setFromCamera(pointerNdc, camera);
        }
        function onCanvasPointerMove(e) {
            if (!active) return;
            const nowMs = performance.now();
            if (nowMs - lastHoverCheckMs < 65) return;
            lastHoverCheckMs = nowMs;
            setPointerNdc(e);
            const overMonitor = siteReady && raycaster.intersectObject(workstation.monitorHitTarget, true).length > 0;
            const overFly = raycaster.intersectObject(flyHitProxy, false).length > 0;
            const overWhip = raycaster.intersectObject(whip.hitProxy, true).length > 0;
            whip.setHovered(overWhip);
            canvasEl.style.cursor = (overMonitor || overFly || overWhip) ? 'pointer' : 'grab';
        }
        function onCanvasPointerLeave() {
            whip.setHovered(false);
        }
        function onCanvasPointerDown(e) {
            downX = e.clientX;
            downY = e.clientY;
        }
        function onCanvasPointerUp(e) {
            if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
            setPointerNdc(e);
            if (siteReady && raycaster.intersectObject(workstation.monitorHitTarget, true).length > 0) {
                openGeneratedSiteModal();
                return;
            }
            if (raycaster.intersectObject(whip.hitProxy, true).length > 0 || raycaster.intersectObject(flyHitProxy, false).length > 0) {
                triggerLash();
            }
        }
        canvasEl.addEventListener('pointermove', onCanvasPointerMove);
        canvasEl.addEventListener('pointerleave', onCanvasPointerLeave);
        canvasEl.addEventListener('pointerdown', onCanvasPointerDown);
        canvasEl.addEventListener('pointerup', onCanvasPointerUp);

        function onResize() {
            if (!active) return;
            camera.aspect = window.innerWidth / window.innerHeight;
            camera.updateProjectionMatrix();
            renderer.setSize(window.innerWidth, window.innerHeight);
        }
        window.addEventListener('resize', onResize);

        const timer = new THREE.Timer();
        timer.connect(document);

        const tmpWorld = new THREE.Vector3();
        const shakeOffset = new THREE.Vector3();
        const prevShakeOffset = new THREE.Vector3();

        const rt = {
            renderer,
            scene,
            camera,
            controls,
            timer,
            disposables,
            envTarget,
            monitorScreen,
            whip,
            sweatDrops,
            reactionSprite,
            trauma: 0,
            painTimer: 0,
            reactionTimer: 0,
            lookAtCameraTimer: 0,
            relievedBlend: 0,
            pendingImpactHandler: null,
            fps: 60,
            cleanup() {
                renderer.setAnimationLoop(null);
                timer.dispose();
                controls.dispose();
                canvasEl.removeEventListener('pointermove', onCanvasPointerMove);
                canvasEl.removeEventListener('pointerleave', onCanvasPointerLeave);
                canvasEl.removeEventListener('pointerdown', onCanvasPointerDown);
                canvasEl.removeEventListener('pointerup', onCanvasPointerUp);
                window.removeEventListener('resize', onResize);
                for (let i = 0; i < disposables.length; i++) {
                    if (disposables[i] && typeof disposables[i].dispose === 'function') {
                        disposables[i].dispose();
                    }
                }
                envTarget.dispose();
                renderer.dispose();
            }
        };

        let elapsed = 0;
        let fpsFrames = 0;
        let fpsAccum = 0;
        let clackAccum = 0;
        let hudSyncAccum = 0;

        renderer.setAnimationLoop(() => {
            if (!active) return;
            timer.update();
            const dt = Math.min(Math.max(timer.getDelta(), 0.001), 0.05);
            elapsed += dt;
            fpsFrames++;
            fpsAccum += dt;
            if (fpsAccum >= 0.5) {
                rt.fps = Math.round(fpsFrames / fpsAccum);
                fpsFrames = 0;
                fpsAccum = 0;
            }

            // Decay temporary post-build panic boost smoothly
            if (panicBoostSpeed > 0) {
                panicBoostSpeed = Math.max(0, panicBoostSpeed - 0.35 * dt);
                hudSyncAccum += dt;
                if (hudSyncAccum >= 0.12) {
                    hudSyncAccum = 0;
                    updateHudUI();
                }
            }

            const speedMult = getDisplaySpeedMult();
            const promptVal = promptInput ? promptInput.value : DEFAULT_PROMPT;
            const buildRatio = internalBuildStrikes / BUILD_TRIGGER_STRIKES;

            // 1. Subtle moody red cell lighting
            const redBreath = 0.88 + 0.12 * Math.sin(elapsed * 1.4);
            redRimLight.intensity = 4.2 * redBreath;
            redBackGlow.intensity = 3.6 * redBreath;
            cellEnv.windowGlowMat.color.setRGB(redBreath, redBreath, redBreath);

            // 2. Whip strike animation & impact callback
            whip.update(dt, elapsed, () => {
                if (typeof rt.pendingImpactHandler === 'function') {
                    const cb = rt.pendingImpactHandler;
                    rt.pendingImpactHandler = null;
                    cb();
                }
            });

            // 3. Decaying trauma & pain timers
            if (rt.trauma > 0) rt.trauma = Math.max(0, rt.trauma - 1.55 * dt);
            if (rt.painTimer > 0) rt.painTimer = Math.max(0, rt.painTimer - dt);
            if (rt.lookAtCameraTimer > 0) rt.lookAtCameraTimer = Math.max(0, rt.lookAtCameraTimer - dt);

            const targetRelieved = (siteReady && rt.painTimer <= 0 && rt.lookAtCameraTimer <= 0) ? 1.0 : 0.0;
            rt.relievedBlend += (targetRelieved - rt.relievedBlend) * Math.min(1, dt * 3.2);

            const shake = rt.trauma * rt.trauma;
            const painNorm = rt.painTimer / 0.82;
            const activelyTyping = !siteReady || rt.painTimer > 0 || panicBoostSpeed > 0.05;

            camera.position.sub(prevShakeOffset);
            controls.update();
            if (shake > 0.0005) {
                const st = elapsed * 46.0;
                shakeOffset.set(
                    0.12 * shake * Math.sin(st * 1.7),
                    0.09 * shake * Math.sin(st * 2.3),
                    0.06 * shake * Math.cos(st * 1.3)
                );
                camera.position.add(shakeOffset);
                prevShakeOffset.copy(shakeOffset);
            } else {
                prevShakeOffset.set(0, 0, 0);
            }

            // 4. Seated fly animation: active typing -> relieved sigh settle -> indignant post-build recoil
            const typingFactor = 1.0 - rt.relievedBlend;
            const sighWave = Math.sin(elapsed * 2.1);
            const typingBob = Math.sin(elapsed * 13.5 * speedMult) * 0.018 * typingFactor + sighWave * 0.022 * rt.relievedBlend;
            const tremorX = painNorm > 0 ? Math.sin(elapsed * 78.0) * 0.048 * painNorm : 0;
            const tremorZ = painNorm > 0 ? Math.cos(elapsed * 64.0) * 0.042 * painNorm : 0;
            const flinchBack = painNorm > 0 ? Math.sin(Math.min(1, painNorm) * Math.PI) * 0.14 : 0;

            const flyPosX = -0.84 - flinchBack - rt.relievedBlend * 0.05 + tremorX;
            const flyPosY = 1.44 + typingBob - flinchBack * 0.32 - rt.relievedBlend * 0.03;
            const flyPosZ = 0.02 + tremorZ;
            flyRoot.position.set(flyPosX, flyPosY, flyPosZ);

            const squash = painNorm > 0 ? Math.sin(Math.min(1, painNorm) * Math.PI) * 0.16 : 0;
            fly.bodyPivot.scale.set(
                FLY_SCALE * (1 + squash * 0.85),
                FLY_SCALE * (1 - squash * 0.75),
                FLY_SCALE * (1 + squash * 0.65)
            );
            fly.bodyPivot.rotation.x = -0.84 - flinchBack * 0.75 - rt.relievedBlend * 0.10 + Math.sin(elapsed * 6.5 * speedMult) * 0.022 * typingFactor;
            fly.bodyPivot.rotation.z = tremorZ * 2.4;

            // Abdomen deep relieved sigh vs tense typing pulse
            const abdRate = THREE.MathUtils.lerp(5.2 * speedMult, 2.1, rt.relievedBlend);
            const abdWave = Math.sin(elapsed * abdRate);
            fly.abdomenJoint.rotation.x = 0.36 + abdWave * (0.04 + rt.relievedBlend * 0.05);
            fly.abdomenJoint.scale.set(1.02 + rt.relievedBlend * abdWave * 0.04, 1.0 + abdWave * (0.04 + rt.relievedBlend * 0.06), 1.0);

            // Head tracks monitor, OR whips toward camera in indignant shock during post-build lashes!
            const lookCamMix = Math.min(1, rt.lookAtCameraTimer / 0.35);
            const normalHeadYaw = Math.sin(elapsed * 3.8 * speedMult) * 0.10 * typingFactor;
            fly.headJoint.rotation.x = 0.68 - flinchBack * 1.45 - rt.relievedBlend * 0.12 + Math.sin(elapsed * 9.0 * speedMult) * 0.025 * typingFactor;
            fly.headJoint.rotation.y = THREE.MathUtils.lerp(normalHeadYaw, -0.78, lookCamMix) + tremorX * 2.8;

            fly.materials.compoundEye.emissiveIntensity = 0.10 + painNorm * 0.65;

            const antRate = THREE.MathUtils.lerp(10.0 * speedMult, 2.8, rt.relievedBlend) + painNorm * 28.0;
            fly.antennaL.rotation.x = -0.52 + Math.sin(elapsed * antRate) * 0.11;
            fly.antennaR.rotation.x = -0.52 - Math.sin(elapsed * antRate) * 0.11;

            // Wings: relaxed droop when relieved after build, panicked flare on lash!
            const wingPanic = painNorm > 0 ? Math.sin(elapsed * 58.0) * 0.44 * painNorm : 0;
            const wingTremble = Math.sin(elapsed * 14.0 * speedMult) * (0.022 + internalBuildStrikes * 0.012) * typingFactor;
            const wingSweep = 0.56 - painNorm * 0.36 + rt.relievedBlend * 0.16;
            const wingFlap = 0.22 - rt.relievedBlend * 0.26 + wingTremble + wingPanic;
            fly.leftWingPivot.rotation.set(0.14 + rt.relievedBlend * 0.08, -wingSweep, -wingFlap);
            fly.rightWingPivot.rotation.set(0.14 + rt.relievedBlend * 0.08, wingSweep, wingFlap);

            // Analytical 2-bone leg IK onto mechanical keyboard & stool
            fly.thoraxGroup.updateMatrixWorld(true);
            const keyRate = 16.0 * speedMult;
            const leftTap = Math.max(0, Math.sin(elapsed * keyRate)) * typingFactor;
            const rightTap = Math.max(0, Math.sin(elapsed * keyRate + Math.PI)) * typingFactor;
            const leftSweepZ = Math.sin(elapsed * 4.1 * speedMult) * 0.10 * typingFactor;
            const rightSweepZ = Math.cos(elapsed * 3.7 * speedMult) * 0.10 * typingFactor;

            for (let i = 0; i < fly.legs.length; i++) {
                const leg = fly.legs[i];
                if (leg.id === 'FL') {
                    tmpWorld.set(-0.10 + leftTap * 0.04, 1.52 + leftTap * 0.11 + painNorm * 0.18, -0.18 + leftSweepZ);
                } else if (leg.id === 'FR') {
                    tmpWorld.set(-0.06 + rightTap * 0.04, 1.52 + rightTap * 0.11 + painNorm * 0.18, 0.14 + rightSweepZ);
                } else if (leg.id === 'ML') {
                    tmpWorld.set(-0.62, 0.94, -0.34);
                } else if (leg.id === 'MR') {
                    tmpWorld.set(-0.62, 0.94, 0.38);
                } else if (leg.id === 'HL') {
                    tmpWorld.set(-1.12, 0.62, -0.34);
                } else {
                    tmpWorld.set(-1.12, 0.62, 0.38);
                }
                fly.thoraxGroup.worldToLocal(tmpWorld);
                solveTwoBoneInsectLeg(leg, tmpWorld.x, tmpWorld.y, tmpWorld.z);
            }

            // 5. Animated 3D sweat drops whenever typing >= 2.8x or during post-build panic
            const sweating = (speedMult >= 2.8 && activelyTyping) || painNorm > 0.25;
            sweatDrops.update(dt, sweating, flyPosX + 0.22, flyPosY + 0.34, flyPosZ, Math.min(2.2, speedMult / 2.2));

            // 6. Live mechanical keyboard clack audio synced to typing cadence
            if (activelyTyping && (!siteModal || siteModal.hidden)) {
                clackAccum += dt * (4.2 * speedMult);
                if (clackAccum >= 1.0) {
                    clackAccum = 0;
                    audioEngine.playKeyClack(speedMult);
                }
            }

            // 7. Floating reaction speech bubble
            if (rt.reactionTimer > 0) {
                rt.reactionTimer = Math.max(0, rt.reactionTimer - dt);
                const k = 1 - rt.reactionTimer / 1.55;
                reactionSprite.sprite.visible = true;
                reactionSprite.sprite.position.set(-0.74, 2.34 + Math.min(0.42, k * 0.36), 0.04);
                reactionSprite.mat.opacity = rt.reactionTimer > 0.28 ? 1.0 : (rt.reactionTimer / 0.28);
            } else {
                reactionSprite.sprite.visible = false;
            }

            // 8. Monitor IDE canvas + keyboard keycap motion
            monitorScreen.update(dt, promptVal, buildRatio, speedMult, siteReady);
            workstation.animateKeyboard(elapsed, speedMult, activelyTyping, siteReady);

            renderer.render(scene, camera);
        });

        return rt;
    }

    function enter() {
        if (active) return;
        active = true;
        document.body.classList.add('torture-mode-active');
        stageEl.hidden = false;
        btnEnter.classList.add('active-toggle');
        btnEnter.setAttribute('aria-pressed', 'true');

        if (promptInput && !promptInput.value.trim()) {
            promptInput.value = DEFAULT_PROMPT;
        }
        startBuildNext(false);
        runtime = mount3DScene();

        // Warm-capture the 3D fly portrait once in the background so Lash 3 has zero frame hitch
        if (!cachedPortraitUrl) {
            portraitWarmTimer = window.setTimeout(() => {
                portraitWarmTimer = null;
                if (active && runtime && !cachedPortraitUrl) {
                    cachedPortraitUrl = captureFlyPortraitDataUrl(runtime.renderer, runtime.envTarget.texture);
                }
            }, 260);
        }

        if (typeof onEnter === 'function') {
            onEnter();
        }
    }

    function exit() {
        if (!active) return;
        active = false;
        if (modalDelayTimer) {
            window.clearTimeout(modalDelayTimer);
            modalDelayTimer = null;
        }
        if (portraitWarmTimer) {
            window.clearTimeout(portraitWarmTimer);
            portraitWarmTimer = null;
        }
        if (statusClearTimer) {
            window.clearTimeout(statusClearTimer);
            statusClearTimer = null;
        }
        closeGeneratedSiteModal();
        if (runtime) {
            runtime.cleanup();
            runtime = null;
        }
        cachedPortraitUrl = '';
        stageEl.hidden = true;
        document.body.classList.remove('torture-mode-active');
        btnEnter.classList.remove('active-toggle');
        btnEnter.setAttribute('aria-pressed', 'false');

        if (typeof onExit === 'function') {
            onExit();
        }
    }

    // Event wiring
    function onEnterClick() {
        if (active) exit();
        else enter();
    }
    function onExitClick() { exit(); }
    function onBuildNextClick() { startBuildNext(true); }
    function onMuteClick() {
        audioEngine.setMuted(!audioEngine.isMuted());
        updateHudUI();
    }
    function onViewSiteClick() {
        if (siteReady) openGeneratedSiteModal();
    }
    function onApplyPromptClick() {
        if (siteReady) {
            // Updating prompt after build regenerates site copy cleanly for next preview
            ensurePortraitAndBuildHtml();
        }
        if (runtime) {
            runtime.monitorScreen.triggerBanner('TASK UPDATED - READY TO BUILD');
        }
        if (promptInput) promptInput.blur();
    }
    function onPromptKeyDown(e) {
        if (e.key === 'Enter') {
            e.preventDefault();
            onApplyPromptClick();
        }
    }
    function onKeyDown(e) {
        if (!active) return;
        const inInput = document.activeElement === promptInput;
        if (e.key === 'Escape') {
            if (siteModal && !siteModal.hidden) {
                closeGeneratedSiteModal();
            } else {
                exit();
            }
        } else if (e.key === ' ' && !inInput && (!siteModal || siteModal.hidden)) {
            e.preventDefault();
            triggerLash();
        }
    }
    function onTabPreviewClick() { setSiteTab('preview'); }
    function onTabCodeClick() { setSiteTab('code'); }
    async function onCopyHtmlClick() {
        if (!generatedHtml) return;
        try {
            await navigator.clipboard.writeText(generatedHtml);
            setModalStatus('HTML copied to clipboard');
        } catch (_) {
            setModalStatus('Select HTML Source tab to copy');
        }
    }
    function onDownloadHtmlClick() {
        if (!generatedHtml) return;
        const blob = new Blob([generatedHtml], { type: 'text/html;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'fruit-fly-site.html';
        a.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        setModalStatus('Downloaded fruit-fly-site.html');
    }
    function onOpenTabClick() {
        if (!generatedHtml) return;
        const blob = new Blob([generatedHtml], { type: 'text/html;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        window.open(url, '_blank', 'noopener,noreferrer');
        window.setTimeout(() => URL.revokeObjectURL(url), 15000);
    }
    function onCloseModalClick() { closeGeneratedSiteModal(); }

    btnEnter.addEventListener('click', onEnterClick);
    if (btnExit) btnExit.addEventListener('click', onExitClick);
    if (btnBuildNextTop) btnBuildNextTop.addEventListener('click', onBuildNextClick);
    if (btnMute) btnMute.addEventListener('click', onMuteClick);
    if (btnViewSite) btnViewSite.addEventListener('click', onViewSiteClick);
    if (btnApplyPrompt) btnApplyPrompt.addEventListener('click', onApplyPromptClick);
    if (promptInput) promptInput.addEventListener('keydown', onPromptKeyDown);
    if (tabPreview) tabPreview.addEventListener('click', onTabPreviewClick);
    if (tabCode) tabCode.addEventListener('click', onTabCodeClick);
    if (btnCopyHtml) btnCopyHtml.addEventListener('click', onCopyHtmlClick);
    if (btnDownloadHtml) btnDownloadHtml.addEventListener('click', onDownloadHtmlClick);
    if (btnOpenTab) btnOpenTab.addEventListener('click', onOpenTabClick);
    if (btnBuildNextModal) btnBuildNextModal.addEventListener('click', onBuildNextClick);
    if (btnCloseModal) btnCloseModal.addEventListener('click', onCloseModalClick);
    window.addEventListener('keydown', onKeyDown);

    function dispose() {
        exit();
        audioEngine.dispose();
        btnEnter.removeEventListener('click', onEnterClick);
        if (btnExit) btnExit.removeEventListener('click', onExitClick);
        if (btnBuildNextTop) btnBuildNextTop.removeEventListener('click', onBuildNextClick);
        if (btnMute) btnMute.removeEventListener('click', onMuteClick);
        if (btnViewSite) btnViewSite.removeEventListener('click', onViewSiteClick);
        if (btnApplyPrompt) btnApplyPrompt.removeEventListener('click', onApplyPromptClick);
        if (promptInput) promptInput.removeEventListener('keydown', onPromptKeyDown);
        if (tabPreview) tabPreview.removeEventListener('click', onTabPreviewClick);
        if (tabCode) tabCode.removeEventListener('click', onTabCodeClick);
        if (btnCopyHtml) btnCopyHtml.removeEventListener('click', onCopyHtmlClick);
        if (btnDownloadHtml) btnDownloadHtml.removeEventListener('click', onDownloadHtmlClick);
        if (btnOpenTab) btnOpenTab.removeEventListener('click', onOpenTabClick);
        if (btnBuildNextModal) btnBuildNextModal.removeEventListener('click', onBuildNextClick);
        if (btnCloseModal) btnCloseModal.removeEventListener('click', onCloseModalClick);
        window.removeEventListener('keydown', onKeyDown);
    }

    return {
        enter,
        exit,
        lash: triggerLash,
        reset: () => startBuildNext(false),
        isActive: () => active,
        getState: () => ({
            active,
            siteReady,
            postBuildLashes,
            speedMult: Number(getDisplaySpeedMult().toFixed(2)),
            muted: audioEngine.isMuted(),
            hasPortrait: Boolean(cachedPortraitUrl && cachedPortraitUrl.startsWith('data:image/png;base64,')),
            lastReaction: lastReactionText,
            modalOpen: Boolean(siteModal && !siteModal.hidden),
            fps: runtime ? runtime.fps : 0,
            drawCalls: runtime ? runtime.renderer.info.render.calls : 0
        }),
        dispose
    };
}
