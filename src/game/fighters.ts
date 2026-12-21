import { SpellId } from './types';

export type HairStyle = 'spiky' | 'long' | 'ponytail' | 'slick' | 'bob';
export type EyeShape = 'sharp' | 'round' | 'calm' | 'fierce';
export type JawShape = 'narrow' | 'balanced' | 'wide';
export type BrowStyle = 'normal' | 'angry' | 'arched' | 'thick';
export type NoseSize = 'small' | 'medium' | 'strong';
export type MouthStyle = 'smirk' | 'smile' | 'serious' | 'battle';
export type ScarStyle = 'none' | 'eye_scar' | 'cheek_cross' | 'forehead';
export type BeardStyle = 'none' | 'stubble' | 'goatee' | 'full';

export interface CharacterAppearance {
  skinTone: string;
  hairStyle: HairStyle;
  hairColor: string;
  eyeShape: EyeShape;
  eyeColor: string;
  jawShape: JawShape;
  browStyle: BrowStyle;
  noseSize: NoseSize;
  mouthStyle: MouthStyle;
  scarStyle: ScarStyle;
  beardStyle: BeardStyle;
}

export const SKIN_TONES = [
  { value: '#fde2c8', label: 'Och' },
  { value: '#f4c9a8', label: 'Issiq' },
  { value: '#e0aa80', label: 'Bug‘doy' },
  { value: '#be845b', label: 'Qoramtir' },
  { value: '#7c4d33', label: 'To‘q' },
];

export const HAIR_STYLES: Array<{ id: HairStyle; label: string }> = [
  { id: 'spiky', label: 'Tikanak' },
  { id: 'long', label: 'Uzun' },
  { id: 'ponytail', label: 'Otquyruq' },
  { id: 'slick', label: 'Silliq' },
  { id: 'bob', label: 'Qisqa bob' },
];

export const HAIR_COLORS = [
  { value: '#1a1c24', label: 'Qora' },
  { value: '#e2e8f0', label: 'Kumush' },
  { value: '#f5b82e', label: 'Oltin' },
  { value: '#dc2626', label: 'Qizil' },
  { value: '#2563eb', label: 'Ko‘k' },
  { value: '#7c3aed', label: 'Binafsha' },
];

export const EYE_SHAPES: Array<{ id: EyeShape; label: string }> = [
  { id: 'sharp', label: 'O‘tkir' },
  { id: 'round', label: 'Katta' },
  { id: 'calm', label: 'Sokin' },
  { id: 'fierce', label: 'Yovuz' },
];

export const EYE_COLORS = [
  { value: '#1e293b', label: 'Qora' },
  { value: '#2563eb', label: 'Ko‘k' },
  { value: '#dc2626', label: 'Qizil' },
  { value: '#d97706', label: 'Oltin' },
  { value: '#16a34a', label: 'Yashil' },
  { value: '#7c3aed', label: 'Binafsha' },
];

export const JAW_SHAPES: Array<{ id: JawShape; label: string }> = [
  { id: 'narrow', label: 'Ingichka' },
  { id: 'balanced', label: 'O‘rtacha' },
  { id: 'wide', label: 'Keng' },
];

export const BROW_STYLES: Array<{ id: BrowStyle; label: string }> = [
  { id: 'normal', label: 'Oddiy' },
  { id: 'angry', label: 'Jangovar' },
  { id: 'arched', label: 'Yoy' },
  { id: 'thick', label: 'Qalin' },
];

export const NOSE_SIZES: Array<{ id: NoseSize; label: string }> = [
  { id: 'small', label: 'Kichik' },
  { id: 'medium', label: 'O‘rtacha' },
  { id: 'strong', label: 'Qirrali' },
];

export const MOUTH_STYLES: Array<{ id: MouthStyle; label: string }> = [
  { id: 'smirk', label: 'G‘ururli' },
  { id: 'smile', label: 'Tabassum' },
  { id: 'serious', label: 'Jiddiy' },
  { id: 'battle', label: 'Qichqiriq' },
];

export const SCAR_STYLES: Array<{ id: ScarStyle; label: string }> = [
  { id: 'none', label: 'Yo‘q' },
  { id: 'eye_scar', label: 'Ko‘z chandig‘i' },
  { id: 'cheek_cross', label: 'Yanoq X' },
  { id: 'forehead', label: 'Peshona belgisi' },
];

export const BEARD_STYLES: Array<{ id: BeardStyle; label: string }> = [
  { id: 'none', label: 'Yo‘q' },
  { id: 'stubble', label: 'Yengil' },
  { id: 'goatee', label: 'Echkisimon' },
  { id: 'full', label: 'To‘liq' },
];

export interface FighterDefinition {
  id: string;
  nameUz: string;
  titleUz: string;
  color: string;
  accentColor: string;
  outfitColor: string;
  maxHp: number;
  attackDmg: number;
  speed: number;
  ultimateSpell: SpellId;
  signatureSkillUz: string;
  defaultAppearance: CharacterAppearance;
}

export const FIGHTERS: FighterDefinition[] = [
  {
    id: 'solar_knight',
    nameUz: 'Quyosh Ritsari',
    titleUz: 'Oltin nur ustasi',
    color: '#ffae2b',
    accentColor: '#fff2a6',
    outfitColor: '#263252',
    maxHp: 1200,
    attackDmg: 120,
    speed: 1.0,
    ultimateSpell: 'solar_pillar',
    signatureSkillUz: 'Quyosh ustuni',
    defaultAppearance: {
      skinTone: '#f4c9a8',
      hairStyle: 'spiky',
      hairColor: '#f5b82e',
      eyeShape: 'sharp',
      eyeColor: '#2563eb',
      jawShape: 'balanced',
      browStyle: 'angry',
      noseSize: 'medium',
      mouthStyle: 'smirk',
      scarStyle: 'none',
      beardStyle: 'none',
    },
  },
  {
    id: 'void_master',
    nameUz: 'Binafsha Ustasi',
    titleUz: 'Bo‘shliq sehrgari',
    color: '#9c40ff',
    accentColor: '#4cc9f0',
    outfitColor: '#1f2436',
    maxHp: 1050,
    attackDmg: 145,
    speed: 1.12,
    ultimateSpell: 'hollow_purple',
    signatureSkillUz: 'Bo‘sh binafsha',
    defaultAppearance: {
      skinTone: '#fde2c8',
      hairStyle: 'slick',
      hairColor: '#e2e8f0',
      eyeShape: 'calm',
      eyeColor: '#7c3aed',
      jawShape: 'narrow',
      browStyle: 'arched',
      noseSize: 'small',
      mouthStyle: 'smirk',
      scarStyle: 'none',
      beardStyle: 'none',
    },
  },
  {
    id: 'crimson_blade',
    nameUz: 'Qizil Kesuvchi',
    titleUz: 'Jin qilichbozi',
    color: '#ff2b4a',
    accentColor: '#ff9eb0',
    outfitColor: '#3b1520',
    maxHp: 1100,
    attackDmg: 138,
    speed: 1.18,
    ultimateSpell: 'crimson_slash',
    signatureSkillUz: 'Qizil kesim',
    defaultAppearance: {
      skinTone: '#f4c9a8',
      hairStyle: 'long',
      hairColor: '#1a1c24',
      eyeShape: 'fierce',
      eyeColor: '#dc2626',
      jawShape: 'narrow',
      browStyle: 'angry',
      noseSize: 'medium',
      mouthStyle: 'battle',
      scarStyle: 'eye_scar',
      beardStyle: 'none',
    },
  },
  {
    id: 'flame_archer',
    nameUz: 'Olov Kamonchisi',
    titleUz: 'Vulkan mergani',
    color: '#ff6d1f',
    accentColor: '#ffd166',
    outfitColor: '#422014',
    maxHp: 1080,
    attackDmg: 135,
    speed: 1.08,
    ultimateSpell: 'flame_arrow',
    signatureSkillUz: 'Olov o‘qi',
    defaultAppearance: {
      skinTone: '#e0aa80',
      hairStyle: 'spiky',
      hairColor: '#dc2626',
      eyeShape: 'fierce',
      eyeColor: '#d97706',
      jawShape: 'wide',
      browStyle: 'thick',
      noseSize: 'strong',
      mouthStyle: 'serious',
      scarStyle: 'cheek_cross',
      beardStyle: 'stubble',
    },
  },
  {
    id: 'storm_shinobi',
    nameUz: 'Chaqmoq Ninjasi',
    titleUz: 'Tezkor jangchi',
    color: '#2dd4ff',
    accentColor: '#e0f2fe',
    outfitColor: '#162c44',
    maxHp: 1000,
    attackDmg: 128,
    speed: 1.32,
    ultimateSpell: 'lightning_blade',
    signatureSkillUz: 'Chaqmoq tig‘i',
    defaultAppearance: {
      skinTone: '#e0aa80',
      hairStyle: 'ponytail',
      hairColor: '#1a1c24',
      eyeShape: 'sharp',
      eyeColor: '#2563eb',
      jawShape: 'balanced',
      browStyle: 'normal',
      noseSize: 'small',
      mouthStyle: 'serious',
      scarStyle: 'forehead',
      beardStyle: 'none',
    },
  },
  {
    id: 'frost_dragon',
    nameUz: 'Muz Ajdahosi',
    titleUz: 'Qish hukmdori',
    color: '#38bdf8',
    accentColor: '#ffffff',
    outfitColor: '#1a365d',
    maxHp: 1250,
    attackDmg: 118,
    speed: 1.02,
    ultimateSpell: 'ice_dragon',
    signatureSkillUz: 'Muz nafasi',
    defaultAppearance: {
      skinTone: '#fde2c8',
      hairStyle: 'bob',
      hairColor: '#2563eb',
      eyeShape: 'round',
      eyeColor: '#16a34a',
      jawShape: 'narrow',
      browStyle: 'arched',
      noseSize: 'small',
      mouthStyle: 'smile',
      scarStyle: 'none',
      beardStyle: 'none',
    },
  },
];

export const FIGHTER_MAP: Record<string, FighterDefinition> = Object.fromEntries(
  FIGHTERS.map((f) => [f.id, f]),
);

const HEX_RE = /^#[0-9a-fA-F]{6}$/;

export function sanitizeAppearance(
  raw: unknown,
  fallbackFighterId?: string,
): CharacterAppearance {
  const base = (fallbackFighterId && FIGHTER_MAP[fallbackFighterId]
    ? FIGHTER_MAP[fallbackFighterId]
    : FIGHTERS[0]
  ).defaultAppearance;
  if (!raw || typeof raw !== 'object') return { ...base };
  const o = raw as Partial<CharacterAppearance>;
  const pick = <T extends string>(val: unknown, list: Array<{ id: T }>, fb: T): T =>
    typeof val === 'string' && list.some((i) => i.id === val) ? (val as T) : fb;
  const pickHex = (val: unknown, fb: string) =>
    typeof val === 'string' && HEX_RE.test(val) ? val : fb;

  return {
    skinTone: pickHex(o.skinTone, base.skinTone),
    hairStyle: pick(o.hairStyle, HAIR_STYLES, base.hairStyle),
    hairColor: pickHex(o.hairColor, base.hairColor),
    eyeShape: pick(o.eyeShape, EYE_SHAPES, base.eyeShape),
    eyeColor: pickHex(o.eyeColor, base.eyeColor),
    jawShape: pick(o.jawShape, JAW_SHAPES, base.jawShape),
    browStyle: pick(o.browStyle, BROW_STYLES, base.browStyle),
    noseSize: pick(o.noseSize, NOSE_SIZES, base.noseSize),
    mouthStyle: pick(o.mouthStyle, MOUTH_STYLES, base.mouthStyle),
    scarStyle: pick(o.scarStyle, SCAR_STYLES, base.scarStyle),
    beardStyle: pick(o.beardStyle, BEARD_STYLES, base.beardStyle),
  };
}
