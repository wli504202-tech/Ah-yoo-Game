'use strict';
/* AI CITY — 智慧城市（Electron 主程式）
   帳號對接（給 Ah yoo~ Game 啟動器 v1.4.0）：
   1) 啟動參數： "AI CITY.exe" --ahyoo-account=<base64url(JSON)>
      JSON: { id, name, avatar, email, provider: "google"|"local", source: "launcher" }
      只傳顯示資料，絕不傳密碼、Client Secret 或 Google token。
   2) 環境變數： AHYOO_ACCOUNT_JSON=<JSON>
   3) 共用 session 檔： %APPDATA%\Ah yoo~\launcher-session.json
      （或 %APPDATA%\Ah yoo Game\launcher-session.json），格式同上，可加 expiresAt。
   三者都抓不到時，遊戲顯示自己的登入 UI（本地帳號 / Google 綁定）。 */
const { app, BrowserWindow, ipcMain, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const http = require('http');
const crypto = require('crypto');

const GOOGLE = {
  // 與啟動器相同的「應用程式（電腦版）」OAuth 用戶端 ID（公開識別碼，不是密鑰）
  desktopClientId: '775151356322-7sjs9eue38mqko0f6j5ocbsnqq7pccb1.apps.googleusercontent.com',
  authPageUrl: 'https://ahyoo-gamer-v3.pages.dev/#/outh-account',
  exchangeUrl: 'https://ahyoo-gamer-v3.pages.dev/api/outh-account/exchange',
};

app.disableHardwareAcceleration();
let win;
function createWindow() {
  win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 1024, minHeight: 640,
    backgroundColor: '#0a1226', autoHideMenuBar: true, show: false,
    title: 'AI CITY — 智慧城市',
    icon: path.join(__dirname, 'renderer', 'assets', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false },
  });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.once('ready-to-show', () => win.show());
  win.on('resize', () => { if (!win.isDestroyed()) win.webContents.invalidate(); });
  win.on('maximize', () => { if (!win.isDestroyed()) win.webContents.invalidate(); });
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
}
app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());
app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });

/* ---------- 啟動器帳號 ---------- */
function normalizeAccount(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const p = raw.profile || raw.user || raw;
  const id = String(p.id || p.sub || p.userId || p.uid || p.username || '').trim();
  if (!id) return null;
  if (raw.expiresAt && Number(raw.expiresAt) < Date.now()) return null;
  const provider = String(p.provider || raw.provider || (p.email ? 'google' : 'local')).toLowerCase() === 'google' ? 'google' : 'local';
  return {
    id,
    name: String(p.name || p.displayName || p.username || (p.email || '').split('@')[0] || '玩家'),
    avatar: String(p.avatar || p.picture || p.avatarUrl || ''),
    email: String(p.email || ''),
    provider,
    source: String(raw.source || p.source || 'launcher'),
  };
}
function accountFromArgv() {
  for (const arg of process.argv.slice(1)) {
    if (arg.startsWith('--ahyoo-account=')) {
      try {
        const b64 = arg.slice('--ahyoo-account='.length).replace(/-/g, '+').replace(/_/g, '/');
        return normalizeAccount(JSON.parse(Buffer.from(b64, 'base64').toString('utf8')));
      } catch (_) { return null; }
    }
  }
  if (process.env.AHYOO_ACCOUNT_JSON) {
    try { return normalizeAccount(JSON.parse(process.env.AHYOO_ACCOUNT_JSON)); } catch (_) { /* ignore */ }
  }
  return null;
}
function accountFromSessionFile() {
  const appData = app.getPath('appData');
  const candidates = [
    path.join(appData, 'Ah yoo~', 'launcher-session.json'),
    path.join(appData, 'Ah yoo Game', 'launcher-session.json'),
    path.join(appData, 'ahyoo-game-launcher', 'launcher-session.json'),
  ];
  for (const file of candidates) {
    try {
      const acc = normalizeAccount(JSON.parse(fs.readFileSync(file, 'utf8')));
      if (acc) return acc;
    } catch (_) { /* next */ }
  }
  return null;
}
ipcMain.handle('account:launcher', () => accountFromArgv() || accountFromSessionFile());
ipcMain.handle('app:version', () => app.getVersion());

/* ---------- 遊戲自己的本地帳號（未經啟動器啟動時） ---------- */
const accountsFile = () => path.join(app.getPath('userData'), 'aicity-accounts.json');
function loadAccounts() { try { return JSON.parse(fs.readFileSync(accountsFile(), 'utf8')); } catch (_) { return {}; } }
function saveAccounts(a) { fs.mkdirSync(path.dirname(accountsFile()), { recursive: true }); fs.writeFileSync(accountsFile(), JSON.stringify(a, null, 2)); }
const hashPw = (salt, pw) => crypto.createHash('sha256').update(salt + ':' + pw).digest('hex');

ipcMain.handle('account:local', (_e, { mode, username, password } = {}) => {
  const name = String(username || '').trim();
  const pw = String(password || '');
  if (name.length < 2 || name.length > 24) throw new Error('使用者名稱需為 2–24 個字元');
  if (pw.length < 6) throw new Error('密碼至少需要 6 個字元');
  const accounts = loadAccounts();
  if (mode === 'register') {
    if (accounts[name]) throw new Error('這個使用者名稱已經註冊過了，請直接登入');
    const salt = crypto.randomBytes(16).toString('hex');
    accounts[name] = { salt, hash: hashPw(salt, pw), createdAt: Date.now() };
    saveAccounts(accounts);
  } else {
    const u = accounts[name];
    if (!u) throw new Error('找不到這個帳號，請先註冊新帳號');
    if (hashPw(u.salt, pw) !== u.hash) throw new Error('密碼不正確，請再試一次');
  }
  return { id: 'local:' + name, name, avatar: '', email: '', provider: 'local', source: 'game' };
});

/* ---------- Google 綁定（與啟動器相同的網站 outh-account 流程） ----------
   開啟網站頁面（可使用網站已登入帳號或改用其他 Google 帳號），
   網站回傳一次性 code 到本機 loopback，遊戲再向網站交換帳號資料。
   玩家不需要、也不會被要求輸入 Client Secret。 */
function decodeProfileParam(value) {
  if (!value) return null;
  try {
    const b64 = value.replace(/-/g, '+').replace(/_/g, '/');
    return normalizeAccount(JSON.parse(Buffer.from(b64, 'base64').toString('utf8')));
  } catch (_) { return null; }
}
ipcMain.handle('account:google', async () => {
  const state = crypto.randomBytes(16).toString('hex');
  const verifier = crypto.randomBytes(32).toString('base64url');
  const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
  return new Promise((resolve, reject) => {
    let server;
    const timer = setTimeout(() => { cleanup(); reject(new Error('Google 登入逾時，請再試一次')); }, 5 * 60 * 1000);
    const cleanup = () => { clearTimeout(timer); if (server) server.close(); };
    server = http.createServer(async (req, res) => {
      try {
        const u = new URL(req.url, 'http://127.0.0.1');
        if (!u.pathname.startsWith('/callback')) { res.writeHead(404); return res.end(); }
        const done = (ok, msg) => {
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(`<meta charset="utf-8"><body style="font-family:sans-serif;background:#0a1226;color:#fff;text-align:center;padding-top:18vh"><h2>${ok ? '登入完成' : '登入未完成'}</h2><p>${msg}</p><p>可以關閉這個分頁，回到 AI CITY。</p></body>`);
        };
        if (u.searchParams.get('state') !== state) { done(false, 'state 不符'); cleanup(); return reject(new Error('登入驗證失敗（state 不符）')); }
        const direct = decodeProfileParam(u.searchParams.get('profile'));
        if (direct) { done(true, '歡迎回來，' + direct.name); cleanup(); return resolve({ ...direct, provider: 'google', source: 'website' }); }
        const code = u.searchParams.get('code');
        if (!code) { done(false, '網站沒有回傳登入資料'); cleanup(); return reject(new Error('網站沒有回傳登入資料')); }
        const redirectUri = `http://127.0.0.1:${server.address().port}/callback`;
        const resp = await fetch(GOOGLE.exchangeUrl, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code, code_verifier: verifier, client_id: GOOGLE.desktopClientId, redirect_uri: redirectUri, app: 'ai-city' }),
        });
        const text = await resp.text();
        let data = null; try { data = JSON.parse(text); } catch (_) { /* not json */ }
        const acc = data && normalizeAccount(data);
        if (!resp.ok || !acc) {
          done(false, '網站交換登入資料失敗（HTTP ' + resp.status + '）');
          cleanup();
          return reject(new Error('網站登入交換失敗 HTTP ' + resp.status + '（網站後端 /api/outh-account/exchange 尚未完成時會發生）'));
        }
        done(true, '歡迎回來，' + acc.name);
        cleanup();
        resolve({ ...acc, provider: 'google', source: 'website' });
      } catch (err) { cleanup(); reject(err); }
    });
    server.listen(0, '127.0.0.1', () => {
      const redirectUri = `http://127.0.0.1:${server.address().port}/callback`;
      const params = new URLSearchParams({
        client_id: GOOGLE.desktopClientId, redirect_uri: redirectUri, state,
        code_challenge: challenge, code_challenge_method: 'S256',
        scope: 'openid email profile', prompt: 'select_account', app: 'ai-city',
      });
      shell.openExternal(GOOGLE.authPageUrl + '?' + params.toString());
    });
    server.once('error', (err) => { cleanup(); reject(err); });
  });
});
