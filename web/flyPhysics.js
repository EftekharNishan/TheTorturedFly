import * as THREE from 'three';

/**
 * Closed-form 2-bone analytical inverse kinematics for an arched insect leg.
 * Solves hip yaw, upward-arching femur elevation, and downward knee bend so the
 * tarsus plants cleanly onto the exact target contact point with zero allocations.
 */
export function solveTwoBoneInsectLeg(leg, targetX, targetY, targetZ) {
    const dx = targetX - leg.socketX;
    const dy = targetY - leg.socketY;
    const dz = targetZ - leg.socketZ;

    const horiz = Math.hypot(dx, dz);
    const hipYaw = Math.atan2(-dz, dx);

    const L1 = leg.femurLen;
    const L2 = leg.tibiaLen;
    const minReach = Math.abs(L2 - L1) + 0.04;
    const maxReach = L1 + L2 - 0.015;
    const d = THREE.MathUtils.clamp(Math.hypot(horiz, dy), minReach, maxReach);

    const alpha = Math.atan2(dy, Math.max(horiz, 0.01));
    const cosBeta = THREE.MathUtils.clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1);
    const beta = Math.acos(cosBeta);

    const cosGamma = THREE.MathUtils.clamp((L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2), -1, 1);
    const gamma = Math.acos(cosGamma);

    leg.coxaPivot.rotation.y = hipYaw;
    leg.femurPivot.rotation.z = alpha + beta;
    leg.tibiaPivot.rotation.z = -(Math.PI - gamma);
}

/**
 * Physics-driven skeletal controller for the 3D Drosophila rig.
 * Handles aerodynamic flight wingbeat, feathering, motion-blur fans, body banking,
 * spring-damped flight leg tuck, automatic landing-gear deployment, grounded 6-leg IK,
 * proboscis feeding, and Drosophila foreleg-rubbing grooming.
 */
export function createFlyPhysicsController(rig) {
    const state = {
        elapsed: 0,
        wingPhase: 0,
        landBlend: 0,
        groomTimer: 0,
        prevYaw: 0,
        bankAngle: 0,
        pitchAngle: 0,
        velSmooth: 0.45,
        headYaw: 0,
        headPitch: 0,
        abdomenPitch: 0,
        walkPhase: 0
    };

    const _footTarget = { x: 0, y: 0, z: 0 };

    function update(dt, simFly, focusWorldPos) {
        const safeDt = Math.min(Math.max(dt, 0.001), 0.05);
        state.elapsed += safeDt;

        const isLanded = Boolean(simFly && simFly.landed);
        const mode = (simFly && simFly.behaviorMode) ? simFly.behaviorMode : 'EXPLORE';
        const perchSurface = (simFly && simFly.perchSurface) ? simFly.perchSurface : 'NONE';
        const surfaceY = (simFly && Number.isFinite(simFly.surfaceY)) ? simFly.surfaceY : 0.0;

        // Smooth landing / takeoff transition (0 = flying, 1 = fully landed)
        const targetLand = isLanded ? 1.0 : 0.0;
        const landRate = isLanded ? 7.5 : 11.5; // rapid panic takeoff, gentle landing
        state.landBlend += (targetLand - state.landBlend) * Math.min(1, safeDt * landRate);

        const targetVel = (simFly && Number.isFinite(simFly.velocity)) ? simFly.velocity : 0.45;
        state.velSmooth += (targetVel - state.velSmooth) * Math.min(1, safeDt * 8.0);

        // Compute turn-rate banking and acceleration pitch from root yaw delta
        const curYaw = rig.root.rotation.y;
        let dYaw = curYaw - state.prevYaw;
        while (dYaw > Math.PI) dYaw -= Math.PI * 2;
        while (dYaw < -Math.PI) dYaw += Math.PI * 2;
        state.prevYaw = curYaw;

        const yawRate = dYaw / safeDt;
        const flightFactor = 1.0 - state.landBlend;
        const targetBank = THREE.MathUtils.clamp(-yawRate * 0.14, -0.52, 0.52) * flightFactor;
        const escapeUrgency = mode === 'ESCAPE' ? 1.0 : (mode === 'INVESTIGATE' ? 0.55 : 0.25);

        // Nose tilts forward slightly in fast flight, dips toward bowl rim when feeding
        let targetPitch = -0.10 - state.velSmooth * 0.22;
        if (isLanded) {
            targetPitch = (perchSurface === 'BOWL_RIM') ? 0.15 : 0.03;
        }
        state.bankAngle += (targetBank - state.bankAngle) * Math.min(1, safeDt * 9.0);
        state.pitchAngle += (targetPitch - state.pitchAngle) * Math.min(1, safeDt * 7.5);

        // Body attitude + subtle hovering lift or calm resting breath
        const hoverBob = Math.sin(state.elapsed * 14.0) * 0.022 * flightFactor;
        const restBreath = Math.sin(state.elapsed * 3.1) * 0.008 * state.landBlend;
        rig.bodyPivot.position.y = hoverBob + restBreath;
        rig.bodyPivot.rotation.z = state.bankAngle;
        rig.bodyPivot.rotation.x = state.pitchAngle;

        // Lifelike Green Bottle Fly abdominal breathing expansion & flight thrust flex
        const breathWave = Math.sin(state.elapsed * 3.6);
        const targetAbdPitch = flightFactor * (-0.06 - escapeUrgency * 0.08 + Math.sin(state.elapsed * 18.0) * 0.025)
            + state.landBlend * (-0.05 + breathWave * 0.055);
        state.abdomenPitch += (targetAbdPitch - state.abdomenPitch) * Math.min(1, safeDt * 10.0);
        if (rig.abdomenJoint) {
            rig.abdomenJoint.rotation.x = state.abdomenPitch;
            // Subtle rhythmic abdominal breathing pulse while idling/perched
            const breathExpand = 1.0 + state.landBlend * breathWave * 0.048;
            rig.abdomenJoint.scale.set(1.0 + state.landBlend * breathWave * 0.025, breathExpand, 1.0);
        }

        // Anxious blowfly head micro-glances when idling + sensory target tracking in flight
        const idleTwitch = Math.sin(state.elapsed * 2.1) * 0.07 + Math.sin(state.elapsed * 7.3) * 0.025;
        let desiredHeadYaw = idleTwitch * state.landBlend;
        let desiredHeadPitch = (isLanded && perchSurface === 'BOWL_RIM') ? 0.14 : (Math.sin(state.elapsed * 3.1) * 0.03 * state.landBlend);
        if (focusWorldPos && !isLanded) {
            const dx = focusWorldPos.x - rig.root.position.x;
            const dz = focusWorldPos.z - rig.root.position.z;
            const dy = (focusWorldPos.y || 0.8) - rig.root.position.y;
            const dist = Math.hypot(dx, dz);
            if (dist > 0.4) {
                const worldAngle = Math.atan2(dx, dz);
                let relYaw = worldAngle - curYaw;
                while (relYaw > Math.PI) relYaw -= Math.PI * 2;
                while (relYaw < -Math.PI) relYaw += Math.PI * 2;
                desiredHeadYaw = THREE.MathUtils.clamp(relYaw * 0.55, -0.32, 0.32);
                desiredHeadPitch = THREE.MathUtils.clamp(-Math.atan2(dy, dist) * 0.45, -0.18, 0.22);
            }
        }
        state.headYaw += (desiredHeadYaw - state.headYaw) * Math.min(1, safeDt * 8.0);
        state.headPitch += (desiredHeadPitch - state.headPitch) * Math.min(1, safeDt * 8.0);
        if (rig.headJoint) {
            rig.headJoint.rotation.y = state.headYaw;
            rig.headJoint.rotation.x = state.headPitch;
        }

        // Proboscis feeding extension pulse when sipping at Ceramic Food Bowl
        if (rig.proboscisPivot) {
            const sipActive = (perchSurface === 'BOWL_RIM') ? state.landBlend : 0.0;
            const sipPulse = 0.5 + 0.5 * Math.sin(state.elapsed * 8.5);
            rig.proboscisPivot.scale.y = 0.55 + sipActive * (0.45 + sipPulse * 0.28);
            rig.proboscisPivot.rotation.x = 0.22 + sipActive * (0.34 + sipPulse * 0.14);
        }

        // Antennae subtle sensory vibration
        const antBuzz = Math.sin(state.elapsed * (isLanded ? 5.5 : 19.0)) * (isLanded ? 0.09 : 0.05);
        if (rig.antennaL) rig.antennaL.rotation.x = 0.32 + antBuzz;
        if (rig.antennaR) rig.antennaR.rotation.x = 0.32 - antBuzz;

        // Wingbeat physics: figure-8 stroke + aerodynamic pitch feathering + dynamic blur fan
        const wingHz = (simFly && simFly.wingFreqHz > 10) ? simFly.wingFreqHz : 210.0;
        const visualRate = 28.0 + (wingHz / 280.0) * 38.0; // crisp aliased motion at 60 FPS
        state.wingPhase += safeDt * visualRate * (0.15 + 0.85 * flightFactor);

        const strokeSin = Math.sin(state.wingPhase);
        const featherCos = Math.cos(state.wingPhase);
        const strokeAmp = (0.58 + escapeUrgency * 0.26) * flightFactor;

        // Resting blowfly V-spread wing fold with occasional anxious wing micro-twitch
        const wingTwitch = Math.pow(Math.max(0, Math.sin(state.elapsed * 2.4)), 14) * 0.09;
        const restFlap = 0.14 + Math.sin(state.elapsed * 3.6) * 0.018 + wingTwitch;
        const restSweep = 0.44 - wingTwitch * 0.45;
        const restFeather = 0.10;

        // Active flight angles
        const flyFlap = 0.18 + strokeSin * strokeAmp;
        const flySweep = -0.14 + strokeSin * 0.12;
        const flyFeather = featherCos * 0.42;

        const flap = THREE.MathUtils.lerp(flyFlap, restFlap, state.landBlend);
        const sweep = THREE.MathUtils.lerp(flySweep, restSweep, state.landBlend);
        const feather = THREE.MathUtils.lerp(flyFeather, restFeather, state.landBlend);

        rig.leftWingPivot.rotation.set(feather, -sweep, -flap);
        rig.rightWingPivot.rotation.set(feather, sweep, flap);

        // Restrained high-speed wing motion-blur fans so veined membranes stay crisp
        const blurOpacity = THREE.MathUtils.clamp((0.09 + escapeUrgency * 0.09) * flightFactor, 0.0, 0.18);
        if (rig.leftBlurMat) rig.leftBlurMat.opacity = blurOpacity;
        if (rig.rightBlurMat) rig.rightBlurMat.opacity = blurOpacity;
        if (rig.leftWingBlur) rig.leftWingBlur.visible = blurOpacity > 0.02;
        if (rig.rightWingBlur) rig.rightWingBlur.visible = blurOpacity > 0.02;

        // Leg physics: grounded 2-bone IK + Drosophila foreleg grooming vs. aerodynamic flight tuck
        const bodyWorldY = rig.root.position.y;
        const bodyScale = rig.bodyScale;
        // Convert world floor contact height into body-local Y coordinate
        const rawLocalFloorY = (surfaceY - bodyWorldY) / bodyScale;
        const groundedFootY = THREE.MathUtils.clamp(rawLocalFloorY, -0.44, -0.12);

        // Landing-gear deployment smoothly extends legs as the fly descends within 1.15 units of a surface
        const altitudeAbove = Math.max(0.0, bodyWorldY - surfaceY);
        const gearDeploy = isLanded ? 1.0 : THREE.MathUtils.clamp(1.0 - (altitudeAbove - 0.45) / 0.85, 0.0, 1.0);

        // Foreleg grooming cycle when calmly perched (not actively sipping in food bowl)
        let groomFactor = 0.0;
        if (isLanded && perchSurface !== 'BOWL_RIM') {
            state.groomTimer += safeDt;
            const cyc = state.groomTimer % 3.6;
            if (cyc > 0.8 && cyc < 2.6) {
                groomFactor = Math.sin(((cyc - 0.8) / 1.8) * Math.PI);
            }
        } else {
            state.groomTimer = 0;
        }

        for (let i = 0; i < rig.legs.length; i++) {
            const leg = rig.legs[i];
            const s = leg.side; // -1 left, +1 right

            // 1. Flight tuck target (compact streamlined fold under thorax & trailing hind legs)
            const tuckWave = Math.sin(state.elapsed * 9.0 + i * 1.1) * 0.012 * flightFactor;
            const tuckX = leg.tuckTarget[0] + s * tuckWave;
            const tuckY = leg.tuckTarget[1] + tuckWave;
            const tuckZ = leg.tuckTarget[2];

            // 2. Grounded / landing-gear contact target on real surfaceY
            let standX = leg.standTarget[0];
            let standY = groundedFootY;
            let standZ = leg.standTarget[2];

            // Foreleg rubbing grooming motion (lifts front legs in front of compound eyes & rubs tarsi)
            if (groomFactor > 0.01 && leg.pair === 'FRONT') {
                const rub = Math.sin(state.elapsed * 26.0 + (s > 0 ? 0 : Math.PI));
                const gX = s * (0.045 + 0.025 * Math.abs(rub));
                const gY = -0.02 + 0.03 * rub;
                const gZ = 0.42 + 0.04 * Math.cos(state.elapsed * 26.0);
                standX = THREE.MathUtils.lerp(standX, gX, groomFactor);
                standY = THREE.MathUtils.lerp(standY, gY, groomFactor);
                standZ = THREE.MathUtils.lerp(standZ, gZ, groomFactor);
            } else if (isLanded && perchSurface === 'BOWL_RIM' && leg.pair === 'FRONT') {
                // Subtle tactile rim tapping while feeding
                const tap = Math.max(0, Math.sin(state.elapsed * 6.5 + (s > 0 ? 0 : 1.8))) * 0.028;
                standY += tap;
            }

            // Blend smoothly between aerodynamic flight tuck and landed IK foot contact
            const ikMix = Math.max(state.landBlend, gearDeploy * 0.85);
            _footTarget.x = THREE.MathUtils.lerp(tuckX, standX, ikMix);
            _footTarget.y = THREE.MathUtils.lerp(tuckY, standY, ikMix);
            _footTarget.z = THREE.MathUtils.lerp(tuckZ, standZ, ikMix);

            solveTwoBoneInsectLeg(leg, _footTarget.x, _footTarget.y, _footTarget.z);
        }
    }

    function reset() {
        state.landBlend = 0;
        state.groomTimer = 0;
        state.bankAngle = 0;
        state.pitchAngle = 0;
        state.headYaw = 0;
        state.headPitch = 0;
    }

    return { update, reset };
}
