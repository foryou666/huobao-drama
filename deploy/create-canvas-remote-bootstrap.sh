#!/bin/bash
# 在服务器上执行：隔离安装创作画布。绝不写入短剧 data。
set -euo pipefail

REMOTE_DIR="${REMOTE_DIR:-/opt/huobao-canvas}"
DRAMA_APP="${DRAMA_APP:-/opt/hongguoduanju}"
CANVAS_PORT="${CANVAS_PORT:-16812}"
UPLOAD="/tmp/create-canvas-upload"

echo "[1] 安全检查"
test -d "$DRAMA_APP/data"
test -d "$UPLOAD"
# 禁止画布目录与短剧目录相同
if [ "$REMOTE_DIR" = "$DRAMA_APP" ]; then
  echo "FATAL: REMOTE_DIR 不能等于短剧目录"
  exit 1
fi
mkdir -p "$REMOTE_DIR/web-dist" "$REMOTE_DIR/server" "$REMOTE_DIR/data"

echo "[2] 安装到 $REMOTE_DIR（不碰 $DRAMA_APP）"
find "$REMOTE_DIR/web-dist" -mindepth 1 -maxdepth 1 -exec rm -rf {} +
cp -a "$UPLOAD/web-dist/." "$REMOTE_DIR/web-dist/"
rm -rf "$REMOTE_DIR/server/src"
mkdir -p "$REMOTE_DIR/server"
cp -a "$UPLOAD/server/." "$REMOTE_DIR/server/"
install -m 644 "$UPLOAD/huobao-canvas.service" /etc/systemd/system/huobao-canvas.service
cp "$UPLOAD/nginx-create-canvas.snippet.conf" "$REMOTE_DIR/nginx-create-canvas.snippet.conf"

echo "[3] 启动独立进程 huobao-canvas"
systemctl daemon-reload
systemctl enable huobao-canvas.service
systemctl restart huobao-canvas.service
sleep 2
systemctl is-active huobao-canvas.service
curl -sS -m 5 -o /dev/null -w "canvas_health:%{http_code}\n" "http://127.0.0.1:${CANVAS_PORT}/api/healthz"

echo "[4] nginx 追加 location（备份后注入，reload 不重启短剧）"
NGX=""
for cand in \
  /etc/nginx/sites-enabled/ai.weikuaiche.cn \
  /etc/nginx/sites-available/ai.weikuaiche.cn \
  /etc/nginx/conf.d/ai.weikuaiche.cn.conf
do
  if [ -f "$cand" ]; then NGX="$cand"; break; fi
done
if [ -z "$NGX" ]; then
  NGX=$(grep -RIl "server_name[[:space:]]\+ai.weikuaiche.cn" /etc/nginx 2>/dev/null | head -n1 || true)
fi

if [ -z "$NGX" ]; then
  echo "WARN: 未找到 nginx 站点文件，snippet 已放到 $REMOTE_DIR/nginx-create-canvas.snippet.conf，请手工合并"
else
  BAK="$NGX.bak.create-canvas.$(date +%Y%m%d%H%M%S)"
  cp -a "$NGX" "$BAK"
  echo "nginx backup: $BAK"
  python3 - "$NGX" "$UPLOAD/nginx-create-canvas.snippet.conf" <<'PY'
import re, sys
from pathlib import Path
ngx_path = Path(sys.argv[1])
snippet = Path(sys.argv[2]).read_text()
text = ngx_path.read_text()
pat = re.compile(
    r"# --- BEGIN create-canvas \(auto\) ---.*?# --- END create-canvas \(auto\) ---\n?",
    re.S,
)
block = snippet.rstrip() + "\n"
if pat.search(text):
    text = pat.sub(block, text)
else:
    m = re.search(r"(\n\s*location\s+/\s*\{)", text)
    if not m:
        raise SystemExit("cannot find 'location / {' to inject before")
    text = text[: m.start()] + "\n" + block + text[m.start() :]
ngx_path.write_text(text)
print("nginx updated:", ngx_path)
PY
  nginx -t
  systemctl reload nginx
  echo "nginx reloaded OK"
fi

echo "[5] 短剧主服务应仍在跑（本脚本未 systemctl restart hongguoduanju）"
systemctl is-active hongguoduanju || echo "WARN: hongguoduanju not active?"
curl -sS -m 5 -o /dev/null -w "drama_health:%{http_code}\n" http://127.0.0.1:5679/api/v1/health || true
ls -ld "$DRAMA_APP/data" "$REMOTE_DIR/data"

echo "[6] 冒烟"
curl -sS -m 8 -o /dev/null -w "page:%{http_code}\n" "https://ai.weikuaiche.cn/create-canvas/" || true
curl -sS -m 5 -o /dev/null -w "api:%{http_code}\n" "https://ai.weikuaiche.cn/create-canvas-api/healthz" || true
echo DONE
