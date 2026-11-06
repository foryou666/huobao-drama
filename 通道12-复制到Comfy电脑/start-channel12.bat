@echo off
setlocal EnableExtensions
cd /d "%~dp0"

if /I not "%~1"=="INNER" (
  cmd /k "%~f0" INNER
  exit /b
)

set "LOG=%~dp0start-log.txt"
echo ==== %date% %time% ==== > "%LOG%"
echo folder=%cd% >> "%LOG%"
dir /b >> "%LOG%" 2>&1

set YINGGUANG_API_BASE=https://ai.weikuaiche.cn
set COMFY_BASE=http://127.0.0.1:8188
set COMFY_H3_WORKER_ID=lan-pc
set "COMFY_H3_WORKFLOW=%~dp0hailuo3.json"

if not exist "%~dp0comfy-h3-worker.mjs" (
  echo [ERROR] missing comfy-h3-worker.mjs in this folder
  echo [ERROR] missing comfy-h3-worker.mjs >> "%LOG%"
  echo See start-log.txt
  goto :hold
)

if not exist "%COMFY_H3_WORKFLOW%" (
  echo.
  echo [ERROR] missing hailuo3.json
  echo Save ComfyUI workflow as API Format:
  echo   %COMFY_H3_WORKFLOW%
  echo Then run this bat again. Keep ComfyUI open.
  echo [ERROR] missing hailuo3.json >> "%LOG%"
  echo See start-log.txt
  goto :hold
)

set "NODEEXE="
if exist "%ProgramFiles%\nodejs\node.exe" set "NODEEXE=%ProgramFiles%\nodejs\node.exe"
if exist "%ProgramFiles(x86)%\nodejs\node.exe" set "NODEEXE=%ProgramFiles(x86)%\nodejs\node.exe"
if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" set "NODEEXE=%LOCALAPPDATA%\Programs\nodejs\node.exe"
where node >nul 2>&1
if not errorlevel 1 set "NODEEXE=node"
if "%NODEEXE%"=="" (
  echo [ERROR] node.exe not found. Install Node.js LTS from https://nodejs.org
  echo [ERROR] node.exe not found >> "%LOG%"
  echo See start-log.txt
  goto :hold
)

echo Using NODE=%NODEEXE%
echo Using NODE=%NODEEXE% >> "%LOG%"
echo Workflow=%COMFY_H3_WORKFLOW%
echo ComfyUI should be open: %COMFY_BASE%
echo Keep this window open. Do not close it.
echo.

"%NODEEXE%" "%~dp0comfy-h3-worker.mjs"
echo.
echo node exit code=%ERRORLEVEL%
echo node exit code=%ERRORLEVEL% >> "%LOG%"
echo See start-log.txt if it failed.

:hold
echo.
echo Window will stay open. Close it yourself when done.
pause
