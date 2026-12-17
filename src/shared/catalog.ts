import type { GameLaunchMode } from './types';

export type GameCatalogCategory = 'br-idle' | 'global-mmo' | 'web3';

export interface GameCatalogEntry {
  id: string;
  name: string;
  url: string;
  accentColor: string;
  category: GameCatalogCategory;
  description: string;
  tags: string[];
  launchMode?: GameLaunchMode;
  keepBackgroundFps?: boolean;
}

/**
 * Curated 1-click catalog of popular browser idle games across BR Idle, Global MMO,
 * and Web3/Wallet ecosystems so users can add only what they play without cluttering
 * the default tab bar.
 */
export const GAME_CATALOG: readonly GameCatalogEntry[] = [
  // Global Idle MMOs
  {
    id: 'milkywayidle',
    name: 'Milky Way Idle',
    url: 'https://www.milkywayidle.com/?ref=684226',
    accentColor: '#38bdf8',
    category: 'global-mmo',
    description: 'Idle MMO estilo RuneScape com economia aberta, profissões e combate em grupo.',
    tags: ['MMO', 'Mercado', 'Leve'],
  },
  {
    id: 'idlemmo',
    name: 'IdleMMO',
    url: 'https://web.idle-mmo.com/?source=referral&code=IMMO813976',
    accentColor: '#818cf8',
    category: 'global-mmo',
    description: 'RPG idle multiplayer com guildas, world bosses, dungeons e mercado de jogadores.',
    tags: ['MMO', 'Guildas', 'Bosses'],
  },
  {
    id: 'melvoridle',
    name: 'Melvor Idle',
    url: 'https://melvoridle.com/',
    accentColor: '#14b8a6',
    category: 'global-mmo',
    description: 'Idle RPG profundo inspirado em RuneScape (Jagex) com dezenas de skills e dungeons.',
    tags: ['RPG', 'Skills', 'Clássico'],
  },
  {
    id: 'idleon',
    name: 'Legends of IdleOn',
    url: 'https://www.legendsofidleon.com/ytGl5oc/',
    accentColor: '#f59e0b',
    category: 'global-mmo',
    description: 'MMO idle em pixel art onde toda sua família de personagens farma em paralelo.',
    tags: ['MMO', 'Pixel Art', 'Multi-char'],
  },
  {
    id: 'simplemmo',
    name: 'SimpleMMO',
    url: 'https://web.simple-mmo.com/',
    accentColor: '#60a5fa',
    category: 'global-mmo',
    description: 'MMORPG de texto leve com exploração, guildas, PvP e comércio.',
    tags: ['Text MMO', 'Ultra leve'],
  },
  {
    id: 'torncity',
    name: 'Torn City',
    url: 'https://www.torn.com/4673650',
    accentColor: '#94a3b8',
    category: 'global-mmo',
    description: 'Clássico MMORPG de navegador de estratégia, facções, empresas e economia.',
    tags: ['Clássico', 'Economia', 'Leve'],
  },

  // Web3 / Wallet (Ronin / Polygon)
  {
    id: 'pixels',
    name: 'Pixels',
    url: 'https://play.pixels.xyz/',
    accentColor: '#a855f7',
    category: 'web3',
    description: 'MMO social de fazenda e crafting na rede Ronin com economia aberta.',
    tags: ['Web3', 'Ronin', 'Chrome/Edge'],
    launchMode: 'external',
  },
  {
    id: 'sunflowerland',
    name: 'Sunflower Land',
    url: 'https://sunflower-land.com/play/?ref=2227165626335136',
    accentColor: '#84cc16',
    category: 'web3',
    description: 'Simulador de fazenda e crafting Web3 na Polygon com comércio entre jogadores.',
    tags: ['Web3', 'Polygon', 'Chrome/Edge'],
    launchMode: 'external',
  },
  {
    id: 'farmricochet',
    name: 'Farm Ricochet',
    url: 'https://farmricochet.com/play?ref=muinos',
    accentColor: '#10b981',
    category: 'web3',
    description: 'Idle estratégico com ricochete de projéteis, clãs e integração Ronin.',
    tags: ['Web3', 'Ronin', 'Lives'],
    launchMode: 'external',
    keepBackgroundFps: true,
  },

  // BR Idle ecosystem
  {
    id: 'huntera',
    name: 'Huntera',
    url: 'https://huntera.com.br/?r=Muinos',
    accentColor: '#eab308',
    category: 'br-idle',
    description: 'MMORPG idle estilo Tibia com hunts, bestiário, preys e Modo Economia real (⚡ Eco).',
    tags: ['⚡ Eco Mode', 'Alertas Discord', 'Tibia-like'],
  },
  {
    id: 'pokemoonidle',
    name: 'PokeMoon Idle',
    url: 'https://idlepokemoon.com.br/',
    accentColor: '#c084fc',
    category: 'br-idle',
    description: 'Pokémon idle brasileiro de navegador com progressão contínua e mercado.',
    tags: ['BR', 'Pokémon', 'Idle'],
  },
  {
    id: 'elementalidle',
    name: 'Elemental Idle',
    url: 'https://elementalidle.com/?convite=ELEM-FG63B',
    accentColor: '#06b6d4',
    category: 'br-idle',
    description:
      'RPG idle elemental de navegador com progressão passiva e combate. Em pré-registro: ainda não abriu.',
    tags: ['Pré-registro', 'RPG', 'Idle'],
  },
  {
    id: 'pokeidle',
    name: 'PokeIdle',
    url: 'https://pokeidle.io/?ref=NYXRQ2F',
    accentColor: '#ef4444',
    category: 'br-idle',
    description: 'Pokémon idle estilo Poketibia com rotas, shinies, mercado e bônus de lives parceiras.',
    tags: ['BR', 'Lives', 'Multi-conta'],
  },
  {
    id: 'uoidle',
    name: 'UOIdle',
    url: 'https://uoidle.com/?r=maerm',
    accentColor: '#f59e0b',
    category: 'br-idle',
    description: 'Ultima Online em formato idle com classes, skills, dungeons e boss global.',
    tags: ['BR', 'Lives', 'MMO'],
  },
  {
    id: 'pokeaway',
    name: 'Poke Away',
    url: 'https://pokeaway.online/game?ref=3MXdloCto08nR5ND',
    accentColor: '#14b8a6',
    category: 'br-idle',
    description: 'Pokémon idle cooperativo em party de até 4 treinadores com bônus de lives.',
    tags: ['BR', 'Lives', 'Party 4×'],
  },
  {
    id: 'misterfc',
    name: 'MisterFC',
    url: 'https://misterfc.io/?ref=MFC2K',
    accentColor: '#22c55e',
    category: 'br-idle',
    description: 'Manager de futebol idle brasileiro com ligas, mercado e lives parceiras.',
    tags: ['BR', 'Futebol', 'Lives'],
  },
  {
    id: 'mineidle',
    name: 'MineIdle',
    url: 'https://mineidle.com.br/?ref=muinos',
    accentColor: '#f97316',
    category: 'br-idle',
    description: 'RPG idle brasileiro com mineração, arena PvP, mercado e lives parceiras.',
    tags: ['BR', 'RPG', 'Lives'],
  },
  {
    id: 'valoridle',
    name: 'ValorIdle',
    url: 'https://valoridle.com.br/?ref=YX7FNM9',
    accentColor: '#f43f5e',
    category: 'br-idle',
    description: 'RPG idle brasileiro de navegador com progressão contínua.',
    tags: ['BR', 'RPG', 'Idle'],
  },
  {
    id: 'pokeafk',
    name: 'PokeAFK',
    url: 'https://pokeafk.io/r/fdd542672b',
    accentColor: '#3b82f6',
    category: 'br-idle',
    description: 'MMO idle estilo Pokémon GBA com caçadas automáticas e capturas.',
    tags: ['BR', 'Pokémon', 'Multi-conta'],
  },
  {
    id: 'pokehunt',
    name: 'PokeHunt',
    url: 'https://pokehunt.com.br/?r=Muinos',
    accentColor: '#a855f7',
    category: 'br-idle',
    description: 'Pokémon idle de navegador com caçadas e coleção.',
    tags: ['BR', 'Pokémon', 'Idle'],
  },
];
