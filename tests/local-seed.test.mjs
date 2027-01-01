import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { parseArchive } from '../dist/config-archive.js';

const seedUrl = new URL('../private/seed-archive.json', import.meta.url);

test('bundled private seed is a valid full archive wired to the local ComfyUI brush', () => {
  assert.ok(fs.existsSync(seedUrl), 'private/seed-archive.json should exist after prepare-seed.mjs');
  const archive = parseArchive(fs.readFileSync(seedUrl, 'utf8'));
  assert.equal(archive.kind, 'all');
  const { image, model, preferences, worldbooks, anchors } = archive.data;
  assert.equal(image.activeProvider, 'novelai');
  const nai = image.profiles.novelai;
  assert.equal(nai.localComfy, true);
  assert.equal(nai.connection.url, 'http://127.0.0.1:8188');
  assert.equal(nai.connection.key, '');
  assert.equal(nai.activeConnectionId, 'local-comfyui-qwen2512');
  assert.ok(nai.connectionProfiles.some(item => item.id === 'local-comfyui-qwen2512' && item.url === 'http://127.0.0.1:8188' && item.channel === 'custom'));
  assert.equal(nai.parameters.width, 1024);
  assert.equal(nai.parameters.height, 1024);
  assert.equal(nai.parameters.steps, 4);
  assert.equal(nai.parameters.scale, 1);
  assert.equal(nai.parameters.sampler, 'k_euler');
  assert.equal(nai.parameters.seed, -1);
  // Older exported archives have no LoRA field yet; validation supplies the 0.8 default.
  assert.equal(nai.localLoraStrength, 0.8);
  // DeepSeek model API + keys from the user's export must survive validation (never print the value).
  assert.equal(model.api.mode, 'custom');
  assert.equal(model.api.model, 'deepseek-flash');
  assert.match(model.api.url, /^https:\/\/api\.deepseek\.com/);
  assert.ok(model.api.key.length > 10);
  assert.ok(model.api.parseImageMarkers);
  // The jailbreak ("纯破限") preset is the active NAI preset and keeps its mounted worldbooks.
  assert.match(model.presets.novelai.presetName, /破限/);
  assert.ok(model.presets.novelai.head.length >= 6);
  assert.ok(model.presets.novelai.tail.length >= 1);
  assert.equal(model.presets.novelai.worldbooks.length, 2);
  assert.equal(worldbooks.length, 2);
  assert.ok(worldbooks.reduce((sum, book) => sum + book.entries.length, 0) >= 41);
  assert.equal(anchors.length, 13);
  // Reply -> auto prompt tags -> auto local image generation.
  assert.equal(preferences.autoProcessReplies, true);
  assert.equal(preferences.autoGenerateImages, true);
  assert.equal(preferences.autoImageDelay, 1);
  assert.equal(preferences.imageConcurrency, 1);
  // The cloud image keys from the original export are left intact for later use, not silently deleted.
  assert.ok(image.profiles.openai.connection.key.length > 10);
  assert.ok(image.profiles.novelai.connectionProfiles.some(item => item.key.length > 10), 'original cloud NAI profile remains saved');
});
