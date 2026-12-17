@echo off
setlocal EnableExtensions
cd /d "%~dp0"
set YINGGUANG_API_BASE=https://ai.weikuaiche.cn
set FFMPEG_LAN_WORKER_ID=lan-ffmpeg
where ffmpeg >nul 2>&1
if errorlevel 1 (
  echo 找不到 ffmpeg。请先安装并加入 PATH，然后再双击本文件。
  pause
  exit /b 1
)
echo 正在拉取最新脚本...
curl.exe -fsSL --ssl-no-revoke -o "%~dp0ffmpeg-lan-worker.mjs.new" "%YINGGUANG_API_BASE%/api/v1/ffmpeg-lan/worker.mjs"
if errorlevel 1 (
  echo 拉取失败，继续使用本地已有脚本。
  del /q "%~dp0ffmpeg-lan-worker.mjs.new" 2>nul
) else (
  move /y "%~dp0ffmpeg-lan-worker.mjs.new" "%~dp0ffmpeg-lan-worker.mjs" >nul
)
node "%~dp0ffmpeg-lan-worker.mjs"
pause
