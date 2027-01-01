import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { parseArchive } from '../dist/config-archive.js';
import { extensionId, readSettings } from '../dist/settings.js';

const mobileSeedUrl = new URL('../private/seed-archive-mobile.json', import.meta.url);

test('mobile seed keeps presets/keys but points localComfy at the PC LAN address', () => {
  assert.ok(fs.existsSync(mobileSeedUrl), 'private/seed-archive-mobile.json should exist after prepare-mobile-seed.mjs');
  const archive = parseArchive(fs.readFileSync(mobileSeedUrl, 'utf8'));
  const nai = archive.data.image.profiles.novelai;
  assert.equal(nai.localComfy, true);
  assert.equal(nai.localLoraStrength, 0.8);
  assert.match(nai.connection.url, /^http:\/\/192\.168\.\d+\.\d+:8188$/);
  assert.notEqual(nai.connection.url, 'http://127.0.0.1:8188');
  assert.ok(nai.connectionProfiles.some(item => item.id === nai.activeConnectionId && item.url === nai.connection.url));
  assert.match(archive.data.model.presets.novelai.presetName, /破限/);
  assert.ok(archive.data.model.api.key.length > 10);
  assert.equal(archive.data.worldbooks.length, 2);
  assert.equal(archive.data.anchors.length, 13);
  // The fork now uses its own extension id and storage namespace, so it cannot be skipped because the phone already has the original witch-paintbox.
  assert.equal(extensionId, 'witch-paintbox-local');
  assert.equal(readSettings({ extensionSettings: { [extensionId]: { autoProcessReplies: true } } }).autoProcessReplies, true);
  assert.equal(readSettings({ extensionSettings: { 'tavern-image-plugin': { autoProcessReplies: true } } }).autoProcessReplies, false);
});
