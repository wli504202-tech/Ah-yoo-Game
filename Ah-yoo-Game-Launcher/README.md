# Ah yoo~ Game 啟動器

Windows 遊戲啟動器：本地登入、Google 登入、側邊欄主頁、遊戲列表、GitHub 更新彈窗。EXE 版與網頁版共用同一套介面。

## 功能

- **登入 / 註冊**：使用者名稱 2–24 字元、密碼至少 6 字元。登入後會先跳出「這是你嗎？」確認帳號頭像與名稱，按「是，進入主頁」才進入主頁。本地帳號密碼以 SHA-256＋鹽雜湊儲存，不存明文。
- **主頁**：左側欄選單，右側為歡迎區與遊戲列表；每款遊戲以「左圖片、右名稱與介紹」的橫向卡片顯示。第一款遊戲「AI CITY — 智慧城市」使用 4:3 藍天俯瞰城市封面；點擊卡片會開啟左側 9:16 男女角色眺望城市的詳情彈窗，角色仿造頭像人物。第二款「GLITCH WORLD — 故障世界」使用 4:3 故障城市封面，詳情圖為兩人被故障感染、女生伸手拉起男生。第三款「DREAM HOTEL — 夢境旅館」使用 4:3 粉框櫃檯封面與 Q 版客房，詳情圖為兩人一起在旅館工作。
- **GitHub 抓檔**：圖片仍從 `wli504202-tech/gameplay-cloud-Download` 用 GitHub raw URL 載入；遊戲庫用 GitHub API 抓 `wli504202-tech/Ah-yoo-Game` 倉庫的「Ah yoo~ Game」資料夾，資料夾還沒建立時自動改抓該倉庫根目錄的 `.zip/.apk/.exe/.msi/.7z/.rar` 遊戲檔。遊戲與啟動器更新都下載到啟動器專案資料夾的 `download/`；遊戲下載完成後會顯示「安裝中」並自動觸發安裝檔，安裝完成後詳情按鈕改為「啟動遊戲」。三款遊戲本體仍在開發中，最後的 GitHub 抓取對應會在遊戲完成後再接上。啟動器原始碼則放在 `Ah-yoo-Game` 倉庫的 `Ah-yoo-Game-Launcher/` 資料夾。
- **更新彈窗**：啟動時自動檢查新版本，有新版彈出「以後再說 / 立即下載」。設定區可手動檢查，也可「預覽更新彈窗」。
- **Google 登入 / 綁定**：EXE 版走 OAuth 2.0＋PKCE＋loopback。Google 電腦版用戶端仍需要 Client Secret；Secret 只會加密存在使用者自己的電腦，不進原始碼或 GitHub。名稱與頭像可修改，Google 帳號會同步到使用者自己的 Drive 應用程式資料夾，本地帳號則只存本機。

## 安裝方式

1. 執行 `Ah-yoo-Game-Setup-1.2.0.exe`。
2. 選擇**為自己安裝 / 所有人**。
3. **選擇安裝路徑**（可改到任意資料夾）。
4. 檢查 `download`：沒有下載檔案就直接下一步；已有檔案時，選擇**移除全部**或**保留儲存檔案**。
5. **選擇版本**：
   - **應用程式版（推薦）**：完整桌面啟動器。
   - **網頁版（輕量）**：只保留網頁介面，桌面捷徑用預設瀏覽器開啟 `resources\web\index.html`。
6. 安裝中會自動關閉正在運行的舊啟動器；完成後可開啟 Ah yoo~ Game Launcher，桌面也會建立捷徑。

> 安裝包未做程式碼簽章，Windows SmartScreen 可能跳「不明發行者」，按「其他資訊 → 仍要執行」即可。

## 遊戲檔案放哪裡

把遊戲檔放進 GitHub 倉庫 **`Ah-yoo-Game`** 的 **`Ah yoo~ Game/`** 資料夾（例如 `Ah yoo~ Game/我的遊戲-v1.0.zip`），玩家按「重新整理」就會看到並可下載。資料夾不存在時，啟動器會顯示該倉庫根目錄現有的遊戲檔。（圖片仍放在 `gameplay-cloud-Download` 倉庫，不用搬。）

## 如何發布新版本（讓啟動器彈更新）

二選一：

**方法 A：GitHub Release（推薦）**
在 `Ah-yoo-Game` 倉庫建立 Release，Tag 用新版本號（例如 `v1.0.1`），把新的安裝包 `.exe` 附在 Release 資產，更新內容寫在 Release 說明。啟動器會抓該倉庫的 `releases/latest` 比對版本。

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

## Google 帳號綁定設定

Google 綁定需要你自己的 OAuth Client ID（免費）：

1. 到 [Google Cloud Console](https://console.cloud.google.com/) 建立專案。
2. 在 Google Auth Platform 填基本資料，目標對象選「外部」。啟動器要求 `openid`、`email`、`profile` 與 `drive.appdata`；後者只能存取啟動器自己的 Drive 應用程式資料夾，不能讀取其他 Drive 檔案。正式公開前再完成品牌設定並發布應用程式。
3. 在「用戶端 → 建立用戶端」分別建立兩個 OAuth 用戶端：
   - EXE 版：應用程式類型選「**電腦版應用程式**」。
   - 網頁版：選「**網頁應用程式**」，並把網站來源與網頁版完整網址（例如 `https://你的網域/index.html`）分別加入「已授權的 JavaScript 來源」與「已授權的重新導向 URI」；本機測試可用 `http://localhost:埠號/index.html`。
4. 在 Google Cloud「API 和服務 → 程式庫」啟用 **Google Drive API**。
5. 把 Client ID 寫進 `src/renderer/config.js`，或在啟動器設定貼上。第一次 Google 登入時，啟動器會請使用者貼上電腦版用戶端的 Client Secret；它只會用 Electron safeStorage 加密存在該台電腦，不要貼到聊天、網站前端或 GitHub。
6. 按「使用 Google 帳號登入 / 綁定」，在瀏覽器完成授權，再確認「這是你嗎？」即可進入主頁。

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
download/               遊戲與啟動器更新下載位置（安裝後建立）
installer/installer.nsh NSIS 自訂頁（download 檢查、選應用程式版 / 網頁版）
build/icon.ico         安裝包圖示
```

## 新手教學：怎麼用（一步一步）

### 我是玩家，怎麼安裝和玩？
1. 下載 `Ah-yoo-Game-Setup-1.2.0.exe`，點兩下執行。
2. 如果 Windows 跳出藍色警告「Windows 已保護您的電腦」，按「其他資訊」→「仍要執行」（這是因為沒有買程式碼簽章證書，不是病毒）。
3. 安裝精靈依序選：為自己安裝／所有人 → **安裝路徑**（可以改到 D 槽等任意資料夾）→ download 已有檔案時選移除全部／保留儲存檔案 → **應用程式版或網頁版**（不確定就選應用程式版）→ 安裝。
4. 打開桌面上的「Ah yoo~ Game」，第一次先按「註冊新帳號」，自己取一個使用者名稱和密碼（這是存在你電腦裡的本地帳號，不用信箱、不用錢）。
5. 進去後在遊戲庫看到遊戲，按「下載遊戲」即可；之後有新版本，啟動器會自己跳出更新視窗，按「立即下載」就好。

### 我是作者，怎麼放遊戲、發新版本？
1. 遊戲檔：到 GitHub 倉庫 `Ah-yoo-Game` 的 `Ah yoo~ Game/` 資料夾，把遊戲壓縮檔（zip 等）上傳進去，玩家重新整理遊戲庫就看得到。（啟動器原始碼放同一倉庫的 `Ah-yoo-Game-Launcher/` 資料夾；圖片仍在 `gameplay-cloud-Download`。）
2. 啟動器新版本：改 `package.json` 和 `src/renderer/config.js` 的版本號（例如 1.0.1），執行 `npm run dist` 打包，把新的 Setup exe 用 `Ah-yoo-Game` 倉庫的 GitHub Release 發布（Tag 寫 `v1.0.1`），或更新 `Ah yoo~ Game/version.json`，玩家下次打開啟動器就會跳更新彈窗。
3. Google 登入（可選）：照上面設定 Client ID、啟用 Drive API，第一次登入時在啟動器貼上 Client Secret；Secret 只存在自己的電腦。

## 免費範圍說明

- **GitHub 公開倉庫**：免費（放圖片、遊戲檔、Release 都不用錢）。
- **Google OAuth Client ID**：免費申請。
- **本地帳號系統**：存在玩家自己的電腦，**不用租伺服器、不用資料庫**，完全免費。
- **唯一可能要錢的是 Windows 程式碼簽章證書**（約每年數千元起）：不買也能正常安裝使用，只是 Windows SmartScreen 可能跳「未知發行者」警告，玩家按「仍要執行」即可。等以後玩家變多再考慮買就好。
- 註：本安裝包在 Linux 上打包（免 wine 修正見 `scripts/patch-nsis-linux.js`），安裝程式本身有自訂圖示；主程式 exe 圖示在 Linux 無 wine 時維持 Electron 預設圖示，在 Windows 上執行 `npm run dist` 打包則會自動換上自訂圖示，功能不受影響。
