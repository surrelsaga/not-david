; The SmartSpectra DLLs need a recent Microsoft Visual C++ 2015-2022 runtime (x64).
; Install it only when one of the files they import is missing.
!macro customInstall
  ${DisableX64FSRedirection}
  IfFileExists "$SYSDIR\vcruntime140_threads.dll" 0 vcredist
  IfFileExists "$SYSDIR\msvcp140_atomic_wait.dll" 0 vcredist
  IfFileExists "$SYSDIR\concrt140.dll" 0 vcredist
  IfFileExists "$SYSDIR\vcruntime140_1.dll" vcdone vcredist
  vcredist:
    ${EnableX64FSRedirection}
    File /oname=$PLUGINSDIR\vc_redist.x64.exe "${BUILD_RESOURCES_DIR}\vc_redist.x64.exe"
    DetailPrint "Installing Microsoft Visual C++ runtime..."
    ExecWait '"$PLUGINSDIR\vc_redist.x64.exe" /install /quiet /norestart'
  vcdone:
  ${EnableX64FSRedirection}
!macroend
