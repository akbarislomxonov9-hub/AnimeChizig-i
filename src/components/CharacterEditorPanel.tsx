import {
  BEARD_STYLES,
  BROW_STYLES,
  CharacterAppearance,
  EYE_COLORS,
  EYE_SHAPES,
  FighterDefinition,
  HAIR_COLORS,
  HAIR_STYLES,
  JAW_SHAPES,
  MOUTH_STYLES,
  NOSE_SIZES,
  SCAR_STYLES,
  SKIN_TONES,
} from '../game/fighters';
import { CharacterFacePreview } from './CharacterFacePreview';

interface CharacterEditorPanelProps {
  fighter: FighterDefinition;
  appearance: CharacterAppearance;
  onChange: (next: CharacterAppearance) => void;
}

export function CharacterEditorPanel({
  fighter,
  appearance,
  onChange,
}: CharacterEditorPanelProps) {
  const update = <K extends keyof CharacterAppearance>(key: K, val: CharacterAppearance[K]) => {
    onChange({ ...appearance, [key]: val });
  };

  return (
    <div className="mt-2.5 grid grid-cols-1 gap-2.5 border-2 border-[#141923] bg-[#f8f6f0] p-2.5 sm:grid-cols-[152px_1fr]">
      {/* Live 3D Face Preview */}
      <div className="flex flex-col items-center gap-1">
        <CharacterFacePreview
          fighter={fighter}
          appearance={appearance}
          className="h-[168px] w-full max-w-[180px]"
        />
        <span className="text-[10px] font-bold text-[#475569]">
          3D yuz · aylantiring
        </span>
      </div>

      {/* Face & Hair Controls */}
      <div className="flex max-h-[192px] flex-col gap-2 overflow-y-auto pr-1 text-[10px]">
        {/* Skin Tone */}
        <div>
          <span className="font-extrabold text-[#141923]">Teri rangi:</span>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {SKIN_TONES.map((t) => (
              <button
                key={t.value}
                type="button"
                onClick={() => update('skinTone', t.value)}
                className={`h-5 w-5 border-2 cursor-pointer ${
                  appearance.skinTone === t.value
                    ? 'scale-110 border-[#141923]'
                    : 'border-[#141923]/30'
                }`}
                style={{ backgroundColor: t.value }}
                title={t.label}
              />
            ))}
          </div>
        </div>

        {/* Hair Style & Color */}
        <div>
          <span className="font-extrabold text-[#141923]">Soch turi:</span>
          <div className="mt-1 flex flex-wrap gap-1">
            {HAIR_STYLES.map((h) => (
              <button
                key={h.id}
                type="button"
                onClick={() => update('hairStyle', h.id)}
                className={`border px-1.5 py-0.5 font-bold cursor-pointer ${
                  appearance.hairStyle === h.id
                    ? 'border-[#141923] bg-[#141923] text-white'
                    : 'border-[#141923]/30 bg-white text-[#141923]'
                }`}
              >
                {h.label}
              </button>
            ))}
          </div>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {HAIR_COLORS.map((c) => (
              <button
                key={c.value}
                type="button"
                onClick={() => update('hairColor', c.value)}
                className={`h-4 w-4 border-2 cursor-pointer ${
                  appearance.hairColor === c.value
                    ? 'scale-110 border-[#141923]'
                    : 'border-[#141923]/30'
                }`}
                style={{ backgroundColor: c.value }}
                title={c.label}
              />
            ))}
          </div>
        </div>

        {/* Eye Shape & Color */}
        <div>
          <span className="font-extrabold text-[#141923]">Ko‘z shakli va rangi:</span>
          <div className="mt-1 flex flex-wrap gap-1">
            {EYE_SHAPES.map((e) => (
              <button
                key={e.id}
                type="button"
                onClick={() => update('eyeShape', e.id)}
                className={`border px-1.5 py-0.5 font-bold cursor-pointer ${
                  appearance.eyeShape === e.id
                    ? 'border-[#141923] bg-[#141923] text-white'
                    : 'border-[#141923]/30 bg-white text-[#141923]'
                }`}
              >
                {e.label}
              </button>
            ))}
          </div>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {EYE_COLORS.map((c) => (
              <button
                key={c.value}
                type="button"
                onClick={() => update('eyeColor', c.value)}
                className={`h-4 w-4 border-2 cursor-pointer ${
                  appearance.eyeColor === c.value
                    ? 'scale-110 border-[#141923]'
                    : 'border-[#141923]/30'
                }`}
                style={{ backgroundColor: c.value }}
                title={c.label}
              />
            ))}
          </div>
        </div>

        {/* Jaw Shape */}
        <div>
          <span className="font-extrabold text-[#141923]">Jag‘ tuzilishi:</span>
          <div className="mt-1 flex flex-wrap gap-1">
            {JAW_SHAPES.map((j) => (
              <button
                key={j.id}
                type="button"
                onClick={() => update('jawShape', j.id)}
                className={`border px-1.5 py-0.5 font-bold cursor-pointer ${
                  appearance.jawShape === j.id
                    ? 'border-[#141923] bg-[#141923] text-white'
                    : 'border-[#141923]/30 bg-white text-[#141923]'
                }`}
              >
                {j.label}
              </button>
            ))}
          </div>
        </div>

        {/* Eyebrows & Nose */}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div>
            <span className="font-extrabold text-[#141923]">Qosh:</span>
            <div className="mt-1 flex flex-wrap gap-1">
              {BROW_STYLES.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => update('browStyle', b.id)}
                  className={`border px-1.5 py-0.5 font-bold cursor-pointer ${
                    appearance.browStyle === b.id
                      ? 'border-[#141923] bg-[#141923] text-white'
                      : 'border-[#141923]/30 bg-white text-[#141923]'
                  }`}
                >
                  {b.label}
                </button>
              ))}
            </div>
          </div>
          <div>
            <span className="font-extrabold text-[#141923]">Burun:</span>
            <div className="mt-1 flex flex-wrap gap-1">
              {NOSE_SIZES.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => update('noseSize', n.id)}
                  className={`border px-1.5 py-0.5 font-bold cursor-pointer ${
                    appearance.noseSize === n.id
                      ? 'border-[#141923] bg-[#141923] text-white'
                      : 'border-[#141923]/30 bg-white text-[#141923]'
                  }`}
                >
                  {n.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Mouth */}
        <div>
          <span className="font-extrabold text-[#141923]">Og‘iz / ifoda:</span>
          <div className="mt-1 flex flex-wrap gap-1">
            {MOUTH_STYLES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => update('mouthStyle', m.id)}
                className={`border px-1.5 py-0.5 font-bold cursor-pointer ${
                  appearance.mouthStyle === m.id
                    ? 'border-[#141923] bg-[#141923] text-white'
                    : 'border-[#141923]/30 bg-white text-[#141923]'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        {/* Scars & Beard */}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div>
            <span className="font-extrabold text-[#141923]">Chandiq / belgi:</span>
            <div className="mt-1 flex flex-wrap gap-1">
              {SCAR_STYLES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => update('scarStyle', s.id)}
                  className={`border px-1.5 py-0.5 font-bold cursor-pointer ${
                    appearance.scarStyle === s.id
                      ? 'border-[#141923] bg-[#141923] text-white'
                      : 'border-[#141923]/30 bg-white text-[#141923]'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>
          <div>
            <span className="font-extrabold text-[#141923]">Soqol:</span>
            <div className="mt-1 flex flex-wrap gap-1">
              {BEARD_STYLES.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => update('beardStyle', b.id)}
                  className={`border px-1.5 py-0.5 font-bold cursor-pointer ${
                    appearance.beardStyle === b.id
                      ? 'border-[#141923] bg-[#141923] text-white'
                      : 'border-[#141923]/30 bg-white text-[#141923]'
                  }`}
                >
                  {b.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
