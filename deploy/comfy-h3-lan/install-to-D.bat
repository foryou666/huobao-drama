@echo off
setlocal
set "SRC=%~dp0"
set "DST=D:\ComfyUI_H3"
if not exist "%DST%" if exist "D:\comfy-h3" set "DST=D:\comfy-h3"
if not exist "D:\" (
  echo ERROR: D: drive not found.
  pause
  exit /b 1
)
if not exist "%DST%" mkdir "%DST%"
copy /Y "%SRC%start-channel12.bat" "%DST%\start-channel12.bat"
if errorlevel 1 (
  echo ERROR: copy start-channel12.bat failed
  pause
  exit /b 1
)
copy /Y "%SRC%comfy-h3-worker.mjs" "%DST%\comfy-h3-worker.mjs"
if errorlevel 1 (
  echo ERROR: copy comfy-h3-worker.mjs failed
  pause
  exit /b 1
)
echo.
echo OK: files copied to %DST%
echo.
echo Next:
echo  1. Keep ComfyUI running
echo  2. Save API Format workflow as %DST%\hailuo3.json
echo  3. Double-click %DST%\start-channel12.bat and keep the window open
echo.
pause
