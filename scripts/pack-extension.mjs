/**
 * extension/neis-autofill 폴더를 public/neis-autofill-extension.zip 으로 패키징합니다.
 * Chrome 웹 스토어 등록 완료 후에는 NEIS_EXTENSION_INSTALL_PLAN.md 2절 절차에 따라 제거합니다.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import JSZip from 'jszip';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const sourceDir = path.join(rootDir, 'extension', 'neis-autofill');
const outFile = path.join(rootDir, 'public', 'neis-autofill-extension.zip');

const EXCLUDED_NAMES = new Set(['.DS_Store', 'Thumbs.db']);

function addDirectoryToZip(zipFolder, currentDir) {
  const entries = fs.readdirSync(currentDir, { withFileTypes: true });
  for (const entry of entries) {
    if (EXCLUDED_NAMES.has(entry.name)) continue;
    const fullPath = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      const sub = zipFolder.folder(entry.name);
      if (sub) addDirectoryToZip(sub, fullPath);
    } else if (entry.isFile()) {
      zipFolder.file(entry.name, fs.readFileSync(fullPath));
    }
  }
}

async function main() {
  if (!fs.existsSync(sourceDir)) {
    throw new Error(`확장프로그램 원본 폴더를 찾을 수 없습니다: ${sourceDir}`);
  }

  const zip = new JSZip();
  const rootFolder = zip.folder('neis-autofill');
  if (!rootFolder) {
    throw new Error('ZIP 루트 폴더 생성에 실패했습니다.');
  }

  addDirectoryToZip(rootFolder, sourceDir);

  const buffer = await zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 9 },
  });

  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, buffer);

  const fileCount = Object.keys(zip.files).filter((name) => !zip.files[name].dir).length;
  console.log(
    `[pack-extension] ${path.relative(rootDir, outFile)} 생성 완료 (${fileCount}개 파일, ${(buffer.length / 1024).toFixed(1)} KB)`,
  );
}

main().catch((err) => {
  console.error('[pack-extension] 실패:', err);
  process.exit(1);
});
