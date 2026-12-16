export interface SystemMetricsSnapshot {
  /** Normalized CPU usage (0-100%) across all Idle Multi-Viewer processes. */
  appCpuPercent: number;
  /** Total system CPU usage (0-100%) across all cores, or null on first sample. */
  systemCpuPercent: number | null;
  /** Total working-set RAM used by Idle Multi-Viewer processes (bytes). */
  appRamBytes: number;
  /** Number of Electron/Chromium processes currently running for the app. */
  appProcessCount: number;
  /** System memory currently used (bytes). */
  systemRamUsedBytes: number;
  /** Total system memory (bytes). */
  systemRamTotalBytes: number;
  /** Disk space used by the hub's userData folder (cache + sessions + extensions, bytes). */
  hubDiskBytes: number;
  /** Free space available on the drive hosting userData (bytes), or null if unavailable. */
  diskFreeBytes: number | null;
  /** Total capacity of the drive hosting userData (bytes), or null if unavailable. */
  diskTotalBytes: number | null;
  /** Timestamp of this sample (ms). */
  updatedAt: number;
}

export function formatBytesCompact(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB';
  const mb = bytes / (1024 * 1024);
  if (mb < 1024) {
    return `${Math.round(mb)} MB`;
  }
  const gb = mb / 1024;
  return gb >= 100 ? `${Math.round(gb)} GB` : `${gb.toFixed(1)} GB`;
}
