const { app, BrowserWindow, ipcMain, shell, dialog, safeStorage } = require('electron');
const path = require('path');
const fs = require('fs');
const http = require('http');
const crypto = require('crypto');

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

// 下載更新 / 遊戲檔到「下載」資料夾，回報進度，下載完詢問是否開啟
ipcMain.handle('download:start', async (_e, { url, filename }) => {
  if (!/^https:\/\//.test(url)) throw new Error('只允許 https 下載');
  const safe = (filename || 'download').replace(/[\\/:*?"<>|]/g, '_');
  const dest = path.join(app.getPath('downloads'), safe);
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok) throw new Error('下載失敗 HTTP ' + res.status);
  const total = Number(res.headers.get('content-length') || 0);
  let done = 0;
  const out = fs.createWriteStream(dest);
  for await (const chunk of res.body) {
    done += chunk.length; out.write(chunk);
    win?.webContents.send('download:progress', { done, total, percent: total ? Math.round(done / total * 100) : -1 });
  }
  await new Promise((r) => out.end(r));
  const { response } = await dialog.showMessageBox(win, {
    type: 'info', title: '下載完成', message: `${safe} 已下載完成`,
    detail: dest, buttons: ['立即開啟 / 安裝', '稍後'], defaultId: 0,
  });
  if (response === 0) await shell.openPath(dest);
  return dest;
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
