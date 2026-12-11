1. Copy THIS WHOLE FOLDER to the Comfy PC (USB / shared disk). Any path is OK.
2. Open ComfyUI.
3. Save (API Format) the working Hailuo 3 workflow as hailuo3.json
   Put hailuo3.json inside THIS SAME folder.
4. Double-click start-channel12.bat
   Keep that black window open.

Need Node.js LTS installed. ComfyUI default: http://127.0.0.1:8188

拼接 / 裁切 / 切镜 / 抽帧（不要在服务器上转码）：
脚本地址：https://ai.weikuaiche.cn/api/v1/ffmpeg-lan/worker.mjs
拆片脚本：https://ai.weikuaiche.cn/api/v1/ffmpeg-lan/rea-video-worker.mjs
长于 30 秒的原片由 start-rea-video.bat 另开一个窗口领取。拼接窗口不要关。
同一台局域网电脑再双击 start-ffmpeg-lan.bat，窗口保持开着。
新版 bat 每次启动会自己拉上面这份脚本。旧窗口要先关掉再双击。
需要本机已安装 ffmpeg 并能在命令行直接运行。
这个窗口和通道12 的窗口可以同时开。