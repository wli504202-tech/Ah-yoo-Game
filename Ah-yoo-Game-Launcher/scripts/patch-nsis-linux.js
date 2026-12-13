// Linux 無 wine 時的打包修正：electron-builder 產生 uninstaller 預設用 wine 執行安裝器 stub，
// 改用它內建的 UninstallerReader 直接從 stub 擷取（macOS 路徑本來就這樣做）。Windows 上不做任何事。
const fs = require('fs');
const path = require('path');
if (process.platform !== 'linux') process.exit(0);
const file = path.join(__dirname, '..', 'node_modules', 'app-builder-lib', 'out', 'targets', 'nsis', 'NsisTarget.js');
if (!fs.existsSync(file)) process.exit(0);
let s = fs.readFileSync(file, 'utf8');
const before = 'await (0, wine_1.execWine)(installerPath, null, [], { env: { __COMPAT_LAYER: "RunAsInvoker" } });';
if (s.includes(before)) {
  s = s.replace(before, 'await nsisUtil_1.UninstallerReader.exec(installerPath, uninstallerPath);');
  fs.writeFileSync(file, s);
  console.log('[patch-nsis-linux] 已套用：uninstaller 改用 UninstallerReader 擷取，免 wine');
} else {
  console.log('[patch-nsis-linux] 無需套用（已修正或版本不同）');
}
