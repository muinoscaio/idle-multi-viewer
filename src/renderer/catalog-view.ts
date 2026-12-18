import { translate } from './messages.js';
import type { GameCatalogCategory, GameCatalogEntry } from '../shared/catalog.js';
import type { IdleViewerApi } from '../shared/ipc.js';
import type { AppLanguage, GameConfig, ProfileId, ViewerStateSnapshot } from '../shared/types.js';

type CatalogFilter = 'all' | 'missing' | GameCatalogCategory;

interface CatalogStrings {
  tab: string;
  tabTitle: string;
  title: string;
  subtitle: string;
  search: string;
  filters: Record<CatalogFilter, string>;
  inHub: string;
  play: string;
  add: (count: number) => string;
  quickAdd: (game: string) => string;
  chooseProfiles: string;
  addedIn: string;
  opensOutside: string;
  accountsChip: (limit: number) => string;
  accountsTitle: (limit: number) => string;
  accountsUnknownChip: string;
  accountsUnknownTitle: string;
  accountsChecked: (date: string) => string;
  rmtTitle: (payouts: string) => string;
  rmtNote: string;
  overLimit: (used: number, limit: number) => string;
  added: (game: string) => string;
  empty: string;
  clear: string;
  failed: string;
  myGames: string;
  open: (game: string) => string;
  pin: (game: string) => string;
  unpin: (game: string) => string;
}

const STRINGS: Record<AppLanguage, CatalogStrings> = {
  'pt-BR': {
    tab: 'Catálogo',
    tabTitle: 'Catálogo — descubra e adicione jogos ao hub',
    title: 'Catálogo de jogos',
    subtitle: 'Escolha um jogo, marque os perfis e ele vira uma aba no hub.',
    search: 'Buscar por nome ou estilo',
    filters: {
      all: 'Todos',
      idle: 'Idle',
      'global-mmo': 'MMO global',
      web3: 'Web3',
      missing: 'Ainda não tenho',
    },
    inHub: 'Já está no hub',
    play: '▶ Jogar',
    add: (count) => (count === 1 ? 'Adicionar em 1 perfil' : `Adicionar em ${count} perfis`),
    quickAdd: (game) => `Adicionar ${game} no primeiro perfil`,
    chooseProfiles: 'Em quais perfis?',
    addedIn: 'Perfis com este jogo',
    opensOutside: 'Abre no Chrome ou Edge, para funcionar com a sua carteira.',
    accountsChip: (limit) => (limit === 1 ? '1 conta' : `até ${limit} contas`),
    accountsTitle: (limit) =>
      limit === 1 ? 'Só 1 conta' : `Até ${limit} contas`,
    accountsUnknownChip: 'ver regra no jogo',
    accountsUnknownTitle: 'Contas: confirme no jogo',
    accountsChecked: (date) => `Regra do jogo conferida em ${date}. Ela pode mudar.`,
    rmtTitle: (payouts) => `RMT oficial: ${payouts}`,
    rmtNote:
      'O próprio jogo permite vender por dinheiro de verdade. Confira as taxas e regras nele antes de negociar.',
    overLimit: (used, limit) =>
      `Você usa ${used} perfis neste jogo, mas o limite é ${limit}. Desligue os extras na barra de baixo.`,
    added: (game) => `${game} adicionado ao hub!`,
    empty: 'Nenhum jogo combina com essa busca.',
    clear: 'Limpar busca e filtros',
    failed: 'Não foi possível carregar o catálogo.',
    myGames: 'Meus jogos',
    open: (game) => `Abrir ${game}`,
    pin: (game) => `Fixar ${game} na barra de cima`,
    unpin: (game) => `Tirar ${game} da barra de cima (continua rodando e abre por aqui)`,
  },
  en: {
    tab: 'Catalog',
    tabTitle: 'Catalog — discover games and add them to the hub',
    title: 'Game catalog',
    subtitle: 'Pick a game, choose the profiles and it becomes a tab in the hub.',
    search: 'Search by name or style',
    filters: {
      all: 'All',
      idle: 'Idle',
      'global-mmo': 'Global MMO',
      web3: 'Web3',
      missing: 'Not in my hub',
    },
    inHub: 'Already in your hub',
    play: '▶ Play',
    add: (count) => (count === 1 ? 'Add to 1 profile' : `Add to ${count} profiles`),
    quickAdd: (game) => `Add ${game} to the first profile`,
    chooseProfiles: 'Which profiles?',
    addedIn: 'Profiles with this game',
    opensOutside: 'Opens in Chrome or Edge so it works with your wallet.',
    accountsChip: (limit) => (limit === 1 ? '1 account' : `up to ${limit} accounts`),
    accountsTitle: (limit) =>
      limit === 1 ? 'Only 1 account' : `Up to ${limit} accounts`,
    accountsUnknownChip: 'check in game',
    accountsUnknownTitle: 'Accounts: check with the game',
    accountsChecked: (date) => `Game rule checked on ${date}. It may change.`,
    rmtTitle: (payouts) => `Official RMT: ${payouts}`,
    rmtNote:
      'The game itself lets players sell for real money. Check its fees and rules before trading.',
    overLimit: (used, limit) =>
      `You use ${used} profiles in this game, but the limit is ${limit}. Turn the extra ones off in the bottom bar.`,
    added: (game) => `${game} added to the hub!`,
    empty: 'No games match this search.',
    clear: 'Clear search and filters',
    failed: 'Could not load the catalog.',
    myGames: 'My games',
    open: (game) => `Open ${game}`,
    pin: (game) => `Pin ${game} to the top bar`,
    unpin: (game) => `Take ${game} off the top bar (it keeps running and opens from here)`,
  },
  es: {
    tab: 'Catálogo',
    tabTitle: 'Catálogo — descubre juegos y añádelos al hub',
    title: 'Catálogo de juegos',
    subtitle: 'Elige un juego, marca los perfiles y se convierte en una pestaña del hub.',
    search: 'Buscar por nombre o estilo',
    filters: {
      all: 'Todos',
      idle: 'Idle',
      'global-mmo': 'MMO global',
      web3: 'Web3',
      missing: 'Aún no lo tengo',
    },
    inHub: 'Ya está en el hub',
    play: '▶ Jugar',
    add: (count) => (count === 1 ? 'Añadir a 1 perfil' : `Añadir a ${count} perfiles`),
    quickAdd: (game) => `Añadir ${game} al primer perfil`,
    chooseProfiles: '¿En qué perfiles?',
    addedIn: 'Perfiles con este juego',
    opensOutside: 'Se abre en Chrome o Edge para funcionar con tu billetera.',
    accountsChip: (limit) => (limit === 1 ? '1 cuenta' : `hasta ${limit} cuentas`),
    accountsTitle: (limit) =>
      limit === 1 ? 'Solo 1 cuenta' : `Hasta ${limit} cuentas`,
    accountsUnknownChip: 'ver en el juego',
    accountsUnknownTitle: 'Cuentas: confirma en el juego',
    accountsChecked: (date) => `Regla del juego revisada el ${date}. Puede cambiar.`,
    rmtTitle: (payouts) => `RMT oficial: ${payouts}`,
    rmtNote:
      'El propio juego permite vender por dinero real. Revisa sus comisiones y reglas antes de negociar.',
    overLimit: (used, limit) =>
      `Usas ${used} perfiles en este juego, pero el límite es ${limit}. Desactiva los extras en la barra inferior.`,
    added: (game) => `¡${game} añadido al hub!`,
    empty: 'Ningún juego coincide con la búsqueda.',
    clear: 'Limpiar búsqueda y filtros',
    failed: 'No se pudo cargar el catálogo.',
    myGames: 'Mis juegos',
    open: (game) => `Abrir ${game}`,
    pin: (game) => `Fijar ${game} en la barra superior`,
    unpin: (game) => `Quitar ${game} de la barra superior (sigue funcionando y se abre desde aquí)`,
  },
};

const FILTERS: readonly CatalogFilter[] = ['idle', 'global-mmo', 'web3', 'missing', 'all'];

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return '';
  }
}

/** A pin, filled while the game is on the top bar. */
function pinIcon(filled: boolean): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', 'M5.5 1.5h5l-.8 4.2 2.8 2.8v1.5H8.75V15L8 15.75 7.25 15v-5H3.5V8.5l2.8-2.8z');
  path.setAttribute('fill', filled ? 'currentColor' : 'none');
  path.setAttribute('stroke', 'currentColor');
  path.setAttribute('stroke-width', '1.3');
  path.setAttribute('stroke-linejoin', 'round');
  svg.append(path);
  return svg;
}

/** Ignores accents and case so "pokemon" finds "Pokémon". */
function searchable(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = '',
  ...children: Array<Node | string | null>
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  for (const child of children) if (child !== null) node.append(child);
  return node;
}

/** Full-page "Catalog" section: cover grid plus the details of the selected game. */
export class CatalogView {
  private entries: GameCatalogEntry[] = [];
  private rulesCheckedAt = '';
  private loading = false;
  private filter: CatalogFilter = 'idle';
  private query = '';
  private selectedId: string | null = null;
  private pickedProfiles = new Set<ProfileId>();
  private state: ViewerStateSnapshot | null = null;
  private strings = STRINGS['pt-BR'];
  private signature = '';

  private readonly titleEl = el('h2');
  private readonly subtitleEl = el('p');
  private readonly searchEl = el('input', 'cat-search');
  private readonly filtersEl = el('div', 'cat-filters');
  private readonly gridEl = el('div', 'cat-grid');
  private readonly detailEl = el('aside', 'cat-detail');
  private readonly mineEl = el('div', 'cat-mine');

  constructor(
    private readonly root: HTMLElement,
    private readonly tabEl: HTMLElement,
    private readonly api: IdleViewerApi,
    private readonly run: (action: Promise<unknown>) => void,
    private readonly toast: (message: string, kind: 'info' | 'error') => void,
  ) {
    this.searchEl.type = 'search';
    this.filtersEl.setAttribute('role', 'group');
    this.root.append(
      el(
        'div',
        'cat-inner',
        el('header', 'cat-heading', this.titleEl, this.subtitleEl),
        this.mineEl,
        el('div', 'cat-head', this.filtersEl, this.searchEl),
        el('div', 'cat-body', this.gridEl, this.detailEl),
      ),
    );
    this.tabEl.addEventListener('click', () => this.run(this.api.setActiveSection('catalog')));
    this.searchEl.addEventListener('input', () => {
      this.query = searchable(this.searchEl.value.trim());
      // A search should find the game even when it belongs to another list.
      const found = (filter: CatalogFilter): boolean =>
        this.entries.some((entry) => this.matches(entry, filter));
      if (this.query && !found(this.filter) && found('all')) this.filter = 'all';
      this.renderContent();
    });
  }

  render(state: ViewerStateSnapshot): void {
    const active = state.activeSection === 'catalog';
    this.state = state;
    this.strings = STRINGS[state.config.language ?? 'pt-BR'];
    this.root.classList.toggle('hidden', !active || state.modalOpen);
    this.tabEl.classList.toggle('active', active);
    this.tabEl.title = this.strings.tabTitle;
    this.tabEl.querySelector('.game-tab-name')!.textContent = this.strings.tab;
    if (!active) {
      this.release();
      return;
    }

    if (this.entries.length === 0) this.load();

    // State updates arrive constantly: rebuilding only on real changes keeps hover, focus and images steady.
    const signature = JSON.stringify([
      state.config.language,
      state.config.games.map((g) => [g.id, g.name, g.url, g.profileIds, g.pinned, g.accentColor]),
      state.tabShortcuts,
      state.config.profiles.map((p) => [p.id, p.label]),
      this.entries.length,
    ]);
    if (signature === this.signature) return;
    this.signature = signature;
    this.titleEl.textContent = this.strings.title;
    this.subtitleEl.textContent = this.strings.subtitle;
    this.searchEl.placeholder = this.strings.search;
    this.searchEl.setAttribute('aria-label', this.strings.search);
    this.renderMine(state);
    this.renderContent();
  }

  /** The hub's own games, so one taken off the top bar is still a click away. */
  private renderMine(state: ViewerStateSnapshot): void {
    const games = state.config.games;
    this.mineEl.classList.toggle('hidden', games.length === 0);
    this.mineEl.replaceChildren(
      el('span', 'cat-mine-title', this.strings.myGames),
      ...games.map((game) => {
        const pinned = game.pinned !== false;
        const shortcut = state.tabShortcuts[game.id];
        const open = el(
          'button',
          'cat-mine-open',
          el('span', 'game-tab-dot'),
          el('span', 'cat-mine-name', game.name),
          shortcut ? el('span', 'game-tab-key', `(${shortcut})`) : null,
        );
        open.type = 'button';
        open.title = this.strings.open(game.name);
        open.addEventListener('click', () => this.run(this.api.switchGame(game.id)));

        const pin = el('button', 'cat-mine-pin', pinIcon(pinned));
        pin.type = 'button';
        pin.setAttribute('aria-pressed', String(pinned));
        pin.title = pinned ? this.strings.unpin(game.name) : this.strings.pin(game.name);
        pin.setAttribute('aria-label', pin.title);
        pin.addEventListener('click', () => this.run(this.api.setGamePinned(game.id, !pinned)));

        const chip = el('div', 'cat-mine-chip', open, pin);
        chip.classList.toggle('is-off-bar', !pinned);
        if (game.accentColor) chip.style.setProperty('--tab-accent', game.accentColor);
        return chip;
      }),
    );
  }

  /** Drops the cards and covers when the tab is left, so it only uses memory while open. */
  private release(): void {
    if (!this.signature) return;
    this.signature = '';
    this.entries = [];
    this.filtersEl.replaceChildren();
    this.mineEl.replaceChildren();
    this.gridEl.replaceChildren();
    this.detailEl.replaceChildren();
  }

  private load(): void {
    if (this.loading) return;
    this.loading = true;
    this.api
      .getGameCatalog()
      .then(({ games: items, accountRulesCheckedAt }) => {
        this.entries = items;
        this.rulesCheckedAt = accountRulesCheckedAt;
        const listed = items.filter((entry) => this.matches(entry, this.filter));
        const firstNew = listed.find((entry) => !this.installed(entry)) ?? listed[0];
        if (firstNew && !this.selectedId) this.select(firstNew);
        if (this.state) this.render(this.state);
      })
      .catch(() => this.toast(this.strings.failed, 'error'))
      .finally(() => {
        this.loading = false;
      });
  }

  private installed(entry: GameCatalogEntry): GameConfig | undefined {
    const games = this.state?.config.games ?? [];
    const host = hostOf(entry.url);
    return (
      games.find((g) => g.id === entry.id) ??
      (host ? games.find((g) => hostOf(g.url) === host) : undefined)
    );
  }

  private select(entry: GameCatalogEntry): void {
    if (this.selectedId === entry.id) return;
    this.selectedId = entry.id;
    const first = this.state?.config.profiles[0]?.id;
    this.pickedProfiles = new Set(first ? [first] : []);
  }

  private matches(entry: GameCatalogEntry, filter: CatalogFilter): boolean {
    if (filter === 'missing') {
      if (this.installed(entry)) return false;
    } else if (filter !== 'all' && !entry.categories.includes(filter)) {
      return false;
    }
    return searchable(
      [entry.name, entry.description, ...entry.tags, ...(entry.rmt ? ['RMT', ...entry.rmt.payouts] : [])]
        .map((text) => translate(text))
        .join(' '),
    ).includes(this.query);
  }

  private renderContent(): void {
    this.filtersEl.replaceChildren(
      ...FILTERS.map((filter) => {
        const count = this.entries.filter((entry) => this.matches(entry, filter)).length;
        const pill = el('button', 'cat-filter', this.strings.filters[filter], el('span', '', String(count)));
        pill.type = 'button';
        pill.setAttribute('aria-pressed', String(this.filter === filter));
        pill.addEventListener('click', () => {
          this.filter = filter;
          this.renderContent();
        });
        return pill;
      }),
    );

    const visible = this.entries.filter((entry) => this.matches(entry, this.filter));
    if (visible.length > 0 && !visible.some((entry) => entry.id === this.selectedId)) {
      this.select(visible[0]);
    }
    this.gridEl.replaceChildren(...visible.map((entry) => this.buildCard(entry)));
    if (visible.length === 0 && this.entries.length > 0) {
      const clear = el('button', 'btn btn-secondary btn-sm', this.strings.clear);
      clear.type = 'button';
      clear.addEventListener('click', () => {
        this.filter = 'idle';
        this.query = '';
        this.searchEl.value = '';
        this.renderContent();
      });
      this.gridEl.append(el('div', 'cat-empty', el('p', '', this.strings.empty), clear));
    }
    this.detailEl.classList.toggle('hidden', visible.length === 0);
    this.renderDetail();
  }

  private buildCover(entry: GameCatalogEntry): HTMLElement {
    const cover = el('span', 'cat-cover', el('span', 'cat-cover-name', entry.name));
    cover.style.setProperty('--game', entry.accentColor);
    const img = el('img');
    img.alt = '';
    img.draggable = false;
    // Games without artwork keep the name drawn underneath.
    img.addEventListener('error', () => img.remove());
    img.src = `./covers/${entry.id}.webp`;
    cover.append(img);
    return cover;
  }

  private buildCard(entry: GameCatalogEntry): HTMLElement {
    const game = this.installed(entry);
    const card = el('article', 'cat-card');
    card.dataset.catalogId = entry.id;
    card.style.setProperty('--game', entry.accentColor);
    card.classList.toggle('is-selected', entry.id === this.selectedId);

    const cover = this.buildCover(entry);
    if (entry.rmt) cover.append(el('span', 'cat-rmt', `💰 RMT · ${entry.rmt.payouts.join(' · ')}`));
    const main = el(
      'button',
      'cat-card-main',
      cover,
      el(
        'span',
        'cat-card-text',
        el('strong', '', entry.name),
        game
          ? el('span', 'is-installed', `✓ ${this.strings.inHub}`)
          : el('span', '', entry.tags.map((tag) => translate(tag)).join(' · ')),
        el(
          'span',
          'cat-accounts',
          `👥 ${
            entry.accounts.limit === null
              ? this.strings.accountsUnknownChip
              : this.strings.accountsChip(entry.accounts.limit)
          }`,
        ),
      ),
    );
    main.type = 'button';
    main.setAttribute('aria-pressed', String(entry.id === this.selectedId));
    main.addEventListener('click', () => {
      this.select(entry);
      for (const other of this.gridEl.querySelectorAll<HTMLElement>('.cat-card')) {
        const selected = other.dataset.catalogId === entry.id;
        other.classList.toggle('is-selected', selected);
        other.querySelector('.cat-card-main')?.setAttribute('aria-pressed', String(selected));
      }
      this.renderDetail();
    });

    const action = el('button', game ? 'cat-quick is-installed' : 'cat-quick', game ? '▶' : '+');
    action.type = 'button';
    action.title = game ? `${this.strings.play} · ${entry.name}` : this.strings.quickAdd(entry.name);
    action.setAttribute('aria-label', action.title);
    action.addEventListener('click', () => {
      if (game) {
        this.run(this.api.switchGame(game.id));
        return;
      }
      this.select(entry);
      this.addGame(entry);
    });

    card.append(main, action);
    return card;
  }

  private renderDetail(): void {
    const entry = this.entries.find((item) => item.id === this.selectedId);
    const state = this.state;
    if (!entry || !state) {
      this.detailEl.replaceChildren();
      return;
    }
    const t = this.strings;
    const game = this.installed(entry);
    const { limit } = entry.accounts;
    this.detailEl.style.setProperty('--game', entry.accentColor);

    const nodes: Array<Node | string | null> = [
      this.buildCover(entry),
      el('h3', '', entry.name),
      el('p', '', translate(entry.description)),
      el('div', 'cat-tags', ...entry.tags.map((tag) => el('span', '', translate(tag)))),
      entry.launchMode === 'external' ? el('p', 'cat-note', t.opensOutside) : null,
      el(
        'div',
        'cat-rule',
        el(
          'strong',
          '',
          `👥 ${limit === null ? t.accountsUnknownTitle : t.accountsTitle(limit)}`,
        ),
        el('p', '', translate(entry.accounts.note)),
        limit === null
          ? null
          : el('small', '', t.accountsChecked(this.formatDate(this.rulesCheckedAt))),
      ),
      entry.rmt
        ? el(
            'div',
            'cat-rule',
            el('strong', '', `💰 ${t.rmtTitle(entry.rmt.payouts.join(' · '))}`),
            el('p', '', [entry.rmt.note && translate(entry.rmt.note), t.rmtNote].filter(Boolean).join(' ')),
          )
        : null,
      game && limit !== null && game.profileIds.length > limit
        ? el('p', 'cat-note', t.overLimit(game.profileIds.length, limit))
        : null,
    ];

    const action = el('button', 'btn btn-primary cat-cta');
    action.type = 'button';
    if (game) {
      const labels = state.config.profiles.filter((p) => game.profileIds.includes(p.id)).map((p) => p.label);
      nodes.push(
        el('h4', '', t.addedIn),
        el('div', 'cat-tags', ...labels.map((label) => el('span', '', label))),
      );
      action.textContent = t.play;
      action.addEventListener('click', () => this.run(this.api.switchGame(game.id)));
    } else {
      const boxes = state.config.profiles.map((profile) => {
        const box = el('input');
        box.type = limit === 1 ? 'radio' : 'checkbox';
        box.name = 'catalog-profile';
        box.addEventListener('change', () => {
          if (limit === 1) this.pickedProfiles.clear();
          if (box.checked) this.pickedProfiles.add(profile.id);
          else this.pickedProfiles.delete(profile.id);
          refresh();
        });
        return { profile, box, label: el('label', '', box, profile.label) };
      });
      const refresh = (): void => {
        const full = limit !== null && limit > 1 && this.pickedProfiles.size >= limit;
        for (const { profile, box, label } of boxes) {
          box.checked = this.pickedProfiles.has(profile.id);
          box.disabled = full && !box.checked;
          label.classList.toggle('is-disabled', box.disabled);
        }
        action.textContent = t.add(this.pickedProfiles.size);
        action.disabled = this.pickedProfiles.size === 0;
      };
      nodes.push(
        el('h4', '', t.chooseProfiles),
        el(
          'div',
          'cat-profiles',
          ...boxes.map(({ label }) => label),
        ),
      );
      refresh();
      action.addEventListener('click', () => this.addGame(entry));
    }
    nodes.push(action);
    this.detailEl.replaceChildren(...nodes.filter((node): node is Node | string => node !== null));
  }

  private formatDate(isoDay: string): string {
    const [year, month, day] = isoDay.split('-').map(Number);
    return new Date(year, month - 1, day).toLocaleDateString(this.state?.config.language ?? 'pt-BR');
  }

  private addGame(entry: GameCatalogEntry): void {
    const profiles = this.state?.config.profiles ?? [];
    const { limit } = entry.accounts;
    const profileIds = profiles
      .map((p) => p.id)
      .filter((id) => this.pickedProfiles.has(id))
      .slice(0, limit ?? undefined);
    if (profileIds.length === 0) return;
    const game: GameConfig = {
      id: entry.id,
      name: entry.name,
      url: entry.url,
      profileIds,
      // Kept with the game, so later profile toggles respect the rule too.
      ...(limit !== null && { maxProfiles: limit }),
      layoutMode:
        profileIds.length === 1 ? 'single-full' : profileIds.length === 3 ? 'three-wide' : 'grid-2x2',
      accentColor: entry.accentColor,
      launchMode: entry.launchMode,
      keepBackgroundFps: entry.keepBackgroundFps,
    };
    this.run(
      this.api.addGame(game).then((next) => {
        this.render(next);
        this.toast(this.strings.added(entry.name), 'info');
      }),
    );
  }
}
