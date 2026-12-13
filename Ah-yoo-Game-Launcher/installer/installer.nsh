; Ah yoo~ Game 安裝器流程：
; 1. 為自己安裝 / 所有人（electron-builder multiUser 頁）
; 2. 安裝路徑（MUI 目錄頁）
; 3. 檢查 download 是否已有下載檔案：移除全部 / 保留儲存檔案
; 4. 安裝網頁版 / 應用程式版
; 5. 安裝中（開始前自動關閉正在運行的舊啟動器）
; 6. 安裝成功後可開啟 Ah yoo~ Game Launcher，並建立桌面捷徑
!include "nsDialogs.nsh"
!include "LogicLib.nsh"

!ifndef BUILD_UNINSTALLER
Var AhyooInstallMode
Var AhyooDownloadChoice
Var AhyooEffectiveDir
Var AhyooRadioExe
Var AhyooRadioWeb
Var AhyooRadioRemove
Var AhyooRadioKeep
Var AhyooDialog
Var AhyooAutoDeleteInstaller

!macro customInit
  StrCpy $AhyooInstallMode "exe"
  StrCpy $AhyooDownloadChoice "keep"
  StrCpy $AhyooAutoDeleteInstaller "0"
  ${GetParameters} $R0
  ${GetOptions} $R0 "--ahyoo-auto-delete-installer" $R1
  ${IfNot} ${Errors}
    StrCpy $AhyooAutoDeleteInstaller "1"
  ${EndIf}
!macroend

; 安裝檢查時自動關閉舊啟動器，不再跳「有其他程式正在運行」要使用者手動處理。
; 安裝程式本身叫 Ah-yoo-Game-Setup-*.exe，不會被這個指令關閉。
!macro customCheckAppRunning
  DetailPrint "檢查並自動關閉正在運行的 Ah yoo~ Game Launcher…"
  nsExec::Exec `"$SYSDIR\cmd.exe" /c taskkill /f /im "${APP_EXECUTABLE_FILENAME}" >nul 2>&1`
  Pop $0
  Sleep 900
!macroend

!macro customPageAfterChangeDir
  Page custom AhyooDownloadPageCreate AhyooDownloadPageLeave
  Page custom AhyooModePageCreate AhyooModePageLeave
!macroend

Function AhyooResolveEffectiveDir
  StrCpy $0 $INSTDIR "" -11
  ${If} $0 != "${APP_FILENAME}"
    StrCpy $AhyooEffectiveDir "$INSTDIR\${APP_FILENAME}"
  ${Else}
    StrCpy $AhyooEffectiveDir $INSTDIR
  ${EndIf}
FunctionEnd

Function AhyooDownloadPageCreate
  Call AhyooResolveEffectiveDir

  ; download 不存在或裡面沒有檔案時，直接跳到下一步。
  ${IfNot} ${FileExists} "$AhyooEffectiveDir\download\*.*"
    Abort
  ${EndIf}

  StrCpy $9 "0"
  FindFirst $2 $3 "$AhyooEffectiveDir\download\*.*"
  AhyooDownloadFindLoop:
    ${If} $3 == ""
      Goto AhyooDownloadFindDone
    ${EndIf}
    ${If} $3 != "."
    ${AndIf} $3 != ".."
      StrCpy $9 "1"
      Goto AhyooDownloadFindDone
    ${EndIf}
    FindNext $2 $3
    Goto AhyooDownloadFindLoop
  AhyooDownloadFindDone:
  FindClose $2
  ${If} $9 == "0"
    Abort
  ${EndIf}

  ${If} $AhyooDownloadChoice == ""
    StrCpy $AhyooDownloadChoice "keep"
  ${EndIf}

  nsDialogs::Create 1018
  Pop $AhyooDialog
  ${If} $AhyooDialog == error
    Abort
  ${EndIf}

  ${NSD_CreateLabel} 0 0 100% 36u "檢查到 download 資料夾已有下載檔案。是否移除現在的檔案，重新下載？"
  Pop $0
  CreateFont $1 "Microsoft JhengHei" 13 700
  SendMessage $0 ${WM_SETFONT} $1 1

  ${NSD_CreateRadioButton} 10u 48u 100% 16u "移除全部"
  Pop $AhyooRadioRemove
  ${NSD_CreateLabel} 26u 66u 95% 28u "刪除 download 裡目前的遊戲與更新下載檔案，之後需要時重新下載。"
  Pop $0

  ${NSD_CreateRadioButton} 10u 108u 100% 16u "保留儲存檔案（推薦）"
  Pop $AhyooRadioKeep
  ${NSD_CreateLabel} 26u 126u 95% 28u "保留 download 裡已下載的遊戲與更新檔案，只更新啟動器本身。"
  Pop $0

  ${If} $AhyooDownloadChoice == "remove"
    ${NSD_Check} $AhyooRadioRemove
  ${Else}
    ${NSD_Check} $AhyooRadioKeep
  ${EndIf}

  nsDialogs::Show
FunctionEnd

Function AhyooDownloadPageLeave
  ${NSD_GetState} $AhyooRadioRemove $0
  ${If} $0 == ${BST_CHECKED}
    StrCpy $AhyooDownloadChoice "remove"
  ${Else}
    StrCpy $AhyooDownloadChoice "keep"
  ${EndIf}
FunctionEnd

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

  ${NSD_CreateRadioButton} 10u 34u 100% 16u "應用程式版（完整啟動器，推薦）"
  Pop $AhyooRadioExe
  ${NSD_CreateLabel} 26u 52u 95% 28u "安裝桌面啟動器程式，有專屬視窗、下載進度、自動安裝與更新動畫，體驗最完整。"
  Pop $0

  ${NSD_CreateRadioButton} 10u 92u 100% 16u "網頁版（輕量，用瀏覽器開啟）"
  Pop $AhyooRadioWeb
  ${NSD_CreateLabel} 26u 110u 95% 28u "只保留網頁介面檔案，桌面捷徑會用預設瀏覽器開啟，佔用空間最小。"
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
  ${If} $AhyooDownloadChoice == "remove"
    DetailPrint "移除 download 裡目前的下載檔案…"
    RMDir /r "$INSTDIR\download"
  ${Else}
    DetailPrint "保留 download 裡的儲存檔案…"
  ${EndIf}
  CreateDirectory "$INSTDIR\download"

  ${If} $AhyooInstallMode == "web"
    DetailPrint "安裝網頁版：移除桌面程式，保留網頁介面…"
    ; 移除 Electron 執行檔與資源（保留 Uninstaller、download 與 resources\web）
    Delete "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
    Delete "$INSTDIR\*.dll"
    Delete "$INSTDIR\*.pak"
    Delete "$INSTDIR\*.bin"
    Delete "$INSTDIR\*.dat"
    Delete "$INSTDIR\resources\app.asar"
    Delete "$INSTDIR\resources\elevate.exe"
    RMDir /r "$INSTDIR\locales"
    RMDir /r "$INSTDIR\resources\app.asar.unpacked"
    ; 桌面與開始功能表捷徑改指向網頁版 index.html（用預設瀏覽器開啟）
    CreateShortCut "$newDesktopLink" "$INSTDIR\resources\web\index.html" "" "$WINDIR\System32\shell32.dll" 14 "" "" "Ah yoo~ Game 網頁版"
    CreateShortCut "$newStartMenuLink" "$INSTDIR\resources\web\index.html" "" "$WINDIR\System32\shell32.dll" 14 "" "" "Ah yoo~ Game 網頁版"
    StrCpy $launchLink "$newDesktopLink"
  ${Else}
    DetailPrint "安裝應用程式版：完整啟動器"
    ; 明確建立桌面與開始功能表捷徑，完成頁勾選後可直接開啟啟動器。
    CreateShortCut "$newDesktopLink" "$INSTDIR\${APP_EXECUTABLE_FILENAME}" "" "$INSTDIR\${APP_EXECUTABLE_FILENAME}" 0 "" "" "Ah yoo~ Game Launcher"
    CreateShortCut "$newStartMenuLink" "$INSTDIR\${APP_EXECUTABLE_FILENAME}" "" "$INSTDIR\${APP_EXECUTABLE_FILENAME}" 0 "" "" "Ah yoo~ Game Launcher"
    StrCpy $launchLink "$newDesktopLink"
  ${EndIf}

  ; 只有啟動器自動更新時才刪除安裝檔；使用者手動下載安裝時保留檔案。
  ; 安裝檔位於 Windows「下載」資料夾，安裝程式結束後由背景指令刪除。
  ${If} $AhyooAutoDeleteInstaller == "1"
    DetailPrint "安裝完成後將自動刪除 Windows「下載」資料夾裡的更新安裝檔…"
    FileOpen $0 "$TEMP\ahyoo-delete-launcher-update.cmd" w
    FileWrite $0 "@echo off$\r$\n"
    FileWrite $0 "for /l %%i in (1,1,900) do ($\r$\n"
    FileWrite $0 "del /f /q $\"$EXEPATH$\" >nul 2>&1$\r$\n"
    FileWrite $0 "if not exist $\"$EXEPATH$\" exit$\r$\n"
    FileWrite $0 "ping -n 3 127.0.0.1 >nul$\r$\n"
    FileWrite $0 ")$\r$\n"
    FileClose $0
    Exec `"$SYSDIR\cmd.exe" /c start "" /min "$TEMP\ahyoo-delete-launcher-update.cmd"`
  ${EndIf}
!macroend
!endif ; BUILD_UNINSTALLER
