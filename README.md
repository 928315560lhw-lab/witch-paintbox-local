# 魔女画匣 · 本地绘卷（witch-paintbox-local）

把 **Elainadesne/witch-paintbox（魔女画匣）的破限预设 + 自动配图编排** 和 **st-chatu8 的本地 ComfyUI 生图能力** 合成一个 SillyTavern 扩展，日常出图完全走本机模型，不消耗云端生图额度。

> 仅本机自用。`private/seed-archive.json` 是从你导出的“含密钥和 URL”完整配置改造而来，**含明文 API 密钥**，已被 `.gitignore` 排除，不要分享或提交这个文件。

## 它怎么工作

```
酒馆新回复落盘
  → 自动调用模型 API（配置里是 DeepSeek，deepseek-flash）
  → 套用“魔女画匣预设-纯破限骨架版_HT_v6.2”（6 条头部 + 世界书 + 标签锚定 + 尾部）
  → 模型返回 [{ at, summary, prompt }]
  → 画匣按原位置插入 <img> 配图标记
  → 自动生图开关命中 → 本地绘卷画笔
  → 把 NAI 分栏/权重语法摊平成普通标签
  → POST 到本机 ComfyUI（默认 http://127.0.0.1:8188，手机访问时自动换成电脑的局域网主机名）
  → Qwen-Image 2512 + Lightning 4 步 LoRA + Chinese-Female-Anatomy LoRA 出图
  → 取回 PNG 存进画匣历史并显示在该楼层
```

- **保留自 witch-paintbox**：整套模型 API 与预设导入/世界书/标签锚定/提示词编排、配图标记插入、图库与历史、暗色桌宠、配置导入导出。
- **从 st-chatu8 移植的能力**：本地 ComfyUI 工作流生图、连接测试与错误提示（实现在 `src/local-comfy.ts`）；不再依赖 st-chatu8 的混淆代码，装一个扩展即可。本地工作流已串接本机 `Chinese-Female-Anatomy.safetensors` LoRA，强度在界面可调。
- **相对原画匣新增**：`ImageSettings.localComfy` 本地模式、ComfyUI 画笔（Qwen-Image 2512 Lightning）、首次安装的私人配置种子。

## 已预置的配置

`private/seed-archive.json` 由 `scripts/prepare-seed.mjs` 从你的导出包生成，首次在某个浏览器打开酒馆时自动导入一次（之后在界面里的修改不会被覆盖）：

| 项目 | 值 |
| --- | --- |
| 当前生图通道 | 魔女画匣的 `novelai` 档位 + `localComfy: true`（界面显示为“本地绘卷 · ComfyUI”） |
| ComfyUI 地址 | `http://127.0.0.1:8188`，无需密钥 |
| 本地模型工作流 | `qwen_image_2512_fp8_e4m3fn.safetensors` + `Qwen-Image-2512-Lightning-4steps-V1.0-bf16.safetensors` + `Chinese-Female-Anatomy.safetensors`（默认强度 0.8，可在生图 API 页面调 0～2，0 为关闭；训练触发词 `zl_cnvulva_v1`）+ `Qwen2.5-VL-7B-Instruct-UD-Q4_K_XL.gguf` + `qwen_image_vae.safetensors` |
| 默认画幅/参数 | 1024×1024，4 步，CFG 1.0，Euler，simple，种子 -1（随机） |
| 模型 API | 你的 DeepSeek 自定义接口、密钥、`deepseek-flash`（原样保留） |
| 破限预设 | `魔女画匣预设-纯破限骨架版_HT_v6.2`（NAI 档位），挂载两本世界书 |
| 角色锚定 / 世界书 | 13 个角色锚定、2 本世界书（共 41 条）原样保留 |
| 使用偏好 | 回复后自动写 Tag = 开；新标记自动出图 = 开；间隔 1 秒；并发 1 |
| 云端生图连接 | 你导出包里的 NAI / GPT 连接及密钥仍保留在各自档位，切回即可用；当前不调用它们 |

> 说明：破限预设本身是 NAI 标签语法。本地绘卷会先按画匣的 NAI 流程解析 `全局 | 角色` 分栏与 `~` 负面，再把 `1.2::tag::`、`-3::tag::`、`{tag}` 摊平成 Qwen 能读的普通文本；被 `-权重` 抑制的 tag 会移到负面词。云端 NAI 通道不受影响。

## 安装位置

已复制到：

```
D:\bd3\SillyTavern-1.16.0\public\scripts\extensions\third-party\witch-paintbox-local\
```

刷新 SillyTavern 页面（或在“扩展”里确认“魔女画匣 · 本地绘卷”已启用）。本扩展不依赖 `st-chatu8` 或原版 `witch-paintbox`，安装时已把两者停用并备份（见文末“安装时做的变更”）。

## 手机怎么用（不用在手机上装插件）

手机只是浏览器客户端：**插件装在电脑的 SillyTavern 里，手机访问电脑的页面即可**。已为你配好：

1. 电脑的 SillyTavern 已开启局域网监听（`config.yaml`：`listen: true`）并放行私有网段白名单（`192.168.0.0/16`、`10.0.0.0/8`、`172.16.0.0/12`）。原来的 `config.yaml` 备份在 `D:\bd3\SillyTavern-1.16.0\config.yaml.bak-witch-local-mobile-20270101`。
2. 电脑的 ComfyUI 已改为 `--listen 0.0.0.0 --port 8188`，并带 `--enable-cors-header *`；Windows 防火墙已有 `ComfyUI 8188 (LAN)` 规则，仅允许本地子网（`LocalSubnet`）。`D:\node.exe` 也已有 Node.js 入站规则，端口 8000 已放行。
3. 手机连**和电脑同一个 Wi‑Fi**，在手机浏览器地址栏打开：

   ```
   http://192.168.1.105:8000
   ```

   如果电脑的局域网 IP 以后变了，在电脑上执行 `ipconfig` 看“以太网 2”的 IPv4 地址，换成新的即可。
4. 手机第一次打开时，合并版扩展会自动把随插件附带的私人配置导入到手机浏览器（和电脑一样只导一次），所以手机上**不需要重新配置密钥、预设、世界书**；生图地址框里仍写 `127.0.0.1:8188` 也不用改——手机页面会把回环地址自动替换成当前访问的主机地址（这里是 `192.168.1.105`）。原理：`src/local-comfy.ts` 的 `resolveLocalComfyBaseUrl()`。
5. 手机要生图时，请保持屏幕常亮，第一次可能要等电脑把模型载入显存；手机只是轮询电脑上的 ComfyUI。手机上的图片历史存在手机浏览器自己的 IndexedDB 里。

安全提醒：家里 Wi‑Fi 和电脑必须在同一可信局域网；不要在公共 Wi‑Fi 上这样开放。当前没有设置酒馆登录密码，但白名单只放行私有网段，公网不能直接访问。若以后要外网用，推荐装 Tailscale 组网（电脑和手机同一 tailnet），手机访问 `http://<电脑的Tailscale地址>:8000`，并把该地址网段加入白名单；不要把 8000/8188 直接端口映射到公网。

### 手机上本来就有酒馆（手机本地酒馆，保留手机里的聊天/角色/配置）

如果手机自己跑着 SillyTavern（比如 Termux 版或某个手机 App），想把合并版插件直接装进**手机里这份酒馆**，而不是用手机浏览器连电脑酒馆：

1. 用 **`witch-paintbox-local-0.2.0-local.4-mobile-with-config.zip`**（见下节）。这个手机专用包的私人配置种子已把本地生图地址改成电脑的局域网 ComfyUI：`http://192.168.1.105:8188`。手机酒馆仍用手机自己的聊天/角色/世界书数据，只是写配图词时走 DeepSeek、生图时走同一 Wi‑Fi 下电脑的 ComfyUI；**电脑需要开机、ComfyUI 需要运行，手机和电脑连同一个 Wi‑Fi**。
2. 把压缩包里的 `witch-paintbox-local` 文件夹放进手机酒馆的 `public/scripts/extensions/third-party/` 目录：
   - Termux 典型路径：`~/SillyTavern/public/scripts/extensions/third-party/`（也常见 `~/.sillytavern`、`/data/data/com.termux/files/home/SillyTavern`，以你启动酒馆时所在的目录为准）。
   - 在 Termux 里可以把 zip 放到 `/sdcard/Download`，执行：

     ```bash
     pkg install unzip -y        # 如果还没装
     termux-setup-storage        # 授权访问手机存储（弹窗点允许）
     mkdir -p /tmp/wp && unzip -o /sdcard/Download/witch-paintbox-local-0.2.0-local.4-mobile-with-config.zip -d /tmp/wp
     mkdir -p ~/SillyTavern/public/scripts/extensions/third-party
     cp -r /tmp/wp/witch-paintbox-local ~/SillyTavern/public/scripts/extensions/third-party/
     ```

     刷新手机酒馆页面。若你的 SillyTavern 目录不叫 `~/SillyTavern`，把上面路径换成实际路径。
3. 手机版如果是 APK 套壳（例如 TauriTavern 等），扩展目录位置由 App 决定：在它的“扩展/插件”页面找“从本地文件安装/导入扩展”，或把本包解压出的 `witch-paintbox-local` 文件夹拷到它的 `third-party` 目录。若找不到入口，把 App 名称和扩展目录截图发我，我按那个版本再适配。
4. 合并版已经改用**独立扩展 ID `witch-paintbox-local`** 和独立 IndexedDB 命名空间（`witch-paintbox-local-*`），不会因为手机里还留着原版 `witch-paintbox` 而启动失败，也不会覆盖原版画匣/插件的数据；手机里原来的聊天、角色卡、酒馆设置也不会被动。不过**为避免两套插件同时自动写词/重复生图**，装好后请在手机酒馆的扩展列表里禁用原来的 `st-chatu8` 和原版 `witch-paintbox`（只禁用，不用删数据）。
5. 手机第一次打开后会自动把随包配置导入到手机浏览器；若手机酒馆换了域名/端口或清了站点数据，可以重新导入。以后电脑局域网 IP 变了：在手机画匣“生图 API → 本地绘卷”把服务 URL 改成新的 `http://<电脑新IP>:8188`，或重新生成一份移动种子包。

## 不靠 GitHub 安装到其他设备

发行压缩包在 `D:\ns工作区\releases\`：

- `witch-paintbox-local-0.2.0-local.4-with-config.zip`：**电脑作为酒馆主机时使用**，含私人配置和密钥（`private/seed-archive.json`，生图地址 `127.0.0.1:8188`，手机浏览器连电脑时自动跟随主机名），仅自己用，不要外传。
- `witch-paintbox-local-0.2.0-local.4-mobile-with-config.zip`：**手机里本来就有酒馆时使用**，含同一套私人配置，但生图地址预填为 `http://192.168.1.105:8188`，供手机本地酒馆调用同一 Wi‑Fi 下电脑的 ComfyUI。
- `witch-paintbox-local-0.2.0-local.4-no-keys.zip`：不含密钥/种子，用于先干净安装，之后在界面里导入你自己的配置或填写密钥。

离线安装（其他 Windows 电脑/新的酒馆）：

1. 把对应压缩包拷过去并解压，得到 `witch-paintbox-local` 文件夹。
2. 把这个文件夹整个复制到 `<你的SillyTavern目录>\public\scripts\extensions\third-party\` 下（最终路径形如 `...\third-party\witch-paintbox-local\manifest.json`）。
3. 刷新 SillyTavern 页面。若用 `with-config` 包，首次打开自动导入私人配置（本机需有相同路径的 ComfyUI 模型，或在界面里改成本机可用的模型/工作流/地址）。
4. 整个安装过程不需要访问 GitHub，也不需要 `git clone`。

也可以在解压目录里运行一键安装脚本（Windows）：

```powershell
powershell -ExecutionPolicy Bypass -File .\install-to-sillytavern.ps1 -SillyTavernPath "D:\bd3\SillyTavern-1.16.0"
```

如果 SillyTavern 本身跑在 Android Termux 上：把 `witch-paintbox-local` 文件夹拷到 `~/SillyTavern/public/scripts/extensions/third-party/`；插件是纯前端 ES 模块，无需编译。但 Termux 本机一般没有那套 ComfyUI 模型，请在画匣“生图 API”里把服务 URL 改成局域网里电脑的 `http://192.168.1.105:8188`（或其它可达地址）。普通用法（电脑跑酒馆 + ComfyUI，手机当浏览器）不需要这一步。

## 本地 ComfyUI

扩展只负责调用，不会替你启动 ComfyUI。当前已在后台启动并验证可出图：

```powershell
Start-Process -FilePath 'D:\AI\venv\Scripts\python.exe' `
  -ArgumentList 'main.py','--enable-manager','--use-pytorch-cross-attention','--disable-smart-memory','--enable-cors-header','*','--listen','0.0.0.0','--port','8188' `
  -WorkingDirectory 'D:\AI\ComfyUI' -WindowStyle Hidden `
  -RedirectStandardOutput 'D:\AI\ComfyUI\witch-local.out.log' `
  -RedirectStandardError  'D:\AI\ComfyUI\witch-local.err.log'
```

`--enable-cors-header *` 必须带上，否则酒馆页面直连 ComfyUI 会被浏览器 CORS 拦住；`--listen 0.0.0.0` 是手机通过局域网访问所必需。首次加载模型约 1 分钟，之后一张 1024×1024 四步图约 20–65 秒（取决于是否已换入显存）。

换模型 / 换工作流：改 `src/local-comfy.ts` 里的 `LOCAL_COMFY_WORKFLOW` 与 `buildLocalComfyWorkflow()`，然后 `npm run build`。

## 界面里怎么调

- 点画匣悬浮球/“绘” → **生图 API**：当前应显示“本地绘卷 · ComfyUI”，地址框里是 `http://127.0.0.1:8188`。画幅、步数、提示词引导强度（CFG）、采样器、种子都可以改；步数上限在代码里限制为 12（Lightning 4 步模型建议保持 4、CFG 1.0）。
- **模型 API**：DeepSeek 连接与破限预设都在这里，可改提示词、温度、最大输出等。每轮自动写 Tag 会消耗 DeepSeek 额度；不想自动写词可在偏好里关掉“回复后自动写 Tag”，仍可手动点悬浮球里的“AI生图”。
- **使用偏好**：自动写 Tag、自动出图、并发数、留存天数等；导出/导入也在这一页。
- 若想重新跑一次种子导入：在浏览器控制台执行 `localStorage.removeItem('witch-paintbox-local:seeded:v2')` 后刷新（会覆盖画匣里已有的设置/锚定/世界书为种子内容，谨慎）。

## 密钥与存储

- **模型 API 密钥**、云端生图密钥：保存在浏览器站点的 IndexedDB（`witch-paintbox-local-settings`）里，与原版画匣分开；另有一份明文在 `private/seed-archive.json` 用于首次导入。
- 破限预设、世界书、锚定库：同上。生成图历史保存在浏览器 IndexedDB（`witch-paintbox-local-image-history`），不随配置导出。
- 若换浏览器/清站点数据：重开页面会再次从种子导入基础配置（或手动导入你自己的 JSON）。

## 开发与验证

```powershell
cd D:\ns工作区\witch-paintbox-local
npm install          # 仅 typescript
npm run build        # tsc -> dist/
node tests\local-comfy.test.mjs   # 工作流构造、摊平、mock ComfyUI 排队/轮询/取图/报错
node tests\local-seed.test.mjs    # 种子 JSON 校验：破限预设、密钥存在、本地通道接线
```

- 真实链路已用 `generateLocalComfyImage()` 对本机 ComfyUI 出过 1024×1024 PNG，见 `D:\ns工作区\_research\local-comfy-test.png`。
- 原始上游源码保留在 `D:\ns工作区\_research\witch-paintbox`（未改动），本目录是改造后的可分发版本。
- 没有创建任何 git 提交。

## 安装时做的变更（可回滚）

- 你电脑里原有的 `st-chatu8` 和原版 `witch-paintbox`（23:31 刚装进酒馆的那份）没有删除，而是移到了：

  ```
  D:\bd3\SillyTavern-1.16.0\backups\disabled-extensions-before-local-merge\
  ```

  这样刷新页面后只有合并版在运行，不会两套扩展抢同一个面板 ID 或重复生图。要回滚：把需要的文件夹移回 `public\scripts\extensions\third-party\`，并移走 `witch-paintbox-local`。
- 合并版现在使用独立扩展 ID `witch-paintbox-local` 与独立存储命名空间（IndexedDB `witch-paintbox-local-*`、设置键 `witch-paintbox-local:*`），不会和原版画匣抢面板 ID，也不会覆盖原版的配置/角色图/图片历史。电脑上仍把原版移走，是为了避免原版和合并版同时响应回复、重复生图。
- ComfyUI 已用 `--enable-cors-header * --listen 0.0.0.0` 重启并保持运行（端口 8188，仅防火墙 LocalSubnet 可入）；SillyTavern 已用 `listen: true` 重启（端口 8000，白名单限私有网段）。重启电脑后按上面命令重新启动 ComfyUI，并照常用 `Start.bat` 启动酒馆即可。

## 已知限制

- 本地绘卷每次产出一张、不支持云端 NAI 的 Vibe / Precise 参考图与角色参考图；本地模式界面已隐藏 NAI 高级参考入口。
- 工作流文件名写死为本机已装的 Qwen-Image 2512 Lightning 四件套；换模型需改 `src/local-comfy.ts` 并重新构建。
- `自动写 Tag` 依赖魔女画匣自带的酒馆事件监听（`eventSource.makeLast`、酒馆助手 `generate` 事件等）；只支持能提供这些事件的原生酒馆主聊天，独立四方前端不在保证范围。
- 浏览器直连 ComfyUI，需允许跨域；默认配置写 `127.0.0.1:8188`，电脑上直接用本机，手机通过局域网 IP 打开时自动跟随页面主机名。若手机仍连不上，检查手机与电脑是否同一 Wi‑Fi、Windows 防火墙、以及 ComfyUI 是否监听 `0.0.0.0`。
