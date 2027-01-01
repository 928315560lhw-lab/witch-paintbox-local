# 离线安装（不需要 GitHub）

## Windows 上一键安装到 SillyTavern

1. 解压压缩包，得到 `witch-paintbox-local` 文件夹（这个文件就在里面）。
2. 在这个文件夹里打开 PowerShell，运行：

```powershell
powershell -ExecutionPolicy Bypass -File .\install-to-sillytavern.ps1 -SillyTavernPath "D:\bd3\SillyTavern-1.16.0"
```

把 `-SillyTavernPath` 换成你目标电脑上 SillyTavern 的根目录（里面有 `server.js` 和 `public` 的那个目录）。脚本会把整个插件复制到：

```
<SillyTavern>\public\scripts\extensions\third-party\witch-paintbox-local\
```

如果那里已经有一个旧版 `witch-paintbox-local`，脚本会先把它改名成 `witch-paintbox-local.bak-时间` 再复制，不会直接删旧数据。

3. 刷新 SillyTavern 页面。

## 手动安装（Windows / Linux / macOS / Android Termux 通用）

把 `witch-paintbox-local` 整个文件夹复制到：

```
<SillyTavern>/public/scripts/extensions/third-party/witch-paintbox-local/
```

确认里面直接有 `manifest.json`、`dist/index.js`、`style.css`、`pet/`，然后刷新酒馆页面。无需 `npm install`、无需构建、无需访问互联网。

## 三个压缩包的区别

- `with-config`：电脑/主机上的酒馆使用。内含 `private/seed-archive.json`，带着你的 DeepSeek/云端生图密钥、破限预设、世界书、锚定和本地生图配置（`127.0.0.1:8188`，手机浏览器连电脑时自动换主机名）。**只供自己用，别外传**。酒馆首次打开时会在当前浏览器自动导入一次。
- `mobile-with-config`：手机里本来就有自己的 SillyTavern（聊天/角色/配置都在手机）时使用。内容与上面相同，但私人配置里的生图地址已写成电脑的局域网地址 `http://192.168.1.105:8188`，手机酒馆调用同一 Wi‑Fi 下电脑的 ComfyUI；电脑仍需开机并运行 ComfyUI。手机原来的聊天、角色、酒馆数据不会被动。
- `no-keys`：不含 `private/seed-archive.json`，任何密钥都不会随包携带；首次打开是空白/默认配置，需要自己在画匣界面填密钥和地址，或导入你自己的配置 JSON。

## 手机本地酒馆怎么装（不靠电脑酒馆）

如果你只是把手机当浏览器，手机不用装插件：插件和 ComfyUI 跑在电脑上，手机浏览器打开 `http://<电脑局域网IP>:8000` 即可（用 `with-config` 包，电脑上已装好）。

如果你手机上**直接运行着自己的 SillyTavern 服务端**（Termux / APK 套壳 App），并且手机里有很多自己的聊天、角色和配置：

1. 用 **`witch-paintbox-local-0.2.0-local.4-mobile-with-config.zip`**。
2. Termux 版：把 zip 拷到手机 `/sdcard/Download`，在 Termux 里解压后，把 `witch-paintbox-local` 整个文件夹复制到手机酒馆的 `public/scripts/extensions/third-party/`（常见为 `~/SillyTavern/public/scripts/extensions/third-party/`；以你实际启动酒馆的目录为准）。详细命令见 `README.local.md` 的“手机上本来就有酒馆”一节。
3. APK 套壳版（如 TauriTavern）：在 App 的扩展/插件页面看是否有本地导入/从文件安装；或把解压出的 `witch-paintbox-local` 文件夹放进它的 `third-party` 扩展目录。找不到入口就把 App 名称和扩展目录截图发我。
4. 刷新手机酒馆。首次打开自动导入私人配置（DeepSeek 密钥、破限预设、世界书、锚定、生图地址）；手机原有的聊天/角色/酒馆数据不受影响。合并版用了独立扩展 ID 与独立存储命名空间，不会和原版画匣互相覆盖；为避免重复写词/重复生图，建议在手机扩展列表里禁用原来的 `st-chatu8` 和原版 `witch-paintbox`。
5. **电脑必须开机并运行 ComfyUI，手机和电脑连同一个 Wi‑Fi**，因为大模型推理仍发生在电脑上；手机只负责跑酒馆界面/浏览器逻辑。电脑 IP 变了的话，在手机画匣的“生图 API → 本地绘卷”里把 URL 改成新的 `http://<电脑IP>:8188`。

## 密钥放在哪里

- `private/seed-archive.json`：明文，仅本机/私人压缩包里有（手机专用包里是 `http://192.168.1.105:8188` 的变体）。
- 运行后保存在浏览器站点 IndexedDB（`witch-paintbox-local-settings` 等 `witch-paintbox-local-*` 库）。
- 换电脑后如果用它自带配置，确保模型文件也在（当前工作流写死本机 Qwen-Image 2512 Lightning 四件套）；否则在“生图 API → 本地绘卷”里换模型或改 `src/local-comfy.ts`。
