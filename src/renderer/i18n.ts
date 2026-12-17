import type { HunteraHuntEndReason } from '../shared/huntera.js';
import type { AppLanguage, LayoutMode } from '../shared/types.js';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface RendererTranslations {
  htmlLang: string;
  langShort: string;
  langNative: string;
  nextLangTooltip: string;

  // Top bar
  livesTabName: string;
  livesTabTooltipIdle: string;
  livesTabTooltipOpen: (count: number) => string;
  tabsLeftTitle: string;
  tabsRightTitle: string;
  exitFocus: string;
  exitFocusTitle: string;
  layoutTitleFixed: (full: string) => string;
  layoutTitleSwitch: (full: string) => string;
  reloadAllTitle: string;
  zoomOutTitle: string;
  zoomResetTitle: string;
  zoomInTitle: string;
  soundLabel: string;
  mutedLabel: string;
  globalMuteTitleOn: string;
  globalMuteTitleOff: string;
  ramLabel: string;
  ramTitle: string;
  hideTrayTitle: string;
  themeToLightTitle: string;
  themeToDarkTitle: string;
  settingsLabel: string;
  settingsTitle: string;
  gameLivesBtn: string;
  gameLivesSearching: string;
  gameLivesBtnTitle: (gameName: string) => string;
  gameTabTitle: (gameName: string, count: number, shortcut: string) => string;
  profileToggleLastTitle: (label: string) => string;
  profileToggleMaxTitle: (label: string, max: number) => string;
  profileToggleOffTitle: (label: string, gameName: string) => string;
  profileToggleOnTitle: (label: string, gameName: string) => string;

  // Updater
  updateChecking: string;
  updateCheckingTitle: string;
  updateDownloadingTitle: (ver: string, pct: number) => string;
  updateInstall: (ver: string) => string;
  updateInstallTitle: string;
  updateAvailable: (ver: string) => string;
  updateAvailableTitle: (ver: string) => string;
  updateAvailableToast: (ver: string) => string;
  topUpdateAvailable: (ver: string) => string;
  topUpdateDownloading: (pct: number) => string;
  topUpdateInstall: (ver: string) => string;
  updateCurrentTitle: (ver: string) => string;
  checkUpdatesBtn: string;
  checkUpdatesChecking: string;
  checkUpdatesDownloading: (pct: number) => string;
  checkUpdatesAvailable: (ver: string) => string;
  checkUpdatesTitle: string;

  // Layout names
  layouts: Record<LayoutMode, { short: string; full: string }>;

  // Lives toolbar & workspace
  livesLoadOnline: string;
  livesLoadOnlineSearching: string;
  livesLoadOnlineTitle: string;
  livesChannelsBtn: string;
  livesChannelsLiveBtn: (count: number) => string;
  livesBackToLives: string;
  livesChannelsTitle: string;
  livesModeHidden: string;
  livesModeHiddenTitle: string;
  livesModeMini: string;
  livesModeMiniTitle: string;
  livesModeGrid: string;
  livesModeGridTitle: string;
  livesLowQualityTitle: string;
  livesMuteAll: string;
  livesMuteAllTitle: string;
  livesCloseAll: string;
  livesCloseAllTitle: string;
  livesTwitchLogin: string;
  livesKickLogin: string;
  livesSessionProfile: (idx: number) => string;
  livesSessionIsolated: string;
  livesMaxOption: (n: number) => string;
  livesCatalogTitle: string;
  livesCatalogSubtitleHtml: string;
  livesRefreshList: string;
  livesAddPlaceholder: string;
  livesAddBtn: string;
  livesAddBtnTitle: string;
  livesChannelsSectionTitle: string;
  livesRunningHiddenTitle: (count: number) => string;
  livesRunningMiniTitle: (count: number) => string;
  livesRunningHiddenSubtitle: string;
  livesRunningMiniSubtitle: string;
  livesStatusLoading: string;
  livesStatusError: string;
  livesStatusPlayingMuted: string;
  livesStatusPlayingSound: string;
  livesStatusPlayerMuted: string;
  livesStatusPaused: string;
  livesStatusLoadingMuted: string;
  livesViewChat: string;
  livesClose: string;
  livesOpenExternal: string;
  livesOpenChannel: string;
  livesAlreadyOpen: string;

  // External browser mode card
  externalBadge: string;
  externalDescFarm: string;
  externalDescGeneric: string;
  externalLaunchSingle: (tag: string) => string;
  externalLaunchGrid: (layoutShort: string, count: number) => string;
  externalNormalWindow: string;
  externalNormalWindowTitle: string;
  externalConfigProfiles: string;
  externalConfigProfilesTitle: string;
  externalOpenOnly: (tag: string, hint: string) => string;
  externalOpenOnlyTitle: (gameName: string, label: string, hint: string) => string;
  externalHint: string;
  externalSwitchEmbedded: string;

  // Panel headers
  panelStatusError: string;
  panelStatusLoading: string;
  panelStatusConnected: string;
  panelCrashed: string;
  panelLoadError: string;
  panelRecover: string;
  panelRecoverTitle: string;
  panelPopup: string;
  panelPopupTitle: string;
  panelZoomOutTitle: string;
  panelZoomResetTitle: string;
  panelZoomInTitle: string;
  panelUnmuteTitle: string;
  panelMuteGlobalTitle: string;
  panelMuteTitle: string;
  panelReloadTitle: string;
  panelOpenExternalTitle: string;
  panelRestoreGridTitle: string;
  panelMaximizeTitle: string;
  panelDevToolsTitle: string;
  panelCloseProfileTitle: (label: string) => string;

  // Settings Modal
  modalTitle: string;
  modalCloseTitle: string;
  tabGames: string;
  tabProfiles: string;
  tabExtensions: string;
  langSwitchTitle: string;

  // Games tab
  gamesSidebarTitle: string;
  btnAddGame: string;
  fieldGameName: string;
  fieldGameNamePlaceholder: string;
  fieldAccentColor: string;
  fieldGameUrl: string;
  fieldGameUrlPlaceholder: string;
  fieldDefaultLayout: string;
  fieldLaunchMode: string;
  launchModeEmbedded: string;
  launchModeExternal: string;
  fieldSelectedScreens: string;
  fieldParticipatingProfiles: string;
  profilesCountSummary: (n: number) => string;
  maxProfilesLimit: (n: number) => string;
  btnDeleteGame: string;
  deleteGameSaveFirst: string;
  deleteGameKeepOne: string;
  deleteGameTitle: string;
  btnCancel: string;
  btnSave: string;

  // Profiles tab
  profilesInfoHtml: string;
  traySettingHtml: string;
  profileNameLabel: (id: string) => string;
  profileBrowserLabel: string;
  profileBrowserIsolated: string;
  profileBrowserCustom: (hint: string) => string;
  profileOpenBrowser: string;
  profileOpenBrowserTitle: string;
  profileClearSession: string;
  profileClearConfirm: (label: string) => string;
  btnSaveProfiles: string;

  // Extensions tab
  extensionsInfoHtml: string;
  btnExtInstallArchive: string;
  btnExtInstallFolder: string;
  extensionsEmpty: string;
  extStatusError: string;
  extStatusActive: string;
  extStatusLimited: string;
  extStatusPaused: string;
  extCompatWarning: (apis: string[]) => string;
  extBtnSwitchToGames: string;
  extBtnPause: string;
  extBtnEnable: string;
  extBtnRemove: string;
  extRemoveConfirm: (name: string) => string;
  extOpenPopupIn: string;
  extOpenPopupTitle: (name: string, profileLabel: string) => string;
  extOpenPopupError: (name: string) => string;

  // Huntera Eco Mode
  hunteraEcoBtn: string;
  hunteraEcoBtnTitle: string;
  hunteraEcoExitBtn: string;
  hunteraEcoExitBtnTitle: string;
  hunteraEcoConnecting: string;
  hunteraEcoConnected: string;
  hunteraEcoAuthRequired: string;
  hunteraEcoChallengeRequired: string;
  hunteraEcoSuperseded: string;
  hunteraEcoError: string;
  hunteraEcoSelectCharTitle: string;
  hunteraEcoSelectCharHint: string;
  hunteraEcoOpenGameBtn: string;
  hunteraEcoReconnectBtn: string;
  hunteraEcoAlertsOn: string;
  hunteraEcoAlertsOff: string;
  hunteraEcoAlertsTitle: string;
  hunteraEcoTvBtn: string;
  hunteraEcoTvTitle: string;
  hunteraEcoSecAnalyzer: string;
  hunteraEcoSecVitals: string;
  hunteraEcoSecPreys: string;
  hunteraEcoSecImbuements: string;
  hunteraEcoSecBestiary: string;
  hunteraEcoSecParty: string;
  hunteraEcoSecAlerts: string;
  hunteraEcoWaitingData: string;
  hunteraEcoNoPreys: string;
  hunteraEcoNoImbuements: string;
  hunteraEcoNoBestiary: string;
  hunteraEcoTopLoot: string;
  hunteraEcoTopSupplies: string;
  hunteraEcoSecSupplies: string;
  hunteraEcoSecSkills: string;
  hunteraEcoNoSupplies: string;
  hunteraEcoNextLevel: string;
  hunteraEcoAllBtn: string;
  hunteraEcoAllExitBtn: string;
  hunteraEcoAlertsCfgBtn: string;
  hunteraEcoCity: string;
  hunteraEcoDead: string;
  hunteraEcoTraining: string;
  hunteraEcoLastHunt: string;
  hunteraEcoReason: string;
  hunteraEcoLikelyReason: string;
  hunteraEcoLocalAnalyzer: string;
  hunteraEcoEndReasons: Record<HunteraHuntEndReason, string>;
  hunteraEcoHunting: string;
  hunteraEcoRamSaved: string;

  // Validation & toasts
  toastKeepOneProfile: string;
  toastMaxProfiles: (max: number) => string;
  toastRamHibernated: (count: number) => string;
  toastRamNone: string;
  errGameNameRequired: string;
  errInvalidUrl: string;
  errSelectOneProfile: string;
  errSaveGame: string;
  errDeleteGame: string;
  errEmptyProfileLabel: (id: string) => string;
  errSaveProfiles: string;
  errThemeToggle: string;
  errLanguageToggle: string;
  toastLanguageChanged: (nativeName: string) => string;
  tabRemoveTitle: (gameName: string) => string;
  confirmDeleteTitle: (gameName: string) => string;
  confirmDeleteBodyHtml: (gameName: string, profileCount: number) => string;
  confirmDeleteClearDataHtml: (host: string) => string;
  confirmDeleteBtn: string;
  toastGameRemoved: (gameName: string) => string;
  toastGameRemovedAndCleared: (gameName: string) => string;
  metricsDiskShort: (hubDisk: string) => string;
  metricsTooltip: (info: {
    appCpu: string;
    sysCpu: number | null;
    appRam: string;
    procs: number;
    sysUsed: string;
    sysTotal: string;
    sysPct: number;
    hubDisk: string;
    diskFree: string | null;
  }) => string;
  metricsToast: (info: {
    appCpu: string;
    sysCpu: number | null;
    appRam: string;
    sysPct: number;
    hubDisk: string;
    diskFree: string | null;
  }) => string;
  tabMetricsActiveLabel: (tabName: string, cpu: string, ram: string) => string;
  tabMetricsTooltip: (tabName: string, cpu: string, ram: string, active: boolean) => string;
  panelMetricsTooltip: (label: string, cpu: string, ram: string) => string;
  tabMetricsIdleSuffix: string;
  metricsModalTitle: string;
  metricsModalSubtitle: string;
  metricsModalSummaryHub: string;
  metricsModalSummarySystem: string;
  metricsModalSummaryDisk: string;
  metricsModalByTabHeading: string;
  metricsModalUnloaded: string;
  metricsModalExternal: string;
  metricsModalProcesses: (n: number) => string;
  metricsModalRefresh: string;
  metricsModalClose: string;
}

export const TRANSLATIONS: Record<AppLanguage, RendererTranslations> = {
  'pt-BR': {
    htmlLang: 'pt-BR',
    langShort: 'PT',
    langNative: 'Português (BR)',
    nextLangTooltip: 'Idioma: Português (BR) — clique para alternar (PT / EN / ES)',

    livesTabName: 'Lives',
    livesTabTooltipIdle: 'Central de Lives — Twitch e Kick (Ctrl+0)',
    livesTabTooltipOpen: (n) => `Central de Lives — ${n} live(s) aberta(s) (Ctrl+0)`,
    tabsLeftTitle: 'Abas à esquerda',
    tabsRightTitle: 'Abas à direita',
    exitFocus: 'Sair Foco',
    exitFocusTitle: 'Sair do modo maximizado (Esc)',
    layoutTitleFixed: (full) => `Layout fixo: ${full}`,
    layoutTitleSwitch: (full) => `Disposição das telas: ${full}. Clique para alternar.`,
    reloadAllTitle: 'Recarregar telas — atualiza todas as janelas do jogo ativo',
    zoomOutTitle: 'Diminuir zoom de todas as telas',
    zoomResetTitle: 'Zoom global — clique para voltar para 100%',
    zoomInTitle: 'Aumentar zoom de todas as telas',
    soundLabel: 'Som',
    mutedLabel: 'Mudo',
    globalMuteTitleOn: 'Som global silenciado — clique para ativar o áudio de todas as telas',
    globalMuteTitleOff: 'Som global — clique para silenciar o áudio de todas as telas',
    ramLabel: 'Limpar Cache',
    ramTitle: 'Limpar cache temporário de RAM e disco (NÃO pausa nem fecha nenhum jogo ou live, mantém todos os logins)',
    hideTrayTitle: 'Minimizar para a bandeja — esconde a janela mantendo jogos e lives rodando em segundo plano',
    themeToLightTitle: 'Alternar tema — mudar para modo claro',
    themeToDarkTitle: 'Alternar tema — mudar para modo escuro',
    settingsLabel: 'Configurar',
    settingsTitle: 'Configurar — gerenciar Jogos, Perfis, Extensões, Idioma e Bandeja',
    gameLivesBtn: 'Lives',
    gameLivesSearching: 'Buscando...',
    gameLivesBtnTitle: (name) => `Buscar e abrir lives parceiras ao vivo de ${name} na aba Lives`,
    gameTabTitle: (name, count, sc) => `${name} — ${count} tela(s)${sc}`,
    profileToggleLastTitle: (label) => `${label} (mantenha pelo menos 1 perfil ativo neste jogo)`,
    profileToggleMaxTitle: (label, max) => `${label} (limite de ${max} perfil(is) neste jogo)`,
    profileToggleOffTitle: (label, gameName) => `Desligar ${label} em ${gameName}`,
    profileToggleOnTitle: (label, gameName) => `Ligar ${label} em ${gameName}`,

    updateChecking: '...',
    updateCheckingTitle: 'Verificando atualizações no GitHub...',
    updateDownloadingTitle: (ver, pct) => `Baixando v${ver} (${pct}%)...`,
    updateInstall: (ver) => `Instalar v${ver}`,
    updateInstallTitle: 'Atualização baixada — clique para instalar',
    updateAvailable: (ver) => `Atualizar v${ver}`,
    updateAvailableTitle: (ver) => `Nova versão v${ver} disponível no GitHub — clique para baixar e atualizar`,
    updateAvailableToast: (ver) => `Nova versão v${ver} disponível! Clique no botão verde "Atualizar v${ver}" no topo.`,
    topUpdateAvailable: (ver) => `Atualizar v${ver}`,
    topUpdateDownloading: (pct) => `Baixando ${pct}%`,
    topUpdateInstall: (ver) => `Instalar v${ver}`,
    updateCurrentTitle: (ver) => `Idle Multi-Viewer v${ver} — clique para verificar atualizações`,
    checkUpdatesBtn: '↻ Verificar atualizações',
    checkUpdatesChecking: 'Verificando...',
    checkUpdatesDownloading: (pct) => `Baixando ${pct}%`,
    checkUpdatesAvailable: (ver) => `⬇ Nova v${ver}`,
    checkUpdatesTitle: 'Verificar se há nova versão disponível no GitHub',

    layouts: {
      'grid-2x2': { short: '2×2', full: 'Grid 2×2' },
      'three-wide': { short: '2+1', full: '2 em cima + 1 largo' },
      'three-centered': { short: '3C', full: '2 em cima + 1 centralizado' },
      'single-full': { short: '1×1', full: 'Tela Cheia' },
      'single-quadrant': { short: '¼', full: 'Quadrante 1/4' },
    },

    livesLoadOnline: 'Carregar Lives Online',
    livesLoadOnlineSearching: 'Buscando lives...',
    livesLoadOnlineTitle: 'Validar login e abrir automaticamente as lives parceiras ao vivo distribuídas entre jogos e plataformas',
    livesChannelsBtn: 'Canais',
    livesChannelsLiveBtn: (n) => `Canais (${n} live)`,
    livesBackToLives: 'Voltar às lives',
    livesChannelsTitle: 'Ver todos os canais parceiros detectados e adicionar canais manuais',
    livesModeHidden: '🙈 Oculto',
    livesModeHiddenTitle: 'Modo Oculto: as lives continuam rodando em segundo plano sem vídeo na tela',
    livesModeMini: '◳ Mini',
    livesModeMiniTitle: 'Modo Mini Cantinho: quadros bem pequenos no cantinho inferior direito',
    livesModeGrid: '⊞ Grade',
    livesModeGridTitle: 'Modo Grade: lives grandes lado a lado',
    livesLowQualityTitle: 'Qualidade econômica (160p) na Twitch e Kick para gastar menos RAM, CPU e banda',
    livesMuteAll: 'Mutar todas',
    livesMuteAllTitle: 'Silenciar todas as lives no aplicativo (mantém o player rodando)',
    livesCloseAll: 'Fechar todas',
    livesCloseAllTitle: 'Fechar todas as lives abertas e liberar RAM (mantém logins)',
    livesTwitchLogin: 'Entrar Twitch',
    livesKickLogin: 'Entrar Kick',
    livesSessionProfile: (idx) => `Sessão: P${idx}`,
    livesSessionIsolated: 'Sessão: Isolada',
    livesMaxOption: (n) => `Máx: ${n}`,
    livesCatalogTitle: 'Central de Lives',
    livesCatalogSubtitleHtml:
      'As lives abrem <strong>silenciadas no app</strong> (em <strong>Oculto</strong> ou <strong>Mini Cantinho</strong>). Clique em <strong>⛶</strong> para tela cheia ou <strong>↗</strong> para abrir no navegador.',
    livesRefreshList: '↻ Atualizar lista',
    livesAddPlaceholder: 'Abrir canal manual ou URL (ex: twitch.tv/canal ou kick.com/canal)',
    livesAddBtn: '+ Abrir canal',
    livesAddBtnTitle: 'Abrir canal na aba Lives',
    livesChannelsSectionTitle: 'Canais parceiros e favoritos',
    livesRunningHiddenTitle: (n) => `🙈 ${n} live(s) rodando ocultas em segundo plano`,
    livesRunningMiniTitle: (n) => `◳ ${n} live(s) no Modo Mini Cantinho`,
    livesRunningHiddenSubtitle:
      'Nenhum vídeo aparece na tela — as transmissões seguem abertas em segundo plano. Clique em "Ver / Chat" para expandir qualquer uma.',
    livesRunningMiniSubtitle:
      'Os mini-players estão encaixados no cantinho inferior direito. Troque para "Oculto" se não quiser nem ver o vídeo na tela.',
    livesStatusLoading: 'Carregando...',
    livesStatusError: '⚠ Erro na página',
    livesStatusPlayingMuted: '🟢 Rodando · App mudo',
    livesStatusPlayingSound: '🟢 Rodando com som',
    livesStatusPlayerMuted: '🟡 Mutado no site — clique em ⛶',
    livesStatusPaused: '🟠 Pausado / precisa de ação — clique em ⛶',
    livesStatusLoadingMuted: '🔇 App mudo · carregando...',
    livesViewChat: '⛶ Ver / Chat',
    livesClose: 'Fechar',
    livesOpenExternal: 'Abrir no navegador',
    livesOpenChannel: 'Abrir',
    livesAlreadyOpen: 'Aberta',

    externalBadge: 'Chrome / Edge Oficial',
    externalDescFarm:
      'O Farm Ricochet usa Login com Google ou Ronin Wallet — e o Google bloqueia login dentro de apps Electron. Por isso ele abre em janelas limpas e isoladas do seu Chrome ou Edge oficial (perfis P1–P4 separados), onde Google e Ronin funcionam nativamente.',
    externalDescGeneric:
      'Este jogo está configurado para abrir em janelas limpas e isoladas do seu Chrome ou Edge oficial (perfis P1–P4 separados), garantindo compatibilidade nativa com Login Google e extensões do navegador.',
    externalLaunchSingle: (tag) => `▶ Jogar no Chrome/Edge (${tag})`,
    externalLaunchGrid: (layout, count) => `▶ Abrir grade ${layout} no Chrome/Edge (${count} perfis)`,
    externalNormalWindow: '🌐 Janela normal (extensões)',
    externalNormalWindowTitle: 'Abre janela completa com barra de extensões (útil para instalar Ronin Wallet)',
    externalConfigProfiles: '⚙ Perfis Chrome/Edge',
    externalConfigProfilesTitle: 'Escolher se cada perfil usa pasta isolada ou um perfil já existente do seu Chrome/Edge',
    externalOpenOnly: (tag, hint) => `↗ Abrir só ${tag}${hint}`,
    externalOpenOnlyTitle: (gameName, label, hint) =>
      `Abrir ${gameName} com ${label}${hint ? ` (${hint})` : ' (perfil isolado)'}`,
    externalHint:
      'Dica: se uma janela desse perfil já estiver aberta, feche-a antes para o Chrome/Edge aplicar a nova posição da grade.',
    externalSwitchEmbedded: 'Abrir dentro do hub (Electron)',

    panelStatusError: 'Painel encerrado com erro',
    panelStatusLoading: 'Carregando...',
    panelStatusConnected: 'Conectado',
    panelCrashed: 'Processo encerrado',
    panelLoadError: 'Erro ao carregar',
    panelRecover: 'Recuperar',
    panelRecoverTitle: 'Recuperar e recarregar esta tela',
    panelPopup: 'Popup',
    panelPopupTitle: 'Focar janela popup aberta por este perfil',
    panelZoomOutTitle: 'Diminuir zoom desta tela',
    panelZoomResetTitle: 'Resetar zoom desta tela (100%)',
    panelZoomInTitle: 'Aumentar zoom desta tela',
    panelUnmuteTitle: 'Ativar som deste perfil',
    panelMuteGlobalTitle: 'Áudio global silenciado (clique para silenciar este perfil individualmente)',
    panelMuteTitle: 'Silenciar este perfil',
    panelReloadTitle: 'Recarregar esta tela',
    panelOpenExternalTitle: 'Abrir este perfil no Chrome/Edge oficial (isolado — para Login Google)',
    panelRestoreGridTitle: 'Restaurar grade (Esc)',
    panelMaximizeTitle: 'Maximizar esta tela',
    panelDevToolsTitle: 'Abrir DevTools desta tela',
    panelCloseProfileTitle: (label) => `Desligar ${label} neste jogo`,

    modalTitle: 'Configurações',
    modalCloseTitle: 'Fechar (Esc)',
    tabGames: 'Jogos',
    tabProfiles: 'Perfis',
    tabExtensions: 'Extensões',
    langSwitchTitle: 'Idioma da interface',

    gamesSidebarTitle: 'Jogos cadastrados',
    btnAddGame: '+ Novo Jogo',
    fieldGameName: 'Nome do jogo',
    fieldGameNamePlaceholder: 'Ex.: PokeIdle',
    fieldAccentColor: 'Cor de destaque',
    fieldGameUrl: 'URL do jogo (HTTP/HTTPS)',
    fieldGameUrlPlaceholder: 'https://exemplo.com/',
    fieldDefaultLayout: 'Layout padrão',
    fieldLaunchMode: 'Modo de abertura',
    launchModeEmbedded: 'Dentro do hub (Electron)',
    launchModeExternal: 'Chrome/Edge oficial em grade (Google / Ronin)',
    fieldSelectedScreens: 'Telas selecionadas',
    fieldParticipatingProfiles: 'Perfis participantes',
    profilesCountSummary: (n) => (n === 1 ? '1 perfil ativo' : `${n} perfis ativos`),
    maxProfilesLimit: (n) =>
      n === 1
        ? 'Limite de 1 conta (regra oficial do jogo)'
        : `Limite de ${n} contas (regra oficial do jogo)`,
    btnDeleteGame: 'Excluir jogo',
    deleteGameSaveFirst: 'Salve o jogo antes de excluí-lo',
    deleteGameKeepOne: 'Mantenha pelo menos 1 jogo cadastrado',
    deleteGameTitle: 'Excluir este jogo',
    btnCancel: 'Cancelar',
    btnSave: 'Salvar',

    profilesInfoHtml:
      'Cada perfil utiliza uma sessão persistente e totalmente isolada (<code>persist:profile-1</code> a <code>persist:profile-4</code>) dentro do hub.<br /><strong>Modo Chrome/Edge (Login Google / Ronin):</strong> escolha abaixo se cada perfil abre numa <strong>pasta isolada do hub</strong> ou se usa um <strong>perfil já existente do seu Chrome/Edge</strong> (via <code>--profile-directory</code> oficial, sem copiar cookies).',
    traySettingHtml:
      '<strong>Minimizar para a bandeja ao fechar (X)</strong> — mantém seus jogos idle e lives rodando em segundo plano (clique direito no ícone da bandeja → <em>Sair completamente</em> para encerrar).',
    profileNameLabel: (id) => `Nome do ${id}`,
    profileBrowserLabel: 'Perfil no Chrome/Edge (Modo Externo)',
    profileBrowserIsolated: 'Perfil isolado do hub (padrão)',
    profileBrowserCustom: (hint) => `Perfil configurado: ${hint}`,
    profileOpenBrowser: 'Abrir no Chrome/Edge',
    profileOpenBrowserTitle: 'Abrir o jogo ativo usando este perfil no Chrome/Edge oficial',
    profileClearSession: 'Limpar sessão',
    profileClearConfirm: (label) =>
      `Limpar a sessão de "${label}"? Isso encerra os logins e apaga os dados locais dos sites deste perfil.`,
    btnSaveProfiles: 'Salvar Perfis',

    extensionsInfoHtml:
      'Carregue extensões do Chrome diretamente nos perfis isolados do hub (<code>P1–P4</code>), como carteiras (ex.: <strong>Ronin Wallet</strong>) ou utilitários, usando um pacote <code>.crx</code> / <code>.zip</code> ou pasta descompactada (com <code>manifest.json</code>).<br /><em>Nota:</em> o Electron suporta a maioria das APIs padrão de extensões; se alguma extensão exigir APIs exclusivas do Chrome, use o botão <strong>🌐 Janela normal (extensões)</strong> no Modo Chrome/Edge.',
    btnExtInstallArchive: '+ Instalar .crx / .zip',
    btnExtInstallFolder: '+ Instalar pasta (manifest.json)',
    extensionsEmpty:
      'Nenhuma extensão instalada ainda. Clique em "+ Instalar .crx / .zip" ou "+ Instalar pasta" acima para adicionar extensões como carteiras ou utilitários nos seus perfis.',
    extStatusError: 'Erro ao carregar',
    extStatusActive: 'Ativa',
    extStatusLimited: 'Requer Chrome/Edge',
    extStatusPaused: 'Pausada',
    extCompatWarning: (apis) =>
      `Usa APIs exclusivas do Chrome (${apis.join(', ')}) não suportadas pelo Electron. Para funcionar sem tela em branco ou erros (ex.: MetaMask), mude o jogo para "Chrome/Edge oficial" em Configurações → Jogos e instale pela Chrome Web Store.`,
    extBtnSwitchToGames: 'Abrir aba Jogos →',
    extBtnPause: 'Pausar',
    extBtnEnable: 'Ativar',
    extBtnRemove: 'Remover',
    extRemoveConfirm: (name) => `Remover a extensão "${name}" de todos os perfis?`,
    extOpenPopupIn: 'Abrir popup em:',
    extOpenPopupTitle: (name, label) => `Abrir "${name}" na sessão de ${label}`,
    extOpenPopupError: (name) => `Não foi possível abrir o popup de ${name}.`,

    hunteraEcoBtn: '⚡ Eco',
    hunteraEcoBtnTitle: 'Ativar Modo Economia do Huntera — fecha a aba do navegador (poupa CPU/RAM) e mostra painel ao vivo de XP/h, Profit/h, stamina, preys, imbuements e alertas',
    hunteraEcoExitBtn: '▶ Abrir jogo',
    hunteraEcoExitBtnTitle: 'Sair do Modo Economia e reabrir o navegador do Huntera neste perfil',
    hunteraEcoConnecting: 'Conectando ao Huntera...',
    hunteraEcoConnected: 'Modo Economia ativo',
    hunteraEcoAuthRequired: 'Login necessário no Huntera',
    hunteraEcoChallengeRequired: 'Verificação anti-bot (Turnstile)',
    hunteraEcoSuperseded: 'Conectado em outro lugar',
    hunteraEcoError: 'Erro na conexão',
    hunteraEcoSelectCharTitle: 'Escolha o personagem para acompanhar',
    hunteraEcoSelectCharHint: 'Conexão somente leitura via sessão do perfil (sem navegador aberto).',
    hunteraEcoOpenGameBtn: '▶ Abrir navegador do jogo',
    hunteraEcoReconnectBtn: '↻ Reconectar',
    hunteraEcoAlertsOn: '🔔 Alertas ON',
    hunteraEcoAlertsOff: '🔕 Alertas OFF',
    hunteraEcoAlertsTitle: 'Avisos nativos de morte, caçada parada, stamina baixa, prey ou imbuement acabando',
    hunteraEcoTvBtn: '📺 Stamina ×1.5 (só no jogo)',
    hunteraEcoTvTitle: 'O bônus de +50% stamina do Huntera exige a janela da live aberta dentro do navegador do jogo (bônus de loot/follow da Twitch vinculada continuam ativos no Modo Economia)',
    hunteraEcoSecAnalyzer: 'Hunt Analyzer',
    hunteraEcoSecVitals: 'Status & Stamina',
    hunteraEcoSecPreys: 'Preys ativas',
    hunteraEcoSecImbuements: 'Imbuements',
    hunteraEcoSecBestiary: 'Bestiário da caçada',
    hunteraEcoSecParty: 'Party (DPS / Cura)',
    hunteraEcoSecAlerts: 'Últimos alertas',
    hunteraEcoWaitingData: 'Aguardando telemetria ao vivo do servidor...',
    hunteraEcoNoPreys: 'Nenhuma prey ativa.',
    hunteraEcoNoImbuements: 'Nenhum imbuement equipado.',
    hunteraEcoNoBestiary: 'Entre numa caçada para ver o bestiário dos monstros dela.',
    hunteraEcoTopLoot: 'Principais loots',
    hunteraEcoTopSupplies: 'Principais gastos (supplies)',
    hunteraEcoSecSupplies: 'Mochila & Supplies',
    hunteraEcoSecSkills: 'Skills & Magic',
    hunteraEcoNoSupplies: 'Nenhum supply na satchel.',
    hunteraEcoNextLevel: 'próx. lv',
    hunteraEcoAllBtn: '⚡ Eco todos',
    hunteraEcoAllExitBtn: '▶ Abrir todos',
    hunteraEcoAlertsCfgBtn: '🔔 Alertas & Discord',
    hunteraEcoCity: 'Cidade / Fora de hunt',
    hunteraEcoDead: 'Morto — abra o jogo para reviver',
    hunteraEcoTraining: 'Treinando / Fora de hunt',
    hunteraEcoLastHunt: 'Última hunt',
    hunteraEcoReason: 'Motivo',
    hunteraEcoLikelyReason: 'Motivo provável',
    hunteraEcoLocalAnalyzer: 'Contagem local desde que o Eco conectou (loot a preço de NPC, sem descontar supplies).',
    hunteraEcoEndReasons: {
      left: 'saiu da hunt',
      died: 'morreu',
      stamina: 'stamina acabou',
      session: 'sessão grátis acabou',
      gold: 'gold acabando',
      capacity: 'capacidade/mochila cheia',
      party: 'party voltou',
      loggedOut: 'conexão caiu',
    },
    hunteraEcoHunting: 'Caçando',
    hunteraEcoRamSaved: 'Navegador suspenso · somente leitura',

    toastKeepOneProfile: 'Mantenha pelo menos 1 perfil ativo (ou remova o jogo em Configurar).',
    toastMaxProfiles: (max) => `Este jogo permite no máximo ${max} perfil(is).`,
    toastRamHibernated: (count) => `Cache limpo em ${count} sessões sem pausar nenhum jogo ou live.`,
    toastRamNone: 'Cache já está limpo.',
    errGameNameRequired: 'Informe um nome para o jogo.',
    errInvalidUrl: 'Informe uma URL válida começando com http:// ou https://.',
    errSelectOneProfile: 'Selecione pelo menos 1 perfil.',
    errSaveGame: 'Não foi possível salvar o jogo.',
    errDeleteGame: 'Não foi possível excluir o jogo.',
    errEmptyProfileLabel: (id) => `O rótulo de ${id} não pode ficar vazio.`,
    errSaveProfiles: 'Não foi possível salvar os perfis.',
    errThemeToggle: 'Erro ao alternar tema.',
    errLanguageToggle: 'Erro ao alterar idioma.',
    toastLanguageChanged: (name) => `Idioma alterado para ${name}.`,
    tabRemoveTitle: (name) => `Remover aba ${name}`,
    confirmDeleteTitle: (name) => `Remover "${name}"?`,
    confirmDeleteBodyHtml: (name, count) =>
      `Você está prestes a remover a aba <strong>${escapeHtml(name)}</strong> (${count} tela(s) configurada(s)) da barra superior.<br /><br />• A aba, o layout e a seleção de perfis deste jogo serão removidos do hub (as telas abertas serão fechadas para liberar RAM).<br />• Por padrão, <strong>seus perfis (P1–P4) e logins salvos NÃO são apagados</strong> — se adicionar este jogo de novo depois, suas sessões continuam lá.`,
    confirmDeleteClearDataHtml: (host) =>
      `<strong>Também apagar logins e dados salvos deste jogo</strong> (cookies e save local de <code>${escapeHtml(host)}</code> nos perfis P1–P4). <em>Seus outros jogos não serão afetados.</em>`,
    confirmDeleteBtn: 'Sim, remover aba',
    toastGameRemoved: (name) => `Aba "${name}" removida.`,
    toastGameRemovedAndCleared: (name) => `Aba "${name}" removida e logins/dados do jogo apagados.`,
    metricsDiskShort: (hubDisk) => `Disco ${hubDisk}`,
    metricsTooltip: ({ appCpu, sysCpu, appRam, procs, sysUsed, sysTotal, sysPct, hubDisk, diskFree }) =>
      [
        `CPU do Hub: ${appCpu}${sysCpu !== null ? ` · PC: ${sysCpu}%` : ''}`,
        `RAM do Hub: ${appRam} (${procs} processos)`,
        `RAM do PC: ${sysUsed} / ${sysTotal} (${sysPct}%)`,
        `Dados do Hub em disco: ${hubDisk}`,
        diskFree ? `Espaço livre no disco: ${diskFree}` : null,
        'Clique para ver o consumo separado por aba e perfil',
      ]
        .filter(Boolean)
        .join('\n'),
    metricsToast: ({ appCpu, sysCpu, appRam, sysPct, hubDisk, diskFree }) =>
      `CPU: ${appCpu}${sysCpu !== null ? ` (PC ${sysCpu}%)` : ''} · RAM: ${appRam} (PC ${sysPct}%) · Disco: ${hubDisk}${diskFree ? ` (${diskFree} livres)` : ''}`,
    tabMetricsActiveLabel: (tabName, cpu, ram) => `${tabName}: ${ram} · ${cpu}`,
    tabMetricsTooltip: (tabName, cpu, ram, active) =>
      active
        ? `Consumo desta aba (${tabName}): CPU ${cpu} · RAM ${ram}\nClique para abrir o detalhamento por aba e perfil`
        : `${tabName}: sem processos ativos (0 MB)\nClique para abrir o detalhamento por aba`,
    panelMetricsTooltip: (label, cpu, ram) => `${label} — CPU ${cpu} · RAM ${ram}`,
    tabMetricsIdleSuffix: '0 MB (não aberta)',
    metricsModalTitle: 'Consumo por Aba e Perfil',
    metricsModalSubtitle: 'Acompanhe em tempo real quanto de CPU e RAM cada jogo, perfil (P1–P4) e live está consumindo.',
    metricsModalSummaryHub: 'Hub (total)',
    metricsModalSummarySystem: 'Computador',
    metricsModalSummaryDisk: 'Disco',
    metricsModalByTabHeading: 'Consumo separado por aba',
    metricsModalUnloaded: 'Não aberta',
    metricsModalExternal: 'Navegador externo',
    metricsModalProcesses: (n) => (n === 1 ? '1 processo' : `${n} processos`),
    metricsModalRefresh: '↻ Atualizar',
    metricsModalClose: 'Fechar',
  },

  en: {
    htmlLang: 'en',
    langShort: 'EN',
    langNative: 'English',
    nextLangTooltip: 'Language: English — click to switch (PT / EN / ES)',

    livesTabName: 'Lives',
    livesTabTooltipIdle: 'Streams Hub — Twitch & Kick (Ctrl+0)',
    livesTabTooltipOpen: (n) => `Streams Hub — ${n} open stream(s) (Ctrl+0)`,
    tabsLeftTitle: 'Scroll tabs left',
    tabsRightTitle: 'Scroll tabs right',
    exitFocus: 'Exit Focus',
    exitFocusTitle: 'Exit maximized view (Esc)',
    layoutTitleFixed: (full) => `Fixed layout: ${full}`,
    layoutTitleSwitch: (full) => `Screen layout: ${full}. Click to switch.`,
    reloadAllTitle: 'Reload screens — refresh all panels of the active game',
    zoomOutTitle: 'Zoom out all screens',
    zoomResetTitle: 'Global zoom — click to reset to 100%',
    zoomInTitle: 'Zoom in all screens',
    soundLabel: 'Sound',
    mutedLabel: 'Muted',
    globalMuteTitleOn: 'Global audio muted — click to unmute all screens',
    globalMuteTitleOff: 'Global audio — click to mute all screens',
    ramLabel: 'Clear Cache',
    ramTitle: 'Clear temporary RAM & disk caches (does NOT pause or close any game or stream; keeps all logins)',
    hideTrayTitle: 'Minimize to system tray — hides the window while keeping games and streams running',
    themeToLightTitle: 'Switch theme — change to light mode',
    themeToDarkTitle: 'Switch theme — change to dark mode',
    settingsLabel: 'Settings',
    settingsTitle: 'Settings — manage Games, Profiles, Extensions, Language & Tray',
    gameLivesBtn: 'Lives',
    gameLivesSearching: 'Loading...',
    gameLivesBtnTitle: (name) => `Find and open live partner streams for ${name} in the Lives tab`,
    gameTabTitle: (name, count, sc) => `${name} — ${count} screen(s)${sc}`,
    profileToggleLastTitle: (label) => `${label} (keep at least 1 active profile for this game)`,
    profileToggleMaxTitle: (label, max) => `${label} (limit of ${max} profile(s) for this game)`,
    profileToggleOffTitle: (label, gameName) => `Turn off ${label} in ${gameName}`,
    profileToggleOnTitle: (label, gameName) => `Turn on ${label} in ${gameName}`,

    updateChecking: '...',
    updateCheckingTitle: 'Checking for updates on GitHub...',
    updateDownloadingTitle: (ver, pct) => `Downloading v${ver} (${pct}%)...`,
    updateInstall: (ver) => `Install v${ver}`,
    updateInstallTitle: 'Update downloaded — click to install',
    updateAvailable: (ver) => `Update v${ver}`,
    updateAvailableTitle: (ver) => `New version v${ver} available on GitHub — click to download & update`,
    updateAvailableToast: (ver) => `New version v${ver} available! Click the green "Update v${ver}" button at the top.`,
    topUpdateAvailable: (ver) => `Update v${ver}`,
    topUpdateDownloading: (pct) => `Downloading ${pct}%`,
    topUpdateInstall: (ver) => `Install v${ver}`,
    updateCurrentTitle: (ver) => `Idle Multi-Viewer v${ver} — click to check for updates`,
    checkUpdatesBtn: '↻ Check for updates',
    checkUpdatesChecking: 'Checking...',
    checkUpdatesDownloading: (pct) => `Downloading ${pct}%`,
    checkUpdatesAvailable: (ver) => `⬇ New v${ver}`,
    checkUpdatesTitle: 'Check if a new release is available on GitHub',

    layouts: {
      'grid-2x2': { short: '2×2', full: '2×2 Grid' },
      'three-wide': { short: '2+1', full: '2 Top + 1 Wide' },
      'three-centered': { short: '3C', full: '2 Top + 1 Centered' },
      'single-full': { short: '1×1', full: 'Full Screen' },
      'single-quadrant': { short: '¼', full: '1/4 Quadrant' },
    },

    livesLoadOnline: 'Load Live Streams',
    livesLoadOnlineSearching: 'Searching streams...',
    livesLoadOnlineTitle: 'Verify login and automatically open live partner streams across games & platforms',
    livesChannelsBtn: 'Channels',
    livesChannelsLiveBtn: (n) => `Channels (${n} live)`,
    livesBackToLives: 'Back to streams',
    livesChannelsTitle: 'View all detected partner channels and add manual channels',
    livesModeHidden: '🙈 Hidden',
    livesModeHiddenTitle: 'Hidden mode: streams keep running in background without showing video',
    livesModeMini: '◳ Mini',
    livesModeMiniTitle: 'Mini Corner mode: compact tiles in the bottom-right corner',
    livesModeGrid: '⊞ Grid',
    livesModeGridTitle: 'Grid mode: large side-by-side streams',
    livesLowQualityTitle: 'Data saver quality (160p) on Twitch & Kick to use less RAM, CPU & bandwidth',
    livesMuteAll: 'Mute all',
    livesMuteAllTitle: 'Mute all streams in the app (keeps players running)',
    livesCloseAll: 'Close all',
    livesCloseAllTitle: 'Close all open streams and free RAM (keeps logins)',
    livesTwitchLogin: 'Twitch Login',
    livesKickLogin: 'Kick Login',
    livesSessionProfile: (idx) => `Session: P${idx}`,
    livesSessionIsolated: 'Session: Isolated',
    livesMaxOption: (n) => `Max: ${n}`,
    livesCatalogTitle: 'Streams Hub',
    livesCatalogSubtitleHtml:
      'Streams open <strong>muted in the app</strong> (in <strong>Hidden</strong> or <strong>Mini Corner</strong> mode). Click <strong>⛶</strong> for fullscreen or <strong>↗</strong> to open in your browser.',
    livesRefreshList: '↻ Refresh list',
    livesAddPlaceholder: 'Open channel or URL (e.g. twitch.tv/channel or kick.com/channel)',
    livesAddBtn: '+ Open channel',
    livesAddBtnTitle: 'Open channel in the Lives tab',
    livesChannelsSectionTitle: 'Partner & favorite channels',
    livesRunningHiddenTitle: (n) => `🙈 ${n} stream(s) running hidden in background`,
    livesRunningMiniTitle: (n) => `◳ ${n} stream(s) in Mini Corner Mode`,
    livesRunningHiddenSubtitle:
      'No video is shown on screen — streams stay open in the background. Click "View / Chat" to expand any stream.',
    livesRunningMiniSubtitle:
      'Mini-players are docked in the bottom-right corner. Switch to "Hidden" if you prefer no visible video at all.',
    livesStatusLoading: 'Loading...',
    livesStatusError: '⚠ Page error',
    livesStatusPlayingMuted: '🟢 Playing · App muted',
    livesStatusPlayingSound: '🟢 Playing with sound',
    livesStatusPlayerMuted: '🟡 Muted on site — click ⛶',
    livesStatusPaused: '🟠 Paused / needs action — click ⛶',
    livesStatusLoadingMuted: '🔇 App muted · loading...',
    livesViewChat: '⛶ View / Chat',
    livesClose: 'Close',
    livesOpenExternal: 'Open in browser',
    livesOpenChannel: 'Open',
    livesAlreadyOpen: 'Open',

    externalBadge: 'Official Chrome / Edge',
    externalDescFarm:
      'Farm Ricochet uses Google Sign-In or Ronin Wallet — and Google blocks sign-in inside Electron apps. That is why it launches in clean, isolated windows of your official Chrome or Edge browser (separate P1–P4 profiles), where Google and Ronin work natively.',
    externalDescGeneric:
      'This game is set to launch in clean, isolated windows of your official Chrome or Edge browser (separate P1–P4 profiles), ensuring native support for Google Sign-In and browser extensions.',
    externalLaunchSingle: (tag) => `▶ Play in Chrome/Edge (${tag})`,
    externalLaunchGrid: (layout, count) => `▶ Open ${layout} grid in Chrome/Edge (${count} profiles)`,
    externalNormalWindow: '🌐 Normal window (extensions)',
    externalNormalWindowTitle: 'Opens a full browser window with the extensions bar (handy for installing Ronin Wallet)',
    externalConfigProfiles: '⚙ Chrome/Edge Profiles',
    externalConfigProfilesTitle: 'Choose whether each profile uses an isolated folder or an existing Chrome/Edge profile',
    externalOpenOnly: (tag, hint) => `↗ Open only ${tag}${hint}`,
    externalOpenOnlyTitle: (gameName, label, hint) =>
      `Open ${gameName} with ${label}${hint ? ` (${hint})` : ' (isolated profile)'}`,
    externalHint:
      'Tip: if a window for this profile is already open, close it first so Chrome/Edge applies the new grid position.',
    externalSwitchEmbedded: 'Open inside hub (Electron)',

    panelStatusError: 'Panel closed with error',
    panelStatusLoading: 'Loading...',
    panelStatusConnected: 'Connected',
    panelCrashed: 'Process crashed',
    panelLoadError: 'Failed to load',
    panelRecover: 'Recover',
    panelRecoverTitle: 'Recover and reload this panel',
    panelPopup: 'Popup',
    panelPopupTitle: 'Focus popup window opened by this profile',
    panelZoomOutTitle: 'Zoom out this panel',
    panelZoomResetTitle: 'Reset panel zoom (100%)',
    panelZoomInTitle: 'Zoom in this panel',
    panelUnmuteTitle: 'Unmute this profile',
    panelMuteGlobalTitle: 'Global audio is muted (click to mute this profile individually)',
    panelMuteTitle: 'Mute this profile',
    panelReloadTitle: 'Reload this panel',
    panelOpenExternalTitle: 'Open this profile in official Chrome/Edge (isolated — for Google Sign-In)',
    panelRestoreGridTitle: 'Restore grid (Esc)',
    panelMaximizeTitle: 'Maximize this panel',
    panelDevToolsTitle: 'Open DevTools for this panel',
    panelCloseProfileTitle: (label) => `Disable ${label} in this game`,

    modalTitle: 'Settings',
    modalCloseTitle: 'Close (Esc)',
    tabGames: 'Games',
    tabProfiles: 'Profiles',
    tabExtensions: 'Extensions',
    langSwitchTitle: 'Interface language',

    gamesSidebarTitle: 'Saved games',
    btnAddGame: '+ New Game',
    fieldGameName: 'Game name',
    fieldGameNamePlaceholder: 'e.g. PokeIdle',
    fieldAccentColor: 'Accent color',
    fieldGameUrl: 'Game URL (HTTP/HTTPS)',
    fieldGameUrlPlaceholder: 'https://example.com/',
    fieldDefaultLayout: 'Default layout',
    fieldLaunchMode: 'Launch mode',
    launchModeEmbedded: 'Inside hub (Electron)',
    launchModeExternal: 'Official Chrome/Edge grid (Google / Ronin)',
    fieldSelectedScreens: 'Selected screens',
    fieldParticipatingProfiles: 'Active profiles',
    profilesCountSummary: (n) => (n === 1 ? '1 active profile' : `${n} active profiles`),
    maxProfilesLimit: (n) =>
      n === 1
        ? '1 account limit (official game rule)'
        : `${n} accounts limit (official game rule)`,
    btnDeleteGame: 'Delete game',
    deleteGameSaveFirst: 'Save the game before deleting it',
    deleteGameKeepOne: 'Keep at least 1 game saved',
    deleteGameTitle: 'Delete this game',
    btnCancel: 'Cancel',
    btnSave: 'Save',

    profilesInfoHtml:
      'Each profile uses a persistent, fully isolated session (<code>persist:profile-1</code> through <code>persist:profile-4</code>) inside the hub.<br /><strong>Chrome/Edge Mode (Google Sign-In / Ronin):</strong> choose below whether each profile opens in an <strong>isolated hub folder</strong> or uses an <strong>existing Chrome/Edge profile</strong> (via official <code>--profile-directory</code>, without copying cookies).',
    traySettingHtml:
      '<strong>Minimize to system tray on close (X)</strong> — keeps your idle games and streams running in the background (right-click tray icon → <em>Quit completely</em> to exit).',
    profileNameLabel: (id) => `Name for ${id}`,
    profileBrowserLabel: 'Chrome/Edge Profile (External Mode)',
    profileBrowserIsolated: 'Isolated hub profile (default)',
    profileBrowserCustom: (hint) => `Configured profile: ${hint}`,
    profileOpenBrowser: 'Open in Chrome/Edge',
    profileOpenBrowserTitle: 'Open the active game with this profile in official Chrome/Edge',
    profileClearSession: 'Clear session',
    profileClearConfirm: (label) =>
      `Clear session for "${label}"? This signs out and removes local site data for this profile.`,
    btnSaveProfiles: 'Save Profiles',

    extensionsInfoHtml:
      'Load Chrome extensions directly into the isolated hub profiles (<code>P1–P4</code>), such as wallets (e.g. <strong>Ronin Wallet</strong>) or utilities, from a <code>.crx</code> / <code>.zip</code> archive or unpacked folder (containing <code>manifest.json</code>).<br /><em>Note:</em> Electron supports most standard extension APIs; if an extension needs Chrome-exclusive APIs, use <strong>🌐 Normal window (extensions)</strong> in Chrome/Edge Mode.',
    btnExtInstallArchive: '+ Install .crx / .zip',
    btnExtInstallFolder: '+ Install folder (manifest.json)',
    extensionsEmpty:
      'No extensions installed yet. Click "+ Install .crx / .zip" or "+ Install folder" above to add wallets or browser utilities to your profiles.',
    extStatusError: 'Load error',
    extStatusActive: 'Active',
    extStatusLimited: 'Needs Chrome/Edge',
    extStatusPaused: 'Paused',
    extCompatWarning: (apis) =>
      `Uses Chrome-exclusive APIs (${apis.join(', ')}) that Electron does not implement. To avoid a blank screen or crashes (e.g. MetaMask), switch the game to "Official Chrome/Edge" in Settings → Games and install it from the Chrome Web Store.`,
    extBtnSwitchToGames: 'Open Games tab →',
    extBtnPause: 'Pause',
    extBtnEnable: 'Enable',
    extBtnRemove: 'Remove',
    extRemoveConfirm: (name) => `Remove extension "${name}" from all profiles?`,
    extOpenPopupIn: 'Open popup in:',
    extOpenPopupTitle: (name, label) => `Open "${name}" in ${label}'s session`,
    extOpenPopupError: (name) => `Could not open popup for ${name}.`,

    hunteraEcoBtn: '⚡ Eco',
    hunteraEcoBtnTitle: 'Enable Huntera Eco Mode — suspends the game browser (saves CPU/RAM) and shows live XP/h, Profit/h, stamina, preys, imbuements & alerts',
    hunteraEcoExitBtn: '▶ Open game',
    hunteraEcoExitBtnTitle: 'Exit Eco Mode and reopen the Huntera browser panel for this profile',
    hunteraEcoConnecting: 'Connecting to Huntera...',
    hunteraEcoConnected: 'Eco Mode active',
    hunteraEcoAuthRequired: 'Huntera sign-in required',
    hunteraEcoChallengeRequired: 'Anti-bot check (Turnstile)',
    hunteraEcoSuperseded: 'Connected elsewhere',
    hunteraEcoError: 'Connection error',
    hunteraEcoSelectCharTitle: 'Choose character to monitor',
    hunteraEcoSelectCharHint: 'Read-only connection using this profile session (browser closed).',
    hunteraEcoOpenGameBtn: '▶ Open game browser',
    hunteraEcoReconnectBtn: '↻ Reconnect',
    hunteraEcoAlertsOn: '🔔 Alerts ON',
    hunteraEcoAlertsOff: '🔕 Alerts OFF',
    hunteraEcoAlertsTitle: 'OS notifications for death, stopped hunt, low stamina, prey or imbuement ending',
    hunteraEcoTvBtn: '📺 Stamina ×1.5 (in-browser)',
    hunteraEcoTvTitle: 'Huntera +50% stamina bonus requires the Twitch embed open inside the game browser (linked Twitch broadcast/follow loot bonuses remain active in Eco Mode)',
    hunteraEcoSecAnalyzer: 'Hunt Analyzer',
    hunteraEcoSecVitals: 'Vitals & Stamina',
    hunteraEcoSecPreys: 'Active Preys',
    hunteraEcoSecImbuements: 'Imbuements',
    hunteraEcoSecBestiary: 'Hunt Bestiary',
    hunteraEcoSecParty: 'Party (DPS / Healing)',
    hunteraEcoSecAlerts: 'Recent Alerts',
    hunteraEcoWaitingData: 'Waiting for live server telemetry...',
    hunteraEcoNoPreys: 'No active preys.',
    hunteraEcoNoImbuements: 'No active imbuements.',
    hunteraEcoNoBestiary: 'Enter a hunt to view its monster bestiary progress.',
    hunteraEcoTopLoot: 'Top loot',
    hunteraEcoTopSupplies: 'Top supplies',
    hunteraEcoSecSupplies: 'Backpack & Supplies',
    hunteraEcoSecSkills: 'Skills & Magic',
    hunteraEcoNoSupplies: 'No supplies in satchel.',
    hunteraEcoNextLevel: 'next lv',
    hunteraEcoAllBtn: '⚡ Eco all',
    hunteraEcoAllExitBtn: '▶ Open all',
    hunteraEcoAlertsCfgBtn: '🔔 Alerts & Discord',
    hunteraEcoCity: 'City / Idle',
    hunteraEcoDead: 'Dead — open the game to revive',
    hunteraEcoTraining: 'Training / Not hunting',
    hunteraEcoLastHunt: 'Last hunt',
    hunteraEcoReason: 'Reason',
    hunteraEcoLikelyReason: 'Likely reason',
    hunteraEcoLocalAnalyzer: 'Counted locally since Eco connected (loot at NPC price, supplies not deducted).',
    hunteraEcoEndReasons: {
      left: 'left the hunt',
      died: 'died',
      stamina: 'stamina ran out',
      session: 'free session ended',
      gold: 'gold running low',
      capacity: 'capacity/backpack full',
      party: 'party went back',
      loggedOut: 'connection dropped',
    },
    hunteraEcoHunting: 'Hunting',
    hunteraEcoRamSaved: 'Browser suspended · read-only',

    toastKeepOneProfile: 'Keep at least 1 active profile (or remove the game in Settings).',
    toastMaxProfiles: (max) => `This game allows at most ${max} profile(s).`,
    toastRamHibernated: (count) => `Cleared caches across ${count} sessions without pausing any game or stream.`,
    toastRamNone: 'Caches are already clean.',
    errGameNameRequired: 'Please enter a game name.',
    errInvalidUrl: 'Please enter a valid URL starting with http:// or https://.',
    errSelectOneProfile: 'Select at least 1 profile.',
    errSaveGame: 'Could not save the game.',
    errDeleteGame: 'Could not delete the game.',
    errEmptyProfileLabel: (id) => `Label for ${id} cannot be empty.`,
    errSaveProfiles: 'Could not save profiles.',
    errThemeToggle: 'Failed to switch theme.',
    errLanguageToggle: 'Failed to change language.',
    toastLanguageChanged: (name) => `Language changed to ${name}.`,
    tabRemoveTitle: (name) => `Remove ${name} tab`,
    confirmDeleteTitle: (name) => `Remove "${name}"?`,
    confirmDeleteBodyHtml: (name, count) =>
      `You are about to remove the <strong>${escapeHtml(name)}</strong> tab (${count} configured screen(s)) from the top bar.<br /><br />• The tab, layout, and active profile selection for this game will be removed from the hub (open screens will close to free RAM).<br />• By default, <strong>your profiles (P1–P4) and saved logins are NOT deleted</strong> — if you add this game again later, your sessions remain intact.`,
    confirmDeleteClearDataHtml: (host) =>
      `<strong>Also delete saved logins and local data for this game</strong> (cookies &amp; local save for <code>${escapeHtml(host)}</code> across P1–P4). <em>Your other games will not be affected.</em>`,
    confirmDeleteBtn: 'Yes, remove tab',
    toastGameRemoved: (name) => `Removed "${name}" tab.`,
    toastGameRemovedAndCleared: (name) => `Removed "${name}" tab and cleared its saved data.`,
    metricsDiskShort: (hubDisk) => `Disk ${hubDisk}`,
    metricsTooltip: ({ appCpu, sysCpu, appRam, procs, sysUsed, sysTotal, sysPct, hubDisk, diskFree }) =>
      [
        `Hub CPU: ${appCpu}${sysCpu !== null ? ` · PC: ${sysCpu}%` : ''}`,
        `Hub RAM: ${appRam} (${procs} processes)`,
        `System RAM: ${sysUsed} / ${sysTotal} (${sysPct}%)`,
        `Hub disk usage: ${hubDisk}`,
        diskFree ? `Free disk space: ${diskFree}` : null,
        'Click to view per-tab and per-profile usage',
      ]
        .filter(Boolean)
        .join('\n'),
    metricsToast: ({ appCpu, sysCpu, appRam, sysPct, hubDisk, diskFree }) =>
      `CPU: ${appCpu}${sysCpu !== null ? ` (PC ${sysCpu}%)` : ''} · RAM: ${appRam} (PC ${sysPct}%) · Disk: ${hubDisk}${diskFree ? ` (${diskFree} free)` : ''}`,
    tabMetricsActiveLabel: (tabName, cpu, ram) => `${tabName}: ${ram} · ${cpu}`,
    tabMetricsTooltip: (tabName, cpu, ram, active) =>
      active
        ? `This tab (${tabName}): CPU ${cpu} · RAM ${ram}\nClick to view full per-tab breakdown`
        : `${tabName}: no active processes (0 MB)\nClick to view full per-tab breakdown`,
    panelMetricsTooltip: (label, cpu, ram) => `${label} — CPU ${cpu} · RAM ${ram}`,
    tabMetricsIdleSuffix: '0 MB (not opened)',
    metricsModalTitle: 'Usage by Tab & Profile',
    metricsModalSubtitle: 'Real-time CPU and RAM usage for every game tab, profile (P1–P4), and open live stream.',
    metricsModalSummaryHub: 'Hub (total)',
    metricsModalSummarySystem: 'System',
    metricsModalSummaryDisk: 'Disk',
    metricsModalByTabHeading: 'Per-tab breakdown',
    metricsModalUnloaded: 'Not opened',
    metricsModalExternal: 'External browser',
    metricsModalProcesses: (n) => (n === 1 ? '1 process' : `${n} processes`),
    metricsModalRefresh: '↻ Refresh',
    metricsModalClose: 'Close',
  },

  es: {
    htmlLang: 'es',
    langShort: 'ES',
    langNative: 'Español',
    nextLangTooltip: 'Idioma: Español — haz clic para cambiar (PT / EN / ES)',

    livesTabName: 'Directos',
    livesTabTooltipIdle: 'Central de Directos — Twitch y Kick (Ctrl+0)',
    livesTabTooltipOpen: (n) => `Central de Directos — ${n} directo(s) abierto(s) (Ctrl+0)`,
    tabsLeftTitle: 'Desplazar pestañas a la izquierda',
    tabsRightTitle: 'Desplazar pestañas a la derecha',
    exitFocus: 'Salir Enfoque',
    exitFocusTitle: 'Salir del modo maximizado (Esc)',
    layoutTitleFixed: (full) => `Diseño fijo: ${full}`,
    layoutTitleSwitch: (full) => `Diseño de pantallas: ${full}. Haz clic para cambiar.`,
    reloadAllTitle: 'Recargar pantallas — actualiza todas las ventanas del juego activo',
    zoomOutTitle: 'Alejar zoom de todas las pantallas',
    zoomResetTitle: 'Zoom global — haz clic para restablecer a 100%',
    zoomInTitle: 'Acercar zoom de todas las pantallas',
    soundLabel: 'Sonido',
    mutedLabel: 'Silencio',
    globalMuteTitleOn: 'Audio global silenciado — haz clic para activar el audio de todas las pantallas',
    globalMuteTitleOff: 'Audio global — haz clic para silenciar el audio de todas las pantallas',
    ramLabel: 'Limpiar Caché',
    ramTitle: 'Limpiar caché temporal de RAM y disco (NO pausa ni cierra ningún juego o directo; mantiene tus sesiones)',
    hideTrayTitle: 'Minimizar a la bandeja — oculta la ventana manteniendo juegos y directos activos',
    themeToLightTitle: 'Cambiar tema — pasar a modo claro',
    themeToDarkTitle: 'Cambiar tema — pasar a modo oscuro',
    settingsLabel: 'Ajustes',
    settingsTitle: 'Ajustes — gestionar Juegos, Perfiles, Extensiones, Idioma y Bandeja',
    gameLivesBtn: 'Directos',
    gameLivesSearching: 'Buscando...',
    gameLivesBtnTitle: (name) => `Buscar y abrir directos asociados en vivo de ${name} en la pestaña Directos`,
    gameTabTitle: (name, count, sc) => `${name} — ${count} pantalla(s)${sc}`,
    profileToggleLastTitle: (label) => `${label} (mantén al menos 1 perfil activo en este juego)`,
    profileToggleMaxTitle: (label, max) => `${label} (límite de ${max} perfil(es) en este juego)`,
    profileToggleOffTitle: (label, gameName) => `Desactivar ${label} en ${gameName}`,
    profileToggleOnTitle: (label, gameName) => `Activar ${label} en ${gameName}`,

    updateChecking: '...',
    updateCheckingTitle: 'Buscando actualizaciones en GitHub...',
    updateDownloadingTitle: (ver, pct) => `Descargando v${ver} (${pct}%)...`,
    updateInstall: (ver) => `Instalar v${ver}`,
    updateInstallTitle: 'Actualización descargada — haz clic para instalar',
    updateAvailable: (ver) => `Actualizar v${ver}`,
    updateAvailableTitle: (ver) => `Nueva versión v${ver} disponible en GitHub — haz clic para descargar y actualizar`,
    updateAvailableToast: (ver) => `¡Nueva versión v${ver} disponible! Haz clic en el botón verde "Actualizar v${ver}" arriba.`,
    topUpdateAvailable: (ver) => `Actualizar v${ver}`,
    topUpdateDownloading: (pct) => `Descargando ${pct}%`,
    topUpdateInstall: (ver) => `Instalar v${ver}`,
    updateCurrentTitle: (ver) => `Idle Multi-Viewer v${ver} — haz clic para buscar actualizaciones`,
    checkUpdatesBtn: '↻ Buscar actualizaciones',
    checkUpdatesChecking: 'Buscando...',
    checkUpdatesDownloading: (pct) => `Descargando ${pct}%`,
    checkUpdatesAvailable: (ver) => `⬇ Nueva v${ver}`,
    checkUpdatesTitle: 'Comprobar si hay una nueva versión disponible en GitHub',

    layouts: {
      'grid-2x2': { short: '2×2', full: 'Cuadrícula 2×2' },
      'three-wide': { short: '2+1', full: '2 arriba + 1 ancho' },
      'three-centered': { short: '3C', full: '2 arriba + 1 centrado' },
      'single-full': { short: '1×1', full: 'Pantalla Completa' },
      'single-quadrant': { short: '¼', full: 'Cuadrante 1/4' },
    },

    livesLoadOnline: 'Cargar Directos Online',
    livesLoadOnlineSearching: 'Buscando directos...',
    livesLoadOnlineTitle: 'Validar sesión y abrir automáticamente los directos asociados en vivo entre juegos y plataformas',
    livesChannelsBtn: 'Canales',
    livesChannelsLiveBtn: (n) => `Canales (${n} en vivo)`,
    livesBackToLives: 'Volver a directos',
    livesChannelsTitle: 'Ver todos los canales asociados detectados y añadir canales manuales',
    livesModeHidden: '🙈 Oculto',
    livesModeHiddenTitle: 'Modo Oculto: los directos siguen activos en segundo plano sin video en pantalla',
    livesModeMini: '◳ Mini',
    livesModeMiniTitle: 'Modo Mini Esquina: recuadros compactos en la esquina inferior derecha',
    livesModeGrid: '⊞ Cuadrícula',
    livesModeGridTitle: 'Modo Cuadrícula: directos grandes lado a lado',
    livesLowQualityTitle: 'Calidad económica (160p) en Twitch y Kick para ahorrar RAM, CPU y ancho de banda',
    livesMuteAll: 'Silenciar todo',
    livesMuteAllTitle: 'Silenciar todos los directos en la app (mantiene el reproductor activo)',
    livesCloseAll: 'Cerrar todos',
    livesCloseAllTitle: 'Cerrar todos los directos abiertos y liberar RAM (mantiene sesiones)',
    livesTwitchLogin: 'Entrar Twitch',
    livesKickLogin: 'Entrar Kick',
    livesSessionProfile: (idx) => `Sesión: P${idx}`,
    livesSessionIsolated: 'Sesión: Aislada',
    livesMaxOption: (n) => `Máx: ${n}`,
    livesCatalogTitle: 'Central de Directos',
    livesCatalogSubtitleHtml:
      'Los directos se abren <strong>silenciados en la app</strong> (en <strong>Oculto</strong> o <strong>Mini Esquina</strong>). Haz clic en <strong>⛶</strong> para pantalla completa o <strong>↗</strong> para abrir en el navegador.',
    livesRefreshList: '↻ Actualizar lista',
    livesAddPlaceholder: 'Abrir canal manual o URL (ej.: twitch.tv/canal o kick.com/canal)',
    livesAddBtn: '+ Abrir canal',
    livesAddBtnTitle: 'Abrir canal en la pestaña Directos',
    livesChannelsSectionTitle: 'Canales asociados y favoritos',
    livesRunningHiddenTitle: (n) => `🙈 ${n} directo(s) activos en segundo plano`,
    livesRunningMiniTitle: (n) => `◳ ${n} directo(s) en Modo Mini Esquina`,
    livesRunningHiddenSubtitle:
      'No se muestra video en pantalla — los directos siguen abiertos en segundo plano. Haz clic en "Ver / Chat" para expandir cualquiera.',
    livesRunningMiniSubtitle:
      'Los mini-reproductores están en la esquina inferior derecha. Cambia a "Oculto" si no quieres ver el video en pantalla.',
    livesStatusLoading: 'Cargando...',
    livesStatusError: '⚠ Error en la página',
    livesStatusPlayingMuted: '🟢 Activo · App silenciada',
    livesStatusPlayingSound: '🟢 Activo con sonido',
    livesStatusPlayerMuted: '🟡 Silenciado en el sitio — haz clic en ⛶',
    livesStatusPaused: '🟠 Pausado / requiere acción — haz clic en ⛶',
    livesStatusLoadingMuted: '🔇 App silenciada · cargando...',
    livesViewChat: '⛶ Ver / Chat',
    livesClose: 'Cerrar',
    livesOpenExternal: 'Abrir en navegador',
    livesOpenChannel: 'Abrir',
    livesAlreadyOpen: 'Abierto',

    externalBadge: 'Chrome / Edge Oficial',
    externalDescFarm:
      'Farm Ricochet usa Inicio de Sesión con Google o Ronin Wallet — y Google bloquea el acceso dentro de apps Electron. Por eso se abre en ventanas limpias y aisladas de tu Chrome o Edge oficial (perfiles P1–P4 separados), donde Google y Ronin funcionan de forma nativa.',
    externalDescGeneric:
      'Este juego está configurado para abrirse en ventanas limpias y aisladas de tu Chrome o Edge oficial (perfiles P1–P4 separados), garantizando compatibilidad nativa con Google y extensiones del navegador.',
    externalLaunchSingle: (tag) => `▶ Jugar en Chrome/Edge (${tag})`,
    externalLaunchGrid: (layout, count) => `▶ Abrir cuadrícula ${layout} en Chrome/Edge (${count} perfiles)`,
    externalNormalWindow: '🌐 Ventana normal (extensiones)',
    externalNormalWindowTitle: 'Abre una ventana completa con barra de extensiones (útil para instalar Ronin Wallet)',
    externalConfigProfiles: '⚙ Perfiles Chrome/Edge',
    externalConfigProfilesTitle: 'Elige si cada perfil usa una carpeta aislada o un perfil existente de tu Chrome/Edge',
    externalOpenOnly: (tag, hint) => `↗ Abrir solo ${tag}${hint}`,
    externalOpenOnlyTitle: (gameName, label, hint) =>
      `Abrir ${gameName} con ${label}${hint ? ` (${hint})` : ' (perfil aislado)'}`,
    externalHint:
      'Consejo: si ya hay una ventana abierta para este perfil, ciérrala antes para que Chrome/Edge aplique la nueva posición.',
    externalSwitchEmbedded: 'Abrir dentro del hub (Electron)',

    panelStatusError: 'Panel cerrado con error',
    panelStatusLoading: 'Cargando...',
    panelStatusConnected: 'Conectado',
    panelCrashed: 'Proceso detenido',
    panelLoadError: 'Error al cargar',
    panelRecover: 'Recuperar',
    panelRecoverTitle: 'Recuperar y recargar esta pantalla',
    panelPopup: 'Popup',
    panelPopupTitle: 'Enfocar ventana emergente abierta por este perfil',
    panelZoomOutTitle: 'Alejar zoom de esta pantalla',
    panelZoomResetTitle: 'Restablecer zoom de esta pantalla (100%)',
    panelZoomInTitle: 'Acercar zoom de esta pantalla',
    panelUnmuteTitle: 'Activar sonido de este perfil',
    panelMuteGlobalTitle: 'Audio global silenciado (haz clic para silenciar este perfil individualmente)',
    panelMuteTitle: 'Silenciar este perfil',
    panelReloadTitle: 'Recargar esta pantalla',
    panelOpenExternalTitle: 'Abrir este perfil en Chrome/Edge oficial (aislado — para Google)',
    panelRestoreGridTitle: 'Restaurar cuadrícula (Esc)',
    panelMaximizeTitle: 'Maximizar esta pantalla',
    panelDevToolsTitle: 'Abrir DevTools de esta pantalla',
    panelCloseProfileTitle: (label) => `Desactivar ${label} en este juego`,

    modalTitle: 'Ajustes',
    modalCloseTitle: 'Cerrar (Esc)',
    tabGames: 'Juegos',
    tabProfiles: 'Perfiles',
    tabExtensions: 'Extensiones',
    langSwitchTitle: 'Idioma de la interfaz',

    gamesSidebarTitle: 'Juegos guardados',
    btnAddGame: '+ Nuevo Juego',
    fieldGameName: 'Nombre del juego',
    fieldGameNamePlaceholder: 'Ej.: PokeIdle',
    fieldAccentColor: 'Color de acento',
    fieldGameUrl: 'URL del juego (HTTP/HTTPS)',
    fieldGameUrlPlaceholder: 'https://ejemplo.com/',
    fieldDefaultLayout: 'Diseño predeterminado',
    fieldLaunchMode: 'Modo de apertura',
    launchModeEmbedded: 'Dentro del hub (Electron)',
    launchModeExternal: 'Chrome/Edge oficial en cuadrícula (Google / Ronin)',
    fieldSelectedScreens: 'Pantallas seleccionadas',
    fieldParticipatingProfiles: 'Perfiles activos',
    profilesCountSummary: (n) => (n === 1 ? '1 perfil activo' : `${n} perfiles activos`),
    maxProfilesLimit: (n) =>
      n === 1
        ? 'Límite de 1 cuenta (regla oficial del juego)'
        : `Límite de ${n} cuentas (regla oficial del juego)`,
    btnDeleteGame: 'Eliminar juego',
    deleteGameSaveFirst: 'Guarda el juego antes de eliminarlo',
    deleteGameKeepOne: 'Mantén al menos 1 juego guardado',
    deleteGameTitle: 'Eliminar este juego',
    btnCancel: 'Cancelar',
    btnSave: 'Guardar',

    profilesInfoHtml:
      'Cada perfil usa una sesión persistente y totalmente aislada (<code>persist:profile-1</code> a <code>persist:profile-4</code>) dentro del hub.<br /><strong>Modo Chrome/Edge (Google / Ronin):</strong> elige abajo si cada perfil abre en una <strong>carpeta aislada del hub</strong> o usa un <strong>perfil ya existente de tu Chrome/Edge</strong> (mediante <code>--profile-directory</code> oficial, sin copiar cookies).',
    traySettingHtml:
      '<strong>Minimizar a la bandeja al cerrar (X)</strong> — mantiene tus juegos idle y directos activos en segundo plano (clic derecho en el icono de la bandeja → <em>Salir completamente</em> para cerrar).',
    profileNameLabel: (id) => `Nombre de ${id}`,
    profileBrowserLabel: 'Perfil en Chrome/Edge (Modo Externo)',
    profileBrowserIsolated: 'Perfil aislado del hub (predeterminado)',
    profileBrowserCustom: (hint) => `Perfil configurado: ${hint}`,
    profileOpenBrowser: 'Abrir en Chrome/Edge',
    profileOpenBrowserTitle: 'Abrir el juego activo usando este perfil en Chrome/Edge oficial',
    profileClearSession: 'Limpiar sesión',
    profileClearConfirm: (label) =>
      `¿Limpiar la sesión de "${label}"? Esto cerrará sesión y borrará los datos locales de este perfil.`,
    btnSaveProfiles: 'Guardar Perfiles',

    extensionsInfoHtml:
      'Carga extensiones de Chrome directamente en los perfiles aislados del hub (<code>P1–P4</code>), como billeteras (ej.: <strong>Ronin Wallet</strong>) o utilidades, desde un paquete <code>.crx</code> / <code>.zip</code> o carpeta descomprimida (con <code>manifest.json</code>).<br /><em>Nota:</em> Electron soporta la mayoría de APIs estándar de extensiones; si alguna extensión exige APIs exclusivas de Chrome, usa <strong>🌐 Ventana normal (extensiones)</strong> en el Modo Chrome/Edge.',
    btnExtInstallArchive: '+ Instalar .crx / .zip',
    btnExtInstallFolder: '+ Instalar carpeta (manifest.json)',
    extensionsEmpty:
      'Aún no hay extensiones instaladas. Haz clic en "+ Instalar .crx / .zip" o "+ Instalar carpeta" arriba para añadir billeteras o utilidades a tus perfiles.',
    extStatusError: 'Error al cargar',
    extStatusActive: 'Activa',
    extStatusLimited: 'Requiere Chrome/Edge',
    extStatusPaused: 'Pausada',
    extCompatWarning: (apis) =>
      `Usa APIs exclusivas de Chrome (${apis.join(', ')}) que Electron no implementa. Para evitar pantalla en blanco o errores (ej.: MetaMask), cambia el juego a "Chrome/Edge oficial" en Ajustes → Juegos e instálala desde la Chrome Web Store.`,
    extBtnSwitchToGames: 'Abrir pestaña Juegos →',
    extBtnPause: 'Pausar',
    extBtnEnable: 'Activar',
    extBtnRemove: 'Eliminar',
    extRemoveConfirm: (name) => `¿Eliminar la extensión "${name}" de todos los perfiles?`,
    extOpenPopupIn: 'Abrir popup en:',
    extOpenPopupTitle: (name, label) => `Abrir "${name}" en la sesión de ${label}`,
    extOpenPopupError: (name) => `No se pudo abrir el popup de ${name}.`,

    hunteraEcoBtn: '⚡ Eco',
    hunteraEcoBtnTitle: 'Activar Modo Ahorro de Huntera — cierra la pestaña del navegador (ahorra CPU/RAM) y muestra panel en vivo de XP/h, Profit/h, stamina, preys, imbuements y alertas',
    hunteraEcoExitBtn: '▶ Abrir juego',
    hunteraEcoExitBtnTitle: 'Salir del Modo Ahorro y reabrir el navegador de Huntera en este perfil',
    hunteraEcoConnecting: 'Conectando con Huntera...',
    hunteraEcoConnected: 'Modo Ahorro activo',
    hunteraEcoAuthRequired: 'Inicia sesión en Huntera',
    hunteraEcoChallengeRequired: 'Verificación anti-bot (Turnstile)',
    hunteraEcoSuperseded: 'Conectado en otro lugar',
    hunteraEcoError: 'Error de conexión',
    hunteraEcoSelectCharTitle: 'Elige el personaje a monitorear',
    hunteraEcoSelectCharHint: 'Conexión de solo lectura usando la sesión del perfil (sin navegador abierto).',
    hunteraEcoOpenGameBtn: '▶ Abrir navegador del juego',
    hunteraEcoReconnectBtn: '↻ Reconectar',
    hunteraEcoAlertsOn: '🔔 Alertas ON',
    hunteraEcoAlertsOff: '🔕 Alertas OFF',
    hunteraEcoAlertsTitle: 'Notificaciones del sistema por muerte, caza detenida, stamina baja, prey o imbuement por terminar',
    hunteraEcoTvBtn: '📺 Stamina ×1.5 (en navegador)',
    hunteraEcoTvTitle: 'El bono de +50% stamina de Huntera requiere la ventana de Twitch abierta dentro del navegador del juego (los bonos de loot/follow siguen activos en Modo Ahorro)',
    hunteraEcoSecAnalyzer: 'Hunt Analyzer',
    hunteraEcoSecVitals: 'Estado y Stamina',
    hunteraEcoSecPreys: 'Preys activas',
    hunteraEcoSecImbuements: 'Imbuements',
    hunteraEcoSecBestiary: 'Bestiario de la caza',
    hunteraEcoSecParty: 'Party (DPS / Curación)',
    hunteraEcoSecAlerts: 'Alertas recientes',
    hunteraEcoWaitingData: 'Esperando telemetría en vivo del servidor...',
    hunteraEcoNoPreys: 'Sin preys activas.',
    hunteraEcoNoImbuements: 'Sin imbuements equipados.',
    hunteraEcoNoBestiary: 'Entra a una caza para ver el bestiario de sus monstruos.',
    hunteraEcoTopLoot: 'Mejor loot',
    hunteraEcoTopSupplies: 'Mayores gastos (supplies)',
    hunteraEcoSecSupplies: 'Mochila y Supplies',
    hunteraEcoSecSkills: 'Skills y Magic',
    hunteraEcoNoSupplies: 'Sin supplies en la satchel.',
    hunteraEcoNextLevel: 'sig. nv',
    hunteraEcoAllBtn: '⚡ Eco todos',
    hunteraEcoAllExitBtn: '▶ Abrir todos',
    hunteraEcoAlertsCfgBtn: '🔔 Alertas y Discord',
    hunteraEcoCity: 'Ciudad / Fuera de caza',
    hunteraEcoDead: 'Muerto — abre el juego para revivir',
    hunteraEcoTraining: 'Entrenando / Fuera de caza',
    hunteraEcoLastHunt: 'Última caza',
    hunteraEcoReason: 'Motivo',
    hunteraEcoLikelyReason: 'Motivo probable',
    hunteraEcoLocalAnalyzer: 'Conteo local desde que Eco se conectó (loot a precio de NPC, sin descontar supplies).',
    hunteraEcoEndReasons: {
      left: 'salió de la caza',
      died: 'murió',
      stamina: 'se acabó la stamina',
      session: 'terminó la sesión gratis',
      gold: 'poco oro',
      capacity: 'capacidad/mochila llena',
      party: 'la party volvió',
      loggedOut: 'se cayó la conexión',
    },
    hunteraEcoHunting: 'Cazando',
    hunteraEcoRamSaved: 'Navegador suspendido · solo lectura',

    toastKeepOneProfile: 'Mantén al menos 1 perfil activo (o elimina el juego en Ajustes).',
    toastMaxProfiles: (max) => `Este juego permite como máximo ${max} perfil(es).`,
    toastRamHibernated: (count) => `Caché limpiada en ${count} sesiones sin pausar ningún juego ni directo.`,
    toastRamNone: 'La caché ya está limpia.',
    errGameNameRequired: 'Introduce un nombre para el juego.',
    errInvalidUrl: 'Introduce una URL válida que empiece con http:// o https://.',
    errSelectOneProfile: 'Selecciona al menos 1 perfil.',
    errSaveGame: 'No se pudo guardar el juego.',
    errDeleteGame: 'No se pudo eliminar el juego.',
    errEmptyProfileLabel: (id) => `El nombre de ${id} no puede estar vacío.`,
    errSaveProfiles: 'No se pudieron guardar los perfiles.',
    errThemeToggle: 'Error al cambiar el tema.',
    errLanguageToggle: 'Error al cambiar el idioma.',
    toastLanguageChanged: (name) => `Idioma cambiado a ${name}.`,
    tabRemoveTitle: (name) => `Quitar pestaña ${name}`,
    confirmDeleteTitle: (name) => `¿Eliminar "${name}"?`,
    confirmDeleteBodyHtml: (name, count) =>
      `Estás a punto de quitar la pestaña <strong>${escapeHtml(name)}</strong> (${count} pantalla(s) configurada(s)) de la barra superior.<br /><br />• La pestaña, el diseño y la selección de perfiles de este juego se eliminarán del hub (las pantallas abiertas se cerrarán para liberar RAM).<br />• Por defecto, <strong>tus perfiles (P1–P4) y sesiones guardadas NO se borran</strong> — si vuelves a añadir este juego después, tus cuentas seguirán ahí.`,
    confirmDeleteClearDataHtml: (host) =>
      `<strong>También borrar sesiones y datos guardados de este juego</strong> (cookies y guardado local de <code>${escapeHtml(host)}</code> en P1–P4). <em>Tus otros juegos no se verán afectados.</em>`,
    confirmDeleteBtn: 'Sí, quitar pestaña',
    toastGameRemoved: (name) => `Pestaña "${name}" eliminada.`,
    toastGameRemovedAndCleared: (name) => `Pestaña "${name}" eliminada y datos del juego borrados.`,
    metricsDiskShort: (hubDisk) => `Disco ${hubDisk}`,
    metricsTooltip: ({ appCpu, sysCpu, appRam, procs, sysUsed, sysTotal, sysPct, hubDisk, diskFree }) =>
      [
        `CPU del Hub: ${appCpu}${sysCpu !== null ? ` · PC: ${sysCpu}%` : ''}`,
        `RAM del Hub: ${appRam} (${procs} procesos)`,
        `RAM del PC: ${sysUsed} / ${sysTotal} (${sysPct}%)`,
        `Datos del Hub en disco: ${hubDisk}`,
        diskFree ? `Espacio libre en disco: ${diskFree}` : null,
        'Haz clic para ver el consumo por pestaña y perfil',
      ]
        .filter(Boolean)
        .join('\n'),
    metricsToast: ({ appCpu, sysCpu, appRam, sysPct, hubDisk, diskFree }) =>
      `CPU: ${appCpu}${sysCpu !== null ? ` (PC ${sysCpu}%)` : ''} · RAM: ${appRam} (PC ${sysPct}%) · Disco: ${hubDisk}${diskFree ? ` (${diskFree} libres)` : ''}`,
    tabMetricsActiveLabel: (tabName, cpu, ram) => `${tabName}: ${ram} · ${cpu}`,
    tabMetricsTooltip: (tabName, cpu, ram, active) =>
      active
        ? `Consumo de esta pestaña (${tabName}): CPU ${cpu} · RAM ${ram}\nHaz clic para ver el desglose por pestaña y perfil`
        : `${tabName}: sin procesos activos (0 MB)\nHaz clic para ver el desglose por pestaña`,
    panelMetricsTooltip: (label, cpu, ram) => `${label} — CPU ${cpu} · RAM ${ram}`,
    tabMetricsIdleSuffix: '0 MB (no abierta)',
    metricsModalTitle: 'Consumo por Pestaña y Perfil',
    metricsModalSubtitle: 'Supervisa en tiempo real cuánta CPU y RAM usa cada juego, perfil (P1–P4) y directo.',
    metricsModalSummaryHub: 'Hub (total)',
    metricsModalSummarySystem: 'Equipo',
    metricsModalSummaryDisk: 'Disco',
    metricsModalByTabHeading: 'Consumo separado por pestaña',
    metricsModalUnloaded: 'No abierta',
    metricsModalExternal: 'Navegador externo',
    metricsModalProcesses: (n) => (n === 1 ? '1 proceso' : `${n} procesos`),
    metricsModalRefresh: '↻ Actualizar',
    metricsModalClose: 'Cerrar',
  },
};

const LANG_ORDER: readonly AppLanguage[] = ['pt-BR', 'en', 'es'] as const;

export function getNextLanguage(current: AppLanguage): AppLanguage {
  const idx = LANG_ORDER.indexOf(current);
  return LANG_ORDER[(idx + 1) % LANG_ORDER.length];
}

export function getTranslations(lang: AppLanguage | undefined): RendererTranslations {
  if (lang === 'en' || lang === 'es' || lang === 'pt-BR') {
    return TRANSLATIONS[lang];
  }
  return TRANSLATIONS['pt-BR'];
}

export function applyStaticTranslations(
  doc: Document,
  lang: AppLanguage,
): void {
  const tr = getTranslations(lang);
  doc.documentElement.lang = tr.htmlLang;

  const setText = (id: string, text: string) => {
    const el = doc.getElementById(id);
    if (el) el.textContent = text;
  };
  const setHtml = (id: string, html: string) => {
    const el = doc.getElementById(id);
    if (el) el.innerHTML = html;
  };
  const setTitle = (id: string, title: string) => {
    const el = doc.getElementById(id);
    if (el) el.title = title;
  };

  // Top bar static items
  setText('lives-tab-name', tr.livesTabName);
  setTitle('btn-tabs-left', tr.tabsLeftTitle);
  setTitle('btn-tabs-right', tr.tabsRightTitle);
  setText('exit-focus-label', tr.exitFocus);
  setTitle('btn-exit-focus', tr.exitFocusTitle);
  setTitle('btn-reload-all', tr.reloadAllTitle);
  setTitle('btn-zoom-out', tr.zoomOutTitle);
  setTitle('zoom-label', tr.zoomResetTitle);
  setTitle('btn-zoom-in', tr.zoomInTitle);
  setText('ram-btn-label', tr.ramLabel);
  setTitle('btn-hibernate-inactive', tr.ramTitle);
  setTitle('btn-hide-tray', tr.hideTrayTitle);
  setText('settings-btn-label', tr.settingsLabel);
  setTitle('btn-settings', tr.settingsTitle);
  setText('lang-toggle-label', tr.langShort);
  setTitle('btn-lang-toggle', tr.nextLangTooltip);

  // Lives toolbar & discovery static items
  setTitle('btn-lives-load-online', tr.livesLoadOnlineTitle);
  setTitle('btn-lives-catalog', tr.livesChannelsTitle);
  setText('btn-lives-mode-hidden', tr.livesModeHidden);
  setTitle('btn-lives-mode-hidden', tr.livesModeHiddenTitle);
  setText('btn-lives-mode-mini', tr.livesModeMini);
  setTitle('btn-lives-mode-mini', tr.livesModeMiniTitle);
  setText('btn-lives-mode-grid', tr.livesModeGrid);
  setTitle('btn-lives-mode-grid', tr.livesModeGridTitle);
  setTitle('btn-lives-low-quality', tr.livesLowQualityTitle);
  setText('lives-mute-all-label', tr.livesMuteAll);
  setTitle('btn-lives-mute-all', tr.livesMuteAllTitle);
  setText('lives-close-all-label', tr.livesCloseAll);
  setTitle('btn-lives-close-all', tr.livesCloseAllTitle);

  const livesMaxSelect = doc.getElementById('lives-max-select') as HTMLSelectElement | null;
  if (livesMaxSelect) {
    for (const opt of livesMaxSelect.options) {
      const n = Number(opt.value);
      if (Number.isFinite(n)) opt.textContent = tr.livesMaxOption(n);
    }
  }

  setText('lives-catalog-heading-title', tr.livesCatalogTitle);
  setHtml('lives-catalog-subtitle', tr.livesCatalogSubtitleHtml);
  setText('btn-lives-hero-refresh', tr.livesRefreshList);
  const livesAddInput = doc.getElementById('lives-add-input') as HTMLInputElement | null;
  if (livesAddInput) livesAddInput.placeholder = tr.livesAddPlaceholder;
  setText('btn-lives-add-submit', tr.livesAddBtn);
  setTitle('btn-lives-add-submit', tr.livesAddBtnTitle);
  setText('lives-channels-title', tr.livesChannelsSectionTitle);

  // External game panel
  setText('external-game-badge', tr.externalBadge);
  setText('btn-external-launch-normal', tr.externalNormalWindow);
  setTitle('btn-external-launch-normal', tr.externalNormalWindowTitle);
  setText('btn-external-config-profiles', tr.externalConfigProfiles);
  setTitle('btn-external-config-profiles', tr.externalConfigProfilesTitle);
  setText('external-game-hint', tr.externalHint);
  setText('btn-external-switch-embedded', tr.externalSwitchEmbedded);

  // Settings modal header & tabs
  setText('modal-title', tr.modalTitle);
  setTitle('btn-modal-close', tr.modalCloseTitle);
  setText('modal-tab-games', tr.tabGames);
  setText('modal-tab-profiles', tr.tabProfiles);
  setText('modal-tab-extensions', tr.tabExtensions);
  setTitle('btn-check-updates', tr.checkUpdatesTitle);
  setTitle('modal-lang-switcher', tr.langSwitchTitle);

  doc.querySelectorAll<HTMLButtonElement>('[data-lang-choice]').forEach((btn) => {
    const active = btn.dataset.langChoice === lang;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  });

  // Games tab
  setText('games-sidebar-title', tr.gamesSidebarTitle);
  setText('btn-add-game', tr.btnAddGame);
  setText('label-game-name', tr.fieldGameName);
  const gameNameInput = doc.getElementById('game-name-input') as HTMLInputElement | null;
  if (gameNameInput) gameNameInput.placeholder = tr.fieldGameNamePlaceholder;
  setText('label-accent-color', tr.fieldAccentColor);
  setText('label-game-url', tr.fieldGameUrl);
  const gameUrlInput = doc.getElementById('game-url-input') as HTMLInputElement | null;
  if (gameUrlInput) gameUrlInput.placeholder = tr.fieldGameUrlPlaceholder;
  setText('label-default-layout', tr.fieldDefaultLayout);
  setText('label-launch-mode', tr.fieldLaunchMode);
  setText('opt-launch-embedded', tr.launchModeEmbedded);
  setText('opt-launch-external', tr.launchModeExternal);
  setText('label-selected-screens', tr.fieldSelectedScreens);
  setText('label-participating-profiles', tr.fieldParticipatingProfiles);
  setText('btn-delete-game', tr.btnDeleteGame);
  setText('btn-cancel-games', tr.btnCancel);
  setText('btn-save-game', tr.btnSave);

  // Profiles tab
  setHtml('profiles-info-banner', tr.profilesInfoHtml);
  setHtml('tray-setting-label', tr.traySettingHtml);
  setText('btn-cancel-profiles', tr.btnCancel);
  setText('btn-save-profiles', tr.btnSaveProfiles);

  // Extensions tab
  setHtml('extensions-info-banner', tr.extensionsInfoHtml);
  setText('btn-ext-install-archive', tr.btnExtInstallArchive);
  setText('btn-ext-install-folder', tr.btnExtInstallFolder);

  // Confirm delete tab modal
  setText('btn-confirm-delete-cancel', tr.btnCancel);
  setText('btn-confirm-delete-ok', tr.confirmDeleteBtn);
}
