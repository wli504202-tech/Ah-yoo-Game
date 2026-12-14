// ===== Ah yoo~ Game 設定（之後改這裡就好）=====
window.AHYOO_CONFIG = {
  appName: "Ah yoo~ Game",
  appVersion: "1.5.0",
  githubOwner: "wli504202-tech",
  githubRepo: "Ah-yoo-Game",
  githubBranch: "main",
  // 遊戲檔案放 Ah-yoo-Game 倉庫的這個資料夾；圖片仍從 gameplay-cloud-Download 載入
  gameFolder: "Ah yoo~ Game",
  // Google 綁定：EXE 版與網頁版使用不同類型的 OAuth 用戶端
  // Client ID 是公開識別碼；Client Secret 不要放進啟動器、網站前端或 GitHub
  googleDesktopClientId: "775151356322-7sjs9eue38mqko0f6j5ocbsnqq7pccb1.apps.googleusercontent.com",
  googleWebClientId: "",
  // v1.3.0：點 Google 登入會開啟網站 outh-account 頁面。
  // 網站可使用目前已登入的網站帳號，或讓玩家改用其他 Google 帳號，
  // 完成後再把一次性 code 回傳啟動器；玩家不需要 Client Secret。
  googleAuthPageUrl: "https://ahyoo-gamer-v3.pages.dev/#/outh-account",
  googleAuthExchangeUrl: "https://ahyoo-gamer-v3.pages.dev/api/outh-account/exchange",
  // 相容舊版後端 token exchange；v1.3.0 主要使用上面的 outh-account 流程。
  googleAuthBackendUrl: "https://ahyoo-gamer-v3.pages.dev/api/outh-account/exchange",
  // AI CITY 會優先抓 GitHub Releases 裡標題含 AI CITY 的最新版；
  // 下面是 API 暫時抓不到時的備援，指向已發布的 v1.0.0_AI_CITY。
  aiCityFallbackRelease: {
    title: "Ah yoo~ Game - AI CITY",
    tag: "v1.0.0_AI_CITY",
    version: "1.0.0",
    notes: "●地1款遊戲\n●第1版\n●測試版\n●有免安裝版\n正在改進中...",
    filename: "AI-CITY-Windows-1.0.0.zip",
    downloadUrl: "https://github.com/wli504202-tech/Ah-yoo-Game/releases/download/v1.0.0_AI_CITY/AI-CITY-Windows-1.0.0.zip",
    size: 116461846,
    sha256: "ac0e9bd0be32d978591cf06479627b444fe25f569e393e79647763516fb9cc1a",
    htmlUrl: "https://github.com/wli504202-tech/Ah-yoo-Game/releases/tag/v1.0.0_AI_CITY",
  },
  // 舊版相容欄位；新設定請使用上面兩個欄位
  googleClientId: "",
};
