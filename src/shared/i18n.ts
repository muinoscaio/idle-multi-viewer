export type AppLanguage = 'pt-BR' | 'en' | 'es';

export const APP_LANGUAGES: readonly AppLanguage[] = ['pt-BR', 'en', 'es'] as const;

export const LANGUAGE_META: Record<
  AppLanguage,
  { short: string; nativeName: string; htmlLang: string }
> = {
  'pt-BR': { short: 'PT', nativeName: 'Português (BR)', htmlLang: 'pt-BR' },
  en: { short: 'EN', nativeName: 'English', htmlLang: 'en' },
  es: { short: 'ES', nativeName: 'Español', htmlLang: 'es' },
};

/** Normalizes any raw value into a supported AppLanguage. */
export function normalizeLanguage(
  raw: unknown,
  fallback: AppLanguage = 'pt-BR',
): AppLanguage {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.trim().toLowerCase();
  if (cleaned === 'pt' || cleaned.startsWith('pt-') || cleaned.startsWith('pt_')) {
    return 'pt-BR';
  }
  if (cleaned === 'es' || cleaned.startsWith('es-') || cleaned.startsWith('es_')) {
    return 'es';
  }
  if (cleaned === 'en' || cleaned.startsWith('en-') || cleaned.startsWith('en_')) {
    return 'en';
  }
  return fallback;
}

const DEFAULT_PROFILE_LABEL = /^(?:Perfil|Profile) (\d+)$/;

/** Renames untouched default labels ("Perfil 2" / "Profile 2"); custom names are kept. */
export function localizeProfileLabel(label: string, language: AppLanguage): string {
  const number = DEFAULT_PROFILE_LABEL.exec(label)?.[1];
  return number ? `${language === 'en' ? 'Profile' : 'Perfil'} ${number}` : label;
}

/** Detects best initial language from OS locale (e.g. Electron app.getLocale()). */
export function detectSystemLanguage(locale: string | undefined): AppLanguage {
  if (!locale || !locale.trim()) return 'pt-BR';
  const lower = locale.trim().toLowerCase();
  if (lower.startsWith('pt')) return 'pt-BR';
  if (lower.startsWith('es')) return 'es';
  return 'en';
}

export interface TrayStrings {
  tooltip: string;
  tooltipUpdateAvailable: string;
  windowTitleUpdate: string;
  updateMenuItem: string;
  updateNotifyTitle: string;
  updateNotifyBody: string;
  balloonTitle: string;
  balloonBody: string;
  notifyTitle: string;
  notifyBody: string;
  hideToTray: string;
  showApp: string;
  unmuteGlobal: string;
  muteGlobal: string;
  hibernateRam: string;
  checkUpdates: string;
  quitAll: string;
}

/** Replaces {version} placeholder in tray/window notification templates. */
export function formatTrayVersion(template: string, version: string): string {
  const clean = version.trim().replace(/^v/i, '');
  return template.replace(/\{version\}/g, clean);
}

export const TRAY_STRINGS: Record<AppLanguage, TrayStrings> = {
  'pt-BR': {
    tooltip: 'Idle Multi-Viewer — jogos e lives ativos',
    tooltipUpdateAvailable: 'Idle Multi-Viewer — Nova versão v{version} disponível!',
    windowTitleUpdate: 'Idle Multi-Viewer — ⬇ Nova versão v{version} disponível',
    updateMenuItem: '⬇ Nova versão v{version} — Atualizar agora',
    updateNotifyTitle: 'Nova versão do Idle Multi-Viewer (v{version})',
    updateNotifyBody:
      'Clique para abrir o hub e atualizar em 1 clique — seus perfis e logins continuam salvos.',
    balloonTitle: 'Idle Multi-Viewer em segundo plano',
    balloonBody:
      'Seus jogos e lives continuam rodando na bandeja. Clique no ícone para reabrir ou com o botão direito para sair.',
    notifyTitle: 'Idle Multi-Viewer na bandeja',
    notifyBody:
      'Seus jogos e lives continuam rodando em segundo plano. Clique no ícone da bandeja para voltar.',
    hideToTray: 'Ocultar para a bandeja',
    showApp: 'Mostrar Idle Multi-Viewer',
    unmuteGlobal: '🔊 Ativar áudio global',
    muteGlobal: '🔇 Mutar áudio global',
    hibernateRam: '💤 Economizar RAM (hibernar inativos)',
    checkUpdates: '↻ Verificar atualizações',
    quitAll: 'Sair completamente',
  },
  en: {
    tooltip: 'Idle Multi-Viewer — games and streams running',
    tooltipUpdateAvailable: 'Idle Multi-Viewer — New version v{version} available!',
    windowTitleUpdate: 'Idle Multi-Viewer — ⬇ New version v{version} available',
    updateMenuItem: '⬇ New version v{version} — Update now',
    updateNotifyTitle: 'New Idle Multi-Viewer update (v{version})',
    updateNotifyBody:
      'Click to open the hub and update in 1 click — your profiles and logins stay saved.',
    balloonTitle: 'Idle Multi-Viewer running in background',
    balloonBody:
      'Your games and streams keep running in the system tray. Click the icon to reopen or right-click to quit.',
    notifyTitle: 'Idle Multi-Viewer in system tray',
    notifyBody:
      'Your games and streams keep running in the background. Click the tray icon to bring the window back.',
    hideToTray: 'Hide to system tray',
    showApp: 'Show Idle Multi-Viewer',
    unmuteGlobal: '🔊 Unmute global audio',
    muteGlobal: '🔇 Mute global audio',
    hibernateRam: '💤 Save RAM (hibernate inactive tabs)',
    checkUpdates: '↻ Check for updates',
    quitAll: 'Quit completely',
  },
  es: {
    tooltip: 'Idle Multi-Viewer — juegos y directos activos',
    tooltipUpdateAvailable: 'Idle Multi-Viewer — ¡Nueva versión v{version} disponible!',
    windowTitleUpdate: 'Idle Multi-Viewer — ⬇ Nueva versión v{version} disponible',
    updateMenuItem: '⬇ Nueva versión v{version} — Actualizar ahora',
    updateNotifyTitle: 'Nueva versión de Idle Multi-Viewer (v{version})',
    updateNotifyBody:
      'Haz clic para abrir el hub y actualizar en 1 clic — tus perfiles y sesiones siguen guardados.',
    balloonTitle: 'Idle Multi-Viewer en segundo plano',
    balloonBody:
      'Tus juegos y directos siguen activos en la bandeja. Haz clic en el icono para reabrir o clic derecho para salir.',
    notifyTitle: 'Idle Multi-Viewer en la bandeja',
    notifyBody:
      'Tus juegos y directos siguen activos en segundo plano. Haz clic en el icono de la bandeja para volver.',
    hideToTray: 'Ocultar en la bandeja',
    showApp: 'Mostrar Idle Multi-Viewer',
    unmuteGlobal: '🔊 Activar audio global',
    muteGlobal: '🔇 Silenciar audio global',
    hibernateRam: '💤 Ahorrar RAM (hibernar inactivos)',
    checkUpdates: '↻ Buscar actualizaciones',
    quitAll: 'Salir completamente',
  },
};
