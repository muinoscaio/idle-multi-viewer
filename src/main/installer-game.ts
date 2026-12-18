import fs from 'node:fs';
import path from 'node:path';
import { catalogGameFromFileName } from '../shared/catalog';

/** Written by the Windows installer (build/installer.nsh) with its own file name. */
export const INSTALLER_NAME_FILE = 'installer-name.txt';

/**
 * The catalog game this copy of the hub was downloaded for, read from the file name
 * of the Windows installer, the portable exe or the AppImage. Null for the plain download.
 */
export function detectInstallerGameId(
  env: NodeJS.ProcessEnv = process.env,
  resourcesPath: string | undefined = process.resourcesPath,
): string | null {
  const names: string[] = [];
  if (env.PORTABLE_EXECUTABLE_FILE) names.push(env.PORTABLE_EXECUTABLE_FILE);
  if (env.APPIMAGE) names.push(env.APPIMAGE);
  if (resourcesPath) {
    try {
      names.push(fs.readFileSync(path.join(resourcesPath, INSTALLER_NAME_FILE), 'utf8').trim());
    } catch {
      // Not installed by a Windows installer.
    }
  }
  for (const name of names) {
    const entry = catalogGameFromFileName(name);
    if (entry) return entry.id;
  }
  return null;
}
