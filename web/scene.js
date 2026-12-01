import * as THREE from 'three';
import { OrbitControls } from './vendor/OrbitControls.js';
import { GLTFLoader } from './vendor/GLTFLoader.js';
import { MeshoptDecoder } from './vendor/meshopt_decoder.module.js';
import { RoomEnvironment } from './vendor/RoomEnvironment.js';
import { createFlyRig } from './flyMesh.js';

const ARENA_SIZE = 32;
const ELEVATION_DEG = 30;
const ELEVATION_RAD = THREE.MathUtils.degToRad(ELEVATION_DEG);
const DEFAULT_DIST = 26.5;
const DEFAULT_AZIMUTH_RAD = THREE.MathUtils.degToRad(-24);

const STIMULUS_COLORS = {
    PREDATOR_SHADOW: 0xef4444,
    THERMAL_SPIKE: 0xf97316,
    LIGHT_FLASH: 0xfacc15,
    ODOR_PLUME: 0x84cc16
};

/**
 * Generates a fine procedural wood-fiber grain bump texture (0 KB on disk) so the raking
 * studio key light catches genuine tactile relief across the wooden stump surface.
 */
function createWoodGrainBumpTexture() {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, 256, 256);

    for (let y = 0; y < 256; y++) {
        const wave = Math.sin(y * 0.24) * 14 + Math.sin(y * 0.67) * 7;
        const v = Math.max(0, Math.min(255, Math.round(128 + wave)));
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(0, y, 256, 1);
    }
    let seed = 42069;
    const rand = () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
    };
    for (let i = 0; i < 320; i++) {
        const x = rand() * 256;
        const y = rand() * 256;
        const len = 12 + rand() * 34;
        const shade = rand() > 0.5 ? 152 : 102;
        ctx.strokeStyle = `rgba(${shade},${shade},${shade},0.28)`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + len, y + (rand() - 0.5) * 3);
        ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 3);
    return tex;
}

/**
 * Generates a whisper-soft radial edge vignette texture (transparent center, softly darkened
 * outer rim) so the center arena feels gently highlighted on the wooden stump tabletop.
 */
function createTabletopVignetteTexture() {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(128, 128, 32, 128, 128, 126);
    g.addColorStop(0.0, 'rgba(18, 11, 5, 0.0)');
    g.addColorStop(0.55, 'rgba(18, 11, 5, 0.05)');
    g.addColorStop(0.84, 'rgba(18, 11, 5, 0.18)');
    g.addColorStop(1.0, 'rgba(18, 11, 5, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    return new THREE.CanvasTexture(c);
}

/**
 * Generates a soft radial contact-shadow decal texture (0 KB on disk) to visually
 * seat tabletop props firmly onto the wooden stump surface.
 */
function createContactShadowTexture() {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(64, 64, 14, 64, 64, 60);
    g.addColorStop(0.0, 'rgba(22, 13, 6, 0.58)');
    g.addColorStop(0.55, 'rgba(22, 13, 6, 0.28)');
    g.addColorStop(1.0, 'rgba(22, 13, 6, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
}

/**
 * Floating world-space badge for active, queued, and danger-memory markers.
 */
function createStimulusLabelSprite(text, hexColor) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 64;
    const ctx = c.getContext('2d');

    ctx.fillStyle = 'rgba(11, 17, 29, 0.90)';
    ctx.strokeStyle = '#' + hexColor.toString(16).padStart(6, '0');
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(6, 8, 244, 48, 12);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 21px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 128, 33);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(2.7, 0.68, 1);
    return { sprite, tex, mat };
}

/**
 * Builds wood-harmonized, physically shaded tabletop props seated flush at y = 0:
 * - GLASS: Tall borosilicate drinking glass with cool aqua-slate water & meniscus
 * - JUG:   Smoked-amber apothecary honey jar with golden honey, brass collar & cork lid
 * - DISH:  Satin sage-cream stoneware ceramic food bowl with amber nectar & fruit wedges
 */
function buildTabletopObstacle(obs, contactShadowTex, disposables) {
    const g = new THREE.Group();
    g.name = `Prop_${obs.id}`;
    const track = (x) => { disposables.push(x); return x; };

    // Grounded contact shadow decal directly beneath every prop
    const aoMat = track(new THREE.MeshBasicMaterial({
        map: contactShadowTex,
        transparent: true,
        opacity: 0.68,
        depthWrite: false
    }));
    const aoPlane = new THREE.Mesh(track(new THREE.PlaneGeometry(obs.radius * 2.55, obs.radius * 2.55)), aoMat);
    aoPlane.rotation.x = -Math.PI / 2;
    aoPlane.position.y = 0.014;
    g.add(aoPlane);

    if (obs.kind === 'GLASS') {
        const r = obs.radius;
        const h = obs.height;

        // Clear optical borosilicate glass harmonized to toasted-walnut wood (zero milky bottom)
        const clearGlassMat = track(new THREE.MeshPhysicalMaterial({
            color: 0xd8e6ef,
            transparent: true,
            opacity: 0.26,
            roughness: 0.05,
            metalness: 0.03,
            clearcoat: 1.0,
            clearcoatRoughness: 0.04,
            reflectivity: 0.92,
            side: THREE.FrontSide
        }));
        const heavyBaseMat = track(new THREE.MeshPhysicalMaterial({
            color: 0xc4d8e4,
            transparent: true,
            opacity: 0.24,
            roughness: 0.04,
            metalness: 0.04,
            clearcoat: 1.0,
            depthWrite: false
        }));
        const waterMat = track(new THREE.MeshPhysicalMaterial({
            color: 0x5ca4be,
            transparent: true,
            opacity: 0.26,
            roughness: 0.06,
            metalness: 0.02,
            clearcoat: 0.8,
            depthWrite: false
        }));
        const rimMat = track(new THREE.MeshPhysicalMaterial({
            color: 0xe2eef5,
            transparent: true,
            opacity: 0.58,
            roughness: 0.06,
            metalness: 0.10,
            clearcoat: 1.0
        }));

        const pts = [
            new THREE.Vector2(0.0, 0.0),
            new THREE.Vector2(r * 0.78, 0.0),
            new THREE.Vector2(r * 0.83, 0.42),
            new THREE.Vector2(r * 0.98, h - 0.12),
            new THREE.Vector2(r * 1.0, h),
            new THREE.Vector2(r * 0.92, h),
            new THREE.Vector2(r * 0.75, 0.44),
            new THREE.Vector2(0.0, 0.44)
        ];
        const glassMesh = new THREE.Mesh(track(new THREE.LatheGeometry(pts, 32)), clearGlassMat);
        glassMesh.castShadow = true;
        glassMesh.receiveShadow = true;
        g.add(glassMesh);

        // Weighted thick glass bottom puck
        const baseMesh = new THREE.Mesh(track(new THREE.CylinderGeometry(r * 0.77, r * 0.75, 0.38, 28)), heavyBaseMat);
        baseMesh.position.y = 0.20;
        g.add(baseMesh);

        // Cool-aqua water volume + glossy top meniscus
        const waterH = h * 0.58;
        const waterMesh = new THREE.Mesh(track(new THREE.CylinderGeometry(r * 0.87, r * 0.75, waterH, 28)), waterMat);
        waterMesh.position.y = 0.44 + waterH * 0.5;
        g.add(waterMesh);

        const meniscusGeo = track(new THREE.TorusGeometry(r * 0.85, 0.032, 8, 28));
        meniscusGeo.rotateX(Math.PI / 2);
        const meniscus = new THREE.Mesh(meniscusGeo, rimMat);
        meniscus.position.y = 0.44 + waterH;
        g.add(meniscus);

        const rimGeo = track(new THREE.TorusGeometry(r * 0.96, 0.042, 8, 32));
        rimGeo.rotateX(Math.PI / 2);
        const rim = new THREE.Mesh(rimGeo, rimMat);
        rim.position.y = h;
        g.add(rim);
    } else if (obs.kind === 'JUG') {
        // Warm smoked-amber Apothecary Honey Jar with brass collar & dark natural cork lid
        const r = obs.radius;
        const h = obs.height;

        const jarGlassMat = track(new THREE.MeshPhysicalMaterial({
            color: 0xc8b496,
            transparent: true,
            opacity: 0.30,
            roughness: 0.08,
            metalness: 0.04,
            clearcoat: 0.90,
            clearcoatRoughness: 0.08,
            reflectivity: 0.88
        }));
        const honeyMat = track(new THREE.MeshPhysicalMaterial({
            color: 0x8e4a0c,
            emissive: 0x331402,
            emissiveIntensity: 0.12,
            transparent: true,
            opacity: 0.80,
            roughness: 0.16,
            metalness: 0.03,
            clearcoat: 0.80
        }));
        const brassMat = track(new THREE.MeshStandardMaterial({
            color: 0x7e6138,
            roughness: 0.36,
            metalness: 0.70
        }));
        const corkMat = track(new THREE.MeshStandardMaterial({
            color: 0x45301c,
            roughness: 0.90,
            metalness: 0.02
        }));

        const jarTop = h * 0.88;
        const pts = [
            new THREE.Vector2(0.0, 0.0),
            new THREE.Vector2(r * 0.78, 0.0),
            new THREE.Vector2(r * 0.96, h * 0.14),
            new THREE.Vector2(r * 0.98, h * 0.58),
            new THREE.Vector2(r * 0.84, h * 0.70),
            new THREE.Vector2(r * 0.56, h * 0.76),
            new THREE.Vector2(r * 0.58, jarTop),
            new THREE.Vector2(r * 0.50, jarTop),
            new THREE.Vector2(r * 0.48, h * 0.76),
            new THREE.Vector2(r * 0.88, h * 0.58),
            new THREE.Vector2(r * 0.74, 0.22),
            new THREE.Vector2(0.0, 0.22)
        ];
        const jarMesh = new THREE.Mesh(track(new THREE.LatheGeometry(pts, 32)), jarGlassMat);
        jarMesh.castShadow = true;
        jarMesh.receiveShadow = true;
        g.add(jarMesh);

        // Rich golden honey fill inside jar belly
        const honeyH = h * 0.50;
        const honeyMesh = new THREE.Mesh(track(new THREE.CylinderGeometry(r * 0.86, r * 0.82, honeyH, 28)), honeyMat);
        honeyMesh.position.y = 0.25 + honeyH * 0.5;
        g.add(honeyMesh);

        // Aged brass neck collar ring
        const collarMesh = new THREE.Mesh(track(new THREE.CylinderGeometry(r * 0.61, r * 0.61, h * 0.09, 28)), brassMat);
        collarMesh.position.y = h * 0.83;
        collarMesh.castShadow = true;
        g.add(collarMesh);

        // Natural matte cork stopper lid (flat perchable top at exact y = h)
        const corkH = h * 0.14;
        const corkMesh = new THREE.Mesh(track(new THREE.CylinderGeometry(r * 0.55, r * 0.51, corkH, 24)), corkMat);
        corkMesh.position.y = h - corkH * 0.5;
        corkMesh.castShadow = true;
        corkMesh.receiveShadow = true;
        g.add(corkMesh);

        // Subtle curved glass shoulder highlight ring
        const shoulderGeo = track(new THREE.TorusGeometry(r * 0.57, 0.036, 8, 28));
        shoulderGeo.rotateX(Math.PI / 2);
        const shoulder = new THREE.Mesh(shoulderGeo, brassMat);
        shoulder.position.y = h * 0.88;
        g.add(shoulder);
    } else {
        // Satin-glazed Sage-Cream Stoneware Ceramic Food Bowl with amber nectar & fruit wedges
        const r = obs.radius;
        const h = obs.height;

        const ceramicOuterMat = track(new THREE.MeshPhysicalMaterial({
            color: 0xb5ad9f,
            roughness: 0.42,
            metalness: 0.02,
            clearcoat: 0.30,
            clearcoatRoughness: 0.30
        }));
        const ceramicInnerMat = track(new THREE.MeshPhysicalMaterial({
            color: 0xcbc3b4,
            roughness: 0.36,
            metalness: 0.02,
            clearcoat: 0.38,
            clearcoatRoughness: 0.24
        }));
        const footMat = track(new THREE.MeshStandardMaterial({
            color: 0x6b4028,
            roughness: 0.86,
            metalness: 0.02
        }));
        const nectarMat = track(new THREE.MeshPhysicalMaterial({
            color: 0xb86c12,
            emissive: 0x4a1d04,
            emissiveIntensity: 0.14,
            roughness: 0.14,
            metalness: 0.03,
            clearcoat: 0.86
        }));

        // Unglazed warm terracotta ceramic base foot
        const footMesh = new THREE.Mesh(track(new THREE.CylinderGeometry(r * 0.72, r * 0.68, 0.12, 28)), footMat);
        footMesh.position.y = 0.06;
        footMesh.castShadow = true;
        footMesh.receiveShadow = true;
        g.add(footMesh);

        // Curved stoneware bowl shell with generous rounded perchable rim at exact y = h
        const pts = [
            new THREE.Vector2(0.0, 0.10),
            new THREE.Vector2(r * 0.72, 0.10),
            new THREE.Vector2(r * 0.94, h * 0.45),
            new THREE.Vector2(r * 1.0, h * 0.90),
            new THREE.Vector2(r * 0.96, h),
            new THREE.Vector2(r * 0.86, h),
            new THREE.Vector2(r * 0.82, h * 0.84),
            new THREE.Vector2(r * 0.66, 0.26),
            new THREE.Vector2(0.0, 0.26)
        ];
        const bowlMesh = new THREE.Mesh(track(new THREE.LatheGeometry(pts, 36)), ceramicOuterMat);
        bowlMesh.castShadow = true;
        bowlMesh.receiveShadow = true;
        g.add(bowlMesh);

        // Warm cream glazed interior liner disc
        const innerBed = new THREE.Mesh(track(new THREE.CylinderGeometry(r * 0.72, r * 0.64, 0.08, 28)), ceramicInnerMat);
        innerBed.position.y = 0.29;
        innerBed.receiveShadow = true;
        g.add(innerBed);

        // Glossy golden-amber nectar pool inside bowl
        const nectarPool = new THREE.Mesh(track(new THREE.CylinderGeometry(r * 0.64, r * 0.60, 0.09, 24)), nectarMat);
        nectarPool.position.y = 0.35;
        g.add(nectarPool);

        // 3 natural muted fruit wedges resting in the nectar bowl (warm persimmon & honey-gold)
        const fruitColors = [0xc66c44, 0xcca038, 0xb85e3c];
        for (let f = 0; f < 3; f++) {
            const fMat = track(new THREE.MeshStandardMaterial({
                color: fruitColors[f],
                roughness: 0.42,
                metalness: 0.02
            }));
            const fGeo = track(new THREE.SphereGeometry(r * 0.22, 12, 8, 0, Math.PI));
            const wedge = new THREE.Mesh(fGeo, fMat);
            const ang = f * 2.15 + 0.4;
            wedge.position.set(Math.cos(ang) * r * 0.28, 0.42, Math.sin(ang) * r * 0.28);
            wedge.rotation.set(0.35, ang + 0.8, 0.25);
            wedge.scale.set(1.15, 0.58, 0.78);
            wedge.castShadow = true;
            g.add(wedge);
        }
    }

    g.position.set(obs.cx, 0, obs.cz);
    return g;
}

/**
 * Animated 3D sensory stimulus objects (Odor Plume, Predator Shadow, Thermal Spike, Light Flash).
 */
function buildStimulusVisual(stim, isActive) {
    const group = new THREE.Group();
    const colorHex = STIMULUS_COLORS[stim.type] || 0x38bdf8;
    const disposables = [];
    const particles = [];
    const track = (obj) => { disposables.push(obj); return obj; };

    const baseRadius = isActive ? 1.25 : 0.85;
    const ringGeo = track(new THREE.RingGeometry(baseRadius * 0.78, baseRadius, 32));
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = track(new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: isActive ? 0.90 : 0.60,
        side: THREE.DoubleSide,
        depthWrite: false
    }));
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.position.y = 0.045;
    group.add(ringMesh);

    let overheadObj = null;
    let beamCone = null;

    if (stim.type === 'ODOR_PLUME') {
        const dishGeo = track(new THREE.CylinderGeometry(0.46, 0.52, 0.12, 18));
        const dishMat = track(new THREE.MeshStandardMaterial({
            color: 0x365214,
            emissive: 0x568a0c,
            emissiveIntensity: 0.52,
            roughness: 0.34
        }));
        const dish = new THREE.Mesh(dishGeo, dishMat);
        dish.position.y = 0.07;
        group.add(dish);

        const puffGeo = track(new THREE.SphereGeometry(0.22, 9, 7));
        const puffMat = track(new THREE.MeshBasicMaterial({
            color: 0x95cc38,
            transparent: true,
            opacity: 0.34,
            depthWrite: false
        }));
        for (let i = 0; i < 14; i++) {
            const puff = new THREE.Mesh(puffGeo, puffMat);
            group.add(puff);
            particles.push({
                mesh: puff,
                angle: (i / 14) * Math.PI * 4.0,
                phase: i / 14,
                speed: 0.42 + (i % 4) * 0.07,
                maxH: 3.4,
                spread: 0.88
            });
        }
    } else if (stim.type === 'PREDATOR_SHADOW') {
        const discGeo = track(new THREE.CircleGeometry(1.50, 28));
        discGeo.rotateX(-Math.PI / 2);
        const discMat = track(new THREE.MeshBasicMaterial({
            color: 0x050204,
            transparent: true,
            opacity: 0.58,
            depthWrite: false
        }));
        const shadowDisc = new THREE.Mesh(discGeo, discMat);
        shadowDisc.position.y = 0.03;
        group.add(shadowDisc);

        const coneGeo = track(new THREE.ConeGeometry(1.42, 5.2, 22, 1, true));
        const coneMat = track(new THREE.MeshBasicMaterial({
            color: 0xd93838,
            transparent: true,
            opacity: isActive ? 0.16 : 0.08,
            side: THREE.DoubleSide,
            depthWrite: false
        }));
        beamCone = new THREE.Mesh(coneGeo, coneMat);
        beamCone.position.y = 2.65;
        group.add(beamCone);

        const predGroup = new THREE.Group();
        const wingShape = new THREE.Shape();
        wingShape.moveTo(0, 1.05);
        wingShape.lineTo(1.55, -0.32);
        wingShape.lineTo(0.42, -0.18);
        wingShape.lineTo(0, -0.82);
        wingShape.lineTo(-0.42, -0.18);
        wingShape.lineTo(-1.55, -0.32);
        wingShape.closePath();
        const predGeo = track(new THREE.ShapeGeometry(wingShape));
        predGeo.rotateX(-Math.PI / 2);
        const predMat = track(new THREE.MeshStandardMaterial({
            color: 0x18090c,
            emissive: 0x851818,
            emissiveIntensity: 0.42,
            roughness: 0.34,
            side: THREE.DoubleSide
        }));
        predGroup.add(new THREE.Mesh(predGeo, predMat));
        predGroup.position.y = 5.3;
        group.add(predGroup);
        overheadObj = predGroup;
    } else if (stim.type === 'THERMAL_SPIKE') {
        const coilGeo = track(new THREE.CylinderGeometry(0.40, 0.52, 0.62, 18));
        const coilMat = track(new THREE.MeshStandardMaterial({
            color: 0x722810,
            emissive: 0xde6414,
            emissiveIntensity: 0.82,
            roughness: 0.30
        }));
        const coil = new THREE.Mesh(coilGeo, coilMat);
        coil.position.y = 0.32;
        group.add(coil);

        const emberGeo = track(new THREE.OctahedronGeometry(0.11, 0));
        const emberMat = track(new THREE.MeshBasicMaterial({
            color: 0xe68436,
            transparent: true,
            opacity: 0.72
        }));
        for (let i = 0; i < 14; i++) {
            const ember = new THREE.Mesh(emberGeo, emberMat);
            group.add(ember);
            particles.push({ mesh: ember, angle: i * 1.3, phase: i / 14, speed: 0.72, maxH: 3.2, spread: 0.60 });
        }
    } else {
        const glareGeo = track(new THREE.CircleGeometry(1.30, 28));
        glareGeo.rotateX(-Math.PI / 2);
        const glareMat = track(new THREE.MeshBasicMaterial({
            color: 0xeadc7a,
            transparent: true,
            opacity: 0.30,
            depthWrite: false
        }));
        const glare = new THREE.Mesh(glareGeo, glareMat);
        glare.position.y = 0.032;
        group.add(glare);

        const beamGeo = track(new THREE.ConeGeometry(1.45, 6.4, 22, 1, true));
        const beamMat = track(new THREE.MeshBasicMaterial({
            color: 0xe2bc1c,
            transparent: true,
            opacity: isActive ? 0.19 : 0.10,
            side: THREE.DoubleSide,
            depthWrite: false
        }));
        beamCone = new THREE.Mesh(beamGeo, beamMat);
        beamCone.position.y = 3.2;
        group.add(beamCone);

        const bulbGeo = track(new THREE.SphereGeometry(0.26, 12, 10));
        const bulbMat = track(new THREE.MeshBasicMaterial({ color: 0xfef9c3 }));
        overheadObj = new THREE.Mesh(bulbGeo, bulbMat);
        overheadObj.position.y = 6.3;
        group.add(overheadObj);
    }

    const shortName = stim.type.replace('_SHADOW', '').replace('_PLUME', '').replace('_SPIKE', '').replace('_FLASH', '');
    const labelStr = `${isActive ? 'ACTIVE ' : ''}${shortName} (P${stim.priority})`;
    const label = createStimulusLabelSprite(labelStr, colorHex);
    label.sprite.position.y = stim.type === 'PREDATOR_SHADOW' ? 6.3 : 4.1;
    group.add(label.sprite);

    group.position.set(stim.gx + 0.5, 0, stim.gz + 0.5);

    function animate(elapsed) {
        const pulse = 1.0 + Math.sin(elapsed * (isActive ? 5.2 : 3.0)) * 0.11;
        ringMesh.scale.setScalar(pulse);

        for (let i = 0; i < particles.length; i++) {
            const p = particles[i];
            const t = (p.phase + elapsed * p.speed) % 1.0;
            const radius = 0.18 + t * p.spread;
            p.mesh.position.set(
                Math.cos(p.angle + elapsed * 1.4) * radius,
                0.22 + t * p.maxH,
                Math.sin(p.angle + elapsed * 1.4) * radius
            );
            const s = 0.45 + Math.sin(t * Math.PI) * 0.88;
            p.mesh.scale.setScalar(s);
        }

        if (overheadObj && stim.type === 'PREDATOR_SHADOW') {
            overheadObj.position.y = 5.0 + Math.sin(elapsed * 4.5) * 0.42;
            overheadObj.rotation.y = elapsed * 1.4;
        }
        if (beamCone) {
            beamCone.rotation.y = elapsed * 0.5;
        }
    }

    function dispose() {
        label.tex.dispose();
        label.mat.dispose();
        for (const d of disposables) d.dispose();
    }

    return { group, stim, isActive, animate, dispose };
}

/**
 * Builds a smooth warm-slate studio backdrop gradient dome (single lightweight sphere).
 */
function buildStudioBackdrop(scene, disposables) {
    const geo = new THREE.SphereGeometry(120, 24, 16);
    const pos = geo.attributes.position;
    const cols = new Float32Array(pos.count * 3);
    const topCol = new THREE.Color(0x090d13);
    const midCol = new THREE.Color(0x131922);
    const botCol = new THREE.Color(0x0d1016);
    const tmp = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
        const ny = THREE.MathUtils.clamp(pos.getY(i) / 120, -1, 1);
        if (ny >= 0) {
            tmp.copy(midCol).lerp(topCol, Math.pow(ny, 0.72));
        } else {
            tmp.copy(midCol).lerp(botCol, Math.pow(-ny, 0.65));
        }
        cols[i * 3] = tmp.r;
        cols[i * 3 + 1] = tmp.g;
        cols[i * 3 + 2] = tmp.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    const mat = new THREE.MeshBasicMaterial({
        vertexColors: true,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false
    });
    const dome = new THREE.Mesh(geo, mat);
    dome.position.set(16, 0, 16);
    scene.add(dome);
    disposables.push(geo, mat);
    return dome;
}

/**
 * 3D Wooden Stump Tabletop Arena Controller (Three.js r187).
 * Loads optimized stump-table.glb offline, enforces exact 72-sector live-edge
 * contour boundaries, renders wood-harmonized Glass / Honey Jar / Ceramic Food Bowl,
 * procedural RoomEnvironment IBL, Follow Fly & 30-deg Lock cameras, and High/Eco quality.
 */
export function createArenaScene(canvas, { onFloorClick, onDangerCellShiftClick }) {
    const sceneDisposables = [];
    const track = (x) => { sceneDisposables.push(x); return x; };

    let qualityMode = 'high';

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.toneMapping = THREE.AgXToneMapping;
    renderer.toneMappingExposure = 0.88;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b1017);
    scene.fog = new THREE.FogExp2(0x0d121a, 0.0072);

    buildStudioBackdrop(scene, sceneDisposables);

    // Procedural RoomEnvironment IBL (0 KB asset cost) tuned calm for filmic glass & chitin speculars
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.46;
    roomEnv.dispose();
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(44, window.innerWidth / window.innerHeight, 0.1, 240);

    // Calibrated 3-Point Filmic Studio Lighting (raking key + restrained fill + crisp cool rim)
    const hemiLight = new THREE.HemisphereLight(0xb4c8df, 0x382618, 0.48);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xf6e9d7, 1.78);
    keyLight.position.set(30, 25, 23);
    keyLight.target.position.set(16, 0, 16);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 6;
    keyLight.shadow.camera.far = 84;
    keyLight.shadow.camera.left = -19;
    keyLight.shadow.camera.right = 19;
    keyLight.shadow.camera.top = 19;
    keyLight.shadow.camera.bottom = -19;
    keyLight.shadow.bias = -0.0004;
    keyLight.shadow.normalBias = 0.025;
    scene.add(keyLight);
    scene.add(keyLight.target);

    const rimLight = new THREE.DirectionalLight(0x8fb4dc, 0.56);
    rimLight.position.set(-10, 18, -8);
    scene.add(rimLight);

    // Shared offline GLTFLoader with Meshopt decoder
    const gltfLoader = new GLTFLoader();
    gltfLoader.setMeshoptDecoder(MeshoptDecoder);

    // Subtle dark studio ground beneath stump roots (y = -13.45) so the stump stands grounded
    const studioGroundGeo = track(new THREE.CircleGeometry(54, 48));
    studioGroundGeo.rotateX(-Math.PI / 2);
    const studioGroundMat = track(new THREE.MeshStandardMaterial({
        color: 0x10151e,
        roughness: 0.94,
        metalness: 0.04
    }));
    const studioGround = new THREE.Mesh(studioGroundGeo, studioGroundMat);
    studioGround.position.set(16, -13.45, 16);
    studioGround.receiveShadow = true;
    scene.add(studioGround);

    // Instant warm wood fallback disc while stump-table.glb loads (< 30 ms local HTTP)
    const fallbackStumpGeo = track(new THREE.CylinderGeometry(14.0, 13.6, 1.2, 48));
    const fallbackStumpMat = track(new THREE.MeshStandardMaterial({
        color: 0x9c6c42,
        roughness: 0.84,
        metalness: 0.02
    }));
    const fallbackStump = new THREE.Mesh(fallbackStumpGeo, fallbackStumpMat);
    fallbackStump.position.set(16, -0.62, 16);
    fallbackStump.receiveShadow = true;
    scene.add(fallbackStump);

    // Procedural fine wood-fiber bump & whisper-soft peripheral tabletop vignette (0 KB on disk)
    const woodBumpTex = track(createWoodGrainBumpTexture());
    const vignetteTex = track(createTabletopVignetteTexture());
    const vignetteMat = track(new THREE.MeshBasicMaterial({
        map: vignetteTex,
        transparent: true,
        opacity: 1.0,
        depthWrite: false
    }));
    const tabletopVignette = new THREE.Mesh(track(new THREE.CircleGeometry(12.6, 48)), vignetteMat);
    tabletopVignette.rotation.x = -Math.PI / 2;
    tabletopVignette.position.set(16.0, 0.012, 16.0);
    scene.add(tabletopVignette);

    // Load leveled, meshopt + WebP optimized wooden stump table (297 KB)
    let stumpGlbLoaded = false;
    let stumpRoot = null;
    gltfLoader.loadAsync('./assets/stump-table.glb').then((gltf) => {
        stumpRoot = gltf.scene;
        stumpRoot.position.set(16.0, 0.0, 16.0);
        stumpRoot.traverse((obj) => {
            if (obj.isMesh) {
                obj.castShadow = true;
                obj.receiveShadow = true;
                if (obj.material) {
                    obj.material.roughness = 0.89;
                    obj.material.metalness = 0.02;
                    // Modestly darker warm toasted-walnut grade (~24% deeper) so fly & props naturally stand out
                    obj.material.color.setHex(0x9b8673);
                    obj.material.bumpMap = woodBumpTex;
                    obj.material.bumpScale = 0.035;
                    obj.material.needsUpdate = true;
                }
            }
        });
        scene.add(stumpRoot);
        fallbackStump.visible = false;
        stumpGlbLoaded = true;
    }).catch((err) => {
        console.warn('[FlyMAP] Could not load stump-table.glb; keeping fallback slab:', err);
    });

    // Invisible flat tabletop raycast plane at y = 0.0 (clipped strictly to live 72-sector stump contour)
    const rayFloorGeo = track(new THREE.PlaneGeometry(ARENA_SIZE + 4, ARENA_SIZE + 4));
    rayFloorGeo.rotateX(-Math.PI / 2);
    const rayFloorMat = track(new THREE.MeshBasicMaterial({ visible: false }));
    const rayFloorMesh = new THREE.Mesh(rayFloorGeo, rayFloorMat);
    rayFloorMesh.position.set(16, 0, 16);
    scene.add(rayFloorMesh);

    // Tabletop 72-sector polar contour state (hydrated from Java snapshot / default baked radii)
    const tableContour = {
        centerX: 16.0,
        centerZ: 16.0,
        playableRadii: null,
        visualEdgeRadii: null
    };

    function getPlayableRadiusAt(dx, dz) {
        const arr = tableContour.playableRadii;
        if (!arr || arr.length === 0) return 12.8;
        const sectors = arr.length;
        const angle = Math.atan2(dz, dx);
        const norm = (angle + Math.PI) / (Math.PI * 2);
        const scaled = norm * sectors;
        let idx0 = Math.floor(scaled) % sectors;
        if (idx0 < 0) idx0 += sectors;
        const idx1 = (idx0 + 1) % sectors;
        const frac = scaled - Math.floor(scaled);
        return arr[idx0] * (1 - frac) + arr[idx1] * frac;
    }

    function isInsidePlayableContour(x, z, extraInset = 0) {
        const dx = x - tableContour.centerX;
        const dz = z - tableContour.centerZ;
        return Math.hypot(dx, dz) <= Math.max(4, getPlayableRadiusAt(dx, dz) - extraInset);
    }

    // Whisper-subtle live-edge boundary aura (fades in smoothly on hover or when fly approaches bark edge)
    const auraMat = track(new THREE.LineBasicMaterial({
        color: 0xf6ca7a,
        transparent: true,
        opacity: 0.0
    }));
    let auraLine = null;
    let auraGeo = null;
    let pointerOverTable = false;

    function rebuildBoundaryAura() {
        const arr = tableContour.playableRadii;
        if (!arr || arr.length === 0 || auraLine) return;
        const pts = [];
        const n = arr.length;
        for (let i = 0; i <= n; i++) {
            const idx = i % n;
            const ang = -Math.PI + (idx / n) * Math.PI * 2;
            const r = arr[idx] + 0.18;
            pts.push(new THREE.Vector3(
                tableContour.centerX + Math.cos(ang) * r,
                0.042,
                tableContour.centerZ + Math.sin(ang) * r
            ));
        }
        auraGeo = track(new THREE.BufferGeometry().setFromPoints(pts));
        auraLine = new THREE.Line(auraGeo, auraMat);
        scene.add(auraLine);
    }

    // Subtle floating studio dust motes above the wooden stump (1 draw call, hidden in Eco mode)
    const DUST_COUNT = 60;
    const dustPositions = new Float32Array(DUST_COUNT * 3);
    const dustSeeds = new Float32Array(DUST_COUNT * 3);
    for (let i = 0; i < DUST_COUNT; i++) {
        const ang = (i * 2.39996) % (Math.PI * 2);
        const rad = Math.sqrt((i + 0.5) / DUST_COUNT) * 13.0;
        const bx = 16.0 + Math.cos(ang) * rad;
        const by = 0.6 + ((i * 73) % 100) / 100 * 6.8;
        const bz = 16.0 + Math.sin(ang) * rad;
        dustPositions[i * 3] = bx;
        dustPositions[i * 3 + 1] = by;
        dustPositions[i * 3 + 2] = bz;
        dustSeeds[i * 3] = bx;
        dustSeeds[i * 3 + 1] = by;
        dustSeeds[i * 3 + 2] = bz;
    }
    const dustGeo = track(new THREE.BufferGeometry());
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
    const dustMat = track(new THREE.PointsMaterial({
        color: 0xffe8bf,
        size: 0.085,
        transparent: true,
        opacity: 0.34,
        depthWrite: false
    }));
    const dustPoints = new THREE.Points(dustGeo, dustMat);
    scene.add(dustPoints);

    // Grounded contact shadow texture shared by all 3 props
    const contactShadowTex = track(createContactShadowTexture());

    // 3 Color-graded tabletop props (Water Glass, Glass Honey Jar, Ceramic Food Bowl)
    const obstacleGroup = new THREE.Group();
    scene.add(obstacleGroup);
    const obstacleDisposables = [];
    let obstaclesBuilt = false;

    function buildObstaclesFromSnapshot(obstacles) {
        if (obstaclesBuilt || !Array.isArray(obstacles) || obstacles.length === 0) return;
        obstaclesBuilt = true;
        for (const obs of obstacles) {
            obstacleGroup.add(buildTabletopObstacle(obs, contactShadowTex, obstacleDisposables));
        }
    }

    // Translucent contour-clipped SpatialBST Memory Map overlay (lets wood grain shine through!)
    const cellGeo = track(new THREE.CircleGeometry(0.41, 14));
    cellGeo.rotateX(-Math.PI / 2);
    const cellMat = track(new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.18,
        depthWrite: false
    }));
    const mappedCellsMesh = new THREE.InstancedMesh(cellGeo, cellMat, ARENA_SIZE * ARENA_SIZE);
    mappedCellsMesh.count = 0;
    mappedCellsMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(mappedCellsMesh);

    const searchBeaconGeo = track(new THREE.RingGeometry(0.32, 0.50, 4));
    searchBeaconGeo.rotateX(-Math.PI / 2);
    searchBeaconGeo.rotateY(Math.PI / 4);
    const searchBeaconMat = track(new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.95,
        side: THREE.DoubleSide
    }));
    const searchBeacon = new THREE.Mesh(searchBeaconGeo, searchBeaconMat);
    searchBeacon.visible = false;
    searchBeacon.position.y = 0.055;
    scene.add(searchBeacon);

    // Multi-stimulus sensory tether pool (up to 16 simultaneous repulsion / focus lines)
    const MAX_TETHERS = 16;
    const tetherLines = [];
    for (let i = 0; i < MAX_TETHERS; i++) {
        const posArr = new Float32Array(6);
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
        const mat = new THREE.LineBasicMaterial({
            color: 0xef4444,
            transparent: true,
            opacity: 0.72
        });
        const line = new THREE.Line(geo, mat);
        line.visible = false;
        scene.add(line);
        tetherLines.push({ line, geo, mat, posArr });
    }

    // Persistent DANGER_MEMORY floor markers (crimson ring + X + AVOID label)
    const dangerGroup = new THREE.Group();
    scene.add(dangerGroup);
    const dangerMarkers = new Map();

    // Brief avoidance repulsion pulse line when fly steers clear of remembered DANGER_MEMORY
    const avoidPos = new Float32Array(6);
    const avoidGeo = track(new THREE.BufferGeometry());
    avoidGeo.setAttribute('position', new THREE.BufferAttribute(avoidPos, 3));
    const avoidMat = track(new THREE.LineBasicMaterial({
        color: 0xf59e0b,
        transparent: true,
        opacity: 0.88
    }));
    const avoidLine = new THREE.Line(avoidGeo, avoidMat);
    avoidLine.visible = false;
    scene.add(avoidLine);

    function buildDangerMemoryMarker(gx, gz) {
        const g = new THREE.Group();
        const disposables = [];
        const t = (x) => { disposables.push(x); return x; };

        const ringGeo = t(new THREE.RingGeometry(0.66, 0.82, 24));
        ringGeo.rotateX(-Math.PI / 2);
        const ringMat = t(new THREE.MeshBasicMaterial({
            color: 0xef4444,
            transparent: true,
            opacity: 0.68,
            side: THREE.DoubleSide,
            depthWrite: false
        }));
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.position.y = 0.032;
        g.add(ring);

        const crossGeo = t(new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(-0.42, 0.036, -0.42),
            new THREE.Vector3(0.42, 0.036, 0.42),
            new THREE.Vector3(-0.42, 0.036, 0.42),
            new THREE.Vector3(0.42, 0.036, -0.42)
        ]));
        const crossMat = t(new THREE.LineBasicMaterial({
            color: 0xfca5a5,
            transparent: true,
            opacity: 0.82
        }));
        g.add(new THREE.LineSegments(crossGeo, crossMat));

        const lbl = createStimulusLabelSprite(`AVOID (${gx},${gz})`, 0xef4444);
        lbl.sprite.scale.set(2.1, 0.52, 1);
        lbl.sprite.position.y = 0.78;
        g.add(lbl.sprite);

        g.position.set(gx + 0.5, 0, gz + 0.5);
        return {
            group: g,
            gx,
            gz,
            dispose: () => {
                lbl.tex.dispose();
                lbl.mat.dispose();
                for (const d of disposables) d.dispose();
            }
        };
    }

    function syncDangerMemoryMarkers(mappedCells) {
        const nextKeys = new Set();
        for (let i = 0; i < mappedCells.length; i++) {
            const c = mappedCells[i];
            if (c.zoneTag !== 'DANGER_MEMORY') continue;
            const key = `${c.gx},${c.gz}`;
            nextKeys.add(key);
            if (!dangerMarkers.has(key)) {
                const mk = buildDangerMemoryMarker(c.gx, c.gz);
                dangerGroup.add(mk.group);
                dangerMarkers.set(key, mk);
            }
        }
        for (const [k, mk] of dangerMarkers.entries()) {
            if (!nextKeys.has(k)) {
                dangerGroup.remove(mk.group);
                mk.dispose();
                dangerMarkers.delete(k);
            }
        }
    }

    const stimulusGroup = new THREE.Group();
    scene.add(stimulusGroup);
    const activeVisuals = new Map();

    const hoverGeo = track(new THREE.RingGeometry(0.42, 0.52, 24));
    hoverGeo.rotateX(-Math.PI / 2);
    const hoverMat = track(new THREE.MeshBasicMaterial({
        color: 0xfef3c7,
        transparent: true,
        opacity: 0.72,
        depthWrite: false
    }));
    const hoverReticle = new THREE.Mesh(hoverGeo, hoverMat);
    hoverReticle.visible = false;
    hoverReticle.position.y = 0.04;
    scene.add(hoverReticle);

    // Rigged GLB Drosophila fly with skeletal wing + 6-leg IK physics
    const flyRig = createFlyRig(scene, gltfLoader);

    // OrbitControls tuned for both 30-degree overview and close-up Follow Fly inspection
    const controls = new OrbitControls(camera, canvas);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.minDistance = 3.2;
    controls.maxDistance = 34.0;
    controls.minPolarAngle = THREE.MathUtils.degToRad(22);
    controls.maxPolarAngle = THREE.MathUtils.degToRad(78);

    const focusTarget = new THREE.Vector3(16.0, 1.1, 16.0);
    const smoothedFocus = new THREE.Vector3(16.0, 1.1, 16.0);
    const desiredCamOffset = new THREE.Vector3();
    const desiredCamPos = new THREE.Vector3();
    const prevTargetTmp = new THREE.Vector3();
    const deltaTmp = new THREE.Vector3();
    const stimFocusVec = new THREE.Vector3();

    let cameraLockedTo30 = true;
    let followFlyMode = false;

    function computeDefault30Offset(out, dist = DEFAULT_DIST) {
        const horiz = dist * Math.cos(ELEVATION_RAD);
        const vert = dist * Math.sin(ELEVATION_RAD);
        out.set(
            Math.sin(DEFAULT_AZIMUTH_RAD) * horiz,
            vert,
            Math.cos(DEFAULT_AZIMUTH_RAD) * horiz
        );
        return out;
    }

    function snapTo30Camera(cx = 16.0, cz = 16.0) {
        followFlyMode = false;
        cameraLockedTo30 = true;
        smoothedFocus.set(cx, 1.0, cz);
        controls.target.copy(smoothedFocus);
        computeDefault30Offset(desiredCamOffset, DEFAULT_DIST);
        camera.position.copy(smoothedFocus).add(desiredCamOffset);
        camera.lookAt(smoothedFocus);
        controls.update();
    }

    function setFollowMode(enabled) {
        followFlyMode = Boolean(enabled);
        if (followFlyMode) {
            cameraLockedTo30 = false;
        }
    }

    function setQualityMode(mode) {
        qualityMode = mode === 'eco' ? 'eco' : 'high';
        const dpr = qualityMode === 'eco' ? 1.0 : Math.min(window.devicePixelRatio || 1, 1.5);
        renderer.setPixelRatio(dpr);
        const mapSz = qualityMode === 'eco' ? 512 : 1024;
        if (keyLight.shadow.mapSize.x !== mapSz) {
            keyLight.shadow.mapSize.set(mapSz, mapSz);
            if (keyLight.shadow.map) {
                keyLight.shadow.map.dispose();
                keyLight.shadow.map = null;
            }
        }
        dustPoints.visible = qualityMode === 'high';
        return qualityMode;
    }

    snapTo30Camera(16.0, 16.0);

    controls.addEventListener('start', () => {
        cameraLockedTo30 = false;
    });

    let targetPose = {
        x: 16.0, y: 2.0, z: 16.0,
        headingRad: 0.0, velocity: 0.45, wingFreqHz: 210.0,
        behaviorMode: 'EXPLORE', landed: false, surfaceY: 0.0, perchSurface: 'NONE'
    };
    let renderPose = { ...targetPose };
    let currentAccent = '#38BDF8';
    let currentActiveCues = [];
    let currentAvoidedDanger = null;
    let lastEpochId = -1;
    let searchBeaconTimer = 0;

    const dummyObj = new THREE.Object3D();
    const tileColor = new THREE.Color();

    function syncStimulusVisuals(activeCuesList, queued) {
        const nextKeys = new Set();
        const items = [];
        for (let i = 0; i < activeCuesList.length; i++) {
            items.push({ stim: activeCuesList[i], active: true });
        }
        for (let i = 0; i < queued.length; i++) {
            items.push({ stim: queued[i], active: false });
        }

        for (const { stim, active } of items) {
            const k = `${stim.arrivalSeq}:${active ? 'A' : 'Q'}`;
            nextKeys.add(k);
            if (!activeVisuals.has(k)) {
                const vis = buildStimulusVisual(stim, active);
                stimulusGroup.add(vis.group);
                activeVisuals.set(k, vis);
            }
        }

        for (const [k, vis] of activeVisuals.entries()) {
            if (!nextKeys.has(k)) {
                stimulusGroup.remove(vis.group);
                vis.dispose();
                activeVisuals.delete(k);
            }
        }
    }

    function applySnapshot(snap) {
        if (!snap || !snap.fly) return;

        if (snap.tableContour && Array.isArray(snap.tableContour.playableRadii)) {
            tableContour.centerX = snap.tableContour.centerX;
            tableContour.centerZ = snap.tableContour.centerZ;
            tableContour.playableRadii = snap.tableContour.playableRadii;
            tableContour.visualEdgeRadii = snap.tableContour.visualEdgeRadii;
            rebuildBoundaryAura();
        }

        if (snap.obstacles) {
            buildObstaclesFromSnapshot(snap.obstacles);
        }

        const epochChanged = lastEpochId !== -1 && snap.epochId !== lastEpochId;
        lastEpochId = snap.epochId;

        targetPose = {
            x: snap.fly.x,
            y: snap.fly.y,
            z: snap.fly.z,
            headingRad: snap.fly.headingRad,
            velocity: snap.fly.velocity ?? 0.45,
            wingFreqHz: snap.fly.wingFreqHz,
            behaviorMode: snap.fly.behaviorMode,
            landed: Boolean(snap.fly.landed),
            surfaceY: Number.isFinite(snap.fly.surfaceY) ? snap.fly.surfaceY : 0.0,
            perchSurface: snap.fly.perchSurface || 'NONE'
        };
        currentAccent = snap.activeBrainState ? snap.activeBrainState.accentHex : '#38BDF8';
        currentActiveCues = Array.isArray(snap.activeCues) ? snap.activeCues : [];
        currentAvoidedDanger = snap.avoidedDangerCell || null;

        if (epochChanged) {
            renderPose = { ...targetPose };
            flyRig.resetTrail(renderPose.x, renderPose.y, renderPose.z);
            if (cameraLockedTo30) {
                snapTo30Camera(renderPose.x, renderPose.z);
            }
        }

        // Contour-clipped translucent BST memory map discs (preserves wood grain visibility!)
        const cells = snap.mappedCells || [];
        let placed = 0;
        for (let i = 0; i < cells.length && placed < ARENA_SIZE * ARENA_SIZE; i++) {
            const c = cells[i];
            const wx = c.gx + 0.5;
            const wz = c.gz + 0.5;
            if (!isInsidePlayableContour(wx, wz, -0.35)) continue;

            dummyObj.position.set(wx, 0.024, wz);
            dummyObj.updateMatrix();
            mappedCellsMesh.setMatrixAt(placed, dummyObj.matrix);

            if (c.zoneTag === 'DANGER_MEMORY') {
                tileColor.setHex(0xef4444);
            } else if (c.zoneTag === 'OBSTACLE') {
                tileColor.setHex(0x2dd4bf);
            } else if (c.zoneTag === 'ESCAPE_PATH') {
                tileColor.setHex(0xf97316);
            } else if (c.visitCount > 1) {
                tileColor.setHex(0x38bdf8);
            } else {
                tileColor.setHex(0x93c5fd);
            }
            mappedCellsMesh.setColorAt(placed, tileColor);
            placed++;
        }
        mappedCellsMesh.count = placed;
        mappedCellsMesh.instanceMatrix.needsUpdate = true;
        if (mappedCellsMesh.instanceColor) {
            mappedCellsMesh.instanceColor.needsUpdate = true;
        }

        syncDangerMemoryMarkers(cells);
        syncStimulusVisuals(currentActiveCues, snap.queuedStimuli || []);
    }

    function setHeatmapVisible(visible) {
        mappedCellsMesh.visible = Boolean(visible);
    }

    function highlightCell(gx, gz, found) {
        searchBeacon.position.set(gx + 0.5, 0.055, gz + 0.5);
        searchBeaconMat.color.setHex(found ? 0x2dd4bf : 0xf43f5e);
        searchBeacon.visible = true;
        searchBeaconTimer = 4.0;
    }

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPos = null;

    function projectToTableGrid(clientX, clientY) {
        const rect = canvas.getBoundingClientRect();
        pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster.intersectObject(rayFloorMesh, false);
        if (hits.length === 0) return null;
        const p = hits[0].point;
        if (!isInsidePlayableContour(p.x, p.z, 0.0)) return null;
        const gx = Math.floor(p.x);
        const gz = Math.floor(p.z);
        if (gx < 0 || gx >= ARENA_SIZE || gz < 0 || gz >= ARENA_SIZE) return null;
        return { gx, gz };
    }

    function onPointerMove(e) {
        const cell = projectToTableGrid(e.clientX, e.clientY);
        pointerOverTable = Boolean(cell);
        if (cell) {
            hoverReticle.visible = true;
            hoverReticle.position.set(cell.gx + 0.5, 0.04, cell.gz + 0.5);
        } else {
            hoverReticle.visible = false;
        }
    }

    function onPointerLeave() {
        pointerOverTable = false;
        hoverReticle.visible = false;
    }

    function onPointerDown(e) {
        if (e.button === 0) {
            pointerDownPos = { x: e.clientX, y: e.clientY };
        }
    }

    function onPointerUp(e) {
        if (e.button !== 0 || !pointerDownPos) return;
        const moved = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
        pointerDownPos = null;
        if (moved < 6) {
            const cell = projectToTableGrid(e.clientX, e.clientY);
            if (!cell) return;
            if (e.shiftKey && onDangerCellShiftClick) {
                let bestKey = null;
                let bestDist = 2.2;
                for (const mk of dangerMarkers.values()) {
                    const d = Math.hypot(mk.gx - cell.gx, mk.gz - cell.gz);
                    if (d <= bestDist) {
                        bestDist = d;
                        bestKey = mk;
                    }
                }
                if (bestKey) {
                    onDangerCellShiftClick(bestKey.gx, bestKey.gz);
                    return;
                }
            }
            if (onFloorClick) {
                onFloorClick(cell.gx, cell.gz);
            }
        }
    }

    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerleave', onPointerLeave);
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointerup', onPointerUp);

    function onResize() {
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
    }
    window.addEventListener('resize', onResize);

    const timer = new THREE.Timer();
    timer.connect(document);

    let elapsed = 0;
    let frameCount = 0;
    let fpsAccum = 0;
    let currentFps = 60;
    let paused = false;

    function setPaused(value) {
        paused = Boolean(value);
        controls.enabled = !paused;
        if (!paused) {
            timer.update();
        }
    }

    renderer.setAnimationLoop(() => {
        if (paused) return;
        timer.update();
        const dt = Math.min(Math.max(timer.getDelta(), 0.001), 0.1);
        elapsed += dt;
        frameCount++;
        fpsAccum += dt;
        if (fpsAccum >= 0.5) {
            currentFps = Math.round(frameCount / fpsAccum);
            frameCount = 0;
            fpsAccum = 0;
        }

        const poseAlpha = 1 - Math.exp(-14.0 * dt);
        renderPose.x += (targetPose.x - renderPose.x) * poseAlpha;
        renderPose.y += (targetPose.y - renderPose.y) * poseAlpha;
        renderPose.z += (targetPose.z - renderPose.z) * poseAlpha;

        let dHeading = targetPose.headingRad - renderPose.headingRad;
        while (dHeading > Math.PI) dHeading -= Math.PI * 2;
        while (dHeading < -Math.PI) dHeading += Math.PI * 2;
        renderPose.headingRad += dHeading * poseAlpha;
        renderPose.velocity = targetPose.velocity;
        renderPose.wingFreqHz = targetPose.wingFreqHz;
        renderPose.behaviorMode = targetPose.behaviorMode;
        renderPose.landed = targetPose.landed;
        renderPose.surfaceY = targetPose.surfaceY;
        renderPose.perchSurface = targetPose.perchSurface;

        // Primary stimulus vector for sensory head tracking
        let focusCuePos = null;
        for (let i = 0; i < currentActiveCues.length; i++) {
            if (currentActiveCues[i].isPrimary || currentActiveCues[i].isThreat) {
                stimFocusVec.set(
                    currentActiveCues[i].gx + 0.5,
                    currentActiveCues[i].type === 'PREDATOR_SHADOW' ? 2.8 : 1.0,
                    currentActiveCues[i].gz + 0.5
                );
                focusCuePos = stimFocusVec;
                break;
            }
        }

        flyRig.updateFromState(renderPose, currentAccent, dt, focusCuePos);

        // Multi-tether vectors: show repulsion to ALL active threats and primary foraging focus
        let usedTethers = 0;
        const hasThreat = currentActiveCues.some((c) => c.isThreat);
        const flyPos = flyRig.getPosition();
        for (let i = 0; i < currentActiveCues.length && usedTethers < MAX_TETHERS; i++) {
            const cue = currentActiveCues[i];
            const showLine = hasThreat ? cue.isThreat : cue.isPrimary;
            if (!showLine) continue;
            const slot = tetherLines[usedTethers++];
            slot.line.visible = true;
            slot.mat.color.setHex(STIMULUS_COLORS[cue.type] || 0x38bdf8);
            slot.posArr[0] = flyPos.x;
            slot.posArr[1] = flyPos.y;
            slot.posArr[2] = flyPos.z;
            slot.posArr[3] = cue.gx + 0.5;
            slot.posArr[4] = cue.type === 'PREDATOR_SHADOW' ? 2.4 : 1.1;
            slot.posArr[5] = cue.gz + 0.5;
            slot.geo.attributes.position.needsUpdate = true;
        }
        for (let i = usedTethers; i < MAX_TETHERS; i++) {
            tetherLines[i].line.visible = false;
        }

        // Learned aversive memory repulsion indicator
        if (currentAvoidedDanger) {
            avoidLine.visible = true;
            avoidPos[0] = flyPos.x;
            avoidPos[1] = flyPos.y;
            avoidPos[2] = flyPos.z;
            avoidPos[3] = currentAvoidedDanger.gx + 0.5;
            avoidPos[4] = 0.25;
            avoidPos[5] = currentAvoidedDanger.gz + 0.5;
            avoidGeo.attributes.position.needsUpdate = true;
        } else {
            avoidLine.visible = false;
        }

        // Whisper-subtle live-edge contour aura opacity (only visible near edge or when hovering)
        if (auraLine) {
            const fdx = flyPos.x - tableContour.centerX;
            const fdz = flyPos.z - tableContour.centerZ;
            const localR = getPlayableRadiusAt(fdx, fdz);
            const distToRim = Math.max(0, localR - Math.hypot(fdx, fdz));
            const edgeProx = THREE.MathUtils.clamp(1.0 - distToRim / 3.4, 0.0, 1.0);
            const targetOpacity = Math.max(pointerOverTable ? 0.26 : 0.0, edgeProx * 0.42);
            auraMat.opacity += (targetOpacity - auraMat.opacity) * Math.min(1, dt * 6.0);
            auraLine.visible = auraMat.opacity > 0.01;
        }

        // Gentle floating dust motes drift (High quality only)
        if (dustPoints.visible) {
            const dp = dustGeo.attributes.position.array;
            for (let i = 0; i < DUST_COUNT; i++) {
                const i3 = i * 3;
                dp[i3] = dustSeeds[i3] + Math.sin(elapsed * 0.35 + i) * 0.35;
                dp[i3 + 1] = dustSeeds[i3 + 1] + Math.cos(elapsed * 0.45 + i * 1.7) * 0.25;
                dp[i3 + 2] = dustSeeds[i3 + 2] + Math.sin(elapsed * 0.28 + i * 2.1) * 0.35;
            }
            dustGeo.attributes.position.needsUpdate = true;
        }

        // Camera tracking: 30-degree overview lock OR smooth close-up Follow Fly mode
        const camAlpha = 1 - Math.exp(-5.8 * dt);
        if (followFlyMode) {
            focusTarget.set(flyPos.x, flyPos.y + 0.12, flyPos.z);
            smoothedFocus.lerp(focusTarget, Math.min(1, camAlpha * 2.2));
            controls.target.copy(smoothedFocus);
            // Cinematic three-quarter hero close-up framing crimson eyes, veined wings & 6 legs
            const heroAngle = renderPose.headingRad + 0.92;
            const followDist = 4.5;
            desiredCamPos.set(
                smoothedFocus.x + Math.cos(heroAngle) * followDist,
                smoothedFocus.y + 1.85,
                smoothedFocus.z + Math.sin(heroAngle) * followDist
            );
            camera.position.lerp(desiredCamPos, Math.min(1, camAlpha * 1.45));
        } else {
            const lookAhead = 0.85;
            const cx = THREE.MathUtils.clamp(flyPos.x + Math.cos(renderPose.headingRad) * lookAhead, 8.0, ARENA_SIZE - 8.0);
            const cz = THREE.MathUtils.clamp(flyPos.z + Math.sin(renderPose.headingRad) * lookAhead, 8.0, ARENA_SIZE - 8.0);
            focusTarget.set(cx, 1.0, cz);
            prevTargetTmp.copy(controls.target);
            smoothedFocus.lerp(focusTarget, camAlpha);

            if (cameraLockedTo30) {
                controls.target.copy(smoothedFocus);
                computeDefault30Offset(desiredCamOffset, DEFAULT_DIST);
                desiredCamPos.copy(smoothedFocus).add(desiredCamOffset);
                camera.position.lerp(desiredCamPos, camAlpha);
            } else {
                deltaTmp.copy(smoothedFocus).sub(prevTargetTmp);
                controls.target.add(deltaTmp);
                camera.position.add(deltaTmp);
            }
        }
        controls.update();

        for (const vis of activeVisuals.values()) {
            vis.animate(elapsed);
        }

        if (searchBeaconTimer > 0) {
            searchBeaconTimer -= dt;
            searchBeacon.rotation.y += dt * 1.8;
            if (searchBeaconTimer <= 0) {
                searchBeacon.visible = false;
            }
        }

        renderer.render(scene, camera);
    });

    function getCameraElevationDeg() {
        const diff = camera.position.clone().sub(controls.target);
        const horiz = Math.hypot(diff.x, diff.z);
        return THREE.MathUtils.radToDeg(Math.atan2(diff.y, horiz));
    }

    function getRenderStats() {
        return {
            fps: currentFps,
            drawCalls: renderer.info.render.calls,
            triangles: renderer.info.render.triangles,
            geometries: renderer.info.memory.geometries,
            textures: renderer.info.memory.textures,
            flyGlbLoaded: flyRig.isGlbLoaded,
            stumpGlbLoaded,
            qualityMode,
            followFlyMode
        };
    }

    function dispose() {
        renderer.setAnimationLoop(null);
        timer.dispose();
        controls.dispose();
        flyRig.dispose();
        syncStimulusVisuals([], []);
        syncDangerMemoryMarkers([]);
        for (const t of tetherLines) { t.geo.dispose(); t.mat.dispose(); }
        for (const d of obstacleDisposables) d.dispose();
        for (const d of sceneDisposables) {
            if (d && typeof d.dispose === 'function') d.dispose();
        }
        if (stumpRoot) {
            stumpRoot.traverse((obj) => {
                if (obj.isMesh) {
                    if (obj.geometry) obj.geometry.dispose();
                    if (obj.material) {
                        if (obj.material.map) obj.material.map.dispose();
                        obj.material.dispose();
                    }
                }
            });
        }
        mappedCellsMesh.dispose();
        envTarget.dispose();
        canvas.removeEventListener('pointermove', onPointerMove);
        canvas.removeEventListener('pointerleave', onPointerLeave);
        canvas.removeEventListener('pointerdown', onPointerDown);
        canvas.removeEventListener('pointerup', onPointerUp);
        window.removeEventListener('resize', onResize);
        renderer.dispose();
    }

    return {
        applySnapshot,
        setHeatmapVisible,
        setFollowMode,
        setQualityMode,
        setPaused,
        recenter30: () => snapTo30Camera(renderPose.x, renderPose.z),
        highlightCell,
        getCameraElevationDeg,
        getRenderStats,
        dispose
    };
}
