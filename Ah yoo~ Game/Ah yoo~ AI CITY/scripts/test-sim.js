'use strict';
/* 無頭測試：用最小 DOM stub 載入 game.js，驗證模擬邏輯真的會跑。
   執行：npm test */
const fs = require('fs');
const vm = require('vm');
const path = require('path');

function fakeElement() {
  const el = {
    hidden: false, textContent: '', innerHTML: '', value: '', disabled: false,
    style: {}, dataset: {}, classList: { add() {}, remove() {}, toggle() {} },
    width: 200, height: 200,
    getContext: () => new Proxy({}, { get: (t, p) => (p === 'canvas' ? el : () => ({ addColorStop() {} })) }),
    querySelectorAll: () => [], addEventListener() {}, setPointerCapture() {}, appendChild() {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 168, height: 168 }),
    click() {},
  };
  return el;
}
const elements = {};
const sandbox = {
  console, setTimeout, clearTimeout, setInterval, clearInterval,
  innerWidth: 1440, innerHeight: 900, devicePixelRatio: 1,
  requestAnimationFrame: () => {},
  addEventListener() {},
  location: { search: '' },
  localStorage: { _d: {}, getItem(k) { return this._d[k] || null; }, setItem(k, v) { this._d[k] = v; } },
  document: {
    getElementById: (id) => (elements[id] = elements[id] || fakeElement()),
    querySelectorAll: () => [],
    createElement: () => fakeElement(),
    addEventListener() {}, hidden: false,
  },
  URLSearchParams, Blob: class {}, URL,
};
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
const code = fs.readFileSync(path.join(__dirname, '..', 'src', 'renderer', 'game.js'), 'utf8');
vm.runInContext(code + `
;globalThis.__test = { CATALOG, TECHS, STAGES, WORLDS,
  setAccount(a){ account = a; }, newSave, computeStats, tick, city, placeAt,
  get S(){ return S; }, set S(v){ S = v; }, get stats(){ return stats; },
  setTool(t){ selectedTool = t; }, goalValue, refreshResidents };
`, sandbox);

const T = sandbox.__test;
const assert = (cond, msg) => { if (!cond) { console.error('FAIL:', msg); process.exit(1); } console.log('ok -', msg); };

assert(Object.keys(T.CATALOG).length >= 24, `建築目錄 ${Object.keys(T.CATALOG).length} 種`);
assert(T.TECHS.length === 9 && T.STAGES.length === 6 && T.WORLDS.length === 3, '科技 9 / 階段 6 / 世界 3');

T.setAccount({ id: 'test-1', name: '測試市長', avatar: '', provider: 'local', source: 'test' });
T.S = T.newSave();
let st = T.computeStats();
assert(st.buildings >= 10 && st.roads >= 20, `起始城市建築 ${st.buildings} 棟、道路 ${st.roads} 格`);
assert(st.popCap > 0 && st.jobs > 0 && st.powerProd > 0 && st.waterProd > 0, '人口容量/就業/電力/供水都有產出');
console.log('  起始統計:', JSON.stringify({ popCap: st.popCap, jobs: st.jobs, power: `${st.powerUse}/${st.powerProd}`, water: `${st.waterUse}/${st.waterProd}`, happy: Math.round(st.happy), tax: Math.round(st.monthlyTax), upkeep: st.upkeep }));

const moneyBefore = T.city().money;
T.setTool('house');
T.placeAt(8, 8);
assert(T.city().grid[8][8]?.type === 'house', '可以建造住宅');
assert(T.city().money === moneyBefore - T.CATALOG.house.cost, '建造有扣款');
T.setTool('bulldoze');
T.placeAt(8, 8);
assert(T.city().grid[8][8] === null, '可以拆除建築');
T.setTool(null);

const popBefore = T.city().pop;
for (let i = 0; i < 24 * 35; i++) T.tick(); // 跑 35 個月
st = T.stats;
console.log('  35 個月後:', JSON.stringify({ pop: Math.round(T.city().pop), money: Math.round(T.city().money), happy: Math.round(st.happy), stage: T.city().stage, residents: T.city().residents.length, research: Math.round(T.city().researchTotal) }));
assert(T.city().pop > popBefore, '人口會隨時間成長');
assert(T.city().residents.length >= 4, '居民個體有產生');
assert(T.city().residents.every((r) => r.name && r.need && r.activity), '居民有名字、需求與日常活動');
assert(Number.isFinite(T.city().money), '月結算後資金為有效數字');

// 存檔可序列化往返
const roundTrip = JSON.parse(JSON.stringify(T.S));
assert(roundTrip.cities.main.grid.length === 26 && roundTrip.cities.port && roundTrip.cities.space, '存檔 JSON 往返完整（三個世界）');
console.log('\n全部測試通過 ✓');
