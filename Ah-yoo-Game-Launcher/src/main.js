const { app, BrowserWindow, ipcMain, shell, safeStorage } = require('electron');
const path = require('path');
const fs = require('fs');
const http = require('http');
const crypto = require('crypto');
const { spawn } = require('child_process');

let win;
function createWindow() {
  win = new BrowserWindow({
    width: 1280, height: 800, minWidth: 1024, minHeight: 680,
    backgroundColor: '#0d1017', autoHideMenuBar: true, show: false,
    title: 'Ah yoo~ Game',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false },
  });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.once('ready-to-show', () => win.show());
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
}
app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());
app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });

ipcMain.handle('app:version', () => app.getVersion());
ipcMain.handle('shell:open', (_e, url) => { if (/^https:\/\//.test(url)) shell.openExternal(url); });

/* ---------- 下載、安裝與啟動 ----------
   所有下載都放在啟動器專案資料夾的 download/ 裡：
   - 啟動器更新：download/Ah-yoo-Game-Setup-x.x.x.exe
   - 遊戲：download/<game-id>/<遊戲安裝檔>
   遊戲本體還在開發中時，介面與狀態邏輯先完成；之後只要 GitHub
   出現對應遊戲檔，就能沿用這套下載、安裝與啟動流程。 */
function projectDir() {
  return app.isPackaged ? path.dirname(process.execPath) : path.join(__dirname, '..');
}
function downloadDir() {
  const dir = path.join(projectDir(), 'download');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}
function safeSegment(value, fallback = 'download') {
  const safe = String(value || fallback).replace(/[\\/:*?"<>|]/g, '_').trim();
  return safe && safe !== '.' && safe !== '..' ? safe : fallback;
}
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
function findExecutable(dir, depth = 0) {
  if (!dir || depth > 4 || !fs.existsSync(dir)) return '';
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const exes = entries
    .filter((e) => e.isFile() && /\.exe$/i.test(e.name) && !/unins|setup|install/i.test(e.name))
    .map((e) => path.join(dir, e.name))
    .sort((a, b) => fs.statSync(b).size - fs.statSync(a).size);
  if (exes.length) return exes[0];
  for (const entry of entries.filter((e) => e.isDirectory())) {
    const found = findExecutable(path.join(dir, entry.name), depth + 1);
    if (found) return found;
  }
  return '';
}
function getGameState(gameId) {
  const id = safeSegment(gameId, 'game');
  const saved = loadGameStates()[id] || {};
  const dir = gameDir(id);
  let executablePath = saved.executablePath && fs.existsSync(saved.executablePath)
    ? saved.executablePath
    : findExecutable(dir);
  const packagePath = saved.packagePath && fs.existsSync(saved.packagePath) ? saved.packagePath : '';
  if (!executablePath && packagePath && /\.exe$/i.test(packagePath) && saved.status === 'installed') {
    executablePath = packagePath;
  }
  const status = executablePath || saved.status === 'installed'
    ? 'installed'
    : packagePath ? 'downloaded' : 'not-downloaded';
  return { gameId: id, status, installed: status === 'installed', packagePath, executablePath, downloadDir: dir };
}
function sendDownloadProgress(payload) {
  win?.webContents.send('download:progress', payload);
}
function runAndWait(file, args = []) {
  return new Promise((resolve, reject) => {
    const child = spawn(file, args, { cwd: path.dirname(file), stdio: 'ignore', windowsHide: false });
    child.once('error', reject);
    child.once('exit', (code) => resolve(code ?? 0));
  });
}
async function installDownloadedFile(file, gameId) {
  const ext = path.extname(file).toLowerCase();
  if (ext === '.zip') {
    const target = path.join(gameDir(gameId), 'installed');
    fs.mkdirSync(target, { recursive: true });
    if (process.platform === 'win32') {
      const ps = `Expand-Archive -LiteralPath '${file.replace(/'/g, "''")}' -DestinationPath '${target.replace(/'/g, "''")}' -Force`;
      await runAndWait('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', ps]);
    }
    return findExecutable(target);
  }
  if (ext === '.exe' || ext === '.msi') {
    await runAndWait(file);
    return findExecutable(gameDir(gameId));
  }
  const error = await shell.openPath(file);
  if (error) throw new Error(error);
  return '';
}

ipcMain.handle('game:state', (_e, { gameId } = {}) => getGameState(gameId));
ipcMain.handle('game:launch', async (_e, { gameId } = {}) => {
  const state = getGameState(gameId);
  const target = state.executablePath || state.packagePath;
  if (!target || !fs.existsSync(target)) throw new Error('還找不到已安裝的遊戲檔案，請先下載遊戲');
  const child = spawn(target, [], { cwd: path.dirname(target), detached: true, stdio: 'ignore', windowsHide: false });
  child.unref();
  return { launched: true, path: target };
});

ipcMain.handle('download:start', async (_e, options = {}) => {
  const { url, filename, kind = 'game', gameId = 'game', autoInstall = true } = options;
  if (!/^https:\/\//.test(url || '')) throw new Error('只允許 https 下載');
  const safe = safeSegment(filename, kind === 'update' ? 'Ah-yoo-Game-Setup.exe' : 'download');
  const destDir = kind === 'game' ? gameDir(gameId) : downloadDir();
  const dest = path.join(destDir, safe);
  const part = dest + '.part';
  const baseProgress = { kind, gameId, filename: safe, phase: 'downloading' };
  sendDownloadProgress({ ...baseProgress, done: 0, total: 0, percent: 0 });

  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok || !res.body) throw new Error('下載失敗 HTTP ' + res.status);
  const total = Number(res.headers.get('content-length') || 0);
  let done = 0;
  const out = fs.createWriteStream(part);
  try {
    for await (const chunk of res.body) {
      done += chunk.length;
      if (!out.write(chunk)) await new Promise((resolve) => out.once('drain', resolve));
      sendDownloadProgress({
        ...baseProgress,
        done,
        total,
        percent: total ? Math.min(100, Math.round(done / total * 100)) : -1,
      });
    }
    await new Promise((resolve, reject) => out.end((err) => err ? reject(err) : resolve()));
    fs.renameSync(part, dest);
  } catch (err) {
    out.destroy();
    try { fs.unlinkSync(part); } catch (_) {}
    throw err;
  }

  sendDownloadProgress({ ...baseProgress, done, total: total || done, percent: 100, phase: autoInstall ? 'installing' : 'downloaded' });

  if (kind === 'update') {
    if (autoInstall) {
      const child = spawn(dest, [], { cwd: path.dirname(dest), detached: true, stdio: 'ignore', windowsHide: false });
      child.unref();
      // 先讓安裝程式啟動，再關閉目前啟動器，避免檔案被占用。
      setTimeout(() => app.quit(), 900);
    }
    return { path: dest, status: autoInstall ? 'installing' : 'downloaded', downloadDir: downloadDir() };
  }

  if (kind === 'game') {
    saveGameState(gameId, { status: 'downloaded', packagePath: dest, executablePath: '' });
    let executablePath = '';
    if (autoInstall) executablePath = await installDownloadedFile(dest, gameId);
    const state = saveGameState(gameId, {
      status: autoInstall ? 'installed' : 'downloaded',
      packagePath: dest,
      executablePath,
      installedAt: autoInstall ? Date.now() : undefined,
    });
    sendDownloadProgress({ ...baseProgress, done, total: total || done, percent: 100, phase: autoInstall ? 'installed' : 'downloaded' });
    return { path: dest, ...getGameState(gameId), savedStatus: state.status };
  }

  return { path: dest, status: 'downloaded', downloadDir: downloadDir() };
});

/* ---------- Google 安全儲存 ----------
   Client Secret 與 Google token 只加密存在這台電腦的 userData，
   不寫入原始碼、GitHub 或安裝包。 */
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

async function googleTokenRequest(params) {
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
async function getGoogleAccessToken(clientId, sub) {
  const data = loadSecure();
  const account = data.accounts[sub];
  if (!account) throw new Error('Google 登入已失效，請重新綁定');
  if (account.accessToken && account.expiresAt > Date.now()) return account.accessToken;
  if (!account.refreshToken) throw new Error('Google 登入已過期，請重新綁定');
  if (!data.clientSecret) throw new Error('還沒設定 Google Client Secret');
  const token = await googleTokenRequest({
    client_id: clientId,
    client_secret: data.clientSecret,
    refresh_token: account.refreshToken,
    grant_type: 'refresh_token',
  });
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
ipcMain.handle('google:profile-load', async (_e, { clientId, sub } = {}) => {
  const accessToken = await getGoogleAccessToken(clientId, sub);
  const file = await findDriveProfile(accessToken);
  if (!file) return null;
  const res = await driveFetch(accessToken, `https://www.googleapis.com/drive/v3/files/${file.id}?alt=media`);
  return await res.json();
});
ipcMain.handle('google:profile-save', async (_e, { clientId, sub, profile } = {}) => {
  const text = JSON.stringify(profile || {});
  if (text.length > 2_500_000) throw new Error('頭像檔案太大，請換一張較小的圖片');
  const accessToken = await getGoogleAccessToken(clientId, sub);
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

// Google 登入：OAuth 2.0 + PKCE + loopback；電腦版用戶端仍需要 Client Secret
ipcMain.handle('google:bind', async (_e, { clientId, clientSecret } = {}) => {
  if (!clientId) throw new Error('尚未設定 Google Client ID');
  const secret = rememberClientSecret(clientSecret);
  if (!secret) throw new Error('還沒設定 Google Client Secret，請先貼上後再登入');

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
        const code = u.searchParams.get('code');
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end('<body style="font-family:sans-serif;background:#0d1017;color:#fff;text-align:center;padding-top:15vh"><h2>Google 登入完成</h2><p>可以關閉這個分頁，回到 Ah yoo~ Game 了。</p></body>');
        server.close();
        if (!code || u.searchParams.get('state') !== state) return finish(reject, new Error('Google 授權被取消'));
        const token = await googleTokenRequest({
          code,
          client_id: clientId,
          client_secret: secret,
          code_verifier: verifier,
          grant_type: 'authorization_code',
          redirect_uri: `http://127.0.0.1:${port}/oauth2callback`,
        });
        const infoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
          headers: { Authorization: 'Bearer ' + token.access_token },
        });
        const info = await infoRes.json();
        if (!info.sub || !info.email) throw new Error('讀不到 Google 帳號資料，請再試一次');
        storeGoogleTokens(info.sub, token);
        finish(resolve, { sub: info.sub, email: info.email, name: info.name, picture: info.picture });
      } catch (err) {
        server.close();
        finish(reject, err);
      }
    });
    const timer = setTimeout(() => { server.close(); finish(reject, new Error('Google 登入逾時，請再試一次')); }, 180000);
    server.listen(0, '127.0.0.1', () => {
      port = server.address().port;
      const auth = 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({
        client_id: clientId,
        redirect_uri: `http://127.0.0.1:${port}/oauth2callback`,
        response_type: 'code',
        scope: 'openid email profile https://www.googleapis.com/auth/drive.appdata',
        state,
        code_challenge: challenge,
        code_challenge_method: 'S256',
        access_type: 'offline',
        prompt: 'select_account consent',
      });
      shell.openExternal(auth);
    });
  });
});
