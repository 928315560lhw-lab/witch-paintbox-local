// Builds private/seed-archive-mobile.json from private/seed-archive.json:
// same keys/presets/worldbooks, but the image endpoint is the PC's LAN ComfyUI
// (because this archive is imported by a SillyTavern running on the phone itself).
// Usage: COMFY_LAN_URL="http://192.168.1.105:8188" node scripts/prepare-mobile-seed.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
const source = path.join(root, 'private', 'seed-archive.json');
const target = path.join(root, 'private', 'seed-archive-mobile.json');
const comfyUrl = (process.env.COMFY_LAN_URL || 'http://192.168.1.105:8188').replace(/\/+$/, '');
if (!/^https?:\/\/[^/\s]+(?::\d+)?$/.test(comfyUrl)) throw new Error('COMFY_LAN_URL 需要是形如 http://192.168.1.105:8188 的地址');
const archive = JSON.parse(fs.readFileSync(source, 'utf8').replace(/^\uFEFF/, ''));
const nai = archive.data.image.profiles.novelai;
const localId = 'local-comfyui-lan';
nai.connection = { channel: 'custom', url: comfyUrl, key: '', appendSuffix: false };
nai.activeConnectionId = localId;
nai.connectionProfiles = [
  ...(nai.connectionProfiles ?? []).filter(item => item.id !== 'local-comfyui-qwen2512' && item.id !== localId),
  { id: localId, name: `电脑 ComfyUI · ${comfyUrl.replace(/^https?:\/\//, '')}`, channel: 'custom', url: comfyUrl, key: '', appendSuffix: false },
];
archive.exportedAt = new Date().toISOString();
fs.writeFileSync(target, JSON.stringify(archive), 'utf8');
console.log(JSON.stringify({ wrote: target, bytes: fs.statSync(target).size, mobileComfyUrl: comfyUrl, preset: archive.data.model.presets.novelai.presetName, anchors: archive.data.anchors.length, worldbooks: archive.data.worldbooks.length }));
