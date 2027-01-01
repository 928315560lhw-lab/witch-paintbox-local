# 魔女画匣 · 本地绘卷（witch-paintbox-local）

SillyTavern third-party extension that combines **witch-paintbox's jailbreak prompt preset / auto illustration pipeline** with a **local ComfyUI image brush** (the local-generation capability ported from st-chatu8 into the same TypeScript extension).

> This public repository contains **no API keys, no private configuration, no character data, and no image history**. Use the no-keys package below and fill in your own API keys and ComfyUI settings.

## Download / 下载

The installable bundle is in this repository:

- `witch-paintbox-local-0.2.0-local.4-no-keys.zip` (about 1.7 MB, source + built `dist/` + offline installer, no keys)

Direct download link:

```
https://github.com/928315560lhw-lab/witch-paintbox-local/raw/main/witch-paintbox-local-0.2.0-local.4-no-keys.zip
```

## What it does

- Keeps witch-paintbox's model API + preset arrangement, worldbooks, tag anchors, insertion-point validation, `<img>` marker writing, gallery/history and pet.
- Adds a local ComfyUI brush using the workflow installed beside SillyTavern:
  - Qwen-Image-2512 (`qwen_image_2512_fp8_e4m3fn.safetensors`)
  - Lightning 4-step LoRA (`Qwen-Image-2512-Lightning-4steps-V1.0-bf16.safetensors`)
  - `Chinese-Female-Anatomy.safetensors` (optional strength 0–2, default 0.8, 0 disables; training trigger `zl_cnvulva_v1`)
  - Qwen2.5-VL GGUF text encoder + Qwen-Image VAE
- Automatic flow: new AI reply → model API writes illustration JSON using the imported preset → markers are inserted into the reply → local ComfyUI renders each prompt → image shown in the chat and saved to extension history.
- Local mode converts NAI column / weight syntax from the preset into plain tags for the Qwen text encoder.
- Hostname-aware ComfyUI endpoint: when the page is opened through the PC's LAN hostname, a loopback endpoint (`127.0.0.1`) follows the page hostname automatically.

## Install (no GitHub clone needed)

1. Download the zip above and extract it to get the `witch-paintbox-local` folder.
2. Copy that folder into your SillyTavern installation:

   ```
   <SillyTavern>/public/scripts/extensions/third-party/witch-paintbox-local/
   ```

   Make sure `manifest.json`, `dist/index.js`, `style.css`, `pet/` are directly inside it.
3. Refresh SillyTavern. Enable **魔女画匣 · 本地绘卷** in the extensions list.
4. Open the paintbox panel → 生图 API. The image URL is blank in this public keyless package: point it to your ComfyUI (for example `http://127.0.0.1:8188` on the same PC, or `http://<PC-LAN-IP>:8188` from a phone-local SillyTavern). On Windows you can run the included installer instead:

   ```powershell
   powershell -ExecutionPolicy Bypass -File .\install-to-sillytavern.ps1 -SillyTavernPath "D:\bd3\SillyTavern-1.16.0"
   ```

5. Fill in your own model API key/preset/anchors in the panel, or import your own witch-paintbox export. No keys or personal data are bundled here.

### ComfyUI launch flags

For a LAN phone browser or a phone-local SillyTavern calling this PC's ComfyUI, ComfyUI needs CORS and LAN listening:

```
main.py --enable-manager --use-pytorch-cross-attention --disable-smart-memory --enable-cors-header * --listen 0.0.0.0 --port 8188
```

The workflow file names are constants in `src/local-comfy.ts`; change them there and run `npm run build` if your local models differ.

## Build / test

```powershell
npm install
npm run build
npm test
```

The seed-related tests look for private archive files that are intentionally absent from this public repository; use the full local development tree for those. Workflow, LoRA, prompt flattening and local ComfyUI client tests run from `dist/`.

## Credits

- Upstream: Elainadesne/witch-paintbox (魔女画匣) and damoshen123/st-chatu8.
- Local merged fork: 0.2.0-local.4. No git commit was created by the assistant in the original workspace; this repository is published with explicit permission of the account owner.

## Security

Do not commit `private/seed-archive*.json` or any browser IndexedDB exports: they contain API keys in plaintext. The extension uses its own extension id and storage namespace (`witch-paintbox-local`) so it can coexist with the original plugins, but disable other auto-illustration plugins if you do not want duplicate requests.
