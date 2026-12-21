import * as THREE from 'three';
import { addInkOutline } from './toonTextures';
import { VfxEngine } from './vfxEngine';
import { SpellDefinition } from './types';

interface ActiveSummon {
  group: THREE.Group;
  kind: SpellDefinition['id'];
  target: THREE.Vector3;
  age: number;
  life: number;
  impactDone: boolean;
  onImpact: (pos: THREE.Vector3) => void;
  spell: SpellDefinition;
  // Articulated references
  leftArm?: THREE.Group;
  rightArm?: THREE.Group;
  leftWing?: THREE.Group;
  rightWing?: THREE.Group;
  crows?: Array<{ mesh: THREE.Group; angle: number; radius: number; height: number; speed: number; wingL: THREE.Mesh; wingR: THREE.Mesh }>;
  chargeStart?: THREE.Vector3;
  chargeEnd?: THREE.Vector3;
  boltTimer?: number;
  boltsFired?: number;
  smokeTimer?: number;
}

/** Dedicated 3D animated summon engine for Colossal Titans & Mythic Bird Swarms! */
export class SummonEngine {
  public readonly group = new THREE.Group();
  private active: ActiveSummon[] = [];
  private vfx: VfxEngine;

  constructor(vfx: VfxEngine) {
    this.vfx = vfx;
  }

  public isSummonSpell(id: SpellDefinition['id']): boolean {
    return (
      id === 'titan_colossus' ||
      id === 'titan_inferno' ||
      id === 'titan_armor' ||
      id === 'bird_phoenix' ||
      id === 'bird_crows' ||
      id === 'bird_thunder'
    );
  }

  public spawn(
    spell: SpellDefinition,
    target: THREE.Vector3,
    powerScale: number,
    onImpact: (hitPos: THREE.Vector3) => void,
  ) {
    const scaleBoost = 0.9 + Math.min(powerScale, 3.5) * 0.25;
    if (spell.id === 'titan_colossus' || spell.id === 'titan_inferno' || spell.id === 'titan_armor') {
      this.spawnTitan(spell, target, scaleBoost, onImpact);
      return;
    }
    if (spell.id === 'bird_phoenix') {
      this.spawnPhoenix(spell, target, scaleBoost, onImpact);
      return;
    }
    if (spell.id === 'bird_crows') {
      this.spawnCrowSwarm(spell, target, scaleBoost, onImpact);
      return;
    }
    if (spell.id === 'bird_thunder') {
      this.spawnThunderbird(spell, target, scaleBoost, onImpact);
    }
  }

  private spawnTitan(
    spell: SpellDefinition,
    target: THREE.Vector3,
    scaleBoost: number,
    onImpact: (hitPos: THREE.Vector3) => void,
  ) {
    const isColossus = spell.id === 'titan_colossus';
    const isInferno = spell.id === 'titan_inferno';
    const isArmor = spell.id === 'titan_armor';

    const g = new THREE.Group();
    const skinColor = isColossus ? 0xb9383b : isInferno ? 0x261714 : 0xcfa57c;
    const accentColor = isColossus ? 0xf1f5f9 : isInferno ? 0xff5a00 : 0x5c4d3f;
    const eyeColor = isInferno ? 0xffd000 : isColossus ? 0xffffff : 0xffae2b;

    const bodyMat = new THREE.MeshToonMaterial({ color: skinColor });
    const accentMat = new THREE.MeshToonMaterial({ color: accentColor });
    const eyeMat = new THREE.MeshBasicMaterial({ color: eyeColor });

    // Legs
    for (const s of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(6.5, 28, 7), bodyMat);
      leg.position.set(s * 6.5, 14, 0);
      addInkOutline(leg, 1.035);
      g.add(leg);
      if (isArmor) {
        const knee = new THREE.Mesh(new THREE.BoxGeometry(7.2, 7.5, 7.8), accentMat);
        knee.position.set(s * 6.5, 12, 0.8);
        addInkOutline(knee, 1.03);
        g.add(knee);
      }
    }

    // Muscular Torso
    const torso = new THREE.Mesh(new THREE.BoxGeometry(24, 30, 12), bodyMat);
    torso.position.y = 42;
    addInkOutline(torso, 1.03);
    g.add(torso);

    // Signature Titan Chest Details
    if (isInferno) {
      for (let i = 0; i < 4; i++) {
        const rib = new THREE.Mesh(
          new THREE.BoxGeometry(19, 1.8, 12.6),
          new THREE.MeshBasicMaterial({ color: 0xff6b00 }),
        );
        rib.position.y = 33 + i * 5.2;
        g.add(rib);
      }
    } else if (isArmor) {
      const plate = new THREE.Mesh(new THREE.BoxGeometry(25.4, 24, 13.4), accentMat);
      plate.position.set(0, 44, 0.5);
      addInkOutline(plate, 1.03);
      g.add(plate);
    } else {
      // Exposed muscle bands on Colossal Titan
      const chest = new THREE.Mesh(new THREE.BoxGeometry(20, 10, 12.8), accentMat);
      chest.position.y = 49;
      g.add(chest);
    }

    // Head
    const head = new THREE.Mesh(new THREE.BoxGeometry(10.5, 12, 10.5), bodyMat);
    head.position.set(0, 64, 1.5);
    addInkOutline(head, 1.04);
    g.add(head);

    // Glowing Eyes & Jaw
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.3, 0.8), eyeMat);
      eye.position.set(s * 2.5, 65.5, 6.7);
      g.add(eye);
    }
    const jaw = new THREE.Mesh(new THREE.BoxGeometry(8, 2.2, 1.2), new THREE.MeshBasicMaterial({ color: 0xf8fafc }));
    jaw.position.set(0, 60.2, 6.6);
    g.add(jaw);

    if (isInferno) {
      // Blazing curved Demon Horns
      for (const s of [-1, 1]) {
        const horn = new THREE.Mesh(new THREE.ConeGeometry(2.1, 13, 6), eyeMat);
        horn.position.set(s * 6.5, 72.5, 1.5);
        horn.rotation.z = s * -0.55;
        addInkOutline(horn, 1.05);
        g.add(horn);
      }
    }

    // Articulated Giant Arms
    const leftArm = new THREE.Group();
    leftArm.position.set(-16, 54, 0);
    const rightArm = new THREE.Group();
    rightArm.position.set(16, 54, 0);
    for (const arm of [leftArm, rightArm]) {
      const upper = new THREE.Mesh(new THREE.BoxGeometry(6.8, 28, 7.2), bodyMat);
      upper.position.y = -13;
      addInkOutline(upper, 1.035);
      const fist = new THREE.Mesh(new THREE.DodecahedronGeometry(5.6, 0), isInferno ? eyeMat : accentMat);
      fist.position.y = -29;
      addInkOutline(fist, 1.045);
      arm.add(upper, fist);
      g.add(arm);
    }

    const giantScale = (isColossus ? 1.85 : isInferno ? 1.5 : 1.35) * scaleBoost;
    g.scale.setScalar(giantScale);

    const startPos = isArmor
      ? new THREE.Vector3(target.x - 165, target.y, target.z + 115)
      : new THREE.Vector3(target.x, target.y - 105, target.z - 28);
    g.position.copy(startPos);
    if (isArmor) g.lookAt(target.x, target.y, target.z);
    this.group.add(g);

    // Dramatic summon entrance smoke/steam ring
    this.vfx.spawnShockRing(target, spell.primaryColor, spell.blastRadius * 1.4, true, 1.0);
    this.vfx.spawnDenseSmokePlume(target, 28, spell.smokeCoreColor, spell.smokeOuterColor, 1.8, isInferno);

    this.active.push({
      group: g,
      kind: spell.id,
      target: target.clone(),
      age: 0,
      life: isArmor ? 2.4 : 2.9,
      impactDone: false,
      onImpact,
      spell,
      leftArm,
      rightArm,
      chargeStart: startPos,
      chargeEnd: target.clone().add(new THREE.Vector3(38, 0, -26)),
      smokeTimer: 0,
    });
  }

  private spawnPhoenix(
    spell: SpellDefinition,
    target: THREE.Vector3,
    scaleBoost: number,
    onImpact: (hitPos: THREE.Vector3) => void,
  ) {
    const g = new THREE.Group();
    const fireBody = new THREE.MeshBasicMaterial({ color: 0xff6b00 });
    const goldWing = new THREE.MeshBasicMaterial({ color: 0xffea00, side: THREE.DoubleSide });
    const emberMat = new THREE.MeshBasicMaterial({ color: 0xff2400 });

    const body = new THREE.Mesh(new THREE.ConeGeometry(4.2, 22, 8), fireBody);
    body.rotation.x = Math.PI / 2;
    g.add(body);

    const head = new THREE.Mesh(new THREE.SphereGeometry(3.6, 12, 10), goldWing);
    head.position.z = 11.5;
    g.add(head);

    const crest = new THREE.Mesh(new THREE.ConeGeometry(1.4, 7.5, 5), emberMat);
    crest.position.set(0, 4.2, 9.5);
    crest.rotation.x = -0.6;
    g.add(crest);

    // Sweeping Fire Wings
    const leftWing = new THREE.Group();
    leftWing.position.set(-3, 0.5, 2);
    const rightWing = new THREE.Group();
    rightWing.position.set(3, 0.5, 2);

    const wingGeo = new THREE.BoxGeometry(28, 0.9, 13);
    const lMesh = new THREE.Mesh(wingGeo, goldWing);
    lMesh.position.set(-14, 0, -1);
    const lTip = new THREE.Mesh(new THREE.ConeGeometry(5.5, 16, 4), emberMat);
    lTip.position.set(-31, 0, -2);
    lTip.rotation.z = Math.PI / 2;
    leftWing.add(lMesh, lTip);

    const rMesh = new THREE.Mesh(wingGeo, goldWing);
    rMesh.position.set(14, 0, -1);
    const rTip = new THREE.Mesh(new THREE.ConeGeometry(5.5, 16, 4), emberMat);
    rTip.position.set(31, 0, -2);
    rTip.rotation.z = -Math.PI / 2;
    rightWing.add(rMesh, rTip);

    g.add(leftWing, rightWing);

    // Flowing Phoenix Tail Feathers
    for (let i = -1; i <= 1; i++) {
      const tail = new THREE.Mesh(new THREE.ConeGeometry(2.1, 24, 5), i === 0 ? goldWing : emberMat);
      tail.position.set(i * 3.8, -0.5, -20);
      tail.rotation.x = -Math.PI / 2;
      g.add(tail);
    }

    g.scale.setScalar(1.3 * scaleBoost);
    const startPos = new THREE.Vector3(target.x + 150, target.y + 190, target.z - 140);
    g.position.copy(startPos);
    g.lookAt(target);
    this.group.add(g);

    this.active.push({
      group: g,
      kind: spell.id,
      target: target.clone(),
      age: 0,
      life: 2.1,
      impactDone: false,
      onImpact,
      spell,
      leftWing,
      rightWing,
      chargeStart: startPos,
      smokeTimer: 0,
    });
  }

  private spawnCrowSwarm(
    spell: SpellDefinition,
    target: THREE.Vector3,
    scaleBoost: number,
    onImpact: (hitPos: THREE.Vector3) => void,
  ) {
    const g = new THREE.Group();
    const crowMat = new THREE.MeshToonMaterial({ color: 0x11121c });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff1e38 });
    const wingGeo = new THREE.BoxGeometry(3.4, 0.22, 1.45);
    const bodyGeo = new THREE.ConeGeometry(0.9, 3.2, 5);
    bodyGeo.rotateX(Math.PI / 2);

    const crows: NonNullable<ActiveSummon['crows']> = [];
    const COUNT = 32;
    for (let i = 0; i < COUNT; i++) {
      const c = new THREE.Group();
      const body = new THREE.Mesh(bodyGeo, crowMat);
      c.add(body);
      const wingL = new THREE.Mesh(wingGeo, crowMat);
      wingL.position.x = -1.9;
      const wingR = new THREE.Mesh(wingGeo, crowMat);
      wingR.position.x = 1.9;
      c.add(wingL, wingR);

      // Glowing red Sharingan-style crow eyes
      for (const s of [-1, 1]) {
        const e = new THREE.Mesh(new THREE.SphereGeometry(0.24, 6, 6), eyeMat);
        e.position.set(s * 0.35, 0.3, 1.2);
        c.add(e);
      }

      const angle = (i / COUNT) * Math.PI * 2;
      const radius = 14 + (i % 5) * 10 * scaleBoost;
      const height = 8 + (i % 7) * 9.5;
      c.scale.setScalar(1.35 + (i % 3) * 0.3);
      g.add(c);
      crows.push({
        mesh: c,
        angle,
        radius,
        height,
        speed: 3.4 + (i % 4) * 0.65,
        wingL,
        wingR,
      });
    }

    g.position.set(target.x, target.y, target.z);
    this.group.add(g);

    this.vfx.spawnDenseSmokePlume(target, 22, '#0b0a12', '#312e47', 1.4, false);

    this.active.push({
      group: g,
      kind: spell.id,
      target: target.clone(),
      age: 0,
      life: 2.8,
      impactDone: false,
      onImpact,
      spell,
      crows,
      smokeTimer: 0,
    });
  }

  private spawnThunderbird(
    spell: SpellDefinition,
    target: THREE.Vector3,
    scaleBoost: number,
    onImpact: (hitPos: THREE.Vector3) => void,
  ) {
    const g = new THREE.Group();
    const stormMat = new THREE.MeshBasicMaterial({ color: 0x00d4ff });
    const whiteMat = new THREE.MeshBasicMaterial({ color: 0xeefcff });

    const body = new THREE.Mesh(new THREE.ConeGeometry(4.5, 20, 6), stormMat);
    body.rotation.x = Math.PI / 2;
    addInkOutline(body, 1.05, 0x082f49);
    g.add(body);

    const head = new THREE.Mesh(new THREE.DodecahedronGeometry(3.5, 0), whiteMat);
    head.position.z = 11;
    g.add(head);

    const leftWing = new THREE.Group();
    leftWing.position.set(-3, 0, 1);
    const rightWing = new THREE.Group();
    rightWing.position.set(3, 0, 1);
    const wingSeg = new THREE.BoxGeometry(30, 1.1, 12);
    const lw = new THREE.Mesh(wingSeg, stormMat);
    lw.position.x = -15;
    const rw = new THREE.Mesh(wingSeg, stormMat);
    rw.position.x = 15;
    leftWing.add(lw);
    rightWing.add(rw);
    g.add(leftWing, rightWing);

    g.scale.setScalar(1.35 * scaleBoost);
    g.position.set(target.x, target.y + 115, target.z);
    this.group.add(g);

    this.active.push({
      group: g,
      kind: spell.id,
      target: target.clone(),
      age: 0,
      life: 2.8,
      impactDone: false,
      onImpact,
      spell,
      leftWing,
      rightWing,
      boltTimer: 0.1,
      boltsFired: 0,
    });
  }

  private fireLightningBolt(pos: THREE.Vector3) {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 10; i++) {
      const f = i / 10;
      pts.push(
        new THREE.Vector3(
          pos.x + (i === 0 || i === 10 ? 0 : (Math.random() - 0.5) * 18),
          pos.y + f * 118,
          pos.z + (i === 0 || i === 10 ? 0 : (Math.random() - 0.5) * 18),
        ),
      );
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const mesh = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 18, 1.6, 6, false),
      new THREE.MeshBasicMaterial({ color: 0xdffaff, transparent: true, opacity: 0.96 }),
    );
    this.group.add(mesh);
    // Self-cleaning after 220ms
    window.setTimeout(() => {
      this.group.remove(mesh);
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    }, 220);
  }

  public update(dt: number, elapsed: number) {
    for (let i = this.active.length - 1; i >= 0; i--) {
      const s = this.active[i];
      s.age += dt;
      const t = Math.min(1, s.age / s.life);

      if (s.kind === 'titan_colossus' || s.kind === 'titan_inferno') {
        const rise = THREE.MathUtils.smoothstep(t, 0, 0.35);
        const sink = t > 0.72 ? THREE.MathUtils.smoothstep(t, 0.72, 1.0) : 0;
        s.group.position.y = s.target.y - 110 + rise * 110 - sink * 115;

        // Slam arms down hard at t=0.45!
        const slam = t < 0.38 ? -2.2 * rise : THREE.MathUtils.lerp(-2.2, 0.65, THREE.MathUtils.smoothstep(t, 0.38, 0.5));
        if (s.leftArm && s.rightArm) {
          s.leftArm.rotation.x = slam;
          s.rightArm.rotation.x = slam;
        }
        if (t >= 0.48 && !s.impactDone) {
          s.impactDone = true;
          this.vfx.spawnShockRing(s.target, s.spell.primaryColor, s.spell.blastRadius * 1.45, true, 1.05);
          this.vfx.spawnShockRing(s.target, s.spell.secondaryColor, s.spell.blastRadius * 1.9, false, 0.85);
          this.vfx.spawnDenseSmokePlume(s.target, 54, s.spell.smokeCoreColor, s.spell.smokeOuterColor, 2.2, s.kind === 'titan_inferno');
          this.vfx.spawnSparks(s.target, s.spell.primaryColor, s.spell.secondaryColor, 46);
          this.vfx.spawnCrater(s.target, s.spell.blastRadius * 0.85, false);
          s.onImpact(s.target);
        }
      } else if (s.kind === 'titan_armor' && s.chargeStart && s.chargeEnd) {
        const p = Math.min(1, t * 1.25);
        s.group.position.lerpVectors(s.chargeStart, s.chargeEnd, p);
        s.group.rotation.x = 0.28;
        if (s.leftArm && s.rightArm) {
          const swing = Math.sin(elapsed * 14) * 0.9;
          s.leftArm.rotation.x = swing;
          s.rightArm.rotation.x = -swing;
        }
        s.smokeTimer = (s.smokeTimer ?? 0) - dt;
        if (s.smokeTimer <= 0) {
          s.smokeTimer = 0.08;
          this.vfx.spawnDenseSmokePlume(s.group.position.clone().add(new THREE.Vector3(0, 6, 0)), 6, '#57534e', '#e7e5e4', 1.4, false);
        }
        if (t >= 0.45 && !s.impactDone) {
          s.impactDone = true;
          this.vfx.spawnShockRing(s.target, s.spell.primaryColor, s.spell.blastRadius * 1.45, true, 0.95);
          this.vfx.spawnDenseSmokePlume(s.target, 48, '#3f3a34', '#d6d3d1', 2.0, false);
          this.vfx.spawnCrater(s.target, s.spell.blastRadius * 0.8, false);
          s.onImpact(s.target);
        }
      } else if (s.kind === 'bird_phoenix' && s.chargeStart) {
        const dive = THREE.MathUtils.smoothstep(t, 0, 0.62);
        s.group.position.lerpVectors(s.chargeStart, s.target, dive);
        s.group.lookAt(s.target);
        const flap = Math.sin(elapsed * 18) * 0.65;
        if (s.leftWing && s.rightWing) {
          s.leftWing.rotation.z = flap;
          s.rightWing.rotation.z = -flap;
        }
        s.smokeTimer = (s.smokeTimer ?? 0) - dt;
        if (s.smokeTimer <= 0) {
          s.smokeTimer = 0.05;
          this.vfx.spawnSparks(s.group.position, '#ff6b00', '#ffea00', 8);
        }
        if (t >= 0.6 && !s.impactDone) {
          s.impactDone = true;
          this.vfx.spawnShockRing(s.target, '#ff6b00', s.spell.blastRadius * 1.5, true, 0.95);
          this.vfx.spawnShockRing(s.target, '#fff066', s.spell.blastRadius * 1.9, false, 0.82);
          this.vfx.spawnDenseSmokePlume(s.target, 46, '#2a160c', '#ea580c', 1.85, true);
          this.vfx.spawnSparks(s.target, '#ff6b00', '#fff066', 48);
          this.vfx.spawnCrater(s.target, s.spell.blastRadius * 0.78, false);
          s.onImpact(s.target);
          s.group.visible = false;
        }
      } else if (s.kind === 'bird_crows' && s.crows) {
        const shrink = t < 0.7 ? 1 - t * 0.55 : 0.6 + (t - 0.7) * 3.2;
        s.crows.forEach((c) => {
          c.angle += c.speed * dt;
          const r = c.radius * shrink;
          c.mesh.position.set(
            Math.cos(c.angle) * r,
            c.height + Math.sin(elapsed * 4 + c.angle) * 4.5 + (t > 0.7 ? (t - 0.7) * 140 : 0),
            Math.sin(c.angle) * r,
          );
          c.mesh.rotation.y = -c.angle;
          const flap = Math.sin(elapsed * 22 + c.angle * 3) * 0.72;
          c.wingL.rotation.z = flap;
          c.wingR.rotation.z = -flap;
        });
        if (t >= 0.42 && !s.impactDone) {
          s.impactDone = true;
          this.vfx.spawnShockRing(s.target, '#ef4444', s.spell.blastRadius * 1.35, false, 0.8);
          this.vfx.spawnDenseSmokePlume(s.target, 42, '#0b0a12', '#312e47', 1.75, false);
          this.vfx.spawnSparks(s.target, '#ef4444', '#1e1b2e', 36);
          s.onImpact(s.target);
        }
      } else if (s.kind === 'bird_thunder') {
        const orbit = s.age * 2.1;
        s.group.position.set(
          s.target.x + Math.cos(orbit) * 48,
          s.target.y + 115 + Math.sin(orbit * 2) * 8,
          s.target.z + Math.sin(orbit) * 48,
        );
        s.group.rotation.y = -orbit;
        const flap = Math.sin(elapsed * 14) * 0.52;
        if (s.leftWing && s.rightWing) {
          s.leftWing.rotation.z = flap;
          s.rightWing.rotation.z = -flap;
        }
        s.boltTimer = (s.boltTimer ?? 0) - dt;
        if (s.boltTimer <= 0 && (s.boltsFired ?? 0) < 6) {
          s.boltTimer = 0.28;
          s.boltsFired = (s.boltsFired ?? 0) + 1;
          const bp = new THREE.Vector3(
            s.target.x + (Math.random() - 0.5) * 42,
            s.target.y,
            s.target.z + (Math.random() - 0.5) * 42,
          );
          this.fireLightningBolt(bp);
          this.vfx.spawnShockRing(bp, '#00d4ff', 32, false, 0.55);
          this.vfx.spawnSparks(bp, '#00d4ff', '#ffffff', 18);
          if (!s.impactDone && s.boltsFired >= 2) {
            s.impactDone = true;
            this.vfx.spawnDenseSmokePlume(s.target, 42, '#142436', '#486581', 1.75, false);
            this.vfx.spawnCrater(s.target, s.spell.blastRadius * 0.72, true);
            s.onImpact(s.target);
          }
        }
      }

      if (s.age >= s.life) {
        this.group.remove(s.group);
        s.group.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.geometry.dispose();
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            mats.forEach((m) => m.dispose());
          }
        });
        this.active.splice(i, 1);
      }
    }
  }

  public dispose() {
    this.active.forEach((s) => {
      this.group.remove(s.group);
      s.group.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach((m) => m.dispose());
        }
      });
    });
    this.active = [];
  }
}
