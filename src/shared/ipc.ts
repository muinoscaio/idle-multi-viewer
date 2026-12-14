import type {
  AppConfig,
  GameConfig,
  LayoutMode,
  ProfileConfig,
  ProfileId,
  ViewerStateSnapshot,
} from './types';

export const IPC_CHANNELS = {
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
} as const;

export type IpcChannel = (typeof IPC_CHANNELS)[keyof typeof IPC_CHANNELS];

export interface IdleViewerApi {
  getState(): Promise<ViewerStateSnapshot>;
  onStateChanged(listener: (state: ViewerStateSnapshot) => void): () => void;
  switchGame(gameId: string): Promise<ViewerStateSnapshot>;
  setModalOpen(open: boolean): Promise<ViewerStateSnapshot>;
  setFocusedProfile(profileId: ProfileId | null): Promise<ViewerStateSnapshot>;
  setGameLayout(gameId: string, layoutMode: LayoutMode): Promise<ViewerStateSnapshot>;
  reloadPanel(gameId: string, profileId: ProfileId): Promise<void>;
  reloadActiveGame(): Promise<void>;
  hibernateInactiveGames(): Promise<number>;
  openProfileAccounts(profileId: string): Promise<void>;
  clearProfileSession(profileId: string): Promise<void>;
  setPanelZoom(
    gameId: string,
    profileId: ProfileId,
    zoomFactor: number,
  ): Promise<ViewerStateSnapshot>;
  setGameZoom(gameId: string, zoomFactor: number): Promise<ViewerStateSnapshot>;
  togglePanelMute(gameId: string, profileId: ProfileId): Promise<ViewerStateSnapshot>;
  toggleGlobalMute(): Promise<ViewerStateSnapshot>;
  openPanelDevTools(gameId: string, profileId: ProfileId): Promise<void>;
  focusPanelPopup(gameId: string, profileId: ProfileId): Promise<void>;
  recoverPanel(gameId: string, profileId: ProfileId): Promise<void>;
  saveConfig(config: AppConfig): Promise<ViewerStateSnapshot>;
  addGame(game: GameConfig): Promise<ViewerStateSnapshot>;
  updateGame(game: GameConfig): Promise<ViewerStateSnapshot>;
  deleteGame(gameId: string): Promise<ViewerStateSnapshot>;
  updateProfiles(profiles: ProfileConfig[]): Promise<ViewerStateSnapshot>;
}

declare global {
  interface Window {
    idleViewer?: IdleViewerApi;
  }
}
