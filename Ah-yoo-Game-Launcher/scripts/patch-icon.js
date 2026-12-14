// Linux 打包時 electron-builder 不會把自訂圖示嵌入主程式 EXE，
// 所以先產出 win-unpacked、用 resedit 嵌入 build/icon.ico，
// 再以 --prepackaged 打 NSIS 安裝包。安裝檔、桌面捷徑與主程式
// 就會使用同一張圖示，不會再變回 Electron 初始圖。
const fs = require('fs');
const path = require('path');
const ResEdit = require('resedit');

const exePath = path.join(__dirname, '..', 'dist', 'win-unpacked', 'Ah yoo Game.exe');
const iconPath = path.join(__dirname, '..', 'build', 'icon.ico');

if (!fs.existsSync(exePath)) {
  throw new Error(`找不到主程式，無法嵌入圖示：${exePath}`);
}
if (!fs.existsSync(iconPath)) {
  throw new Error(`找不到圖示檔：${iconPath}`);
}

const exe = ResEdit.NtExecutable.from(fs.readFileSync(exePath));
const resource = ResEdit.NtExecutableResource.from(exe);
const iconFile = ResEdit.Data.IconFile.from(fs.readFileSync(iconPath));
ResEdit.Resource.IconGroupEntry.replaceIconsForResource(
  resource.entries,
  1,
  1033,
  iconFile.icons.map((icon) => icon.data),
);
resource.outputResource(exe);
fs.writeFileSync(exePath, Buffer.from(exe.generate()));
console.log('[patch-icon] 已把 build/icon.ico 嵌入 Ah yoo Game.exe');
