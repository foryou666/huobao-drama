@echo off
setlocal EnableExtensions
cd /d "%~dp0"
set YINGGUANG_API_BASE=https://ai.weikuaiche.cn
where rea-video >nul 2>&1
if errorlevel 1 (
  echo 找不到 rea-video。请先确认 rea-video --help 能在命令行运行。
  pause
  exit /b 1
)
echo 正在拉取最新拆片脚本...
curl.exe -fsSL --ssl-no-revoke -o "%~dp0rea-video-worker.mjs.new" "%YINGGUANG_API_BASE%/api/v1/ffmpeg-lan/rea-video-worker.mjs"
if errorlevel 1 (
  echo 拉取失败。
  del /q "%~dp0rea-video-worker.mjs.new" 2>nul
  pause
  exit /b 1
)
move /y "%~dp0rea-video-worker.mjs.new" "%~dp0rea-video-worker.mjs" >nul
node "%~dp0rea-video-worker.mjs"
pause
