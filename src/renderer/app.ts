import type { IdleViewerApi } from '../shared/ipc.js';
import type {
  GameConfig,
  LayoutMode,
  PanelRect,
  PanelRuntimeState,
  ProfileConfig,
  ProfileId,
  ViewerStateSnapshot,
} from '../shared/types.js';

const ZOOM_MIN = 0.5;
const ZOOM_MAX = 2.0;
const ZOOM_STEP = 0.1;

const LAYOUT_LABELS: Record<LayoutMode, { short: string; full: string }> = {
  'grid-2x2': { short: '2×2', full: 'Grid 2×2' },
  'three-wide': { short: '2 + 1 Largo', full: '2 em cima + 1 largo' },
  'three-centered': { short: '3 Centro', full: '2 em cima + 1 centralizado' },
  'single-full': { short: 'Tela Cheia', full: 'Tela Cheia' },
  'single-quadrant': { short: 'Quadrante', full: 'Quadrante 1/4' },
};

interface GameDraft {
  id: string | null;
  name: string;
  url: string;
  accentColor: string;
  layoutMode: LayoutMode;
  profileIds: ProfileId[];
  maxProfiles?: number;
}

function getRequiredElement<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) {
    throw new Error(`Elemento obrigatório não encontrado: #${id}`);
  }
  return el as T;
}

function getAllowedLayoutsForCount(count: number): LayoutMode[] {
  if (count <= 1) {
    return ['single-full', 'single-quadrant'];
  }
  if (count === 3) {
    return ['three-wide', 'three-centered', 'grid-2x2'];
  }
  return ['grid-2x2'];
}

function getDefaultLayoutForCount(count: number): LayoutMode {
  if (count <= 1) {
    return 'single-full';
  }
  if (count === 3) {
    return 'three-wide';
  }
  return 'grid-2x2';
}

function clampZoom(zoom: number): number {
  const clamped = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, zoom));
  return Math.round(clamped * 100) / 100;
}

function formatZoomPercent(zoom: number): string {
  return `${Math.round(zoom * 100)}%`;
}

function isValidHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function slugifyGameId(name: string, existingIds: Set<string>): string {
  const base =
    name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'custom-game';

  if (!existingIds.has(base)) {
    return base;
  }

  let suffix = 2;
  while (existingIds.has(`${base}-${suffix}`)) {
    suffix += 1;
  }
  return `${base}-${suffix}`;
}

function findActiveGame(state: ViewerStateSnapshot): GameConfig | undefined {
  return (
    state.config.games.find((game) => game.id === state.activeGameId) ??
    state.config.games[0]
  );
}

function findPanelState(
  state: ViewerStateSnapshot,
  gameId: string,
  profileId: ProfileId,
): PanelRuntimeState | undefined {
  const candidates = [
    state.panels[`${gameId}:${profileId}`],
    state.panels[`${gameId}::${profileId}`],
    state.panels[profileId],
  ];
  for (const candidate of candidates) {
    if (candidate && candidate.gameId === gameId && candidate.profileId === profileId) {
      return candidate;
    }
  }
  return Object.values(state.panels).find(
    (panel) => panel.gameId === gameId && panel.profileId === profileId,
  );
}

function getActiveGameZoom(state: ViewerStateSnapshot, gameId: string): number {
  const zoomValues: number[] = [];
  for (const rect of state.panelRects) {
    const panel = findPanelState(state, gameId, rect.profileId);
    if (panel && Number.isFinite(panel.zoomFactor)) {
      zoomValues.push(panel.zoomFactor);
    }
  }
  if (zoomValues.length === 0) {
    return 1;
  }
  const avg = zoomValues.reduce((sum, z) => sum + z, 0) / zoomValues.length;
  return clampZoom(avg);
}

function createPanelButton(
  label: string,
  title: string,
  extraClass: string | null,
  onClick: () => void,
): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = extraClass ? `panel-btn ${extraClass}` : 'panel-btn';
  button.title = title;
  button.textContent = label;
  button.addEventListener('click', (event) => {
    event.stopPropagation();
    onClick();
  });
  return button;
}

class IdleViewerController {
  private readonly api: IdleViewerApi;
  private state: ViewerStateSnapshot | null = null;
  private activeModalTab: 'games' | 'profiles' = 'games';
  private gameDraft: GameDraft | null = null;
  private profileDrafts: ProfileConfig[] = [];
  private toastEl: HTMLElement | null = null;
  private toastTimer: number | null = null;

  private readonly topBarEl = getRequiredElement<HTMLElement>('top-bar');
  private readonly gameTabsEl = getRequiredElement<HTMLElement>('game-tabs');
  private readonly profileTogglesEl = getRequiredElement<HTMLElement>('profile-toggles');
  private readonly btnExitFocus = getRequiredElement<HTMLButtonElement>('btn-exit-focus');
  private readonly btnLayout = getRequiredElement<HTMLButtonElement>('btn-layout');
  private readonly layoutLabelEl = getRequiredElement<HTMLElement>('layout-label');
  private readonly btnReloadAll = getRequiredElement<HTMLButtonElement>('btn-reload-all');
  private readonly btnHibernateInactive = getRequiredElement<HTMLButtonElement>('btn-hibernate-inactive');
  private readonly btnZoomOut = getRequiredElement<HTMLButtonElement>('btn-zoom-out');
  private readonly zoomLabelEl = getRequiredElement<HTMLButtonElement>('zoom-label');
  private readonly btnZoomIn = getRequiredElement<HTMLButtonElement>('btn-zoom-in');
  private readonly btnGlobalMute = getRequiredElement<HTMLButtonElement>('btn-global-mute');
  private readonly globalMuteIconEl = getRequiredElement<HTMLElement>('global-mute-icon');
  private readonly globalMuteLabelEl = getRequiredElement<HTMLElement>('global-mute-label');
  private readonly btnSettings = getRequiredElement<HTMLButtonElement>('btn-settings');
  private readonly panelLayerEl = getRequiredElement<HTMLElement>('panel-headers-layer');

  private readonly modalEl = getRequiredElement<HTMLElement>('settings-modal');
  private readonly modalBackdropEl = getRequiredElement<HTMLElement>('modal-backdrop');
  private readonly btnModalClose = getRequiredElement<HTMLButtonElement>('btn-modal-close');
  private readonly modalTabGames = getRequiredElement<HTMLButtonElement>('modal-tab-games');
  private readonly modalTabProfiles = getRequiredElement<HTMLButtonElement>('modal-tab-profiles');
  private readonly tabGamesEl = getRequiredElement<HTMLElement>('tab-games');
  private readonly tabProfilesEl = getRequiredElement<HTMLElement>('tab-profiles');

  private readonly gamesListEl = getRequiredElement<HTMLElement>('games-list');
  private readonly btnAddGame = getRequiredElement<HTMLButtonElement>('btn-add-game');
  private readonly gameEditorForm = getRequiredElement<HTMLFormElement>('game-editor-form');
  private readonly gameNameInput = getRequiredElement<HTMLInputElement>('game-name-input');
  private readonly gameColorInput = getRequiredElement<HTMLInputElement>('game-color-input');
  private readonly gameColorHexEl = getRequiredElement<HTMLElement>('game-color-hex');
  private readonly gameUrlInput = getRequiredElement<HTMLInputElement>('game-url-input');
  private readonly gameLayoutSelect = getRequiredElement<HTMLSelectElement>('game-layout-select');
  private readonly gameProfilesSummaryEl = getRequiredElement<HTMLElement>('game-profiles-summary');
  private readonly gameMaxProfilesWarningEl = getRequiredElement<HTMLElement>(
    'game-max-profiles-warning',
  );
  private readonly gameProfilesCheckboxesEl = getRequiredElement<HTMLElement>(
    'game-profiles-checkboxes',
  );
  private readonly gameFormErrorEl = getRequiredElement<HTMLElement>('game-form-error');
  private readonly btnDeleteGame = getRequiredElement<HTMLButtonElement>('btn-delete-game');
  private readonly btnCancelGames = getRequiredElement<HTMLButtonElement>('btn-cancel-games');

  private readonly profilesEditorForm = getRequiredElement<HTMLFormElement>('profiles-editor-form');
  private readonly profilesListEl = getRequiredElement<HTMLElement>('profiles-list');
  private readonly profilesFormErrorEl = getRequiredElement<HTMLElement>('profiles-form-error');
  private readonly btnCancelProfiles = getRequiredElement<HTMLButtonElement>('btn-cancel-profiles');

  constructor(api: IdleViewerApi) {
    this.api = api;
    this.bindEvents();
  }

  async init(): Promise<void> {
    this.api.onStateChanged((nextState) => {
      this.render(nextState);
    });
    const initialState = await this.api.getState();
    this.render(initialState);
  }

  private runAction(promise: Promise<unknown>, fallbackMessage = 'Erro ao executar ação.'): void {
    void promise.catch((error: unknown) => {
      const message =
        error instanceof Error && error.message.trim().length > 0
          ? error.message.trim()
          : fallbackMessage;
      this.showToast(message);
    });
  }

  private showToast(message: string): void {
    if (!this.toastEl) {
      const toast = document.createElement('div');
      toast.className = 'action-toast hidden';
      toast.setAttribute('role', 'status');
      toast.setAttribute('aria-live', 'polite');
      toast.addEventListener('click', () => {
        this.hideToast();
      });
      this.topBarEl.appendChild(toast);
      this.toastEl = toast;
    }

    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
    }

    this.toastEl.textContent = `⚠ ${message}`;
    this.toastEl.title = `${message} (clique para dispensar)`;
    this.toastEl.classList.remove('hidden');

    this.toastTimer = window.setTimeout(() => {
      this.hideToast();
    }, 4500);
  }

  private hideToast(): void {
    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
      this.toastTimer = null;
    }
    if (this.toastEl) {
      this.toastEl.classList.add('hidden');
      this.toastEl.textContent = '';
    }
  }

  private bindEvents(): void {
    this.btnExitFocus.addEventListener('click', () => {
      this.runAction(this.api.setFocusedProfile(null));
    });

    this.btnLayout.addEventListener('click', () => {
      if (!this.state) return;
      const activeGame = findActiveGame(this.state);
      if (!activeGame) return;
      const allowed = getAllowedLayoutsForCount(activeGame.profileIds.length);
      if (allowed.length <= 1) return;
      const currentIndex = allowed.indexOf(activeGame.layoutMode);
      const nextLayout = allowed[(currentIndex + 1) % allowed.length];
      this.runAction(this.api.setGameLayout(activeGame.id, nextLayout));
    });

    this.btnReloadAll.addEventListener('click', () => {
      this.runAction(this.api.reloadActiveGame());
    });

    this.btnHibernateInactive.addEventListener('click', () => {
      this.runAction(
        this.api.hibernateInactiveGames().then((count) => {
          this.showToast(
            count > 0
              ? `RAM liberada: ${count} painel(is) de jogos inativos hibernados.`
              : 'Nenhum jogo inativo em memória no momento.',
          );
        }),
      );
    });

    this.btnZoomOut.addEventListener('click', () => {
      this.adjustActiveGameZoom(-ZOOM_STEP);
    });

    this.btnZoomIn.addEventListener('click', () => {
      this.adjustActiveGameZoom(ZOOM_STEP);
    });

    this.zoomLabelEl.addEventListener('click', () => {
      if (!this.state) return;
      const activeGame = findActiveGame(this.state);
      if (!activeGame) return;
      this.runAction(this.api.setGameZoom(activeGame.id, 1));
    });

    this.btnGlobalMute.addEventListener('click', () => {
      this.runAction(this.api.toggleGlobalMute());
    });

    this.btnSettings.addEventListener('click', () => {
      this.runAction(this.openModal());
    });

    this.modalBackdropEl.addEventListener('click', () => {
      this.runAction(this.closeModal());
    });

    this.btnModalClose.addEventListener('click', () => {
      this.runAction(this.closeModal());
    });

    this.btnCancelGames.addEventListener('click', () => {
      this.runAction(this.closeModal());
    });

    this.btnCancelProfiles.addEventListener('click', () => {
      this.runAction(this.closeModal());
    });

    this.modalTabGames.addEventListener('click', () => {
      this.switchModalTab('games');
    });

    this.modalTabProfiles.addEventListener('click', () => {
      this.switchModalTab('profiles');
    });

    this.btnAddGame.addEventListener('click', () => {
      this.startNewGameDraft();
    });

    this.gameNameInput.addEventListener('input', () => {
      if (this.gameDraft) {
        this.gameDraft.name = this.gameNameInput.value;
      }
    });

    this.gameUrlInput.addEventListener('input', () => {
      if (this.gameDraft) {
        this.gameDraft.url = this.gameUrlInput.value;
      }
    });

    this.gameColorInput.addEventListener('input', () => {
      if (this.gameDraft) {
        this.gameDraft.accentColor = this.gameColorInput.value;
        this.gameColorHexEl.textContent = this.gameColorInput.value;
      }
    });

    this.gameLayoutSelect.addEventListener('change', () => {
      if (this.gameDraft) {
        this.gameDraft.layoutMode = this.gameLayoutSelect.value as LayoutMode;
      }
    });

    this.gameEditorForm.addEventListener('submit', (event) => {
      event.preventDefault();
      this.runAction(this.handleSaveGame());
    });

    this.btnDeleteGame.addEventListener('click', () => {
      this.runAction(this.handleDeleteGame());
    });

    this.profilesEditorForm.addEventListener('submit', (event) => {
      event.preventDefault();
      this.runAction(this.handleSaveProfiles());
    });

    window.addEventListener('keydown', (event) => {
      this.handleKeyDown(event);
    });
  }

  private adjustActiveGameZoom(delta: number): void {
    if (!this.state) return;
    const activeGame = findActiveGame(this.state);
    if (!activeGame) return;
    const current = getActiveGameZoom(this.state, activeGame.id);
    const next = clampZoom(current + delta);
    this.runAction(this.api.setGameZoom(activeGame.id, next));
  }

  private handleKeyDown(event: KeyboardEvent): void {
    if (!this.state) return;

    if (event.key === 'Escape') {
      if (this.state.modalOpen) {
        event.preventDefault();
        this.runAction(this.closeModal());
      } else if (this.state.focusedProfileId !== null) {
        event.preventDefault();
        this.runAction(this.api.setFocusedProfile(null));
      }
      return;
    }

    if (this.state.modalOpen) {
      return;
    }

    const target = event.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT')
    ) {
      return;
    }

    if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && /^[1-9]$/.test(event.key)) {
      const index = Number(event.key) - 1;
      const game = this.state.config.games[index];
      if (game) {
        event.preventDefault();
        this.runAction(this.api.switchGame(game.id));
      }
    }
  }

  private async openModal(): Promise<void> {
    if (!this.state) return;
    this.initModalDrafts(this.state);
    await this.api.setModalOpen(true);
  }

  private async closeModal(): Promise<void> {
    this.gameDraft = null;
    this.profileDrafts = [];
    this.hideError(this.gameFormErrorEl);
    this.hideError(this.profilesFormErrorEl);
    await this.api.setModalOpen(false);
  }

  private initModalDrafts(state: ViewerStateSnapshot): void {
    const activeGame = findActiveGame(state);
    if (activeGame) {
      this.loadGameDraft(activeGame);
    } else {
      this.startNewGameDraft();
    }
    this.profileDrafts = state.config.profiles.map((profile) => ({ ...profile }));
    this.renderModalContent();
  }

  private loadGameDraft(game: GameConfig): void {
    this.gameDraft = {
      id: game.id,
      name: game.name,
      url: game.url,
      accentColor: game.accentColor ?? '#3b82f6',
      layoutMode: game.layoutMode,
      profileIds: [...game.profileIds],
      maxProfiles: game.maxProfiles,
    };
    this.hideError(this.gameFormErrorEl);
  }

  private startNewGameDraft(): void {
    const defaultProfile = this.state?.config.profiles[0]?.id ?? 'profile-1';
    this.gameDraft = {
      id: null,
      name: '',
      url: 'https://',
      accentColor: '#3b82f6',
      layoutMode: 'single-full',
      profileIds: [defaultProfile],
    };
    this.hideError(this.gameFormErrorEl);
    this.renderGamesEditor();
    this.gameNameInput.focus();
  }

  private switchModalTab(tab: 'games' | 'profiles'): void {
    this.activeModalTab = tab;
    const isGames = tab === 'games';
    this.modalTabGames.classList.toggle('active', isGames);
    this.modalTabGames.setAttribute('aria-selected', String(isGames));
    this.modalTabProfiles.classList.toggle('active', !isGames);
    this.modalTabProfiles.setAttribute('aria-selected', String(!isGames));
    this.tabGamesEl.classList.toggle('hidden', !isGames);
    this.tabProfilesEl.classList.toggle('hidden', isGames);
  }

  private render(nextState: ViewerStateSnapshot): void {
    const wasModalOpen = this.state?.modalOpen ?? false;
    this.state = nextState;

    if (Number.isFinite(nextState.topBarHeight) && nextState.topBarHeight > 0) {
      this.topBarEl.style.height = `${nextState.topBarHeight}px`;
    }

    const activeGame = findActiveGame(nextState);
    if (activeGame?.accentColor) {
      document.documentElement.style.setProperty('--accent', activeGame.accentColor);
    }

    this.renderGameTabs(nextState, activeGame);
    this.renderGlobalControls(nextState, activeGame);
    this.renderPanelHeaders(nextState, activeGame);

    if (nextState.modalOpen && !wasModalOpen) {
      if (!this.gameDraft || this.profileDrafts.length === 0) {
        this.initModalDrafts(nextState);
      }
      this.modalEl.classList.remove('hidden');
    } else if (!nextState.modalOpen && wasModalOpen) {
      this.modalEl.classList.add('hidden');
      this.gameDraft = null;
      this.profileDrafts = [];
    } else if (nextState.modalOpen) {
      this.modalEl.classList.remove('hidden');
    } else {
      this.modalEl.classList.add('hidden');
    }
  }

  private renderGameTabs(
    state: ViewerStateSnapshot,
    activeGame: GameConfig | undefined,
  ): void {
    this.gameTabsEl.textContent = '';

    state.config.games.forEach((game, index) => {
      const tab = document.createElement('button');
      tab.type = 'button';
      tab.className = 'game-tab';
      if (game.id === activeGame?.id) {
        tab.classList.add('active');
      }
      if (game.accentColor) {
        tab.style.setProperty('--tab-accent', game.accentColor);
      }
      const shortcutHint = index < 9 ? ` (Ctrl+${index + 1})` : '';
      tab.title = `${game.name} — ${game.profileIds.length} tela(s)${shortcutHint}`;

      const dot = document.createElement('span');
      dot.className = 'game-tab-dot';

      const name = document.createElement('span');
      name.className = 'game-tab-name';
      name.textContent = game.name;

      const badge = document.createElement('span');
      badge.className = 'game-tab-badge';
      badge.textContent = String(game.profileIds.length);

      tab.append(dot, name, badge);
      tab.addEventListener('click', () => {
        this.runAction(this.api.switchGame(game.id));
      });

      this.gameTabsEl.appendChild(tab);
    });
  }

  private renderGlobalControls(
    state: ViewerStateSnapshot,
    activeGame: GameConfig | undefined,
  ): void {
    this.renderProfileToggles(state, activeGame);
    this.btnExitFocus.classList.toggle('hidden', state.focusedProfileId === null);

    if (activeGame) {
      const allowedLayouts = getAllowedLayoutsForCount(activeGame.profileIds.length);
      const layoutInfo = LAYOUT_LABELS[activeGame.layoutMode] ?? {
        short: activeGame.layoutMode,
        full: activeGame.layoutMode,
      };
      this.layoutLabelEl.textContent = layoutInfo.short;
      this.btnLayout.disabled = allowedLayouts.length <= 1;
      this.btnLayout.title =
        allowedLayouts.length > 1
          ? `Layout atual: ${layoutInfo.full}. Clique para alternar.`
          : `Layout fixo: ${layoutInfo.full}`;

      const zoom = getActiveGameZoom(state, activeGame.id);
      this.zoomLabelEl.textContent = formatZoomPercent(zoom);
      this.btnZoomOut.disabled = zoom <= ZOOM_MIN;
      this.btnZoomIn.disabled = zoom >= ZOOM_MAX;
    } else {
      this.btnLayout.disabled = true;
      this.zoomLabelEl.textContent = '100%';
    }

    const muted = state.config.globalMuted;
    this.btnGlobalMute.classList.toggle('ctrl-btn--muted', muted);
    this.globalMuteIconEl.textContent = muted ? '🔇' : '🔊';
    this.globalMuteLabelEl.textContent = muted ? 'Mudo' : 'Som';
    this.btnGlobalMute.title = muted
      ? 'Áudio global silenciado — clique para ativar'
      : 'Silenciar áudio de todas as telas';
  }

  private renderProfileToggles(
    state: ViewerStateSnapshot,
    activeGame: GameConfig | undefined,
  ): void {
    this.profileTogglesEl.textContent = '';
    if (!activeGame) return;

    const activeIds = new Set(activeGame.profileIds);
    const maxAllowed = activeGame.maxProfiles ?? 4;

    state.config.profiles.forEach((profile, index) => {
      const isOn = activeIds.has(profile.id);
      const isLastOn = isOn && activeGame.profileIds.length <= 1;
      const reachedMax = !isOn && activeGame.profileIds.length >= maxAllowed;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = isOn ? 'profile-toggle-btn is-active' : 'profile-toggle-btn';
      btn.textContent = `P${index + 1}`;
      btn.disabled = isLastOn || reachedMax;
      btn.setAttribute('aria-pressed', String(isOn));
      btn.title = isLastOn
        ? `${profile.label} (mantenha pelo menos 1 perfil ativo neste jogo)`
        : reachedMax
          ? `${profile.label} (limite de ${maxAllowed} perfil(is) neste jogo)`
          : isOn
            ? `Desligar ${profile.label} em ${activeGame.name}`
            : `Ligar ${profile.label} em ${activeGame.name}`;

      btn.addEventListener('click', () => {
        this.toggleProfileInActiveGame(activeGame, profile.id);
      });
      this.profileTogglesEl.appendChild(btn);
    });
  }

  private toggleProfileInActiveGame(game: GameConfig, profileId: ProfileId): void {
    if (!this.state) return;
    const isCurrentlyOn = game.profileIds.includes(profileId);
    let nextProfileIds: ProfileId[];

    if (isCurrentlyOn) {
      if (game.profileIds.length <= 1) {
        this.showToast('Mantenha pelo menos 1 perfil ativo (ou remova o jogo em Configurar).');
        return;
      }
      nextProfileIds = game.profileIds.filter((id) => id !== profileId);
    } else {
      const maxAllowed = game.maxProfiles ?? 4;
      if (game.profileIds.length >= maxAllowed) {
        this.showToast(`Este jogo permite no máximo ${maxAllowed} perfil(is).`);
        return;
      }
      const order = new Map(this.state.config.profiles.map((p, idx) => [p.id, idx]));
      nextProfileIds = [...game.profileIds, profileId].sort(
        (a, b) => (order.get(a) ?? 99) - (order.get(b) ?? 99),
      );
    }

    const allowedLayouts = getAllowedLayoutsForCount(nextProfileIds.length);
    const nextLayout = allowedLayouts.includes(game.layoutMode)
      ? game.layoutMode
      : getDefaultLayoutForCount(nextProfileIds.length);

    this.runAction(
      this.api.updateGame({
        ...game,
        profileIds: nextProfileIds,
        layoutMode: nextLayout,
      }),
    );
  }

  private renderPanelHeaders(
    state: ViewerStateSnapshot,
    activeGame: GameConfig | undefined,
  ): void {
    this.panelLayerEl.textContent = '';
    if (!activeGame) return;

    const profilesById = new Map(
      state.config.profiles.map((profile) => [profile.id, profile]),
    );

    for (const rect of state.panelRects) {
      const cell = this.buildPanelCell(state, activeGame, rect, profilesById);
      this.panelLayerEl.appendChild(cell);
    }
  }

  private buildPanelCell(
    state: ViewerStateSnapshot,
    activeGame: GameConfig,
    rect: PanelRect,
    profilesById: Map<ProfileId, ProfileConfig>,
  ): HTMLElement {
    const panel = findPanelState(state, activeGame.id, rect.profileId);
    const profile = profilesById.get(rect.profileId);
    const isFocused = state.focusedProfileId === rect.profileId;
    const hasError = Boolean(panel?.isCrashed || panel?.errorText);

    const cell = document.createElement('div');
    cell.className = 'panel-cell';
    if (isFocused) {
      cell.classList.add('panel-cell--focused');
    }
    if (hasError) {
      cell.classList.add('panel-cell--error');
    }
    if (activeGame.accentColor) {
      cell.style.setProperty('--panel-accent', activeGame.accentColor);
    }
    cell.style.left = `${rect.x}px`;
    cell.style.top = `${rect.y}px`;
    cell.style.width = `${rect.width}px`;
    cell.style.height = `${rect.height}px`;

    const header = document.createElement('div');
    header.className = hasError ? 'panel-header panel-header--error' : 'panel-header';
    header.style.height = `${rect.headerHeight}px`;

    const left = document.createElement('div');
    left.className = 'panel-header-left';

    const dot = document.createElement('span');
    dot.className = 'status-dot';
    if (hasError) {
      dot.classList.add('status-dot--error');
      dot.title = panel?.errorText ?? 'Painel encerrado com erro';
    } else if (panel?.isLoading) {
      dot.classList.add('status-dot--loading');
      dot.title = 'Carregando...';
    } else {
      dot.classList.add('status-dot--ok');
      dot.title = 'Conectado';
    }

    const profileLabel = document.createElement('span');
    profileLabel.className = 'panel-profile-name';
    profileLabel.textContent = profile?.label ?? rect.profileId;
    profileLabel.title = profile?.chromeProfileHint
      ? `${profile.label} (${profile.chromeProfileHint})`
      : profile?.label ?? rect.profileId;

    left.append(dot, profileLabel);

    if (hasError) {
      const errorBadge = document.createElement('span');
      errorBadge.className = 'panel-error-badge';
      errorBadge.textContent =
        panel?.errorText ?? (panel?.isCrashed ? 'Processo encerrado' : 'Erro ao carregar');
      errorBadge.title = errorBadge.textContent;
      left.appendChild(errorBadge);
    } else {
      const sep = document.createElement('span');
      sep.className = 'panel-separator';
      sep.textContent = '•';

      const title = document.createElement('span');
      title.className = 'panel-title';
      title.textContent = panel?.title || activeGame.url;
      title.title = panel?.url || activeGame.url;

      left.append(sep, title);
    }

    const actions = document.createElement('div');
    actions.className = 'panel-actions';

    if (hasError) {
      actions.appendChild(
        createPanelButton(
          'Recuperar',
          'Recuperar e recarregar esta tela',
          'panel-btn--recover',
          () => {
            this.runAction(this.api.recoverPanel(activeGame.id, rect.profileId));
          },
        ),
      );
    }

    if (panel?.hasPopup) {
      actions.appendChild(
        createPanelButton(
          'Popup',
          'Focar janela popup aberta por este perfil',
          'panel-btn--popup',
          () => {
            this.runAction(this.api.focusPanelPopup(activeGame.id, rect.profileId));
          },
        ),
      );
    }

    const panelZoom = clampZoom(panel?.zoomFactor ?? 1);
    const zoomGroup = document.createElement('div');
    zoomGroup.className = 'panel-zoom-group';

    const zoomOutBtn = createPanelButton('−', 'Diminuir zoom desta tela', null, () => {
      this.runAction(
        this.api.setPanelZoom(
          activeGame.id,
          rect.profileId,
          clampZoom(panelZoom - ZOOM_STEP),
        ),
      );
    });
    const zoomPctBtn = createPanelButton(
      formatZoomPercent(panelZoom),
      'Resetar zoom desta tela (100%)',
      'panel-zoom-pct',
      () => {
        this.runAction(this.api.setPanelZoom(activeGame.id, rect.profileId, 1));
      },
    );
    const zoomInBtn = createPanelButton('+', 'Aumentar zoom desta tela', null, () => {
      this.runAction(
        this.api.setPanelZoom(
          activeGame.id,
          rect.profileId,
          clampZoom(panelZoom + ZOOM_STEP),
        ),
      );
    });
    zoomGroup.append(zoomOutBtn, zoomPctBtn, zoomInBtn);
    actions.appendChild(zoomGroup);

    const isPanelMuted = Boolean(panel?.isMuted);
    const isEffectivelyMuted = isPanelMuted || state.config.globalMuted;
    actions.appendChild(
      createPanelButton(
        isEffectivelyMuted ? '🔇' : '🔊',
        isPanelMuted
          ? 'Ativar som deste perfil'
          : state.config.globalMuted
            ? 'Áudio global silenciado (clique para silenciar este perfil individualmente)'
            : 'Silenciar este perfil',
        isEffectivelyMuted ? 'panel-btn--muted' : null,
        () => {
          this.runAction(this.api.togglePanelMute(activeGame.id, rect.profileId));
        },
      ),
    );

    actions.appendChild(
      createPanelButton('↻', 'Recarregar esta tela', null, () => {
        this.runAction(this.api.reloadPanel(activeGame.id, rect.profileId));
      }),
    );

    actions.appendChild(
      createPanelButton('👤', 'Gerenciar / trocar conta Google deste perfil', null, () => {
        this.runAction(this.api.openProfileAccounts(rect.profileId));
      }),
    );

    actions.appendChild(
      createPanelButton(
        isFocused ? '⤢' : '⛶',
        isFocused ? 'Restaurar grade (Esc)' : 'Maximizar esta tela',
        isFocused ? 'panel-btn--active' : null,
        () => {
          this.runAction(
            this.api.setFocusedProfile(isFocused ? null : rect.profileId),
          );
        },
      ),
    );

    actions.appendChild(
      createPanelButton('</>', 'Abrir DevTools desta tela', null, () => {
        this.runAction(this.api.openPanelDevTools(activeGame.id, rect.profileId));
      }),
    );

    if (activeGame.profileIds.length > 1) {
      actions.appendChild(
        createPanelButton(
          '✕',
          `Desligar ${profile?.label ?? rect.profileId} neste jogo`,
          'panel-btn--close',
          () => {
            this.toggleProfileInActiveGame(activeGame, rect.profileId);
          },
        ),
      );
    }

    header.append(left, actions);
    cell.appendChild(header);
    return cell;
  }

  private renderModalContent(): void {
    this.switchModalTab(this.activeModalTab);
    this.renderGamesEditor();
    this.renderProfilesEditor();
  }

  private renderGamesEditor(): void {
    if (!this.state) return;

    this.gamesListEl.textContent = '';
    for (const game of this.state.config.games) {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'game-list-item';
      if (this.gameDraft?.id === game.id) {
        item.classList.add('active');
      }

      const main = document.createElement('div');
      main.className = 'game-list-item-main';

      const dot = document.createElement('span');
      dot.className = 'game-tab-dot';
      if (game.accentColor) {
        dot.style.backgroundColor = game.accentColor;
      }

      const name = document.createElement('span');
      name.className = 'game-list-item-name';
      name.textContent = game.name;

      main.append(dot, name);

      const count = document.createElement('span');
      count.className = 'game-list-item-count';
      count.textContent = `${game.profileIds.length}×`;

      item.append(main, count);
      item.addEventListener('click', () => {
        this.loadGameDraft(game);
        this.renderGamesEditor();
      });
      this.gamesListEl.appendChild(item);
    }

    if (!this.gameDraft) return;
    const draft = this.gameDraft;

    this.gameNameInput.value = draft.name;
    this.gameUrlInput.value = draft.url;
    this.gameColorInput.value = draft.accentColor;
    this.gameColorHexEl.textContent = draft.accentColor;

    this.renderLayoutOptions(draft);
    this.renderProfileCheckboxes(draft);

    const canDelete = draft.id !== null && this.state.config.games.length > 1;
    this.btnDeleteGame.disabled = !canDelete;
    this.btnDeleteGame.title =
      draft.id === null
        ? 'Salve o jogo antes de excluí-lo'
        : this.state.config.games.length <= 1
          ? 'Mantenha pelo menos 1 jogo cadastrado'
          : 'Excluir este jogo';
  }

  private renderLayoutOptions(draft: GameDraft): void {
    const allowed = getAllowedLayoutsForCount(draft.profileIds.length);
    if (!allowed.includes(draft.layoutMode)) {
      draft.layoutMode = getDefaultLayoutForCount(draft.profileIds.length);
    }

    this.gameLayoutSelect.textContent = '';
    for (const mode of allowed) {
      const option = document.createElement('option');
      option.value = mode;
      option.textContent = LAYOUT_LABELS[mode].full;
      option.selected = draft.layoutMode === mode;
      this.gameLayoutSelect.appendChild(option);
    }
    this.gameLayoutSelect.value = draft.layoutMode;
  }

  private renderProfileCheckboxes(draft: GameDraft): void {
    if (!this.state) return;

    const maxProfiles = draft.maxProfiles;
    const limitReached =
      maxProfiles !== undefined && draft.profileIds.length >= maxProfiles;

    if (maxProfiles !== undefined) {
      this.gameMaxProfilesWarningEl.classList.remove('hidden');
      this.gameMaxProfilesWarningEl.textContent =
        maxProfiles === 1
          ? 'Limite de 1 conta (regra oficial do jogo)'
          : `Limite de ${maxProfiles} contas (regra oficial do jogo)`;
    } else {
      this.gameMaxProfilesWarningEl.classList.add('hidden');
    }

    this.gameProfilesSummaryEl.textContent =
      draft.profileIds.length === 1
        ? '1 perfil ativo'
        : `${draft.profileIds.length} perfis ativos`;

    this.gameProfilesCheckboxesEl.textContent = '';
    for (const profile of this.state.config.profiles) {
      const isChecked = draft.profileIds.includes(profile.id);
      const isDisabled = !isChecked && limitReached;

      const label = document.createElement('label');
      label.className = 'profile-checkbox-card';
      if (isChecked) label.classList.add('checked');
      if (isDisabled) label.classList.add('disabled');

      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.checked = isChecked;
      checkbox.disabled = isDisabled;

      checkbox.addEventListener('change', () => {
        if (checkbox.checked) {
          if (maxProfiles !== undefined && draft.profileIds.length >= maxProfiles) {
            checkbox.checked = false;
            return;
          }
          if (!draft.profileIds.includes(profile.id)) {
            draft.profileIds = [...draft.profileIds, profile.id];
          }
        } else {
          draft.profileIds = draft.profileIds.filter((id) => id !== profile.id);
        }

        const nextAllowed = getAllowedLayoutsForCount(draft.profileIds.length);
        if (!nextAllowed.includes(draft.layoutMode)) {
          draft.layoutMode = getDefaultLayoutForCount(draft.profileIds.length);
        }
        this.hideError(this.gameFormErrorEl);
        this.renderLayoutOptions(draft);
        this.renderProfileCheckboxes(draft);
      });

      const meta = document.createElement('div');
      meta.className = 'profile-checkbox-meta';

      const title = document.createElement('span');
      title.className = 'profile-checkbox-title';
      title.textContent = profile.label;

      const sub = document.createElement('span');
      sub.className = 'profile-checkbox-sub';
      sub.textContent = profile.chromeProfileHint
        ? `Chrome: ${profile.chromeProfileHint}`
        : profile.partition;

      meta.append(title, sub);
      label.append(checkbox, meta);
      this.gameProfilesCheckboxesEl.appendChild(label);
    }
  }

  private renderProfilesEditor(): void {
    this.profilesListEl.textContent = '';

    for (const profile of this.profileDrafts) {
      const card = document.createElement('div');
      card.className = 'profile-editor-card';

      const meta = document.createElement('div');
      meta.className = 'profile-editor-meta';

      const partitionBadge = document.createElement('span');
      partitionBadge.className = 'profile-badge';
      partitionBadge.textContent = profile.partition;
      meta.appendChild(partitionBadge);

      if (profile.chromeProfileHint) {
        const hint = document.createElement('span');
        hint.className = 'profile-hint';
        hint.textContent = `Chrome: ${profile.chromeProfileHint}`;
        meta.appendChild(hint);
      }

      const field = document.createElement('label');
      field.className = 'field';

      const labelSpan = document.createElement('span');
      labelSpan.className = 'field-label';
      labelSpan.textContent = `Nome do ${profile.id}`;

      const input = document.createElement('input');
      input.type = 'text';
      input.required = true;
      input.maxLength = 60;
      input.value = profile.label;
      input.addEventListener('input', () => {
        profile.label = input.value;
      });

      field.append(labelSpan, input);

      const actions = document.createElement('div');
      actions.className = 'profile-editor-actions';

      const accountsButton = document.createElement('button');
      accountsButton.type = 'button';
      accountsButton.className = 'btn btn-sm btn-secondary';
      accountsButton.textContent = 'Contas Google';
      accountsButton.addEventListener('click', () => {
        this.runAction(this.api.openProfileAccounts(profile.id));
      });

      const clearButton = document.createElement('button');
      clearButton.type = 'button';
      clearButton.className = 'btn btn-sm btn-danger';
      clearButton.textContent = 'Limpar sessão';
      clearButton.addEventListener('click', () => {
        const label = profile.label.trim() || profile.id;
        if (window.confirm(`Limpar a sessão de "${label}"? Isso encerra os logins e apaga os dados locais dos sites deste perfil.`)) {
          this.runAction(this.api.clearProfileSession(profile.id));
        }
      });

      actions.append(accountsButton, clearButton);
      card.append(meta, field, actions);
      this.profilesListEl.appendChild(card);
    }
  }

  private async handleSaveGame(): Promise<void> {
    if (!this.state || !this.gameDraft) return;
    this.hideError(this.gameFormErrorEl);

    const name = this.gameDraft.name.trim();
    const url = this.gameDraft.url.trim();

    if (!name) {
      this.showError(this.gameFormErrorEl, 'Informe um nome para o jogo.');
      return;
    }
    if (!isValidHttpUrl(url)) {
      this.showError(
        this.gameFormErrorEl,
        'Informe uma URL válida começando com http:// ou https://.',
      );
      return;
    }
    if (this.gameDraft.profileIds.length === 0) {
      this.showError(this.gameFormErrorEl, 'Selecione pelo menos 1 perfil.');
      return;
    }

    const existingIds = new Set(this.state.config.games.map((g) => g.id));
    const isNew = this.gameDraft.id === null;
    const gameId = this.gameDraft.id ?? slugifyGameId(name, existingIds);

    const allowedLayouts = getAllowedLayoutsForCount(this.gameDraft.profileIds.length);
    const layoutMode = allowedLayouts.includes(this.gameDraft.layoutMode)
      ? this.gameDraft.layoutMode
      : getDefaultLayoutForCount(this.gameDraft.profileIds.length);

    const payload: GameConfig = {
      id: gameId,
      name,
      url,
      profileIds: [...this.gameDraft.profileIds],
      layoutMode,
      accentColor: this.gameDraft.accentColor,
    };
    if (this.gameDraft.maxProfiles !== undefined) {
      payload.maxProfiles = this.gameDraft.maxProfiles;
    }

    try {
      if (isNew) {
        await this.api.addGame(payload);
      } else {
        await this.api.updateGame(payload);
      }
      await this.closeModal();
    } catch (error) {
      this.showError(
        this.gameFormErrorEl,
        error instanceof Error ? error.message : 'Não foi possível salvar o jogo.',
      );
    }
  }

  private async handleDeleteGame(): Promise<void> {
    if (!this.state || !this.gameDraft?.id) return;
    if (this.state.config.games.length <= 1) return;

    this.hideError(this.gameFormErrorEl);
    try {
      const nextState = await this.api.deleteGame(this.gameDraft.id);
      const nextSelected =
        findActiveGame(nextState) ?? nextState.config.games[0];
      if (nextSelected) {
        this.loadGameDraft(nextSelected);
      } else {
        this.startNewGameDraft();
      }
      this.renderGamesEditor();
    } catch (error) {
      this.showError(
        this.gameFormErrorEl,
        error instanceof Error ? error.message : 'Não foi possível excluir o jogo.',
      );
    }
  }

  private async handleSaveProfiles(): Promise<void> {
    this.hideError(this.profilesFormErrorEl);

    const sanitized: ProfileConfig[] = [];
    for (const profile of this.profileDrafts) {
      const label = profile.label.trim();
      if (!label) {
        this.showError(
          this.profilesFormErrorEl,
          `O rótulo de ${profile.id} não pode ficar vazio.`,
        );
        return;
      }
      sanitized.push({
        ...profile,
        label,
      });
    }

    try {
      await this.api.updateProfiles(sanitized);
      await this.closeModal();
    } catch (error) {
      this.showError(
        this.profilesFormErrorEl,
        error instanceof Error ? error.message : 'Não foi possível salvar os perfis.',
      );
    }
  }

  private showError(el: HTMLElement, message: string): void {
    el.textContent = message;
    el.classList.remove('hidden');
  }

  private hideError(el: HTMLElement): void {
    el.textContent = '';
    el.classList.add('hidden');
  }
}

async function bootstrap(): Promise<void> {
  if (!window.idleViewer) {
    const layer = document.getElementById('panel-headers-layer');
    if (layer) {
      const msg = document.createElement('div');
      msg.className = 'form-error';
      msg.style.margin = '60px auto';
      msg.style.maxWidth = '460px';
      msg.textContent = 'API preload (window.idleViewer) não disponível.';
      layer.appendChild(msg);
    }
    return;
  }

  const controller = new IdleViewerController(window.idleViewer);
  await controller.init();
}

void bootstrap();
