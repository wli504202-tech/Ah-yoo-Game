'use strict';
/* AI CITY — 智慧城市 v1.6.1
   城市建設 / 經營模擬 / 資源管理 / 居民生活模擬。
   帳號：優先抓 Ah yoo~ Game 啟動器帶入的帳號（名稱、頭像、ID）；
   抓不到時顯示遊戲自己的登入 UI（本地帳號 / Google 綁定）。
   存檔：IndexedDB（依帳號分開）+ LocalStorage 輕量設定；可匯出/匯入 JSON；
   Google 帳號可嘗試雲端同步（網站後端完成前會自動退回本機存檔）。 */
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => Math.round(n).toLocaleString('zh-Hant');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const DEFAULT_AVATAR = 'assets/icon.png';
const CLOUD_API = 'https://ahyoo-gamer-v3.pages.dev/api/aicity';

/* ---------------- 建築目錄 ----------------
   power/water 正數=產出、負數=消耗；pop=住宅容量；jobs=工作名額；
   happy=對周圍幸福度影響；pollution=污染；tax=每月額外稅收基數 */
const CATALOG = {
  road:      { name:'道路', cat:'交通', ico:'🛣️', cost:60, upkeep:1, color:'#39415a', h:0, desc:'連接建築、疏通交通。建築旁邊有道路，居民才方便通勤與消費。' },
  house:     { name:'住宅小屋', cat:'住宅', ico:'🏠', cost:800, upkeep:8, power:-2, water:-2, pop:24, color:'#f2b879', roof:'#c96f4a', h:26, desc:'溫馨的小家庭住宅，城市人口的起點。' },
  apartment: { name:'公寓大樓', cat:'住宅', ico:'🏢', cost:2600, upkeep:30, power:-8, water:-7, pop:120, color:'#9fc3ee', roof:'#4a6fa5', h:74, unlock:{pop:150}, desc:'容納更多居民，需要穩定的電力與供水。' },
  villa:     { name:'高級別墅', cat:'住宅', ico:'🏡', cost:5200, upkeep:60, power:-6, water:-6, pop:40, happy:6, color:'#f6e3c5', roof:'#8a5a44', h:34, unlock:{level:4}, desc:'高級住宅區的代表，住戶稅收高、對環境要求也高。' },
  shop:      { name:'商店', cat:'商業', ico:'🏪', cost:1200, upkeep:18, power:-4, water:-2, jobs:18, tax:220, color:'#ffd28a', roof:'#e08a3c', h:30, desc:'滿足居民購物需求，帶來稅收與就業。' },
  mall:      { name:'購物中心', cat:'商業', ico:'🛍️', cost:6800, upkeep:120, power:-22, water:-12, jobs:90, tax:1500, happy:4, color:'#f7b6d9', roof:'#b85c9e', h:52, unlock:{pop:600}, desc:'商業街的核心，假日人潮滿滿。' },
  office:    { name:'辦公大樓', cat:'商業', ico:'🏙️', cost:5400, upkeep:90, power:-20, water:-8, jobs:140, tax:1200, color:'#8fd8f2', roof:'#2f7ea8', h:110, unlock:{pop:400}, desc:'白領工作地，稅收高但耗電也高。' },
  bank:      { name:'金融中心', cat:'商業', ico:'🏦', cost:12000, upkeep:200, power:-26, water:-10, jobs:180, tax:3400, color:'#ffe9a3', roof:'#c9a227', h:128, unlock:{level:5}, desc:'金融中心解鎖後的核心建築，城市財富的象徵。' },
  hotel:     { name:'觀光旅館', cat:'商業', ico:'🏨', cost:7600, upkeep:130, power:-18, water:-14, jobs:80, tax:1700, happy:3, color:'#ffc4a3', roof:'#c96a4a', h:84, unlock:{level:4}, desc:'接待觀光客，城市評價越高收入越好。' },
  factory:   { name:'工廠', cat:'工業', ico:'🏭', cost:3000, upkeep:55, power:-18, water:-10, jobs:110, tax:800, pollution:14, color:'#c9b8a3', roof:'#7a6a58', h:48, desc:'提供大量就業與稅收，但會製造污染，別蓋在住宅旁。' },
  warehouse: { name:'物流倉庫', cat:'工業', ico:'📦', cost:2200, upkeep:36, power:-8, water:-3, jobs:55, tax:420, pollution:4, color:'#b8c9a3', roof:'#6a7a58', h:36, unlock:{pop:250}, desc:'支援商業與工業的物流節點。' },
  techlab:   { name:'科技實驗室', cat:'科技', ico:'🔬', cost:9000, upkeep:170, power:-30, water:-10, jobs:120, tax:1500, research:6, color:'#b8a9f2', roof:'#6a4ac9', h:88, unlock:{level:3}, desc:'產出研究點數，推動科技樹；污染低、稅收高。' },
  space:     { name:'太空科技中心', cat:'科技', ico:'🚀', cost:30000, upkeep:500, power:-60, water:-20, jobs:220, tax:4200, research:16, happy:8, color:'#d9e6ff', roof:'#3a4a8a', h:140, unlock:{level:7}, desc:'太空科技區的地標，整座城市的驕傲。' },
  park:      { name:'公園', cat:'公共', ico:'🌳', cost:700, upkeep:10, water:-3, happy:9, pollution:-8, color:'#7ecb7e', h:8, desc:'提升周圍幸福度並吸收污染，居民散步聊天的地方。' },
  plaza:     { name:'中央廣場', cat:'公共', ico:'⛲', cost:1800, upkeep:26, power:-3, water:-5, happy:12, color:'#e8dcc0', h:10, unlock:{pop:200}, desc:'城市的心臟，活動與市集都在這裡舉行。' },
  school:    { name:'學校', cat:'公共', ico:'🏫', cost:2400, upkeep:45, power:-6, water:-5, jobs:35, happy:5, research:2, color:'#f2d38a', roof:'#c98a3c', h:40, desc:'教育讓居民更幸福，也培養未來的人才。' },
  hospital:  { name:'醫院', cat:'公共', ico:'🏥', cost:5200, upkeep:110, power:-16, water:-12, jobs:90, happy:8, color:'#ffffff', roof:'#d95f6a', h:66, unlock:{pop:500}, desc:'守護居民健康，熱浪與疾病事件時特別重要。' },
  police:    { name:'警察局', cat:'公共', ico:'🚓', cost:2600, upkeep:55, power:-5, water:-3, jobs:40, happy:5, color:'#a3b8e8', roof:'#3a4a8a', h:42, unlock:{pop:300}, desc:'維持治安，人口越多越需要。' },
  fire:      { name:'消防局', cat:'公共', ico:'🚒', cost:2600, upkeep:55, power:-5, water:-6, jobs:40, happy:5, color:'#f2a3a3', roof:'#b83a3a', h:42, unlock:{pop:300}, desc:'火災與災害時的第一線守護者。' },
  solar:     { name:'太陽能電廠', cat:'能源', ico:'☀️', cost:3400, upkeep:40, power:70, color:'#7ab8f2', roof:'#2f6fc9', h:18, desc:'乾淨的電力來源，晴天效率最好。' },
  wind:      { name:'風力發電機', cat:'能源', ico:'🌬️', cost:2800, upkeep:34, power:50, happy:1, color:'#e8f2ff', roof:'#9db4dd', h:86, unlock:{pop:200}, desc:'轉動的白色風車，城市天際線的一部分。' },
  coal:      { name:'火力發電廠', cat:'能源', ico:'⚡', cost:4200, upkeep:80, power:220, water:-16, pollution:22, color:'#a89a8a', roof:'#5a4f42', h:64, desc:'發電量大，但污染嚴重，居民會抗議。' },
  water:     { name:'供水站', cat:'能源', ico:'💧', cost:2400, upkeep:38, power:-8, water:95, color:'#8fd0f2', roof:'#2f7ea8', h:44, desc:'把乾淨的水送到每戶人家。' },
  station:   { name:'交通樞紐站', cat:'交通', ico:'🚉', cost:5600, upkeep:95, power:-14, water:-6, jobs:70, tax:700, happy:5, color:'#c5b8f2', roof:'#5a4a9e', h:56, unlock:{pop:700}, desc:'大幅改善交通，塞車問題迎刃而解。' },
  port:      { name:'港口', cat:'交通', ico:'⚓', cost:14000, upkeep:260, power:-30, water:-10, jobs:200, tax:3600, pollution:10, color:'#a3d0e8', roof:'#2f6a8a', h:60, unlock:{level:6}, desc:'港口區的核心，貨物與財富從這裡進出。' },
  airport:   { name:'機場航廈', cat:'交通', ico:'✈️', cost:22000, upkeep:420, power:-48, water:-18, jobs:260, tax:5200, pollution:16, happy:4, color:'#d9e6ff', roof:'#4a6fa5', h:58, unlock:{level:6}, desc:'連接世界的大門，觀光與商務一起起飛。' },
};
const CATS = ['住宅', '商業', '工業', '公共', '能源', '交通', '科技', '工具'];

const TECHS = [
  { id:'solar2', name:'智慧電網自動調度', cost:3000, rp:20, desc:'AI 自動調度電力：太陽能與風力發電量 +40%，夜間路燈與建築燈光更穩定' },
  { id:'water2', name:'智慧水網', cost:2600, rp:16, desc:'供水站產出 +50%，全城用水 -15%' },
  { id:'traffic', name:'AI 號誌系統', cost:4200, rp:30, desc:'AI 即時調整號誌與車流：交通壅塞影響減半，車流軌跡更順暢' },
  { id:'green', name:'綠色城市', cost:3800, rp:28, desc:'污染影響 -40%，公園幸福度 +50%' },
  { id:'tax', name:'數位稅務', cost:5000, rp:36, desc:'稅收 +25%' },
  { id:'edu', name:'智慧教育', cost:4600, rp:34, desc:'學校與實驗室研究點數 +80%' },
  { id:'build', name:'模組化建築', cost:6000, rp:44, desc:'建築成本 -20%，維護費 -15%' },
  { id:'ai', name:'城市 AI 中樞', cost:12000, rp:90, desc:'全城幸福度 +8，稅收 +15%，研究 +30%' },
  { id:'space2', name:'太空計畫', cost:20000, rp:150, desc:'解鎖太空科技中心的完整產能（研究與稅收 x2）' },
];

const STAGES = [
  { name:'第一階段 · 建立第一座城市', goals:[['pop',80,'人口達到 80'],['buildings',12,'建築達到 12 棟'],['happy',55,'幸福度達到 55%']], reward:6000, unlock:'起始住宅區、商業街、小型工業區、中央公園' },
  { name:'第二階段 · 人口成長', goals:[['pop',350,'人口達到 350'],['jobs',180,'工作名額達到 180'],['powerOk',1,'電力供應充足']], reward:10000, unlock:'公寓大樓、倉庫、風力發電' },
  { name:'第三階段 · 商業與工業體系', goals:[['pop',800,'人口達到 800'],['tax',6000,'每月稅收達到 $6,000'],['happy',60,'幸福度達到 60%']], reward:18000, unlock:'科技園區（科技實驗室）、購物中心、醫院' },
  { name:'第四階段 · 解決交通問題', goals:[['pop',1500,'人口達到 1,500'],['trafficOk',1,'交通順暢（壅塞低於 45%）'],['roads',40,'道路達到 40 格']], reward:26000, unlock:'交通樞紐站、高級住宅區、觀光旅館' },
  { name:'第五階段 · 科技園區', goals:[['pop',2600,'人口達到 2,600'],['research',120,'累積研究點數 120'],['level',5,'城市等級達到 5']], reward:40000, unlock:'金融中心、娛樂中心' },
  { name:'第六階段 · 大型智慧城市', goals:[['pop',4500,'人口達到 4,500'],['happy',72,'幸福度達到 72%'],['rating',4,'城市評價達到 4 星']], reward:80000, unlock:'港口、機場、太空科技區' },
];

const ACHIEVEMENTS = [
  ['firstBuild','第一鏟土','建造第一棟建築'],['pop500','小鎮成形','人口達到 500'],['pop2000','繁華都市','人口達到 2,000'],
  ['rich','商業帝國','資金達到 $200,000'],['happy80','幸福城市','幸福度達到 80%'],['green','綠意盎然','擁有 10 座公園'],
  ['tech5','科技先鋒','完成 5 項科技研究'],['stage3','城市崛起','完成第三階段任務'],['stage6','智慧城市','完成第六階段任務'],
  ['tower','摩天之城','擁有 8 棟高樓（辦公/金融/公寓）'],['event5','危機處理者','處理 5 次特殊事件'],['save','未雨綢繆','手動存檔一次'],
];

const WORLDS = [
  { id:'main', name:'智慧城市', sub:'商業帝國的起點', theme:'city' },
  { id:'port', name:'海港城市', sub:'港口與貿易之城', theme:'port' },
  { id:'space', name:'太空城市', sub:'星空下的未來都市', theme:'space' },
];

const FIRST_NAMES = ['小柚','阿哲','小晴','子涵','宇軒','欣怡','俊傑','雅婷','志豪','佳穎','建宏','怡君','宗翰','詩涵','柏翰','心怡','冠廷','芷晴','承恩','若涵','奕辰','品妍','宥廷','思妤'];
const LAST_NAMES = ['林','陳','黃','張','李','王','吳','劉','蔡','楊','許','鄭','謝','郭','洪'];
const NEEDS = ['住宅','食物','娛樂','交通','醫療','教育','治安','綠地'];
const SPEECH = {
  住宅:['希望附近能多蓋一點房子，租金別太高。','我家窗外看得到公園，超幸福！','這區越來越熱鬧了。'],
  食物:['下班想買點好吃的，商店再多一點就好了。','市場的新鮮食材讓我每天都很期待。','希望有夜市！'],
  娛樂:['週末想去廣場走走、看表演。','城市有活動的時候最開心了。','希望多一點娛樂設施。'],
  交通:['通勤順暢的話，我就不用提早一小時出門了。','新蓋的站點讓我上班快好多。','塞車真的很痛苦啊。'],
  醫療:['醫院近一點，心裡比較踏實。','希望醫療資源再充足一點。','健康檢查不用排隊了，太好了。'],
  教育:['孩子上學方便，是我最在意的事。','圖書館和學校讓這區很有氣質。','想再進修，城市有課程嗎？'],
  治安:['晚上散步也覺得安心。','警察巡邏讓人放心。','希望街道再明亮一點。'],
  綠地:['公園是我每天充電的地方。','多一點樹，空氣都變好了。','想在草地上野餐。'],
};

/* ---------------- 狀態 ---------------- */
const GRID = 26;
let account = null;
let S = null;           // 存檔狀態
let stats = null;       // 每 tick 重算的統計
let speed = 1, tickCount = 0, selectedTool = null, selectedCell = null;
let cam = { x: 0, y: 0, zoom: 1 };
let hover = null, agents = [], clouds = [], rainDrops = [], particles = [];
let weather = { kind:'晴天', until: 0 };
let activePanel = null;

function emptyCity(theme) {
  return { theme, grid: Array.from({ length: GRID }, () => Array(GRID).fill(null)), money: 60000, pop: 0, day: 1, month: 1, year: 1, hour: 8, stage: 0, sideQuest: null, techs: [], research: 0, researchTotal: 0, achievements: [], eventsHandled: 0, built: 0, taxRate: 10, residents: [], log: [] };
}
function newSave() {
  const cities = {};
  for (const w of WORLDS) cities[w.id] = emptyCity(w.theme);
  seedCity(cities.main, 'city'); seedCity(cities.port, 'port'); seedCity(cities.space, 'space');
  return { version: 1, accountId: account.id, currentWorld: 'main', cities, settings: { music: true, musicVol: 0.5, sfxVol: 0.8, effects: true, autosave: true, sound: true, guideDone: false }, updatedAt: Date.now() };
}
function seedCity(c, theme) {
  const put = (x, y, type, level = 1) => { if (c.grid[y] && c.grid[y][x] === null) c.grid[y][x] = { type, level }; };
  const mid = 13;
  for (let i = 6; i <= 19; i++) { put(i, mid, 'road'); put(mid, i, 'road'); }
  put(10, 11, 'house'); put(11, 11, 'house'); put(15, 11, 'house'); put(16, 11, 'house');
  put(10, 15, 'house'); put(15, 15, 'shop'); put(16, 15, 'shop');
  put(11, 15, 'park'); put(15, 10, 'park'); put(16, 16, 'park');
  put(9, 10, 'solar'); put(17, 10, 'water');
  put(9, 11, 'house'); put(14, 11, 'shop'); put(11, 16, 'school');
  put(14, 14, 'plaza'); put(9, 16, 'factory'); put(17, 15, 'house');
  if (theme === 'port') { put(17, 16, 'warehouse'); put(9, 16, 'factory'); }
  if (theme === 'space') { put(17, 16, 'techlab'); c.money = 90000; }
  c.pop = 60;
}
const city = () => S.cities[S.currentWorld];

/* ---------------- 存檔（IndexedDB 優先，LocalStorage 備援） ---------------- */
const idb = {
  db: null,
  open() {
    return new Promise((resolve) => {
      if (!window.indexedDB) return resolve(null);
      const req = indexedDB.open('ai-city', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('saves');
      req.onsuccess = () => { idb.db = req.result; resolve(idb.db); };
      req.onerror = () => resolve(null);
    });
  },
  get(key) {
    return new Promise((resolve) => {
      if (!idb.db) { try { resolve(JSON.parse(localStorage.getItem('aicity:' + key) || 'null')); } catch (_) { resolve(null); } return; }
      const tx = idb.db.transaction('saves').objectStore('saves').get(key);
      tx.onsuccess = () => resolve(tx.result || null);
      tx.onerror = () => resolve(null);
    });
  },
  set(key, value) {
    return new Promise((resolve) => {
      try { localStorage.setItem('aicity:' + key, JSON.stringify(value)); } catch (_) { /* 容量不足時只靠 IndexedDB */ }
      if (!idb.db) return resolve(false);
      const tx = idb.db.transaction('saves', 'readwrite').objectStore('saves').put(value, key);
      tx.onsuccess = () => resolve(true);
      tx.onerror = () => resolve(false);
    });
  },
};
const saveKey = (slot) => `${account.provider}:${account.id}:slot${slot}`;
async function persist(slot = 'auto') {
  if (!S || !account) return;
  S.updatedAt = Date.now();
  await idb.set(saveKey(slot), JSON.parse(JSON.stringify(S)));
}
async function loadSlot(slot) { return idb.get(saveKey(slot)); }

/* ---------------- 載入畫面 ---------------- */
const LOAD_STEPS = ['啟動遊戲中...', '登入中...', '已抓取啟動器帳號...', '預先加載中...', '加載成功'];
async function runLoading({ accountStep = '已抓取啟動器帳號...', work = null } = {}) {
  const box = $('loading');
  box.hidden = false;
  requestAnimationFrame(() => box.classList.remove('done'));
  const steps = LOAD_STEPS.map((s) => (s.startsWith('已抓取') ? accountStep : s));
  for (let i = 0; i < steps.length; i++) {
    $('loadingText').textContent = steps[i];
    const pct = Math.round(((i + 1) / steps.length) * 100);
    $('loadingFill').style.width = pct + '%';
    $('loadingPct').textContent = pct + '%';
    if (i === 2 && work) await work();
    await new Promise((r) => setTimeout(r, i === steps.length - 1 ? 420 : 520));
  }
  box.classList.add('done');
  setTimeout(() => { box.hidden = true; }, 650);
}

/* ---------------- 帳號 / 登入 ---------------- */
function applyAccountUI() {
  const avatar = account.avatar || DEFAULT_AVATAR;
  for (const id of ['homeAvatar', 'chipAvatar']) { const img = $(id); img.src = avatar; img.onerror = () => { img.src = DEFAULT_AVATAR; }; }
  $('homeName').textContent = account.name;
  $('chipName').textContent = account.name;
  $('homeId').textContent = (account.provider === 'google' ? 'Google 帳號' : '本地帳號') + ' · 市長檔案';
  $('homeId').title = 'ID：' + account.id;
  $('chipId').textContent = account.provider === 'google' ? 'Google 帳號' : '本地帳號';
  $('accountChip').title = account.name + '（ID：' + account.id + '）';
  $('homeProvider').textContent = account.provider === 'google' ? 'Google 帳號' : '本地帳號';
}
async function getLauncherAccount() {
  try { if (window.aicityNative) return await window.aicityNative.launcherAccount(); } catch (_) { /* 往下走 */ }
  // 網頁版備援：啟動器可用 ?ahyoo_account=<base64url> 帶入
  try {
    const v = new URLSearchParams(location.search).get('ahyoo_account');
    if (v) {
      const p = JSON.parse(atob(v.replace(/-/g, '+').replace(/_/g, '/')));
      if (p && (p.id || p.sub)) return { id: String(p.id || p.sub), name: p.name || p.displayName || '玩家', avatar: p.avatar || p.picture || '', email: p.email || '', provider: p.provider === 'google' ? 'google' : 'local', source: 'launcher' };
    }
  } catch (_) { /* ignore */ }
  return null;
}
let loginMode = 'login';
function setupLogin() {
  $('tabLogin').onclick = () => setLoginMode('login');
  $('tabRegister').onclick = () => setLoginMode('register');
  $('loginSubmit').onclick = submitLocalLogin;
  $('loginPw').onkeydown = (e) => { if (e.key === 'Enter') submitLocalLogin(); };
  $('googleBtn').onclick = async () => {
    const btn = $('googleBtn'); btn.disabled = true; btn.textContent = '正在開啟 Google 登入...';
    try {
      if (!window.aicityNative) throw new Error('網頁版請從 Ah yoo~ Game 啟動器開啟，或使用本地帳號登入');
      const acc = await window.aicityNative.googleAccount();
      await enterWithAccount(acc, 'Google 登入成功...');
    } catch (err) { showLoginError(err.message || String(err)); }
    btn.disabled = false; btn.innerHTML = '<span class="g">G</span> 使用 Google 帳號登入';
  };
}
function setLoginMode(m) {
  loginMode = m;
  $('tabLogin').classList.toggle('active', m === 'login');
  $('tabRegister').classList.toggle('active', m === 'register');
  $('loginSubmit').textContent = m === 'login' ? '登入並進入城市' : '註冊並進入城市';
  $('loginError').hidden = true;
}
function showLoginError(msg) { const e = $('loginError'); e.textContent = msg; e.hidden = false; }
async function submitLocalLogin() {
  const name = $('loginName').value.trim(), pw = $('loginPw').value;
  try {
    let acc;
    if (window.aicityNative) {
      acc = await window.aicityNative.localAccount(loginMode, name, pw);
    } else {
      // 網頁版備援：帳號存在瀏覽器 LocalStorage（密碼雜湊）
      if (name.length < 2 || name.length > 24) throw new Error('使用者名稱需為 2–24 個字元');
      if (pw.length < 6) throw new Error('密碼至少需要 6 個字元');
      const users = JSON.parse(localStorage.getItem('aicity_users') || '{}');
      const hash = async (t) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))].map((b) => b.toString(16).padStart(2, '0')).join('');
      if (loginMode === 'register') {
        if (users[name]) throw new Error('這個使用者名稱已經註冊過了，請直接登入');
        const salt = Math.random().toString(16).slice(2);
        users[name] = { salt, hash: await hash(salt + ':' + pw) };
        localStorage.setItem('aicity_users', JSON.stringify(users));
      } else {
        const u = users[name];
        if (!u) throw new Error('找不到這個帳號，請先註冊新帳號');
        if (await hash(u.salt + ':' + pw) !== u.hash) throw new Error('密碼不正確，請再試一次');
      }
      acc = { id: 'local:' + name, name, avatar: '', email: '', provider: 'local', source: 'game-web' };
    }
    await enterWithAccount(acc, '本地帳號登入成功...');
  } catch (err) { showLoginError(String(err.message || err).replace(/^Error invoking remote method '[^']+': Error: /, '')); }
}
async function enterWithAccount(acc, stepText) {
  account = acc;
  $('loginView').hidden = true;
  await runLoading({
    accountStep: stepText,
    work: async () => {
      await idb.open();
      const saved = await loadSlot('auto');
      S = saved && saved.cities ? saved : newSave();
      applyAccountUI();
      renderWorldList();
      $('continueBtn').disabled = false;
      $('continueBtn').textContent = saved ? '繼續遊戲' : '開始遊戲';
    },
  });
  $('homeView').hidden = false;
}

/* ---------------- 首頁 ---------------- */
function renderWorldList() {
  $('worldList').innerHTML = WORLDS.map((w) => {
    const c = S.cities[w.id];
    return `<button class="world-btn" data-world="${w.id}"><b>${esc(w.name)}</b><span>${esc(w.sub)} · 人口 ${fmt(c.pop)}</span></button>`;
  }).join('');
  for (const btn of document.querySelectorAll('[data-world]')) {
    btn.onclick = () => travelTo(btn.dataset.world);
  }
}
async function travelTo(worldId) {
  if (!S.cities[worldId]) return;
  const wasInGame = !$('gameView').hidden;
  await runLoading({
    accountStep: `前往${WORLDS.find((w) => w.id === worldId).name}...`,
    work: async () => {
      S.currentWorld = worldId;
      selectedCell = null; selectedTool = null;
      computeStats(); refreshAll();
      await persist('auto');
    },
  });
  $('homeView').hidden = true;
  $('gameView').hidden = false;
  if (!wasInGame) startGameLoop();
  toast(`已抵達${WORLDS.find((w) => w.id === worldId).name}，歡迎回來，${account.name}`);
}
function setupHome() {
  $('continueBtn').onclick = () => travelTo(S.currentWorld);
  $('newGameBtn').onclick = () => showModal('開始新遊戲', '將建立一座全新的城市，並覆蓋自動存檔（手動存檔槽不會被刪）。確定要重新開始嗎？', [
    { label: '確定，重新開始', primary: true, fn: async () => { S = newSave(); await persist('auto'); renderWorldList(); travelTo('main'); } },
    { label: '取消', fn: () => {} },
  ]);
  $('homeSavesBtn').onclick = async () => { $('homeView').hidden = true; $('gameView').hidden = false; startGameLoop(); openPanel('saves'); };
  $('homeSettingsBtn').onclick = async () => { $('homeView').hidden = true; $('gameView').hidden = false; startGameLoop(); openPanel('settings'); };
}

/* ---------------- 城市模擬 ---------------- */
function unlocked(def) {
  if (!def.unlock) return true;
  const c = city();
  if (def.unlock.pop && c.pop < def.unlock.pop && stats && stats.popCap < def.unlock.pop) return false;
  if (def.unlock.level && cityLevel() < def.unlock.level) return false;
  return true;
}
function cityLevel() {
  const c = city();
  return clamp(1 + Math.floor(Math.max(0, Math.log10(Math.max(10, c.pop) / 60)) * 2) + Math.floor(c.stage / 2), 1, 10);
}
function computeStats() {
  const c = city();
  const st = { buildings: 0, roads: 0, popCap: 0, jobs: 0, powerProd: 0, powerUse: 0, waterProd: 0, waterUse: 0, upkeep: 0, taxBase: 0, pollution: 0, happyBonus: 0, researchRate: 0, counts: {}, service: { school: 0, hospital: 0, police: 0, fire: 0, park: 0, shop: 0 } };
  const has = (t) => c.techs.includes(t);
  for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) {
    const cell = c.grid[y][x]; if (!cell) continue;
    const def = CATALOG[cell.type]; const lv = cell.level || 1;
    const mult = 1 + (lv - 1) * 0.7;
    st.counts[cell.type] = (st.counts[cell.type] || 0) + 1;
    if (cell.type === 'road') { st.roads++; st.upkeep += def.upkeep; continue; }
    st.buildings++;
    st.popCap += (def.pop || 0) * mult;
    st.jobs += (def.jobs || 0) * mult;
    st.upkeep += def.upkeep * (1 + (lv - 1) * 0.5) * (has('build') ? 0.85 : 1);
    st.taxBase += (def.tax || 0) * mult * (cell.type === 'space' && has('space2') ? 2 : 1);
    st.pollution += (def.pollution || 0) * mult;
    st.happyBonus += (def.happy || 0) * (cell.type === 'park' && has('green') ? 1.5 : 1);
    let research = (def.research || 0) * mult;
    if (has('edu') && (cell.type === 'school' || cell.type === 'techlab')) research *= 1.8;
    if (cell.type === 'space' && has('space2')) research *= 2;
    st.researchRate += research;
    const power = (def.power || 0) * mult, water = (def.water || 0) * mult;
    if (power > 0) st.powerProd += power * ((cell.type === 'solar' || cell.type === 'wind') && has('solar2') ? 1.4 : 1) * (cell.type === 'solar' && weather.kind === '暴雨' ? 0.55 : 1);
    else st.powerUse += -power;
    if (water > 0) st.waterProd += water * (has('water2') ? 1.5 : 1);
    else st.waterUse += -water * (has('water2') ? 0.85 : 1);
    if (st.service[cell.type] !== undefined) st.service[cell.type]++;
  }
  st.powerOk = st.powerProd >= st.powerUse;
  st.waterOk = st.waterProd >= st.waterUse;
  st.workforce = c.pop * 0.55;
  st.employed = Math.min(st.workforce, st.jobs);
  st.unemployment = st.workforce > 10 ? clamp((st.workforce - st.employed) / st.workforce, 0, 1) : 0;
  st.traffic = clamp((c.pop / Math.max(30, st.roads * 55 + (st.counts.station || 0) * 1400)) * (has('traffic') ? 0.55 : 1) * (weather.kind === '暴雨' ? 1.45 : 1), 0, 1);
  st.pollutionLevel = clamp(st.pollution * (has('green') ? 0.6 : 1) / Math.max(1, st.buildings) * 2.2, 0, 100);
  const serviceScore = clamp(
    (st.service.park * 7 + st.service.school * 9 + st.service.hospital * 11 + st.service.police * 7 + st.service.fire * 7 + st.service.shop * 5) /
    Math.max(1, c.pop / 220), 0, 34);
  let happy = 46 + serviceScore + clamp(st.happyBonus, 0, 18)
    - st.unemployment * 26 - st.traffic * 16 - st.pollutionLevel * 0.22
    - (st.powerOk ? 0 : 14) - (st.waterOk ? 0 : 14)
    - Math.max(0, c.taxRate - 12) * 1.4 + (has('ai') ? 8 : 0);
  if (weather.kind === '熱浪') happy -= st.service.hospital ? 2 : 7;
  if (weather.kind === '商業繁榮') happy += 5;
  if (weather.kind === '暴雨') happy -= 6;
  if (weather.kind === '抗議') happy -= 7;
  if (weather.kind === '限電') happy -= 9;
  st.happy = clamp(happy, 5, 98);
  st.monthlyTax = (c.pop * 2.1 * (c.taxRate / 10) + st.taxBase) * (has('tax') ? 1.25 : 1) * (has('ai') ? 1.15 : 1) * (weather.kind === '商業繁榮' ? 1.3 : 1);
  st.monthlyNet = st.monthlyTax - st.upkeep;
  st.rating = clamp(Math.round((st.happy / 20 + Math.min(1.4, c.pop / 3000) + (st.powerOk && st.waterOk ? 0.5 : 0)) * 2) / 2, 0.5, 5);
  stats = st;
  return st;
}
function goalValue(key) {
  const c = city();
  return { pop: c.pop, buildings: stats.buildings, happy: stats.happy, jobs: stats.jobs, powerOk: stats.powerOk ? 1 : 0, tax: stats.monthlyTax, trafficOk: stats.traffic < 0.45 ? 1 : 0, roads: stats.roads, research: c.researchTotal, level: cityLevel(), rating: stats.rating }[key] ?? 0;
}
function checkQuests() {
  const c = city();
  if (c.stage < STAGES.length) {
    const stage = STAGES[c.stage];
    if (stage.goals.every(([key, target]) => goalValue(key) >= target)) {
      c.money += stage.reward; c.stage++;
      logCity(`完成${stage.name}，獎勵 $${fmt(stage.reward)}，解鎖：${stage.unlock}`);
      sfx('quest'); showModal('任務完成 🎉', `<b>${esc(stage.name)}</b><br>獎勵 $${fmt(stage.reward)} 已入帳。<br>新解鎖：${esc(stage.unlock)}`, [{ label: '太好了，繼續建設', primary: true, fn: () => {} }]);
      if (c.stage >= 3) unlockAchievement('stage3');
      if (c.stage >= 6) unlockAchievement('stage6');
      renderBuildItems();
    }
  }
  if (!c.sideQuest) {
    const pool = [
      { text: '蓋 2 座公園，讓居民有地方散步', key: 'park', target: (stats.counts.park || 0) + 2, reward: 2500 },
      { text: '讓每月稅收再提升 $800', key: 'tax', target: Math.round(stats.monthlyTax) + 800, reward: 3000 },
      { text: '鋪設更多道路改善交通', key: 'roads', target: stats.roads + 8, reward: 2000 },
      { text: '人口再成長 120 人', key: 'pop', target: Math.round(c.pop) + 120, reward: 3500 },
    ];
    c.sideQuest = pool[Math.floor(Math.random() * pool.length)];
  } else {
    const q = c.sideQuest;
    const value = q.key === 'park' ? (stats.counts.park || 0) : goalValue(q.key);
    if (value >= q.target) {
      c.money += q.reward;
      sfx('coin'); toast(`支線任務完成：${q.text}（+$${fmt(q.reward)}）`);
      logCity(`支線任務完成：${q.text}，獎勵 $${fmt(q.reward)}`);
      c.sideQuest = null;
    }
  }
}
function unlockAchievement(id) {
  const c = city();
  if (c.achievements.includes(id)) return;
  c.achievements.push(id);
  const a = ACHIEVEMENTS.find(([k]) => k === id);
  if (a) { toast(`成就解鎖：${a[1]}`); sfx('win'); }
}
function checkAchievements() {
  const c = city();
  if (c.built >= 1) unlockAchievement('firstBuild');
  if (c.pop >= 500) unlockAchievement('pop500');
  if (c.pop >= 2000) unlockAchievement('pop2000');
  if (c.money >= 200000) unlockAchievement('rich');
  if (stats.happy >= 80) unlockAchievement('happy80');
  if ((stats.counts.park || 0) >= 10) unlockAchievement('green');
  if (c.techs.length >= 5) unlockAchievement('tech5');
  const towers = (stats.counts.office || 0) + (stats.counts.bank || 0) + (stats.counts.apartment || 0);
  if (towers >= 8) unlockAchievement('tower');
}
function logCity(text) {
  const c = city();
  c.log.unshift({ at: `${c.year}/${c.month}/${c.day}`, text });
  c.log = c.log.slice(0, 30);
}

/* 居民：抽樣個體，有名字、住家、工作、需求與幸福度 */
function refreshResidents() {
  const c = city();
  const homes = [], works = [];
  for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) {
    const cell = c.grid[y][x]; if (!cell) continue;
    if (CATALOG[cell.type].pop) homes.push({ x, y, type: cell.type });
    if (CATALOG[cell.type].jobs) works.push({ x, y, type: cell.type });
  }
  const want = clamp(Math.round(c.pop / 45), 4, 60);
  while (c.residents.length < want) {
    const name = LAST_NAMES[Math.floor(Math.random() * LAST_NAMES.length)] + FIRST_NAMES[Math.floor(Math.random() * FIRST_NAMES.length)];
    c.residents.push({ name, age: 18 + Math.floor(Math.random() * 55), need: NEEDS[Math.floor(Math.random() * NEEDS.length)], happy: 55 + Math.random() * 25, home: null, work: null });
  }
  c.residents = c.residents.slice(0, Math.max(want, 4));
  for (const r of c.residents) {
    if (!r.home && homes.length) r.home = homes[Math.floor(Math.random() * homes.length)];
    if (!r.work && works.length && Math.random() < 0.85) r.work = works[Math.floor(Math.random() * works.length)];
    const needMet = {
      住宅: stats.popCap > c.pop, 食物: stats.service.shop > 0, 娛樂: (stats.counts.plaza || 0) + (stats.counts.mall || 0) > 0,
      交通: stats.traffic < 0.5, 醫療: stats.service.hospital > 0, 教育: stats.service.school > 0,
      治安: stats.service.police > 0, 綠地: stats.service.park > 0,
    }[r.need];
    r.happy = clamp(r.happy + ((needMet ? stats.happy + 6 : stats.happy - 14) - r.happy) * 0.12 + (Math.random() - 0.5) * 2, 5, 99);
    r.activity = c.hour < 7 ? '在家休息' : c.hour < 9 ? '通勤中' : c.hour < 17 ? (r.work ? `在${CATALOG[r.work.type].name}工作` : '尋找工作中') : c.hour < 20 ? '購物 / 散步' : '回家休息';
  }
}

/* 隨機事件：有原因、影響與可選擇的處理方式 */
const EVENTS = [
  { id:'rain', title:'暴雨來襲', body:'氣象局發布豪雨特報，低窪地區可能積水，太陽能發電效率下降。', choices:[
    ['投入 $3,000 加強排水（避免積水與塞車）', (c) => { c.money -= 3000; return '排水系統運作良好，城市安然度過暴雨。'; }],
    ['不做處理（地圖積水、交通壅塞上升、幸福度下降）', () => { weather = { kind:'暴雨', until: tickCount + 40 }; return '暴雨持續，居民抱怨積水與塞車。'; }]] },
  { id:'heat', title:'熱浪警報', body:'連日高溫，用電量飆升，沒有醫院的城市居民健康風險上升。', choices:[
    ['開放公共冷氣中心 $2,500（保護居民健康）', (c) => { c.money -= 2500; return '居民在冷氣中心避暑，幸福度回升。'; }],
    ['呼籲節電（熱浪持續、電力吃緊）', () => { weather = { kind:'熱浪', until: tickCount + 40 }; return '熱浪持續，電力吃緊。'; }]] },
  { id:'festival', title:'大型城市活動', body:'觀光局想在中央廣場舉辦城市嘉年華，預期帶來人潮與商機。', choices:[
    ['贊助 $5,000 舉辦活動（商業繁榮、稅收上升）', (c) => { c.money -= 5000; weather = { kind:'商業繁榮', until: tickCount + 60 }; return '嘉年華大成功！商業繁榮，稅收大增。'; }],
    ['婉拒，專心建設', () => '活動取消，城市恢復平靜。'] ] },
  { id:'protest', title:'居民抗議', body:'部分居民抗議污染與高稅率，要求市政府改善。', choices:[
    ['承諾改善並補助 $4,000（平息抗議）', (c) => { c.money -= 4000; return '居民接受承諾，抗議平息。記得蓋公園、降污染。'; }],
    ['堅持現行政策（抗議持續、幸福度下降）', () => { weather = { kind:'抗議', until: tickCount + 30 }; return '抗議持續，幸福度受影響。'; }]] },
  { id:'tech', title:'科技突破', body:'本地實驗室發表重大突破，投資人與人才紛紛湧入。', choices:[
    ['加碼投資 $6,000（研究點數 +40）', (c) => { c.money -= 6000; c.research += 40; c.researchTotal += 40; return '研究點數 +40，科技園區聲名大噪。'; }],
    ['低調處理', (c) => { c.research += 12; c.researchTotal += 12; return '研究點數 +12。'; }]] },
  { id:'boom', title:'商業繁榮', body:'消費信心大增，商店街人潮不斷，是擴張商業的好時機。', choices:[
    ['趁勢招商 $3,500（延長商業繁榮期）', (c) => { c.money -= 3500; weather = { kind:'商業繁榮', until: tickCount + 70 }; return '新商家進駐，稅收持續成長。'; }],
    ['靜觀其變', () => { weather = { kind:'商業繁榮', until: tickCount + 30 }; return '繁榮期不長，把握機會建設。'; }]] },
  { id:'energy', title:'能源短缺', body:'用電需求超過供應，部分地區可能跳電。', choices:[
    ['緊急購電 $4,500（立即恢復供電）', (c) => { c.money -= 4500; return '緊急購電成功，城市恢復供電。記得增建電廠。'; }],
    ['分區限電（幸福度明顯下降）', () => { weather = { kind:'限電', until: tickCount + 30 }; return '分區限電中，居民幸福度下降。'; }]] },
];
function maybeEvent() {
  if (tickCount < 60 || Math.random() > 0.012) return;
  const c = city();
  const pool = EVENTS.filter((e) =>
    (e.id !== 'protest' || stats.pollutionLevel > 25 || c.taxRate > 14) &&
    (e.id !== 'energy' || !stats.powerOk) &&
    (e.id !== 'tech' || (stats.counts.techlab || 0) > 0));
  const ev = pool[Math.floor(Math.random() * pool.length)];
  const drainage = (stats.counts.water || 0) + (stats.counts.park || 0);
  let coverage = '';
  if (ev.id === 'rain') coverage = drainage >= 4 ? '你的排水與綠地覆蓋充足，災情可望減輕。' : '排水覆蓋不足，低窪地區容易積水。';
  if (ev.id === 'heat') coverage = stats.service.hospital ? '城市有醫院，居民健康有保障。' : '城市還沒有醫院，居民健康風險較高。';
  if (ev.id === 'energy') coverage = `目前電力 ${fmt(stats.powerUse)} / ${fmt(stats.powerProd)}，供應吃緊。`;
  sfx('event');
  showModal(ev.title, esc(ev.body) + (coverage ? `<br><span class="muted">${esc(coverage)}</span>` : ''), ev.choices.map(([label, fn], idx) => ({
    label, primary: idx === 0,
    fn: () => {
      const result = fn(c);
      c.eventsHandled++;
      if (c.eventsHandled >= 5) unlockAchievement('event5');
      const tag = idx === 0 ? '危機時願意投入資源的市長' : '作風強硬、精打細算的市長';
      mayorTag(tag);
      logCity(`${ev.title}：市長${account.name}選擇「${label.split('（')[0]}」。${result} 居民評價：${tag}。`);
      toast(result); computeStats(); refreshAll();
    },
  })));
}

function tick() {
  const c = city();
  tickCount++;
  c.hour++;
  if (c.hour >= 24) { c.hour = 0; c.day++; }
  if (weather.until && tickCount > weather.until) weather = { kind: '晴天', until: 0 };
  if (c.day > 30) {
    c.day = 1; c.month++;
    if (c.month > 12) { c.month = 1; c.year++; }
    computeStats();
    c.money += stats.monthlyNet;
    logCity(`月結算：稅收 $${fmt(stats.monthlyTax)} − 維護 $${fmt(stats.upkeep)} = ${stats.monthlyNet >= 0 ? '+' : ''}$${fmt(stats.monthlyNet)}`);
    sfx(stats.monthlyNet >= 0 ? 'coin' : 'error'); toast(`月結算完成：${stats.monthlyNet >= 0 ? '盈餘' : '赤字'} $${fmt(Math.abs(stats.monthlyNet))}`);
    if (c.money < 0) showModal('財政警告', '城市資金已透支！請提高稅率、減少維護費，或發展商業與工業增加稅收。資金低於 -$50,000 時城市將被接管。', [{ label: '知道了，我來處理', primary: true, fn: () => {} }]);
    if (S.settings.autosave) persist('auto');
  }
  computeStats();
  // 人口依幸福度、就業、電力、供水與住宅容量成長/流失
  const attract = (stats.happy - 48) / 50 + (stats.powerOk ? 0.12 : -0.35) + (stats.waterOk ? 0.12 : -0.35) - stats.unemployment * 0.5;
  const target = stats.popCap * clamp(0.35 + attract, 0.05, 1);
  c.pop = clamp(c.pop + (target - c.pop) * 0.02 + (attract > 0.15 ? 1.2 : 0), 0, Math.max(stats.popCap, 0));
  c.research += stats.researchRate / 24;
  c.researchTotal += stats.researchRate / 24;
  if (tickCount % 6 === 0) refreshResidents();
  checkQuests(); checkAchievements(); maybeEvent();
  refreshTopBar();
  if (activePanel && tickCount % 4 === 0) renderPanel(activePanel);
  if (selectedCell) renderInfoPanel();
}

/* ---------------- 畫面渲染（2.5D 等角） ---------------- */
const canvas = $('cityCanvas'), ctx = canvas.getContext('2d');
function resizeCanvas() {
  const dpr = Math.min(1.25, window.devicePixelRatio || 1);
  canvas.width = innerWidth * dpr; canvas.height = innerHeight * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
addEventListener('resize', resizeCanvas);
const TILE_W = 64, TILE_H = 32;
const iso = (x, y) => ({ sx: (x - y) * TILE_W / 2 * cam.zoom + cam.x, sy: (x + y) * TILE_H / 2 * cam.zoom + cam.y });
function screenToTile(mx, my) {
  const dx = (mx - cam.x) / cam.zoom, dy = (my - cam.y) / cam.zoom;
  const x = Math.floor((dy / (TILE_H / 2) + dx / (TILE_W / 2)) / 2 + 0.5);
  const y = Math.floor((dy / (TILE_H / 2) - dx / (TILE_W / 2)) / 2 + 0.5);
  return { x, y };
}
function centerCamera() { const zoom = Math.min(1.35, innerWidth / 1100); cam = { x: innerWidth / 2, y: innerHeight / 2 - GRID * (TILE_H / 2) * zoom + 30, zoom }; }
const playableRadius = () => Math.min(12, 10 + Math.floor(city().stage / 2));
const inPlayable = (x, y) => Math.max(Math.abs(x - 13), Math.abs(y - 13)) <= playableRadius();
function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp(((n >> 16) & 255) * f, 0, 255), g = clamp(((n >> 8) & 255) * f, 0, 255), b = clamp((n & 255) * f, 0, 255);
  return `rgb(${r|0},${g|0},${b|0})`;
}
function diamond(cx, cy, w, h) {
  ctx.beginPath(); ctx.moveTo(cx, cy - h / 2); ctx.lineTo(cx + w / 2, cy); ctx.lineTo(cx, cy + h / 2); ctx.lineTo(cx - w / 2, cy); ctx.closePath();
}
function hash2(x, y) { let n = (x * 374761393 + y * 668265263) ^ 0x5bf03635; n = (n ^ (n >> 13)) * 1274126177; return ((n ^ (n >> 16)) >>> 0) / 4294967295; }
function spawnParticles(x, y, color = '#ffd27a', n = 22) {
  const { sx, sy } = iso(x, y);
  for (let i = 0; i < n; i++) particles.push({ x: sx, y: sy - 10 * cam.zoom, vx: (Math.random() - 0.5) * 3.4, vy: -Math.random() * 3.2 - 1, life: 1, color });
}
function drawParticles() {
  particles = particles.filter((p) => p.life > 0);
  for (const p of particles) {
    p.x += p.vx; p.y += p.vy; p.vy += 0.09; p.life -= 0.022;
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, 3 * cam.zoom, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}
/* ---------------- 音訊：背景音樂＋音效 ----------------
   背景音樂優先播放 assets/music/bgm.mp3（把 AI 生成的音樂放這裡即可），
   沒有檔案時用程序生成的沙漠小鎮旋律（撥弦＋手鼓＋暖墊）循環。 */
let audioCtx = null, sfxGain = null, musicGain = null, musicTimer = null, musicStep = 0, bgmEl = null, bgmTried = false;
function ensureAudio() {
  if (typeof window === 'undefined') return null;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    if (!sfxGain) {
      sfxGain = audioCtx.createGain(); sfxGain.connect(audioCtx.destination);
      musicGain = audioCtx.createGain(); musicGain.connect(audioCtx.destination);
    }
    sfxGain.gain.value = (S?.settings?.sfxVol ?? 0.8) * 0.9;
    musicGain.gain.value = (S?.settings?.musicVol ?? 0.5) * 0.5;
    return audioCtx;
  } catch (_) { return null; }
}
function tone(freq, t0, dur, type = 'sine', vol = 0.12, dest = null, slideTo = null) {
  const o = audioCtx.createOscillator(), g = audioCtx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(dest || sfxGain);
  o.start(t0); o.stop(t0 + dur + 0.05);
}
function noiseBurst(t0, dur, vol = 0.1, freq = 800) {
  const len = Math.max(1, audioCtx.sampleRate * dur);
  const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = audioCtx.createBufferSource(); src.buffer = buf;
  const f = audioCtx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq;
  const g = audioCtx.createGain(); g.gain.value = vol;
  src.connect(f).connect(g).connect(sfxGain);
  src.start(t0);
}
function sfx(kind = 'click') {
  if (S?.settings?.sound === false) return;
  if (!ensureAudio()) return;
  try {
    const t = audioCtx.currentTime;
    const seq = (notes, type = 'triangle', vol = 0.11, gap = 0.09, dur = 0.28) =>
      notes.forEach((f, i) => tone(f, t + i * gap, dur, type, vol));
    switch (kind) {
      case 'click': tone(740, t, 0.09, 'triangle', 0.07, null, 980); break;
      case 'open': seq([523, 784], 'sine', 0.08, 0.07, 0.22); break;
      case 'close': seq([784, 523], 'sine', 0.07, 0.07, 0.2); break;
      case 'select': tone(880, t, 0.12, 'sine', 0.08); tone(1320, t + 0.05, 0.14, 'sine', 0.05); break;
      case 'build': noiseBurst(t, 0.16, 0.16, 320); tone(196, t, 0.22, 'sine', 0.16, null, 130); seq([659, 880, 1046], 'triangle', 0.09, 0.08, 0.3); break;
      case 'demolish': noiseBurst(t, 0.35, 0.2, 240); tone(160, t, 0.4, 'sawtooth', 0.05, null, 70); break;
      case 'coin': seq([988, 1319, 1568], 'square', 0.035, 0.06, 0.18); break;
      case 'save': seq([659, 880], 'sine', 0.09, 0.1, 0.3); break;
      case 'error': tone(220, t, 0.22, 'square', 0.05, null, 185); tone(185, t + 0.14, 0.26, 'square', 0.05, null, 155); break;
      case 'event': seq([440, 554, 659], 'triangle', 0.1, 0.12, 0.4); break;
      case 'quest': seq([784, 988, 1175, 1568], 'triangle', 0.1, 0.09, 0.4); break;
      case 'levelup': seq([523, 659, 784, 1046, 1319], 'triangle', 0.11, 0.09, 0.5); noiseBurst(t + 0.36, 0.3, 0.05, 5200); break;
      case 'win': seq([523, 659, 784, 1046], 'triangle', 0.11, 0.11, 0.55); break;
      default: tone(660, t, 0.12, 'sine', 0.08);
    }
  } catch (_) { /* 音效失敗不影響遊戲 */ }
}
/* 程序沙漠旋律：D 五聲音階撥弦＋手鼓，16 步循環 */
const MUSIC_SCALE = [293.66, 349.23, 392, 440, 523.25, 587.33, 698.46, 783.99];
const MUSIC_MELODY = [4, -1, 3, 4, 5, -1, 4, 3, 2, -1, 3, 2, 1, -1, 2, -1,
                      4, -1, 3, 4, 6, -1, 5, 4, 3, 4, 2, -1, 1, 2, -1, -1];
const MUSIC_BASS = [146.83, 146.83, 174.61, 196];
function musicTick() {
  if (!audioCtx || S?.settings?.music === false) return;
  const t = audioCtx.currentTime + 0.05;
  const step = musicStep % 32;
  const note = MUSIC_MELODY[step];
  if (note >= 0) {
    tone(MUSIC_SCALE[note], t, 0.55, 'triangle', 0.16, musicGain);
    tone(MUSIC_SCALE[note] * 2, t, 0.25, 'sine', 0.035, musicGain);
  }
  if (step % 8 === 0) tone(MUSIC_BASS[(step / 8) | 0], t, 1.6, 'sine', 0.14, musicGain);
  if (step % 4 === 2) { // 手鼓
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(75, t + 0.14);
    g.gain.setValueAtTime(0.14, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    o.connect(g).connect(musicGain); o.start(t); o.stop(t + 0.2);
  }
  if (step % 2 === 1) { // 沙鈴
    const len = audioCtx.sampleRate * 0.05;
    const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = audioCtx.createBufferSource(); src.buffer = buf;
    const f = audioCtx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 6000;
    const g = audioCtx.createGain(); g.gain.value = 0.025;
    src.connect(f).connect(g).connect(musicGain); src.start(t);
  }
  musicStep++;
}
const MUSIC_CLOUD = 'https://raw.githubusercontent.com/wli504202-tech/gameplay-cloud-Download/main/ai-city%20music/';
const MUSIC_DAY = [1,2,3,4].map((i) => MUSIC_CLOUD + encodeURIComponent(`AI-city 主題曲(${i}).ogg`));
const MUSIC_NIGHT = [1,2,3,4].map((i) => MUSIC_CLOUD + encodeURIComponent(`AI-city 主題曲-夜晚(${i}).ogg`));
let musicMode = null, musicIdx = Math.floor(Math.random() * 4), musicFailures = 0;
let musicModeSince = 0;
function currentMusicMode() {
  // 白天主題曲播 10 分鐘、夜晚主題曲播 10 分鐘，輪替播放
  if (!musicMode) return 'day';
  if (Date.now() - musicModeSince >= 10 * 60 * 1000) return musicMode === 'day' ? 'night' : 'day';
  return musicMode;
}
function playCloudTrack() {
  if (S?.settings?.music === false) return;
  const list = musicMode === 'night' ? MUSIC_NIGHT : MUSIC_DAY;
  try {
    if (!bgmEl) {
      bgmEl = new Audio();
      bgmEl.preload = 'auto';
      bgmEl.onended = () => { musicIdx = (musicIdx + 1) % 4; playCloudTrack(); };
      bgmEl.onerror = () => {
        musicFailures++;
        if (musicFailures >= 4) { bgmEl = null; startProceduralMusic(); return; }
        musicIdx = (musicIdx + 1) % 4; playCloudTrack();
      };
    }
    bgmEl.src = list[musicIdx];
    bgmEl.volume = (S?.settings?.musicVol ?? 0.5) * 0.75;
    bgmEl.play().then(() => { musicFailures = 0; }).catch(() => { /* 等使用者互動後再播 */ });
  } catch (_) { startProceduralMusic(); }
}
function startMusic() {
  if (S?.settings?.music === false) return;
  ensureAudio();
  const mode = currentMusicMode();
  if (mode !== musicMode) { musicMode = mode; musicModeSince = Date.now(); musicIdx = Math.floor(Math.random() * 4); playCloudTrack(); return; }
  if (bgmEl && bgmEl.paused && bgmEl.src) bgmEl.play().catch(() => {});
  else if (!bgmEl && !musicTimer) playCloudTrack();
}
if (typeof document !== 'undefined') setInterval(() => { if (S && S.settings?.music !== false && currentMusicMode() !== musicMode) startMusic(); }, 20000);
function startProceduralMusic() {
  if (typeof document === 'undefined') return;
  if (musicTimer || S?.settings?.music === false) return;
  if (!ensureAudio()) return;
  musicTick();
  musicTimer = setInterval(musicTick, 340);
}
function applyAudioSettings() {
  ensureAudio();
  if (bgmEl) bgmEl.volume = (S?.settings?.musicVol ?? 0.5) * 0.75;
  if (S?.settings?.music === false) stopMusic(); else startMusic();
}
if (typeof document !== 'undefined') {
  document.addEventListener('pointerdown', (e) => {
    ensureAudio(); startMusic();
    const btn = e.target.closest('button');
    if (btn && !btn.disabled) sfx(btn.classList.contains('build-item') ? 'select' : 'click');
  });
}


/* Q 版手繪精靈圖（生成素材去背切片） */
const SPRITES = {};
for (const n of (typeof Image === 'undefined' ? [] : ['house','apartment','villa','shop','mall','office','bank','hotel','factory','warehouse','school','hospital','police','fire','techlab','space','solar','wind','coal','water','station','port','airport','plaza','park','decor-cactus','decor-palm','decor-mesa','decor-oasis','decor-pavilion','decor-rock','decor-lantern','char-girl','char-boy','char-elder','char-merchant','char-farmer','char-kid','char-guard','char-cart'])) {
  const img = new Image();
  img.src = 'assets/sprites/' + n + '.png';
  SPRITES[n] = img;
}
function drawSprite(name, sx, baseY, targetW, night) {
  const img = SPRITES[name];
  if (!img || !img.complete || !img.naturalWidth) return false;
  const w = targetW, h = w * img.naturalHeight / img.naturalWidth;
  ctx.fillStyle = 'rgba(120,70,35,.3)';
  ctx.beginPath(); ctx.ellipse(sx + 5 * cam.zoom, baseY - 2 * cam.zoom, w * 0.36, w * 0.11, 0, 0, Math.PI * 2); ctx.fill();
  let src = img;
  if (night) {
    if (!img._night) {
      const off = document.createElement('canvas');
      off.width = img.naturalWidth; off.height = img.naturalHeight;
      const octx = off.getContext('2d');
      octx.filter = 'brightness(0.74) saturate(0.92) hue-rotate(-8deg)';
      octx.drawImage(img, 0, 0);
      img._night = off;
    }
    src = img._night;
  }
  ctx.drawImage(src, sx - w / 2, baseY - h, w, h);
  if (night) {
    const glow = ctx.createRadialGradient(sx, baseY - h * 0.42, 2, sx, baseY - h * 0.42, w * 0.55);
    glow.addColorStop(0, 'rgba(255,205,110,.34)'); glow.addColorStop(1, 'rgba(255,205,110,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(sx, baseY - h * 0.42, w * 0.55, 0, Math.PI * 2); ctx.fill();
  }
  return true;
}

const INK = '#4a3550';
function outline(w = 2.2) { ctx.strokeStyle = INK; ctx.lineWidth = Math.max(1.2, w * cam.zoom); ctx.stroke(); }
function softShadow(sx, sy, rx) {
  ctx.fillStyle = 'rgba(120,70,35,.28)';
  ctx.beginPath(); ctx.ellipse(sx + 6 * cam.zoom, sy + 5 * cam.zoom, rx, rx * 0.34, 0, 0, Math.PI * 2); ctx.fill();
}
function adobeBody(sx, sy, w, bh, color, night) {
  const z = cam.zoom, x0 = sx - w / 2, y0 = sy - bh, r = Math.min(16 * z, w * 0.32);
  const g = ctx.createLinearGradient(x0, y0, x0 + w, sy);
  g.addColorStop(0, shade(color, night ? 0.72 : 1.1));
  g.addColorStop(0.55, shade(color, night ? 0.6 : 1));
  g.addColorStop(1, shade(color, night ? 0.46 : 0.82));
  ctx.beginPath();
  ctx.moveTo(x0, sy);
  ctx.lineTo(x0, y0 + r); ctx.quadraticCurveTo(x0, y0, x0 + r, y0);
  ctx.lineTo(x0 + w - r, y0); ctx.quadraticCurveTo(x0 + w, y0, x0 + w, y0 + r);
  ctx.lineTo(x0 + w, sy);
  ctx.quadraticCurveTo(sx, sy + 9 * z, x0, sy);
  ctx.closePath();
  ctx.fillStyle = g; ctx.fill(); outline();
  // 土坯磚紋
  ctx.strokeStyle = 'rgba(120,70,40,.18)'; ctx.lineWidth = Math.max(1, 1.4 * z);
  for (let i = 1; i <= 3; i++) {
    const yy = y0 + (bh * i) / 4;
    ctx.beginPath(); ctx.moveTo(x0 + 5 * z, yy); ctx.quadraticCurveTo(sx, yy + 4 * z, x0 + w - 5 * z, yy); ctx.stroke();
  }
}
function domeRoof(sx, topY, w, color, night, tall = 1) {
  const z = cam.zoom, dh = w * 0.42 * tall;
  const g = ctx.createLinearGradient(sx - w / 2, topY - dh, sx + w / 2, topY);
  g.addColorStop(0, shade(color, night ? 0.78 : 1.14));
  g.addColorStop(1, shade(color, night ? 0.55 : 0.86));
  ctx.beginPath();
  ctx.moveTo(sx - w / 2 - 3 * z, topY + 2 * z);
  ctx.quadraticCurveTo(sx - w / 2, topY - dh, sx, topY - dh);
  ctx.quadraticCurveTo(sx + w / 2, topY - dh, sx + w / 2 + 3 * z, topY + 2 * z);
  ctx.quadraticCurveTo(sx, topY + 9 * z, sx - w / 2 - 3 * z, topY + 2 * z);
  ctx.closePath();
  ctx.fillStyle = g; ctx.fill(); outline();
  // 屋頂小球
  ctx.fillStyle = '#f2b544';
  ctx.beginPath(); ctx.arc(sx, topY - dh - 3 * z, 4.5 * z, 0, Math.PI * 2); ctx.fill(); outline(1.6);
  return topY - dh;
}
function coneRoof(sx, topY, w, color, night) {
  const z = cam.zoom, dh = w * 0.62;
  ctx.beginPath();
  ctx.moveTo(sx - w / 2 - 5 * z, topY + 3 * z);
  ctx.quadraticCurveTo(sx - w * 0.18, topY - dh * 0.7, sx, topY - dh);
  ctx.quadraticCurveTo(sx + w * 0.18, topY - dh * 0.7, sx + w / 2 + 5 * z, topY + 3 * z);
  ctx.quadraticCurveTo(sx, topY + 10 * z, sx - w / 2 - 5 * z, topY + 3 * z);
  ctx.closePath();
  const g = ctx.createLinearGradient(sx - w / 2, topY - dh, sx + w / 2, topY);
  g.addColorStop(0, shade(color, night ? 0.75 : 1.12));
  g.addColorStop(1, shade(color, night ? 0.52 : 0.84));
  ctx.fillStyle = g; ctx.fill(); outline();
  ctx.strokeStyle = 'rgba(90,50,30,.35)'; ctx.lineWidth = Math.max(1, 1.5 * z);
  for (const f of [-0.3, 0, 0.3]) {
    ctx.beginPath(); ctx.moveTo(sx, topY - dh + 4 * z);
    ctx.quadraticCurveTo(sx + w * f * 0.7, topY - dh * 0.45, sx + w * f, topY + 4 * z); ctx.stroke();
  }
  return topY - dh;
}
function roundWindow(sx, sy, r, night, litSeed) {
  const z = cam.zoom;
  ctx.fillStyle = night ? (litSeed > 0.3 ? '#ffd98a' : '#5a4a78') : '#bfe6dd';
  ctx.beginPath(); ctx.arc(sx, sy, r * z, 0, Math.PI * 2); ctx.fill(); outline(1.8);
  ctx.strokeStyle = 'rgba(74,53,80,.55)'; ctx.lineWidth = Math.max(1, 1.3 * z);
  ctx.beginPath(); ctx.moveTo(sx - r * z, sy); ctx.lineTo(sx + r * z, sy);
  ctx.moveTo(sx, sy - r * z); ctx.lineTo(sx, sy + r * z); ctx.stroke();
  if (night && litSeed > 0.3) {
    const glow = ctx.createRadialGradient(sx, sy, 1, sx, sy, r * 3.4 * z);
    glow.addColorStop(0, 'rgba(255,205,110,.5)'); glow.addColorStop(1, 'rgba(255,205,110,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(sx, sy, r * 3.4 * z, 0, Math.PI * 2); ctx.fill();
  }
}
function archDoor(sx, sy, w, h, color) {
  const z = cam.zoom;
  ctx.beginPath();
  ctx.moveTo(sx - w / 2, sy);
  ctx.lineTo(sx - w / 2, sy - h + w / 2);
  ctx.quadraticCurveTo(sx, sy - h - w * 0.22, sx + w / 2, sy - h + w / 2);
  ctx.lineTo(sx + w / 2, sy);
  ctx.closePath();
  ctx.fillStyle = color; ctx.fill(); outline(1.9);
  ctx.fillStyle = '#f2b544';
  ctx.beginPath(); ctx.arc(sx + w * 0.28, sy - h * 0.42, 2.2 * z, 0, Math.PI * 2); ctx.fill();
}
function awning(sx, sy, w, c1, c2) {
  const z = cam.zoom, n = 6, sw = w / n;
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = i % 2 ? c1 : c2;
    ctx.beginPath();
    ctx.moveTo(sx - w / 2 + i * sw, sy);
    ctx.lineTo(sx - w / 2 + (i + 1) * sw, sy);
    ctx.lineTo(sx - w / 2 + (i + 1) * sw - 3 * z, sy + 11 * z);
    ctx.quadraticCurveTo(sx - w / 2 + (i + 0.5) * sw - 3 * z, sy + 15 * z, sx - w / 2 + i * sw - 3 * z, sy + 11 * z);
    ctx.closePath(); ctx.fill();
  }
  ctx.strokeStyle = INK; ctx.lineWidth = Math.max(1, 1.6 * z);
  ctx.beginPath(); ctx.moveTo(sx - w / 2, sy); ctx.lineTo(sx + w / 2, sy); ctx.stroke();
}
function cactus(sx, sy, s, night) {
  const z = cam.zoom * s;
  ctx.fillStyle = night ? '#3d7a52' : '#5da86b';
  ctx.strokeStyle = INK; ctx.lineWidth = Math.max(1, 1.7 * z);
  const limb = (x, y, w, h) => {
    ctx.beginPath();
    ctx.moveTo(x - w / 2, y); ctx.lineTo(x - w / 2, y - h + w / 2);
    ctx.quadraticCurveTo(x, y - h - w * 0.3, x + w / 2, y - h + w / 2);
    ctx.lineTo(x + w / 2, y); ctx.closePath(); ctx.fill(); ctx.stroke();
  };
  limb(sx, sy, 11 * z, 34 * z);
  limb(sx - 11 * z, sy - 12 * z, 8 * z, 17 * z);
  limb(sx + 11 * z, sy - 17 * z, 8 * z, 20 * z);
  ctx.fillStyle = '#e89bb4';
  ctx.beginPath(); ctx.arc(sx, sy - 36 * z, 4 * z, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
}
function palmTree(sx, sy, s, night) {
  const z = cam.zoom * s;
  ctx.strokeStyle = '#8a5f3d'; ctx.lineWidth = 5 * z; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(sx, sy); ctx.quadraticCurveTo(sx + 5 * z, sy - 24 * z, sx + 11 * z, sy - 40 * z); ctx.stroke();
  ctx.strokeStyle = night ? '#3d7a52' : '#57a05e'; ctx.lineWidth = 4 * z;
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI * 0.92 + i * 0.36;
    ctx.beginPath(); ctx.moveTo(sx + 11 * z, sy - 40 * z);
    ctx.quadraticCurveTo(sx + 11 * z + Math.cos(a) * 17 * z, sy - 40 * z + Math.sin(a) * 13 * z - 6 * z,
      sx + 11 * z + Math.cos(a) * 27 * z, sy - 40 * z + Math.sin(a) * 20 * z + 7 * z);
    ctx.stroke();
  }
  ctx.lineCap = 'butt';
}
function drawBuilding(x, y, cell, night) {
  const { sx, sy } = iso(x, y);
  const z = cam.zoom, lv = cell.level || 1;
  if (cell.type === 'road') {
    diamond(sx, sy, TILE_W * z, TILE_H * z);
    const g = ctx.createLinearGradient(sx, sy - 16 * z, sx, sy + 16 * z);
    g.addColorStop(0, night ? '#9a7a5e' : '#ecd3a4'); g.addColorStop(1, night ? '#82644c' : '#dec08e');
    ctx.fillStyle = g; ctx.fill();
    ctx.fillStyle = night ? 'rgba(255,230,190,.3)' : 'rgba(165,115,70,.38)';
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath(); ctx.ellipse(sx + i * 19 * z, sy + (i % 2) * 3 * z, 8.5 * z, 3.8 * z, 0, 0, Math.PI * 2); ctx.fill();
    }
    if ((x + y) % 4 === 0) drawSprite('decor-lantern', sx + 24 * z, sy + 12 * z, 34 * z, night);
    if (weather.kind === '暴雨') {
      ctx.fillStyle = 'rgba(120,210,220,.55)';
      ctx.beginPath(); ctx.ellipse(sx, sy + 3 * z, 17 * z, 6 * z, 0, 0, Math.PI * 2); ctx.fill();
    }
    return;
  }
  const widths = { house: 96, apartment: 88, villa: 118, shop: 102, mall: 122, office: 92, bank: 112, hotel: 112,
    factory: 116, warehouse: 112, school: 108, hospital: 112, police: 108, fire: 108, techlab: 110, space: 118,
    solar: 112, wind: 96, coal: 104, water: 84, station: 118, port: 118, airport: 122, plaza: 116, park: 112 };
  const w = (widths[cell.type] || 104) * z * (1 + (lv - 1) * 0.1);
  if (!drawSprite(cell.type, sx, sy + 16 * z, w, night)) {
    ctx.font = `${34 * z}px sans-serif`; ctx.textAlign = 'center';
    ctx.fillText(CATALOG[cell.type].ico, sx, sy);
  }
  if (lv > 1) {
    ctx.fillStyle = '#f2b544'; ctx.font = `bold ${14 * z}px sans-serif`; ctx.textAlign = 'center';
    ctx.fillText('★'.repeat(lv - 1), sx, sy - w * 0.92);
  }
}
function draw() {
  if (!S || $('gameView').hidden) return;
  const c = city();
  const hour = c.hour + (tickCount % 10) / 10;
  const night = hour < 6 || hour >= 19;
  const dusk = (hour >= 17 && hour < 19) || (hour >= 6 && hour < 8);
  const grad = ctx.createLinearGradient(0, 0, 0, innerHeight);
  if (c.theme === 'space') { grad.addColorStop(0, '#2e2148'); grad.addColorStop(1, '#5b4378'); }
  else if (night) { grad.addColorStop(0, '#3d2c5a'); grad.addColorStop(0.6, '#6a4a72'); grad.addColorStop(1, '#a86a72'); }
  else if (dusk) { grad.addColorStop(0, '#f7c98a'); grad.addColorStop(0.55, '#f3d9ae'); grad.addColorStop(1, '#eed3a4'); }
  else { grad.addColorStop(0, '#fdf0d0'); grad.addColorStop(0.55, '#f7e3bb'); grad.addColorStop(1, '#f0d5a4'); }
  ctx.fillStyle = grad; ctx.fillRect(0, 0, innerWidth, innerHeight);
  // 遠方峽谷台地剪影
  const mesa = (mx, my, mw, mh, color) => {
    ctx.fillStyle = color; ctx.beginPath();
    ctx.moveTo(mx, my); ctx.lineTo(mx + mw * 0.12, my - mh); ctx.lineTo(mx + mw * 0.82, my - mh);
    ctx.lineTo(mx + mw, my); ctx.closePath(); ctx.fill();
  };
  const horizon = innerHeight * 0.34;
  mesa(-60, horizon + 90, 430, 130, night ? 'rgba(90,60,90,.55)' : 'rgba(217,141,95,.5)');
  mesa(innerWidth - 430, horizon + 70, 520, 160, night ? 'rgba(80,52,84,.5)' : 'rgba(201,122,82,.45)');
  mesa(innerWidth * 0.36, horizon + 40, 360, 90, night ? 'rgba(100,68,96,.4)' : 'rgba(232,168,120,.4)');
  if (c.theme === 'space' || night) {
    ctx.fillStyle = 'rgba(255,243,214,.9)';
    for (let i = 0; i < 90; i++) { const sx = (i * 173) % innerWidth, sy = (i * 97) % (innerHeight * 0.5); ctx.fillRect(sx, sy, 2, 2); }
    ctx.beginPath(); ctx.arc(innerWidth - 110, 110, 28, 0, Math.PI * 2); ctx.fillStyle = '#fdf0d0'; ctx.fill();
    ctx.beginPath(); ctx.arc(innerWidth - 122, 102, 24, 0, Math.PI * 2); ctx.fillStyle = night ? '#4a3566' : '#5b4378'; ctx.fill();
  } else {
    ctx.beginPath(); ctx.arc(innerWidth - 110, 110, 36, 0, Math.PI * 2); ctx.fillStyle = '#ffdf8a'; ctx.fill();
    ctx.beginPath(); ctx.arc(innerWidth - 110, 110, 52, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,223,138,.35)'; ctx.fill();
  }
  // 地面
  for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) {
    const { sx, sy } = iso(x, y);
    if (sx < -90 || sx > innerWidth + 90 || sy < -90 || sy > innerHeight + 90) continue;
    const locked = !inPlayable(x, y);
    const hv = hash2(x, y);
    diamond(sx, sy, TILE_W * cam.zoom, TILE_H * cam.zoom);
    const gg = ctx.createLinearGradient(sx, sy - TILE_H * cam.zoom / 2, sx, sy + TILE_H * cam.zoom / 2);
    if (locked) { gg.addColorStop(0, night ? '#8a6658' : '#e8b98a'); gg.addColorStop(1, night ? '#75544a' : '#dda878'); }
    else if (c.theme === 'space') { gg.addColorStop(0, hv > .5 ? '#8a76a8' : '#7c689c'); gg.addColorStop(1, '#6a568c'); }
    else if (c.theme === 'port' && (x < 3 || y > GRID - 4)) { gg.addColorStop(0, '#8ad8d8'); gg.addColorStop(1, '#5ab8c9'); }
    else { gg.addColorStop(0, night ? (hv > .5 ? '#b08868' : '#a67c5e') : (hv > .5 ? '#f7e0b4' : '#f2d6a4')); gg.addColorStop(1, night ? '#94704f' : '#e8c491'); }
    ctx.fillStyle = gg; ctx.fill();
    ctx.strokeStyle = locked ? 'rgba(120,70,40,.28)' : 'rgba(180,130,80,.1)'; ctx.lineWidth = 1; ctx.stroke();
    if (!locked && c.theme !== 'space') {
      // 沙粒質感
      ctx.fillStyle = night ? 'rgba(255,225,190,.16)' : 'rgba(190,140,85,.28)';
      for (let i = 0; i < 4; i++) {
        const px = sx + (hash2(x * 7 + i, y * 3) - 0.5) * 46 * cam.zoom;
        const py = sy + (hash2(x * 3, y * 7 + i) - 0.5) * 20 * cam.zoom;
        ctx.beginPath(); ctx.ellipse(px, py, 2.6 * cam.zoom, 1.2 * cam.zoom, 0, 0, Math.PI * 2); ctx.fill();
      }
      // 沙地裂紋與小石
      if (hv > 0.55) {
        ctx.strokeStyle = night ? 'rgba(90,60,45,.5)' : 'rgba(175,125,75,.5)'; ctx.lineWidth = Math.max(1, 1.3 * cam.zoom);
        const cx0 = sx + (hv - 0.7) * 40 * cam.zoom, cy0 = sy + (hash2(y, x) - 0.5) * 12 * cam.zoom;
        ctx.beginPath(); ctx.moveTo(cx0 - 9 * cam.zoom, cy0);
        ctx.lineTo(cx0 - 2 * cam.zoom, cy0 + 3 * cam.zoom); ctx.lineTo(cx0 + 5 * cam.zoom, cy0 - 2 * cam.zoom);
        ctx.lineTo(cx0 + 11 * cam.zoom, cy0 + 2 * cam.zoom); ctx.stroke();
      }
      if (!c.grid[y][x] && hv > 0.93) drawSprite('decor-oasis', sx, sy + 14 * cam.zoom, 104 * cam.zoom, night);
      else if (!c.grid[y][x] && hv > 0.88) drawSprite('decor-cactus', sx, sy + 12 * cam.zoom, 74 * cam.zoom, night);
      else if (!c.grid[y][x] && hv > 0.83) drawSprite('decor-palm', sx, sy + 12 * cam.zoom, 80 * cam.zoom, night);
      else if (!c.grid[y][x] && hv > 0.79) drawSprite('decor-rock', sx, sy + 12 * cam.zoom, 82 * cam.zoom, night);
      else if (!c.grid[y][x] && hv < 0.014) drawSprite('decor-pavilion', sx, sy + 14 * cam.zoom, 96 * cam.zoom, night);
    }
    if (locked && hv > 0.94 && c.theme !== 'space') drawSprite('decor-mesa', sx, sy + 16 * cam.zoom, 118 * cam.zoom, night);
    if (weather.kind === '暴雨' && !locked && hv > 0.72) {
      ctx.fillStyle = 'rgba(120,210,220,.55)';
      ctx.beginPath(); ctx.ellipse(sx, sy + 2 * cam.zoom, 18 * cam.zoom, 6.5 * cam.zoom, 0, 0, Math.PI * 2); ctx.fill();
    }
    if (hover && hover.x === x && hover.y === y) {
      diamond(sx, sy, TILE_W * cam.zoom, TILE_H * cam.zoom);
      ctx.fillStyle = selectedTool ? 'rgba(255,201,60,.45)' : 'rgba(255,255,255,.3)'; ctx.fill();
    }
    if (selectedCell && selectedCell.x === x && selectedCell.y === y) {
      diamond(sx, sy, TILE_W * cam.zoom, TILE_H * cam.zoom);
      ctx.strokeStyle = '#ffc93c'; ctx.lineWidth = 3; ctx.stroke();
    }
  }
  // 建築（依 x+y 排序確保遮擋正確）
  const cells = [];
  for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) if (c.grid[y][x]) cells.push([x + y, x, y]);
  cells.sort((a, b) => a[0] - b[0]);
  for (const [, x, y] of cells) drawBuilding(x, y, c.grid[y][x], night);
  updateAgents(night);
  drawParticles();
  // 雲
  if (S.settings.effects) {
    ctx.fillStyle = night ? 'rgba(255,220,200,.14)' : 'rgba(255,250,240,.65)';
    for (const cl of clouds) {
      cl.x += cl.v; if (cl.x > innerWidth + 160) cl.x = -160;
      ctx.beginPath();
      ctx.ellipse(cl.x, cl.y, 46 * cl.s, 15 * cl.s, 0, 0, Math.PI * 2);
      ctx.ellipse(cl.x + 32 * cl.s, cl.y + 5 * cl.s, 34 * cl.s, 12 * cl.s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    if (weather.kind === '暴雨') {
      ctx.strokeStyle = 'rgba(170,210,255,.65)'; ctx.lineWidth = 1.4;
      for (const d of rainDrops) {
        d.y += 13; d.x -= 3;
        if (d.y > innerHeight) { d.y = -10; d.x = Math.random() * innerWidth; }
        ctx.beginPath(); ctx.moveTo(d.x, d.y); ctx.lineTo(d.x - 4, d.y + 13); ctx.stroke();
      }
    }
    if (weather.kind === '熱浪') { ctx.fillStyle = 'rgba(255,140,60,.13)'; ctx.fillRect(0, 0, innerWidth, innerHeight); }
  }
  if (!draw._mm || Date.now() - draw._mm > 600) { draw._mm = Date.now(); drawMinimap(); }
}
function updateAgents(night) {
  const c = city();
  const roads = [];
  for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) if (c.grid[y][x]?.type === 'road') roads.push({ x, y });
  const want = clamp(Math.round(c.pop / 70), 0, 26);
  while (agents.length < want && roads.length) {
    const r = roads[Math.floor(Math.random() * roads.length)];
    agents.push({ x: r.x, y: r.y, tx: r.x, ty: r.y, kind: ['char-girl','char-boy','char-elder','char-merchant','char-farmer','char-kid','char-guard'][Math.floor(Math.random() * 7)], car: Math.random() < 0.3, phase: Math.random() * 6 });
  }
  agents = agents.slice(0, Math.max(want, 0));
  for (const a of agents) {
    if (Math.abs(a.x - a.tx) < 0.05 && Math.abs(a.y - a.ty) < 0.05 && roads.length) {
      const near = roads.filter((r) => Math.abs(r.x - a.x) + Math.abs(r.y - a.y) === 1);
      const next = near.length ? near[Math.floor(Math.random() * near.length)] : roads[Math.floor(Math.random() * roads.length)];
      a.tx = next.x; a.ty = next.y;
    }
    a.x += (a.tx - a.x) * 0.06; a.y += (a.ty - a.y) * 0.06;
    const { sx, sy } = iso(a.x, a.y);
    const bob = Math.abs(Math.sin(Date.now() / 180 + a.phase)) * 3 * cam.zoom;
    const flip = (a.tx - a.ty) < (a.x - a.y) ? -1 : 1;
    ctx.save();
    ctx.translate(sx, sy + 8 * cam.zoom - bob);
    ctx.scale(flip, 1);
    ctx.translate(-sx, -(sy + 8 * cam.zoom - bob));
    drawSprite(a.car ? 'char-cart' : a.kind, sx, sy + 8 * cam.zoom - bob, (a.car ? 58 : 34) * cam.zoom, night);
    ctx.restore();
  }
}
function drawMinimap() {
  const mm = $('minimap'), mctx = mm.getContext('2d');
  const c = city(), cell = mm.width / GRID;
  mctx.fillStyle = '#e8c491'; mctx.fillRect(0, 0, mm.width, mm.height);
  const colors = { road: '#d9b47e', house: '#e07a4a', apartment: '#b5658a', shop: '#5da8a0', mall: '#e89bb4', office: '#7a8ab0', factory: '#a86a4e', park: '#5da86b', solar: '#4a86c9', water: '#5ab8c9' };
  for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) {
    const b = c.grid[y][x]; if (!b) continue;
    mctx.fillStyle = colors[b.type] || '#c5b8f2';
    mctx.fillRect(x * cell, y * cell, cell - 0.5, cell - 0.5);
  }
  mctx.strokeStyle = '#ffc93c'; mctx.lineWidth = 2;
  mctx.strokeRect(mm.width / 2 - 26, mm.height / 2 - 26, 52, 52);
}

/* ---------------- UI ---------------- */
let toastTimer = null;
function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 3400);
}
function showModal(title, bodyHtml, actions) {
  $('modalTitle').textContent = title;
  $('modalBody').innerHTML = bodyHtml;
  const box = $('modalActions'); box.innerHTML = '';
  for (const a of actions) {
    const btn = document.createElement('button');
    btn.className = 'btn' + (a.primary ? ' primary' : '');
    btn.textContent = a.label;
    btn.onclick = () => { $('modal').hidden = true; a.fn && a.fn(); };
    box.appendChild(btn);
  }
  $('modal').hidden = false;
}
function updateGuide() {
  const banner = $('guideBanner');
  if (!S || S.settings.guideDone || $('gameView').hidden) { banner.hidden = true; return; }
  const c = city();
  let step = null;
  if ((stats.counts.house || 0) < 6) step = ['新手引導 1/4', '在左下角選「住宅小屋」，點空地蓋房子，人口才會住進來。'];
  else if ((stats.counts.shop || 0) < 3) step = ['新手引導 2/4', '蓋幾間「商店」滿足購物需求，也能增加稅收與就業。'];
  else if (!stats.powerOk || !stats.waterOk) step = ['新手引導 3/4', '電力或供水不足了，到「能源」類增建電廠與供水站。'];
  else if (c.stage === 0) step = ['新手引導 4/4', '打開右側「任務」完成第一階段目標，解鎖更多建築與土地。'];
  if (!step) { banner.hidden = true; return; }
  banner.innerHTML = `<b>${step[0]}</b><span>${step[1]}</span><button id="guideQuest">看任務</button><button id="guideClose">知道了</button>`;
  banner.hidden = false;
  $('guideQuest').onclick = () => openPanel('quests');
  $('guideClose').onclick = () => { S.settings.guideDone = true; banner.hidden = true; persist('auto'); };
}
function mayorTag(tag) {
  const c = city();
  c.mayorTags = c.mayorTags || [];
  if (!c.mayorTags.includes(tag)) c.mayorTags.push(tag);
}
function refreshTopBar() {
  if (!S || !stats) return;
  const c = city();
  $('cityNameLabel').textContent = WORLDS.find((w) => w.id === S.currentWorld).name + ' · Lv.' + cityLevel();
  $('dateLabel').textContent = `第 ${c.year} 年 · ${c.month} 月 ${c.day} 日 ${String(c.hour).padStart(2, '0')}:00`;
  $('weatherLabel').textContent = weather.kind + (c.hour >= 19 || c.hour < 6 ? ' · 夜晚' : ' · 白天');
  const core = [
    ['💰 資金', '$' + fmt(c.money), c.money < 0],
    ['👥 人口', fmt(c.pop) + ' / ' + fmt(stats.popCap), stats.popCap <= c.pop],
    ['😊 幸福', Math.round(stats.happy) + '%', stats.happy < 45],
    ['📈 月淨收', (stats.monthlyNet >= 0 ? '+' : '') + '$' + fmt(stats.monthlyNet), stats.monthlyNet < 0],
  ];
  const mini = [
    ['⚡ 電力', `${fmt(stats.powerUse)}/${fmt(stats.powerProd)}`, !stats.powerOk, stats.powerProd && stats.powerUse / stats.powerProd > 0.85],
    ['💧 供水', `${fmt(stats.waterUse)}/${fmt(stats.waterProd)}`, !stats.waterOk, stats.waterProd && stats.waterUse / stats.waterProd > 0.85],
    ['💼 就業', fmt(stats.employed) + '/' + fmt(stats.workforce), stats.unemployment > 0.4, stats.unemployment > 0.25],
    ['🚗 交通', Math.round(stats.traffic * 100) + '%', stats.traffic > 0.65, stats.traffic > 0.45],
    ['🌫️ 污染', Math.round(stats.pollutionLevel) + '', stats.pollutionLevel > 50, stats.pollutionLevel > 30],
    ['⭐ 評價', stats.rating + ' 星', false, false],
  ];
  $('resourceBar').innerHTML =
    core.map(([l, v, warn]) => `<span class="res core${warn ? ' warn' : ''}"><span class="lbl">${l}</span><b>${v}</b></span>`).join('') +
    mini.map(([l, v, warn, mid]) => `<span class="res mini${warn ? ' warn' : mid ? ' mid' : ''}" title="${l}"><span class="dot"></span>${l.split(' ')[0]} <b>${v}</b></span>`).join('');
  updateGuide();
}
function refreshAll() { computeStats(); refreshTopBar(); renderBuildItems(); if (activePanel) renderPanel(activePanel); }

let currentCat = '住宅';
function renderBuildBar() {
  $('buildCats').innerHTML = CATS.map((cat) => `<button data-cat="${cat}" class="${cat === currentCat ? 'active' : ''}">${cat}</button>`).join('');
  for (const btn of document.querySelectorAll('[data-cat]')) btn.onclick = () => { currentCat = btn.dataset.cat; renderBuildBar(); };
  renderBuildItems();
}
function buildCost(def) { return Math.round(def.cost * (city().techs.includes('build') ? 0.8 : 1)); }
function renderBuildItems() {
  if (!S) return;
  const box = $('buildItems');
  if (currentCat === '工具') {
    box.innerHTML = `
      <button class="build-item ${selectedTool === 'bulldoze' ? 'selected' : ''}" data-tool="bulldoze"><div class="ico"><img src="assets/sprites/decor-rock.png" alt=""></div><b>拆除</b><span>退還 30%</span><small>點建築拆除</small></button>
      <button class="build-item" data-tool="inspect"><div class="ico"><img src="assets/sprites/ui-advisor.png" alt=""></div><b>查看</b><span>免費</span><small>點建築看資訊</small></button>
      <button class="build-item" data-tool="center"><div class="ico"><img src="assets/sprites/ui-city.png" alt=""></div><b>回到市中心</b><span>免費</span><small>重置視角</small></button>`;
  } else {
    box.innerHTML = Object.entries(CATALOG).filter(([, d]) => d.cat === currentCat).map(([type, def]) => {
      const isUnlocked = unlocked(def);
      const lockText = def.unlock?.pop ? `人口 ${def.unlock.pop} 解鎖` : def.unlock?.level ? `城市 Lv.${def.unlock.level} 解鎖` : '';
      return `<button class="build-item ${selectedTool === type ? 'selected' : ''} ${isUnlocked ? '' : 'locked'}" data-build="${type}" title="${esc(def.desc)}">
        <div class="ico"><img src="assets/sprites/${type === 'road' ? 'decor-lantern' : type}.png" alt=""></div><b>${def.name}</b><span>$${fmt(buildCost(def))}</span>
        <small>${isUnlocked ? `維護 $${def.upkeep}/月` : '🔒 ' + lockText}</small></button>`;
    }).join('');
  }
  for (const btn of box.querySelectorAll('[data-build]')) btn.onclick = () => {
    const def = CATALOG[btn.dataset.build];
    if (!unlocked(def)) { toast(`尚未解鎖：${def.name}（${def.unlock?.pop ? '人口達到 ' + def.unlock.pop : '城市等級達到 ' + def.unlock?.level}）`); return; }
    selectedTool = selectedTool === btn.dataset.build ? null : btn.dataset.build;
    $('toolHint').textContent = selectedTool ? `建造 ${def.name}：點地圖空地放置，右鍵或 Esc 取消。${def.desc}` : '拖曳移動地圖 · 滾輪縮放 · 點建築查看資訊';
    renderBuildItems();
  };
  for (const btn of box.querySelectorAll('[data-tool]')) btn.onclick = () => {
    if (btn.dataset.tool === 'center') { centerCamera(); return; }
    selectedTool = btn.dataset.tool === 'inspect' ? null : 'bulldoze';
    $('toolHint').textContent = selectedTool === 'bulldoze' ? '拆除模式：點建築拆除並退還 30% 建造成本。' : '拖曳移動地圖 · 滾輪縮放 · 點建築查看資訊';
    renderBuildItems();
  };
}
function placeAt(x, y) {
  const c = city();
  if (x < 0 || y < 0 || x >= GRID || y >= GRID) return;
  if (!inPlayable(x, y)) { toast('這塊地尚未開發：完成階段任務擴張城市範圍後解鎖。'); return; }
  const existing = c.grid[y][x];
  if (selectedTool === 'bulldoze') {
    if (!existing) return;
    const refund = Math.round(CATALOG[existing.type].cost * 0.3);
    c.grid[y][x] = null; c.money += refund; selectedCell = null;
    sfx('demolish'); toast(`已拆除${CATALOG[existing.type].name}，退還 $${fmt(refund)}`);
    computeStats(); refreshAll(); renderInfoPanel(); return;
  }
  if (selectedTool && CATALOG[selectedTool]) {
    if (existing) { sfx('error'); toast('這格已經有建築了，先拆除或選空地。'); return; }
    const def = CATALOG[selectedTool], cost = buildCost(def);
    if (c.money < cost) { toast(`資金不足：${def.name} 需要 $${fmt(cost)}`); return; }
    c.money -= cost;
    c.grid[y][x] = { type: selectedTool, level: 1 };
    c.built++; spawnParticles(x, y); sfx('build');
    if (selectedTool !== 'road') toast(`${def.name} 建造完成！`);
    computeStats(); refreshAll(); checkAchievements();
    return;
  }
  selectedCell = existing ? { x, y } : null;
  renderInfoPanel();
}
function renderInfoPanel() {
  const panel = $('infoPanel');
  if (!selectedCell) { panel.hidden = true; return; }
  const c = city(), cell = c.grid[selectedCell.y]?.[selectedCell.x];
  if (!cell) { panel.hidden = true; selectedCell = null; return; }
  const def = CATALOG[cell.type], lv = cell.level || 1;
  const upCost = Math.round(def.cost * 0.8 * lv);
  const rows = [
    ['類型', def.cat], ['等級', 'Lv.' + lv + (lv > 1 ? ' ' + '★'.repeat(lv - 1) : '')],
    ['維護費', '$' + fmt(def.upkeep * (1 + (lv - 1) * 0.5)) + ' / 月'],
    def.pop ? ['住宅容量', fmt(def.pop * (1 + (lv - 1) * 0.7)) + ' 人'] : null,
    def.jobs ? ['工作名額', fmt(def.jobs * (1 + (lv - 1) * 0.7))] : null,
    def.tax ? ['每月稅收', '$' + fmt(def.tax * (1 + (lv - 1) * 0.7))] : null,
    def.power ? ['電力', (def.power > 0 ? '產出 ' : '消耗 ') + fmt(Math.abs(def.power) * (1 + (lv - 1) * 0.7))] : null,
    def.water ? ['供水', (def.water > 0 ? '產出 ' : '消耗 ') + fmt(Math.abs(def.water) * (1 + (lv - 1) * 0.7))] : null,
    def.happy ? ['幸福度影響', '+' + def.happy] : null,
    def.pollution ? ['污染', (def.pollution > 0 ? '+' : '') + def.pollution] : null,
    def.research ? ['研究產出', def.research + ' / 月'] : null,
  ].filter(Boolean);
  panel.innerHTML = `<h2>${def.ico} ${def.name}</h2><div class="muted">${esc(def.desc)}</div>
    <div style="margin-top:10px">${rows.map(([k, v]) => `<div class="kv"><span class="muted">${k}</span><b>${v}</b></div>`).join('')}</div>
    <div class="actions">
      ${cell.type !== 'road' && lv < 3 ? `<button class="btn primary" id="upgradeBtn">升級 $${fmt(upCost)}</button>` : ''}
      <button class="btn" id="demolishBtn">拆除</button>
      <button class="btn" id="infoCloseBtn">關閉</button>
    </div>`;
  panel.hidden = false;
  $('infoCloseBtn').onclick = () => { selectedCell = null; renderInfoPanel(); };
  $('demolishBtn').onclick = () => { const keep = selectedTool; selectedTool = 'bulldoze'; placeAt(selectedCell.x, selectedCell.y); selectedTool = keep; renderBuildItems(); };
  const up = $('upgradeBtn');
  if (up) up.onclick = () => {
    if (c.money < upCost) { toast('資金不足，無法升級'); return; }
    c.money -= upCost; cell.level = lv + 1;
    spawnParticles(selectedCell.x, selectedCell.y, '#54d8ff', 30); sfx('levelup');
    toast(`${def.name} 升級到 Lv.${cell.level}！產能提升。`);
    computeStats(); refreshAll(); renderInfoPanel();
  };
}

/* 面板：任務 / 科技 / 居民 / 城市 / 成就 / 存檔 / 設定 */
function openPanel(name) {
  activePanel = activePanel === name ? null : name;
  $('sidePanel').hidden = !activePanel;
  for (const b of document.querySelectorAll('#sideTabs button')) b.classList.toggle('active', b.dataset.panel === activePanel);
  if (activePanel) renderPanel(activePanel);
}
function renderPanel(name) {
  const c = city();
  const titles = { advisor: 'AI 顧問', quests: '任務', tech: '科技樹', residents: '居民', city: '城市資訊', achievements: '成就與圖鑑', saves: '存檔管理', settings: '設定' };
  $('sideTitle').textContent = titles[name] || '面板';
  const body = $('sideBody');
  if (name === 'quests') {
    const mayorCard = `<div class="card"><span class="tag gold">市長檔案</span><h3>${esc(account.name)}</h3>
      <div class="muted">${esc(WORLDS.find((w) => w.id === S.currentWorld).name)}市長 · Lv.${cityLevel()} · 評價 ${stats.rating} 星 · 處理事件 ${c.eventsHandled} 次</div>
      <div style="margin-top:7px">${(c.mayorTags || ['新任市長']).map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</div></div>`;

    const stage = STAGES[c.stage];
    body.innerHTML = mayorCard + (stage ? `<div class="card"><span class="tag gold">主線</span><h3>${esc(stage.name)}</h3>
      ${stage.goals.map(([key, target, label]) => { const v = goalValue(key); const pct = clamp(v / target * 100, 0, 100);
        return `<div class="row"><span>${v >= target ? '✅' : '⬜'} ${esc(label)}</span><b>${fmt(Math.min(v, target))} / ${fmt(target)}</b></div><div class="progress"><i style="width:${pct}%"></i></div>`; }).join('')}
      <div class="muted">獎勵 $${fmt(stage.reward)} · 解鎖：${esc(stage.unlock)}</div></div>`
      : '<div class="card"><h3>🎉 全部主線任務完成</h3><div class="muted">你已經打造出大型智慧城市，繼續自由建設吧！</div></div>')
      + (c.sideQuest ? `<div class="card"><span class="tag">支線</span><h3>${esc(c.sideQuest.text)}</h3><div class="muted">獎勵 $${fmt(c.sideQuest.reward)}</div></div>` : '')
      + `<div class="card"><h3>城市日誌</h3>${c.log.length ? c.log.map((l) => `<div class="kv"><span class="muted">${esc(l.at)}</span><span style="text-align:right">${esc(l.text)}</span></div>`).join('') : '<div class="muted">尚無紀錄</div>'}</div>`;
  }
  if (name === 'tech') {
    body.innerHTML = `<div class="card"><div class="row"><span>研究點數</span><b>${fmt(c.research)} 點</b></div>
      <div class="muted">學校、科技實驗室與太空中心會持續產出研究點數（目前約 ${stats.researchRate.toFixed(1)} / 月）。</div></div>`
      + TECHS.map((t) => {
        const done = c.techs.includes(t.id);
        return `<div class="card"><div class="row"><h3>${done ? '✅' : '🔬'} ${t.name}</h3><span class="tag ${done ? 'green' : 'gold'}">${done ? '已完成' : `$${fmt(t.cost)} · ${t.rp} 點`}</span></div>
          <div class="muted">${esc(t.desc)}</div>
          ${done ? '' : `<button class="btn small" data-tech="${t.id}" style="margin-top:8px" ${c.money < t.cost || c.research < t.rp ? 'disabled' : ''}>研究</button>`}</div>`;
      }).join('');
    for (const btn of body.querySelectorAll('[data-tech]')) btn.onclick = () => {
      const t = TECHS.find((x) => x.id === btn.dataset.tech);
      if (c.money < t.cost || c.research < t.rp) return;
      c.money -= t.cost; c.research -= t.rp; c.techs.push(t.id);
      toast(`科技完成：${t.name}`); logCity(`完成科技研究：${t.name}`);
      computeStats(); refreshAll();
    };
  }
  if (name === 'residents') {
    body.innerHTML = `<div class="card"><div class="row"><span>總人口</span><b>${fmt(c.pop)} 人</b></div>
      <div class="row"><span>勞動人口</span><b>${fmt(stats.workforce)} 人</b></div>
      <div class="row"><span>已就業 / 工作名額</span><b>${fmt(stats.employed)} / ${fmt(stats.jobs)}</b></div>
      <div class="row"><span>失業率</span><b>${Math.round(stats.unemployment * 100)}%</b></div>
      <div class="muted">以下為抽樣居民，點名字聽聽他們的心聲。</div></div>`
      + c.residents.slice(0, 24).map((r, i) => `<div class="card" data-resident="${i}" style="cursor:pointer">
          <div class="row"><h3>${esc(r.name)} <span class="muted">${r.age} 歲</span></h3><span class="tag">${esc(r.need)}需求</span></div>
          <div class="muted">${esc(r.activity || '')}${r.home ? ` · 住在${CATALOG[r.home.type].name}` : ''}${r.work ? ` · 在${CATALOG[r.work.type].name}工作` : ''}</div>
          <div class="progress"><i style="width:${r.happy}%"></i></div>
          <div class="muted">幸福度 ${Math.round(r.happy)}%</div></div>`).join('');
    for (const card of body.querySelectorAll('[data-resident]')) card.onclick = () => {
      const r = c.residents[Number(card.dataset.resident)];
      const lines = SPEECH[r.need] || SPEECH['住宅'];
      showModal(`${r.name} 的心聲`, `「${esc(lines[Math.floor(Math.random() * lines.length)])}」<br><span class="muted">${r.age} 歲 · 最在意${esc(r.need)} · 幸福度 ${Math.round(r.happy)}%</span>`, [{ label: '我知道了', primary: true, fn: () => {} }]);
    };
  }
  if (name === 'city') {
    const zones = [['起始住宅區 / 商業街 / 工業區 / 中央公園', true], ['科技園區', c.stage >= 2], ['金融中心 / 娛樂中心', c.stage >= 4], ['高級住宅區', c.stage >= 3], ['港口 / 機場', c.stage >= 5], ['太空科技區', c.stage >= 5]];
    body.innerHTML = `<div class="card"><h3>${esc(WORLDS.find((w) => w.id === S.currentWorld).name)} · Lv.${cityLevel()}</h3>
      ${[['資金', '$' + fmt(c.money)], ['人口 / 容量', `${fmt(c.pop)} / ${fmt(stats.popCap)}`], ['建築 / 道路', `${stats.buildings} 棟 / ${stats.roads} 格`],
        ['每月稅收', '$' + fmt(stats.monthlyTax)], ['每月維護', '$' + fmt(stats.upkeep)], ['每月淨收', (stats.monthlyNet >= 0 ? '+' : '') + '$' + fmt(stats.monthlyNet)],
        ['電力', `${fmt(stats.powerUse)} / ${fmt(stats.powerProd)}${stats.powerOk ? '' : '（不足！）'}`],
        ['供水', `${fmt(stats.waterUse)} / ${fmt(stats.waterProd)}${stats.waterOk ? '' : '（不足！）'}`],
        ['幸福度', Math.round(stats.happy) + '%'], ['污染指數', Math.round(stats.pollutionLevel)],
        ['交通壅塞', Math.round(stats.traffic * 100) + '%'], ['城市評價', stats.rating + ' 星'],
        ['已開發範圍', (playableRadius() * 2 + 1) + ' × ' + (playableRadius() * 2 + 1) + ' 格'],
      ].map(([k, v]) => `<div class="kv"><span class="muted">${k}</span><b>${v}</b></div>`).join('')}</div>
      <div class="card"><h3>稅率調整（目前 ${c.taxRate}%）</h3>
        <div class="muted">稅率越高收入越多，但居民幸福度會下降。</div>
        <div style="display:flex;gap:8px;margin-top:9px">
          <button class="btn small" id="taxDown">− 降稅</button><button class="btn small" id="taxUp">+ 加稅</button>
        </div></div>
      <div class="card"><h3>區域解鎖</h3>${zones.map(([z, ok]) => `<div class="kv"><span>${ok ? '✅' : '🔒'} ${z}</span></div>`).join('')}</div>
      <div class="card"><h3>前往其他城市 / 世界</h3><div style="display:flex;flex-direction:column;gap:8px;margin-top:8px">
        ${WORLDS.filter((w) => w.id !== S.currentWorld).map((w) => `<button class="btn" data-travel="${w.id}">${esc(w.name)}（人口 ${fmt(S.cities[w.id].pop)}）</button>`).join('')}
      </div></div>`;
    $('taxDown').onclick = () => { c.taxRate = clamp(c.taxRate - 1, 0, 30); computeStats(); refreshAll(); };
    $('taxUp').onclick = () => { c.taxRate = clamp(c.taxRate + 1, 0, 30); computeStats(); refreshAll(); };
    for (const btn of body.querySelectorAll('[data-travel]')) btn.onclick = () => travelTo(btn.dataset.travel);
  }
  if (name === 'achievements') {
    body.innerHTML = ACHIEVEMENTS.map(([id, title, desc]) => {
      const done = c.achievements.includes(id);
      return `<div class="card"><div class="row"><h3>${done ? '🏆' : '🔒'} ${title}</h3><span class="tag ${done ? 'green' : ''}">${done ? '已解鎖' : '未解鎖'}</span></div><div class="muted">${desc}</div></div>`;
    }).join('') + '<div class="card"><h3>建築圖鑑</h3>' + Object.values(CATALOG).map((d) =>
      `<div class="kv"><span>${d.ico} ${d.name}</span><span class="muted">${unlocked(d) ? '$' + fmt(d.cost) : '未解鎖'}</span></div>`).join('') + '</div>';
  }
  if (name === 'advisor') renderAdvisorPanel(body);
  if (name === 'saves') renderSavesPanel(body);
  if (name === 'settings') {
    body.innerHTML = `<div class="card"><h3>帳號</h3>
      <div class="kv"><span class="muted">名稱</span><b>${esc(account.name)}</b></div>
      <div class="kv"><span class="muted">ID</span><b>${esc(account.id)}</b></div>
      <div class="kv"><span class="muted">類型</span><b>${account.provider === 'google' ? 'Google 帳號' : '本地帳號'}（${esc(account.source)}）</b></div>
      <div class="muted" style="margin-top:8px">${account.provider === 'google'
        ? 'Google 帳號：存檔保存在本機，雲端同步即將開放。'
        : '本地帳號：存檔只存在這台裝置（IndexedDB），依帳號 ID 分開保存。'}</div></div>
      <div class="card"><h3>遊戲設定</h3>
        <label class="kv"><span>自動存檔（每月）</span><input type="checkbox" id="setAutosave" ${S.settings.autosave ? 'checked' : ''}></label>
        <label class="kv"><span>天氣與雲朵特效</span><input type="checkbox" id="setEffects" ${S.settings.effects ? 'checked' : ''}></label>
        <label class="kv"><span>介面音效</span><input type="checkbox" id="setSound" ${S.settings.sound !== false ? 'checked' : ''}></label>
        <label class="kv"><span>背景音樂</span><input type="checkbox" id="setMusic" ${S.settings.music !== false ? 'checked' : ''}></label>
        <label class="kv"><span>音樂音量</span><input type="range" id="setMusicVol" min="0" max="100" value="${Math.round((S.settings.musicVol ?? 0.5) * 100)}"></label>
        <label class="kv"><span>音效音量</span><input type="range" id="setSfxVol" min="0" max="100" value="${Math.round((S.settings.sfxVol ?? 0.8) * 100)}"></label>
      </div>
      <div class="card"><h3>操作說明</h3><div class="muted">
        拖曳：移動地圖<br>滾輪 / 雙指：縮放<br>點空地：建造所選建築<br>點建築：查看資訊、升級、拆除<br>右鍵 / Esc：取消工具<br>小地圖點擊：移動視角</div></div>
      <button class="btn big" id="backHomeBtn">回到首頁</button>`;
    $('setAutosave').onchange = (e) => { S.settings.autosave = e.target.checked; persist('auto'); };
    $('setEffects').onchange = (e) => { S.settings.effects = e.target.checked; persist('auto'); };
    $('setSound').onchange = (e) => { S.settings.sound = e.target.checked; persist('auto'); if (e.target.checked) sfx('save'); };
    $('setMusic').onchange = (e) => { S.settings.music = e.target.checked; persist('auto'); applyAudioSettings(); };
    $('setMusicVol').oninput = (e) => { S.settings.musicVol = e.target.value / 100; applyAudioSettings(); };
    $('setMusicVol').onchange = () => persist('auto');
    $('setSfxVol').oninput = (e) => { S.settings.sfxVol = e.target.value / 100; ensureAudio(); };
    $('setSfxVol').onchange = () => { persist('auto'); sfx('select'); };
    $('backHomeBtn').onclick = async () => { await persist('auto'); renderWorldList(); $('gameView').hidden = true; $('homeView').hidden = false; };
  }
}

/* ---------------- AI 顧問 ----------------
   預設使用本機規則分析（免金鑰、離線可用）。
   玩家也可填第三方 OpenAI 相容 API（endpoint / model / key），
   設定依帳號保存在這台裝置；只有按下詢問時才會送出城市摘要。 */
let advisorChat = [];
const aiSettingsKey = () => `aicity_ai:${account.provider}:${account.id}`;
function loadAiSettings() {
  try { return JSON.parse(localStorage.getItem(aiSettingsKey()) || '{}'); } catch (_) { return {}; }
}
function citySummary() {
  const c = city();
  return `城市:${WORLDS.find((w) => w.id === S.currentWorld).name} 等級Lv.${cityLevel()} 階段${c.stage + 1} 資金$${fmt(c.money)} 人口${fmt(c.pop)}/${fmt(stats.popCap)} 幸福${Math.round(stats.happy)}% 電力${fmt(stats.powerUse)}/${fmt(stats.powerProd)} 供水${fmt(stats.waterUse)}/${fmt(stats.waterProd)} 勞動人口${fmt(stats.workforce)} 已就業${fmt(stats.employed)} 工作名額${fmt(stats.jobs)} 失業率${Math.round(stats.unemployment * 100)}% 交通壅塞${Math.round(stats.traffic * 100)}% 污染${Math.round(stats.pollutionLevel)} 月稅收$${fmt(stats.monthlyTax)} 月維護$${fmt(stats.upkeep)} 月淨收$${fmt(stats.monthlyNet)} 研究${fmt(c.research)}點(${stats.researchRate.toFixed(1)}/月) 稅率${c.taxRate}% 天氣${weather.kind} 建築${JSON.stringify(stats.counts)}`;
}
function localAdvice() {
  const c = city(); const tips = [];
  if (!stats.powerOk) tips.push(`⚡ 電力不足（${fmt(stats.powerUse)}/${fmt(stats.powerProd)}）：先增建太陽能電廠或風力發電機，否則幸福度與人口成長都會受拖累。`);
  else if (stats.powerProd && stats.powerUse / stats.powerProd > 0.85) tips.push('⚡ 電力快滿載了，下一批建築前先預留發電容量。');
  if (!stats.waterOk) tips.push(`💧 供水不足（${fmt(stats.waterUse)}/${fmt(stats.waterProd)}）：增建供水站是目前最優先的事。`);
  if (stats.popCap <= c.pop * 1.1) tips.push('🏠 住宅容量快滿了：蓋住宅小屋或公寓大樓，人口才有空間成長。');
  if (stats.unemployment > 0.3) tips.push(`💼 失業率 ${Math.round(stats.unemployment * 100)}%（勞動人口 ${fmt(stats.workforce)}、工作名額 ${fmt(stats.jobs)}）：蓋商店、辦公大樓或工廠增加就業。`);
  if (stats.traffic > 0.5) tips.push(`🚗 交通壅塞 ${Math.round(stats.traffic * 100)}%：補道路網格、研究 AI 號誌系統，或規劃交通樞紐站。`);
  if (stats.pollutionLevel > 35) tips.push(`🌫️ 污染指數 ${Math.round(stats.pollutionLevel)} 偏高：工廠遠離住宅、多蓋公園，或研究綠色城市科技。`);
  if (stats.monthlyNet < 0) tips.push(`📉 每月赤字 $${fmt(-stats.monthlyNet)}：發展商業稅收、適度調高稅率，或拆除低效益建築。`);
  if (stats.researchRate < 1) tips.push('🔬 研究產出很低：學校與科技實驗室能產出研究點數，推動科技樹。');
  if (stats.happy < 55) tips.push(`😟 幸福度只有 ${Math.round(stats.happy)}%：公園、學校、醫院、治安與就業都會直接改善。`);
  const stage = STAGES[c.stage];
  if (stage) {
    const next = stage.goals.find(([key, target]) => goalValue(key) < target);
    if (next) tips.push(`📋 主線下一步：${next[2]}（目前 ${fmt(goalValue(next[0]))} / ${fmt(next[1])}），完成獎勵 $${fmt(stage.reward)}。`);
  }
  if (!tips.length) tips.push('🌟 城市運作健康！可以往下一階段擴張：升級核心建築、研究科技，或前往海港／太空城市發展。');
  return tips;
}
function localAnswer(question) {
  const q = question || '';
  const tips = localAdvice();
  if (/電|power/i.test(q)) return `目前電力 ${fmt(stats.powerUse)} / ${fmt(stats.powerProd)}。${stats.powerOk ? '供應充足，但擴建前記得預留容量。' : '已經不足，請優先增建電廠。'}`;
  if (/錢|資金|稅|赤字|賺/i.test(q)) return `資金 $${fmt(city().money)}，每月稅收 $${fmt(stats.monthlyTax)}、維護 $${fmt(stats.upkeep)}、淨收 $${fmt(stats.monthlyNet)}。商業建築與人口成長是主要收入來源。`;
  if (/人口|住宅|住/i.test(q)) return `人口 ${fmt(city().pop)} / 容量 ${fmt(stats.popCap)}。幸福度、就業、水電充足時人口成長最快。`;
  if (/幸福|居民|開心/i.test(q)) return `幸福度 ${Math.round(stats.happy)}%。公園、學校、醫院、治安、就業與低污染是最有效的提升方式。`;
  if (/交通|塞車|路/i.test(q)) return `交通壅塞 ${Math.round(stats.traffic * 100)}%，道路 ${stats.roads} 格。補齊路網、研究 AI 號誌系統都能改善。`;
  return '市長，這是我目前的分析：\n' + tips.join('\n');
}
function renderAdvisorPanel(body) {
  const cfg = loadAiSettings();
  const tips = localAdvice();
  body.innerHTML = `<div class="card"><span class="tag gold">城市即時分析</span>
      ${tips.map((t) => `<div style="margin:7px 0;line-height:1.6">${esc(t)}</div>`).join('')}</div>
    <div class="advisor-chat" id="advisorChat">
      ${advisorChat.map((m) => `<div class="advisor-msg${m.me ? ' me' : ''}">${esc(m.text)}</div>`).join('') || '<div class="advisor-msg">市長好，我是你的 AI 顧問。可以問我「下一步該蓋什麼」「為什麼幸福度低」「怎麼增加收入」。</div>'}
    </div>
    <div class="advisor-form"><input id="advisorInput" placeholder="問 AI 顧問..." maxlength="300"><button class="btn primary" id="advisorAsk">詢問</button></div>
    <div class="card" style="margin-top:14px"><h3>第三方 AI API（選用）</h3>
      <div class="muted">不填也能用本機顧問。填入 OpenAI 相容 API 後，詢問會改由該服務回答；設定只保存在這台裝置的你的帳號下，按下詢問時才會送出城市摘要與問題。</div>
      <label class="muted">API Endpoint</label><input class="field" id="aiEndpoint" placeholder="https://api.openai.com/v1/chat/completions" value="${esc(cfg.endpoint || '')}">
      <label class="muted">模型 Model</label><input class="field" id="aiModel" placeholder="gpt-4o-mini" value="${esc(cfg.model || '')}">
      <label class="muted">API Key</label><input class="field" id="aiKey" type="password" placeholder="${cfg.key ? '已保存（輸入新值可覆蓋）' : 'sk-...'}">
      <div style="display:flex;gap:8px"><button class="btn small" id="aiSave">保存到我的帳號</button><button class="btn small" id="aiClear">清除</button></div>
      <div id="aiStatus" class="muted" style="margin-top:8px">${cfg.key ? '目前使用第三方 AI API 回答。' : '目前使用本機顧問（免金鑰）。'}</div>
    </div>`;
  const ask = async () => {
    const input = $('advisorInput');
    const q = input.value.trim(); if (!q) return;
    input.value = '';
    advisorChat.push({ me: true, text: q });
    renderAdvisorPanel(body);
    const settings = loadAiSettings();
    let answer = '';
    if (settings.key && settings.endpoint) {
      try {
        const res = await fetch(settings.endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + settings.key },
          body: JSON.stringify({
            model: settings.model || 'gpt-4o-mini',
            messages: [
              { role: 'system', content: '你是城市經營遊戲《AI CITY — 智慧城市》的 AI 顧問。用繁體中文、簡潔具體地給市長建議，不要編造不存在的建築。' },
              { role: 'user', content: `城市現況：${citySummary()}\n市長問題：${q}` },
            ],
          }),
        });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const data = await res.json();
        answer = data.choices?.[0]?.message?.content || '';
        if (!answer) throw new Error('API 沒有回傳內容');
      } catch (err) {
        answer = `第三方 AI 暫時連不上（${err.message}），先用本機顧問回答：\n` + localAnswer(q);
      }
    } else {
      answer = localAnswer(q);
    }
    advisorChat.push({ me: false, text: answer });
    sfx('click');
    if (activePanel === 'advisor') renderAdvisorPanel(body);
  };
  $('advisorAsk').onclick = ask;
  $('advisorInput').onkeydown = (e) => { if (e.key === 'Enter') ask(); };
  $('aiSave').onclick = () => {
    const old = loadAiSettings();
    const next = {
      endpoint: $('aiEndpoint').value.trim() || 'https://api.openai.com/v1/chat/completions',
      model: $('aiModel').value.trim() || 'gpt-4o-mini',
      key: $('aiKey').value.trim() || old.key || '',
    };
    localStorage.setItem(aiSettingsKey(), JSON.stringify(next));
    $('aiStatus').textContent = next.key ? '已保存到你的帳號，之後詢問會使用第三方 AI API。' : '已保存設定（尚未填 API Key，仍使用本機顧問）。';
    sfx('save');
  };
  $('aiClear').onclick = () => { localStorage.removeItem(aiSettingsKey()); renderAdvisorPanel(body); };
}

async function renderSavesPanel(body) {
  const slots = ['auto', '1', '2', '3'];
  const infos = {};
  for (const slot of slots) infos[slot] = await loadSlot(slot);
  body.innerHTML = `<div class="muted" style="margin-bottom:10px">存檔依帳號（${esc(account.id)}）分開保存於 IndexedDB，包含建築位置、等級、資金、居民、任務、科技與設定。</div>`
    + slots.map((slot) => {
      const info = infos[slot];
      const label = slot === 'auto' ? '自動存檔' : '存檔槽 ' + slot;
      return `<div class="card"><div class="row"><h3>${label}</h3><span class="tag">${info ? new Date(info.updatedAt).toLocaleString('zh-Hant') : '空'}</span></div>
        <div class="muted">${info ? `${esc(WORLDS.find((w) => w.id === info.currentWorld)?.name || '')} · 人口 ${fmt(info.cities[info.currentWorld].pop)} · 資金 $${fmt(info.cities[info.currentWorld].money)}` : '尚無存檔'}</div>
        <div style="display:flex;gap:8px;margin-top:9px">
          <button class="btn small" data-save="${slot}">存檔</button>
          <button class="btn small" data-load="${slot}" ${info ? '' : 'disabled'}>讀取</button>
        </div></div>`;
    }).join('')
    + `<div class="card"><h3>雲端 / 備份</h3>
        <div class="muted">${account.provider === 'google' ? '將存檔同步到雲端，換電腦也能繼續經營你的城市。' : '本地帳號不使用雲端；可匯出 JSON 備份，換電腦時再匯入。'}</div>
        <div style="display:flex;gap:8px;margin-top:9px;flex-wrap:wrap">
          ${account.provider === 'google' ? '<button class="btn small" id="cloudUp">上傳雲端</button><button class="btn small" id="cloudDown">下載雲端</button>' : ''}
          <button class="btn small" id="exportBtn">匯出 JSON</button>
          <button class="btn small" id="importBtn">匯入 JSON</button>
          <input type="file" id="importFile" accept=".json,application/json" hidden>
        </div><div id="cloudStatus" class="muted" style="margin-top:8px"></div></div>`;
  for (const btn of body.querySelectorAll('[data-save]')) btn.onclick = async () => {
    await persist(btn.dataset.save); unlockAchievement('save'); sfx('save');
    toast('存檔完成'); renderSavesPanel(body);
  };
  for (const btn of body.querySelectorAll('[data-load]')) btn.onclick = async () => {
    const data = await loadSlot(btn.dataset.load);
    if (!data) return;
    await runLoading({ accountStep: '讀取存檔中...', work: async () => { S = data; selectedCell = null; computeStats(); refreshAll(); } });
    toast('存檔讀取完成');
  };
  const cloudStatus = (msg) => { const el = $('cloudStatus'); if (el) el.textContent = msg; };
  const up = $('cloudUp'), down = $('cloudDown');
  if (up) up.onclick = async () => {
    cloudStatus('正在上傳到雲端...');
    try {
      const res = await fetch(CLOUD_API + '/save', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ accountId: account.id, provider: account.provider, save: S }) });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      cloudStatus('雲端同步成功 ✓'); toast('雲端同步成功');
    } catch (err) { cloudStatus('雲端同步即將開放，存檔已安全保存在本機。'); }
  };
  if (down) down.onclick = async () => {
    cloudStatus('正在從雲端下載...');
    try {
      const res = await fetch(CLOUD_API + '/load?accountId=' + encodeURIComponent(account.id));
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      if (!data.save?.cities) throw new Error('雲端沒有存檔');
      S = data.save; await persist('auto'); computeStats(); refreshAll();
      cloudStatus('雲端存檔下載完成 ✓'); toast('雲端存檔下載完成');
    } catch (err) { cloudStatus('雲端同步即將開放，繼續使用本機存檔。'); }
  };
  $('exportBtn').onclick = () => {
    const blob = new Blob([JSON.stringify(S, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'AI-CITY-save.json'; a.click();
    URL.revokeObjectURL(a.href);
  };
  $('importBtn').onclick = () => $('importFile').click();
  $('importFile').onchange = async (e) => {
    const file = e.target.files[0]; if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (!data.cities) throw new Error('格式不正確');
      S = data; await persist('auto'); computeStats(); refreshAll(); toast('存檔匯入完成');
    } catch (err) { toast('匯入失敗：' + err.message); }
  };
}

/* ---------------- 輸入 ---------------- */
function setupInput() {
  let dragging = false, moved = false, lastX = 0, lastY = 0, pinchDist = 0;
  canvas.addEventListener('pointerdown', (e) => { dragging = true; moved = false; lastX = e.clientX; lastY = e.clientY; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => {
    hover = screenToTile(e.clientX, e.clientY);
    if (!dragging) return;
    const dx = e.clientX - lastX, dy = e.clientY - lastY;
    if (Math.abs(dx) + Math.abs(dy) > 4) moved = true;
    if (moved) { cam.x += dx; cam.y += dy; }
    lastX = e.clientX; lastY = e.clientY;
  });
  canvas.addEventListener('pointerup', (e) => {
    dragging = false;
    if (!moved && e.button === 0) { const t = screenToTile(e.clientX, e.clientY); placeAt(t.x, t.y); }
  });
  canvas.addEventListener('contextmenu', (e) => { e.preventDefault(); selectedTool = null; renderBuildItems(); });
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const before = screenToTile(e.clientX, e.clientY);
    cam.zoom = clamp(cam.zoom * (e.deltaY < 0 ? 1.12 : 0.89), 0.42, 2.4);
    const after = iso(before.x, before.y);
    cam.x += e.clientX - after.sx; cam.y += e.clientY - after.sy;
  }, { passive: false });
  canvas.addEventListener('touchmove', (e) => {
    if (e.touches.length === 2) {
      const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
      if (pinchDist) cam.zoom = clamp(cam.zoom * d / pinchDist, 0.42, 2.4);
      pinchDist = d;
    }
  }, { passive: true });
  canvas.addEventListener('touchend', () => { pinchDist = 0; });
  addEventListener('keydown', (e) => { if (e.key === 'Escape') { selectedTool = null; selectedCell = null; renderBuildItems(); renderInfoPanel(); } });
  $('minimap').onclick = (e) => {
    const rect = e.target.getBoundingClientRect();
    const tx = (e.clientX - rect.left) / rect.width * GRID, ty = (e.clientY - rect.top) / rect.height * GRID;
    const p = iso(tx, ty);
    cam.x += innerWidth / 2 - p.sx; cam.y += innerHeight / 2 - p.sy;
  };
  for (const btn of document.querySelectorAll('.speed-btns button')) btn.onclick = () => {
    speed = Number(btn.dataset.speed);
    for (const b of document.querySelectorAll('.speed-btns button')) b.classList.toggle('active', b === btn);
  };
  for (const btn of document.querySelectorAll('#sideTabs button')) btn.onclick = () => openPanel(btn.dataset.panel);
  $('sideClose').onclick = () => openPanel(activePanel);
  $('menuBtn').onclick = () => showModal('選單', `市長：${esc(account.name)}<br><span class="muted">ID：${esc(account.id)} · ${account.provider === 'google' ? 'Google 帳號' : '本地帳號'}</span>`, [
    { label: '存檔', primary: true, fn: async () => { await persist('auto'); unlockAchievement('save'); toast('存檔完成'); } },
    { label: '前往其他城市 / 世界', fn: () => openPanel('city') },
    { label: '回到首頁', fn: async () => { await persist('auto'); renderWorldList(); $('gameView').hidden = true; $('homeView').hidden = false; } },
    { label: '繼續遊戲', fn: () => {} },
  ]);
  $('accountChip').onclick = () => openPanel('settings');
}

/* ---------------- 主迴圈 / 啟動 ---------------- */
let loopStarted = false, lastTickAt = 0;
function startGameLoop() {
  if (loopStarted) { computeStats(); refreshAll(); return; }
  loopStarted = true;
  resizeCanvas(); centerCamera(); renderBuildBar(); computeStats(); refreshAll(); refreshResidents();
  clouds = Array.from({ length: 7 }, () => ({ x: Math.random() * innerWidth, y: 40 + Math.random() * 150, s: 0.7 + Math.random() * 0.9, v: 0.18 + Math.random() * 0.3 }));
  rainDrops = Array.from({ length: 130 }, () => ({ x: Math.random() * innerWidth, y: Math.random() * innerHeight }));
  const frame = (now) => {
    draw();
    if (speed > 0 && !$('gameView').hidden && $('modal').hidden && now - lastTickAt > 850 / speed) { lastTickAt = now; tick(); }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
(async function boot() {
  setupLogin(); setupHome(); setupInput(); resizeCanvas();
  addEventListener('beforeunload', () => { if (S && account) persist('auto'); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && S && account) persist('auto'); });
  try { if (window.aicityNative) $('homeVersion').textContent = await window.aicityNative.version(); } catch (_) { /* ignore */ }
  const launcherAccount = await getLauncherAccount();
  if (launcherAccount) {
    await enterWithAccount(launcherAccount, '已抓取啟動器帳號...');
  } else {
    await runLoading({ accountStep: '未抓取到啟動器帳號，請登入...' });
    $('loginView').hidden = false;
  }
})();
