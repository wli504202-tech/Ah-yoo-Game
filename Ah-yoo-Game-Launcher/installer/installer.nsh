; Ah yoo~ Game 安裝器自訂頁：選擇 EXE 版 / 網頁版
; 安裝路徑選擇由 package.json 的 allowToChangeInstallationDirectory 提供（目錄頁）
!include "nsDialogs.nsh"
!include "LogicLib.nsh"

!ifndef BUILD_UNINSTALLER
Var AhyooInstallMode
Var AhyooRadioExe
Var AhyooRadioWeb
Var AhyooDialog

!macro customInit
  StrCpy $AhyooInstallMode "exe"
!macroend

!macro customPageAfterChangeDir
  Page custom AhyooModePageCreate AhyooModePageLeave
!macroend

Function AhyooModePageCreate
  ${If} $AhyooInstallMode == ""
    StrCpy $AhyooInstallMode "exe"
  ${EndIf}
  nsDialogs::Create 1018
  Pop $AhyooDialog
  ${If} $AhyooDialog == error
    Abort
  ${EndIf}

  ${NSD_CreateLabel} 0 0 100% 24u "請選擇要安裝的版本："
  Pop $0
  CreateFont $1 "Microsoft JhengHei" 13 700
  SendMessage $0 ${WM_SETFONT} $1 1

  ${NSD_CreateRadioButton} 10u 34u 100% 16u "EXE 版（完整啟動器，推薦）"
  Pop $AhyooRadioExe
  ${NSD_CreateLabel} 26u 52u 95% 28u "安裝桌面啟動器程式，有專屬視窗、下載進度與更新彈窗，體驗最完整。"
  Pop $0

  ${NSD_CreateRadioButton} 10u 92u 100% 16u "網頁版（輕量，用瀏覽器開啟）"
  Pop $AhyooRadioWeb
  ${NSD_CreateLabel} 26u 110u 95% 28u "只保留網頁介面檔案，桌面捷徑會用預設瀏覽器開啟，佔用空間最小，功能相同。"
  Pop $0

  ${If} $AhyooInstallMode == "web"
    ${NSD_Check} $AhyooRadioWeb
  ${Else}
    ${NSD_Check} $AhyooRadioExe
  ${EndIf}

  nsDialogs::Show
FunctionEnd

Function AhyooModePageLeave
  ${NSD_GetState} $AhyooRadioWeb $0
  ${If} $0 == ${BST_CHECKED}
    StrCpy $AhyooInstallMode "web"
  ${Else}
    StrCpy $AhyooInstallMode "exe"
  ${EndIf}
FunctionEnd

!macro customInstall
  ${If} $AhyooInstallMode == "web"
    DetailPrint "安裝網頁版：移除桌面程式，保留網頁介面…"
    ; 移除 Electron 執行檔與資源（保留 Uninstaller 與 resources\web）
    Delete "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
    Delete "$INSTDIR\*.dll"
    Delete "$INSTDIR\*.pak"
    Delete "$INSTDIR\*.bin"
    Delete "$INSTDIR\*.dat"
    Delete "$INSTDIR\resources\app.asar"
    Delete "$INSTDIR\resources\elevate.exe"
    RMDir /r "$INSTDIR\locales"
    RMDir /r "$INSTDIR\resources\app.asar.unpacked"
    ; 捷徑改指向網頁版 index.html（用預設瀏覽器開啟）
    CreateShortCut "$newDesktopLink" "$INSTDIR\resources\web\index.html" "" "$WINDIR\System32\shell32.dll" 14 "" "" "Ah yoo~ Game 網頁版"
    CreateShortCut "$newStartMenuLink" "$INSTDIR\resources\web\index.html" "" "$WINDIR\System32\shell32.dll" 14 "" "" "Ah yoo~ Game 網頁版"
    StrCpy $launchLink "$newDesktopLink"
  ${Else}
    DetailPrint "安裝 EXE 版：完整啟動器"
  ${EndIf}
!macroend
!endif ; BUILD_UNINSTALLER
