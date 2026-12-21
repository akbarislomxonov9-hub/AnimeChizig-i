import * as THREE from 'three';
import { addInkOutline, createCraterTexture, createMagicCircleTexture } from './toonTextures';
import { groundHeightAt } from './villageBuilder';
import { SpellDefinition, SpellId } from './types';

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
  mesh: THREE.Mesh;
  start: THREE.Vector3;
  target: THREE.Vector3;
  t: number;
  duration: number;
  spell: SpellDefinition;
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

      const skyMat = new THREE.MeshBasicMaterial({
        map: this.getCircleTex(spell),
        transparent: true,
        opacity: 0.96,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const skyCircle = new THREE.Mesh(
        new THREE.PlaneGeometry(spell.id === 'domain_expansion' ? 48 : 34, spell.id === 'domain_expansion' ? 48 : 34),
        skyMat,
      );
      skyCircle.rotation.x = -Math.PI / 2;
      skyCircle.position.y = 26;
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

    // 2. Instant Slashes / Almighty Push / Lightning Strike
    if (
      spell.id === 'crimson_slash' ||
      spell.id === 'almighty_push' ||
      spell.id === 'lightning_blade'
    ) {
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
      } else if (spell.id === 'lightning_blade') {
        // Jagged vertical lightning bolt
        const pts: THREE.Vector3[] = [];
        for (let i = 0; i <= 10; i++) {
          const f = i / 10;
          pts.push(
            new THREE.Vector3(
              target.x + (i === 0 || i === 10 ? 0 : (Math.random() - 0.5) * 4.5),
              target.y + f * 48,
              target.z + (i === 0 || i === 10 ? 0 : (Math.random() - 0.5) * 4.5),
            ),
          );
        }
        const curve = new THREE.CatmullRomCurve3(pts);
        const boltGeo = new THREE.TubeGeometry(curve, 18, 0.55, 6, false);
        const boltMat = new THREE.MeshBasicMaterial({
          color: '#d4f6ff',
          transparent: true,
          opacity: 0.98,
        });
        const bolt = new THREE.Mesh(boltGeo, boltMat);
        this.group.add(bolt);
        this.shockRings.push({
          mesh: bolt,
          age: 0,
          life: 0.35,
          maxScale: 1.05,
          isDome: false,
        });
      }

      this.spawnShockRing(target, spell.primaryColor, spell.blastRadius * 1.25, spell.id === 'almighty_push', 0.65);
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

    // 2.5 Meteor Drop (Tengai Shinsei — giant flaming boulder crashing from the heavens!)
    if (spell.id === 'meteor_drop') {
      const meteorMat = new THREE.MeshToonMaterial({ color: 0x3b2621 });
      const meteorMesh = new THREE.Mesh(
        new THREE.DodecahedronGeometry(6.2, 1),
        meteorMat,
      );
      addInkOutline(meteorMesh, 1.05, 0x160a08);
      const glowRing = new THREE.Mesh(
        new THREE.TorusGeometry(6.8, 0.55, 8, 20),
        new THREE.MeshBasicMaterial({ color: 0xff6b1a }),
      );
      glowRing.rotation.x = Math.PI / 2;
      meteorMesh.add(glowRing);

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

    // 3. Traveling Giant Energy Sphere Projectiles (Hollow Purple, Spirit Bomb, Bijuu Bomb, Black Hole, Amaterasu, Ice Dragon, Flame Arrow, Rasengan)
    const projMat = new THREE.MeshBasicMaterial({
      color: spell.primaryColor,
    });
    const baseSize =
      spell.id === 'spirit_bomb' || spell.id === 'bijuu_bomb'
        ? 4.6
        : spell.id === 'black_hole'
          ? 3.8
          : spell.id === 'hollow_purple'
            ? 2.8
            : spell.id === 'flame_arrow'
              ? 1.6
              : 1.9;
    const projSize = baseSize * (0.82 + pScale * 0.72);
    const projMesh = new THREE.Mesh(
      new THREE.IcosahedronGeometry(projSize, 2),
      projMat,
    );
    addInkOutline(projMesh, 1.07, 0x160a24);

    // Glowing halo ring around giant charged spheres!
    if (pScale > 1.35 || spell.id === 'spirit_bomb' || spell.id === 'bijuu_bomb' || spell.id === 'black_hole') {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(projSize * 1.32, 0.35 * pScale, 8, 28),
        new THREE.MeshBasicMaterial({
          color: spell.secondaryColor,
          transparent: true,
          opacity: 0.9,
        }),
      );
      ring.rotation.x = Math.PI / 2;
      projMesh.add(ring);
    }

    projMesh.position.copy(handWorldPos);
    this.group.add(projMesh);

    this.projectiles.push({
      mesh: projMesh,
      start: handWorldPos.clone(),
      target: target.clone(),
      t: 0,
      duration: spell.id === 'flame_arrow' ? 0.28 : 0.48,
      spell,
      onHit: (pos) => {
        this.spawnShockRing(pos, spell.primaryColor, scaledRadius * 1.35, true, 0.85);
        this.spawnShockRing(pos, spell.secondaryColor, scaledRadius * 1.65, false, 0.7);
        this.spawnDenseSmokePlume(
          pos,
          scaledSmoke,
          spell.smokeCoreColor,
          spell.smokeOuterColor,
          1.25 * (0.8 + pScale * 0.28),
          spell.id === 'flame_arrow' || spell.id === 'amaterasu' || spell.id === 'bijuu_bomb',
        );
        this.spawnSparks(pos, spell.primaryColor, spell.secondaryColor, 38);
        this.spawnCrater(
          pos,
          scaledRadius * 0.72,
          spell.id === 'hollow_purple' || spell.id === 'spirit_bomb' || spell.id === 'ice_dragon',
        );
        onImpact(pos);
      },
    });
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

  public update(dt: number, elapsed: number) {
    // Update projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.t += dt / p.duration;
      if (p.t >= 1) {
        this.group.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        p.mesh.geometry.dispose();
        p.onHit(p.target);
        this.projectiles.splice(i, 1);
      } else {
        p.mesh.position.lerpVectors(p.start, p.target, p.t);
        p.mesh.rotation.y += dt * 14;
        p.mesh.rotation.x += dt * 11;
        // Trail puff of dark smoke behind projectile
        if (Math.random() < 0.75) {
          this.spawnDenseSmokePlume(
            p.mesh.position,
            1,
            p.spell.smokeCoreColor,
            p.spell.smokeOuterColor,
            0.38,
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
