import React, { useMemo, useState } from 'react';
import { Crosshair, MapPin, X, Zap } from 'lucide-react';
import { roadCenterXAtZ } from '../game/villageBuilder';
import { TeleportLandmark } from '../game/types';

interface TeleportMapModalProps {
  open: boolean;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  landmarks: TeleportLandmark[];
  teleportMode: boolean;
  onClose: () => void;
  onSelectSpot: (x: number, z: number, label?: string) => void;
  onEnableAimMode: () => void;
}

const MAP_RANGE = 1700;
const SVG_SIZE = 320;

function worldToSvg(x: number, z: number): { sx: number; sy: number } {
  return {
    sx: ((x + MAP_RANGE) / (MAP_RANGE * 2)) * SVG_SIZE,
    sy: ((z + MAP_RANGE) / (MAP_RANGE * 2)) * SVG_SIZE,
  };
}

function svgToWorld(sx: number, sy: number): { x: number; z: number } {
  return {
    x: Math.round(Math.max(-MAP_RANGE, Math.min(MAP_RANGE, (sx / SVG_SIZE) * MAP_RANGE * 2 - MAP_RANGE))),
    z: Math.round(Math.max(-MAP_RANGE, Math.min(MAP_RANGE, (sy / SVG_SIZE) * MAP_RANGE * 2 - MAP_RANGE))),
  };
}

export function TeleportMapModal({
  open,
  playerX,
  playerZ,
  playerYaw,
  landmarks,
  teleportMode,
  onClose,
  onSelectSpot,
  onEnableAimMode,
}: TeleportMapModalProps) {
  const [picked, setPicked] = useState<{ x: number; z: number; label?: string }>({
    x: 0,
    z: 10,
    label: "Qal'a",
  });

  const roadPath = useMemo(() => {
    const pts: string[] = [];
    for (let z = -MAP_RANGE; z <= MAP_RANGE; z += 64) {
      const p = worldToSvg(roadCenterXAtZ(z), z);
      pts.push(`${z === -MAP_RANGE ? 'M' : 'L'}${p.sx.toFixed(1)},${p.sy.toFixed(1)}`);
    }
    return pts.join(' ');
  }, []);

  if (!open) return null;

  const playerSvg = worldToSvg(playerX, playerZ);
  const pickedSvg = worldToSvg(picked.x, picked.z);
  const castleSvg = worldToSvg(0, -240);
  const crossLeft = worldToSvg(-1050, 18);
  const crossRight = worldToSvg(1050, 18);

  const handleMapClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const sx = ((e.clientX - rect.left) / rect.width) * SVG_SIZE;
    const sy = ((e.clientY - rect.top) / rect.height) * SVG_SIZE;
    const w = svgToWorld(sx, sy);
    setPicked({ x: w.x, z: w.z });
  };

  const handleConfirm = () => {
    onSelectSpot(picked.x, picked.z, picked.label);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3">
      <div className="comic-panel w-full max-w-[400px] p-4">
        <div className="flex items-center justify-between border-b-2 border-[#141923] pb-2">
          <div className="flex items-center gap-2">
            <MapPin className="h-4 w-4 text-[#0284c7]" />
            <h2 className="font-display text-base font-extrabold text-[#141923]">
              Teleport joyini tanlang
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="comic-btn bg-[#f8f6f0] p-1 text-[#141923] cursor-pointer"
            aria-label="Yopish"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-2 text-[11px] font-semibold text-[#475569]">
          Xaritadan istalgan joyni bosing — ko&apos;k belgi tushadi. Keyin teleport tugmasini bosing.
        </p>

        {/* Interactive Valley Map */}
        <div className="mt-2.5 overflow-hidden border-2 border-[#141923] bg-[#7bb44a]">
          <svg
            viewBox={`0 0 ${SVG_SIZE} ${SVG_SIZE}`}
            onClick={handleMapClick}
            onDoubleClick={(e) => {
              handleMapClick(e);
              const rect = e.currentTarget.getBoundingClientRect();
              const sx = ((e.clientX - rect.left) / rect.width) * SVG_SIZE;
              const sy = ((e.clientY - rect.top) / rect.height) * SVG_SIZE;
              const w = svgToWorld(sx, sy);
              onSelectSpot(w.x, w.z);
              onClose();
            }}
            className="block h-auto w-full cursor-crosshair select-none"
          >
            {/* Outer mountains ring */}
            <rect x="0" y="0" width={SVG_SIZE} height={SVG_SIZE} fill="#6ea544" />
            <circle cx={SVG_SIZE / 2} cy={SVG_SIZE / 2} r={SVG_SIZE * 0.44} fill="#7ebb50" />

            {/* Cross & main roads */}
            <line
              x1={crossLeft.sx}
              y1={crossLeft.sy}
              x2={crossRight.sx}
              y2={crossRight.sy}
              stroke="#c8aa74"
              strokeWidth="12"
              strokeLinecap="round"
            />
            <path
              d={roadPath}
              fill="none"
              stroke="#c8aa74"
              strokeWidth="15"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* Courtyard plaza */}
            <circle cx={worldToSvg(0, -50).sx} cy={worldToSvg(0, -50).sy} r="22" fill="#d8c8a2" stroke="#9a8052" strokeWidth="1.8" />

            {/* Monumental Castle */}
            <rect
              x={castleSvg.sx - 14}
              y={castleSvg.sy - 14}
              width="28"
              height="28"
              fill="#2b3d59"
              stroke="#141923"
              strokeWidth="2"
            />
            <text
              x={castleSvg.sx}
              y={castleSvg.sy - 18}
              textAnchor="middle"
              fontSize="10"
              fontWeight="bold"
              fill="#141923"
            >
              Qal&apos;a
            </text>

            {/* Landmark Pins */}
            {landmarks.map((lm) => {
              const p = worldToSvg(lm.x, lm.z);
              const isSelected = picked.x === lm.x && picked.z === lm.z;
              return (
                <g
                  key={lm.id}
                  onClick={(e) => {
                    e.stopPropagation();
                    setPicked({ x: lm.x, z: lm.z, label: lm.nameUz });
                  }}
                  className="cursor-pointer"
                >
                  <circle
                    cx={p.sx}
                    cy={p.sy}
                    r={isSelected ? 7 : 5}
                    fill={isSelected ? '#0284c7' : '#f8f6f0'}
                    stroke="#141923"
                    strokeWidth="2"
                  />
                  <text
                    x={p.sx}
                    y={p.sy + 14}
                    textAnchor="middle"
                    fontSize="9"
                    fontWeight="bold"
                    fill="#141923"
                  >
                    {lm.nameUz}
                  </text>
                </g>
              );
            })}

            {/* Current Player Position Arrow */}
            <g
              transform={`translate(${playerSvg.sx}, ${playerSvg.sy}) rotate(${(playerYaw * 180) / Math.PI})`}
            >
              <polygon points="0,-9 6,7 0,3 -6,7" fill="#dc2626" stroke="#ffffff" strokeWidth="1.5" />
            </g>

            {/* Selected Teleport Destination Marker */}
            <g transform={`translate(${pickedSvg.sx}, ${pickedSvg.sy})`}>
              <circle r="11" fill="none" stroke="#38bdf8" strokeWidth="2.5" strokeDasharray="4 2" />
              <circle r="4.5" fill="#0284c7" stroke="#ffffff" strokeWidth="1.5" />
            </g>
          </svg>
        </div>

        {/* Selected coords + quick landmarks */}
        <div className="mt-2.5 flex items-center justify-between text-xs font-bold text-[#141923]">
          <span className="truncate">
            Tanlangan: {picked.label ?? 'Nuqta'}
          </span>
          <span className="font-mono-num text-[11px] text-[#334155]">
            X:{picked.x} · Z:{picked.z}
          </span>
        </div>

        <div className="mt-2 flex flex-wrap gap-1.5">
          {landmarks.map((lm) => (
            <button
              key={lm.id}
              type="button"
              onClick={() => setPicked({ x: lm.x, z: lm.z, label: lm.nameUz })}
              className={`border border-[#141923] px-2 py-0.5 text-[11px] font-bold cursor-pointer ${
                picked.x === lm.x && picked.z === lm.z
                  ? 'bg-[#0284c7] text-white'
                  : 'bg-[#fdfbf6] text-[#141923] hover:bg-[#e0f2fe]'
              }`}
            >
              {lm.nameUz}
            </button>
          ))}
        </div>

        {/* Actions */}
        <div className="mt-3 flex gap-2">
          <button
            type="button"
            onClick={handleConfirm}
            className="comic-btn flex flex-1 items-center justify-center gap-1.5 bg-[#0284c7] px-3 py-2 text-xs font-extrabold text-white cursor-pointer"
          >
            <Zap className="h-3.5 w-3.5" />
            <span>Shu joyga teleport</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onEnableAimMode();
              onClose();
            }}
            className={`comic-btn flex items-center justify-center gap-1 px-3 py-2 text-xs font-bold cursor-pointer ${
              teleportMode
                ? 'bg-[#141923] text-white'
                : 'bg-[#f8f6f0] text-[#141923]'
            }`}
            title="3D maydonda nishon bilan joy tanlash"
          >
            <Crosshair className="h-3.5 w-3.5" />
            <span>3D nishon</span>
          </button>
        </div>
      </div>
    </div>
  );
}
