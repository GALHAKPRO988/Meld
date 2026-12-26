; Meld 1.5.0 and earlier were Electron apps installed with electron-builder.
; Their updater starts this installer with: --updated /S --force-run /D=<old folder>
!define ELECTRON_GUID "f1c42086-6d52-5fe5-9559-76ec5f59066d"

!macro NSIS_HOOK_PREINSTALL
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
