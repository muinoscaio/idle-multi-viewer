import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
import type { IPC_CHANNELS as SharedIpcChannels, IdleViewerApi } from '../shared/ipc';
import type {
  AppConfig,
  GameConfig,
  LayoutMode,
  ProfileConfig,
  ProfileId,
  ViewerStateSnapshot,
} from '../shared/types';

// Sandbox preload scripts can only require("electron"), so keep channel
// literals inline while type-checking against src/shared/ipc.ts.
const IPC_CHANNELS: typeof SharedIpcChannels = {
  getState: 'idle-viewer:get-state',
  onStateChanged: 'idle-viewer:state-changed',
  switchGame: 'idle-viewer:switch-game',
  setModalOpen: 'idle-viewer:set-modal-open',
  setFocusedProfile: 'idle-viewer:set-focused-profile',
  setGameLayout: 'idle-viewer:set-game-layout',
  reloadPanel: 'idle-viewer:reload-panel',
  reloadActiveGame: 'idle-viewer:reload-active-game',
  hibernateInactiveGames: 'idle-viewer:hibernate-inactive-games',
  OPEN_PROFILE_ACCOUNTS: 'viewer:open-profile-accounts',
  CLEAR_PROFILE_SESSION: 'viewer:clear-profile-session',
  setPanelZoom: 'idle-viewer:set-panel-zoom',
  setGameZoom: 'idle-viewer:set-game-zoom',
  togglePanelMute: 'idle-viewer:toggle-panel-mute',
  toggleGlobalMute: 'idle-viewer:toggle-global-mute',
  openPanelDevTools: 'idle-viewer:open-panel-devtools',
  focusPanelPopup: 'idle-viewer:focus-panel-popup',
  recoverPanel: 'idle-viewer:recover-panel',
  saveConfig: 'idle-viewer:save-config',
  addGame: 'idle-viewer:add-game',
  updateGame: 'idle-viewer:update-game',
  deleteGame: 'idle-viewer:delete-game',
  updateProfiles: 'idle-viewer:update-profiles',
};

const api: IdleViewerApi = {
  getState(): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.getState);
  },

  onStateChanged(listener: (state: ViewerStateSnapshot) => void): () => void {
    const handler = (_event: IpcRendererEvent, state: ViewerStateSnapshot) => {
      listener(state);
    };
    ipcRenderer.on(IPC_CHANNELS.onStateChanged, handler);
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.onStateChanged, handler);
    };
  },

  switchGame(gameId: string): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.switchGame, gameId);
  },

  setModalOpen(open: boolean): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.setModalOpen, open);
  },

  setFocusedProfile(profileId: ProfileId | null): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.setFocusedProfile, profileId);
  },

  setGameLayout(gameId: string, layoutMode: LayoutMode): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.setGameLayout, gameId, layoutMode);
  },

  reloadPanel(gameId: string, profileId: ProfileId): Promise<void> {
    return ipcRenderer.invoke(IPC_CHANNELS.reloadPanel, gameId, profileId);
  },

  reloadActiveGame(): Promise<void> {
    return ipcRenderer.invoke(IPC_CHANNELS.reloadActiveGame);
  },

  hibernateInactiveGames(): Promise<number> {
    return ipcRenderer.invoke(IPC_CHANNELS.hibernateInactiveGames);
  },

  openProfileAccounts(profileId: string): Promise<void> {
    return ipcRenderer.invoke(IPC_CHANNELS.OPEN_PROFILE_ACCOUNTS, profileId);
  },

  clearProfileSession(profileId: string): Promise<void> {
    return ipcRenderer.invoke(IPC_CHANNELS.CLEAR_PROFILE_SESSION, profileId);
  },

  setPanelZoom(
    gameId: string,
    profileId: ProfileId,
    zoomFactor: number,
  ): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.setPanelZoom, gameId, profileId, zoomFactor);
  },

  setGameZoom(gameId: string, zoomFactor: number): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.setGameZoom, gameId, zoomFactor);
  },

  togglePanelMute(gameId: string, profileId: ProfileId): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.togglePanelMute, gameId, profileId);
  },

  toggleGlobalMute(): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.toggleGlobalMute);
  },

  openPanelDevTools(gameId: string, profileId: ProfileId): Promise<void> {
    return ipcRenderer.invoke(IPC_CHANNELS.openPanelDevTools, gameId, profileId);
  },

  focusPanelPopup(gameId: string, profileId: ProfileId): Promise<void> {
    return ipcRenderer.invoke(IPC_CHANNELS.focusPanelPopup, gameId, profileId);
  },

  recoverPanel(gameId: string, profileId: ProfileId): Promise<void> {
    return ipcRenderer.invoke(IPC_CHANNELS.recoverPanel, gameId, profileId);
  },

  saveConfig(config: AppConfig): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.saveConfig, config);
  },

  addGame(game: GameConfig): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.addGame, game);
  },

  updateGame(game: GameConfig): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.updateGame, game);
  },

  deleteGame(gameId: string): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.deleteGame, gameId);
  },

  updateProfiles(profiles: ProfileConfig[]): Promise<ViewerStateSnapshot> {
    return ipcRenderer.invoke(IPC_CHANNELS.updateProfiles, profiles);
  },
};

contextBridge.exposeInMainWorld('idleViewer', api);
