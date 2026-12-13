'use strict';
const CFG = window.AHYOO_CONFIG;
const $ = (id) => document.getElementById(id);
const RAW = `https://raw.githubusercontent.com/${CFG.githubOwner}/${CFG.githubRepo}/${CFG.githubBranch}`;
const API = `https://api.github.com/repos/${CFG.githubOwner}/${CFG.githubRepo}`;
const DEFAULT_AVATAR = 'https://raw.githubusercontent.com/wli504202-tech/gameplay-cloud-Download/main/%E9%A0%AD%E5%83%8F.png';
let mode = 'login';
let currentUser = null;
let pendingUpdate = null;
let pendingIdentity = null;
let pendingAvatarDataUrl = '';
let githubGames = [];
const gameStates = {};
const activeGameDownloads = {};

/* ---------- 工具 ---------- */
function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 3600); }
function esc(s) { return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function fmtSize(n) { if (!n && n !== 0) return '未知大小'; const u = ['B', 'KB', 'MB', 'GB']; let i = 0; while (n >= 1024 && i < 3) { n /= 1024; i++; } return n.toFixed(i ? 1 : 0) + ' ' + u[i]; }
function cmpVer(a, b) { const pa = String(a).replace(/^v/, '').split('.').map(Number), pb = String(b).replace(/^v/, '').split('.').map(Number); for (let i = 0; i < 3; i++) { if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0); } return 0; }
async function sha256(text) { const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)); return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join(''); }
function openUrl(url) { if (window.ahyooNative) window.ahyooNative.openExternal(url); else window.open(url, '_blank', 'noopener'); }

/* ---------- 本地帳號與個人資料 ---------- */
const loadUsers = () => JSON.parse(localStorage.getItem('ahyoo_users') || '{}');
const saveUsers = (u) => localStorage.setItem('ahyoo_users', JSON.stringify(u));
function ensureProfile(user, username) {
  if (!user.profile) user.profile = {};
  if (!user.profile.displayName) user.profile.displayName = user.google?.name || username;
  if (!user.profile.avatar) user.profile.avatar = user.google?.picture || DEFAULT_AVATAR;
  return user.profile;
}
function getProfile(username = currentUser) {
  const user = loadUsers()[username] || {};
  return ensureProfile(user, username || '玩家');
}
function renderProfile() {
  if (!currentUser) return;
  const user = loadUsers()[currentUser] || {};
  const profile = ensureProfile(user, currentUser);
  const storageText = user.google ? 'Google 帳號同步' : '本地帳號';
  for (const id of ['avatarImg', 'sideAvatar', 'welcomeAvatar', 'profileAvatarPreview', 'updateProgressAvatar']) $(id).src = profile.avatar || DEFAULT_AVATAR;
  $('displayName').textContent = profile.displayName;
  $('sideName').textContent = profile.displayName;
  $('heroName').textContent = profile.displayName;
  $('sideStorage').textContent = storageText;
  $('profileNameInput').value = profile.displayName;
  $('profileStorageNote').textContent = user.google
    ? '目前使用 Google 帳號儲存：名稱與頭像會同步到你自己的 Google Drive 應用程式資料夾。'
    : '目前使用本地儲存：名稱與頭像只存在這台裝置。綁定 Google 後會改存到你的 Google 帳號。';
  $('welcomeSub').textContent = user.google
    ? '你的名稱與頭像已連到 Google 帳號，遊戲會整理在這裡。'
    : '你目前使用本地帳號，遊戲會整理在這裡；綁定 Google 後可同步名稱與頭像。';
}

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

function showIdentity(username) {
  const user = loadUsers()[username] || {};
  const profile = ensureProfile(user, username);
  pendingIdentity = username;
  $('identityAvatar').src = profile.avatar || DEFAULT_AVATAR;
  $('identityName').textContent = profile.displayName;
  $('identitySub').textContent = user.google ? user.google.email : '本地帳號 · ' + username;
  $('identityModal').hidden = false;
}
$('identityNo').onclick = () => {
  pendingIdentity = null;
  $('identityModal').hidden = true;
  localStorage.removeItem('ahyoo_session');
  toast('已返回登入畫面');
};
$('identityYes').onclick = () => {
  if (!pendingIdentity) return;
  const username = pendingIdentity;
  pendingIdentity = null;
  $('identityModal').hidden = true;
  localStorage.setItem('ahyoo_session', username);
  enterApp(username);
  toast(`登入成功，歡迎 ${getProfile(username).displayName}`);
};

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
    users[name] = { salt, hash: await sha256(salt + ':' + pw), google: null, profile: { displayName: name, avatar: DEFAULT_AVATAR }, createdAt: Date.now() };
    saveUsers(users);
  } else {
    const u = users[name];
    if (!u) return err('找不到這個帳號，請先註冊新帳號。');
    if (!u.hash) return err('這個帳號是用 Google 登入建立的，請使用 Google 登入。');
    if (await sha256(u.salt + ':' + pw) !== u.hash) return err('密碼不正確，請再試一次。');
    ensureProfile(u, name); saveUsers(users);
  }
  showIdentity(name);
};

function showPanel(panel) {
  const settings = panel === 'settings';
  $('homePanel').hidden = settings;
  $('settingsPanel').hidden = !settings;
  $('homeNav').classList.toggle('active', panel === 'home');
  $('libraryNav').classList.toggle('active', panel === 'library');
  $('settingsNav').classList.toggle('active', settings);
  $('welcomeTitle').textContent = settings ? '設定' : '主頁';
  if (panel === 'library') $('librarySection').scrollIntoView({ behavior: 'smooth', block: 'start' });
  else window.scrollTo({ top: 0, behavior: 'smooth' });
}
$('homeNav').onclick = () => showPanel('home');
$('libraryNav').onclick = () => showPanel('library');
$('settingsNav').onclick = () => showPanel('settings');

function enterApp(name) {
  currentUser = name;
  $('authView').hidden = true;
  $('appView').hidden = false;
  $('verBadge').textContent = 'v' + CFG.appVersion;
  $('currentVersion').textContent = CFG.appVersion;
  $('clientIdInput').value = getClientId();
  pendingAvatarDataUrl = '';
  renderProfile();
  renderGoogle();
  showPanel('home');
  loadGames();
  checkForUpdate(false);
}
$('logoutBtn').onclick = () => { localStorage.removeItem('ahyoo_session'); location.reload(); };

/* ---------- 個人資料編輯 ---------- */
$('profileAvatarInput').onchange = () => {
  const file = $('profileAvatarInput').files?.[0];
  if (!file) return;
  const img = new Image();
  const url = URL.createObjectURL(file);
  img.onload = () => {
    const size = Math.min(512, Math.max(img.width, img.height));
    const scale = size / Math.max(img.width, img.height);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    pendingAvatarDataUrl = canvas.toDataURL('image/jpeg', 0.86);
    $('profileAvatarPreview').src = pendingAvatarDataUrl;
    URL.revokeObjectURL(url);
    toast('頭像已選好，按「儲存個人資料」完成');
  };
  img.onerror = () => toast('這張圖片讀取失敗，請換一張');
  img.src = url;
};
async function persistProfile(profile) {
  const users = loadUsers();
  const user = users[currentUser];
  user.profile = profile;
  saveUsers(users);
  renderProfile();
  if (!user.google) return 'local';
  await saveGoogleProfile(user.google, profile);
  return 'google';
}
$('saveProfileBtn').onclick = async () => {
  const displayName = $('profileNameInput').value.trim();
  if (!displayName) return toast('顯示名稱不能空白');
  const old = getProfile();
  const profile = { displayName: displayName.slice(0, 32), avatar: pendingAvatarDataUrl || old.avatar || DEFAULT_AVATAR, customized: true };
  try {
    const where = await persistProfile(profile);
    pendingAvatarDataUrl = '';
    toast(where === 'google' ? '個人資料已儲存到 Google 帳號' : '個人資料已儲存到本地');
  } catch (e) {
    pendingAvatarDataUrl = '';
    toast('已先存在本地；Google 同步失敗：' + (e.message || e));
  }
};
$('resetProfileBtn').onclick = async () => {
  const user = loadUsers()[currentUser] || {};
  const profile = { displayName: user.google?.name || currentUser, avatar: user.google?.picture || DEFAULT_AVATAR, customized: false };
  pendingAvatarDataUrl = '';
  try { await persistProfile(profile); toast('已恢復預設名稱與頭像'); }
  catch (e) { toast('已在本機恢復；Google 同步失敗：' + (e.message || e)); }
};

/* ---------- 遊戲庫（GitHub） ---------- */
async function fetchJson(url) { const r = await fetch(url, { headers: { Accept: 'application/vnd.github+json' } }); if (!r.ok) throw Object.assign(new Error('HTTP ' + r.status), { status: r.status }); return r.json(); }
function gameSlug(name) {
  return String(name || 'game').replace(/\.[^.]+$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'game';
}
async function loadGames() {
  const grid = $('gameGrid');
  grid.innerHTML = '<div class="skeleton"></div>'.repeat(2);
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
    githubGames = games;
    $('librarySource').textContent = source + ` · 另有 ${games.length} 個遊戲檔`;
    if (!games.length) {
      grid.innerHTML = '';
      $('emptyText').textContent = '目前沒有其他遊戲檔案。把遊戲放進 GitHub 的「' + CFG.gameFolder + '」資料夾後，按重新整理就會出現在這裡。';
      $('libraryEmpty').hidden = false;
      return;
    }
    grid.innerHTML = games.map((g) => {
      const ext = g.name.split('.').pop().toLowerCase();
      const title = g.name.replace(/\.[^.]+$/, '');
      return `<article class="game-row">
        <div class="game-cover placeholder" aria-hidden="true">${esc(title.slice(0, 1).toUpperCase() || 'A')}</div>
        <div class="game-info">
          <span class="status-pill">GitHub 遊戲檔</span>
          <h4>${esc(title)}</h4>
          <p>從 GitHub 抓取的遊戲檔案。下載到專案 download 資料夾後會自動安裝，安裝完成即可啟動。</p>
          <div class="game-meta-line"><span>格式：.${esc(ext)}</span><span>大小：${fmtSize(g.size)}</span></div>
          <button class="btn-game-action" data-dl="${esc(g.download_url)}" data-name="${esc(g.name)}" data-game-id="${esc(gameSlug(g.name))}">下載遊戲</button>
        </div>
      </article>`;
    }).join('');
    grid.querySelectorAll('[data-dl]').forEach((b) => b.onclick = () => handleGameAction(b.dataset.gameId, { url: b.dataset.dl, filename: b.dataset.name }, b));
    refreshAllGameStates();
  } catch (e) {
    grid.innerHTML = '';
    $('librarySource').textContent = '連線 GitHub 失敗';
    $('emptyText').textContent = '抓不到遊戲庫（' + e.message + '）。請確認網路後重試；GitHub API 未登入時每小時有次數上限。';
    $('libraryEmpty').hidden = false;
  }
}
function setGameButton(gameId, state) {
  document.querySelectorAll(`[data-game-action="${gameId}"], [data-game-id="${gameId}"]`).forEach((button) => {
    if (activeGameDownloads[gameId]) return;
    button.disabled = false;
    button.textContent = state?.installed || state?.status === 'installed' ? '啟動遊戲' : '下載遊戲';
  });
}
async function refreshGameState(gameId) {
  let state;
  if (window.ahyooNative?.gameState) {
    try { state = await window.ahyooNative.gameState(gameId); } catch (_) {}
  }
  if (!state) {
    const installed = localStorage.getItem('ahyoo_game_installed_' + gameId) === '1';
    state = { gameId, status: installed ? 'installed' : 'not-downloaded', installed };
  }
  gameStates[gameId] = state;
  setGameButton(gameId, state);
  return state;
}
function refreshAllGameStates() {
  const ids = new Set([
    ...Object.keys(FEATURED_GAMES),
    ...[...document.querySelectorAll('[data-game-id]')].map((b) => b.dataset.gameId),
  ]);
  ids.forEach((id) => refreshGameState(id));
}
function findFeaturedGameFile(gameId) {
  const game = FEATURED_GAMES[gameId];
  if (!game) return null;
  return githubGames.find((file) => {
    const name = file.name.toLowerCase();
    return game.keywords.some((keyword) => name.includes(keyword));
  }) || null;
}
async function handleGameAction(gameId, source, button) {
  const state = await refreshGameState(gameId);
  if (state.installed || state.status === 'installed') {
    try {
      if (window.ahyooNative?.launchGame) await window.ahyooNative.launchGame(gameId);
      else toast('網頁版不能直接啟動本機遊戲，請使用應用程式版');
      if (window.ahyooNative?.launchGame) toast('正在啟動遊戲…');
    } catch (e) { toast('啟動失敗：' + (e.message || e)); }
    return;
  }

  const file = source?.url ? source : findFeaturedGameFile(gameId);
  if (!file?.url && !file?.download_url) {
    toast('遊戲還在開發中，下載檔還沒上傳；版面與黃色按鈕已先做好');
    return;
  }
  const url = file.url || file.download_url;
  const filename = file.filename || file.name;
  activeGameDownloads[gameId] = true;
  const buttons = button ? [button] : [...document.querySelectorAll(`[data-game-action="${gameId}"]`)];
  buttons.forEach((b) => { b.disabled = true; b.textContent = '下載中 0%'; });
  try {
    const result = await downloadFile(url, filename, { kind: 'game', gameId, autoInstall: true });
    if (!window.ahyooNative) localStorage.setItem('ahyoo_game_installed_' + gameId, '1');
    gameStates[gameId] = result || { status: 'installed', installed: true };
    toast('安裝完成，可以啟動遊戲了');
  } catch (e) {
    toast('下載或安裝失敗：' + (e.message || e));
  } finally {
    delete activeGameDownloads[gameId];
    await refreshGameState(gameId);
  }
}

function showUpdateProgress(percent, phase = 'downloading') {
  const box = $('updateProgress');
  box.hidden = false;
  const safePercent = Math.max(0, Math.min(100, percent < 0 ? 0 : percent));
  $('updateProgressFill').style.width = safePercent + '%';
  $('updateProgressText').textContent = phase === 'installing'
    ? '安裝更新檔案 100%... 正在開啟安裝程式'
    : `安裝更新檔案 ${safePercent}%...`;
}
function hideUpdateProgress(delay = 0) {
  setTimeout(() => { $('updateProgress').hidden = true; }, delay);
}

async function downloadFile(url, name, options = {}) {
  const kind = options.kind || 'game';
  if (!window.ahyooNative) {
    if (kind === 'update') showUpdateProgress(100, 'installing');
    openUrl(url);
    toast(kind === 'update' ? '已開啟更新下載；網頁版下載完成後請手動開啟安裝程式' : '已開啟下載連結');
    if (kind === 'update') hideUpdateProgress(2600);
    return { status: 'downloaded' };
  }
  if (kind === 'update') {
    showUpdateProgress(0);
  } else {
    $('downloadBar').hidden = false;
    $('downloadFill').style.width = '0%';
    $('downloadText').textContent = `準備下載：${name}（0%）`;
  }
  toast(kind === 'update' ? '開始下載啟動器更新' : '開始下載：' + name);
  try {
    const result = await window.ahyooNative.download(url, name, options);
    if (kind === 'update') {
      showUpdateProgress(100, 'installing');
      toast('更新下載完成，正在開啟安裝程式');
    } else {
      $('downloadFill').style.width = '100%';
      $('downloadText').textContent = `安裝完成：${name}`;
      toast('安裝完成：' + name);
    }
    return result;
  } catch (e) {
    if (kind === 'update') hideUpdateProgress(600);
    throw e;
  } finally {
    if (kind !== 'update') setTimeout(() => $('downloadBar').hidden = true, 1600);
  }
}
if (window.ahyooNative?.onDownloadProgress) window.ahyooNative.onDownloadProgress((p) => {
  if (p.kind === 'update') {
    showUpdateProgress(p.percent, p.phase);
    return;
  }
  $('downloadBar').hidden = false;
  $('downloadFill').style.width = (p.percent >= 0 ? p.percent : 40) + '%';
  if (p.phase === 'installing') $('downloadText').textContent = `安裝中… ${p.filename || ''}`;
  else if (p.phase === 'installed') $('downloadText').textContent = `安裝完成：${p.filename || ''}`;
  else $('downloadText').textContent = p.percent >= 0 ? `下載中… ${p.percent}%（${fmtSize(p.done)} / ${fmtSize(p.total)}）` : `下載中… ${fmtSize(p.done)}`;
  if (p.gameId && activeGameDownloads[p.gameId]) {
    document.querySelectorAll(`[data-game-action="${p.gameId}"], [data-game-id="${p.gameId}"]`).forEach((button) => {
      button.disabled = true;
      button.textContent = p.phase === 'installing' ? '安裝中…' : p.phase === 'installed' ? '啟動遊戲' : `下載中 ${Math.max(0, p.percent)}%`;
    });
  }
});
$('refreshGames').onclick = loadGames;
$('heroRefresh').onclick = loadGames;
$('retryGames').onclick = loadGames;
$('openRepoBtn').onclick = () => openUrl(`https://github.com/${CFG.githubOwner}/${CFG.githubRepo}`);

/* ---------- 三款遊戲詳情 ---------- */
const FEATURED_GAMES = {
  'ai-city': { title: 'AI CITY — 智慧城市', keywords: ['ai-city', 'ai city', 'aicity', '智慧城市'] },
  'glitch-world': { title: 'GLITCH WORLD — 故障世界', keywords: ['glitch-world', 'glitch world', 'glitchworld', '故障世界'] },
  'dream-hotel': { title: 'DREAM HOTEL — 夢境旅館', keywords: ['dream-hotel', 'dream hotel', 'dreamhotel', '夢境旅館'] },
};
document.querySelectorAll('[data-game-action]').forEach((button) => {
  button.onclick = () => handleGameAction(button.dataset.gameAction, null, button);
});

/* ---------- AI CITY 詳情 ---------- */
function openAiCityDetail() { $('gameDetailModal').hidden = false; refreshGameState('ai-city'); }
function closeAiCityDetail() { $('gameDetailModal').hidden = true; }
$('aiCityCard').onclick = openAiCityDetail;
$('aiCityDetailBtn').onclick = (e) => { e.stopPropagation(); openAiCityDetail(); };
$('aiCityCard').onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openAiCityDetail(); } };
$('gameDetailClose').onclick = closeAiCityDetail;
$('gameDetailModal').onclick = (e) => { if (e.target === $('gameDetailModal')) closeAiCityDetail(); };

/* ---------- GLITCH WORLD 詳情 ---------- */
function openGlitchDetail() { $('glitchDetailModal').hidden = false; refreshGameState('glitch-world'); }
function closeGlitchDetail() { $('glitchDetailModal').hidden = true; }
$('glitchWorldCard').onclick = openGlitchDetail;
$('glitchWorldDetailBtn').onclick = (e) => { e.stopPropagation(); openGlitchDetail(); };
$('glitchWorldCard').onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openGlitchDetail(); } };
$('glitchDetailClose').onclick = closeGlitchDetail;
$('glitchDetailModal').onclick = (e) => { if (e.target === $('glitchDetailModal')) closeGlitchDetail(); };

/* ---------- DREAM HOTEL 詳情 ---------- */
function openDreamDetail() { $('dreamDetailModal').hidden = false; refreshGameState('dream-hotel'); }
function closeDreamDetail() { $('dreamDetailModal').hidden = true; }
$('dreamHotelCard').onclick = openDreamDetail;
$('dreamHotelDetailBtn').onclick = (e) => { e.stopPropagation(); openDreamDetail(); };
$('dreamHotelCard').onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDreamDetail(); } };
$('dreamDetailClose').onclick = closeDreamDetail;
$('dreamDetailModal').onclick = (e) => { if (e.target === $('dreamDetailModal')) closeDreamDetail(); };

/* ---------- 更新檢查 ---------- */
async function checkForUpdate(manual) {
  if (manual) toast('正在檢查新版本…');
  let info = null;
  try {
    const rel = await fetchJson(`${API}/releases/latest`);
    const asset = (rel.assets || []).find((a) => /\.exe$/i.test(a.name)) || (rel.assets || [])[0];
    info = { version: rel.tag_name, notes: rel.body || rel.name || '', downloadUrl: asset?.browser_download_url || rel.html_url, filename: asset?.name };
  } catch (_) {
    for (const p of [`${CFG.gameFolder}/version.json`, 'version.json']) {
      try {
        const r = await fetch(`${RAW}/${p.split('/').map(encodeURIComponent).join('/')}?t=${Date.now()}`);
        if (r.ok) { const j = await r.json(); info = { version: j.version, notes: j.notes || '', downloadUrl: j.downloadUrl, filename: (j.downloadUrl || '').split('/').pop() }; break; }
      } catch (_) {}
    }
  }
  if (info?.version && cmpVer(info.version, CFG.appVersion) > 0) { showUpdate(info); return true; }
  if (manual) toast(info ? `已是最新版本 v${CFG.appVersion}` : '目前查不到版本資訊');
  return false;
}
function showUpdate(info) {
  pendingUpdate = info;
  const version = String(info.version).replace(/^v/, '');
  const displayVersion = version.replace(/\.0$/, '');
  $('updTitle').textContent = `Ah yoo~ Game Launcher v${displayVersion}`;
  $('updFrom').textContent = 'v' + CFG.appVersion;
  $('updTo').textContent = 'v' + displayVersion;
  $('updNotes').textContent = info.notes || '新版本帶來了更好的體驗，建議立即更新。';
  $('updateModal').hidden = false;
}
$('updLater').onclick = () => { $('updateModal').hidden = true; toast('好的，下次啟動會再提醒你'); };
$('updNow').onclick = async () => {
  $('updateModal').hidden = true;
  if (!pendingUpdate?.downloadUrl) return;
  if (pendingUpdate.preview) {
    for (const percent of [0, 10, 35, 65, 90, 100]) {
      showUpdateProgress(percent, percent === 100 ? 'installing' : 'downloading');
      await new Promise((resolve) => setTimeout(resolve, 420));
    }
    toast('這是更新動畫預覽；正式更新會下載到 download 資料夾並自動開啟安裝程式');
    hideUpdateProgress(2200);
    return;
  }
  try {
    await downloadFile(pendingUpdate.downloadUrl, pendingUpdate.filename || 'Ah-yoo-Game-Setup.exe', { kind: 'update', autoInstall: true });
  } catch (e) {
    toast('更新下載失敗：' + (e.message || e));
  }
};
$('checkUpdateBtn').onclick = () => checkForUpdate(true);
$('checkUpdateBtn2').onclick = () => checkForUpdate(true);
$('previewUpdateBtn').onclick = () => showUpdate({
  version: CFG.appVersion,
  notes: '● 修復登入後進不了主頁\n● 修復 Google 綁定\n● 主頁改成側邊欄與遊戲列表\n● 新增 AI CITY、GLITCH WORLD 與 DREAM HOTEL 三款遊戲\n● 下載改存專案 download 資料夾並自動安裝\n● 更新時左下角顯示頭像聊天框進度',
  downloadUrl: `https://github.com/${CFG.githubOwner}/${CFG.githubRepo}/releases`,
  preview: true,
});

/* ---------- Google 登入 / 綁定 / Drive 個人資料 ---------- */
const clientIdStorageKey = window.ahyooNative ? 'ahyoo_google_desktop_client_id' : 'ahyoo_google_web_client_id';
const configuredClientId = () => window.ahyooNative
  ? (CFG.googleDesktopClientId || CFG.googleClientId || '')
  : (CFG.googleWebClientId || '');
const getClientId = () => localStorage.getItem(clientIdStorageKey) || configuredClientId();

function renderGoogle() {
  const g = currentUser ? loadUsers()[currentUser]?.google : null;
  $('googleStatus').textContent = g ? 'Google：' + g.email : '尚未綁定 Google';
  $('googleBound').hidden = !g;
  $('googleHint').hidden = !!g;
  $('googleBindBtn').hidden = !!g;
  if (g) {
    $('googleAvatar').src = getProfile().avatar || g.picture || DEFAULT_AVATAR;
    $('googleName').textContent = getProfile().displayName || g.name || '';
    $('googleEmail').textContent = g.email || '';
  }
  renderProfile();
}

async function webDriveFetch(path, options = {}) {
  const token = sessionStorage.getItem('ahyoo_google_access_token');
  if (!token) throw new Error('Google 登入已過期，請重新登入');
  const res = await fetch(path, { ...options, headers: { Authorization: 'Bearer ' + token, ...(options.headers || {}) } });
  if (!res.ok) throw new Error('Google Drive 同步失敗（HTTP ' + res.status + '）');
  return res;
}
async function loadGoogleProfile(info) {
  if (window.ahyooNative) return window.ahyooNative.googleProfileLoad({ clientId: getClientId(), sub: info.sub });
  const q = encodeURIComponent("name='ahyoo-profile.json' and trashed=false");
  const list = await (await webDriveFetch(`https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&q=${q}&fields=files(id)&pageSize=1`)).json();
  if (!list.files?.length) return null;
  return (await webDriveFetch(`https://www.googleapis.com/drive/v3/files/${list.files[0].id}?alt=media`)).json();
}
async function saveGoogleProfile(info, profile) {
  if (window.ahyooNative) return window.ahyooNative.googleProfileSave({ clientId: getClientId(), sub: info.sub, profile });
  const q = encodeURIComponent("name='ahyoo-profile.json' and trashed=false");
  const list = await (await webDriveFetch(`https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&q=${q}&fields=files(id)&pageSize=1`)).json();
  const existing = list.files?.[0];
  const boundary = 'ahyoo-' + Math.random().toString(16).slice(2);
  const metadata = existing ? { name: 'ahyoo-profile.json' } : { name: 'ahyoo-profile.json', parents: ['appDataFolder'] };
  const body = [`--${boundary}`, 'Content-Type: application/json; charset=UTF-8', '', JSON.stringify(metadata), `--${boundary}`, 'Content-Type: application/json; charset=UTF-8', '', JSON.stringify(profile), `--${boundary}--`, ''].join('\r\n');
  await webDriveFetch(existing
    ? `https://www.googleapis.com/upload/drive/v3/files/${existing.id}?uploadType=multipart`
    : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart', {
    method: existing ? 'PATCH' : 'POST',
    headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
    body,
  });
}

async function applyGoogleInfo(info) {
  const users = loadUsers();
  let username = currentUser
    || Object.keys(users).find((n) => users[n].google?.sub === info.sub || users[n].google?.email === info.email)
    || (info.name || info.email.split('@')[0]).slice(0, 24);
  if (!users[username]) users[username] = { salt: '', hash: '', google: null, profile: null, createdAt: Date.now() };
  users[username].google = info;
  ensureProfile(users[username], username);
  if (!users[username].profile.customized) {
    users[username].profile.displayName = info.name || users[username].profile.displayName;
    users[username].profile.avatar = info.picture || users[username].profile.avatar;
  }
  saveUsers(users);

  let driveNote = '';
  try {
    const cloudProfile = await loadGoogleProfile(info);
    if (cloudProfile?.displayName || cloudProfile?.avatar) {
      const fresh = loadUsers();
      fresh[username].profile = {
        displayName: cloudProfile.displayName || fresh[username].profile.displayName,
        avatar: cloudProfile.avatar || fresh[username].profile.avatar,
        customized: true,
      };
      saveUsers(fresh);
    } else {
      await saveGoogleProfile(info, loadUsers()[username].profile);
    }
  } catch (e) {
    driveNote = '；但 Google Drive 同步還沒成功：' + (e.message || e);
  }

  if (!currentUser) {
    showIdentity(username);
    if (driveNote) toast('Google 登入成功' + driveNote);
  } else {
    renderGoogle();
    toast('Google 綁定成功：' + info.email + driveNote);
  }
}

async function bindGoogle() {
  const clientId = getClientId();
  if (!clientId) { openGoogleModal(); return; }
  try {
    if (window.ahyooNative) {
      const clientSecret = $('clientSecretInput').value.trim() || $('clientSecretModalInput').value.trim();
      const hasSecret = clientSecret || await window.ahyooNative.googleHasSecret();
      if (!hasSecret) { openGoogleModal(); return; }
      toast('已開啟瀏覽器，請完成 Google 登入…');
      const info = await window.ahyooNative.googleBind({ clientId, clientSecret });
      $('clientSecretInput').value = '';
      $('clientSecretModalInput').value = '';
      await applyGoogleInfo(info);
    } else {
      const redirect = location.origin + location.pathname;
      location.href = 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({
        client_id: clientId,
        redirect_uri: redirect,
        response_type: 'token',
        scope: 'openid email profile https://www.googleapis.com/auth/drive.appdata',
        prompt: 'select_account consent',
        state: 'ahyoo-google-bind',
      });
    }
  } catch (e) {
    toast('Google 登入失敗：' + (e.message || e));
    if (/Client Secret/i.test(e.message || '')) openGoogleModal();
  }
}
async function handleGoogleRedirect() {
  const h = new URLSearchParams(location.hash.slice(1));
  if (h.get('state') !== 'ahyoo-google-bind' || !h.get('access_token')) return;
  history.replaceState(null, '', location.pathname);
  sessionStorage.setItem('ahyoo_google_access_token', h.get('access_token'));
  try {
    const info = await (await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: 'Bearer ' + h.get('access_token') },
    })).json();
    if (info.email) await applyGoogleInfo({ sub: info.sub, email: info.email, name: info.name, picture: info.picture });
  } catch (_) { toast('Google 登入失敗，請再試一次'); }
}
function openGoogleModal() {
  $('clientIdModalInput').value = getClientId();
  $('clientSecretModalInput').value = '';
  $('googleModal').hidden = false;
}
$('googleBindBtn').onclick = bindGoogle;
$('googleLoginBtn').onclick = bindGoogle;
$('googleUnbind').onclick = async () => {
  const users = loadUsers();
  const sub = users[currentUser]?.google?.sub;
  if (users[currentUser]) users[currentUser].google = null;
  saveUsers(users);
  if (window.ahyooNative && sub) await window.ahyooNative.googleClear({ sub });
  sessionStorage.removeItem('ahyoo_google_access_token');
  renderGoogle();
  toast('已解除 Google 綁定，個人資料改存本地');
};
$('saveGoogleCredentials').onclick = async () => {
  const clientId = $('clientIdInput').value.trim();
  const clientSecret = $('clientSecretInput').value.trim();
  if (clientId) localStorage.setItem(clientIdStorageKey, clientId);
  if (window.ahyooNative && clientSecret) await window.ahyooNative.googleSaveCredentials({ clientSecret });
  $('clientSecretInput').value = '';
  toast(clientSecret ? 'Google 設定已加密存在這台電腦' : 'Client ID 已儲存；Client Secret 還沒填');
};
$('googleModalClose').onclick = () => $('googleModal').hidden = true;
$('googleModalSave').onclick = async () => {
  const clientId = $('clientIdModalInput').value.trim();
  const clientSecret = $('clientSecretModalInput').value.trim();
  if (!clientId) return toast('請先貼上 Client ID');
  if (window.ahyooNative && !clientSecret && !(await window.ahyooNative.googleHasSecret())) return toast('請貼上 Client Secret');
  localStorage.setItem(clientIdStorageKey, clientId);
  $('clientIdInput').value = clientId;
  $('clientSecretInput').value = clientSecret;
  $('googleModal').hidden = true;
  bindGoogle();
};

/* ---------- 啟動 ---------- */
(async () => {
  const session = localStorage.getItem('ahyoo_session');
  if (session && loadUsers()[session]) {
    enterApp(session);
    toast(`登入成功，歡迎 ${getProfile(session).displayName}`);
  }
  await handleGoogleRedirect();
})();
