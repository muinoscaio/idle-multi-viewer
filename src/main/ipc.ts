import { ipcMain, type IpcMainInvokeEvent, type WebContents } from 'electron';
import { isValidHttpUrl, validateAndNormalizeConfig } from '../config/store';
import { IPC_CHANNELS, type IpcChannel } from '../shared/ipc';
import { LAYOUT_MODES, type AppConfig, type GameConfig, type LayoutMode, type ProfileConfig } from '../shared/types';
import type { PanelManager } from './views';

function requireValid(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isLayout(value: unknown): value is LayoutMode {
  return LAYOUT_MODES.some((mode) => mode === value);
}

function isGame(value: unknown): value is GameConfig {
  return isRecord(value) && isText(value.id) && isText(value.name) && isValidHttpUrl(value.url)
    && Array.isArray(value.profileIds) && value.profileIds.length > 0 && value.profileIds.every(isText)
    && isLayout(value.layoutMode)
    && (value.accentColor === undefined || isText(value.accentColor))
    && (value.maxProfiles === undefined
      || (typeof value.maxProfiles === 'number' && Number.isSafeInteger(value.maxProfiles) && value.maxProfiles >= 1));
}

function isProfile(value: unknown): value is ProfileConfig {
  return isRecord(value) && isText(value.id) && isText(value.label)
    && typeof value.partition === 'string' && value.partition.trim().startsWith('persist:')
    && isText(value.partition.trim().slice('persist:'.length))
    && (value.chromeProfileHint === undefined || isText(value.chromeProfileHint));
}

function validateProfiles(value: unknown): asserts value is ProfileConfig[] {
  requireValid(Array.isArray(value) && value.length > 0 && value.every(isProfile), 'Perfis inválidos');
  requireValid(new Set(value.map(({ id }) => id.trim())).size === value.length, 'IDs de perfil duplicados');
  requireValid(
    new Set(value.map(({ partition }) => partition.trim())).size === value.length,
    'Partições de perfil duplicadas',
  );
}

function zoom(value: unknown): number {
  requireValid(typeof value === 'number' && Number.isFinite(value) && value >= 0.25 && value <= 5,
    'O zoom deve ficar entre 0,25 e 5');
  return value;
}

type Handler = (...args: unknown[]) => unknown;

export function registerIpc(
  controls: WebContents,
  panels: PanelManager,
  persist: (config: AppConfig) => AppConfig,
): () => void {
  const channels: IpcChannel[] = [];
  const config = () => panels.snapshot.config;
  const handle = (channel: IpcChannel, handler: Handler): void => {
    ipcMain.handle(channel, (event: IpcMainInvokeEvent, ...args: unknown[]) => {
      requireValid(event.sender === controls && event.senderFrame === controls.mainFrame, 'Origem IPC inválida');
      return handler(...args);
    });
    channels.push(channel);
  };
  const state = (channel: IpcChannel, handler: Handler): void => {
    handle(channel, (...args) => {
      handler(...args);
      return panels.snapshot;
    });
  };
  const save = (next: AppConfig): void => panels.setConfig(persist(next));
  const game = (id: unknown): GameConfig => {
    const match = config().games.find((candidate) => candidate.id === id);
    requireValid(match, 'Jogo inválido');
    return match;
  };
  const profile = (target: GameConfig, id: unknown): string => {
    const match = target.profileIds.find((candidate) => candidate === id);
    requireValid(match, 'Perfil inválido para o jogo');
    return match;
  };
  const validateGameProfiles = (entry: GameConfig, profiles: ProfileConfig[]): void => {
    const ids = new Set(profiles.map(({ id }) => id.trim()));
    requireValid(entry.profileIds.every((id) => ids.has(id.trim())), 'O jogo contém um perfil inválido');
  };

  handle(IPC_CHANNELS.getState, () => panels.snapshot);
  state(IPC_CHANNELS.switchGame, (id) => save({ ...config(), activeGameId: game(id).id }));
  state(IPC_CHANNELS.setModalOpen, (open) => {
    requireValid(typeof open === 'boolean', 'Estado do modal inválido');
    panels.setModalOpen(open);
  });
  state(IPC_CHANNELS.setFocusedProfile, (id) => {
    panels.setFocusedProfile(id === null ? null : profile(game(config().activeGameId), id));
  });
  state(IPC_CHANNELS.setGameLayout, (id, layoutMode) => {
    const target = game(id);
    requireValid(isLayout(layoutMode), 'Layout inválido');
    const current = config();
    save({ ...current, games: current.games.map((entry) => entry === target ? { ...entry, layoutMode } : entry) });
  });

  const panelAction = (action: (gameId: string, profileId: string) => unknown): Handler => (gameId, profileId) => {
    const target = game(gameId);
    return action(target.id, profile(target, profileId));
  };
  handle(IPC_CHANNELS.reloadPanel, panelAction((id, pid) => panels.reloadPanel(id, pid)));
  handle(IPC_CHANNELS.reloadActiveGame, () => panels.reloadActiveGame());
  handle(IPC_CHANNELS.hibernateInactiveGames, () => panels.hibernateInactiveGames());
  handle(IPC_CHANNELS.OPEN_PROFILE_ACCOUNTS, (id) => {
    requireValid(isText(id), 'Perfil inválido');
    return panels.openProfileAccounts(id);
  });
  handle(IPC_CHANNELS.CLEAR_PROFILE_SESSION, (id) => {
    requireValid(isText(id), 'Perfil inválido');
    return panels.clearProfileSession(id);
  });
  state(IPC_CHANNELS.setPanelZoom, (id, pid, value) => {
    const target = game(id);
    panels.setPanelZoom(target.id, profile(target, pid), zoom(value));
  });
  state(IPC_CHANNELS.setGameZoom, (id, value) => panels.setGameZoom(game(id).id, zoom(value)));
  state(IPC_CHANNELS.togglePanelMute, panelAction((id, pid) => panels.togglePanelMute(id, pid)));
  state(IPC_CHANNELS.toggleGlobalMute, () => panels.toggleGlobalMute(persist));
  handle(IPC_CHANNELS.openPanelDevTools, panelAction((id, pid) => panels.openPanelDevTools(id, pid)));
  handle(IPC_CHANNELS.focusPanelPopup, panelAction((id, pid) => panels.focusPanelPopup(id, pid)));
  handle(IPC_CHANNELS.recoverPanel, panelAction((id, pid) => panels.recoverPanel(id, pid)));

  state(IPC_CHANNELS.saveConfig, (value) => {
    requireValid(isRecord(value) && value.version === 1 && typeof value.globalMuted === 'boolean',
      'Configuração inválida');
    validateProfiles(value.profiles);
    const games = value.games;
    requireValid(Array.isArray(games) && games.length > 0 && games.every(isGame), 'Jogos inválidos');
    const ids = new Set(games.map(({ id }) => id.trim()));
    requireValid(ids.size === games.length, 'IDs de jogo duplicados');
    requireValid(isText(value.activeGameId) && ids.has(value.activeGameId.trim()), 'Jogo ativo inválido');
    for (const entry of games) validateGameProfiles(entry, value.profiles);
    save(validateAndNormalizeConfig(value));
  });
  state(IPC_CHANNELS.addGame, (value) => {
    requireValid(isGame(value), 'Jogo inválido');
    const current = config();
    requireValid(!current.games.some(({ id }) => id === value.id.trim()), 'Já existe um jogo com esse ID');
    validateGameProfiles(value, current.profiles);
    save({ ...current, games: [...current.games, value] });
  });
  state(IPC_CHANNELS.updateGame, (value) => {
    requireValid(isGame(value), 'Jogo inválido');
    const target = game(value.id.trim());
    const current = config();
    validateGameProfiles(value, current.profiles);
    save({ ...current, games: current.games.map((entry) => entry === target ? value : entry) });
  });
  state(IPC_CHANNELS.deleteGame, (id) => {
    const target = game(id);
    const current = config();
    requireValid(current.games.length > 1, 'Mantenha pelo menos um jogo cadastrado');
    save({ ...current, games: current.games.filter((entry) => entry !== target) });
  });
  state(IPC_CHANNELS.updateProfiles, (value) => {
    validateProfiles(value);
    save({ ...config(), profiles: value });
  });

  return () => {
    for (const channel of channels) ipcMain.removeHandler(channel);
  };
}
