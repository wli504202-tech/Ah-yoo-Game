const { app, BrowserWindow, ipcMain, shell, safeStorage } = require('electron');
const path = require('path');
const fs = require('fs');
const http = require('http');
const crypto = require('crypto');
const { spawn } = require('child_process');

let win;
let launcherAccount = null;
function createWindow() {
  win = new BrowserWindow({
    width: 1280, height: 800, minWidth: 1024, minHeight: 680,
    backgroundColor: '#0d1017', autoHideMenuBar: true, show: false,
    title: 'Ah yoo~ Game',
    icon: app.isPackaged
      ? path.join(process.resourcesPath, 'icon.png')
      : path.join(__dirname, '..', 'build', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false },
  });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.once('ready-to-show', () => win.show());
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
}
app.whenReady().then(() => {
  cleanupCompletedLauncherUpdate();
  createWindow();
});
app.on('window-all-closed', () => app.quit());
app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });

ipcMain.handle('app:version', () => app.getVersion());
ipcMain.handle('shell:open', (_e, url) => { if (/^https:\/\//.test(url)) shell.openExternal(url); });

/* ---------- 下載、安裝與啟動 ----------
   啟動器自己的更新安裝檔放在 Windows「下載」資料夾，避免安裝程式
   位於啟動器安裝目錄的 download/ 裡而被舊程式或移除流程占用；
   安裝成功後會自動刪除該安裝檔。
   遊戲仍下載到啟動器專案資料夾的 download/<game-id>/：
   - 有 ZIP 時優先下載 ZIP，解壓到 download/<game-id>/installed/
   - 只有 EXE 安裝檔時，先直接解出安裝包內容到同一個 installed/；
     解不出來才靜默安裝並強制指定路徑，避免安裝程式沿用舊路徑
     或把含空白的路徑截斷，裝到啟動器資料夾外面
   AI CITY 從 GitHub Release「Ah yoo~ Game - AI CITY」抓最新版，
   並在 game-state.json 記錄已安裝版本。 */
function projectDir() {
  return app.isPackaged ? path.dirname(process.execPath) : path.join(__dirname, '..');
}
function downloadDir() {
  const dir = path.join(projectDir(), 'download');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}
function launcherUpdateDir() {
  const dir = app.getPath('downloads');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}
function compareVersions(a, b) {
  const pa = String(a || '').match(/\d+/g)?.map(Number) || [];
  const pb = String(b || '').match(/\d+/g)?.map(Number) || [];
  for (let i = 0; i < 3; i++) {
    if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
  }
  return 0;
}
function pendingLauncherUpdateFile() {
  return path.join(app.getPath('userData'), 'pending-launcher-update.json');
}
function rememberPendingLauncherUpdate(installerPath, version) {
  const file = pendingLauncherUpdateFile();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({
    installerPath,
    version: version || versionFromFilename(path.basename(installerPath)),
    createdAt: Date.now(),
  }, null, 2));
}
function cleanupCompletedLauncherUpdate(attempt = 0) {
  const marker = pendingLauncherUpdateFile();
  let pending;
  try {
    pending = JSON.parse(fs.readFileSync(marker, 'utf8'));
  } catch (_) {
    return;
  }

  const installerPath = String(pending.installerPath || '');
  const version = pending.version || versionFromFilename(path.basename(installerPath));
  // 只有新版啟動器真的啟動後才清掉安裝檔；若使用者取消安裝，
  // 舊版重新開啟時版本仍較低，不會誤刪還沒安裝的更新檔。
  if (!version || compareVersions(version, app.getVersion()) > 0) return;
  if (!/^Ah-yoo-Game-Setup-.*\.exe$/i.test(path.basename(installerPath))) {
    try { fs.unlinkSync(marker); } catch (_) {}
    return;
  }

  try {
    fs.unlinkSync(installerPath);
    fs.unlinkSync(marker);
  } catch (err) {
    if (err?.code === 'ENOENT') {
      try { fs.unlinkSync(marker); } catch (_) {}
    } else if (attempt < 24) {
      // 安裝程式的完成頁可能還開著，檔案暫時被占用；稍後再清。
      setTimeout(() => cleanupCompletedLauncherUpdate(attempt + 1), 5000);
    }
  }
}
function safeSegment(value, fallback = 'download') {
  const safe = String(value || fallback).replace(/[\\/:*?"<>|]/g, '_').trim();
  return safe && safe !== '.' && safe !== '..' ? safe : fallback;
}
function launcherSessionFile() {
  return path.join(app.getPath('appData'), 'Ah yoo~', 'launcher-session.json');
}
function normalizeLauncherAccount(raw = {}) {
  const id = String(raw.id || raw.sub || raw.username || '').trim().slice(0, 128);
  const name = String(raw.name || raw.displayName || id || '玩家').trim().slice(0, 64);
  if (!id) return null;
  return {
    id,
    name,
    avatar: String(raw.avatar || raw.picture || '').slice(0, 2_500_000),
    email: String(raw.email || '').slice(0, 256),
    provider: raw.provider === 'google' ? 'google' : 'local',
    source: 'launcher',
    expiresAt: Date.now() + 30 * 24 * 60 * 60 * 1000,
  };
}
function writeLauncherSession() {
  if (!launcherAccount) return;
  const file = launcherSessionFile();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(launcherAccount, null, 2), { mode: 0o600 });
}
function setLauncherAccount(raw) {
  launcherAccount = normalizeLauncherAccount(raw);
  if (launcherAccount) writeLauncherSession();
  return launcherAccount;
}
function clearLauncherAccount() {
  launcherAccount = null;
  try { fs.unlinkSync(launcherSessionFile()); } catch (_) {}
  return true;
}
ipcMain.handle('account:set', (_e, account = {}) => setLauncherAccount(account));
ipcMain.handle('account:clear', () => clearLauncherAccount());

function gameDir(gameId) {
  const dir = path.join(downloadDir(), safeSegment(gameId, 'game'));
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}
function gameStateFile() { return path.join(downloadDir(), 'game-state.json'); }
function loadGameStates() {
  try { return JSON.parse(fs.readFileSync(gameStateFile(), 'utf8')); } catch (_) { return {}; }
}
function saveGameState(gameId, state) {
  const states = loadGameStates();
  states[gameId] = { ...(states[gameId] || {}), ...state, updatedAt: Date.now() };
  fs.writeFileSync(gameStateFile(), JSON.stringify(states, null, 2));
  return states[gameId];
}
function findExecutable(dir, depth = 0, preferredName = '') {
  if (!dir || depth > 4 || !fs.existsSync(dir)) return '';
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  if (preferredName) {
    const exact = entries.find((e) => e.isFile() && e.name.toLowerCase() === preferredName.toLowerCase());
    if (exact) return path.join(dir, exact.name);
  }
  const exes = entries
    .filter((e) => e.isFile() && /\.exe$/i.test(e.name) && !/unins|setup|install|elevate|createdump/i.test(e.name))
    .map((e) => path.join(dir, e.name))
    .sort((a, b) => fs.statSync(b).size - fs.statSync(a).size);
  if (exes.length && !preferredName) return exes[0];
  for (const entry of entries.filter((e) => e.isDirectory())) {
    const found = findExecutable(path.join(dir, entry.name), depth + 1, preferredName);
    if (found) return found;
  }
  return exes[0] || '';
}
function versionFromFilename(filename = '') {
  const match = String(filename).match(/(\d+\.\d+\.\d+)/);
  return match ? match[1] : '';
}
function parseVersionValue(value) {
  const match = String(value || '').match(/(\d+)\.(\d+)\.(\d+)/);
  return match ? `${match[1]}.${match[2]}.${match[3]}` : '';
}
function readJsonVersion(file) {
  try {
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    return parseVersionValue(data.version);
  } catch (_) {
    return '';
  }
}
// 舊版遊戲還沒有 version.json 時，從 Electron app.asar 裡的
// package.json 讀版本，讓使用者手動更新後啟動器也認得新版。
function readAsarPackageVersion(asarPath) {
  let fd;
  try {
    fd = fs.openSync(asarPath, 'r');
    const head = Buffer.alloc(16);
    if (fs.readSync(fd, head, 0, 16, 0) < 16) return '';
    const headerSize = head.readUInt32LE(4);
    if (!headerSize || headerSize > 64 * 1024 * 1024) return '';
    const header = Buffer.alloc(headerSize);
    fs.readSync(fd, header, 0, headerSize, 8);
    const jsonLength = header.readUInt32LE(4);
    const tree = JSON.parse(header.toString('utf8', 8, 8 + jsonLength));
    const file = tree?.files?.['package.json'];
    if (!file || file.unpacked || !file.size || file.size > 1024 * 1024) return '';
    const data = Buffer.alloc(file.size);
    fs.readSync(fd, data, 0, file.size, 8 + headerSize + Number(file.offset || 0));
    return parseVersionValue(JSON.parse(data.toString('utf8')).version);
  } catch (_) {
    return '';
  } finally {
    if (fd !== undefined) try { fs.closeSync(fd); } catch (_) {}
  }
}
// 已安裝版本以遊戲資料夾裡的實際檔案為準，不只看啟動器自己的
// game-state.json 紀錄：使用者手動下載新版安裝進 installed/ 後，
// 啟動器要能自己認出已經是最新版，不再誤提示更新。
function detectInstalledGameVersion(dir, executablePath) {
  const installedDir = path.join(dir, 'installed');
  const exeDir = executablePath ? path.dirname(executablePath) : '';
  const candidates = [];
  for (const base of [installedDir, exeDir]) {
    if (!base) continue;
    candidates.push(readJsonVersion(path.join(base, 'version.json')));
    candidates.push(readJsonVersion(path.join(base, 'resources', 'version.json')));
    candidates.push(readAsarPackageVersion(path.join(base, 'resources', 'app.asar')));
    candidates.push(readJsonVersion(path.join(base, 'package.json')));
  }
  const found = candidates.filter(Boolean);
  if (!found.length) return '';
  return found.sort((a, b) => compareVersions(b, a))[0];
}
function getGameState(gameId) {
  const id = safeSegment(gameId, 'game');
  const saved = loadGameStates()[id] || {};
  const dir = gameDir(id);
  const preferredName = saved.executableName || (id === 'ai-city' ? 'AI CITY.exe' : '');
  let executablePath = saved.executablePath && fs.existsSync(saved.executablePath)
    ? saved.executablePath
    : findExecutable(dir, 0, preferredName);
  const packagePath = saved.packagePath && fs.existsSync(saved.packagePath) ? saved.packagePath : '';
  if (!executablePath && packagePath && /\.exe$/i.test(packagePath) && saved.status === 'installed') {
    executablePath = packagePath;
  }
  const status = executablePath
    ? 'installed'
    : packagePath ? 'downloaded' : 'not-downloaded';
  const detectedVersion = status === 'installed'
    ? detectInstalledGameVersion(dir, executablePath)
    : '';
  const version = detectedVersion || saved.version || versionFromFilename(packagePath);
  // 手動更新後把偵測到的實際版本寫回紀錄，之後判斷就一致。
  if (detectedVersion && detectedVersion !== saved.version) {
    try {
      saveGameState(id, {
        status,
        executablePath,
        executableName: preferredName,
        version: detectedVersion,
      });
    } catch (_) {}
  }
  return {
    gameId: id,
    status,
    installed: status === 'installed',
    packagePath,
    executablePath,
    executableName: preferredName,
    version,
    versionSource: detectedVersion ? 'installed-files' : 'launcher-record',
    releaseTag: saved.releaseTag || '',
    releaseTitle: saved.releaseTitle || '',
    downloadDir: dir,
  };
}
function sendDownloadProgress(payload) {
  win?.webContents.send('download:progress', payload);
}
function runAndWait(file, args = [], options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(file, args, {
      cwd: path.dirname(file),
      stdio: 'ignore',
      windowsHide: options.windowsHide ?? true,
      windowsVerbatimArguments: !!options.windowsVerbatimArguments,
    });
    child.once('error', reject);
    child.once('exit', (code) => {
      const exitCode = code ?? 0;
      const allowed = options.allowedExitCodes || [0];
      if (!allowed.includes(exitCode)) {
        reject(new Error(`${path.basename(file)} 執行失敗（結束代碼 ${exitCode}）`));
      } else {
        resolve(exitCode);
      }
    });
  });
}
function bundled7zaPath() {
  const candidates = app.isPackaged
    ? [path.join(process.resourcesPath, 'tools', '7za.exe')]
    : [
        path.join(__dirname, '..', 'build', 'tools', '7za.exe'),
        path.join(__dirname, '..', 'node_modules', '7zip-bin', 'win', 'x64', '7za.exe'),
      ];
  return candidates.find((candidate) => fs.existsSync(candidate)) || '';
}
function findExactExecutable(dir, executableName, depth = 0) {
  if (!dir || !executableName || depth > 4 || !fs.existsSync(dir)) return '';
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const exact = entries.find(
    (e) => e.isFile() && e.name.toLowerCase() === executableName.toLowerCase(),
  );
  if (exact) return path.join(dir, exact.name);
  for (const entry of entries.filter((e) => e.isDirectory())) {
    const found = findExactExecutable(path.join(dir, entry.name), executableName, depth + 1);
    if (found) return found;
  }
  return '';
}
function findFileByNames(dir, names, depth = 0) {
  if (!dir || depth > 4 || !fs.existsSync(dir)) return '';
  const wanted = new Set(names.map((name) => name.toLowerCase()));
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const exact = entries.find((e) => e.isFile() && wanted.has(e.name.toLowerCase()));
  if (exact) return path.join(dir, exact.name);
  for (const entry of entries.filter((e) => e.isDirectory())) {
    const found = findFileByNames(path.join(dir, entry.name), names, depth + 1);
    if (found) return found;
  }
  return '';
}
function hasUsableExecutable(dir, executableName) {
  if (executableName) return !!findExactExecutable(dir, executableName);
  return !!findExecutable(dir, 0, '');
}
async function tryExtractInstallerPackage(file, dir, executableName) {
  if (process.platform !== 'win32') return '';
  const sevenZip = bundled7zaPath();
  if (!sevenZip) return '';

  const staging = path.join(dir, '.installed-staging');
  const appStaging = path.join(dir, '.installed-app');
  fs.rmSync(staging, { recursive: true, force: true });
  fs.rmSync(appStaging, { recursive: true, force: true });
  fs.mkdirSync(staging, { recursive: true });

  try {
    // electron-builder 的 NSIS 安裝包內含 app-64.7z，7za 能直接解出
    // 遊戲檔案。直接解到暫存區再換進 installed/，就不會被安裝程式
    // 記住的舊路徑或含空白路徑解析問題帶到啟動器資料夾外面。
    // 7za 對 NSIS 外殼可能回傳 1（警告：封存後還有資料），只要主程式
    // 有正確解出就視為成功。
    await runAndWait(sevenZip, ['x', '-y', `-o${staging}`, file], {
      windowsHide: true,
      allowedExitCodes: [0, 1],
    });
    if (hasUsableExecutable(staging, executableName)) return staging;

    const appPackage = findFileByNames(staging, [
      'app-64.7z',
      'app-32.7z',
      'app-arm64.7z',
      'app.7z',
    ]);
    if (!appPackage) return '';

    fs.mkdirSync(appStaging, { recursive: true });
    await runAndWait(sevenZip, ['x', '-y', `-o${appStaging}`, appPackage], {
      windowsHide: true,
      allowedExitCodes: [0, 1],
    });
    return hasUsableExecutable(appStaging, executableName) ? appStaging : '';
  } catch (_) {
    return '';
  }
}
function replaceInstalledDirectory(dir, staging, executableName) {
  const target = path.join(dir, 'installed');
  const backup = path.join(dir, '.installed-backup');
  fs.rmSync(backup, { recursive: true, force: true });
  let movedOldInstall = false;
  try {
    if (fs.existsSync(target)) {
      fs.renameSync(target, backup);
      movedOldInstall = true;
    }
    fs.renameSync(staging, target);
    fs.rmSync(backup, { recursive: true, force: true });
    return findExecutable(target, 0, executableName);
  } catch (err) {
    if (!fs.existsSync(target) && movedOldInstall && fs.existsSync(backup)) {
      try { fs.renameSync(backup, target); } catch (_) {}
    }
    if (/EPERM|EBUSY|EACCES/i.test(String(err.code || err.message))) {
      throw new Error('遊戲檔案正在使用中，請先關閉遊戲再更新');
    }
    throw err;
  }
}
async function installDownloadedFile(file, gameId, executableName = '') {
  const ext = path.extname(file).toLowerCase();
  if (ext === '.zip') {
    if (process.platform !== 'win32') throw new Error('ZIP 遊戲安裝目前只支援 Windows');
    const dir = gameDir(gameId);
    const target = path.join(dir, 'installed');
    const staging = path.join(dir, '.installed-staging');
    const backup = path.join(dir, '.installed-backup');
    fs.rmSync(staging, { recursive: true, force: true });
    fs.rmSync(backup, { recursive: true, force: true });
    fs.mkdirSync(staging, { recursive: true });
    try {
      const ps = `Expand-Archive -LiteralPath '${file.replace(/'/g, "''")}' -DestinationPath '${staging.replace(/'/g, "''")}' -Force`;
      await runAndWait('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', ps]);
      const stagedExecutable = findExecutable(staging, 0, executableName);
      if (!stagedExecutable) throw new Error('安裝檔裡找不到遊戲主程式' + (executableName ? `「${executableName}」` : ''));

      // 先完整解壓到暫存區，確認主程式存在後才換掉舊版；更新失敗時舊版還能玩。
      if (fs.existsSync(target)) fs.renameSync(target, backup);
      try {
        fs.renameSync(staging, target);
      } catch (err) {
        if (!fs.existsSync(target) && fs.existsSync(backup)) fs.renameSync(backup, target);
        throw err;
      }
      fs.rmSync(backup, { recursive: true, force: true });
      return findExecutable(target, 0, executableName);
    } catch (err) {
      fs.rmSync(staging, { recursive: true, force: true });
      if (!fs.existsSync(target) && fs.existsSync(backup)) {
        try { fs.renameSync(backup, target); } catch (_) {}
      }
      if (/EPERM|EBUSY|EACCES/i.test(String(err.code || err.message))) {
        throw new Error('遊戲檔案正在使用中，請先關閉遊戲再更新');
      }
      throw err;
    }
  }
  if (ext === '.exe' || ext === '.msi') {
    const dir = gameDir(gameId);
    const target = path.join(dir, 'installed');
    const backup = path.join(dir, '.installed-backup');
    const isInstaller = ext === '.msi' || /setup|install/i.test(path.basename(file));

    // 不是安裝程式的 EXE 視為免安裝主程式，直接放進 installed/。
    if (!isInstaller) {
      fs.mkdirSync(target, { recursive: true });
      const copied = path.join(target, executableName || path.basename(file));
      fs.copyFileSync(file, copied);
      return copied;
    }

    // EXE 安裝檔也要自動安裝到 download/<game-id>/installed/，
    // 不能讓它沿用上次記住的路徑（例如 D:\AI CITY），否則啟動器
    // 會在 download 裡找到舊主程式並誤以為已更新。先直接解出
    // 安裝包內容到暫存區並驗證主程式，成功後才換掉舊版；只有
    // 解不出來的安裝包才退回靜默安裝。失敗就還原舊版。
    if (ext === '.exe') {
      const extractedDir = await tryExtractInstallerPackage(file, dir, executableName);
      if (extractedDir) {
        try {
          const installedExecutable = replaceInstalledDirectory(dir, extractedDir, executableName);
          if (!installedExecutable) {
            throw new Error(`安裝包已解壓，但沒有把遊戲主程式安裝到 ${target}`);
          }
          return installedExecutable;
        } finally {
          fs.rmSync(path.join(dir, '.installed-staging'), { recursive: true, force: true });
          fs.rmSync(path.join(dir, '.installed-app'), { recursive: true, force: true });
        }
      }
      fs.rmSync(path.join(dir, '.installed-staging'), { recursive: true, force: true });
      fs.rmSync(path.join(dir, '.installed-app'), { recursive: true, force: true });
    }

    fs.rmSync(backup, { recursive: true, force: true });
    let movedOldInstall = false;
    try {
      if (fs.existsSync(target)) {
        fs.renameSync(target, backup);
        movedOldInstall = true;
      }
      fs.mkdirSync(target, { recursive: true });

      if (ext === '.msi') {
        await runAndWait('msiexec.exe', ['/i', file, '/quiet', '/norestart', `INSTALLDIR=${target}`], {
          windowsHide: false,
        });
      } else {
        // electron-builder 的 NSIS 會再用 StdUtils 解析 /D，路徑含
        // 空白（例如 D:\Ah yoo Game\...）時必須加引號，否則只會
        // 讀到空白前的片段，裝到啟動器資料夾外面。/D 仍放最後。
        await runAndWait(file, ['/S', `/D="${target}"`], {
          windowsHide: false,
          windowsVerbatimArguments: true,
        });
      }

      const installedExecutable = findExecutable(target, 0, executableName);
      if (!installedExecutable) {
        throw new Error(`安裝程式已結束，但沒有把遊戲主程式安裝到 ${target}`);
      }
      fs.rmSync(backup, { recursive: true, force: true });
      return installedExecutable;
    } catch (err) {
      try { fs.rmSync(target, { recursive: true, force: true }); } catch (_) {}
      if (movedOldInstall && fs.existsSync(backup)) {
        try { fs.renameSync(backup, target); } catch (_) {}
      }
      if (/EPERM|EBUSY|EACCES/i.test(String(err.code || err.message))) {
        throw new Error('遊戲檔案正在使用中，請先關閉遊戲再更新');
      }
      throw err;
    }
  }
  const error = await shell.openPath(file);
  if (error) throw new Error(error);
  return '';
}

ipcMain.handle('game:state', (_e, { gameId } = {}) => getGameState(gameId));
ipcMain.handle('game:launch', async (_e, { gameId, account } = {}) => {
  if (account) setLauncherAccount(account);
  else if (launcherAccount) writeLauncherSession();
  const state = getGameState(gameId);
  const target = state.executablePath;
  if (!target || !fs.existsSync(target)) throw new Error('還找不到已安裝的遊戲檔案，請先下載遊戲');

  const env = { ...process.env };
  delete env.AHYOO_ACCOUNT_JSON;
  let args = [];
  let accountTransport = launcherAccount ? 'session-file' : 'none';

  if (launcherAccount) {
    const json = JSON.stringify(launcherAccount);
    const encoded = Buffer.from(json, 'utf8').toString('base64url');
    // 使用者上傳的頭像可能是很長的 data URL。Windows 啟動參數有長度上限，
    // 太長時不要塞進參數／環境變數，改讓遊戲讀 launcher-session.json 裡的完整帳號。
    if (encoded.length <= 12000) {
      args = [`--ahyoo-account=${encoded}`];
      env.AHYOO_ACCOUNT_JSON = json;
      accountTransport = 'argument';
    }
  }

  const spawnGame = (spawnArgs, spawnEnv) => spawn(target, spawnArgs, {
    cwd: path.dirname(target),
    detached: true,
    stdio: 'ignore',
    windowsHide: false,
    env: spawnEnv,
  });

  let child;
  try {
    child = spawnGame(args, env);
  } catch (err) {
    if (err?.code !== 'ENAMETOOLONG' || !args.length) throw err;
    const fallbackEnv = { ...env };
    delete fallbackEnv.AHYOO_ACCOUNT_JSON;
    child = spawnGame([], fallbackEnv);
    accountTransport = 'session-file';
  }
  child.unref();
  return { launched: true, path: target, accountId: launcherAccount?.id || '', accountTransport };
});

/* 下載器：大檔案用多條連線分段下載（GitHub Release 資產支援
   Range），避免單條連線被限速時只剩 KB/s；伺服器不支援分段
   或分段失敗時，自動退回單連線。進度最多每 150ms 送一次，
   不再每個 chunk 都送 IPC 拖慢下載。 */
async function downloadToFile(url, part, baseProgress, expectedSha256, expectedSize) {
  let done = 0;
  let total = Number(expectedSize) || 0;
  let lastSentAt = 0;
  let lastSentDone = 0;
  let speedBps = 0;
  const report = (force = false) => {
    const now = Date.now();
    if (!force && now - lastSentAt < 150) return;
    if (lastSentAt && now > lastSentAt) {
      const instant = (done - lastSentDone) / ((now - lastSentAt) / 1000);
      speedBps = speedBps ? speedBps * 0.6 + instant * 0.4 : instant;
    }
    lastSentAt = now;
    lastSentDone = done;
    sendDownloadProgress({
      ...baseProgress,
      done,
      total,
      percent: total ? Math.min(100, Math.round(done / total * 100)) : -1,
      speedBps: Math.round(speedBps),
    });
  };
  const headers = {
    'User-Agent': 'Ah-yoo-Game-Launcher',
    'Accept-Encoding': 'identity',
  };
  const verifyHash = async () => {
    if (!expectedSha256) return;
    const hash = crypto.createHash('sha256');
    for await (const chunk of fs.createReadStream(part, { highWaterMark: 1024 * 1024 })) {
      hash.update(chunk);
    }
    if (hash.digest('hex').toLowerCase() !== String(expectedSha256).toLowerCase()) {
      throw new Error('下載檔案驗證失敗，請重新下載');
    }
  };

  async function downloadSingle() {
    done = 0;
    const res = await fetch(url, { redirect: 'follow', headers });
    if (!res.ok || !res.body) throw new Error('下載失敗 HTTP ' + res.status);
    total = Number(res.headers.get('content-length') || 0) || total;
    const out = fs.createWriteStream(part, { highWaterMark: 1024 * 1024 });
    try {
      for await (const chunk of res.body) {
        done += chunk.length;
        if (!out.write(chunk)) await new Promise((resolve) => out.once('drain', resolve));
        report();
      }
      await new Promise((resolve, reject) => out.end((err) => err ? reject(err) : resolve()));
    } catch (err) {
      out.destroy();
      throw err;
    }
    report(true);
  }

  async function downloadParallel() {
    // 先用 1 byte 的 Range 請求確認伺服器支援分段並取得總大小。
    const probe = await fetch(url, {
      redirect: 'follow',
      headers: { ...headers, Range: 'bytes=0-0' },
    });
    if (probe.status !== 206) {
      try { await probe.body?.cancel(); } catch (_) {}
      return false;
    }
    const range = String(probe.headers.get('content-range') || '');
    const probedTotal = Number(range.split('/')[1] || 0);
    try { await probe.body?.cancel(); } catch (_) {}
    if (!probedTotal || probedTotal < 8 * 1024 * 1024) return false;
    total = probedTotal;

    const connections = 6;
    const chunkSize = Math.ceil(total / connections);
    const handle = await fs.promises.open(part, 'w');
    try {
      await handle.truncate(total);
      const workers = [];
      for (let i = 0; i < connections; i++) {
        const start = i * chunkSize;
        const end = Math.min(total - 1, start + chunkSize - 1);
        if (start > end) break;
        workers.push((async () => {
          let lastError;
          for (let attempt = 0; attempt < 3; attempt++) {
            let written = 0;
            try {
              const res = await fetch(url, {
                redirect: 'follow',
                headers: { ...headers, Range: `bytes=${start}-${end}` },
              });
              if (res.status !== 206 || !res.body) throw new Error('分段下載失敗 HTTP ' + res.status);
              for await (const chunk of res.body) {
                await handle.write(chunk, 0, chunk.length, start + written);
                written += chunk.length;
                done += chunk.length;
                report();
              }
              if (written !== end - start + 1) throw new Error('分段下載不完整');
              return;
            } catch (err) {
              lastError = err;
              done -= written;
              if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, 800 * (attempt + 1)));
            }
          }
          throw lastError;
        })());
      }
      await Promise.all(workers);
    } finally {
      await handle.close();
    }
    if (done !== total) throw new Error('下載不完整，請重新下載');
    report(true);
    return true;
  }

  try {
    let parallelOk = false;
    try {
      parallelOk = await downloadParallel();
    } catch (_) {
      parallelOk = false;
    }
    if (!parallelOk) await downloadSingle();
    await verifyHash();
  } catch (err) {
    try { fs.unlinkSync(part); } catch (_) {}
    throw err;
  }
  return { done, total };
}

ipcMain.handle('download:start', async (_e, options = {}) => {
  const {
    url,
    filename,
    kind = 'game',
    gameId = 'game',
    autoInstall = true,
    operation = kind === 'game' ? 'install' : 'update',
    version = '',
    releaseTag = '',
    releaseTitle = '',
    executableName = '',
    expectedSha256 = '',
    expectedSize = 0,
  } = options;
  if (!/^https:\/\//.test(url || '')) throw new Error('只允許 https 下載');
  const safe = safeSegment(filename, kind === 'update' ? 'Ah-yoo-Game-Setup.exe' : 'download');
  const destDir = kind === 'game' ? gameDir(gameId) : launcherUpdateDir();
  const dest = path.join(destDir, safe);
  const part = dest + '.part';
  const baseProgress = { kind, gameId, filename: safe, phase: 'downloading', operation, version };
  sendDownloadProgress({ ...baseProgress, done: 0, total: 0, percent: 0 });

  const { done, total } = await downloadToFile(url, part, baseProgress, expectedSha256, expectedSize);
  fs.renameSync(part, dest);

  sendDownloadProgress({ ...baseProgress, done, total: total || done, percent: 100, phase: autoInstall ? 'installing' : 'downloaded' });

  if (kind === 'update') {
    if (autoInstall) {
      rememberPendingLauncherUpdate(dest, version);
      const child = spawn(dest, ['--updated', '--ahyoo-auto-delete-installer'], {
        cwd: path.dirname(dest),
        detached: true,
        stdio: 'ignore',
        windowsHide: false,
      });
      child.unref();
      // 安裝檔在 Windows「下載」資料夾，不在啟動器目錄裡；
      // 先讓安裝程式啟動，再關閉目前啟動器，避免檔案被占用。
      setTimeout(() => app.quit(), 900);
    }
    return { path: dest, status: autoInstall ? 'installing' : 'downloaded', downloadDir: destDir };
  }

  if (kind === 'game') {
    const previous = getGameState(gameId);
    saveGameState(gameId, {
      status: previous.installed ? 'installed' : 'downloaded',
      pendingPackagePath: dest,
      pendingVersion: version || versionFromFilename(safe),
    });
    let executablePath = previous.executablePath || '';
    try {
      if (autoInstall) {
        executablePath = await installDownloadedFile(dest, gameId, executableName);
        if (!executablePath || !fs.existsSync(executablePath)) {
          throw new Error('安裝完成但找不到遊戲主程式' + (executableName ? `「${executableName}」` : ''));
        }
      }
    } catch (err) {
      // 更新失敗時保留舊版狀態與主程式，不把版本號提前改成新版。
      saveGameState(gameId, {
        status: previous.installed ? 'installed' : 'downloaded',
        packagePath: previous.packagePath || dest,
        executablePath: previous.executablePath || '',
        version: previous.version || '',
        pendingPackagePath: dest,
        pendingVersion: version || versionFromFilename(safe),
      });
      throw err;
    }
    const state = saveGameState(gameId, {
      status: autoInstall ? 'installed' : (previous.installed ? 'installed' : 'downloaded'),
      packagePath: dest,
      executablePath,
      executableName: executableName || previous.executableName || '',
      version: autoInstall ? (version || versionFromFilename(safe)) : (previous.version || ''),
      releaseTag,
      releaseTitle,
      pendingPackagePath: '',
      pendingVersion: '',
      installedAt: autoInstall ? Date.now() : undefined,
    });
    sendDownloadProgress({ ...baseProgress, done, total: total || done, percent: 100, phase: autoInstall ? 'installed' : 'downloaded' });
    return { path: dest, ...getGameState(gameId), savedStatus: state.status };
  }

  return { path: dest, status: 'downloaded', downloadDir: destDir };
});

/* ---------- Google / 網站帳號安全儲存 ----------
   v1.3.0 起玩家不需要 Client Secret。啟動器開啟網站 outh-account，
   網站完成帳號選擇後回傳一次性 code；若回傳 Google token，
   只加密存在這台電腦的 userData，不寫入原始碼、GitHub 或安裝包。 */
const secureFile = () => path.join(app.getPath('userData'), 'google-secure.bin');
function loadSecure() {
  try {
    const raw = fs.readFileSync(secureFile());
    const text = safeStorage.isEncryptionAvailable() ? safeStorage.decryptString(raw) : raw.toString('utf8');
    const data = JSON.parse(text);
    return { clientSecret: data.clientSecret || '', accounts: data.accounts || {} };
  } catch (_) {
    return { clientSecret: '', accounts: {} };
  }
}
function saveSecure(data) {
  const text = JSON.stringify(data);
  const raw = safeStorage.isEncryptionAvailable() ? safeStorage.encryptString(text) : Buffer.from(text, 'utf8');
  fs.mkdirSync(path.dirname(secureFile()), { recursive: true });
  fs.writeFileSync(secureFile(), raw, { mode: 0o600 });
}
function rememberClientSecret(clientSecret) {
  if (!clientSecret) return loadSecure().clientSecret;
  const data = loadSecure();
  data.clientSecret = String(clientSecret).trim();
  saveSecure(data);
  return data.clientSecret;
}
ipcMain.handle('google:save-credentials', (_e, { clientSecret } = {}) => {
  rememberClientSecret(clientSecret);
  return { hasClientSecret: !!loadSecure().clientSecret };
});
ipcMain.handle('google:has-secret', () => !!loadSecure().clientSecret);
ipcMain.handle('google:clear', (_e, { sub } = {}) => {
  const data = loadSecure();
  if (sub) delete data.accounts[sub];
  saveSecure(data);
  return true;
});

function normalizeBackendUrl(value) {
  const url = String(value || '').trim().replace(/\/$/, '');
  if (!url) return '';
  if (!/^https:\/\//.test(url) && !/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/.test(url)) {
    throw new Error('Google 登入後端必須使用 https 網址');
  }
  return url;
}
async function googleTokenRequest(params, backendUrl = '') {
  const backend = normalizeBackendUrl(backendUrl);
  if (backend) {
    const res = await fetch(backend, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        grantType: params.grant_type,
        code: params.code || '',
        codeVerifier: params.code_verifier || '',
        redirectUri: params.redirect_uri || '',
        refreshToken: params.refresh_token || '',
      }),
    });
    const token = await res.json().catch(() => ({}));
    if (!res.ok || !token.access_token) {
      throw new Error(token.error_description || token.error || ('Google 登入後端錯誤 HTTP ' + res.status));
    }
    return token;
  }
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params),
  });
  const token = await res.json().catch(() => ({}));
  if (!res.ok || !token.access_token) {
    const detail = token.error_description || token.error || ('HTTP ' + res.status);
    if (/client_secret is missing/i.test(detail)) throw new Error('還沒設定 Google Client Secret，請在設定貼上後再登入');
    if (/invalid_client|client secret.*invalid|unauthorized_client/i.test(detail)) throw new Error('Google Client Secret 不正確，請到 Google Cloud 重新複製');
    throw new Error('Google 登入失敗：' + detail);
  }
  return token;
}
function storeGoogleTokens(sub, token) {
  const data = loadSecure();
  const old = data.accounts[sub] || {};
  data.accounts[sub] = {
    accessToken: token.access_token,
    refreshToken: token.refresh_token || old.refreshToken || '',
    expiresAt: Date.now() + Math.max(60, Number(token.expires_in || 3600) - 60) * 1000,
  };
  saveSecure(data);
  return data.accounts[sub];
}
async function getGoogleAccessToken(clientId, sub, backendUrl = '') {
  const data = loadSecure();
  const account = data.accounts[sub];
  if (!account) throw new Error('Google 登入已失效，請重新綁定');
  if (account.accessToken && account.expiresAt > Date.now()) return account.accessToken;
  if (!account.refreshToken) throw new Error('Google 登入已過期，請重新綁定');
  if (!backendUrl && !data.clientSecret) throw new Error('還沒設定 Google 登入後端或 Client Secret');
  const token = await googleTokenRequest({
    client_id: clientId,
    client_secret: data.clientSecret,
    refresh_token: account.refreshToken,
    grant_type: 'refresh_token',
  }, backendUrl);
  return storeGoogleTokens(sub, token).accessToken;
}

const DRIVE_PROFILE_NAME = 'ahyoo-profile.json';
async function driveFetch(accessToken, url, options = {}) {
  const res = await fetch(url, {
    ...options,
    headers: { Authorization: 'Bearer ' + accessToken, ...(options.headers || {}) },
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    if (/Drive API has not been used|accessNotConfigured|SERVICE_DISABLED/i.test(body)) {
      throw new Error('Google Drive API 還沒啟用，請到 Google Cloud「API 和服務 → 程式庫」啟用後再試');
    }
    throw new Error('Google Drive 同步失敗（HTTP ' + res.status + '）');
  }
  return res;
}
async function findDriveProfile(accessToken) {
  const q = encodeURIComponent(`name='${DRIVE_PROFILE_NAME}' and trashed=false`);
  const url = `https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&q=${q}&fields=files(id,name,modifiedTime)&pageSize=1`;
  const data = await (await driveFetch(accessToken, url)).json();
  return data.files?.[0] || null;
}
ipcMain.handle('google:profile-load', async (_e, { clientId, sub, backendUrl } = {}) => {
  const accessToken = await getGoogleAccessToken(clientId, sub, backendUrl);
  const file = await findDriveProfile(accessToken);
  if (!file) return null;
  const res = await driveFetch(accessToken, `https://www.googleapis.com/drive/v3/files/${file.id}?alt=media`);
  return await res.json();
});
ipcMain.handle('google:profile-save', async (_e, { clientId, sub, profile, backendUrl } = {}) => {
  const text = JSON.stringify(profile || {});
  if (text.length > 2_500_000) throw new Error('頭像檔案太大，請換一張較小的圖片');
  const accessToken = await getGoogleAccessToken(clientId, sub, backendUrl);
  const existing = await findDriveProfile(accessToken);
  const boundary = 'ahyoo-' + crypto.randomBytes(12).toString('hex');
  const metadata = existing ? { name: DRIVE_PROFILE_NAME } : { name: DRIVE_PROFILE_NAME, parents: ['appDataFolder'] };
  const body = [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    JSON.stringify(metadata),
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    text,
    `--${boundary}--`,
    '',
  ].join('\r\n');
  const url = existing
    ? `https://www.googleapis.com/upload/drive/v3/files/${existing.id}?uploadType=multipart`
    : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart';
  await driveFetch(accessToken, url, {
    method: existing ? 'PATCH' : 'POST',
    headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
    body,
  });
  return true;
});

// v1.3.0 Google / 網站帳號登入：
// 啟動器開啟 https://ahyoo-gamer-v3.pages.dev/#/outh-account，
// 網站讓玩家使用目前已登入的網站帳號，或改用其他 Google 帳號；
// 完成後網站 redirect 回 127.0.0.1，啟動器再用一次性 code 換取帳號資料。
function decodeProfileParam(value) {
  if (!value) return null;
  try {
    const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(Buffer.from(normalized, 'base64').toString('utf8'));
  } catch (_) {
    return null;
  }
}
function normalizeAuthInfo(raw = {}) {
  const profile = raw.profile || raw.user || raw;
  const sub = String(profile.sub || profile.id || profile.userId || profile.uid || '');
  const email = String(profile.email || '');
  const name = String(profile.name || profile.displayName || email.split('@')[0] || '玩家');
  const picture = String(profile.picture || profile.avatar || profile.avatarUrl || '');
  if (!sub || (!email && !name)) throw new Error('網站沒有回傳完整帳號資料，請再試一次');
  return { sub, email, name, picture, source: raw.source || profile.source || 'website' };
}
async function exchangeOuthAccountCode({ exchangeUrl, code, verifier, clientId, redirectUri }) {
  const endpoint = normalizeBackendUrl(exchangeUrl);
  if (!endpoint) throw new Error('尚未設定網站登入交換網址');
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      grantType: 'authorization_code',
      code,
      codeVerifier: verifier,
      clientId,
      redirectUri,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error_description || data.error || ('網站登入交換失敗 HTTP ' + res.status));
  return data;
}

ipcMain.handle('google:bind', async (_e, { clientId, authPageUrl, exchangeUrl } = {}) => {
  if (!clientId) throw new Error('尚未設定應用程式 Client ID');
  const pageUrl = String(authPageUrl || '').trim();
  if (!/^https:\/\//.test(pageUrl)) throw new Error('網站登入頁必須使用 https 網址');

  const verifier = crypto.randomBytes(32).toString('base64url');
  const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
  const state = crypto.randomBytes(16).toString('hex');

  return await new Promise((resolve, reject) => {
    let port = 0;
    let settled = false;
    const finish = (fn, value) => { if (!settled) { settled = true; clearTimeout(timer); fn(value); } };
    const server = http.createServer(async (req, res) => {
      try {
        const u = new URL(req.url, 'http://127.0.0.1');
        if (u.pathname !== '/oauth2callback') { res.writeHead(404).end(); return; }
        if (u.searchParams.get('state') !== state) throw new Error('登入驗證失敗，請重新登入');
        if (u.searchParams.get('error')) throw new Error(u.searchParams.get('error_description') || '登入已被取消');

        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end('<body style="font-family:sans-serif;background:#0d1017;color:#fff;text-align:center;padding-top:15vh"><h2>登入完成</h2><p>可以關閉這個分頁，回到 Ah yoo~ Game 了。</p></body>');
        server.close();

        const redirectUri = `http://127.0.0.1:${port}/oauth2callback`;
        let data = null;
        const code = u.searchParams.get('code');
        if (code) {
          data = await exchangeOuthAccountCode({ exchangeUrl, code, verifier, clientId, redirectUri });
        } else {
          const profile = decodeProfileParam(u.searchParams.get('profile')) || {
            sub: u.searchParams.get('sub') || u.searchParams.get('id') || '',
            email: u.searchParams.get('email') || '',
            name: u.searchParams.get('name') || '',
            picture: u.searchParams.get('picture') || u.searchParams.get('avatar') || '',
          };
          data = { profile, source: u.searchParams.get('source') || 'website' };
        }

        const info = normalizeAuthInfo(data);
        const token = data.token || data;
        const hasGoogleToken = !!(token.access_token || token.accessToken);
        if (hasGoogleToken) {
          storeGoogleTokens(info.sub, {
            access_token: token.access_token || token.accessToken,
            refresh_token: token.refresh_token || token.refreshToken || '',
            expires_in: token.expires_in || token.expiresIn || 3600,
          });
        }
        finish(resolve, { ...info, hasGoogleToken });
      } catch (err) {
        server.close();
        finish(reject, err);
      }
    });
    const timer = setTimeout(() => { server.close(); finish(reject, new Error('登入逾時，請再試一次')); }, 300000);
    server.listen(0, '127.0.0.1', () => {
      port = server.address().port;
      const redirectUri = `http://127.0.0.1:${port}/oauth2callback`;
      const params = new URLSearchParams({
        client_id: clientId,
        redirect_uri: redirectUri,
        response_type: 'code',
        scope: 'openid email profile https://www.googleapis.com/auth/drive.appdata',
        state,
        code_challenge: challenge,
        code_challenge_method: 'S256',
        prompt: 'select_account',
        app: 'ahyoo-game-launcher',
        app_version: app.getVersion(),
      });
      const separator = pageUrl.includes('?') ? '&' : '?';
      shell.openExternal(pageUrl + separator + params.toString());
    });
  });
});
