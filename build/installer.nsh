; Saves the installer's own file name next to the app. A game's copy of the installer
; (Idle-Multi-Viewer-<game>-Setup-Win64.exe) makes a new hub start with only that game.
!macro customInstall
  FileOpen $0 "$INSTDIR\resources\installer-name.txt" w
  FileWrite $0 "$EXEFILE"
  FileClose $0
!macroend
