# AI CITY × Ah yoo~ Game 啟動器對接文件（給啟動器 v1.4.0）

這份文件寫給負責 Ah yoo~ Game 啟動器 v1.4.0 的 Muse：AI CITY 遊戲端已經完成的部分、啟動器需要補上的登入帶入與雲端儲存，以及雙方約定的格式。照這份做，遊戲就能顯示啟動器帳號的名稱、頭像與 ID，存檔也能依帳號分開並同步雲端。

## 遊戲端已完成（v1.0.0）

- 載入畫面：商業帝國圖（`src/renderer/assets/loading.jpg`，已包進 EXE/ZIP）＋下方真實進度條（蓋住圖上畫死的 72%）＋右下角轉圈，依序顯示「啟動遊戲中... → 登入中... → 已抓取啟動器帳號... → 預先加載中... → 加載成功」。前往其他城市／世界、讀取存檔時也會再顯示這張圖。
- 帳號抓取：遊戲主程式依序檢查三個來源（見下），抓到就直接進首頁並在首頁與遊戲右上角顯示帳號頭像、名稱、ID 與帳號類型（Google／本地）。
- 抓不到帳號：顯示遊戲自己的登入 UI，含本地帳號註冊／登入（加鹽雜湊存 `%APPDATA%\AI CITY\aicity-accounts.json`）與 Google 綁定按鈕（開網站 `https://ahyoo-gamer-v3.pages.dev/#/outh-account`，用應用程式／電腦版 Client ID，loopback 回傳一次性 code，再呼叫 `/api/outh-account/exchange` 交換；玩家不需 Client Secret）。
- 存檔：IndexedDB（資料庫 `ai-city`，key 格式 `<provider>:<accountId>:slot<auto|1|2|3>`）＋ LocalStorage 備援；自動存檔＋3 手動槽；匯出／匯入 JSON；Google 帳號有雲端上傳／下載按鈕（呼叫網站 `/api/aicity/*`，後端未完成時提示並保留本機存檔）。
- 打包：`AI-CITY-Setup-1.0.0.exe`（NSIS，可選安裝路徑、桌面與開始功能表捷徑、支援靜默安裝 `/S`，主程式 `AI CITY.exe`）與 `AI-CITY-Windows-1.0.0.zip`（解壓後根目錄就是 `AI CITY.exe`）。

## 啟動器 v1.4.0 需要做的事

### 1. 啟動遊戲時帶入帳號（擇一，建議參數＋session 檔都做）

**方法 A：啟動參數（主要）**

```
"AI CITY.exe" --ahyoo-account=<base64url(JSON)>
```

JSON 格式（只放顯示資料，**絕不放密碼、Client Secret、Google token**）：

```json
{
  "id": "google 的 sub，或本地帳號的使用者名稱",
  "name": "顯示名稱（使用者改過的名字優先，其次 Google 名稱）",
  "avatar": "頭像網址或 data URL（可空字串）",
  "email": "Google 帳號才有，本地帳號給空字串",
  "provider": "google 或 local",
  "source": "launcher"
}
```

Node 產生方式：`Buffer.from(JSON.stringify(obj), 'utf8').toString('base64url')`，spawn 時把 `--ahyoo-account=...` 加進 args。遊戲也接受環境變數 `AHYOO_ACCOUNT_JSON=<JSON>`（未編碼）。

**方法 B：共用 session 檔（備援，遊戲每次啟動都會檢查）**

啟動器登入成功後寫入、登出時刪除：

```
%APPDATA%\Ah yoo~\launcher-session.json
```

內容同上 JSON，可加 `"expiresAt": <毫秒時間戳>`，過期遊戲會忽略。遊戲也會檢查 `%APPDATA%\Ah yoo Game\launcher-session.json` 與 `%APPDATA%\ahyoo-game-launcher\launcher-session.json`，但請統一用第一個路徑。

注意：啟動器目前的本地帳號存在 renderer 的 LocalStorage（`ahyoo_users`／`ahyoo_session`），主程式讀不到。v1.4.0 請在登入成功（點「是」進主頁）時，由 renderer 把 `{ id, name, avatar, email, provider }` 透過 IPC 交給主程式保存（記憶體＋寫 session 檔），啟動遊戲時再帶入。Google 帳號的 id 用 `sub`、name 用個人資料顯示名稱、avatar 用個人資料頭像；本地帳號 id 用使用者名稱、provider 用 `local`。

### 2. 下載與安裝 AI CITY

- Release：Tag `ai-city-v1.0.0`，資產 `AI-CITY-Setup-1.0.0.exe` 與 `AI-CITY-Windows-1.0.0.zip`。
- 建議啟動器優先下載 ZIP 到 `download/ai-city/`、解壓到 `download/ai-city/installed/`，尋找 `AI CITY.exe` 啟動（免管理員權限、更新方便）；或下載 EXE 安裝檔並以 `/S` 靜默安裝後尋找主程式。兩種遊戲都能接受。
- 遊戲版本資訊在倉庫 `Ah yoo~ Game/Ah yoo~ AI CITY/version.json`（含 gameId、version、executable、installer、zip、silentInstallArgs、releaseTag），可用來檢查更新。不要改 `Ah yoo~ Game/version.json`，那是啟動器自己的更新檔。

### 3. 雲端儲存（網站後端，給網頁 Muse）

遊戲端已寫好呼叫，網站需補兩個 API（Cloudflare Pages Functions＋KV/D1 皆可）：

```
POST /api/aicity/save
Body: { "accountId": "...", "provider": "google", "save": { ...遊戲存檔 JSON... } }
回應: { "ok": true, "updatedAt": 1234567890 }

GET /api/aicity/load?accountId=...
回應: { "ok": true, "save": { ... }, "updatedAt": 1234567890 }，無存檔回 404
```

安全要求：正式版必須驗證身分（網站登入 session 或一次性 code 換的 token），不能只憑 accountId 就能讀寫別人的存檔；存檔大小上限建議 2MB。後端未完成前，遊戲會顯示「雲端後端尚未完成」並繼續用本機存檔，不會壞。

同理，`POST /api/outh-account/exchange`（啟動器與遊戲共用）也還沒完成：目前回 HTTP 405。網站需實作一次性 code 的後端儲存（KV/D1）與交換，回傳 `{ profile: { sub, email, name, picture }, source: "website" }`。完成前，啟動器與遊戲內的 Google 登入都會卡在交換步驟；本地帳號不受影響。

### 4. 驗收清單

- [ ] 啟動器用 Google 帳號登入 → 啟動 AI CITY → 載入畫面顯示「已抓取啟動器帳號...」→ 首頁與遊戲右上角顯示相同名稱、頭像、ID，類型顯示「Google 帳號」。
- [ ] 啟動器用本地帳號登入 → 同上，類型顯示「本地帳號」。
- [ ] 直接雙擊 `AI CITY.exe`（無啟動器）→ 顯示遊戲登入 UI，本地註冊／登入可進遊戲。
- [ ] 不同帳號的存檔互不干擾（換帳號登入看到自己的城市）。
- [ ] 啟動器登出後 session 檔被刪除，直接開遊戲會回到登入 UI。
