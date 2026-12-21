import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const rendererSrcDir = path.join(rootDir, 'src', 'renderer');
const rendererDistDir = path.join(rootDir, 'dist', 'renderer');
const assetsDistDir = path.join(rootDir, 'dist', 'assets');

const STATIC_ASSETS = ['index.html', 'styles.css'];

fs.mkdirSync(rendererDistDir, { recursive: true });
fs.mkdirSync(assetsDistDir, { recursive: true });

for (const filename of STATIC_ASSETS) {
  const srcPath = path.join(rendererSrcDir, filename);
  const destPath = path.join(rendererDistDir, filename);

  if (fs.existsSync(srcPath)) {
    fs.copyFileSync(srcPath, destPath);
  }
}

fs.cpSync(path.join(rendererSrcDir, 'covers'), path.join(rendererDistDir, 'covers'), {
  recursive: true,
});

const iconSrc = path.join(rootDir, 'build', 'icon.png');
if (fs.existsSync(iconSrc)) {
  fs.copyFileSync(iconSrc, path.join(assetsDistDir, 'icon.png'));
}

const changelogSrc = path.join(rootDir, 'CHANGELOG.md');
if (fs.existsSync(changelogSrc)) {
  fs.copyFileSync(changelogSrc, path.join(rootDir, 'dist', 'CHANGELOG.md'));
}
