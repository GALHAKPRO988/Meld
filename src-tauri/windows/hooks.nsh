; Meld 1.5.0 and earlier were Electron apps installed with electron-builder.
; Their updater starts this installer with: --updated /S --force-run /D=<old folder>
!define ELECTRON_GUID "f1c42086-6d52-5fe5-9559-76ec5f59066d"

; Runs the uninstaller of an old version in another folder. It never deletes user data, and "_?="
; makes it finish before the new shortcuts, which have the same name, are created.
!macro RemoveOldMeld ROOT MODE VERB
  ReadRegStr $R0 ${ROOT} "Software\${ELECTRON_GUID}" "InstallLocation"
  ${If} $R0 != ""
  ${AndIf} $R0 != $INSTDIR
  ${AndIf} ${FileExists} "$R0\resources\app.asar"
  ${AndIf} ${FileExists} "$R0\Uninstall Meld.exe"
    !insertmacro CheckIfAppIsRunning "$R0\Meld.exe" "${PRODUCTNAME}"
    DetailPrint "Removing the previous version of Meld"
    ClearErrors
    ; Installations for all users ask for permission here. If it is denied, the old version stays.
    ExecShellWait "${VERB}" "$R0\Uninstall Meld.exe" "/S ${MODE} _?=$R0"
    ${IfNot} ${FileExists} "$R0\resources\app.asar"
      Delete "$R0\Uninstall Meld.exe"
      RMDir "$R0"
    ${EndIf}
    ClearErrors
  ${EndIf}
!macroend

!macro NSIS_HOOK_PREINSTALL
  !insertmacro RemoveOldMeld HKCU "/currentuser" "open"
  SetRegView 64
  !insertmacro RemoveOldMeld HKLM "/allusers" "runas"
  ; The same view that the installer had chosen.
  !if "${ARCH}" == "x86"
    SetRegView 32
  !endif

  ; Only when replacing the Electron version in its own folder: remove its leftovers.
  ; User data lives in %APPDATA%\meld and is never touched.
  ${If} ${FileExists} "$INSTDIR\resources\app.asar"
    !insertmacro CheckIfAppIsRunning "$INSTDIR\${MAINBINARYNAME}.exe" "${PRODUCTNAME}"
    RMDir /r "$INSTDIR\resources"
    RMDir /r "$INSTDIR\locales"
    Delete "$INSTDIR\LICENSE.electron.txt"
    Delete "$INSTDIR\LICENSES.chromium.html"
    Delete "$INSTDIR\chrome_100_percent.pak"
    Delete "$INSTDIR\chrome_200_percent.pak"
    Delete "$INSTDIR\d3dcompiler_47.dll"
    Delete "$INSTDIR\dxcompiler.dll"
    Delete "$INSTDIR\dxil.dll"
    Delete "$INSTDIR\electron_wer.dll"
    Delete "$INSTDIR\ffmpeg.dll"
    Delete "$INSTDIR\icudtl.dat"
    Delete "$INSTDIR\libEGL.dll"
    Delete "$INSTDIR\libGLESv2.dll"
    Delete "$INSTDIR\resources.pak"
    Delete "$INSTDIR\snapshot_blob.bin"
    Delete "$INSTDIR\uninstallerIcon.ico"
    Delete "$INSTDIR\v8_context_snapshot.bin"
    Delete "$INSTDIR\vk_swiftshader.dll"
    Delete "$INSTDIR\vk_swiftshader_icd.json"
    Delete "$INSTDIR\vulkan-1.dll"
    Delete "$INSTDIR\Uninstall Meld.exe"
    ReadRegStr $R0 HKCU "Software\${ELECTRON_GUID}" "InstallLocation"
    ${If} $R0 == $INSTDIR
      DeleteRegKey HKCU "Software\${ELECTRON_GUID}"
      DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${ELECTRON_GUID}"
    ${EndIf}
  ${EndIf}
!macroend

!macro NSIS_HOOK_POSTINSTALL
  ; Tauri only relaunches the app for /R; the Electron updater asks with --force-run.
  ${If} ${Silent}
    ${GetParameters} $R0
    ClearErrors
    ${GetOptions} $R0 "--force-run" $R1
    ${IfNot} ${Errors}
      nsis_tauri_utils::RunAsUser "$INSTDIR\${MAINBINARYNAME}.exe" ""
    ${EndIf}
    ClearErrors
  ${EndIf}
!macroend
