# Ah yoo~ Game 啟動器

Windows 遊戲啟動器：本地登入、Google 登入、側邊欄主頁、遊戲列表、GitHub 更新彈窗。EXE 版與網頁版共用同一套介面。

## 功能

- **登入 / 註冊**：使用者名稱 2–24 字元、密碼至少 6 字元。登入後會先跳出「這是你嗎？」確認帳號頭像與名稱，按「是，進入主頁」才進入主頁。本地帳號密碼以 SHA-256＋鹽雜湊儲存，不存明文。
- **主頁**：左側欄選單，右側為歡迎區與遊戲列表；每款遊戲以「左圖片、右名稱與介紹」的橫向卡片顯示。第一款遊戲「AI CITY — 智慧城市」使用 4:3 藍天俯瞰城市封面；點擊卡片會開啟左側 9:16 男女角色眺望城市的詳情彈窗，角色仿造頭像人物。第二款「GLITCH WORLD — 故障世界」使用 4:3 故障城市封面，詳情圖為兩人被故障感染、女生伸手拉起男生。第三款「DREAM HOTEL — 夢境旅館」使用 4:3 粉框櫃檯封面與 Q 版客房，詳情圖為兩人一起在旅館工作。
- **AI CITY 下載與更新（v1.5.1）**：第一款遊戲「AI CITY — 智慧城市」已開放。啟動器會抓 GitHub Release「Ah yoo~ Game - AI CITY」（例如 Tag `v1.0.0_AI_CITY`），有免安裝 ZIP 時優先下載 ZIP 到 `download/ai-city/` 並解壓到 `installed/`；只有 EXE 安裝檔時也會下載到 `download/ai-city/`，啟動器會先直接解出安裝包內容到暫存區，驗證 `AI CITY.exe` 後換進 `download/ai-city/installed/`；解不出來才靜默安裝並強制指定路徑，不會沿用上次記住的 `D:\AI CITY`，也不會因啟動器路徑含空白被截斷而裝到資料夾外面。依序顯示「下載中… → 安裝中… → 開始遊戲」，安裝後尋找 `AI CITY.exe`。已安裝版本以遊戲資料夾裡的實際檔案為準：啟動器會讀 `download/ai-city/installed/version.json`（舊版沒有時讀 `resources/app.asar` 裡的 package.json 版本），手動更新遊戲後也能認出新版，不會誤提示更新；紀錄同步寫回 `download/game-state.json`。下載大檔案時使用多條連線分段下載並顯示速度，伺服器不支援分段時自動退回單連線。GitHub 有更高版本時，卡片與詳情會顯示「有新的資料需要更新」，並像啟動器更新一樣彈出 Release 說明，詳情下方按鈕改為「更新遊戲」，點擊後顯示「更新中… → 更新成功 → 啟動遊戲」。ZIP 更新會先完整解壓到暫存區並驗證主程式，成功後才換掉舊版；EXE 更新會先在暫存區驗證新版，換版時備份舊 `installed/`，成功後才刪除舊版，不需要手動刪檔案。
- **GitHub 抓檔**：圖片仍從 `wli504202-tech/gameplay-cloud-Download` 用 GitHub raw URL 載入；遊戲庫也會抓 `wli504202-tech/Ah-yoo-Game` 倉庫「Ah yoo~ Game」資料夾裡的其他遊戲檔。遊戲下載到啟動器專案資料夾的 `download/`；啟動器自己的更新安裝檔改下載到 Windows「下載」資料夾，避免安裝時被啟動器目錄占用，安裝完成後自動刪除安裝檔。啟動器原始碼放在 `Ah-yoo-Game` 倉庫的 `Ah-yoo-Game-Launcher/` 資料夾。
- **帳號帶入遊戲**：登入成功後，啟動器會把顯示名稱、頭像、ID、信箱與帳號類型寫入 `%APPDATA%\Ah yoo~\launcher-session.json`，啟動 AI CITY 時再以 `--ahyoo-account=<base64url JSON>` 與環境變數帶入；不傳密碼、Client Secret 或 Google token。登出時會刪除 session 檔。若頭像是很長的 data URL，啟動器不會把完整帳號塞進 Windows 啟動參數，避免 `spawn ENAMETOOLONG`，改讓遊戲讀 session 檔。
- **更新彈窗**：啟動時自動檢查啟動器新版本，有新版彈出「以後再說 / 立即下載」。啟動器只認 `Ah-yoo-Game-Setup-*.exe` 或純版本 Tag（例如 `v1.5.1`）的 Release，不會把 AI CITY Release 誤認成啟動器更新。設定區可手動檢查，也可「預覽更新彈窗」。
- **Google 登入 / 綁定（v1.3.0）**：更改 Google 登入方式。點擊後會開啟 `https://ahyoo-gamer-v3.pages.dev/#/outh-account`，網站可使用目前已在網頁上登入的帳號，或讓玩家改用其他 Google 帳號；登入完成後網站回傳一次性 code 給啟動器，啟動器接收後完成登入。玩家不需要 Client Secret。名稱與頭像可修改；若網站回傳 Google token，資料可同步到使用者自己的 Drive 應用程式資料夾，否則先存在本機。

## 安裝方式

1. 執行 `Ah-yoo-Game-Setup-1.5.1.exe`。
2. 選擇**為自己安裝 / 所有人**。
3. **選擇安裝路徑**（可改到任意資料夾）。
4. 檢查 `download`：沒有下載檔案就直接下一步；已有檔案時，選擇**移除全部**或**保留儲存檔案**。
5. **選擇版本**：
   - **應用程式版（推薦）**：完整桌面啟動器。
   - **網頁版（輕量）**：只保留網頁介面，桌面捷徑用預設瀏覽器開啟 `resources\web\index.html`。
6. 安裝中會自動關閉正在運行的舊啟動器；完成後可開啟 Ah yoo~ Game Launcher，桌面也會建立捷徑。

> 安裝包未做程式碼簽章，Windows SmartScreen 可能跳「不明發行者」，按「其他資訊 → 仍要執行」即可。

## 遊戲檔案放哪裡

AI CITY 使用 GitHub Release 發布：標題用 `Ah yoo~ Game - AI CITY`，Tag 用 `v1.0.0_AI_CITY` 這種格式，資產同時放 `AI-CITY-Setup-1.0.0.exe` 與 `AI-CITY-Windows-1.0.0.zip`；啟動器會優先抓 ZIP。之後發新版時把版本號提高（例如 `v1.1.0_AI_CITY`），Release 說明會顯示在遊戲更新彈窗與詳情下方。

其他遊戲檔可放進 GitHub 倉庫 **`Ah-yoo-Game`** 的 **`Ah yoo~ Game/`** 資料夾，玩家按「重新整理」就會看到並可下載。（圖片仍放在 `gameplay-cloud-Download` 倉庫，不用搬。）

## 如何發布新版本（讓啟動器彈更新）

二選一：

**方法 A：GitHub Release（推薦）**
在 `Ah-yoo-Game` 倉庫建立 Release，Tag 用新版本號（例如 `v1.0.1`），把新的安裝包 `.exe` 附在 Release 資產，更新內容寫在 Release 說明。啟動器會抓該倉庫的 Releases 清單，只挑啟動器安裝包 Release 比對版本；AI CITY 的遊戲 Release 不會被誤認成啟動器更新。

**方法 B：version.json**
在 `Ah-yoo-Game` 倉庫根目錄或其 `Ah yoo~ Game/` 資料夾放 `version.json`：

```json
{
  "version": "1.0.1",
  "downloadUrl": "https://github.com/wli504202-tech/Ah-yoo-Game/releases/download/v1.0.1/Ah-yoo-Game-Setup-1.0.1.exe",
  "notes": "• 新增遊戲\n• 修復已知問題"
}
```

版本號比啟動器目前版本（`src/renderer/config.js` 的 `appVersion`，打包時也要同步改 `package.json` 的 `version`）新時，玩家就會看到更新彈窗。

## Google 登入設定（v1.3.0）

v1.3.0 更改 Google 登入方式：啟動器點擊 Google 登入後，會開啟網站 `https://ahyoo-gamer-v3.pages.dev/#/outh-account` 並傳送應用程式 ID、loopback `redirect_uri`、`state` 與 PKCE challenge。網站頁面要抓取目前已登入的網站帳號，並提供第二個選項「使用其他 Google 帳號登入」；玩家選好後，網站產生一次性 code 並重新轉回啟動器，啟動器再呼叫 `https://ahyoo-gamer-v3.pages.dev/api/outh-account/exchange` 換取帳號資料。

兩個 ID 不要混用：網站原本 `login` 使用網頁 ID；`outh-account` 使用應用程式 ID `775151356322-7sjs9eue38mqko0f6j5ocbsnqq7pccb1.apps.googleusercontent.com`。給網頁 Muse 的完整實作提示詞在 `docs/outh-account-web-prompt.md`。

## 開發指令

```bash
npm install        # 安裝 Electron + electron-builder
npm start          # 本機啟動（桌面版）
npm run build:web  # 產出 web/ 網頁版（用瀏覽器開 web/index.html）
npm run dist       # 打包 Windows NSIS 安裝包到 dist/
```

## 專案結構

```
src/main.js            Electron 主程序（視窗、下載進度、Google OAuth）
src/preload.js         安全橋接 window.ahyooNative
src/renderer/          登入+遊戲介面（EXE 與網頁共用）
  config.js            GitHub 倉庫、版本、Google Client ID 設定
web/                   網頁版產出（build:web 產生）
download/               遊戲下載與安裝位置（安裝後建立；啟動器更新改放 Windows「下載」資料夾）
installer/installer.nsh NSIS 自訂頁（download 檢查、選應用程式版 / 網頁版）
build/icon.ico         安裝包與主程式圖示
build/tools/7za.exe    解出 EXE 安裝包內容用，隨啟動器一起打包
scripts/patch-icon.js  打包時把圖示嵌入主程式 EXE
scripts/prepare-tools.js 打包前準備 build/tools/7za.exe
```

## 新手教學：怎麼用（一步一步）

### 我是玩家，怎麼安裝和玩？
1. 下載 `Ah-yoo-Game-Setup-1.5.1.exe`，點兩下執行。
2. 如果 Windows 跳出藍色警告「Windows 已保護您的電腦」，按「其他資訊」→「仍要執行」（這是因為沒有買程式碼簽章證書，不是病毒）。
3. 安裝精靈依序選：為自己安裝／所有人 → **安裝路徑**（可以改到 D 槽等任意資料夾）→ download 已有檔案時選移除全部／保留儲存檔案 → **應用程式版或網頁版**（不確定就選應用程式版）→ 安裝。
4. 打開桌面上的「Ah yoo~ Game」，第一次先按「註冊新帳號」，自己取一個使用者名稱和密碼（這是存在你電腦裡的本地帳號，不用信箱、不用錢）。
5. 進去後點第一款「AI CITY — 智慧城市」，按「下載遊戲」；畫面會依序顯示下載中、安裝中，完成後按「開始遊戲」。之後 AI CITY 有新資料，詳情下方會出現「更新遊戲」，更新完成會顯示更新成功。

### 我是作者，怎麼放遊戲、發新版本？
1. AI CITY 新版本：在 `Ah-yoo-Game` 倉庫建立 Release，標題寫 `Ah yoo~ Game - AI CITY`，Tag 寫 `v1.1.0_AI_CITY` 這種格式，附上新版 Setup EXE 與 Windows ZIP，更新內容寫在 Release 說明。已安裝舊版的玩家會看到「有新的資料需要更新」與「更新遊戲」。
2. 啟動器新版本：改 `package.json` 和 `src/renderer/config.js` 的版本號，執行 `npm run dist` 打包，把新的 `Ah-yoo-Game-Setup-x.x.x.exe` 用 GitHub Release 發布（Tag 寫 `v1.5.1` 這種純版本格式），玩家下次打開啟動器就會跳更新彈窗。
3. Google 登入：網站需先完成 `outh-account` 頁面與 `/api/outh-account/exchange`；完成後玩家點 Google 登入會開啟網站選帳號，再自動回啟動器，不需要 Client Secret。

## 免費範圍說明

- **GitHub 公開倉庫**：免費（放圖片、遊戲檔、Release 都不用錢）。
- **Google OAuth Client ID**：免費申請。
- **本地帳號系統**：存在玩家自己的電腦，**不用租伺服器、不用資料庫**，完全免費。
- **唯一可能要錢的是 Windows 程式碼簽章證書**（約每年數千元起）：不買也能正常安裝使用，只是 Windows SmartScreen 可能跳「未知發行者」警告，玩家按「仍要執行」即可。等以後玩家變多再考慮買就好。
- 註：本安裝包在 Linux 上打包（免 wine 修正見 `scripts/patch-nsis-linux.js`），打包流程會先產出 `win-unpacked`，用 `scripts/patch-icon.js` 把自訂圖示嵌入主程式 EXE，再打 NSIS 安裝包；安裝檔、桌面捷徑與主程式使用同一張圖示。
