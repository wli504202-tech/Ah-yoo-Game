// 把 7zip-bin 提供的 Windows 7za.exe 放到 build/tools，
// 打包時會隨啟動器一起進 resources/tools，用來直接解出
// EXE 遊戲安裝包內容到 download/<game-id>/installed/。
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const targetDir = path.join(root, 'build', 'tools');
const sourceExe = path.join(root, 'node_modules', '7zip-bin', 'win', 'x64', '7za.exe');
const sourceLicense = path.join(root, 'node_modules', '7zip-bin', 'LICENSE.txt');
const targetExe = path.join(targetDir, '7za.exe');
const targetLicense = path.join(targetDir, '7ZIP-BIN-LICENSE.txt');

fs.mkdirSync(targetDir, { recursive: true });
if (fs.existsSync(sourceExe)) fs.copyFileSync(sourceExe, targetExe);
if (fs.existsSync(sourceLicense)) fs.copyFileSync(sourceLicense, targetLicense);
if (!fs.existsSync(targetExe)) {
  throw new Error('找不到 7za.exe，請先執行 npm install 安裝 7zip-bin');
}
console.log('[prepare-tools] build/tools/7za.exe 已準備好');
