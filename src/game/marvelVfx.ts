import * as THREE from 'three';
import { VfxEngine } from './vfxEngine';
import { SpellDefinition, SpellId } from './types';

function disposeObj(root: THREE.Object3D) {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach((m) => m.dispose());
    }
  });
}

export function isMarvelSpell(id: SpellId): boolean {
  return id.startsWith('marvel_');
}

/**
 * Triggers completely distinct, bespoke 3D world events for all 12 Marvel heroes!
 * Zero recycled spheres — every hero has its own signature animated 3D spectacle.
 */
export function triggerMarvelEvent(
  vfx: VfxEngine,
  spell: SpellDefinition,
  handWorldPos: THREE.Vector3,
  target: THREE.Vector3,
  powerScale: number,
  onImpact: (pos: THREE.Vector3) => void,
) {
  const pScale = THREE.MathUtils.clamp(powerScale, 1, 3.8);
  const scaledRadius = spell.blastRadius * (0.78 + pScale * 0.42);
  const scaledSmoke = Math.min(60, Math.round(spell.smokeCount * (0.85 + pScale * 0.2)));
  const parent = vfx.group;

  // 1. IRON MAN — Repulsor Unibeam + 10 Spiraling Micro-Missile Salvo!
  if (spell.id === 'marvel_ironman') {
    const dist = Math.max(12, handWorldPos.distanceTo(target));
    const beamGrp = new THREE.Group();
    const mid = handWorldPos.clone().add(target).multiplyScalar(0.5);
    beamGrp.position.copy(mid);
    beamGrp.lookAt(target);

    const core = new THREE.Mesh(
      new THREE.CylinderGeometry(1.5 * pScale, 2.2 * pScale, dist, 10, 1, true),
      new THREE.MeshBasicMaterial({ color: '#e0f2fe', transparent: true, opacity: 0.98 }),
    );
    core.rotation.x = Math.PI / 2;
    const outer = new THREE.Mesh(
      new THREE.CylinderGeometry(3.4 * pScale, 4.6 * pScale, dist, 12, 1, true),
      new THREE.MeshBasicMaterial({
        color: '#facc15',
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      }),
    );
    outer.rotation.x = Math.PI / 2;
    beamGrp.add(core, outer);
    parent.add(beamGrp);

    // 10 micro-missiles arcing in from high above!
    const missiles: Array<{ mesh: THREE.Mesh; start: THREE.Vector3; dest: THREE.Vector3; delay: number; hit: boolean }> = [];
    for (let i = 0; i < 10; i++) {
      const m = new THREE.Mesh(
        new THREE.ConeGeometry(0.95, 4.4, 6),
        new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? '#ef4444' : '#facc15' }),
      );
      m.rotation.x = Math.PI;
      const ang = (i / 10) * Math.PI * 2;
      const r = 12 + (i % 3) * 14;
      const start = new THREE.Vector3(target.x + Math.cos(ang) * 42, target.y + 88 + i * 4, target.z + Math.sin(ang) * 42);
      const dest = new THREE.Vector3(target.x + Math.cos(ang) * r, target.y, target.z + Math.sin(ang) * r);
      m.position.copy(start);
      parent.add(m);
      missiles.push({ mesh: m, start, dest, delay: 0.06 * i, hit: false });
    }

    let age = 0;
    const anim = () => {
      age += 0.016;
      const bf = Math.min(1, age / 0.55);
      outer.scale.set(1 + bf * 0.8, 1, 1 + bf * 0.8);
      (core.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - bf);
      (outer.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.78 * (1 - bf));

      let alive = bf < 1;
      missiles.forEach((ms) => {
        const mt = (age - ms.delay) / 0.42;
        if (mt >= 0 && mt < 1) {
          alive = true;
          ms.mesh.position.lerpVectors(ms.start, ms.dest, mt);
          ms.mesh.lookAt(ms.dest);
          ms.mesh.rotateX(Math.PI / 2);
        } else if (mt >= 1 && !ms.hit) {
          ms.hit = true;
          parent.remove(ms.mesh);
          disposeObj(ms.mesh);
          vfx.spawnSparks(ms.dest, '#ef4444', '#facc15', 10);
          vfx.spawnShockRing(ms.dest, '#f97316', 14, false, 0.4);
          vfx.spawnDenseSmokePlume(ms.dest, 4, '#1f1612', '#f97316', 0.8, true);
        } else if (mt < 0) {
          alive = true;
        }
      });

      if (alive) {
        requestAnimationFrame(anim);
      } else {
        parent.remove(beamGrp);
        disposeObj(beamGrp);
      }
    };
    requestAnimationFrame(anim);

    vfx.spawnShockRing(target, '#ef4444', scaledRadius * 1.35, true, 0.82);
    vfx.spawnSparks(target, '#38bdf8', '#facc15', 44);
    vfx.spawnDenseSmokePlume(target, scaledSmoke, '#1f1612', '#f97316', 1.35, true);
    vfx.spawnCrater(target, scaledRadius * 0.72, false);
    onImpact(target);
    return;
  }

  // 2. THOR — Rainbow Bifrost Sky Column + Spinning Stormbreaker + Lightning Convergence!
  if (spell.id === 'marvel_thor') {
    const bifrost = new THREE.Group();
    bifrost.position.set(target.x, target.y, target.z);
    const rainbow = ['#ef4444', '#f97316', '#facc15', '#22c55e', '#38bdf8', '#a855f7'];
    rainbow.forEach((col, i) => {
      const strip = new THREE.Mesh(
        new THREE.CylinderGeometry(3.2 + i * 1.5, 4.2 + i * 1.8, 150, 8, 1, true, (i / 6) * Math.PI * 2, Math.PI * 0.48),
        new THREE.MeshBasicMaterial({
          color: col,
          transparent: true,
          opacity: 0.56,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      strip.position.y = 75;
      bifrost.add(strip);
    });
    parent.add(bifrost);

    // Spinning Stormbreaker axe plummeting from the Bifrost sky!
    const axe = new THREE.Group();
    const handle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.65, 0.85, 15, 7),
      new THREE.MeshBasicMaterial({ color: '#78350f' }),
    );
    const blade = new THREE.Mesh(
      new THREE.BoxGeometry(10.5, 5.2, 1.4),
      new THREE.MeshBasicMaterial({ color: '#e2e8f0' }),
    );
    blade.position.y = 5.5;
    const edgeGlow = new THREE.Mesh(
      new THREE.BoxGeometry(11.4, 5.8, 0.6),
      new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.85 }),
    );
    edgeGlow.position.y = 5.5;
    axe.add(handle, blade, edgeGlow);
    axe.position.set(target.x, target.y + 125, target.z);
    parent.add(axe);

    let age = 0;
    const anim = () => {
      age += 0.016;
      const f = Math.min(1, age / 0.58);
      axe.position.y = target.y + 125 * (1 - Math.pow(f, 1.6));
      axe.rotation.z += 0.45;
      bifrost.rotation.y += 0.08;
      if (f < 1) {
        requestAnimationFrame(anim);
      } else {
        parent.remove(axe);
        disposeObj(axe);
        setTimeout(() => {
          parent.remove(bifrost);
          disposeObj(bifrost);
        }, 720);
      }
    };
    requestAnimationFrame(anim);

    vfx.spawnSpiralLightningConvergence(
      target,
      pScale,
      '#38bdf8',
      '#ffffff',
      scaledRadius,
      scaledSmoke,
      '#0c1829',
      '#7dd3fc',
      onImpact,
    );
    return;
  }

  // 3. HULK — Colossal Green Gamma Fist Sky-Slam + Jagged Emerald Earth Waves!
  if (spell.id === 'marvel_hulk') {
    const fist = new THREE.Group();
    const fistMat = new THREE.MeshToonMaterial({ color: 0x16a34a });
    const block = new THREE.Mesh(new THREE.BoxGeometry(18 * pScale, 15 * pScale, 16 * pScale), fistMat);
    fist.add(block);
    for (let k = 0; k < 4; k++) {
      const knuckle = new THREE.Mesh(new THREE.BoxGeometry(3.8 * pScale, 5.2 * pScale, 5.4 * pScale), fistMat);
      knuckle.position.set((k - 1.5) * 4.2 * pScale, -6.5 * pScale, 6 * pScale);
      fist.add(knuckle);
    }
    fist.position.set(target.x, target.y + 92, target.z);
    parent.add(fist);

    let age = 0;
    const drop = () => {
      age += 0.016;
      const f = Math.min(1, age / 0.28);
      fist.position.y = target.y + 92 * (1 - f * f) + 6;
      if (f < 1) {
        requestAnimationFrame(drop);
      } else {
        // Shatter emerald earth plates outward!
        for (let i = 0; i < 10; i++) {
          const ang = (i / 10) * Math.PI * 2;
          const slab = new THREE.Mesh(
            new THREE.BoxGeometry(9 * pScale, 4.5, 16 * pScale),
            new THREE.MeshToonMaterial({ color: i % 2 === 0 ? 0x22c55e : 0x4ade80 }),
          );
          slab.position.set(target.x + Math.cos(ang) * 20, target.y + 2, target.z + Math.sin(ang) * 20);
          slab.rotation.set(Math.sin(ang) * 0.6, -ang, Math.cos(ang) * 0.6);
          parent.add(slab);
          setTimeout(() => {
            parent.remove(slab);
            disposeObj(slab);
          }, 950);
        }
        vfx.spawnShockRing(target, '#22c55e', scaledRadius * 1.65, true, 0.9);
        vfx.spawnShockRing(target, '#bef264', scaledRadius * 2.0, false, 0.8);
        vfx.spawnDenseSmokePlume(target, scaledSmoke, '#14261a', '#4ade80', 1.65, false);
        vfx.spawnSparks(target, '#22c55e', '#bef264', 46);
        vfx.spawnCrater(target, scaledRadius * 0.92, false);
        onImpact(target);

        setTimeout(() => {
          parent.remove(fist);
          disposeObj(fist);
        }, 520);
      }
    };
    requestAnimationFrame(drop);
    return;
  }

  // 4. CAPTAIN AMERICA — Spinning Star Vibranium Shield Ricocheting Across 5 Targets!
  if (spell.id === 'marvel_cap') {
    const shield = new THREE.Group();
    const outerRed = new THREE.Mesh(
      new THREE.CylinderGeometry(7.2, 7.2, 0.9, 24),
      new THREE.MeshBasicMaterial({ color: '#dc2626' }),
    );
    const whiteRing = new THREE.Mesh(
      new THREE.CylinderGeometry(5.5, 5.5, 1.05, 24),
      new THREE.MeshBasicMaterial({ color: '#f8fafc' }),
    );
    const innerRed = new THREE.Mesh(
      new THREE.CylinderGeometry(3.9, 3.9, 1.18, 24),
      new THREE.MeshBasicMaterial({ color: '#dc2626' }),
    );
    const centerBlue = new THREE.Mesh(
      new THREE.CylinderGeometry(2.3, 2.3, 1.32, 20),
      new THREE.MeshBasicMaterial({ color: '#2563eb' }),
    );
    const star = new THREE.Mesh(
      new THREE.OctahedronGeometry(1.4, 0),
      new THREE.MeshBasicMaterial({ color: '#ffffff' }),
    );
    star.position.y = 0.8;
    shield.add(outerRed, whiteRing, innerRed, centerBlue, star);
    parent.add(shield);

    const bouncePts = [
      handWorldPos.clone(),
      target.clone().add(new THREE.Vector3(0, 12, 0)),
      target.clone().add(new THREE.Vector3(28, 16, -22)),
      target.clone().add(new THREE.Vector3(-32, 18, -14)),
      target.clone().add(new THREE.Vector3(18, 14, 24)),
      target.clone().add(new THREE.Vector3(-12, 10, 18)),
    ];

    let age = 0;
    const totalDur = 0.85;
    let lastBounce = 0;
    const anim = () => {
      age += 0.016;
      const f = Math.min(1, age / totalDur);
      const segF = f * (bouncePts.length - 1);
      const idx = Math.min(bouncePts.length - 2, Math.floor(segF));
      const localT = segF - idx;
      shield.position.lerpVectors(bouncePts[idx], bouncePts[idx + 1], localT);
      shield.rotation.y += 0.65;
      if (idx > lastBounce) {
        lastBounce = idx;
        vfx.spawnSparks(shield.position, '#38bdf8', '#ffffff', 16);
        vfx.spawnShockRing(shield.position, '#2563eb', 18, false, 0.35);
      }
      if (f < 1) {
        requestAnimationFrame(anim);
      } else {
        parent.remove(shield);
        disposeObj(shield);
      }
    };
    requestAnimationFrame(anim);

    vfx.spawnShockRing(target, '#ef4444', scaledRadius * 1.25, false, 0.72);
    vfx.spawnDenseSmokePlume(target, scaledSmoke, '#1e293b', '#e2e8f0', 1.15, false);
    vfx.spawnSparks(target, '#2563eb', '#ef4444', 36);
    onImpact(target);
    return;
  }

  // 5. DOCTOR STRANGE — 3 Giant Orange Sling-Ring Portals Firing Mandala Beams + Glass Mirror Shards!
  if (spell.id === 'marvel_strange') {
    const portals: THREE.Group[] = [];
    for (let i = 0; i < 3; i++) {
      const ang = (i / 3) * Math.PI * 2;
      const pGrp = new THREE.Group();
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(13, 1.45, 8, 30),
        new THREE.MeshBasicMaterial({ color: '#f97316', transparent: true, opacity: 0.96 }),
      );
      const inner = new THREE.Mesh(
        new THREE.TorusGeometry(10.8, 0.55, 6, 24),
        new THREE.MeshBasicMaterial({ color: '#fde047', transparent: true, opacity: 0.9 }),
      );
      const voidDisc = new THREE.Mesh(
        new THREE.CircleGeometry(10.2, 20),
        new THREE.MeshBasicMaterial({ color: '#451a03', transparent: true, opacity: 0.65, side: THREE.DoubleSide }),
      );
      pGrp.add(voidDisc, ring, inner);
      pGrp.position.set(
        target.x + Math.cos(ang) * 30,
        target.y + 32 + i * 6,
        target.z + Math.sin(ang) * 30,
      );
      pGrp.lookAt(target);
      parent.add(pGrp);
      portals.push(pGrp);
    }

    // Mirror dimension spinning glass panes
    const shards: THREE.Mesh[] = [];
    for (let s = 0; s < 10; s++) {
      const pane = new THREE.Mesh(
        new THREE.PlaneGeometry(8, 12),
        new THREE.MeshBasicMaterial({
          color: s % 2 === 0 ? '#fde047' : '#fb923c',
          transparent: true,
          opacity: 0.52,
          side: THREE.DoubleSide,
        }),
      );
      pane.position.set(target.x + (Math.random() - 0.5) * 44, target.y + 18 + Math.random() * 24, target.z + (Math.random() - 0.5) * 44);
      pane.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      parent.add(pane);
      shards.push(pane);
    }

    let age = 0;
    const anim = () => {
      age += 0.016;
      const f = Math.min(1, age / 1.35);
      portals.forEach((p, idx) => {
        p.rotation.z += 0.22 * (idx % 2 === 0 ? 1 : -1);
        p.scale.setScalar(f < 0.8 ? 1 : Math.max(0.05, (1 - f) * 5));
      });
      shards.forEach((sh) => {
        sh.rotation.y += 0.06;
        sh.position.y += 0.14;
      });
      if (f < 1) {
        requestAnimationFrame(anim);
      } else {
        portals.forEach((p) => {
          parent.remove(p);
          disposeObj(p);
        });
        shards.forEach((sh) => {
          parent.remove(sh);
          disposeObj(sh);
        });
      }
    };
    requestAnimationFrame(anim);

    vfx.spawnShockRing(target, '#f97316', scaledRadius * 1.45, false, 0.88);
    vfx.spawnSparks(target, '#fde047', '#f97316', 50);
    vfx.spawnDenseSmokePlume(target, scaledSmoke, '#2c180b', '#fb923c', 1.2, false);
    onImpact(target);
    return;
  }

  // 6. SCARLET WITCH — Translucent Crimson Hexagon Chaos Reality Barrier Dome!
  if (spell.id === 'marvel_wanda') {
    const hexDome = new THREE.Mesh(
      new THREE.CylinderGeometry(scaledRadius * 0.72, scaledRadius * 0.72, 48, 6, 1, false),
      new THREE.MeshBasicMaterial({
        color: '#dc2626',
        transparent: true,
        opacity: 0.34,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    const hexWire = new THREE.Mesh(
      new THREE.CylinderGeometry(scaledRadius * 0.74, scaledRadius * 0.74, 48, 6, 4, true),
      new THREE.MeshBasicMaterial({ color: '#fda4af', wireframe: true, transparent: true, opacity: 0.85 }),
    );
    hexDome.position.set(target.x, target.y + 24, target.z);
    hexWire.position.copy(hexDome.position);
    parent.add(hexDome, hexWire);

    let age = 0;
    const anim = () => {
      age += 0.016;
      const f = Math.min(1, age / 1.25);
      const sc = f < 0.7 ? 0.2 + f * 1.3 : Math.max(0.05, 1.11 * (1 - (f - 0.7) / 0.3));
      hexDome.scale.set(sc, 1, sc);
      hexWire.scale.set(sc, 1, sc);
      hexWire.rotation.y += 0.09;
      if (f < 1) {
        requestAnimationFrame(anim);
      } else {
        parent.remove(hexDome, hexWire);
        disposeObj(hexDome);
        disposeObj(hexWire);
      }
    };
    requestAnimationFrame(anim);

    vfx.spawnShockRing(target, '#dc2626', scaledRadius * 1.6, true, 0.92);
    vfx.spawnSparks(target, '#f43f5e', '#fda4af', 48);
    vfx.spawnDenseSmokePlume(target, scaledSmoke, '#2b0b12', '#f43f5e', 1.45, false);
    vfx.spawnCrater(target, scaledRadius * 0.75, false);
    onImpact(target);
    return;
  }

  // 7. SPIDER-MAN — Live Pressurized Silk Web Rope Shooting from HAND -> Target + Giant Cobweb Net!
  if (spell.id === 'marvel_spiderman') {
    const startPos = handWorldPos.clone();
    const fullDist = Math.max(8, startPos.distanceTo(target));
    const webLineGroup = new THREE.Group();
    const dir = target.clone().sub(startPos).normalize();
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);

    const mainRope = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.46, 1, 7),
      new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.98 }),
    );
    mainRope.position.y = 0.5;
    webLineGroup.add(mainRope);

    // Spiraling twin silk micro-strands wrapped around the core shooting web rope!
    const spiralPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 24; i++) {
      const f = i / 24;
      const a = f * Math.PI * 10;
      spiralPts.push(new THREE.Vector3(Math.cos(a) * 0.48, f, Math.sin(a) * 0.48));
    }
    const spiralCurve = new THREE.CatmullRomCurve3(spiralPts);
    const spiralTube = new THREE.Mesh(
      new THREE.TubeGeometry(spiralCurve, 28, 0.14, 5, false),
      new THREE.MeshBasicMaterial({ color: '#e2e8f0', transparent: true, opacity: 0.9 }),
    );
    webLineGroup.add(spiralTube);

    webLineGroup.position.copy(startPos);
    webLineGroup.quaternion.copy(quat);
    webLineGroup.scale.set(1, 0.01, 1);
    parent.add(webLineGroup);

    // Cobweb impact net built when the silk rope strikes the target
    const webNet = new THREE.Group();
    webNet.position.set(target.x, target.y + 3.5, target.z);
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2;
      const len = scaledRadius * (0.9 + (i % 2) * 0.3);
      const strand = new THREE.Mesh(
        new THREE.CylinderGeometry(0.26, 0.48, len, 5),
        new THREE.MeshBasicMaterial({ color: '#f8fafc', transparent: true, opacity: 0.94 }),
      );
      strand.position.set(Math.cos(ang) * len * 0.5, 2 + (i % 3) * 3, Math.sin(ang) * len * 0.5);
      strand.rotation.z = Math.PI / 2;
      strand.rotation.y = -ang;
      webNet.add(strand);
    }
    for (let r = 0; r < 3; r++) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(9 + r * 9, 0.52, 6, 16),
        new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.92 }),
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 1.5 + r * 1.4;
      webNet.add(ring);
    }
    webNet.visible = false;
    parent.add(webNet);

    let age = 0;
    let struck = false;
    const anim = () => {
      age += 0.016;
      const shootFrac = Math.min(1, age / 0.16);
      const lifeFrac = Math.min(1, age / 1.35);

      // Shoot rope rapidly from hand out to target, then hold taut & fade!
      const curLen = fullDist * shootFrac;
      webLineGroup.scale.set(
        Math.max(0.25, 1 - Math.max(0, lifeFrac - 0.55) * 1.5),
        Math.max(0.5, curLen),
        Math.max(0.25, 1 - Math.max(0, lifeFrac - 0.55) * 1.5),
      );

      if (shootFrac >= 1 && !struck) {
        struck = true;
        webNet.visible = true;
        vfx.spawnShockRing(target, '#e11d48', scaledRadius * 1.3, false, 0.65);
        vfx.spawnSparks(target, '#ffffff', '#e11d48', 34);
        vfx.spawnDenseSmokePlume(target, scaledSmoke, '#1e293b', '#cbd5e1', 1.05, false);
        onImpact(target);
      }
      if (struck) {
        const nf = Math.min(1, (age - 0.16) / 1.19);
        const sc = nf < 0.2 ? 0.35 + (nf / 0.2) * 0.85 : 1.2 - (nf - 0.2) * 0.55;
        webNet.scale.set(sc, 1, sc);
        webNet.traverse((o) => {
          if (o instanceof THREE.Mesh) {
            (o.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.94 * (1 - nf));
          }
        });
      }
      if (lifeFrac < 1) {
        requestAnimationFrame(anim);
      } else {
        parent.remove(webLineGroup, webNet);
        disposeObj(webLineGroup);
        disposeObj(webNet);
      }
    };
    requestAnimationFrame(anim);
    return;
  }

  // 8. BLACK PANTHER — Violet Vibranium Kinetic Claw Dome & Shock Pulse!
  if (spell.id === 'marvel_panther') {
    const clawGrp = new THREE.Group();
    clawGrp.position.set(target.x, target.y + 12, target.z);
    for (let i = -1; i <= 1; i++) {
      const claw = new THREE.Mesh(
        new THREE.TorusGeometry(18, 1.35, 6, 22, Math.PI * 0.9),
        new THREE.MeshBasicMaterial({ color: i === 0 ? '#e9d5ff' : '#7c3aed', transparent: true, opacity: 0.96 }),
      );
      claw.position.set(i * 4.5, 0, i * 2);
      claw.rotation.set(0.35, 0.25, -0.4);
      clawGrp.add(claw);
    }
    parent.add(clawGrp);

    let age = 0;
    const anim = () => {
      age += 0.016;
      const f = Math.min(1, age / 0.72);
      clawGrp.scale.setScalar(0.6 + f * 2.2);
      clawGrp.traverse((o) => {
        if (o instanceof THREE.Mesh) (o.material as THREE.MeshBasicMaterial).opacity = 1 - f;
      });
      if (f < 1) {
        requestAnimationFrame(anim);
      } else {
        parent.remove(clawGrp);
        disposeObj(clawGrp);
      }
    };
    requestAnimationFrame(anim);

    vfx.spawnShockRing(target, '#7c3aed', scaledRadius * 1.68, true, 0.88);
    vfx.spawnShockRing(target, '#e9d5ff', scaledRadius * 2.0, false, 0.72);
    vfx.spawnSparks(target, '#a855f7', '#e9d5ff', 52);
    vfx.spawnDenseSmokePlume(target, scaledSmoke, '#180a2b', '#a855f7', 1.45, false);
    onImpact(target);
    return;
  }

  // 9. THANOS — 6 Colored Infinity Stones Orbit & Snap + Burning Moon Crash!
  if (spell.id === 'marvel_thanos') {
    const stoneCols = ['#a855f7', '#2563eb', '#ef4444', '#f97316', '#22c55e', '#facc15'];
    const gauntlet = new THREE.Group();
    gauntlet.position.set(target.x, target.y + 34, target.z);
    stoneCols.forEach((col, i) => {
      const ang = (i / 6) * Math.PI * 2;
      const gem = new THREE.Mesh(
        new THREE.OctahedronGeometry(3.2, 0),
        new THREE.MeshBasicMaterial({ color: col }),
      );
      gem.position.set(Math.cos(ang) * 18, Math.sin(ang * 2) * 5, Math.sin(ang) * 18);
      gauntlet.add(gem);
    });
    parent.add(gauntlet);

    const moon = new THREE.Mesh(
      new THREE.DodecahedronGeometry(12, 1),
      new THREE.MeshToonMaterial({ color: 0x7c2d12 }),
    );
    moon.position.set(target.x + 28, target.y + 135, target.z - 22);
    parent.add(moon);

    let age = 0;
    let snapped = false;
    const anim = () => {
      age += 0.016;
      const f = Math.min(1, age / 0.85);
      gauntlet.rotation.y += 0.25;
      const shrink = Math.max(0.08, 1 - f * 0.92);
      gauntlet.scale.setScalar(shrink);
      moon.position.lerp(target, Math.min(1, f * 1.15));
      if (f >= 0.72 && !snapped) {
        snapped = true;
        stoneCols.forEach((col, i) => {
          vfx.spawnShockRing(target, col, scaledRadius * (1.2 + i * 0.16), false, 0.75 + i * 0.06);
        });
        vfx.spawnSparks(target, '#facc15', '#a855f7', 60);
        vfx.spawnDenseSmokePlume(target, scaledSmoke, '#1a1126', '#f59e0b', 2.0, true);
        vfx.spawnCrater(target, scaledRadius * 0.95, false);
        onImpact(target);
      }
      if (f < 1) {
        requestAnimationFrame(anim);
      } else {
        parent.remove(gauntlet, moon);
        disposeObj(gauntlet);
        disposeObj(moon);
      }
    };
    requestAnimationFrame(anim);
    return;
  }

  // 10. GIANT-MAN (Ant-Man) — Quantum Pym Tunnel Rings + Giant Boot Stomp!
  if (spell.id === 'marvel_antman') {
    const boot = new THREE.Group();
    const sole = new THREE.Mesh(
      new THREE.BoxGeometry(22, 6, 36),
      new THREE.MeshToonMaterial({ color: 0xef4444 }),
    );
    const ankle = new THREE.Mesh(
      new THREE.BoxGeometry(16, 32, 18),
      new THREE.MeshToonMaterial({ color: 0x1e293b }),
    );
    ankle.position.set(0, 18, -6);
    boot.add(sole, ankle);
    boot.position.set(target.x, target.y + 110, target.z);
    parent.add(boot);

    for (let i = 0; i < 4; i++) {
      vfx.spawnShockRing(
        target.clone().add(new THREE.Vector3(0, 8 + i * 16, 0)),
        i % 2 === 0 ? '#06b6d4' : '#ef4444',
        32 + i * 10,
        false,
        0.65,
      );
    }

    let age = 0;
    const anim = () => {
      age += 0.016;
      const f = Math.min(1, age / 0.34);
      boot.position.y = target.y + 110 * (1 - f * f) + 3;
      if (f < 1) {
        requestAnimationFrame(anim);
      } else {
        vfx.spawnShockRing(target, '#06b6d4', scaledRadius * 1.6, true, 0.88);
        vfx.spawnShockRing(target, '#ef4444', scaledRadius * 1.9, false, 0.78);
        vfx.spawnDenseSmokePlume(target, scaledSmoke, '#16242b', '#67e8f9', 1.65, false);
        vfx.spawnCrater(target, scaledRadius * 0.9, true);
        onImpact(target);
        setTimeout(() => {
          parent.remove(boot);
          disposeObj(boot);
        }, 620);
      }
    };
    requestAnimationFrame(anim);
    return;
  }

  // 11. WOLVERINE — Triple Parallel Adamantium Claw-Slash Barrage!
  if (spell.id === 'marvel_wolverine') {
    for (let b = 0; b < 3; b++) {
      setTimeout(() => {
        for (let c = -1; c <= 1; c++) {
          const arc = new THREE.Mesh(
            new THREE.TorusGeometry(20, 0.75, 6, 22, Math.PI * 0.95),
            new THREE.MeshBasicMaterial({ color: c === 0 ? '#ffffff' : '#facc15', transparent: true, opacity: 0.98 }),
          );
          arc.position.set(target.x + c * 3.8, target.y + 10 + b * 2, target.z);
          arc.rotation.set(0.35 + b * 0.4, b * 0.7, -0.5 + b * 0.95);
          parent.add(arc);
          setTimeout(() => {
            parent.remove(arc);
            disposeObj(arc);
          }, 320);
        }
        vfx.spawnSparks(target, '#facc15', '#e2e8f0', 22);
      }, b * 110);
    }
    vfx.spawnDenseSmokePlume(target, scaledSmoke, '#1e293b', '#94a3b8', 1.15, false);
    onImpact(target);
    return;
  }

  // 13. MARVEL SORCERER SUPREME — True King of All Magic!
  // Eye of Agamotto + Golden Sovereign Crown + 3 Counter-Rotating Mandalas + Sky Pillar + 12 Arcane Swords!
  if (spell.id === 'marvel_supreme') {
    const throne = new THREE.Group();
    throne.position.set(target.x, target.y, target.z);

    // Soaring Golden-Emerald Sovereign Sky Pillar
    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(8.5 * pScale, 13 * pScale, 165, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: '#10b981',
        transparent: true,
        opacity: 0.56,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    pillar.position.y = 82;
    const corePillar = new THREE.Mesh(
      new THREE.CylinderGeometry(3.2 * pScale, 4.8 * pScale, 175, 10, 1, true),
      new THREE.MeshBasicMaterial({ color: '#fef08a', transparent: true, opacity: 0.94 }),
    );
    corePillar.position.y = 86;
    throne.add(pillar, corePillar);

    // 3 Giant Counter-Rotating Arcane Mandala Rings stacked vertically
    const mandalas: THREE.Group[] = [];
    for (let m = 0; m < 3; m++) {
      const mGrp = new THREE.Group();
      mGrp.position.y = 14 + m * 24;
      const r = 24 + m * 11;
      const outer = new THREE.Mesh(
        new THREE.TorusGeometry(r, 1.35, 8, 36),
        new THREE.MeshBasicMaterial({ color: m % 2 === 0 ? '#eab308' : '#10b981', transparent: true, opacity: 0.96 }),
      );
      outer.rotation.x = Math.PI / 2;
      const squareFrame = new THREE.Mesh(
        new THREE.CylinderGeometry(r * 0.85, r * 0.85, 1.2, 4, 1, true),
        new THREE.MeshBasicMaterial({ color: '#fde047', side: THREE.DoubleSide, transparent: true, opacity: 0.88 }),
      );
      const hexFrame = new THREE.Mesh(
        new THREE.CylinderGeometry(r * 0.72, r * 0.72, 1.1, 6, 1, true),
        new THREE.MeshBasicMaterial({ color: '#34d399', side: THREE.DoubleSide, transparent: true, opacity: 0.86 }),
      );
      mGrp.add(outer, squareFrame, hexFrame);
      throne.add(mGrp);
      mandalas.push(mGrp);
    }

    // Eye of Agamotto emerald prism inside Golden Royal Crown
    const eyeGrp = new THREE.Group();
    eyeGrp.position.y = 48;
    const eyeGem = new THREE.Mesh(
      new THREE.OctahedronGeometry(7.2, 0),
      new THREE.MeshBasicMaterial({ color: '#10b981' }),
    );
    const eyeHalo = new THREE.Mesh(
      new THREE.TorusGeometry(11.5, 1.6, 8, 24),
      new THREE.MeshBasicMaterial({ color: '#facc15' }),
    );
    eyeGrp.add(eyeGem, eyeHalo);
    // 6-spike Royal Sovereign Crown floating above the Eye
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      const spike = new THREE.Mesh(
        new THREE.ConeGeometry(2.2, 10, 4),
        new THREE.MeshBasicMaterial({ color: '#fde047' }),
      );
      spike.position.set(Math.cos(a) * 11, 14, Math.sin(a) * 11);
      eyeGrp.add(spike);
    }
    throne.add(eyeGrp);

    // 12 Gleaming Arcane Flying Swords raining down around the kingdom!
    const swords: Array<{ mesh: THREE.Group; startY: number; destY: number; delay: number }> = [];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const rad = 22 + (i % 3) * 16;
      const sw = new THREE.Group();
      const blade = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 18, 0.45),
        new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? '#fde047' : '#34d399' }),
      );
      const guard = new THREE.Mesh(
        new THREE.BoxGeometry(4.6, 0.9, 1.1),
        new THREE.MeshBasicMaterial({ color: '#eab308' }),
      );
      guard.position.y = 7.5;
      sw.add(blade, guard);
      const startY = 128 + (i % 3) * 20;
      sw.position.set(Math.cos(a) * rad, startY, Math.sin(a) * rad);
      throne.add(sw);
      swords.push({ mesh: sw, startY, destY: 6, delay: i * 0.045 });
    }

    parent.add(throne);

    let sAge = 0;
    const anim = () => {
      sAge += 0.016;
      const f = Math.min(1, sAge / 1.9);
      mandalas.forEach((m, idx) => {
        m.rotation.y += (idx % 2 === 0 ? 0.09 : -0.11);
      });
      eyeGrp.rotation.y += 0.06;
      eyeGrp.position.y = 48 + Math.sin(sAge * 4) * 3;
      swords.forEach((s) => {
        const sf = Math.max(0, Math.min(1, (sAge - s.delay) / 0.36));
        s.mesh.position.y = THREE.MathUtils.lerp(s.startY, s.destY, sf * sf);
      });
      if (f > 0.72) {
        const fade = Math.max(0, 1 - (f - 0.72) / 0.28);
        throne.traverse((o) => {
          if (o instanceof THREE.Mesh) {
            const mat = o.material as THREE.MeshBasicMaterial;
            mat.transparent = true;
            mat.opacity = fade * 0.92;
          }
        });
      }
      if (f < 1) {
        requestAnimationFrame(anim);
      } else {
        parent.remove(throne);
        disposeObj(throne);
      }
    };
    requestAnimationFrame(anim);

    vfx.spawnShockRing(target, '#eab308', scaledRadius * 1.65, true, 0.95);
    vfx.spawnShockRing(target, '#10b981', scaledRadius * 2.05, false, 0.88);
    vfx.spawnSparks(target, '#fde047', '#10b981', 64);
    vfx.spawnDenseSmokePlume(target, scaledSmoke, '#12261e', '#fde047', 1.85, true);
    vfx.spawnCrater(target, scaledRadius * 0.92, true);
    onImpact(target);
    return;
  }

  // 12. GROOT — 14 Colossal Twisting Tree Roots & Emerald Vines Erupting from Ground!
  const forest = new THREE.Group();
  for (let i = 0; i < 14; i++) {
    const ang = (i / 14) * Math.PI * 2;
    const r = (i % 3 === 0 ? 0.25 : 0.65) * scaledRadius * 0.45;
    const h = 34 + (i % 4) * 14;
    const root = new THREE.Mesh(
      new THREE.ConeGeometry(3.8 + (i % 2) * 1.4, h, 5),
      new THREE.MeshToonMaterial({ color: i % 2 === 0 ? 0x713f12 : 0x4d7c0f }),
    );
    root.position.set(target.x + Math.cos(ang) * r, target.y + h * 0.38, target.z + Math.sin(ang) * r);
    root.rotation.set(Math.sin(ang) * 0.36, ang, Math.cos(ang) * -0.36);
    forest.add(root);
  }
  parent.add(forest);

  let gAge = 0;
  const grow = () => {
    gAge += 0.016;
    const f = Math.min(1, gAge / 1.35);
    const sy = f < 0.25 ? f / 0.25 : f < 0.78 ? 1 : Math.max(0.05, (1 - f) / 0.22);
    forest.scale.set(1, sy, 1);
    if (f < 1) {
      requestAnimationFrame(grow);
    } else {
      parent.remove(forest);
      disposeObj(forest);
    }
  };
  requestAnimationFrame(grow);

  vfx.spawnShockRing(target, '#65a30d', scaledRadius * 1.35, false, 0.85);
  vfx.spawnSparks(target, '#84cc16', '#a16207', 42);
  vfx.spawnDenseSmokePlume(target, scaledSmoke, '#261e12', '#84cc16', 1.35, false);
  onImpact(target);
}
