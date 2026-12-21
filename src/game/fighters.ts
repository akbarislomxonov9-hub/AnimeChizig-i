import { SpellId } from './types';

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
  },
];

export const FIGHTER_MAP: Record<string, FighterDefinition> = Object.fromEntries(
  FIGHTERS.map((f) => [f.id, f]),
);
