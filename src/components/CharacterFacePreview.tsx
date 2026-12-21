import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { CharacterAppearance, FighterDefinition } from '../game/fighters';
import {
  buildCharacterAvatar,
  CharacterAvatarRig,
  disposeCharacterAvatar,
} from '../game/characterBuilder';

interface CharacterFacePreviewProps {
  fighter: FighterDefinition;
  appearance: CharacterAppearance;
  className?: string;
}

/** Live interactive 3D cel-shaded anime character & face preview (drag to spin). */
export function CharacterFacePreview({
  fighter,
  appearance,
  className = '',
}: CharacterFacePreviewProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const rigRef = useRef<CharacterAvatarRig | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const yawRef = useRef(0);
  const dragRef = useRef<{ active: boolean; lastX: number }>({ active: false, lastX: 0 });

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const w = container.clientWidth || 180;
    const h = container.clientHeight || 200;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#dbeafe');
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(32, w / h, 0.1, 40);
    camera.position.set(0, 6.45, 6.4);
    camera.lookAt(0, 6.1, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'low-power' });
    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(renderer.domElement);

    const hemi = new THREE.HemisphereLight(0xffffff, 0x64748b, 1.15);
    const key = new THREE.DirectionalLight(0xfff7e6, 1.35);
    key.position.set(4, 9, 7);
    const rim = new THREE.DirectionalLight(0x93c5fd, 0.6);
    rim.position.set(-5, 6, -4);
    scene.add(hemi, key, rim);

    let rafId = 0;
    let t = 0;
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      t += 0.016;
      if (rigRef.current) {
        if (!dragRef.current.active) {
          yawRef.current += (Math.sin(t * 0.7) * 0.28 - yawRef.current) * 0.04;
        }
        rigRef.current.root.rotation.y = yawRef.current;
        rigRef.current.bodyPivot.position.y = Math.sin(t * 2.2) * 0.05;
      }
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      disposeCharacterAvatar(rigRef.current);
      rigRef.current = null;
      sceneRef.current = null;
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  // Rebuild avatar instantaneously when fighter or any face option changes
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    if (rigRef.current) {
      scene.remove(rigRef.current.root);
      disposeCharacterAvatar(rigRef.current);
    }
    const rig = buildCharacterAvatar(fighter, appearance);
    rigRef.current = rig;
    scene.add(rig.root);
  }, [fighter, appearance]);

  return (
    <div
      ref={mountRef}
      onPointerDown={(e) => {
        dragRef.current = { active: true, lastX: e.clientX };
        (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (!dragRef.current.active) return;
        const dx = e.clientX - dragRef.current.lastX;
        dragRef.current.lastX = e.clientX;
        yawRef.current += dx * 0.016;
      }}
      onPointerUp={() => {
        dragRef.current.active = false;
      }}
      className={`relative select-none overflow-hidden border-2 border-[#141923] bg-[#dbeafe] cursor-grab active:cursor-grabbing ${className}`}
      title="Aylantirish uchun suring"
    />
  );
}
