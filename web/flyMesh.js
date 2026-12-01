import * as THREE from 'three';
import { createFlyPhysicsController } from './flyPhysics.js';

const TRAIL_CAPACITY = 140;
const FLY_WORLD_SCALE = 1.62;

/**
 * Generates a rich, hand-painted metallic Green Bottle Fly (Lucilia) carapace albedo + bump pair:
 * iridescent blue-teal dorsal center transitioning into emerald-olive flanks, subtle longitudinal
 * thoracic vittae, and dark macrochaetae hair-pore dimpling (0 KB on disk).
 */
function createBottleFlyCarapaceTextures(isAbdomen = false) {
    const W = 512;
    const H = 512;

    const cCol = document.createElement('canvas');
    cCol.width = W;
    cCol.height = H;
    const ctx = cCol.getContext('2d');

    const cBump = document.createElement('canvas');
    cBump.width = W;
    cBump.height = H;
    const bctx = cBump.getContext('2d');
    bctx.fillStyle = '#808080';
    bctx.fillRect(0, 0, W, H);

    // Base metallic teal-green-olive gradient wrapping around cylinder/lathe UV
    const baseGrad = ctx.createLinearGradient(0, 0, W, 0);
    if (!isAbdomen) {
        // Thorax: golden-olive lateral flanks, deep iridescent blue-teal dorsal center
        baseGrad.addColorStop(0.00, '#4a6b2a');
        baseGrad.addColorStop(0.18, '#6e8c32');
        baseGrad.addColorStop(0.36, '#1f645e');
        baseGrad.addColorStop(0.50, '#1c5360');
        baseGrad.addColorStop(0.64, '#1f645e');
        baseGrad.addColorStop(0.82, '#6e8c32');
        baseGrad.addColorStop(1.00, '#4a6b2a');
    } else {
        // Abdomen: deeper metallic teal-emerald with bronze-green flanks
        baseGrad.addColorStop(0.00, '#2e4a22');
        baseGrad.addColorStop(0.22, '#3d6e3a');
        baseGrad.addColorStop(0.50, '#1a555c');
        baseGrad.addColorStop(0.78, '#3d6e3a');
        baseGrad.addColorStop(1.00, '#2e4a22');
    }
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, W, H);

    // Longitudinal dark thoracic vittae (subtle blowfly back stripes) or abdominal tergite sutures
    if (!isAbdomen) {
        const stripeX = [0.38, 0.46, 0.54, 0.62];
        for (let i = 0; i < stripeX.length; i++) {
            const sx = stripeX[i] * W;
            const sg = ctx.createLinearGradient(sx - 14, 0, sx + 14, 0);
            sg.addColorStop(0.0, 'rgba(12, 26, 28, 0.0)');
            sg.addColorStop(0.5, 'rgba(12, 26, 28, 0.42)');
            sg.addColorStop(1.0, 'rgba(12, 26, 28, 0.0)');
            ctx.fillStyle = sg;
            ctx.fillRect(sx - 14, 0, 28, H);
        }
        // Subtle transverse thoracic suture line
        const tGrad = ctx.createLinearGradient(0, H * 0.48, 0, H * 0.56);
        tGrad.addColorStop(0.0, 'rgba(10, 18, 16, 0.0)');
        tGrad.addColorStop(0.5, 'rgba(10, 18, 16, 0.55)');
        tGrad.addColorStop(1.0, 'rgba(10, 18, 16, 0.0)');
        ctx.fillStyle = tGrad;
        ctx.fillRect(0, H * 0.48, W, H * 0.08);
        bctx.fillStyle = 'rgba(40, 40, 40, 0.65)';
        bctx.fillRect(0, H * 0.51, W, 6);
    } else {
        // 4 crisp overlapping tergite segment seams across abdomen length
        const seams = [0.22, 0.44, 0.66, 0.84];
        for (let i = 0; i < seams.length; i++) {
            const sy = seams[i] * H;
            const g = ctx.createLinearGradient(0, sy - 8, 0, sy + 10);
            g.addColorStop(0.0, 'rgba(8, 16, 18, 0.0)');
            g.addColorStop(0.45, 'rgba(8, 16, 18, 0.72)');
            g.addColorStop(0.75, 'rgba(110, 160, 88, 0.22)');
            g.addColorStop(1.0, 'rgba(8, 16, 18, 0.0)');
            ctx.fillStyle = g;
            ctx.fillRect(0, sy - 8, W, 18);

            bctx.fillStyle = 'rgba(32, 32, 32, 0.75)';
            bctx.fillRect(0, sy - 2, W, 4);
            bctx.fillStyle = 'rgba(175, 175, 175, 0.45)';
            bctx.fillRect(0, sy + 2, W, 3);
        }
    }

    // Fine dark macrochaetae hair-pore stippling & short painted micro-setae strokes
    let seed = isAbdomen ? 90210 : 42069;
    const rand = () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
    };
    const count = isAbdomen ? 720 : 620;
    for (let i = 0; i < count; i++) {
        const px = rand() * W;
        const py = rand() * H;
        const r = 1.1 + rand() * 1.9;
        // Tiny dark hair follicle pore
        ctx.fillStyle = 'rgba(10, 16, 14, 0.58)';
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
        // Micro-seta hair streak pointing rearward (+Y in UV)
        ctx.strokeStyle = 'rgba(12, 18, 16, 0.42)';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px + (rand() - 0.5) * 2.5, py + 4 + rand() * 6);
        ctx.stroke();

        // Matching dimple in bump map
        bctx.fillStyle = 'rgba(62, 62, 62, 0.65)';
        bctx.beginPath();
        bctx.arc(px, py, r * 1.2, 0, Math.PI * 2);
        bctx.fill();
    }

    // Subtle organic mottled metallic sheen variation
    for (let i = 0; i < 80; i++) {
        const px = rand() * W;
        const py = rand() * H;
        const rad = 16 + rand() * 34;
        const mg = ctx.createRadialGradient(px, py, 2, px, py, rad);
        const tint = rand() > 0.5 ? 'rgba(130, 195, 92, 0.08)' : 'rgba(22, 118, 134, 0.10)';
        mg.addColorStop(0, tint);
        mg.addColorStop(1, 'rgba(0, 0, 0, 0.0)');
        ctx.fillStyle = mg;
        ctx.fillRect(px - rad, py - rad, rad * 2, rad * 2);
    }

    const colorTex = new THREE.CanvasTexture(cCol);
    colorTex.colorSpace = THREE.SRGBColorSpace;
    colorTex.wrapS = THREE.RepeatWrapping;
    colorTex.wrapT = THREE.ClampToEdgeWrapping;

    const bumpTex = new THREE.CanvasTexture(cBump);
    bumpTex.wrapS = THREE.RepeatWrapping;
    bumpTex.wrapT = THREE.ClampToEdgeWrapping;

    return { colorTex, bumpTex };
}

/**
 * Generates rich ruby-crimson compound eye albedo + fine hexagonal ommatidia bump texture.
 */
function createCompoundEyeTextures() {
    const W = 256;
    const H = 256;

    const cCol = document.createElement('canvas');
    cCol.width = W;
    cCol.height = H;
    const ctx = cCol.getContext('2d');

    const grad = ctx.createRadialGradient(116, 108, 14, 128, 128, 138);
    grad.addColorStop(0.0, '#c43a2e');
    grad.addColorStop(0.55, '#96221c');
    grad.addColorStop(0.88, '#631312');
    grad.addColorStop(1.0, '#3a0a0a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    const cBump = document.createElement('canvas');
    cBump.width = W;
    cBump.height = H;
    const bctx = cBump.getContext('2d');
    bctx.fillStyle = '#686868';
    bctx.fillRect(0, 0, W, H);

    const step = 7;
    for (let row = 0; row < 44; row++) {
        for (let col = 0; col < 40; col++) {
            const x = col * step + (row % 2 === 0 ? 0 : step * 0.5);
            const y = row * (step * 0.86);
            // Subtle ommatidia micro-dot in color
            ctx.fillStyle = 'rgba(255, 195, 170, 0.08)';
            ctx.fillRect(x - 1, y - 1, 2, 2);
            // Raised hexagonal facet dome in bump map
            const bg = bctx.createRadialGradient(x, y, 0.4, x, y, step * 0.46);
            bg.addColorStop(0, '#ffffff');
            bg.addColorStop(0.7, '#9e9e9e');
            bg.addColorStop(1, '#262626');
            bctx.fillStyle = bg;
            bctx.beginPath();
            bctx.arc(x, y, step * 0.46, 0, Math.PI * 2);
            bctx.fill();
        }
    }

    const colorTex = new THREE.CanvasTexture(cCol);
    colorTex.colorSpace = THREE.SRGBColorSpace;
    const bumpTex = new THREE.CanvasTexture(cBump);
    bumpTex.wrapS = THREE.RepeatWrapping;
    bumpTex.wrapT = THREE.RepeatWrapping;
    bumpTex.repeat.set(2.5, 2.5);
    return { colorTex, bumpTex };
}

/**
 * Generates an intricate Calliphoridae (Green Bottle Fly) wing texture:
 * warm golden-amber basal membrane at the root transitioning into delicate pale-pearl
 * translucent cells with fine dark anatomical veins, characteristic M1+2 bend, and costal hairs.
 */
function createBottleFlyWingTexture() {
    const W = 512;
    const H = 256;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, W, H);

    // Wing silhouette path (root at left x=12, broad rounded tip at right x=496)
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(12, 134);
    ctx.bezierCurveTo(92, 26, 336, 8, 492, 82);
    ctx.bezierCurveTo(510, 146, 444, 236, 272, 234);
    ctx.bezierCurveTo(162, 230, 86, 206, 48, 178);
    // Subtle alula / calypter basal lobe near wing root
    ctx.bezierCurveTo(28, 188, 14, 168, 12, 134);
    ctx.closePath();

    // Translucent pearl-rose membrane gradient with warm golden-amber root base!
    const memGrad = ctx.createLinearGradient(12, 128, 492, 118);
    memGrad.addColorStop(0.00, 'rgba(186, 128, 56, 0.86)');
    memGrad.addColorStop(0.22, 'rgba(202, 152, 88, 0.64)');
    memGrad.addColorStop(0.45, 'rgba(218, 208, 218, 0.44)');
    memGrad.addColorStop(0.80, 'rgba(224, 218, 232, 0.36)');
    memGrad.addColorStop(1.00, 'rgba(218, 212, 226, 0.24)');
    ctx.fillStyle = memGrad;
    ctx.fill();
    ctx.clip();

    // Subtle delicate membrane cell ripple texture
    ctx.strokeStyle = 'rgba(255, 250, 244, 0.14)';
    ctx.lineWidth = 1.0;
    for (let i = 0; i < 24; i++) {
        const y = 24 + i * 9;
        ctx.beginPath();
        ctx.moveTo(30, y);
        ctx.bezierCurveTo(180, y - 10, 340, y + 8, 495, y - 4);
        ctx.stroke();
    }

    // Warm basal vein root reinforcement
    const rootGlow = ctx.createRadialGradient(28, 124, 6, 62, 124, 125);
    rootGlow.addColorStop(0, 'rgba(154, 96, 32, 0.62)');
    rootGlow.addColorStop(1, 'rgba(154, 96, 32, 0.0)');
    ctx.fillStyle = rootGlow;
    ctx.fillRect(0, 0, 220, 256);

    // Primary anatomical blowfly longitudinal veins (Costa, Sc, R1, R2+3, R4+5, angled M1+2, CuA1, A1)
    ctx.lineCap = 'round';
    // Thick dark costal leading edge
    ctx.strokeStyle = 'rgba(62, 36, 16, 0.90)';
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.moveTo(12, 132);
    ctx.bezierCurveTo(96, 28, 336, 12, 490, 84);
    ctx.stroke();

    // Subcosta & R1
    ctx.strokeStyle = 'rgba(72, 44, 20, 0.80)';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(16, 132);
    ctx.quadraticCurveTo(118, 62, 232, 38);
    ctx.moveTo(20, 134);
    ctx.quadraticCurveTo(156, 70, 326, 40);
    ctx.stroke();

    // R2+3 & R4+5 reaching wing tip
    ctx.strokeStyle = 'rgba(78, 50, 26, 0.74)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(22, 136);
    ctx.bezierCurveTo(156, 86, 324, 64, 464, 72);
    ctx.moveTo(24, 138);
    ctx.bezierCurveTo(176, 108, 344, 96, 494, 102);
    ctx.stroke();

    // Characteristic Calliphoridae blowfly M1+2 vein with sharp forward bend near apex!
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.moveTo(26, 142);
    ctx.bezierCurveTo(164, 138, 294, 148, 368, 152);
    ctx.lineTo(422, 118);
    ctx.lineTo(486, 106);
    ctx.stroke();

    // CuA1 and Anal veins
    ctx.strokeStyle = 'rgba(84, 56, 32, 0.65)';
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.moveTo(26, 146);
    ctx.bezierCurveTo(148, 174, 268, 198, 378, 214);
    ctx.moveTo(26, 150);
    ctx.quadraticCurveTo(110, 188, 192, 224);
    ctx.stroke();

    // Crossveins (r-m and curved dm-cu)
    ctx.strokeStyle = 'rgba(72, 46, 22, 0.76)';
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.moveTo(212, 110);
    ctx.lineTo(206, 142);
    ctx.moveTo(350, 150);
    ctx.quadraticCurveTo(324, 176, 292, 196);
    ctx.moveTo(128, 138);
    ctx.lineTo(122, 164);
    ctx.stroke();

    // Delicate trailing margin
    ctx.strokeStyle = 'rgba(84, 58, 36, 0.44)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(490, 84);
    ctx.bezierCurveTo(508, 146, 442, 234, 272, 232);
    ctx.bezierCurveTo(162, 228, 86, 204, 48, 176);
    ctx.stroke();

    ctx.restore();

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

/**
 * Generates a soft radial motion-blur fan texture for high-speed wingbeat visibility.
 */
function createWingBlurTexture() {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 256, 256);

    const g = ctx.createRadialGradient(24, 128, 10, 120, 128, 170);
    g.addColorStop(0.0, 'rgba(226, 214, 208, 0.48)');
    g.addColorStop(0.55, 'rgba(214, 212, 226, 0.22)');
    g.addColorStop(1.0, 'rgba(214, 212, 226, 0.0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(20, 128);
    ctx.arc(20, 128, 215, -0.68, 0.68);
    ctx.closePath();
    ctx.fill();

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

/**
 * Builds one anatomically cambered blowfly wing blade extending along +/-X and sweeping aft (-Z).
 */
function buildWingBladeGeometry(side) {
    const geo = new THREE.PlaneGeometry(0.92, 0.44, 8, 4);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
        const u = (pos.getX(i) + 0.46) / 0.92; // 0 at root .. 1 at tip
        const v = pos.getY(i);                 // -0.22 .. +0.22
        const camberY = Math.sin(u * Math.PI) * 0.036 - Math.abs(v) * 0.035;
        const wx = side * (u * 0.94);
        const wz = -u * 0.34 + v * (0.72 + 0.46 * Math.sin(u * Math.PI));
        pos.setXYZ(i, wx, camberY, wz);
    }
    geo.computeVertexNormals();
    return geo;
}

/**
 * Builds the sculpted Green Bottle Fly head:
 * - Two large hemispherical ruby-crimson faceted compound eyes
 * - Crisp pale silver-grey facial suture (frons, vertex & gena frame around eyes)
 * - Dark feathery aristate antennae & extensible ventral haustellate proboscis
 */
function buildBottleFlyHead(materials, disposables) {
    const track = (x) => { disposables.push(x); return x; };
    const headGroup = new THREE.Group();
    headGroup.name = 'BottleFlyHead';

    // Compact sculpted silver-grey facial capsule (narrow Y-suture between huge ruby eyes!)
    const faceGeo = track(new THREE.SphereGeometry(0.104, 16, 12));
    faceGeo.scale(0.96, 1.04, 0.90);
    const faceMesh = new THREE.Mesh(faceGeo, materials.faceSilver);
    faceMesh.castShadow = true;
    faceMesh.receiveShadow = true;
    headGroup.add(faceMesh);

    // Sleek narrow silver-grey orbital rim ridges framing the ruby compound eyes
    const ridgeGeo = track(new THREE.TorusGeometry(0.092, 0.0085, 6, 18, Math.PI * 1.15));
    const ridgeL = new THREE.Mesh(ridgeGeo, materials.faceSilver);
    ridgeL.position.set(-0.015, 0.012, 0.036);
    ridgeL.rotation.set(0.14, 0.42, -0.14);
    headGroup.add(ridgeL);

    const ridgeR = new THREE.Mesh(ridgeGeo, materials.faceSilver);
    ridgeR.position.set(0.015, 0.012, 0.036);
    ridgeR.rotation.set(0.14, -0.42, Math.PI + 0.14);
    headGroup.add(ridgeR);

    // Narrow dark vertical frontal stripe (frontalia) down midline
    const fronsGeo = track(new THREE.BoxGeometry(0.020, 0.125, 0.052));
    const frons = new THREE.Mesh(fronsGeo, materials.darkChitin);
    frons.position.set(0, 0.030, 0.068);
    frons.rotation.x = -0.22;
    headGroup.add(frons);

    // Two huge, glossy, closely set ruby-crimson faceted compound eye domes
    const eyeGeo = track(new THREE.SphereGeometry(0.106, 18, 14));
    eyeGeo.scale(0.84, 1.16, 1.04);

    const eyeL = new THREE.Mesh(eyeGeo, materials.compoundEye);
    eyeL.name = 'CompoundEye_L';
    eyeL.position.set(-0.064, 0.016, 0.010);
    eyeL.rotation.set(0.08, -0.14, 0.14);
    eyeL.castShadow = true;
    headGroup.add(eyeL);

    const eyeR = new THREE.Mesh(eyeGeo, materials.compoundEye);
    eyeR.name = 'CompoundEye_R';
    eyeR.position.set(0.064, 0.016, 0.010);
    eyeR.rotation.set(0.08, 0.14, -0.14);
    eyeR.castShadow = true;
    headGroup.add(eyeR);

    // Lower dark facial mouthplate (clypeus)
    const mouthGeo = track(new THREE.SphereGeometry(0.068, 10, 8));
    mouthGeo.scale(0.95, 0.72, 0.88);
    const mouth = new THREE.Mesh(mouthGeo, materials.darkChitin);
    mouth.position.set(0, -0.075, 0.048);
    headGroup.add(mouth);

    // Short dark downward-angled aristate antennae with delicate feather tips
    const antGeo = track(new THREE.ConeGeometry(0.009, 0.088, 5));
    antGeo.translate(0, -0.044, 0);
    const antennaL = new THREE.Mesh(antGeo, materials.legDark);
    antennaL.position.set(-0.026, 0.010, 0.105);
    antennaL.rotation.set(-0.55, 0, -0.26);
    headGroup.add(antennaL);

    const antennaR = new THREE.Mesh(antGeo, materials.legDark);
    antennaR.position.set(0.026, 0.010, 0.105);
    antennaR.rotation.set(-0.55, 0, 0.26);
    headGroup.add(antennaR);

    // Extensible ventral proboscis (haustellum + labellum pad) for feeding animation
    const proboscisPivot = new THREE.Group();
    proboscisPivot.position.set(0, -0.082, 0.052);
    const probShaft = new THREE.Mesh(track(new THREE.CylinderGeometry(0.016, 0.022, 0.095, 7)), materials.darkChitin);
    probShaft.position.y = -0.046;
    proboscisPivot.add(probShaft);
    const probTip = new THREE.Mesh(track(new THREE.SphereGeometry(0.024, 8, 6)), materials.faceSilver);
    probTip.scale.set(1.18, 0.62, 1.12);
    probTip.position.y = -0.092;
    proboscisPivot.add(probTip);
    headGroup.add(proboscisPivot);

    return { headGroup, antennaL, antennaR, proboscisPivot };
}

/**
 * Builds the sculpted Green Bottle Fly thorax + triangular rear scutellum + tapered segmented abdomen
 * using smooth organic LatheGeometry profiles (zero holes, zero seams, ~600 tris total).
 */
function buildBottleFlyBodyMeshes(materials, disposables) {
    const track = (x) => { disposables.push(x); return x; };

    // 1. Sleek humped blowfly thorax (aligned along Z: -0.15 .. +0.15)
    const thxPts = [
        new THREE.Vector2(0.001, -0.155),
        new THREE.Vector2(0.088, -0.135),
        new THREE.Vector2(0.132, -0.085),
        new THREE.Vector2(0.146, -0.015),
        new THREE.Vector2(0.142, 0.055),
        new THREE.Vector2(0.118, 0.112),
        new THREE.Vector2(0.068, 0.142),
        new THREE.Vector2(0.001, 0.150)
    ];
    const thoraxGeo = track(new THREE.LatheGeometry(thxPts, 20));
    thoraxGeo.rotateX(Math.PI / 2);
    thoraxGeo.scale(1.02, 1.08, 1.0);
    const thoraxMesh = new THREE.Mesh(thoraxGeo, materials.thoraxMetallic);
    thoraxMesh.name = 'BottleFlyThorax';
    thoraxMesh.position.set(0, 0.025, 0.0);
    thoraxMesh.castShadow = true;
    thoraxMesh.receiveShadow = true;

    // Distinct raised dorsal scutellum shield at rear of thorax
    const scutGeo = track(new THREE.SphereGeometry(0.084, 12, 8));
    scutGeo.scale(1.05, 0.62, 0.92);
    const scutellum = new THREE.Mesh(scutGeo, materials.thoraxMetallic);
    scutellum.position.set(0, 0.105, -0.115);
    scutellum.castShadow = true;

    // Subtle dark ventral sternum plate
    const sternGeo = track(new THREE.SphereGeometry(0.105, 12, 8));
    sternGeo.scale(0.88, 0.65, 1.15);
    const sternum = new THREE.Mesh(sternGeo, materials.darkChitin);
    sternum.position.set(0, -0.058, -0.01);

    // 2. Plump tapered blowfly abdomen (aligned along Z: 0 .. -0.44 relative to abdomenJoint!)
    const abdPts = [
        new THREE.Vector2(0.001, 0.02),
        new THREE.Vector2(0.112, -0.02),
        new THREE.Vector2(0.148, -0.09),
        new THREE.Vector2(0.156, -0.18),
        new THREE.Vector2(0.142, -0.27),
        new THREE.Vector2(0.108, -0.35),
        new THREE.Vector2(0.056, -0.41),
        new THREE.Vector2(0.001, -0.445)
    ];
    const abdomenGeo = track(new THREE.LatheGeometry(abdPts, 20));
    abdomenGeo.rotateX(Math.PI / 2);
    abdomenGeo.scale(1.04, 0.86, 1.0);
    const abdomenMesh = new THREE.Mesh(abdomenGeo, materials.abdomenMetallic);
    abdomenMesh.name = 'BottleFlyAbdomen';
    abdomenMesh.position.set(0, -0.008, 0.0);
    abdomenMesh.castShadow = true;
    abdomenMesh.receiveShadow = true;

    return { thoraxMesh, scutellum, sternum, abdomenMesh };
}

/**
 * Builds one sleek, dark charcoal-chitin 3-segment blowfly leg with subtle angled bristles
 * and nested coxa/femur/tibia/tarsus joints driven by analytical 2-bone leg IK.
 */
function buildArticulatedLeg(cfg, materials, disposables) {
    const track = (x) => { disposables.push(x); return x; };

    const coxaPivot = new THREE.Group();
    coxaPivot.name = `Leg_${cfg.id}_Coxa`;
    coxaPivot.position.set(cfg.socketX, cfg.socketY, cfg.socketZ);

    const coxaMesh = new THREE.Mesh(track(new THREE.SphereGeometry(0.024, 7, 5)), materials.legDark);
    coxaPivot.add(coxaMesh);

    const femurPivot = new THREE.Group();
    femurPivot.name = `Leg_${cfg.id}_Femur`;
    coxaPivot.add(femurPivot);

    // Slightly muscular dark blowfly femur along +X (0 .. femurLen)
    const femurGeo = track(new THREE.CylinderGeometry(0.014, 0.024, cfg.femurLen, 6));
    femurGeo.rotateZ(-Math.PI / 2);
    femurGeo.translate(cfg.femurLen * 0.5, 0, 0);
    const femurMesh = new THREE.Mesh(femurGeo, materials.legDark);
    femurMesh.castShadow = true;
    femurPivot.add(femurMesh);

    // Tiny leg sensory bristles along femur underside
    const legHairGeo = track(new THREE.ConeGeometry(0.0028, 0.044, 3));
    legHairGeo.translate(0, -0.022, 0);
    for (let h = 0; h < 3; h++) {
        const hair = new THREE.Mesh(legHairGeo, materials.bristle);
        hair.position.set(cfg.femurLen * (0.28 + h * 0.24), -0.012, 0);
        hair.rotation.z = 0.42;
        femurPivot.add(hair);
    }

    const kneeMesh = new THREE.Mesh(track(new THREE.SphereGeometry(0.015, 6, 5)), materials.legJoint);
    kneeMesh.position.set(cfg.femurLen, 0, 0);
    femurPivot.add(kneeMesh);

    const tibiaPivot = new THREE.Group();
    tibiaPivot.name = `Leg_${cfg.id}_Tibia`;
    tibiaPivot.position.set(cfg.femurLen, 0, 0);
    femurPivot.add(tibiaPivot);

    const upperLower = cfg.tibiaLen * 0.58;
    const tarsusLen = cfg.tibiaLen * 0.42;

    const tibiaGeo = track(new THREE.CylinderGeometry(0.0085, 0.0135, upperLower, 6));
    tibiaGeo.rotateZ(-Math.PI / 2);
    tibiaGeo.translate(upperLower * 0.5, 0, 0);
    const tibiaMesh = new THREE.Mesh(tibiaGeo, materials.legDark);
    tibiaMesh.castShadow = true;
    tibiaPivot.add(tibiaMesh);

    // Tapered dark segmented tarsus & sharp blowfly claw tip
    const tarsusGeo = track(new THREE.CylinderGeometry(0.0042, 0.0082, tarsusLen, 5));
    tarsusGeo.rotateZ(-Math.PI / 2);
    tarsusGeo.translate(upperLower + tarsusLen * 0.5, 0, 0);
    const tarsusMesh = new THREE.Mesh(tarsusGeo, materials.legJoint);
    tibiaPivot.add(tarsusMesh);

    const clawGeo = track(new THREE.ConeGeometry(0.006, 0.024, 4));
    clawGeo.rotateZ(-Math.PI / 2);
    const clawMesh = new THREE.Mesh(clawGeo, materials.legJoint);
    clawMesh.position.set(cfg.tibiaLen + 0.008, 0, 0);
    tibiaPivot.add(clawMesh);

    return {
        id: cfg.id,
        pair: cfg.pair,
        side: cfg.side,
        socketX: cfg.socketX,
        socketY: cfg.socketY,
        socketZ: cfg.socketZ,
        femurLen: cfg.femurLen,
        tibiaLen: cfg.tibiaLen,
        standTarget: cfg.standTarget,
        tuckTarget: cfg.tuckTarget,
        coxaPivot,
        femurPivot,
        tibiaPivot
    };
}

/**
 * Adds fine curved black blowfly bristles across thorax, scutellum, and rear abdomen tip
 * using lightweight InstancedMesh calls (2 draw calls total: 1 on thorax, 1 on abdomen).
 */
function buildBristleClusters(materials, disposables) {
    const track = (x) => { disposables.push(x); return x; };
    const geo = track(new THREE.ConeGeometry(0.0032, 0.072, 3));
    geo.translate(0, 0.036, 0);

    // 1. Thorax & scutellum macrochaetae bristles
    const thxList = [];
    const thxRows = [
        { z: 0.09, y: 0.145, xs: [-0.08, -0.04, 0.04, 0.08], rx: -0.68 },
        { z: 0.02, y: 0.168, xs: [-0.11, -0.055, 0.0, 0.055, 0.11], rx: -0.82 },
        { z: -0.05, y: 0.162, xs: [-0.115, -0.06, 0.06, 0.115], rx: -0.94 },
        { z: -0.12, y: 0.138, xs: [-0.085, -0.04, 0.04, 0.085], rx: -1.12 },
        // Scutellum margin bristles (classic blowfly silhouette!)
        { z: -0.165, y: 0.112, xs: [-0.06, -0.022, 0.022, 0.06], rx: -1.32 }
    ];
    for (let r = 0; r < thxRows.length; r++) {
        const row = thxRows[r];
        for (let k = 0; k < row.xs.length; k++) {
            const x = row.xs[k];
            thxList.push({ x, y: row.y - Math.abs(x) * 0.25, z: row.z, rx: row.rx, rz: -x * 3.0, s: 0.85 + ((r + k) % 3) * 0.16 });
        }
    }
    const thoraxBristles = new THREE.InstancedMesh(geo, materials.bristle, thxList.length);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < thxList.length; i++) {
        const p = thxList[i];
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(p.rx, 0, p.rz);
        dummy.scale.setScalar(p.s);
        dummy.updateMatrix();
        thoraxBristles.setMatrixAt(i, dummy.matrix);
    }
    thoraxBristles.instanceMatrix.needsUpdate = true;

    // 2. Rear abdomen sensory bristles (iconic spiky rear silhouette of Green Bottle Fly!)
    const abdList = [];
    for (let i = 0; i < 18; i++) {
        const ang = (i / 18) * Math.PI * 2;
        const ring = i % 2 === 0 ? -0.31 : -0.37;
        const rad = i % 2 === 0 ? 0.115 : 0.075;
        abdList.push({
            x: Math.cos(ang) * rad,
            y: Math.sin(ang) * rad * 0.84 - 0.01,
            z: ring,
            rx: -1.25 + Math.sin(ang) * 0.35,
            rz: -Math.cos(ang) * 0.65,
            s: 0.92 + (i % 3) * 0.18
        });
    }
    const abdomenBristles = new THREE.InstancedMesh(geo, materials.bristle, abdList.length);
    for (let i = 0; i < abdList.length; i++) {
        const p = abdList[i];
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(p.rx, 0, p.rz);
        dummy.scale.setScalar(p.s);
        dummy.updateMatrix();
        abdomenBristles.setMatrixAt(i, dummy.matrix);
    }
    abdomenBristles.instanceMatrix.needsUpdate = true;

    return { thoraxBristles, abdomenBristles };
}

/**
 * Builds the standalone Green Bottle Fly (Lucilia sericata) body hierarchy, PBR materials,
 * veined translucent wings, bristle clusters, and 6 articulated legs so both the main arena
 * and isolated bonus modes share the exact same anatomical model with zero code duplication.
 */
export function createFlyAssembly(disposables) {
    const track = (x) => { disposables.push(x); return x; };

    const bodyPivot = new THREE.Group();
    bodyPivot.name = 'FlyBodyPivot';

    const thoraxGroup = new THREE.Group();
    thoraxGroup.name = 'ThoraxCore';
    bodyPivot.add(thoraxGroup);

    const headJoint = new THREE.Group();
    headJoint.name = 'HeadJoint';
    headJoint.position.set(0, 0.025, 0.175);
    thoraxGroup.add(headJoint);

    const abdomenJoint = new THREE.Group();
    abdomenJoint.name = 'AbdomenJoint';
    abdomenJoint.position.set(0, 0.012, -0.125);
    thoraxGroup.add(abdomenJoint);

    // Procedural hand-painted PBR texture sets (0 KB disk bloat)
    const thxTex = createBottleFlyCarapaceTextures(false);
    const abdTex = createBottleFlyCarapaceTextures(true);
    const eyeTex = createCompoundEyeTextures();
    track(thxTex.colorTex);
    track(thxTex.bumpTex);
    track(abdTex.colorTex);
    track(abdTex.bumpTex);
    track(eyeTex.colorTex);
    track(eyeTex.bumpTex);

    const materials = {
        thoraxMetallic: track(new THREE.MeshPhysicalMaterial({
            map: thxTex.colorTex,
            bumpMap: thxTex.bumpTex,
            bumpScale: 0.014,
            roughness: 0.30,
            metalness: 0.48,
            clearcoat: 0.42,
            clearcoatRoughness: 0.22,
            iridescence: 0.72,
            iridescenceIOR: 1.38,
            iridescenceThicknessMinimum: 180,
            iridescenceThicknessMaximum: 460
        })),
        abdomenMetallic: track(new THREE.MeshPhysicalMaterial({
            map: abdTex.colorTex,
            bumpMap: abdTex.bumpTex,
            bumpScale: 0.016,
            roughness: 0.28,
            metalness: 0.54,
            clearcoat: 0.48,
            clearcoatRoughness: 0.20,
            iridescence: 0.78,
            iridescenceIOR: 1.42,
            iridescenceThicknessMinimum: 200,
            iridescenceThicknessMaximum: 500
        })),
        compoundEye: track(new THREE.MeshPhysicalMaterial({
            map: eyeTex.colorTex,
            bumpMap: eyeTex.bumpTex,
            bumpScale: 0.018,
            roughness: 0.20,
            metalness: 0.08,
            clearcoat: 0.68,
            clearcoatRoughness: 0.12,
            emissive: 0x260505,
            emissiveIntensity: 0.08
        })),
        faceSilver: track(new THREE.MeshStandardMaterial({
            color: 0x7e7672,
            roughness: 0.46,
            metalness: 0.24
        })),
        darkChitin: track(new THREE.MeshStandardMaterial({
            color: 0x241d1a,
            roughness: 0.56,
            metalness: 0.14
        })),
        legDark: track(new THREE.MeshStandardMaterial({
            color: 0x1b1715,
            roughness: 0.44,
            metalness: 0.16
        })),
        legJoint: track(new THREE.MeshStandardMaterial({
            color: 0x120f0e,
            roughness: 0.48,
            metalness: 0.18
        })),
        bristle: track(new THREE.MeshStandardMaterial({
            color: 0x100d0b,
            roughness: 0.70,
            metalness: 0.05
        }))
    };

    const headParts = buildBottleFlyHead(materials, disposables);
    headJoint.add(headParts.headGroup);

    const bodyMeshes = buildBottleFlyBodyMeshes(materials, disposables);
    thoraxGroup.add(bodyMeshes.thoraxMesh);
    thoraxGroup.add(bodyMeshes.scutellum);
    thoraxGroup.add(bodyMeshes.sternum);
    abdomenJoint.add(bodyMeshes.abdomenMesh);

    const bristles = buildBristleClusters(materials, disposables);
    thoraxGroup.add(bristles.thoraxBristles);
    abdomenJoint.add(bristles.abdomenBristles);

    const wingTex = track(createBottleFlyWingTexture());
    const wingMat = track(new THREE.MeshPhysicalMaterial({
        map: wingTex,
        color: 0xf4eef2,
        transparent: true,
        opacity: 0.88,
        roughness: 0.16,
        metalness: 0.06,
        iridescence: 0.45,
        iridescenceIOR: 1.32,
        clearcoat: 0.42,
        clearcoatRoughness: 0.14,
        side: THREE.DoubleSide,
        depthWrite: false
    }));

    const blurTex = track(createWingBlurTexture());
    const leftBlurMat = track(new THREE.MeshBasicMaterial({
        map: blurTex,
        transparent: true,
        opacity: 0.15,
        side: THREE.DoubleSide,
        depthWrite: false
    }));
    const rightBlurMat = track(leftBlurMat.clone());

    const leftWingPivot = new THREE.Group();
    leftWingPivot.name = 'WingRoot_L';
    leftWingPivot.position.set(-0.095, 0.122, -0.025);
    leftWingPivot.add(new THREE.Mesh(track(buildWingBladeGeometry(-1)), wingMat));

    const leftBlurGeo = track(new THREE.PlaneGeometry(0.76, 0.54));
    leftBlurGeo.translate(-0.38, 0, 0);
    leftBlurGeo.rotateX(-Math.PI / 2);
    const leftWingBlur = new THREE.Mesh(leftBlurGeo, leftBlurMat);
    leftWingBlur.position.set(0, 0.01, -0.05);
    leftWingPivot.add(leftWingBlur);
    thoraxGroup.add(leftWingPivot);

    const rightWingPivot = new THREE.Group();
    rightWingPivot.name = 'WingRoot_R';
    rightWingPivot.position.set(0.095, 0.122, -0.025);
    rightWingPivot.add(new THREE.Mesh(track(buildWingBladeGeometry(1)), wingMat));

    const rightBlurGeo = track(new THREE.PlaneGeometry(0.76, 0.54));
    rightBlurGeo.translate(0.38, 0, 0);
    rightBlurGeo.rotateX(-Math.PI / 2);
    const rightWingBlur = new THREE.Mesh(rightBlurGeo, rightBlurMat);
    rightWingBlur.position.set(0, 0.01, -0.05);
    rightWingPivot.add(rightWingBlur);
    thoraxGroup.add(rightWingPivot);

    const legSpecs = [
        {
            id: 'FL', pair: 'FRONT', side: -1,
            socketX: -0.072, socketY: -0.068, socketZ: 0.088,
            femurLen: 0.21, tibiaLen: 0.28,
            standTarget: [-0.26, -0.22, 0.30],
            tuckTarget: [-0.11, -0.17, 0.20]
        },
        {
            id: 'FR', pair: 'FRONT', side: 1,
            socketX: 0.072, socketY: -0.068, socketZ: 0.088,
            femurLen: 0.21, tibiaLen: 0.28,
            standTarget: [0.26, -0.22, 0.30],
            tuckTarget: [0.11, -0.17, 0.20]
        },
        {
            id: 'ML', pair: 'MID', side: -1,
            socketX: -0.088, socketY: -0.078, socketZ: -0.008,
            femurLen: 0.24, tibiaLen: 0.32,
            standTarget: [-0.36, -0.22, -0.02],
            tuckTarget: [-0.15, -0.21, -0.10]
        },
        {
            id: 'MR', pair: 'MID', side: 1,
            socketX: 0.088, socketY: -0.078, socketZ: -0.008,
            femurLen: 0.24, tibiaLen: 0.32,
            standTarget: [0.36, -0.22, -0.02],
            tuckTarget: [0.15, -0.21, -0.10]
        },
        {
            id: 'HL', pair: 'HIND', side: -1,
            socketX: -0.082, socketY: -0.074, socketZ: -0.098,
            femurLen: 0.26, tibiaLen: 0.38,
            standTarget: [-0.34, -0.22, -0.36],
            tuckTarget: [-0.14, -0.21, -0.44]
        },
        {
            id: 'HR', pair: 'HIND', side: 1,
            socketX: 0.082, socketY: -0.074, socketZ: -0.098,
            femurLen: 0.26, tibiaLen: 0.38,
            standTarget: [0.34, -0.22, -0.36],
            tuckTarget: [0.14, -0.21, -0.44]
        }
    ];

    const legs = legSpecs.map((cfg) => {
        const leg = buildArticulatedLeg(cfg, materials, disposables);
        thoraxGroup.add(leg.coxaPivot);
        return leg;
    });

    return {
        bodyPivot,
        thoraxGroup,
        headJoint,
        abdomenJoint,
        leftWingPivot,
        rightWingPivot,
        leftWingBlur,
        rightWingBlur,
        leftBlurMat,
        rightBlurMat,
        antennaL: headParts.antennaL,
        antennaR: headParts.antennaR,
        proboscisPivot: headParts.proboscisPivot,
        legs,
        materials
    };
}

/**
 * Creates a custom, ultra-lightweight (~2,200 tris), high-detail rigged Green Bottle Fly
 * (Lucilia sericata) with metallic iridescent blue-green carapace, ruby faceted compound eyes
 * framed in silver-grey sutures, golden-rooted finely veined wings, bristled dark 6-leg IK rig,
 * anxious idle breathing, foreleg grooming, and aerodynamic flight physics.
 */
export function createFlyRig(scene, _gltfLoader = null) {
    const disposables = [];
    const track = (x) => { disposables.push(x); return x; };

    const root = new THREE.Group();
    root.name = 'FlyRoot';
    scene.add(root);

    const assembly = createFlyAssembly(disposables);
    const { bodyPivot } = assembly;
    bodyPivot.scale.setScalar(FLY_WORLD_SCALE);
    root.add(bodyPivot);

    // Dynamic altitude-coupled contact-shadow decal underneath the fly
    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = 128;
    shadowCanvas.height = 128;
    const sctx = shadowCanvas.getContext('2d');
    const sg = sctx.createRadialGradient(64, 64, 8, 64, 64, 60);
    sg.addColorStop(0.0, 'rgba(18, 12, 6, 0.56)');
    sg.addColorStop(0.55, 'rgba(18, 12, 6, 0.22)');
    sg.addColorStop(1.0, 'rgba(18, 12, 6, 0.0)');
    sctx.fillStyle = sg;
    sctx.fillRect(0, 0, 128, 128);
    const contactShadowTex = track(new THREE.CanvasTexture(shadowCanvas));
    const contactShadowMat = track(new THREE.MeshBasicMaterial({
        map: contactShadowTex,
        transparent: true,
        opacity: 0.45,
        depthWrite: false
    }));
    const contactShadow = new THREE.Mesh(track(new THREE.PlaneGeometry(1.45, 1.85)), contactShadowMat);
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.02;
    scene.add(contactShadow);

    // Subtle tapered flight trajectory ribbon
    const trailPositions = new Float32Array(TRAIL_CAPACITY * 3);
    const trailGeo = track(new THREE.BufferGeometry());
    trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPositions, 3));
    trailGeo.setDrawRange(0, 0);
    const trailMat = track(new THREE.LineBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.48
    }));
    const trailLine = new THREE.Line(trailGeo, trailMat);
    trailLine.frustumCulled = false;
    scene.add(trailLine);

    let trailCount = 0;
    const smoothPos = new THREE.Vector3(16, 2, 16);
    let smoothYaw = Math.PI / 2;

    const rigHandle = {
        root,
        bodyPivot,
        bodyScale: FLY_WORLD_SCALE,
        thoraxGroup: assembly.thoraxGroup,
        headJoint: assembly.headJoint,
        abdomenJoint: assembly.abdomenJoint,
        leftWingPivot: assembly.leftWingPivot,
        rightWingPivot: assembly.rightWingPivot,
        leftWingBlur: assembly.leftWingBlur,
        rightWingBlur: assembly.rightWingBlur,
        leftBlurMat: assembly.leftBlurMat,
        rightBlurMat: assembly.rightBlurMat,
        antennaL: assembly.antennaL,
        antennaR: assembly.antennaR,
        proboscisPivot: assembly.proboscisPivot,
        legs: assembly.legs
    };
    const physics = createFlyPhysicsController(rigHandle);

    function resetTrail(x = 16, y = 2, z = 16) {
        trailCount = 0;
        trailGeo.setDrawRange(0, 0);
        smoothPos.set(x, y, z);
        root.position.set(x, y, z);
        physics.reset();
    }

    function pushTrailPoint(x, y, z) {
        if (trailCount > 0) {
            const lx = trailPositions[(trailCount - 1) * 3];
            const ly = trailPositions[(trailCount - 1) * 3 + 1];
            const lz = trailPositions[(trailCount - 1) * 3 + 2];
            if (Math.hypot(x - lx, y - ly, z - lz) < 0.22) return;
        }
        if (trailCount < TRAIL_CAPACITY) {
            trailPositions[trailCount * 3] = x;
            trailPositions[trailCount * 3 + 1] = y;
            trailPositions[trailCount * 3 + 2] = z;
            trailCount++;
        } else {
            trailPositions.copyWithin(0, 3);
            const last = (TRAIL_CAPACITY - 1) * 3;
            trailPositions[last] = x;
            trailPositions[last + 1] = y;
            trailPositions[last + 2] = z;
        }
        trailGeo.attributes.position.needsUpdate = true;
        trailGeo.setDrawRange(0, trailCount);
    }

    function updateFromState(fly, accentHex, dt, focusWorldPos = null) {
        if (!fly) return;
        const safeDt = Math.min(Math.max(dt, 0.001), 0.05);
        const lerpAlpha = Math.min(1, safeDt * 12.5);

        const targetY = fly.landed ? (fly.surfaceY + 0.34) : fly.y;
        smoothPos.x += (fly.x - smoothPos.x) * lerpAlpha;
        smoothPos.y += (targetY - smoothPos.y) * lerpAlpha;
        smoothPos.z += (fly.z - smoothPos.z) * lerpAlpha;
        root.position.copy(smoothPos);

        const targetYaw = Math.PI / 2 - fly.headingRad;
        let diff = targetYaw - smoothYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        smoothYaw += diff * Math.min(1, safeDt * 11.0);
        root.rotation.y = smoothYaw;

        physics.update(safeDt, fly, focusWorldPos);

        const shadowBaseY = fly.landed ? (fly.surfaceY + 0.018) : 0.025;
        const heightAbove = Math.max(0, smoothPos.y - shadowBaseY);
        contactShadow.position.set(smoothPos.x, shadowBaseY, smoothPos.z);
        contactShadow.rotation.z = smoothYaw;
        const shadowScale = 0.85 + Math.min(heightAbove * 0.24, 0.9);
        contactShadow.scale.set(shadowScale, shadowScale, 1);
        contactShadowMat.opacity = THREE.MathUtils.clamp(0.58 - heightAbove * 0.11, 0.14, 0.58);

        if (accentHex) {
            trailMat.color.set(accentHex);
        }
        if (!fly.landed) {
            pushTrailPoint(smoothPos.x, smoothPos.y, smoothPos.z);
        }
    }

    function dispose() {
        scene.remove(root);
        scene.remove(trailLine);
        scene.remove(contactShadow);
        for (let i = 0; i < disposables.length; i++) {
            if (disposables[i] && typeof disposables[i].dispose === 'function') {
                disposables[i].dispose();
            }
        }
    }

    return {
        root,
        get isGlbLoaded() { return true; },
        getPosition: () => smoothPos,
        updateFromState,
        resetTrail,
        dispose
    };
}
