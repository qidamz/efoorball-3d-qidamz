import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distDir = path.join(__dirname, 'dist');

// 1. Syntax check JS files
for (const file of ['server.js', 'trophy3d.js', 'draw3d.js', 'live_webrtc.js', 'api/index.js']) {
  const fullPath = path.join(__dirname, file);
  if (fs.existsSync(fullPath)) {
    execSync(`node --check "${fullPath}"`, { stdio: 'inherit' });
  }
}

// 2. Clean and recreate dist/
fs.rmSync(distDir, { recursive: true, force: true });
fs.mkdirSync(distDir, { recursive: true });

// 3. Copy root static files
const rootEntries = fs.readdirSync(__dirname);
const staticExts = new Set(['.html', '.js', '.png', '.jpg', '.jpeg', '.webp', '.svg', '.glb', '.mp3', '.mp4', '.ico']);
const skipFiles = new Set(['server.js', 'build.mjs']);

for (const entry of rootEntries) {
  if (skipFiles.has(entry)) continue;
  const srcPath = path.join(__dirname, entry);
  const stat = fs.statSync(srcPath);
  if (stat.isFile() && staticExts.has(path.extname(entry).toLowerCase())) {
    fs.copyFileSync(srcPath, path.join(distDir, entry));
  }
}

// 4. Copy logos/
const logosSrc = path.join(__dirname, 'logos');
if (fs.existsSync(logosSrc)) {
  fs.cpSync(logosSrc, path.join(distDir, 'logos'), { recursive: true });
}

// 5. Copy Three.js ESM files into dist/vendor/three/
const threeBuildSrc = path.join(__dirname, 'node_modules', 'three', 'build');
const threeJsmSrc = path.join(__dirname, 'node_modules', 'three', 'examples', 'jsm');
if (fs.existsSync(threeBuildSrc)) {
  fs.cpSync(threeBuildSrc, path.join(distDir, 'vendor', 'three', 'build'), { recursive: true });
}
if (fs.existsSync(threeJsmSrc)) {
  fs.cpSync(threeJsmSrc, path.join(distDir, 'vendor', 'three', 'examples', 'jsm'), { recursive: true });
}

console.log('Static build complete -> dist/ ready for Vercel and Node deployment.');
