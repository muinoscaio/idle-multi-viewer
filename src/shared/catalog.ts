import type { GameConfig, GameLaunchMode, LayoutMode } from './types';

export type GameCatalogCategory = 'idle' | 'global-mmo' | 'web3';

export interface GameAccountRule {
  /** Accounts one person may run at once in the hub; null when we found no rule (not a permission). */
  limit: number | null;
  /** The game's rule in plain words. */
  note: string;
}

/** Ways a game itself pays out: Pix, stablecoins or its own token. */
export type RmtPayout = 'Pix' | 'USDT' | 'USDC' | 'FLOWER' | 'PIXEL';

/** When the account rules below were last read on each game's own terms. */
export const ACCOUNT_RULES_CHECKED_AT = '2026-12-31';

export interface GameCatalogEntry {
  id: string;
  name: string;
  url: string;
  accentColor: string;
  /** Every list the game belongs to. */
  categories: GameCatalogCategory[];
  description: string;
  tags: string[];
  accounts: GameAccountRule;
  /** Only for games that officially let players sell for real money; never for deals made outside the game. */
  rmt?: { payouts: RmtPayout[]; note?: string };
  launchMode?: GameLaunchMode;
  keepBackgroundFps?: boolean;
}

export interface GameCatalog {
  games: GameCatalogEntry[];
  accountRulesCheckedAt: string;
}

/**
 * Curated 1-click catalog of popular browser idle games across BR Idle, Global MMO,
 * and Web3/Wallet ecosystems so users can add only what they play without cluttering
 * the default tab bar.
 */
export const GAME_CATALOG: readonly GameCatalogEntry[] = [
  // Brazilian idle games
  {
    id: 'huntera',
    name: 'Huntera',
    url: 'https://huntera.com.br/?r=Muinos',
    accentColor: '#eab308',
    categories: ['idle'],
    description: 'MMORPG idle estilo Tibia com hunts, bestiário, preys e Modo Economia real (⚡ Eco).',
    tags: ['⚡ Eco Mode', 'Alertas Discord', 'Tibia-like'],
    rmt: { payouts: ['Pix', 'USDC'], note: 'Só contas premium podem vender.' },
    accounts: {
      limit: 4,
      note: 'Até 4 contas por pessoa. É proibido usar uma para alimentar outra.',
    },
  },
  {
    id: 'pokeidle',
    name: 'PokeIdle',
    url: 'https://pokeidle.io/?ref=NYXRQ2F',
    accentColor: '#ef4444',
    categories: ['idle'],
    description: 'Pokémon idle estilo Poketibia com rotas, shinies, mercado e bônus de lives parceiras.',
    tags: ['BR', 'Lives', 'Multi-conta'],
    rmt: { payouts: ['USDT'] },
    accounts: {
      limit: 4,
      note: 'Até 4 contas por pessoa. O limite também vale para a rede e para o aparelho.',
    },
  },
  {
    id: 'uoidle',
    name: 'UOIdle',
    url: 'https://uoidle.com/?r=maerm',
    accentColor: '#f59e0b',
    categories: ['idle'],
    description: 'Ultima Online em formato idle com classes, skills, dungeons e boss global.',
    tags: ['BR', 'Lives', 'MMO'],
    rmt: { payouts: ['Pix', 'USDC'] },
    accounts: {
      limit: 3,
      note: 'Até 3 contas por pessoa. O limite também vale para a casa e para a conexão de internet.',
    },
  },
  {
    id: 'misterfc',
    name: 'MisterFC',
    url: 'https://misterfc.io/?ref=MFC2K',
    accentColor: '#22c55e',
    categories: ['idle'],
    description: 'Manager de futebol idle brasileiro com ligas, mercado e lives parceiras.',
    tags: ['BR', 'Futebol', 'Lives'],
    accounts: {
      limit: 1,
      note: 'Cada pessoa só pode ter 1 conta principal.',
    },
  },
  {
    id: 'mineidle',
    name: 'MineIdle',
    url: 'https://mineidle.com.br/?ref=muinos',
    accentColor: '#f97316',
    categories: ['idle'],
    description: 'RPG idle brasileiro com mineração, arena PvP, mercado e lives parceiras.',
    tags: ['BR', 'RPG', 'Lives'],
    rmt: { payouts: ['Pix'] },
    accounts: {
      limit: 4,
      note: 'Até 4 contas por pessoa. Todas precisam ser vinculadas no Perfil do jogo.',
    },
  },
  {
    id: 'craftidle',
    name: 'CraftIdle',
    url: 'https://craftidle.io/i/SCUD5T',
    accentColor: '#facc15',
    categories: ['idle', 'web3'],
    description: 'RPG idle de blocos com mina, forja, chefes, castelos de guilda e mercado entre jogadores. Para maiores de 18 anos.',
    tags: ['BR', 'RPG', 'Guildas'],
    rmt: { payouts: ['USDT'] },
    accounts: {
      limit: 4,
      note: 'Até 4 contas por pessoa: a principal e 3 extras, todas vinculadas entre si no jogo.',
    },
  },
  {
    id: 'farmricochet',
    name: 'Farm Ricochet',
    url: 'https://farmricochet.com/play?ref=muinos',
    accentColor: '#10b981',
    categories: ['idle', 'web3'],
    description: 'Idle estratégico com ricochete de projéteis, clãs e integração Ronin.',
    tags: ['Web3', 'Ronin', 'Lives'],
    launchMode: 'external',
    keepBackgroundFps: true,
    rmt: { payouts: ['USDC'] },
    accounts: {
      limit: 1,
      note: 'Cada pessoa só pode ter 1 conta.',
    },
  },
  {
    id: 'pokeaway',
    name: 'Poke Away',
    url: 'https://pokeaway.online/game?ref=3MXdloCto08nR5ND',
    accentColor: '#14b8a6',
    categories: ['idle'],
    description: 'Pokémon idle cooperativo em party de até 4 treinadores com bônus de lives.',
    tags: ['BR', 'Lives', 'Party 4×'],
    accounts: {
      limit: 4,
      note: 'Até 4 contas por pessoa.',
    },
  },
  {
    id: 'pokeafk',
    name: 'PokeAFK',
    url: 'https://pokeafk.io/r/fdd542672b',
    accentColor: '#3b82f6',
    categories: ['idle'],
    description: 'MMO idle estilo Pokémon GBA com caçadas automáticas e capturas.',
    tags: ['BR', 'Pokémon', 'Lives'],
    rmt: { payouts: ['USDT'] },
    accounts: {
      limit: 4,
      note: 'Até 4 contas por pessoa e por rede ao mesmo tempo.',
    },
  },
  {
    id: 'pokehunt',
    name: 'PokeHunt',
    url: 'https://pokehunt.com.br/?r=Muinos',
    accentColor: '#a855f7',
    categories: ['idle'],
    description: 'Pokémon idle de navegador com caçadas e coleção.',
    tags: ['BR', 'Pokémon', 'Idle'],
    rmt: { payouts: ['Pix', 'USDC', 'USDT'] },
    accounts: {
      limit: 4,
      note: 'Até 4 contas por pessoa, que podem jogar ao mesmo tempo.',
    },
  },
  {
    id: 'pokemoonidle',
    name: 'PokeMoon Idle',
    url: 'https://idlepokemoon.com.br/login?ref=3SUWUMY',
    accentColor: '#c084fc',
    categories: ['idle'],
    description: 'Pokémon idle brasileiro de navegador com progressão contínua e mercado.',
    tags: ['BR', 'Pokémon', 'Idle'],
    accounts: {
      limit: 3,
      note: 'Pode ter várias contas, com até 3 conectadas ao mesmo tempo.',
    },
  },
  {
    id: 'multipoke',
    name: 'MultiPoke Idle',
    url: 'https://multipoke.io/?ref=snemexfr',
    accentColor: '#fb7185',
    categories: ['idle'],
    description:
      'Idle de Pokémon feito por fãs: cace com um trio de criaturas, dispute ginásios e negocie no mercado global. Em beta.',
    tags: ['BR', 'Pokémon', 'Mercado'],
    accounts: {
      limit: 4,
      note: 'Até 4 treinadores por jogador, todos na mesma conta.',
    },
  },
  {
    id: 'digitalfrontier',
    name: 'Digital Frontier Idle',
    url: 'https://play.digitalfrontieridle.com/?mode=signup&ref=33443627',
    accentColor: '#f59e0b',
    categories: ['idle'],
    description: 'Idle de Digimon feito por fãs, com mercado entre jogadores, guildas e World Bosses.',
    tags: ['BR', 'Digimon', 'Mercado'],
    rmt: { payouts: ['Pix'] },
    accounts: {
      limit: 1,
      note: 'Cada pessoa só pode ter 1 conta.',
    },
  },
  {
    id: 'narutoidle',
    name: 'Naruto Idle Online',
    url: 'https://narutoidleonline.com/?ref=muinos',
    accentColor: '#f97316',
    categories: ['idle'],
    description: 'Idle de Naruto feito por fãs: cace, sele ninjas, monte um time de 5 e negocie no mercado. Para maiores de 18 anos.',
    tags: ['BR', 'Naruto', 'Mercado'],
    accounts: {
      limit: null,
      note: 'Não encontramos uma regra sobre várias contas. Confirme no jogo antes de usar mais de uma.',
    },
  },
  {
    id: 'legendsidle',
    name: 'Legends Idle',
    url: 'https://legendsidle.lol/?ref=C8226151',
    accentColor: '#c8aa6e',
    categories: ['idle'],
    description: 'Idle de LoL feito por fã: seu campeão caça sozinho com o kit do jogo, até com a aba fechada. Está em alpha.',
    tags: ['BR', 'LoL', 'Alpha'],
    accounts: {
      limit: null,
      note: 'Não encontramos uma regra sobre várias contas. Confirme no jogo antes de usar mais de uma.',
    },
  },
  {
    id: 'valoridle',
    name: 'ValorIdle',
    url: 'https://valoridle.com.br/?ref=YX7FNM9',
    accentColor: '#f43f5e',
    categories: ['idle'],
    description: 'RPG idle brasileiro de navegador com progressão contínua.',
    tags: ['BR', 'RPG', 'Idle'],
    accounts: {
      limit: 4,
      note: 'Até 4 contas por pessoa.',
    },
  },
  {
    id: 'elementalidle',
    name: 'Elemental Idle',
    url: 'https://elementalidle.com/?convite=ELEM-FG63B',
    accentColor: '#06b6d4',
    categories: ['idle'],
    description:
      'RPG idle elemental de navegador com progressão passiva e combate. Em pré-registro: ainda não abriu.',
    tags: ['Pré-registro', 'RPG', 'Idle'],
    accounts: {
      limit: 3,
      note: 'Até 3 contas por pessoa: a principal e 2 alternativas.',
    },
  },
  {
    id: 'roclassicidle',
    name: 'RO Classic Idle',
    url: 'https://roclassicidle.com.br/?ref=BLTM22',
    accentColor: '#3b82f6',
    categories: ['idle'],
    description:
      'MMORPG idle de Ragnarok clássico no navegador com classes, cartas, MVPs, bazar e mercado entre jogadores.',
    tags: ['BR', 'Ragnarok', 'Mercado'],
    rmt: {
      payouts: ['USDT'],
      note: 'Marketplace oficial em RO Token com saque em USDT na Solana (18+, 2FA e KYC).',
    },
    accounts: {
      limit: 4,
      note: 'Até 4 contas por pessoa, aparelho e conexão de internet.',
    },
  },
  {
    id: 'levelingidle',
    name: 'Leveling Idle 2D',
    url: 'https://levelingidle2d.com.br/jogar?ref=WHV7JS',
    accentColor: '#8b5cf6',
    categories: ['idle'],
    description:
      'RPG idle brasileiro inspirado em Solo Leveling com classes, sombras, calabouços e mercado aberto.',
    tags: ['BR', 'RPG', 'Mercado'],
    accounts: {
      limit: null,
      note: 'Não encontramos uma regra sobre várias contas. Confirme no jogo antes de usar mais de uma.',
    },
  },
  {
    id: 'bloodidle',
    name: 'Blood Idle',
    url: 'https://bloodidle.com.br/?ref=HLG5F8',
    accentColor: '#dc2626',
    categories: ['idle'],
    description:
      'MMORPG idle brasileiro estilo Tibia com cavebot oficial no servidor, vocações, hunts instanciadas e bazar.',
    tags: ['BR', 'Tibia-like', 'Mercado'],
    accounts: {
      limit: null,
      note: 'Não encontramos uma regra sobre várias contas. Confirme no jogo antes de usar mais de uma.',
    },
  },
  {
    id: 'sigmaproject',
    name: 'Sigma Project',
    url: 'https://poke.sigmaproject.online/?ref=PSPI-DB2L8J',
    accentColor: '#0ea5e9',
    categories: ['idle'],
    description:
      'Pokémon idle brasileiro de navegador com caçadas automáticas, shinies, chefes e mercado entre jogadores. Para maiores de 18 anos.',
    tags: ['BR', 'Pokémon', 'Mercado'],
    accounts: {
      limit: 2,
      note: 'Até 2 contas por pessoa, que podem trocar entre si.',
    },
  },
  {
    id: 'arrakiss',
    name: 'Arrakiss',
    url: 'https://arrakiss.com/c/muinos',
    accentColor: '#d97706',
    categories: ['idle'],
    description:
      'Idle brasileiro de deserto e profecia em pixel art com caçadas automáticas, criptas em grupo, Arena e mercado. Para maiores de 18 anos.',
    tags: ['BR', 'Pixel Art', 'Mercado'],
    accounts: {
      limit: 1,
      note: 'Cada pessoa só pode ter 1 conta.',
    },
  },
  {
    id: 'factoridle',
    name: 'Factoridle',
    url: 'https://factoridle.com/?ref=multiidleviewer',
    accentColor: '#f59e0b',
    categories: ['idle'],
    description:
      'Jogo idle brasileiro de automação de fábricas no navegador com esteiras, pesquisa, co-op e progresso offline. Para maiores de 18 anos.',
    tags: ['BR', 'Automação', 'Mercado'],
    accounts: {
      limit: 1,
      note: 'Cada pessoa só pode ter 1 conta.',
    },
  },

  // Idle games from abroad
  {
    id: 'milkywayidle',
    name: 'Milky Way Idle',
    url: 'https://www.milkywayidle.com/?ref=684226',
    accentColor: '#38bdf8',
    categories: ['idle', 'global-mmo'],
    description: 'Idle MMO estilo RuneScape com economia aberta, profissões e combate em grupo.',
    tags: ['MMO', 'Mercado', 'Leve'],
    accounts: {
      limit: 1,
      note: 'Cada pessoa só pode ter 1 conta.',
    },
  },
  {
    id: 'idlemmo',
    name: 'IdleMMO',
    url: 'https://web.idle-mmo.com/?source=referral&code=IMMO813976',
    accentColor: '#818cf8',
    categories: ['idle', 'global-mmo'],
    description: 'RPG idle multiplayer com guildas, world bosses, dungeons e mercado de jogadores.',
    tags: ['MMO', 'Guildas', 'Bosses'],
    accounts: {
      limit: 1,
      note: 'Cada pessoa só pode ter 1 conta. Criar outra leva à suspensão.',
    },
  },
  {
    id: 'melvoridle',
    name: 'Melvor Idle',
    url: 'https://melvoridle.com/',
    accentColor: '#14b8a6',
    categories: ['idle'],
    description: 'Idle RPG profundo inspirado em RuneScape (Jagex) com dezenas de skills e dungeons.',
    tags: ['RPG', 'Skills', 'Clássico'],
    accounts: {
      limit: null,
      note: 'Não encontramos uma regra sobre várias contas. Confirme no jogo antes de usar mais de uma.',
    },
  },
  {
    id: 'idleon',
    name: 'Legends of IdleOn',
    url: 'https://www.legendsofidleon.com/ytGl5oc/',
    accentColor: '#f59e0b',
    categories: ['idle', 'global-mmo'],
    description: 'MMO idle em pixel art onde toda sua família de personagens farma em paralelo.',
    tags: ['MMO', 'Pixel Art', 'Multi-char'],
    accounts: {
      limit: null,
      note: 'Não encontramos uma regra sobre várias contas. Confirme no jogo antes de usar mais de uma.',
    },
  },
  {
    id: 'farmrpg',
    name: 'Farm RPG',
    url: 'https://farmrpg.com/index.php?invite=FR-047DE0C28C27',
    accentColor: '#22c55e',
    categories: ['idle', 'global-mmo'],
    description:
      'RPG idle de fazenda, pesca, crafting e exploração super leve, sem anúncios e com comunidade ativa.',
    tags: ['RPG', 'Leve', 'Clássico'],
    accounts: {
      limit: 1,
      note: 'Cada pessoa só pode ter 1 conta.',
    },
  },

  // Not idle, listed for convenience
  {
    id: 'simplemmo',
    name: 'SimpleMMO',
    url: 'https://web.simple-mmo.com/',
    accentColor: '#60a5fa',
    categories: ['global-mmo'],
    description: 'MMORPG de texto leve com exploração, guildas, PvP e comércio.',
    tags: ['Text MMO', 'Ultra leve'],
    accounts: {
      limit: 1,
      note: 'Pode ter até 3 contas, mas não jogar com mais de 1 ao mesmo tempo no mesmo aparelho.',
    },
  },
  {
    id: 'torncity',
    name: 'Torn City',
    url: 'https://www.torn.com/4673650',
    accentColor: '#94a3b8',
    categories: ['global-mmo'],
    description: 'Clássico MMORPG de navegador de estratégia, facções, empresas e economia.',
    tags: ['Clássico', 'Economia', 'Leve'],
    accounts: {
      limit: 1,
      note: 'Cada pessoa só pode ter 1 conta.',
    },
  },
  {
    id: 'pixels',
    name: 'Pixels',
    url: 'https://play.pixels.xyz/',
    accentColor: '#a855f7',
    categories: ['web3', 'global-mmo'],
    description: 'MMO social de fazenda e crafting na rede Ronin com economia aberta.',
    tags: ['Web3', 'Ronin', 'Chrome/Edge'],
    launchMode: 'external',
    rmt: { payouts: ['PIXEL'] },
    accounts: {
      limit: 1,
      note: 'Pode ter várias contas, mas só 1 conectada por vez.',
    },
  },
  {
    id: 'sunflowerland',
    name: 'Sunflower Land',
    url: 'https://sunflower-land.com/play/?ref=2227165626335136',
    accentColor: '#84cc16',
    categories: ['web3'],
    description: 'Simulador de fazenda e crafting Web3 na Polygon com comércio entre jogadores.',
    tags: ['Web3', 'Polygon', 'Chrome/Edge'],
    launchMode: 'external',
    rmt: { payouts: ['FLOWER'] },
    accounts: {
      limit: 1,
      note: 'Cada pessoa só pode ter 1 conta, com 1 fazenda.',
    },
  },
];

/** Accounts one person may use in a known game, per its own rules. */
export function accountLimitFor(gameId: string): number | undefined {
  return GAME_CATALOG.find((entry) => entry.id === gameId)?.accounts.limit ?? undefined;
}

function layoutForProfileCount(count: number): LayoutMode {
  return count === 1 ? 'single-full' : count === 3 ? 'three-wide' : 'grid-2x2';
}

/** A hub tab for a catalog game, in the given profiles (cut to the game's account limit). */
export function gameConfigFromCatalog(entry: GameCatalogEntry, profileIds: readonly string[]): GameConfig {
  const { limit } = entry.accounts;
  const ids = profileIds.slice(0, limit ?? undefined);
  return {
    id: entry.id,
    name: entry.name,
    url: entry.url,
    profileIds: ids,
    // Kept with the game, so later profile toggles respect the rule too.
    ...(limit !== null && { maxProfiles: limit }),
    layoutMode: layoutForProfileCount(ids.length),
    accentColor: entry.accentColor,
    ...(entry.launchMode !== undefined && { launchMode: entry.launchMode }),
    ...(entry.keepBackgroundFps !== undefined && { keepBackgroundFps: entry.keepBackgroundFps }),
  };
}

/**
 * The catalog game named in a download's file name, such as
 * `Idle-Multi-Viewer-huntera-Setup-Win64.exe` or `...-huntera-Linux-x86_64 (1).AppImage`.
 * Each game gets its own copy of the installer, so a new hub can start with only that game.
 */
export function catalogGameFromFileName(fileName: string): GameCatalogEntry | null {
  const base = fileName.split(/[\\/]/).pop() ?? '';
  const words = new Set(base.toLowerCase().split(/[^a-z0-9]+/));
  return GAME_CATALOG.find((entry) => words.has(entry.id)) ?? null;
}
