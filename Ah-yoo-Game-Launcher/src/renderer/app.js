'use strict';
const CFG = window.AHYOO_CONFIG;
const $ = (id) => document.getElementById(id);
const RAW = `https://raw.githubusercontent.com/${CFG.githubOwner}/${CFG.githubRepo}/${CFG.githubBranch}`;
const API = `https://api.github.com/repos/${CFG.githubOwner}/${CFG.githubRepo}`;
let mode = 'login';
let currentUser = null;
let pendingUpdate = null;

/* ---------- 工具 ---------- */
function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 3400); }
function esc(s) { return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function fmtSize(n) { if (!n && n !== 0) return '未知大小'; const u = ['B', 'KB', 'MB', 'GB']; let i = 0; while (n >= 1024 && i < 3) { n /= 1024; i++; } return n.toFixed(i ? 1 : 0) + ' ' + u[i]; }
function cmpVer(a, b) { const pa = String(a).replace(/^v/, '').split('.').map(Number), pb = String(b).replace(/^v/, '').split('.').map(Number); for (let i = 0; i < 3; i++) { if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0); } return 0; }
async function sha256(text) { const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)); return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join(''); }
function openUrl(url) { if (window.ahyooNative) window.ahyooNative.openExternal(url); else window.open(url, '_blank', 'noopener'); }

/* ---------- 本地帳號 ---------- */
const loadUsers = () => JSON.parse(localStorage.getItem('ahyoo_users') || '{}');
const saveUsers = (u) => localStorage.setItem('ahyoo_users', JSON.stringify(u));

function setMode(m) {
  mode = m;
  document.querySelector('.tabs').classList.toggle('register', m === 'register');
  $('tabLogin').classList.toggle('active', m === 'login');
  $('tabRegister').classList.toggle('active', m === 'register');
  $('authTitle').textContent = m === 'login' ? '歡迎回來' : '建立你的帳號';
  $('authSub').textContent = m === 'login' ? '登入你的本地帳號，繼續探索小宇宙。' : '註冊本地帳號，馬上進入阿柚的小宇宙。';
  $('authSubmit').textContent = m === 'login' ? '登入' : '註冊並進入';
  $('authError').hidden = true;
}
$('tabLogin').onclick = () => setMode('login');
$('tabRegister').onclick = () => setMode('register');
$('togglePw').onclick = () => { const p = $('password'); const show = p.type === 'password'; p.type = show ? 'text' : 'password'; $('togglePw').textContent = show ? '隱藏' : '顯示'; };

$('authForm').onsubmit = async (e) => {
  e.preventDefault();
  const name = $('username').value.trim(), pw = $('password').value;
  const err = (m) => { $('authError').textContent = m; $('authError').hidden = false; };
  if (name.length < 2 || name.length > 24) return err('使用者名稱需為 2–24 個字元。');
  if (pw.length < 6) return err('密碼至少需要 6 個字元。');
  const users = loadUsers();
  if (mode === 'register') {
    if (users[name]) return err('這個使用者名稱已經註冊過了，請直接登入。');
    const salt = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
    users[name] = { salt, hash: await sha256(salt + ':' + pw), google: null, createdAt: Date.now() };
    saveUsers(users); toast('🎉 註冊成功，歡迎來到小宇宙！');
  } else {
    const u = users[name];
    if (!u) return err('找不到這個帳號，請先註冊新帳號。');
    if (await sha256(u.salt + ':' + pw) !== u.hash) return err('密碼不正確，請再試一次。');
    toast(`👋 歡迎回來，${name}！`);
  }
  localStorage.setItem('ahyoo_session', name);
  enterApp(name);
};

function enterApp(name) {
  currentUser = name;
  $('authView').hidden = true; $('appView').hidden = false;
  $('displayName').textContent = name; $('heroName').textContent = name;
  $('verBadge').textContent = 'v' + CFG.appVersion; $('currentVersion').textContent = CFG.appVersion;
  $('clientIdInput').value = getClientId();
  renderGoogle();
  loadGames();
  checkForUpdate(false);
}
$('logoutBtn').onclick = () => { localStorage.removeItem('ahyoo_session'); location.reload(); };

/* ---------- 遊戲庫（GitHub） ---------- */
async function fetchJson(url) { const r = await fetch(url, { headers: { Accept: 'application/vnd.github+json' } }); if (!r.ok) throw Object.assign(new Error('HTTP ' + r.status), { status: r.status }); return r.json(); }
async function loadGames() {
  const grid = $('gameGrid');
  grid.innerHTML = '<div class="skeleton"></div>'.repeat(4);
  $('libraryEmpty').hidden = true;
  $('librarySource').textContent = '正在從 GitHub 抓取遊戲檔案…';
  try {
    let items, source;
    try {
      items = await fetchJson(`${API}/contents/${encodeURIComponent(CFG.gameFolder)}?ref=${CFG.githubBranch}`);
      source = `來源：GitHub / ${CFG.gameFolder} 資料夾`;
    } catch (e) {
      if (e.status !== 404) throw e;
      items = await fetchJson(`${API}/contents/?ref=${CFG.githubBranch}`);
      source = `「${CFG.gameFolder}」資料夾還沒建立，先顯示倉庫根目錄的遊戲檔`;
    }
    const games = (Array.isArray(items) ? items : []).filter((f) => f.type === 'file' && /\.(zip|apk|exe|msi|7z|rar)$/i.test(f.name));
    $('librarySource').textContent = source + ` · 共 ${games.length} 個遊戲檔`;
    if (!games.length) { grid.innerHTML = ''; $('emptyText').textContent = '目前沒有遊戲檔案，把遊戲放進 GitHub 的「' + CFG.gameFolder + '」資料夾後按重新整理就會出現。'; $('libraryEmpty').hidden = false; return; }
    const icons = { zip: '🗜️', '7z': '🗜️', rar: '🗜️', apk: '📱', exe: '🖥️', msi: '🖥️' };
    grid.innerHTML = games.map((g, i) => {
      const ext = g.name.split('.').pop().toLowerCase();
      return `<article class="game-card" style="animation-delay:${i * 0.07}s">
        <div class="game-icon">${icons[ext] || '🎮'}</div>
        <h4>${esc(g.name.replace(/\.[^.]+$/, ''))}</h4>
        <p class="game-meta">格式：.${esc(ext)}<br>大小：${fmtSize(g.size)}</p>
        <button class="btn-primary" data-dl="${esc(g.download_url)}" data-name="${esc(g.name)}">⬇ 下載遊戲</button>
      </article>`;
    }).join('');
    grid.querySelectorAll('[data-dl]').forEach((b) => b.onclick = () => downloadFile(b.dataset.dl, b.dataset.name));
  } catch (e) {
    grid.innerHTML = ''; $('librarySource').textContent = '連線 GitHub 失敗';
    $('emptyText').textContent = '抓不到遊戲庫（' + e.message + '）。請確認網路後重試；GitHub API 未登入時每小時有次數上限。';
    $('libraryEmpty').hidden = false;
  }
}
async function downloadFile(url, name) {
  if (!window.ahyooNative) { openUrl(url); toast('已開啟下載連結 ⬇'); return; }
  $('downloadBar').hidden = false; $('downloadText').textContent = `下載中：${name}`;
  try { await window.ahyooNative.download(url, name); toast('✅ 下載完成：' + name); }
  catch (e) { toast('下載失敗：' + e.message); }
  finally { setTimeout(() => $('downloadBar').hidden = true, 1200); }
}
if (window.ahyooNative?.onDownloadProgress) window.ahyooNative.onDownloadProgress((p) => {
  $('downloadFill').style.width = (p.percent >= 0 ? p.percent : 40) + '%';
  $('downloadText').textContent = p.percent >= 0 ? `下載中… ${p.percent}%（${fmtSize(p.done)} / ${fmtSize(p.total)}）` : `下載中… ${fmtSize(p.done)}`;
});
$('refreshGames').onclick = loadGames; $('heroRefresh').onclick = loadGames; $('retryGames').onclick = loadGames;
$('openRepoBtn').onclick = () => openUrl(`https://github.com/${CFG.githubOwner}/${CFG.githubRepo}`);

/* ---------- 更新檢查 ---------- */
async function checkForUpdate(manual) {
  if (manual) toast('🔍 正在檢查新版本…');
  let info = null;
  try { // 1) GitHub Releases
    const rel = await fetchJson(`${API}/releases/latest`);
    const asset = (rel.assets || []).find((a) => /\.exe$/i.test(a.name)) || (rel.assets || [])[0];
    info = { version: rel.tag_name, notes: rel.body || rel.name || '', downloadUrl: asset?.browser_download_url || rel.html_url, filename: asset?.name };
  } catch (_) {
    for (const p of [`${CFG.gameFolder}/version.json`, 'version.json']) { // 2) version.json
      try { const r = await fetch(`${RAW}/${p.split('/').map(encodeURIComponent).join('/')}?t=${Date.now()}`); if (r.ok) { const j = await r.json(); info = { version: j.version, notes: j.notes || '', downloadUrl: j.downloadUrl, filename: (j.downloadUrl || '').split('/').pop() }; break; } } catch (_) {}
    }
  }
  if (info?.version && cmpVer(info.version, CFG.appVersion) > 0) { showUpdate(info); return true; }
  if (manual) toast(info ? `✅ 已是最新版本 v${CFG.appVersion}` : '目前查不到版本資訊（尚未發布 Release / version.json）');
  return false;
}
function showUpdate(info) {
  pendingUpdate = info;
  const version = String(info.version).replace(/^v/, '');
  const displayVersion = version.replace(/\.0$/, '');
  $('updTitle').textContent = `Ah yoo~ Game Launcher v${displayVersion}`;
  $('updFrom').textContent = 'v' + CFG.appVersion;
  $('updTo').textContent = 'v' + displayVersion;
  $('updNotes').textContent = info.notes || '新版本帶來了更好的體驗，建議立即更新！';
  $('updateModal').hidden = false;
}
$('updLater').onclick = () => { $('updateModal').hidden = true; toast('好的，下次啟動會再提醒你 👋'); };
$('updNow').onclick = () => {
  $('updateModal').hidden = true;
  if (pendingUpdate?.downloadUrl) downloadFile(pendingUpdate.downloadUrl, pendingUpdate.filename || 'Ah-yoo-Game-Setup.exe');
};
$('checkUpdateBtn').onclick = () => checkForUpdate(true);
$('checkUpdateBtn2').onclick = () => checkForUpdate(true);
$('previewUpdateBtn').onclick = () => showUpdate({ version: CFG.appVersion, notes: '● 本次新增了 Google 帳號綁定', downloadUrl: `https://github.com/${CFG.githubOwner}/${CFG.githubRepo}/releases` });

/* ---------- Google 綁定 ---------- */
const clientIdStorageKey = window.ahyooNative ? 'ahyoo_google_desktop_client_id' : 'ahyoo_google_web_client_id';
const configuredClientId = () => window.ahyooNative
  ? (CFG.googleDesktopClientId || CFG.googleClientId || '')
  : (CFG.googleWebClientId || '');
const getClientId = () => localStorage.getItem(clientIdStorageKey) || configuredClientId();
function renderGoogle() {
  const g = currentUser ? loadUsers()[currentUser]?.google : null;
  $('googleStatus').textContent = g ? 'Google：' + g.email : '尚未綁定 Google';
  $('googleBound').hidden = !g; $('googleHint').hidden = !!g; $('googleBindBtn').hidden = !!g;
  if (g) { $('googleAvatar').src = g.picture || ''; $('googleName').textContent = g.name || ''; $('googleEmail').textContent = g.email || ''; if (g.picture) $('avatarImg').src = g.picture; }
}
function saveGoogle(info) {
  const users = loadUsers();
  if (!currentUser) { // 從登入畫面用 Google 進入：自動建立/登入對應本地帳號
    let name = Object.keys(users).find((n) => users[n].google?.email === info.email)
      || (info.name || info.email.split('@')[0]).slice(0, 24);
    if (!users[name]) users[name] = { salt: '', hash: '', google: null, createdAt: Date.now() };
    users[name].google = info; saveUsers(users);
    localStorage.setItem('ahyoo_session', name); enterApp(name);
    toast('✅ Google 綁定成功：' + info.email); return;
  }
  users[currentUser].google = info; saveUsers(users);
  renderGoogle(); toast('✅ Google 綁定成功：' + info.email);
}
async function bindGoogle() {
  const clientId = getClientId();
  if (!clientId) { $('googleModal').hidden = false; $('clientIdModalInput').value = ''; return; }
  try {
    if (window.ahyooNative) { toast('🌐 已開啟瀏覽器，請完成 Google 授權…'); saveGoogle(await window.ahyooNative.googleBind(clientId)); }
    else { // 網頁版 OAuth token flow（redirect 回同頁）
      const redirect = location.origin + location.pathname;
      location.href = 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({ client_id: clientId, redirect_uri: redirect, response_type: 'token', scope: 'openid email profile', prompt: 'select_account', state: 'ahyoo-google-bind' });
    }
  } catch (e) { toast('Google 綁定失敗：' + (e.message || e)); }
}
async function handleGoogleRedirect() {
  const h = new URLSearchParams(location.hash.slice(1));
  if (h.get('state') !== 'ahyoo-google-bind' || !h.get('access_token')) return;
  history.replaceState(null, '', location.pathname);
  try {
    const info = await (await fetch('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: 'Bearer ' + h.get('access_token') } })).json();
    if (info.email) { if (!currentUser) { const name = (info.name || info.email.split('@')[0]).slice(0, 24); const users = loadUsers(); if (!users[name]) { users[name] = { salt: '', hash: '', google: null, createdAt: Date.now() }; saveUsers(users); } localStorage.setItem('ahyoo_session', name); enterApp(name); } saveGoogle({ sub: info.sub, email: info.email, name: info.name, picture: info.picture }); }
  } catch (_) { toast('Google 綁定失敗，請再試一次'); }
}
$('googleBindBtn').onclick = bindGoogle;
$('googleLoginBtn').onclick = bindGoogle;
$('googleUnbind').onclick = () => { const users = loadUsers(); if (users[currentUser]) users[currentUser].google = null; saveUsers(users); renderGoogle(); toast('已解除 Google 綁定'); };
$('saveClientId').onclick = () => { localStorage.setItem(clientIdStorageKey, $('clientIdInput').value.trim()); toast('✅ Client ID 已儲存到本機'); };
$('googleModalClose').onclick = () => $('googleModal').hidden = true;
$('googleModalSave').onclick = () => {
  const v = $('clientIdModalInput').value.trim();
  if (!v) return toast('請先貼上 Client ID');
  localStorage.setItem(clientIdStorageKey, v); $('clientIdInput').value = v; $('googleModal').hidden = true; bindGoogle();
};
$('settingsBtn').onclick = () => { const p = $('settingsPanel'); p.hidden = !p.hidden; if (!p.hidden) p.scrollIntoView({ behavior: 'smooth' }); };

/* ---------- 粒子 ---------- */
(function particles() {
  const c = $('particles'), ctx = c.getContext('2d'); let pts = [];
  const resize = () => { c.width = innerWidth; c.height = innerHeight; pts = Array.from({ length: 70 }, () => ({ x: Math.random() * c.width, y: Math.random() * c.height, r: Math.random() * 2 + .4, s: Math.random() * .45 + .12, hue: [265, 325, 200][Math.floor(Math.random() * 3)] })); };
  resize(); addEventListener('resize', resize);
  (function tick() { ctx.clearRect(0, 0, c.width, c.height); for (const p of pts) { p.y -= p.s; if (p.y < -4) { p.y = c.height + 4; p.x = Math.random() * c.width; } ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fillStyle = `hsla(${p.hue},95%,75%,.75)`; ctx.shadowColor = `hsl(${p.hue},95%,70%)`; ctx.shadowBlur = 9; ctx.fill(); } requestAnimationFrame(tick); })();
})();

/* ---------- 啟動 ---------- */
(async () => {
  const session = localStorage.getItem('ahyoo_session');
  if (session && loadUsers()[session]) enterApp(session);
  await handleGoogleRedirect();
})();
