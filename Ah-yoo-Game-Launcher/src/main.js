const { app, BrowserWindow, ipcMain, shell, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const http = require('http');
const crypto = require('crypto');

let win;
function createWindow() {
  win = new BrowserWindow({
    width: 1280, height: 800, minWidth: 1024, minHeight: 680,
    backgroundColor: '#070b1d', autoHideMenuBar: true, show: false,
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

// Google 綁定：OAuth 2.0 + PKCE，loopback 回跳（桌面應用程式類型 Client ID）
ipcMain.handle('google:bind', async (_e, clientId) => {
  if (!clientId) throw new Error('尚未設定 Google Client ID');
  const verifier = crypto.randomBytes(32).toString('base64url');
  const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
  const state = crypto.randomBytes(16).toString('hex');
  return await new Promise((resolve, reject) => {
    let port = 0;
    const server = http.createServer(async (req, res) => {
      try {
        const u = new URL(req.url, 'http://127.0.0.1');
        if (u.pathname !== '/oauth2callback') { res.writeHead(404).end(); return; }
        const code = u.searchParams.get('code');
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end('<body style="font-family:sans-serif;background:#070b1d;color:#fff;text-align:center;padding-top:15vh"><h2>✅ Google 綁定完成</h2><p>可以關閉這個分頁，回到 Ah yoo~ Game 了。</p></body>');
        server.close();
        if (!code || u.searchParams.get('state') !== state) return reject(new Error('Google 授權被取消'));
        const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
          method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ code, client_id: clientId, code_verifier: verifier, grant_type: 'authorization_code', redirect_uri: `http://127.0.0.1:${port}/oauth2callback` }),
        });
        const token = await tokenRes.json();
        if (!token.access_token) return reject(new Error(token.error_description || 'Google 換取 token 失敗'));
        const info = await (await fetch('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: 'Bearer ' + token.access_token } })).json();
        resolve({ sub: info.sub, email: info.email, name: info.name, picture: info.picture });
      } catch (err) { server.close(); reject(err); }
    });
    server.listen(0, '127.0.0.1', () => {
      port = server.address().port;
      const auth = 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({
        client_id: clientId, redirect_uri: `http://127.0.0.1:${port}/oauth2callback`,
        response_type: 'code', scope: 'openid email profile', state,
        code_challenge: challenge, code_challenge_method: 'S256', prompt: 'select_account',
      });
      shell.openExternal(auth);
    });
    setTimeout(() => { server.close(); reject(new Error('Google 綁定逾時，請再試一次')); }, 180000);
  });
});
