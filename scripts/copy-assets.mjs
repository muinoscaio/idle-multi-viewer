import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const rendererSrcDir = path.join(rootDir, 'src', 'renderer');
const rendererDistDir = path.join(rootDir, 'dist', 'renderer');

const STATIC_ASSETS = ['index.html', 'styles.css'];

fs.mkdirSync(rendererDistDir, { recursive: true });

for (const filename of STATIC_ASSETS) {
  const srcPath = path.join(rendererSrcDir, filename);
  const destPath = path.join(rendererDistDir, filename);

  if (fs.existsSync(srcPath)) {
    fs.copyFileSync(srcPath, destPath);
  }
}
