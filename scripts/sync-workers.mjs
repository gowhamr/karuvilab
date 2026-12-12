import fs from 'fs';
import path from 'path';

/**
 * KaruviLab Unified Worker Asset Sync
 * Copies required worker/WASM files from node_modules to public/
 */

const WORKERS = [
  {
    src: 'node_modules/pdfjs-dist/build/pdf.worker.min.mjs',
    dest: 'public/pdf.worker.min.mjs'
  },
  {
    src: 'node_modules/pdfjs-dist/build/pdf.min.mjs',
    dest: 'public/pdf.min.mjs'
  },
  {
    src: 'node_modules/monaco-editor/min/vs',
    dest: 'public/lib/monaco/vs',
    isDir: true
  },
  {
    src: 'node_modules/dictionary-en/index.aff',
    dest: 'public/lib/dictionary/en.aff'
  },
  {
    src: 'node_modules/dictionary-en/index.dic',
    dest: 'public/lib/dictionary/en.dic'
  },
  {
    src: 'node_modules/monaco-editor/esm/vs/base/browser/ui/codicons/codicon/codicon.ttf',
    dest: 'public/lib/monaco/vs/base/browser/ui/codicons/codicon/codicon.ttf'
  }
];

const ORT_DIST_DIR = 'node_modules/onnxruntime-web/dist';
const ORT_DEST_DIR = 'public/lib/ort';
const ORT_ARTIFACTS = [
  'ort-wasm-simd-threaded.jsep.wasm',
  'ort-wasm-simd-threaded.jsep.mjs',
];

function getVerifiedOrtVersion() {
  const pkgPath = path.join(process.cwd(), 'node_modules/onnxruntime-web/package.json');
  if (!fs.existsSync(pkgPath)) {
    throw new Error(`Missing onnxruntime-web package manifest at ${pkgPath}`);
  }
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  if (!pkg?.version || typeof pkg.version !== 'string') {
    throw new Error('Unable to read onnxruntime-web version from package.json');
  }
  for (const filename of ORT_ARTIFACTS) {
    const artifactPath = path.join(process.cwd(), ORT_DIST_DIR, filename);
    if (!fs.existsSync(artifactPath)) {
      throw new Error(`Missing required ORT ${pkg.version} artifact: ${artifactPath}`);
    }
  }
  return pkg.version;
}

function syncOrtArtifacts(ortVersion) {
  const destDir = path.join(process.cwd(), ORT_DEST_DIR);
  fs.mkdirSync(destDir, { recursive: true });

  const allowed = new Set(ORT_ARTIFACTS);
  for (const existing of fs.readdirSync(destDir)) {
    if (!allowed.has(existing)) {
      fs.rmSync(path.join(destDir, existing), { recursive: true, force: true });
    }
  }

  for (const filename of ORT_ARTIFACTS) {
    const srcPath = path.join(process.cwd(), ORT_DIST_DIR, filename);
    const destPath = path.join(destDir, filename);
    const srcStat = fs.statSync(srcPath);
    const needsCopy =
      !fs.existsSync(destPath) || fs.statSync(destPath).size !== srcStat.size;
    if (needsCopy) {
      fs.copyFileSync(srcPath, destPath);
    }
    if (destPath.endsWith('.mjs')) {
      const content = fs.readFileSync(destPath, 'utf8');
      if (content.includes('sourceMappingURL=')) {
        fs.writeFileSync(destPath, content.replace(/\/\/#\s*sourceMappingURL=[^\r\n]+/g, ''), 'utf8');
      }
    }
    console.log(`✅ Synced ORT ${ortVersion}: ${ORT_DIST_DIR}/${filename} -> ${ORT_DEST_DIR}/${filename}`);
  }
}

function updateCacheNames(ortVersion) {
  const swPath = path.join(process.cwd(), 'public', 'sw.js');
  if (fs.existsSync(swPath)) {
    try {
      let content = fs.readFileSync(swPath, 'utf8');
      const buildHash = Date.now().toString();
      let updated = content.replace(/karuvilab-(static|images|pages)-(v\d+|[a-f0-9]+|\d+)/g, 'karuvilab-$1-' + buildHash);
      if (ortVersion) {
        updated = updated.replace(/karuvilab-ort-[0-9A-Za-z._-]+/g, `karuvilab-ort-${ortVersion}`);
      }
      fs.writeFileSync(swPath, updated, 'utf8');
      console.log(`✅ Automatically updated sw.js cache names with build hash: ${buildHash}`);
    } catch (err) {
      console.error('❌ Failed to update sw.js cache names:', err);
    }
  }
}

async function sync() {
  console.log('🚀 Syncing KaruviLab worker assets...');
  
  const publicDir = path.join(process.cwd(), 'public');
  if (!fs.existsSync(publicDir)) {
    fs.mkdirSync(publicDir, { recursive: true });
  }

  for (const worker of WORKERS) {
    const srcPath = path.join(process.cwd(), worker.src);
    const destPath = path.join(process.cwd(), worker.dest);

    if (fs.existsSync(srcPath)) {
      try {
        if (worker.isDir) {
          if (fs.existsSync(destPath)) {
            fs.rmSync(destPath, { recursive: true, force: true });
          }
          fs.mkdirSync(path.dirname(destPath), { recursive: true });
          fs.cpSync(srcPath, destPath, { recursive: true });
          
          // Clean sourceMappingURL from copied scripts to prevent 404 HTML map fetches
          const cleanMaps = (dir) => {
            const entries = fs.readdirSync(dir, { withFileTypes: true });
            for (const entry of entries) {
              const full = path.join(dir, entry.name);
              if (entry.isDirectory()) cleanMaps(full);
              else if (entry.name.endsWith('.js')) {
                const content = fs.readFileSync(full, 'utf8');
                if (content.includes('sourceMappingURL=')) {
                  fs.writeFileSync(full, content.replace(/\/\/#\s*sourceMappingURL=[^\r\n]+/g, ''), 'utf8');
                }
              }
            }
          };
          cleanMaps(destPath);
          console.log(`✅ Synced Directory: ${worker.src} -> ${worker.dest}`);
        } else {
          fs.mkdirSync(path.dirname(destPath), { recursive: true });
          fs.copyFileSync(srcPath, destPath);
          if (destPath.endsWith('.js') || destPath.endsWith('.mjs')) {
            const content = fs.readFileSync(destPath, 'utf8');
            if (content.includes('sourceMappingURL=')) {
              fs.writeFileSync(destPath, content.replace(/\/\/#\s*sourceMappingURL=[^\r\n]+/g, ''), 'utf8');
            }
          }
          console.log(`✅ Synced: ${worker.src} -> ${worker.dest}`);
        }
      } catch (err) {
        console.error(`❌ Failed to sync ${worker.src}:`, err);
      }
    } else {
      console.warn(`⚠️ Warning: Source worker not found: ${srcPath}`);
    }
  }

  const ortVersion = getVerifiedOrtVersion();
  syncOrtArtifacts(ortVersion);

  try {
    const { copyWorkboxLibraries } = await import('workbox-build');
    await copyWorkboxLibraries('public/lib/workbox');
    console.log(`✅ Synced Workbox libraries to public/lib/workbox`);
  } catch (err) {
    console.error(`❌ Failed to sync Workbox libraries:`, err);
  }

  updateCacheNames(ortVersion);
}

sync();
