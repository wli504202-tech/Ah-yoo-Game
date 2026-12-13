// 把 src/renderer 複製到 web/（網頁版與 EXE 版共用同一套介面）
const fs = require('fs');
const path = require('path');
const src = path.join(__dirname, '..', 'src', 'renderer');
const dst = path.join(__dirname, '..', 'web');
fs.rmSync(dst, { recursive: true, force: true });
fs.cpSync(src, dst, { recursive: true });
console.log('web/ 已產出：', fs.readdirSync(dst).join(', '));
