// Builds private/seed-archive.json from a full 魔女画匣 export (contains keys).
// Usage: CFG_PATH="D:\path\to\witch-export.json" node scripts/prepare-seed.mjs
// The generated file stays local and is ignored by git.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const source = process.env.CFG_PATH;
if (!source) {
  console.error('请通过 CFG_PATH 指定魔女画匣完整配置 JSON 的路径。');
  process.exit(1);
}
const archive = JSON.parse(fs.readFileSync(source, 'utf8').replace(/^\uFEFF/, ''));
if (archive.format !== 'witch-paintbox-config' || archive.kind !== 'all' || archive.version !== 2) {
  console.error('这不是新版魔女画匣完整配置（format=witch-paintbox-config, version=2, kind=all）。');
  process.exit(1);
}
if (!archive.includesKeys) {
  console.error('这份配置不含密钥和 URL；请先在画匣里导出“含密钥和 URL”的完整配置。');
  process.exit(1);
}
const data = archive.data;
const novelai = data.image?.profiles?.novelai;
if (!novelai || !data.image.profiles.openai) {
  console.error('配置里缺少 NAI 或 GPT 生图块，无法改造。');
  process.exit(1);
}
const localId = 'local-comfyui-qwen2512';
const localUrl = 'http://127.0.0.1:8188';
const localProfile = {
  id: localId,
  name: '本地 ComfyUI · Qwen-Image 2512',
  channel: 'custom',
  url: localUrl,
  key: '',
  appendSuffix: false,
};
// 本地绘卷：沿用 NAI 预设（破限骨架）产出的分栏/权重语法，由插件摊平后送入 ComfyUI。
novelai.localComfy = true;
novelai.connection = { channel: 'custom', url: localUrl, key: '', appendSuffix: false };
novelai.activeConnectionId = localId;
novelai.connectionProfiles = [
  ...(novelai.connectionProfiles ?? []).filter(item => item.id !== localId),
  localProfile,
];
novelai.parameters = {
  ...novelai.parameters,
  model: 'nai-diffusion-5-full',
  width: 1024,
  height: 1024,
  steps: 4,
  scale: 1.0,
  sampler: 'k_euler',
  seed: -1,
  noiseSchedule: 'karras',
  cfgRescale: 0,
  sm: false,
  smDyn: false,
};
data.image.activeProvider = 'novelai';

// “随对话生图”：新回复落盘后自动用模型 API + 破限预设写配图标记，再自动交给本地绘卷。
data.preferences = {
  ...data.preferences,
  autoProcessReplies: true,
  autoGenerateImages: true,
  autoImageDelay: 1,
  imageConcurrency: 1,
};

archive.includesKeys = Boolean(data.model?.api?.key || Object.values(data.image.profiles).some(p => p?.connection?.key || (p?.connectionProfiles ?? []).some(c => c?.key)));
const outDir = path.join(here, '..', 'private');
fs.mkdirSync(outDir, { recursive: true });
const outFile = path.join(outDir, 'seed-archive.json');
fs.writeFileSync(outFile, JSON.stringify(archive), 'utf8');

function maskKey(value) { return typeof value === 'string' && value ? `len=${value.length}` : '(empty)'; }
console.log(JSON.stringify({
  wrote: outFile,
  bytes: fs.statSync(outFile).size,
  activeProvider: data.image.activeProvider,
  localComfy: novelai.localComfy,
  localUrl: novelai.connection.url,
  parameters: { width: novelai.parameters.width, height: novelai.parameters.height, steps: novelai.parameters.steps, scale: novelai.parameters.scale, sampler: novelai.parameters.sampler },
  preset: data.model.presets.novelai.presetName,
  modelApi: { mode: data.model.api.mode, url: data.model.api.url, key: maskKey(data.model.api.key), model: data.model.api.model },
  preferences: { autoProcessReplies: data.preferences.autoProcessReplies, autoGenerateImages: data.preferences.autoGenerateImages, autoImageDelay: data.preferences.autoImageDelay },
  worldbooks: data.worldbooks.map(book => ({ name: book.name, entries: book.entries.length })),
  anchors: data.anchors.length,
}, null, 2));
