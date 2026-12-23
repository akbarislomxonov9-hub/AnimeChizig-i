import * as THREE from 'three';
import { addInkOutline, createCraterTexture, createMagicCircleTexture } from './toonTextures';
import { groundHeightAt } from './villageBuilder';
import { SpellDefinition, SpellId } from './types';
import { isMarvelSpell, triggerMarvelEvent } from './marvelVfx';

interface SmokePuff {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  age: number;
  life: number;
  startScale: number;
  peakScale: number;
}

interface DebrisChunk {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  age: number;
  life: number;
  bounced: boolean;
}

interface SparkParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  age: number;
  life: number;
}

interface ActiveBeam {
  group: THREE.Group;
  core: THREE.Mesh;
  outer: THREE.Mesh;
  skyCircle: THREE.Mesh;
  age: number;
  life: number;
  target: THREE.Vector3;
  spell: SpellDefinition;
}

interface ShockRing {
  mesh: THREE.Mesh;
  age: number;
  life: number;
  maxScale: number;
  isDome: boolean;
}

interface ActiveProjectile {
  mesh: THREE.Object3D;
  start: THREE.Vector3;
  target: THREE.Vector3;
  t: number;
  duration: number;
  spell: SpellDefinition;
  noTumble?: boolean;
  onHit: (pos: THREE.Vector3) => void;
}

interface CraterMark {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  smokeTimer: number;
  isBlue: boolean;
}

export class VfxEngine {
  public readonly group = new THREE.Group();

  private smokePuffs: SmokePuff[] = [];
  private debris: DebrisChunk[] = [];
  private sparks: SparkParticle[] = [];
  private beams: ActiveBeam[] = [];
  private shockRings: ShockRing[] = [];
  private projectiles: ActiveProjectile[] = [];
  private craters: CraterMark[] = [];
  private persistentCutMarks: THREE.Group[] = [];

  private previewSkyCircle: THREE.Mesh;
  private previewCircleMat: THREE.MeshBasicMaterial;
  private circleCache = new Map<SpellId, THREE.CanvasTexture>();
  private blueCraterTex: THREE.CanvasTexture;
  private darkCraterTex: THREE.CanvasTexture;

  private smokeGeo = new THREE.IcosahedronGeometry(1.0, 1);
  private debrisBoxGeo = new THREE.BoxGeometry(0.95, 0.45, 0.72);
  private sparkGeo = new THREE.OctahedronGeometry(0.28, 0);
  private ringGeo = new THREE.TorusGeometry(1, 0.14, 8, 32);
  private domeGeo = new THREE.SphereGeometry(1, 20, 14);
  private beamCoreGeo = new THREE.CylinderGeometry(2.1, 2.4, 130, 16, 1, true);
  private beamOuterGeo = new THREE.CylinderGeometry(4.2, 4.9, 130, 16, 1, true);

  private disposableMats: THREE.Material[] = [];

  constructor() {
    this.blueCraterTex = createCraterTexture(true);
    this.darkCraterTex = createCraterTexture(false);

    // Overhead charging sky magic circle (exact match to 00:04–00:08 of video!)
    this.previewCircleMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.previewSkyCircle = new THREE.Mesh(
      new THREE.PlaneGeometry(34, 34),
      this.previewCircleMat,
    );
    this.previewSkyCircle.rotation.x = -Math.PI / 2;
    this.previewSkyCircle.visible = false;
    this.group.add(this.previewSkyCircle);
  }

  private getCircleTex(spell: SpellDefinition): THREE.CanvasTexture {
    const cached = this.circleCache.get(spell.id);
    if (cached) return cached;
    const t = createMagicCircleTexture(spell.primaryColor, spell.secondaryColor);
    this.circleCache.set(spell.id, t);
    return t;
  }

  public updateChargePreview(
    spell: SpellDefinition | null,
    target: THREE.Vector3,
    progress: number,
    elapsed: number,
  ) {
    if (!spell || progress <= 0.02) {
      this.previewSkyCircle.visible = false;
      return;
    }
    this.previewSkyCircle.visible = true;
    const tex = this.getCircleTex(spell);
    if (this.previewCircleMat.map !== tex) {
      this.previewCircleMat.map = tex;
      this.previewCircleMat.needsUpdate = true;
    }
    const skyY =
      spell.id === 'solar_pillar' || spell.id === 'domain_expansion'
        ? Math.max(26, target.y + 22)
        : target.y + 1.2;

    this.previewSkyCircle.position.set(target.x, skyY, target.z);
    const radiusScale = 0.45 + progress * (spell.id === 'domain_expansion' ? 1.55 : 1.05);
    this.previewSkyCircle.scale.setScalar(radiusScale);
    this.previewSkyCircle.rotation.z = elapsed * (1.2 + progress * 2.5);
    this.previewCircleMat.opacity = Math.min(0.95, progress * 1.25);
  }

  /**
   * Dense, bold cel-shaded explosion smoke ("portlashda tutun chiqishi hammasini toq qil")
   * Multi-layer ink-outlined smoke puffs in deep charcoal, dark soot, and warm-gray lit caps!
   */
  public spawnDenseSmokePlume(
    center: THREE.Vector3,
    count: number,
    coreColorHex: string,
    outerColorHex: string,
    scaleMultiplier = 1,
    hasEmberCore = true,
  ) {
    const cappedCount = Math.min(count, 60);
    const colors = [
      new THREE.Color(coreColorHex),
      new THREE.Color(outerColorHex),
      new THREE.Color('#2a2b34'), // dark soot
      new THREE.Color('#47454a'), // charcoal taupe
      new THREE.Color(hasEmberCore ? '#e69138' : outerColorHex), // fiery lit smoke puff
    ];

    // Prevent runaway puff count
    while (this.smokePuffs.length > 220) {
      const oldest = this.smokePuffs.shift()!;
      this.group.remove(oldest.mesh);
      (oldest.mesh.material as THREE.Material).dispose();
    }

    for (let i = 0; i < cappedCount; i++) {
      const isCore = i < cappedCount * 0.25;
      const isDarkHeavy = i % 3 === 0;
      const chosen = isCore && hasEmberCore && i % 4 === 0
        ? colors[4]
        : isDarkHeavy
          ? colors[0]
          : i % 2 === 0
            ? colors[2]
            : colors[1];

      const mat = new THREE.MeshToonMaterial({
        color: chosen,
      });
      const mesh = new THREE.Mesh(this.smokeGeo, mat);
      addInkOutline(mesh, 1.045, 0x12141c);

      const angle = Math.random() * Math.PI * 2;
      const dist = Math.random() * 8.5 * scaleMultiplier;
      const startY = center.y + 0.8 + Math.random() * 5.0 * scaleMultiplier;
      mesh.position.set(
        center.x + Math.cos(angle) * dist,
        startY,
        center.z + Math.sin(angle) * dist,
      );

      const peakScale = (2.1 + Math.random() * 4.2) * scaleMultiplier;
      const startScale = peakScale * 0.28;
      mesh.scale.setScalar(startScale);
      this.group.add(mesh);

      const speed = (3.5 + Math.random() * 9.5) * scaleMultiplier;
      this.smokePuffs.push({
        mesh,
        vel: new THREE.Vector3(
          Math.cos(angle) * speed * (isCore ? 0.5 : 1),
          (4.5 + Math.random() * 14.5) * scaleMultiplier,
          Math.sin(angle) * speed * (isCore ? 0.5 : 1),
        ),
        rotVel: new THREE.Vector3(
          (Math.random() - 0.5) * 2.5,
          (Math.random() - 0.5) * 2.5,
          (Math.random() - 0.5) * 2.5,
        ),
        age: 0,
        life: 2.3 + Math.random() * 2.4,
        startScale,
        peakScale,
      });
    }
  }

  public spawnBuildingDebris(
    center: THREE.Vector3,
    roofColor: number,
    wallColor: number,
    count = 16,
    power = 1,
  ) {
    while (this.debris.length > 140) {
      const old = this.debris.shift()!;
      this.group.remove(old.mesh);
      (old.mesh.material as THREE.Material).dispose();
    }

    for (let i = 0; i < count; i++) {
      const col = i % 3 === 0 ? roofColor : i % 3 === 1 ? wallColor : 0x3b2d26;
      const mat = new THREE.MeshToonMaterial({ color: col });
      const mesh = new THREE.Mesh(this.debrisBoxGeo, mat);
      addInkOutline(mesh, 1.07);

      const angle = Math.random() * Math.PI * 2;
      const r = Math.random() * 4.2;
      mesh.position.set(
        center.x + Math.cos(angle) * r,
        center.y + 1.5 + Math.random() * 5,
        center.z + Math.sin(angle) * r,
      );
      mesh.scale.set(
        0.55 + Math.random() * 1.4,
        0.55 + Math.random() * 1.1,
        0.55 + Math.random() * 1.4,
      );
      this.group.add(mesh);

      const speed = (10 + Math.random() * 18) * power;
      this.debris.push({
        mesh,
        vel: new THREE.Vector3(
          Math.cos(angle) * speed,
          (14 + Math.random() * 22) * power,
          Math.sin(angle) * speed,
        ),
        rotVel: new THREE.Vector3(
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14,
        ),
        age: 0,
        life: 3.4 + Math.random() * 1.8,
        bounced: false,
      });
    }
  }

  public spawnSparks(
    center: THREE.Vector3,
    primaryHex: string,
    secondaryHex: string,
    count = 26,
  ) {
    while (this.sparks.length > 160) {
      const old = this.sparks.shift()!;
      this.group.remove(old.mesh);
      (old.mesh.material as THREE.Material).dispose();
    }

    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? primaryHex : secondaryHex,
      });
      const mesh = new THREE.Mesh(this.sparkGeo, mat);
      mesh.position.set(center.x, center.y + 1.5, center.z);
      mesh.scale.setScalar(0.5 + Math.random() * 1.3);
      this.group.add(mesh);

      const a = Math.random() * Math.PI * 2;
      const sp = 14 + Math.random() * 26;
      this.sparks.push({
        mesh,
        vel: new THREE.Vector3(
          Math.cos(a) * sp,
          10 + Math.random() * 28,
          Math.sin(a) * sp,
        ),
        age: 0,
        life: 0.75 + Math.random() * 0.75,
      });
    }
  }

  public spawnShockRing(
    center: THREE.Vector3,
    colorHex: string,
    maxScale: number,
    isDome = false,
    life = 0.75,
  ) {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: isDome ? 0.55 : 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(isDome ? this.domeGeo : this.ringGeo, mat);
    mesh.position.set(center.x, center.y + (isDome ? 0.2 : 1.0), center.z);
    if (!isDome) mesh.rotation.x = Math.PI / 2;
    mesh.scale.setScalar(0.5);
    this.group.add(mesh);

    this.shockRings.push({ mesh, age: 0, life, maxScale, isDome });
  }

  public spawnTeleportFlash(fromPos: THREE.Vector3, toPos: THREE.Vector3) {
    // Departure rings + sparks + dark wind puff
    this.spawnShockRing(fromPos, '#38bdf8', 11, false, 0.42);
    this.spawnShockRing(fromPos, '#ffffff', 7.5, true, 0.32);
    this.spawnSparks(fromPos, '#38bdf8', '#c084fc', 18);
    this.spawnDenseSmokePlume(fromPos, 6, '#1e293b', '#64748b', 0.65, false);

    // Arrival rings + sparks + cyan lightning dome
    this.spawnShockRing(toPos, '#a855f7', 13, false, 0.48);
    this.spawnShockRing(toPos, '#38bdf8', 9.5, true, 0.36);
    this.spawnSparks(toPos, '#67e8f9', '#f5d0fe', 24);
    this.spawnDenseSmokePlume(toPos, 7, '#0f172a', '#475569', 0.72, false);
  }

  public spawnCrater(center: THREE.Vector3, radius: number, isBlue: boolean) {
    if (this.craters.length > 10) {
      const oldest = this.craters.shift()!;
      this.group.remove(oldest.mesh);
      (oldest.mesh.material as THREE.Material).dispose();
    }
    const gy = groundHeightAt(center.x, center.z);
    const mat = new THREE.MeshBasicMaterial({
      map: isBlue ? this.blueCraterTex : this.darkCraterTex,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const geo = new THREE.PlaneGeometry(radius * 1.9, radius * 1.9);
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(center.x, gy + 0.14, center.z);
    mesh.rotation.y = Math.random() * Math.PI * 2;
    this.group.add(mesh);

    this.craters.push({
      mesh,
      pos: new THREE.Vector3(center.x, gy, center.z),
      smokeTimer: 0.25,
      isBlue,
    });
  }

  public fireSpellEffect(
    spell: SpellDefinition,
    handWorldPos: THREE.Vector3,
    target: THREE.Vector3,
    onImpact: (pos: THREE.Vector3) => void,
    powerScale = 1,
  ) {
    const pScale = THREE.MathUtils.clamp(powerScale, 1, 4.2);
    const scaledRadius = spell.blastRadius * (0.75 + pScale * 0.52);
    const scaledSmoke = Math.min(60, Math.round(spell.smokeCount * (0.85 + pScale * 0.28)));

    // 0. Completely distinct 3D world events for all 12 Marvel heroes!
    if (isMarvelSpell(spell.id)) {
      triggerMarvelEvent(this, spell, handWorldPos, target, pScale, onImpact);
      return;
    }

    // 1. Direct Sky-Beam techniques (Solar Pillar & Domain Expansion)
    if (spell.id === 'solar_pillar' || spell.id === 'domain_expansion') {
      const bGroup = new THREE.Group();
      const coreMat = new THREE.MeshBasicMaterial({
        color: spell.secondaryColor,
        transparent: true,
        opacity: 0.96,
      });
      const outerMat = new THREE.MeshBasicMaterial({
        color: spell.primaryColor,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const core = new THREE.Mesh(this.beamCoreGeo, coreMat);
      core.position.y = 65;
      const outer = new THREE.Mesh(this.beamOuterGeo, outerMat);
      outer.position.y = 65;
      bGroup.add(core, outer);

      // Add 4 dramatic golden sun-blade fins (solar_pillar) OR dark shrine cube walls (domain_expansion)
      if (spell.id === 'solar_pillar') {
        for (let i = 0; i < 4; i++) {
          const fin = new THREE.Mesh(
            new THREE.BoxGeometry(1.4, 128, 12.5),
            new THREE.MeshBasicMaterial({
              color: '#ffe57f',
              transparent: true,
              opacity: 0.58,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
            }),
          );
          fin.position.y = 64;
          fin.rotation.y = (i / 4) * Math.PI;
          bGroup.add(fin);
        }
      } else {
        const cage = new THREE.Mesh(
          new THREE.BoxGeometry(44, 52, 44),
          new THREE.MeshBasicMaterial({
            color: '#818cf8',
            wireframe: true,
            transparent: true,
            opacity: 0.85,
          }),
        );
        cage.position.y = 26;
        bGroup.add(cage);
      }

      const skyMat = new THREE.MeshBasicMaterial({
        map: this.getCircleTex(spell),
        transparent: true,
        opacity: 0.96,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const skyCircle = new THREE.Mesh(
        new THREE.PlaneGeometry(spell.id === 'domain_expansion' ? 52 : 36, spell.id === 'domain_expansion' ? 52 : 36),
        skyMat,
      );
      skyCircle.rotation.x = -Math.PI / 2;
      skyCircle.position.y = 28;
      bGroup.add(skyCircle);

      bGroup.position.set(target.x, target.y, target.z);
      this.group.add(bGroup);

      this.beams.push({
        group: bGroup,
        core,
        outer,
        skyCircle,
        age: 0,
        life: spell.id === 'domain_expansion' ? 1.85 : 1.55,
        target: target.clone(),
        spell,
      });

      this.spawnShockRing(target, spell.primaryColor, spell.blastRadius * 1.4, true, 0.9);
      this.spawnShockRing(target, spell.secondaryColor, spell.blastRadius * 1.65, false, 0.75);
      this.spawnDenseSmokePlume(
        target,
        spell.smokeCount,
        spell.smokeCoreColor,
        spell.smokeOuterColor,
        spell.id === 'domain_expansion' ? 1.45 : 1.25,
        spell.id === 'solar_pillar',
      );
      this.spawnSparks(target, spell.primaryColor, spell.secondaryColor, 34);
      this.spawnCrater(target, spell.blastRadius * 0.78, spell.id === 'solar_pillar' || spell.id === 'domain_expansion');
      onImpact(target);
      return;
    }

    // 2. Instant Slashes / Hexagonal Almighty Push / Spiraling Sky Lightning Convergence!
    if (spell.id === 'lightning_blade') {
      this.spawnSpiralLightningConvergence(
        target,
        pScale,
        spell.primaryColor,
        spell.secondaryColor,
        scaledRadius,
        scaledSmoke,
        spell.smokeCoreColor,
        spell.smokeOuterColor,
        onImpact,
      );
      return;
    }

    if (spell.id === 'crimson_slash' || spell.id === 'almighty_push') {
      if (spell.id === 'crimson_slash') {
        for (let i = 0; i < 3; i++) {
          const arcGeo = new THREE.TorusGeometry(4.5 + i * 2.2, 0.35, 6, 20, Math.PI * 1.15);
          const arcMat = new THREE.MeshBasicMaterial({
            color: i === 1 ? '#ffffff' : spell.primaryColor,
            transparent: true,
            opacity: 0.95,
          });
          const arc = new THREE.Mesh(arcGeo, arcMat);
          arc.position.set(target.x, target.y + 3.5 + i * 1.5, target.z);
          arc.rotation.set(0.5 + i * 0.45, Math.random() * 1.2, i * 0.85);
          this.group.add(arc);
          this.shockRings.push({
            mesh: arc,
            age: 0,
            life: 0.45,
            maxScale: 2.3,
            isDome: false,
          });
        }
      } else {
        // Hexagonal expanding shockwave force-prism walls!
        for (let h = 0; h < 3; h++) {
          const hexGeo = new THREE.CylinderGeometry(8 + h * 5, 8 + h * 5, 14 - h * 3, 6, 1, true);
          const hexMat = new THREE.MeshBasicMaterial({
            color: h % 2 === 0 ? '#e2ecff' : '#63a8ff',
            transparent: true,
            opacity: 0.72,
            side: THREE.DoubleSide,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          });
          const hex = new THREE.Mesh(hexGeo, hexMat);
          hex.position.set(target.x, target.y + 6, target.z);
          this.group.add(hex);
          this.shockRings.push({
            mesh: hex,
            age: 0,
            life: 0.58 + h * 0.1,
            maxScale: 3.1 + h * 0.4,
            isDome: false,
          });
        }
      }

      this.spawnShockRing(target, spell.primaryColor, spell.blastRadius * 1.25, false, 0.65);
      this.spawnDenseSmokePlume(
        target,
        spell.smokeCount,
        spell.smokeCoreColor,
        spell.smokeOuterColor,
        spell.id === 'almighty_push' ? 1.2 : 0.92,
        false,
      );
      this.spawnSparks(target, spell.primaryColor, spell.secondaryColor, 26);
      this.spawnCrater(target, spell.blastRadius * 0.6, false);
      onImpact(target);
      return;
    }

    // 2.5 Meteor Drop (Tengai Shinsei — jagged magma asteroid with blazing fire-cone wake!)
    if (spell.id === 'meteor_drop') {
      const meteorMat = new THREE.MeshToonMaterial({ color: 0x3b2621 });
      const meteorMesh = new THREE.Mesh(
        new THREE.DodecahedronGeometry(6.2, 0),
        meteorMat,
      );
      addInkOutline(meteorMesh, 1.05, 0x160a08);
      const glowRing = new THREE.Mesh(
        new THREE.TorusGeometry(7.2, 0.58, 6, 18),
        new THREE.MeshBasicMaterial({ color: 0xff6b1a }),
      );
      glowRing.rotation.x = Math.PI / 2;
      const fireCone = new THREE.Mesh(
        new THREE.ConeGeometry(7.5, 22, 7, 1, true),
        new THREE.MeshBasicMaterial({
          color: 0xff7b00,
          transparent: true,
          opacity: 0.65,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      fireCone.position.y = 11;
      meteorMesh.add(glowRing, fireCone);

      const startPos = new THREE.Vector3(target.x + 28, target.y + 84, target.z - 22);
      meteorMesh.position.copy(startPos);
      this.group.add(meteorMesh);

      this.projectiles.push({
        mesh: meteorMesh,
        start: startPos,
        target: target.clone(),
        t: 0,
        duration: 0.62,
        spell,
        onHit: (pos) => {
          this.spawnShockRing(pos, '#ff5d17', spell.blastRadius * 1.4, true, 0.95);
          this.spawnShockRing(pos, '#ffd166', spell.blastRadius * 1.75, false, 0.78);
          this.spawnDenseSmokePlume(pos, spell.smokeCount, '#181416', '#523e38', 1.55, true);
          this.spawnSparks(pos, '#ff4800', '#ffe066', 44);
          this.spawnCrater(pos, spell.blastRadius * 0.9, false);
          onImpact(pos);
        },
      });
      return;
    }

    // 2.6 Quake Shatter (Gura Gura — cracks the air & sends massive dark dust waves!)
    if (spell.id === 'quake_shatter') {
      for (let i = 0; i < 6; i++) {
        const crackGeo = new THREE.PlaneGeometry(0.45 + (i % 2) * 0.35, 18 + i * 3.5);
        const crackMat = new THREE.MeshBasicMaterial({
          color: 0xffffff,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.92,
        });
        const crack = new THREE.Mesh(crackGeo, crackMat);
        crack.position.set(target.x, target.y + 7, target.z);
        crack.rotation.set((Math.random() - 0.5) * 0.5, i * 0.5, i * 0.62);
        this.group.add(crack);
        this.shockRings.push({
          mesh: crack,
          age: 0,
          life: 0.65,
          maxScale: 2.2,
          isDome: false,
        });
      }
      this.spawnShockRing(target, '#e8f4ff', spell.blastRadius * 1.45, true, 0.85);
      this.spawnShockRing(target, '#6aa2d9', spell.blastRadius * 1.8, false, 0.75);
      this.spawnDenseSmokePlume(target, spell.smokeCount, '#1e2028', '#525763', 1.45, false);
      this.spawnSparks(target, '#ffffff', '#7bb8f5', 32);
      this.spawnCrater(target, spell.blastRadius * 0.85, false);
      onImpact(target);
      return;
    }

    // 2.7 Susanoo Giant Mountain-Slicing Blade!
    if (spell.id === 'susanoo_blade') {
      for (let i = 0; i < 2; i++) {
        const bladeGeo = new THREE.TorusGeometry(16 * (0.8 + pScale * 0.3), 1.35, 6, 24, Math.PI * 1.15);
        const bladeMat = new THREE.MeshBasicMaterial({
          color: i === 0 ? spell.primaryColor : spell.secondaryColor,
          transparent: true,
          opacity: 0.96,
        });
        const blade = new THREE.Mesh(bladeGeo, bladeMat);
        blade.position.set(target.x, target.y + 8 + i * 2, target.z);
        blade.rotation.set(0.25 + i * 0.2, 0.25, -0.35 + i * 0.5);
        this.group.add(blade);
        this.shockRings.push({
          mesh: blade,
          age: 0,
          life: 0.62,
          maxScale: 2.6,
          isDome: false,
        });
      }
      this.spawnShockRing(target, spell.primaryColor, scaledRadius * 1.4, false, 0.8);
      this.spawnDenseSmokePlume(target, scaledSmoke, spell.smokeCoreColor, spell.smokeOuterColor, 1.45 * (0.8 + pScale * 0.22), false);
      this.spawnSparks(target, spell.primaryColor, spell.secondaryColor, 42);
      this.spawnCrater(target, scaledRadius * 0.72, true);
      onImpact(target);
      return;
    }

    // 3. COMPLETELY DISTINCT 3D SIGNATURE VFX FOR EVERY REMAINING SPELL!

    // 3.1 Bijuu Bomb: Colossal horizontal chakra cannon beam shooting hand -> target!
    if (spell.id === 'bijuu_bomb') {
      const dist = Math.max(8, handWorldPos.distanceTo(target));
      const beamGroup = new THREE.Group();
      const mid = handWorldPos.clone().add(target).multiplyScalar(0.5);
      beamGroup.position.copy(mid);
      beamGroup.lookAt(target);

      const core = new THREE.Mesh(
        new THREE.CylinderGeometry(2.4 * pScale, 3.2 * pScale, dist, 14, 1, true),
        new THREE.MeshBasicMaterial({ color: '#14081c', transparent: true, opacity: 0.96 }),
      );
      core.rotation.x = Math.PI / 2;
      const outer = new THREE.Mesh(
        new THREE.CylinderGeometry(5.4 * pScale, 6.8 * pScale, dist, 16, 1, true),
        new THREE.MeshBasicMaterial({
          color: '#ff2a5f',
          transparent: true,
          opacity: 0.85,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
        }),
      );
      outer.rotation.x = Math.PI / 2;
      beamGroup.add(core, outer);
      this.group.add(beamGroup);

      this.shockRings.push({
        mesh: outer,
        age: 0,
        life: 0.65,
        maxScale: 1.9,
        isDome: false,
      });
      window.setTimeout(() => {
        this.group.remove(beamGroup);
        core.geometry.dispose();
        (core.material as THREE.Material).dispose();
        outer.geometry.dispose();
      }, 680);

      this.spawnShockRing(target, '#ff2a5f', scaledRadius * 1.65, true, 0.95);
      this.spawnShockRing(target, '#14081c', scaledRadius * 2.0, false, 0.85);
      this.spawnDenseSmokePlume(target, scaledSmoke, '#14081c', '#5b1e40', 1.8 * pScale, true);
      this.spawnSparks(target, '#ff2a5f', '#ffd6ff', 52);
      this.spawnCrater(target, scaledRadius * 0.85, false);
      onImpact(target);
      return;
    }

    // 3.2 Amaterasu: Erupting curtain of jagged black-crimson eternal flame pillars!
    if (spell.id === 'amaterasu') {
      const pillarCount = 12;
      for (let i = 0; i < pillarCount; i++) {
        const ang = (i / pillarCount) * Math.PI * 2;
        const r = (i % 2 === 0 ? 0.25 : 0.65) * scaledRadius * 0.55;
        const h = (26 + (i % 3) * 14) * (0.85 + pScale * 0.25);
        const flameGeo = new THREE.ConeGeometry(4.2 * pScale, h, 5);
        const flameMat = new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? '#0d0514' : '#9b111e',
          transparent: true,
          opacity: 0.94,
        });
        const pillar = new THREE.Mesh(flameGeo, flameMat);
        pillar.position.set(
          target.x + Math.cos(ang) * r,
          target.y + h * 0.42,
          target.z + Math.sin(ang) * r,
        );
        this.group.add(pillar);
        this.shockRings.push({
          mesh: pillar,
          age: 0,
          life: 1.05 + i * 0.04,
          maxScale: 1.45,
          isDome: false,
        });
      }
      this.spawnShockRing(target, '#9b111e', scaledRadius * 1.35, false, 0.9);
      this.spawnDenseSmokePlume(target, scaledSmoke, '#09030e', '#3b0a18', 1.65 * pScale, true);
      this.spawnSparks(target, '#ff2e63', '#09030e', 44);
      this.spawnCrater(target, scaledRadius * 0.72, false);
      onImpact(target);
      return;
    }

    // 3.25 CORE ELEMENTAL SPELLS (Olov, Suv, Yer, Shamol)
    if (spell.id === 'elem_fire') {
      // Surging majestic wall of roaring fire!
      const wallGroup = new THREE.Group();
      const wallW = 54 * (0.85 + pScale * 0.25);
      for (let i = 0; i < 11; i++) {
        const fh = (22 + (i % 3) * 14) * (0.85 + pScale * 0.2);
        const cone = new THREE.Mesh(
          new THREE.ConeGeometry(5.8 + (i % 2) * 2.2, fh, 6),
          new THREE.MeshBasicMaterial({
            color: i % 2 === 0 ? '#ff4d00' : '#ffe066',
            transparent: true,
            opacity: 0.92,
          }),
        );
        cone.position.set((i - 5) * (wallW / 10), fh * 0.45, Math.sin(i * 1.1) * 4);
        wallGroup.add(cone);
      }
      wallGroup.position.copy(handWorldPos);
      wallGroup.lookAt(target);
      this.group.add(wallGroup);
      this.projectiles.push({
        mesh: wallGroup,
        start: handWorldPos.clone(),
        target: target.clone(),
        t: 0,
        duration: 0.56,
        spell,
        noTumble: true,
        onHit: (pos) => {
          this.spawnShockRing(pos, '#ff4d00', scaledRadius * 1.45, true, 0.92);
          this.spawnShockRing(pos, '#ffe066', scaledRadius * 1.8, false, 0.78);
          this.spawnDenseSmokePlume(pos, scaledSmoke, '#1f120d', '#7a2e16', 1.85 * pScale, true);
          this.spawnSparks(pos, '#ff4d00', '#ffe066', 54);
          this.spawnCrater(pos, scaledRadius * 0.75, false);
          onImpact(pos);
        },
      });
      return;
    }

    if (spell.id === 'elem_water') {
      // Surging azure tsunami tidal wave!
      const waveGroup = new THREE.Group();
      const waveGeo = new THREE.CylinderGeometry(11 * pScale, 15 * pScale, 58 * (0.8 + pScale * 0.25), 14, 1, false, 0, Math.PI * 1.15);
      waveGeo.rotateZ(Math.PI / 2);
      const waveMesh = new THREE.Mesh(
        waveGeo,
        new THREE.MeshBasicMaterial({
          color: '#0284c7',
          transparent: true,
          opacity: 0.88,
          side: THREE.DoubleSide,
        }),
      );
      const foam = new THREE.Mesh(
        new THREE.BoxGeometry(58 * (0.8 + pScale * 0.25), 4.2, 6.2),
        new THREE.MeshBasicMaterial({ color: '#e0f2fe', transparent: true, opacity: 0.94 }),
      );
      foam.position.set(0, 10 * pScale, 8 * pScale);
      waveGroup.add(waveMesh, foam);
      waveGroup.position.copy(handWorldPos);
      waveGroup.lookAt(target);
      this.group.add(waveGroup);
      this.projectiles.push({
        mesh: waveGroup,
        start: handWorldPos.clone(),
        target: target.clone(),
        t: 0,
        duration: 0.62,
        spell,
        noTumble: true,
        onHit: (pos) => {
          this.spawnShockRing(pos, '#0284c7', scaledRadius * 1.55, true, 0.95);
          this.spawnShockRing(pos, '#bae6fd', scaledRadius * 1.95, false, 0.82);
          this.spawnDenseSmokePlume(pos, scaledSmoke, '#0c2d48', '#38bdf8', 1.7 * pScale, false);
          this.spawnSparks(pos, '#38bdf8', '#e0f2fe', 48);
          this.spawnCrater(pos, scaledRadius * 0.72, true);
          onImpact(pos);
        },
      });
      return;
    }

    if (spell.id === 'elem_earth') {
      // Erupting ring of jagged stone mountain spires!
      for (let i = 0; i < 12; i++) {
        const ang = (i / 12) * Math.PI * 2;
        const r = (i % 2 === 0 ? 0.35 : 0.72) * scaledRadius * 0.42;
        const h = (28 + (i % 4) * 12) * (0.85 + pScale * 0.22);
        const spire = new THREE.Mesh(
          new THREE.ConeGeometry(5.5 + (i % 2) * 2.4, h, 5),
          new THREE.MeshToonMaterial({ color: i % 2 === 0 ? 0x78552b : 0x57534e }),
        );
        addInkOutline(spire, 1.045, 0x1c1917);
        spire.position.set(
          target.x + Math.cos(ang) * r,
          target.y + h * 0.4,
          target.z + Math.sin(ang) * r,
        );
        spire.rotation.set(Math.sin(ang) * 0.28, ang, Math.cos(ang) * -0.28);
        this.group.add(spire);
        this.shockRings.push({
          mesh: spire,
          age: 0,
          life: 1.55,
          maxScale: 1.25,
          isDome: false,
        });
      }
      this.spawnShockRing(target, '#a16207', scaledRadius * 1.45, true, 0.9);
      this.spawnDenseSmokePlume(target, scaledSmoke, '#2c2219', '#a8a29e', 1.85 * pScale, false);
      this.spawnSparks(target, '#d6c199', '#78552b', 38);
      this.spawnCrater(target, scaledRadius * 0.85, false);
      onImpact(target);
      return;
    }

    if (spell.id === 'elem_wind') {
      // Giant spinning emerald-white tornado vortex!
      const vortex = new THREE.Group();
      for (let i = 0; i < 8; i++) {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(6 + i * 3.8, 1.25, 6, 26),
          new THREE.MeshBasicMaterial({
            color: i % 2 === 0 ? '#10b981' : '#ecfdf5',
            transparent: true,
            opacity: 0.88,
          }),
        );
        ring.rotation.x = Math.PI / 2;
        ring.position.y = i * 9.5;
        vortex.add(ring);
      }
      vortex.position.set(target.x, target.y, target.z);
      this.group.add(vortex);
      let age = 0;
      const spin = () => {
        age += 0.016;
        const f = Math.min(1, age / 1.45);
        vortex.rotation.y += 0.28;
        vortex.scale.set(1 + f * 0.65, 1 + f * 0.45, 1 + f * 0.65);
        vortex.children.forEach((c) => {
          if (c instanceof THREE.Mesh) {
            (c.material as THREE.MeshBasicMaterial).opacity = 0.88 * (1 - f);
          }
        });
        if (f < 1) {
          requestAnimationFrame(spin);
        } else {
          this.group.remove(vortex);
          vortex.traverse((o) => {
            if (o instanceof THREE.Mesh) {
              o.geometry.dispose();
              (o.material as THREE.Material).dispose();
            }
          });
        }
      };
      requestAnimationFrame(spin);
      this.spawnShockRing(target, '#10b981', scaledRadius * 1.55, false, 0.9);
      this.spawnDenseSmokePlume(target, scaledSmoke, '#173830', '#a7f3d0', 1.85 * pScale, false);
      this.spawnSparks(target, '#10b981', '#ecfdf5', 44);
      this.spawnCrater(target, scaledRadius * 0.72, false);
      onImpact(target);
      return;
    }

    // 3.3 Custom bespoke multi-part 3D projectiles for Hollow Purple, Black Hole, Flame Arrow, Ice Dragon, Rasengan & Spirit Bomb
    const projGroup = new THREE.Group();
    let noTumble = false;
    let duration = 0.48;

    if (spell.id === 'hollow_purple') {
      // Counter-spinning crimson & cyan twin razor rings + sharp octahedron void star (NOT a sphere!)
      const sz = 2.9 * (0.85 + pScale * 0.65);
      const core = new THREE.Mesh(
        new THREE.OctahedronGeometry(sz * 1.15, 0),
        new THREE.MeshBasicMaterial({ color: '#a855f7' }),
      );
      addInkOutline(core, 1.09, 0x1e0836);
      const crossStar = new THREE.Mesh(
        new THREE.OctahedronGeometry(sz * 0.9, 0),
        new THREE.MeshBasicMaterial({ color: '#f5d0fe' }),
      );
      crossStar.rotation.set(Math.PI / 4, Math.PI / 4, 0);
      const redRing = new THREE.Mesh(
        new THREE.TorusGeometry(sz * 1.72, 0.34 * pScale, 6, 26),
        new THREE.MeshBasicMaterial({ color: '#ff2e55' }),
      );
      redRing.rotation.x = Math.PI * 0.35;
      const blueRing = new THREE.Mesh(
        new THREE.TorusGeometry(sz * 1.72, 0.34 * pScale, 6, 26),
        new THREE.MeshBasicMaterial({ color: '#00b4ff' }),
      );
      blueRing.rotation.y = Math.PI * 0.45;
      const arc = new THREE.Mesh(
        new THREE.TorusGeometry(sz * 2.25, 0.2 * pScale, 6, 24),
        new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9 }),
      );
      projGroup.add(core, crossStar, redRing, blueRing, arc);
      duration = 0.46;
    } else if (spell.id === 'black_hole') {
      // Relativistic Singularity: dark abyssal core + tilted accretion ring + TWIN polar plasma jets!
      const sz = 3.8 * (0.82 + pScale * 0.62);
      const horizon = new THREE.Mesh(
        new THREE.OctahedronGeometry(sz, 1),
        new THREE.MeshBasicMaterial({ color: '#040108' }),
      );
      const disk = new THREE.Mesh(
        new THREE.TorusGeometry(sz * 2.25, sz * 0.36, 6, 32),
        new THREE.MeshBasicMaterial({ color: '#d946ef', transparent: true, opacity: 0.92 }),
      );
      disk.rotation.x = Math.PI * 0.44;
      const lens = new THREE.Mesh(
        new THREE.TorusGeometry(sz * 1.55, sz * 0.14, 6, 28),
        new THREE.MeshBasicMaterial({ color: '#fde047', transparent: true, opacity: 0.9 }),
      );
      const jetGeo = new THREE.CylinderGeometry(0.45 * pScale, 1.8 * pScale, sz * 5.2, 8, 1, true);
      const jetMat = new THREE.MeshBasicMaterial({
        color: '#e879f9',
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      });
      const jet = new THREE.Mesh(jetGeo, jetMat);
      projGroup.add(horizon, disk, lens, jet);
      duration = 0.62;
    } else if (spell.id === 'flame_arrow') {
      noTumble = true;
      duration = 0.26;
      const len = 18 * (0.85 + pScale * 0.35);
      const shaft = new THREE.Mesh(
        new THREE.CylinderGeometry(0.45 * pScale, 0.62 * pScale, len, 8),
        new THREE.MeshBasicMaterial({ color: '#ffae2b' }),
      );
      shaft.rotation.x = Math.PI / 2;
      const head = new THREE.Mesh(
        new THREE.ConeGeometry(2.1 * pScale, 5.8 * pScale, 6),
        new THREE.MeshBasicMaterial({ color: '#fff3a0' }),
      );
      head.rotation.x = Math.PI / 2;
      head.position.z = len * 0.56;
      for (const s of [-1, 1]) {
        const wing = new THREE.Mesh(
          new THREE.BoxGeometry(4.2 * pScale, 0.25, 3.8 * pScale),
          new THREE.MeshBasicMaterial({ color: '#ff4500' }),
        );
        wing.position.set(s * 2.2 * pScale, 0, -len * 0.4);
        wing.rotation.y = s * -0.45;
        projGroup.add(wing);
      }
      projGroup.add(shaft, head);
      projGroup.lookAt(target);
    } else if (spell.id === 'ice_dragon') {
      noTumble = true;
      duration = 0.52;
      const s = 0.9 + pScale * 0.42;
      const head = new THREE.Mesh(
        new THREE.ConeGeometry(2.6 * s, 6.2 * s, 6),
        new THREE.MeshBasicMaterial({ color: '#e0f2fe' }),
      );
      head.rotation.x = Math.PI / 2;
      addInkOutline(head, 1.07, 0x0c4a6e);
      projGroup.add(head);
      for (const hs of [-1, 1]) {
        const horn = new THREE.Mesh(
          new THREE.ConeGeometry(0.55 * s, 3.8 * s, 5),
          new THREE.MeshBasicMaterial({ color: '#38bdf8' }),
        );
        horn.position.set(hs * 1.4 * s, 1.6 * s, -1.5 * s);
        horn.rotation.set(-0.7, 0, hs * -0.35);
        projGroup.add(horn);

        // Sweeping crystalline ice wings
        const fin = new THREE.Mesh(
          new THREE.BoxGeometry(6.8 * s, 0.35, 3.4 * s),
          new THREE.MeshBasicMaterial({ color: '#7dd3fc', transparent: true, opacity: 0.9 }),
        );
        fin.position.set(hs * 4.2 * s, 0.6 * s, -5.2 * s);
        fin.rotation.y = hs * -0.5;
        projGroup.add(fin);
      }
      for (let i = 1; i <= 7; i++) {
        const seg = new THREE.Mesh(
          new THREE.OctahedronGeometry((2.1 - i * 0.2) * s, 0),
          new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? '#7dd3fc' : '#bae6fd' }),
        );
        seg.position.set(Math.sin(i * 0.9) * 2.2 * s, Math.cos(i * 0.9) * 1.1 * s, -i * 3.1 * s);
        projGroup.add(seg);
      }
      projGroup.lookAt(target);
    } else if (spell.id === 'rasengan') {
      // Giant Wind-Style Rasenshuriken: 4 razor-curved turbine blades spinning around a vortex core!
      const sz = 2.8 * (0.85 + pScale * 0.65);
      const core = new THREE.Mesh(
        new THREE.OctahedronGeometry(sz * 0.95, 0),
        new THREE.MeshBasicMaterial({ color: '#ffffff' }),
      );
      projGroup.add(core);
      for (let i = 0; i < 4; i++) {
        const ang = (i / 4) * Math.PI * 2;
        const blade = new THREE.Mesh(
          new THREE.ConeGeometry(sz * 0.62, sz * 3.6, 4),
          new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? '#38bdf8' : '#e0f2fe', transparent: true, opacity: 0.94 }),
        );
        blade.position.set(Math.cos(ang) * sz * 1.75, 0, Math.sin(ang) * sz * 1.75);
        blade.rotation.z = Math.PI / 2;
        blade.rotation.y = -ang + 0.35;
        projGroup.add(blade);
      }
      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(sz * 1.35, 0.28 * pScale, 6, 26),
        new THREE.MeshBasicMaterial({ color: '#7dd3fc', transparent: true, opacity: 0.9 }),
      );
      halo.rotation.x = Math.PI / 2;
      projGroup.add(halo);
      duration = 0.42;
    } else {
      // Spirit Bomb (Genki Dama): Radiant Celestial Astrolabe Star Nova (NOT a plain sphere!)
      const sz = 4.6 * (0.85 + pScale * 0.72);
      const starA = new THREE.Mesh(
        new THREE.OctahedronGeometry(sz, 0),
        new THREE.MeshBasicMaterial({ color: '#38bdf8' }),
      );
      const starB = new THREE.Mesh(
        new THREE.OctahedronGeometry(sz * 0.92, 0),
        new THREE.MeshBasicMaterial({ color: '#e0f2fe' }),
      );
      starB.rotation.set(Math.PI / 4, Math.PI / 4, 0);
      projGroup.add(starA, starB);
      for (let r = 0; r < 3; r++) {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(sz * (1.28 + r * 0.22), 0.34 * pScale, 6, 30),
          new THREE.MeshBasicMaterial({
            color: r === 1 ? '#fef08a' : '#bae6fd',
            transparent: true,
            opacity: 0.9,
          }),
        );
        ring.rotation.set(r * 1.02, r * 0.68, 0);
        projGroup.add(ring);
      }
      for (let w = 0; w < 12; w++) {
        const a = (w / 12) * Math.PI * 2;
        const wisp = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.72 * pScale, 0),
          new THREE.MeshBasicMaterial({ color: '#fef08a' }),
        );
        wisp.position.set(
          Math.cos(a) * sz * 1.68,
          Math.sin(a * 2) * sz * 0.72,
          Math.sin(a) * sz * 1.68,
        );
        projGroup.add(wisp);
      }
      duration = 0.68;
    }

    projGroup.position.copy(handWorldPos);
    this.group.add(projGroup);

    this.projectiles.push({
      mesh: projGroup,
      start: handWorldPos.clone(),
      target: target.clone(),
      t: 0,
      duration,
      spell,
      noTumble,
      onHit: (pos) => {
        this.spawnShockRing(pos, spell.primaryColor, scaledRadius * 1.4, true, 0.88);
        this.spawnShockRing(pos, spell.secondaryColor, scaledRadius * 1.78, false, 0.72);
        this.spawnDenseSmokePlume(
          pos,
          scaledSmoke,
          spell.smokeCoreColor,
          spell.smokeOuterColor,
          1.35 * (0.8 + pScale * 0.28),
          spell.id === 'flame_arrow' || spell.id === 'amaterasu',
        );
        this.spawnSparks(pos, spell.primaryColor, spell.secondaryColor, 42);
        this.spawnCrater(
          pos,
          scaledRadius * 0.76,
          spell.id === 'hollow_purple' || spell.id === 'spirit_bomb' || spell.id === 'ice_dragon',
        );
        onImpact(pos);
      },
    });
  }

  /**
   * Epic swirling sky-lightning convergence ("tok sehri tepadan chaqmoqlar aynalib bir yigilib otiladi"!):
   * 8 jagged sky bolts spiral inward from high above, gather into one blinding core,
   * then slam straight down with branching radial ground lightning forks!
   */
  public spawnSpiralLightningConvergence(
    target: THREE.Vector3,
    pScale: number,
    primaryColor: string,
    secondaryColor: string,
    scaledRadius: number,
    scaledSmoke: number,
    smokeCore: string,
    smokeOuter: string,
    onImpact: (pos: THREE.Vector3) => void,
  ) {
    const stormGroup = new THREE.Group();
    const coreY = target.y + 28;
    stormGroup.position.set(target.x, target.y, target.z);
    this.group.add(stormGroup);

    const boltCount = 8;
    const spiralBolts: THREE.Mesh[] = [];
    for (let i = 0; i < boltCount; i++) {
      const baseAngle = (i / boltCount) * Math.PI * 2;
      const pts: THREE.Vector3[] = [];
      const steps = 12;
      for (let s = 0; s <= steps; s++) {
        const f = s / steps;
        const r = (1 - f) * (34 * (0.85 + pScale * 0.25)) + (f > 0.85 ? 0 : 1.8);
        const a = baseAngle + f * Math.PI * 2.4;
        const jitterX = s === 0 || s === steps ? 0 : (Math.random() - 0.5) * 4.2;
        const jitterZ = s === 0 || s === steps ? 0 : (Math.random() - 0.5) * 4.2;
        pts.push(
          new THREE.Vector3(
            Math.cos(a) * r + jitterX,
            118 * (1 - f) + 28 * f,
            Math.sin(a) * r + jitterZ,
          ),
        );
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      const boltGeo = new THREE.TubeGeometry(curve, 22, 0.55 + (i % 2) * 0.25, 5, false);
      const boltMat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? secondaryColor : primaryColor,
        transparent: true,
        opacity: 0.96,
      });
      const bolt = new THREE.Mesh(boltGeo, boltMat);
      stormGroup.add(bolt);
      spiralBolts.push(bolt);
    }

    // 3 contracting horizontal electric halo rings above target
    const haloRings: THREE.Mesh[] = [];
    for (let r = 0; r < 3; r++) {
      const ringGeo = new THREE.TorusGeometry(22 + r * 12, 0.58, 6, 30);
      const ringMat = new THREE.MeshBasicMaterial({
        color: r % 2 === 0 ? primaryColor : secondaryColor,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 32 + r * 24;
      stormGroup.add(ring);
      haloRings.push(ring);
    }

    // Converging high-voltage star core hovering right above target
    const coreA = new THREE.Mesh(
      new THREE.OctahedronGeometry(3.2 * (0.85 + pScale * 0.25), 0),
      new THREE.MeshBasicMaterial({ color: secondaryColor, transparent: true, opacity: 0.96 }),
    );
    const coreB = new THREE.Mesh(
      new THREE.OctahedronGeometry(2.6 * (0.85 + pScale * 0.25), 0),
      new THREE.MeshBasicMaterial({ color: primaryColor, transparent: true, opacity: 0.9 }),
    );
    coreB.rotation.set(Math.PI / 4, Math.PI / 4, 0);
    coreA.position.y = 28;
    coreB.position.y = 28;
    stormGroup.add(coreA, coreB);

    const gatherDuration = 0.62;
    let age = 0;
    let blasted = false;

    const disposeGroup = (grp: THREE.Object3D) => {
      grp.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach((m) => m.dispose());
        }
      });
    };

    const animate = () => {
      age += 0.016;

      if (age < gatherDuration) {
        const f = age / gatherDuration;
        // Bolts accelerate in a tight swirling spiral and contract straight into the gathering star!
        stormGroup.rotation.y += 0.14 + f * 0.38;
        const radialShrink = Math.max(0.18, 1 - f * 0.78);
        spiralBolts.forEach((b, idx) => {
          b.scale.set(radialShrink, 1 - f * 0.22, radialShrink);
          (b.material as THREE.MeshBasicMaterial).opacity =
            0.78 + Math.sin(age * 45 + idx) * 0.22;
        });
        haloRings.forEach((hr, idx) => {
          const rs = Math.max(0.12, 1.0 - f * 0.85);
          hr.scale.setScalar(rs);
          hr.position.y = THREE.MathUtils.lerp(32 + idx * 24, 28, f);
        });
        const cScale = 0.4 + Math.pow(f, 1.6) * (2.6 + pScale * 0.6);
        coreA.scale.setScalar(cScale);
        coreB.scale.setScalar(cScale * 1.15);
        coreA.rotation.y += 0.25;
        coreB.rotation.x += 0.32;

        if (Math.random() < 0.6) {
          this.spawnSparks(
            new THREE.Vector3(target.x, coreY, target.z),
            primaryColor,
            secondaryColor,
            3,
          );
        }
        requestAnimationFrame(animate);
        return;
      }

      if (!blasted) {
        blasted = true;
        // Remove swirling gather meshes
        this.group.remove(stormGroup);
        disposeGroup(stormGroup);

        // Stage 3: Blinding colossal thunder-lance slams straight down + 6 radial ground forks!
        const strikeGroup = new THREE.Group();
        strikeGroup.position.set(target.x, target.y, target.z);
        this.group.add(strikeGroup);

        const mainPts: THREE.Vector3[] = [];
        for (let i = 0; i <= 10; i++) {
          const f = i / 10;
          mainPts.push(
            new THREE.Vector3(
              i === 0 || i === 10 ? 0 : (Math.random() - 0.5) * 4.5,
              f * 110,
              i === 0 || i === 10 ? 0 : (Math.random() - 0.5) * 4.5,
            ),
          );
        }
        const mainBolt = new THREE.Mesh(
          new THREE.TubeGeometry(new THREE.CatmullRomCurve3(mainPts), 20, 2.2 * (0.85 + pScale * 0.22), 7, false),
          new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 1.0 }),
        );
        const mainAura = new THREE.Mesh(
          new THREE.TubeGeometry(new THREE.CatmullRomCurve3(mainPts), 20, 4.4 * (0.85 + pScale * 0.22), 7, false),
          new THREE.MeshBasicMaterial({
            color: primaryColor,
            transparent: true,
            opacity: 0.78,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          }),
        );
        strikeGroup.add(mainAura, mainBolt);

        // 6 branching jagged ground lightning forks shooting outward!
        for (let k = 0; k < 6; k++) {
          const ang = (k / 6) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
          const reach = scaledRadius * (0.85 + Math.random() * 0.45);
          const fPts: THREE.Vector3[] = [];
          for (let s = 0; s <= 6; s++) {
            const frac = s / 6;
            const perp = s === 0 || s === 6 ? 0 : (Math.random() - 0.5) * 6.5;
            fPts.push(
              new THREE.Vector3(
                Math.cos(ang) * reach * frac - Math.sin(ang) * perp,
                1.5 + (1 - frac) * 3.5,
                Math.sin(ang) * reach * frac + Math.cos(ang) * perp,
              ),
            );
          }
          const fork = new THREE.Mesh(
            new THREE.TubeGeometry(new THREE.CatmullRomCurve3(fPts), 14, 0.72, 5, false),
            new THREE.MeshBasicMaterial({
              color: k % 2 === 0 ? secondaryColor : primaryColor,
              transparent: true,
              opacity: 0.96,
            }),
          );
          strikeGroup.add(fork);
        }

        // Trigger full destruction, shockwaves, crater & sparks on the exact thunderclap!
        this.spawnShockRing(target, primaryColor, scaledRadius * 1.45, true, 0.72);
        this.spawnShockRing(target, secondaryColor, scaledRadius * 1.9, false, 0.65);
        this.spawnDenseSmokePlume(target, scaledSmoke, smokeCore, smokeOuter, 1.35 * (0.8 + pScale * 0.22), false);
        this.spawnSparks(target, primaryColor, secondaryColor, 54);
        this.spawnCrater(target, scaledRadius * 0.78, true);
        onImpact(target);

        let fadeAge = 0;
        const fade = () => {
          fadeAge += 0.016;
          const ff = Math.min(1, fadeAge / 0.48);
          strikeGroup.traverse((o) => {
            if (o instanceof THREE.Mesh) {
              (o.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - ff);
            }
          });
          if (ff < 1) {
            requestAnimationFrame(fade);
          } else {
            this.group.remove(strikeGroup);
            disposeGroup(strikeGroup);
          }
        };
        requestAnimationFrame(fade);
      }
    };

    requestAnimationFrame(animate);
  }

  public spawnSwipeSlash(target: THREE.Vector3, angleRad = 0) {
    const slashGeo = new THREE.TorusGeometry(4.2, 0.28, 6, 18, Math.PI * 0.95);
    const slashMat = new THREE.MeshBasicMaterial({
      color: '#ff2442',
      transparent: true,
      opacity: 0.96,
    });
    const arc = new THREE.Mesh(slashGeo, slashMat);
    arc.position.set(target.x, target.y + 3.2, target.z);
    arc.rotation.set(0.35, Math.random() * 0.5, angleRad);
    this.group.add(arc);
    this.shockRings.push({
      mesh: arc,
      age: 0,
      life: 0.34,
      maxScale: 2.1,
      isDome: false,
    });

    const coreGeo = new THREE.TorusGeometry(4.1, 0.12, 6, 18, Math.PI * 0.9);
    const coreMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.98,
    });
    const core = new THREE.Mesh(coreGeo, coreMat);
    core.position.copy(arc.position);
    core.rotation.copy(arc.rotation);
    this.group.add(core);
    this.shockRings.push({
      mesh: core,
      age: 0,
      life: 0.28,
      maxScale: 2.2,
      isDome: false,
    });

    this.spawnSparks(target, '#ff2442', '#ffffff', 14);
    this.spawnDenseSmokePlume(target, 10, '#221b20', '#584a50', 0.72, false);
  }

  /** Renders a 3D katana cut line strictly proportional to the exact drawn length! */
  public spawnLineSlash(startWorld: THREE.Vector3, endWorld: THREE.Vector3, screenLenPx = 240) {
    const dir = new THREE.Vector3().subVectors(endWorld, startWorld);
    const len = Math.max(0.8, dir.length());
    const mid = startWorld.clone().add(endWorld).multiplyScalar(0.5);
    const sizeFactor = THREE.MathUtils.clamp(screenLenPx / 260, 0.14, 1.35);

    const slashGroup = new THREE.Group();
    slashGroup.position.copy(mid);
    if (dir.lengthSq() > 0.001) {
      slashGroup.lookAt(endWorld);
    }

    const outerR = 0.18 + 1.8 * sizeFactor;
    const coreR = 0.06 + 0.58 * sizeFactor;

    const outerGeo = new THREE.CylinderGeometry(outerR, outerR, len, 8, 1, true);
    const outerMat = new THREE.MeshBasicMaterial({
      color: '#ff2442',
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const outer = new THREE.Mesh(outerGeo, outerMat);
    outer.rotation.x = Math.PI / 2;

    const coreGeo = new THREE.CylinderGeometry(coreR, coreR, len * 1.01, 6, 1, true);
    const coreMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 1.0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const core = new THREE.Mesh(coreGeo, coreMat);
    core.rotation.x = Math.PI / 2;

    slashGroup.add(outer, core);
    this.group.add(slashGroup);

    let age = 0;
    const life = 0.24 + 0.18 * sizeFactor;
    const step = () => {
      age += 0.016;
      const f = Math.min(1, age / life);
      const scaleW = f < 0.25 ? 1 + f * 3.8 : Math.max(0.05, 1.95 * (1 - (f - 0.25) / 0.75));
      outer.scale.set(scaleW, 1, scaleW);
      core.scale.set(scaleW * 0.72, 1, scaleW * 0.72);
      outerMat.opacity = 0.92 * (1 - f);
      coreMat.opacity = 1.0 * (1 - f);
      if (f < 1) {
        requestAnimationFrame(step);
      } else {
        this.group.remove(slashGroup);
        outerGeo.dispose();
        outerMat.dispose();
        coreGeo.dispose();
        coreMat.dispose();
      }
    };
    requestAnimationFrame(step);

    // Burst sparks strictly proportional to cut length
    const sparkSamples = Math.min(8, Math.max(2, Math.round(sizeFactor * 6)));
    const sparksPerSample = Math.max(2, Math.round(2 + sizeFactor * 4));
    for (let i = 0; i <= sparkSamples; i++) {
      const pt = new THREE.Vector3().lerpVectors(startWorld, endWorld, i / sparkSamples);
      this.spawnSparks(pt, '#ff2442', '#ffffff', sparksPerSample);
    }
  }

  /** Leaves a crisp persistent dark surgical cut mark right on the exact hit surface! */
  public spawnPersistentCutMark(
    hitPoint: THREE.Vector3,
    hitNormal: THREE.Vector3 | null,
    tangentDir: THREE.Vector3 | null,
    cutWorldWidth: number,
    cutThickness = 0.36,
    isCliff = false,
  ) {
    const w = THREE.MathUtils.clamp(cutWorldWidth, 1.0, 90);
    const t = THREE.MathUtils.clamp(cutThickness, 0.2, 2.2);

    const markGroup = new THREE.Group();
    const n = hitNormal && hitNormal.lengthSq() > 0.001
      ? hitNormal.clone().normalize()
      : new THREE.Vector3(0, 0, 1);
    markGroup.position.copy(hitPoint).addScaledVector(n, 0.24);

    // Build exact surface-aligned orthonormal basis with X along the cut tangent!
    let xAxis: THREE.Vector3;
    if (tangentDir && tangentDir.lengthSq() > 0.001) {
      xAxis = tangentDir.clone().addScaledVector(n, -tangentDir.dot(n));
    } else {
      xAxis = new THREE.Vector3(1, 0, 0).addScaledVector(n, -n.x);
    }
    if (xAxis.lengthSq() < 0.0001) {
      xAxis = Math.abs(n.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
      xAxis.addScaledVector(n, -xAxis.dot(n));
    }
    xAxis.normalize();
    const yAxis = new THREE.Vector3().crossVectors(n, xAxis).normalize();
    const rotMat = new THREE.Matrix4().makeBasis(xAxis, yAxis, n);
    markGroup.quaternion.setFromRotationMatrix(rotMat);

    // Permanent recessed dark blade slit
    const slitGeo = new THREE.PlaneGeometry(w, t);
    const slitMat = new THREE.MeshBasicMaterial({
      color: isCliff ? '#1b1714' : '#0c080a',
      transparent: true,
      opacity: 0.94,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const slit = new THREE.Mesh(slitGeo, slitMat);

    // Subtle dark outer lip for crisp anime gash contrast
    const lipGeo = new THREE.PlaneGeometry(w * 1.05, t * 1.85);
    const lipMat = new THREE.MeshBasicMaterial({
      color: isCliff ? '#4d4138' : '#2f2024',
      transparent: true,
      opacity: 0.52,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const lip = new THREE.Mesh(lipGeo, lipMat);
    lip.position.z = -0.02;

    // Brief glowing hot edge that cools off while the dark cut stays behind
    const emberGeo = new THREE.PlaneGeometry(w * 1.02, t * 1.5);
    const emberMat = new THREE.MeshBasicMaterial({
      color: '#ff2442',
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ember = new THREE.Mesh(emberGeo, emberMat);
    ember.position.z = 0.04;

    markGroup.add(lip, slit, ember);
    this.group.add(markGroup);
    this.persistentCutMarks.push(markGroup);

    // Keep total persistent marks bounded
    while (this.persistentCutMarks.length > 100) {
      const oldest = this.persistentCutMarks.shift();
      if (oldest) {
        this.group.remove(oldest);
        oldest.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.geometry.dispose();
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            mats.forEach((m) => m.dispose());
          }
        });
      }
    }

    let age = 0;
    const coolLife = 0.78;
    const cool = () => {
      age += 0.016;
      const f = Math.min(1, age / coolLife);
      emberMat.opacity = 0.9 * (1 - f);
      if (f < 1 && ember.parent) {
        requestAnimationFrame(cool);
      } else {
        markGroup.remove(ember);
        emberGeo.dispose();
        emberMat.dispose();
      }
    };
    requestAnimationFrame(cool);
  }

  /** Crisp glowing razor-cut seam spawned RIGHT at the exact 3D cut point on a sliced house or cliff! */
  public spawnCutScar(hitPoint: THREE.Vector3, angleRad: number, width = 22) {
    const scarGeo = new THREE.PlaneGeometry(width, 2.2);
    const scarMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 1,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const scar = new THREE.Mesh(scarGeo, scarMat);
    scar.position.copy(hitPoint);
    scar.rotation.set(0, Math.random() * 0.4, angleRad);
    this.group.add(scar);

    const glowGeo = new THREE.PlaneGeometry(width * 1.16, 5.2);
    const glowMat = new THREE.MeshBasicMaterial({
      color: '#ff2442',
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const glow = new THREE.Mesh(glowGeo, glowMat);
    glow.position.copy(hitPoint);
    glow.rotation.copy(scar.rotation);
    this.group.add(glow);

    this.spawnSparks(hitPoint, '#ff2442', '#ffffff', 16);

    let age = 0;
    const life = 0.65;
    const step = () => {
      age += 0.016;
      const f = Math.min(1, age / life);
      scar.scale.set(1 + f * 0.25, Math.max(0.08, 1 - f * 0.72), 1);
      glow.scale.set(1 + f * 0.35, Math.max(0.08, 1 - f * 0.65), 1);
      scarMat.opacity = 1 - f;
      glowMat.opacity = 0.85 * (1 - f);
      if (f < 1) {
        requestAnimationFrame(step);
      } else {
        this.group.remove(scar);
        this.group.remove(glow);
        scarGeo.dispose();
        scarMat.dispose();
        glowGeo.dispose();
        glowMat.dispose();
      }
    };
    requestAnimationFrame(step);
  }

  public update(dt: number, elapsed: number) {
    // Update projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.t += dt / p.duration;
      if (p.t >= 1) {
        this.group.remove(p.mesh);
        p.mesh.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.geometry.dispose();
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            mats.forEach((m) => m.dispose());
          }
        });
        p.onHit(p.target);
        this.projectiles.splice(i, 1);
      } else {
        p.mesh.position.lerpVectors(p.start, p.target, p.t);
        if (p.noTumble) {
          p.mesh.lookAt(p.target);
          p.mesh.rotation.z += dt * 4.5;
        } else {
          p.mesh.rotation.y += dt * 14;
          p.mesh.rotation.x += dt * 9;
        }
        // Trail puff of dark smoke behind projectile
        if (Math.random() < 0.75) {
          this.spawnDenseSmokePlume(
            p.mesh.position,
            1,
            p.spell.smokeCoreColor,
            p.spell.smokeOuterColor,
            0.48,
            p.spell.id === 'flame_arrow',
          );
        }
      }
    }

    // Update sky beams
    for (let i = this.beams.length - 1; i >= 0; i--) {
      const b = this.beams[i];
      b.age += dt;
      const frac = b.age / b.life;
      if (frac >= 1) {
        this.group.remove(b.group);
        (b.core.material as THREE.Material).dispose();
        (b.outer.material as THREE.Material).dispose();
        (b.skyCircle.material as THREE.Material).dispose();
        b.skyCircle.geometry.dispose();
        this.beams.splice(i, 1);
        continue;
      }
      const pulse = 1 + Math.sin(elapsed * 45) * 0.14;
      const shrink = Math.max(0.05, 1 - Math.pow(frac, 2.2));
      b.core.scale.set(shrink * pulse, 1, shrink * pulse);
      b.outer.scale.set(shrink * pulse * 1.15, 1, shrink * pulse * 1.15);
      b.skyCircle.rotation.z = elapsed * 4.5;
      (b.outer.material as THREE.MeshBasicMaterial).opacity = 0.78 * (1 - frac);
      (b.skyCircle.material as THREE.MeshBasicMaterial).opacity = 0.95 * (1 - frac);
    }

    // Update shockwave rings / domes
    for (let i = this.shockRings.length - 1; i >= 0; i--) {
      const r = this.shockRings[i];
      r.age += dt;
      const f = r.age / r.life;
      if (f >= 1) {
        this.group.remove(r.mesh);
        (r.mesh.material as THREE.Material).dispose();
        this.shockRings.splice(i, 1);
        continue;
      }
      const ease = 1 - Math.pow(1 - f, 3);
      r.mesh.scale.setScalar(0.5 + ease * r.maxScale);
      const m = r.mesh.material as THREE.MeshBasicMaterial;
      m.opacity = (r.isDome ? 0.55 : 0.92) * (1 - f);
    }

    // Update dense dark cel-shaded smoke puffs
    for (let i = this.smokePuffs.length - 1; i >= 0; i--) {
      const s = this.smokePuffs[i];
      s.age += dt;
      const f = s.age / s.life;
      if (f >= 1) {
        this.group.remove(s.mesh);
        (s.mesh.material as THREE.Material).dispose();
        this.smokePuffs.splice(i, 1);
        continue;
      }
      s.vel.multiplyScalar(1 - Math.min(0.9, dt * 1.8));
      s.vel.y += dt * 1.6; // warm smoke buoyancy
      s.mesh.position.addScaledVector(s.vel, dt);
      s.mesh.rotation.x += s.rotVel.x * dt;
      s.mesh.rotation.y += s.rotVel.y * dt;
      s.mesh.rotation.z += s.rotVel.z * dt;

      // Rapid puff expansion then comic pop shrink at end
      const sc =
        f < 0.22
          ? THREE.MathUtils.lerp(s.startScale, s.peakScale, f / 0.22)
          : f < 0.72
            ? s.peakScale * (1 + (f - 0.22) * 0.25)
            : s.peakScale * 1.12 * Math.max(0.01, (1 - f) / 0.28);
      s.mesh.scale.setScalar(sc);
    }

    // Update flying debris chunks bouncing on bumpy terrain
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const d = this.debris[i];
      d.age += dt;
      if (d.age >= d.life) {
        this.group.remove(d.mesh);
        (d.mesh.material as THREE.Material).dispose();
        this.debris.splice(i, 1);
        continue;
      }
      d.vel.y -= 34 * dt;
      d.mesh.position.addScaledVector(d.vel, dt);
      d.mesh.rotation.x += d.rotVel.x * dt;
      d.mesh.rotation.y += d.rotVel.y * dt;
      d.mesh.rotation.z += d.rotVel.z * dt;

      const floorY = groundHeightAt(d.mesh.position.x, d.mesh.position.z) + 0.35;
      if (d.mesh.position.y < floorY) {
        d.mesh.position.y = floorY;
        d.vel.y *= -0.35;
        d.vel.x *= 0.65;
        d.vel.z *= 0.65;
        d.rotVel.multiplyScalar(0.6);
        if (!d.bounced) {
          d.bounced = true;
        }
      }

      if (d.age > d.life - 0.6) {
        const shrink = Math.max(0.01, (d.life - d.age) / 0.6);
        d.mesh.scale.multiplyScalar(0.95 + shrink * 0.05);
      }
    }

    // Update golden sparks
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const sp = this.sparks[i];
      sp.age += dt;
      if (sp.age >= sp.life) {
        this.group.remove(sp.mesh);
        (sp.mesh.material as THREE.Material).dispose();
        this.sparks.splice(i, 1);
        continue;
      }
      sp.vel.y -= 18 * dt;
      sp.mesh.position.addScaledVector(sp.vel, dt);
      sp.mesh.rotation.x += dt * 10;
      sp.mesh.rotation.y += dt * 8;
      const sc = Math.max(0.01, 1 - sp.age / sp.life);
      sp.mesh.scale.setScalar(sc);
    }

    // Lingering wisps of dark smoke rising from scorched craters
    for (let i = 0; i < this.craters.length; i++) {
      const c = this.craters[i];
      c.smokeTimer -= dt;
      if (c.smokeTimer <= 0 && this.smokePuffs.length < 180) {
        c.smokeTimer = 0.85 + Math.random() * 0.7;
        this.spawnDenseSmokePlume(
          c.pos,
          1,
          '#25242b',
          '#4f4c52',
          0.55,
          false,
        );
      }
    }
  }

  public clearCraters() {
    this.craters.forEach((c) => {
      this.group.remove(c.mesh);
      (c.mesh.material as THREE.Material).dispose();
      c.mesh.geometry.dispose();
    });
    this.craters = [];

    this.persistentCutMarks.forEach((g) => {
      this.group.remove(g);
      g.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach((m) => m.dispose());
        }
      });
    });
    this.persistentCutMarks = [];
  }

  public dispose() {
    this.clearCraters();
    this.smokeGeo.dispose();
    this.debrisBoxGeo.dispose();
    this.sparkGeo.dispose();
    this.ringGeo.dispose();
    this.domeGeo.dispose();
    this.beamCoreGeo.dispose();
    this.beamOuterGeo.dispose();
    this.blueCraterTex.dispose();
    this.darkCraterTex.dispose();
    this.previewCircleMat.dispose();
    this.previewSkyCircle.geometry.dispose();
    this.circleCache.forEach((t) => t.dispose());
    this.disposableMats.forEach((m) => m.dispose());
  }
}
