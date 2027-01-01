import assert from 'node:assert/strict';
import http from 'node:http';
import { test } from 'node:test';
import { buildLocalComfyWorkflow, flattenPromptForLocal, generateLocalComfyImage, LOCAL_COMFY_WORKFLOW, resolveLocalComfyBaseUrl } from '../dist/local-comfy.js';

// 1x1 transparent PNG, enough to prove the /view bytes came back as an image blob.
const TINY_PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');

function listen(handler) {
  const server = http.createServer(handler);
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port })));
}

function close(server) { return new Promise(resolve => server.close(resolve)); }

test('flattenPromptForLocal strips NAI weights and moves suppressed tags to the negative prompt', () => {
  const flat = flattenPromptForLocal('1.2::silver hair::, {fox ears}, -3::hat::, gentle smile\nwarm light', 'lowres, blurry');
  assert.match(flat.positive, /silver hair/);
  assert.match(flat.positive, /fox ears/);
  assert.match(flat.positive, /gentle smile warm light/);
  assert.doesNotMatch(flat.positive, /hat/);
  assert.doesNotMatch(flat.positive, /::/);
  assert.match(flat.negative, /hat/);
  assert.match(flat.negative, /lowres, blurry/);
});

test('resolveLocalComfyBaseUrl follows the page host for loopback setups, keeping custom endpoints', () => {
  // Desktop browser talking to the PC itself.
  assert.equal(resolveLocalComfyBaseUrl('http://127.0.0.1:8188', '127.0.0.1'), 'http://127.0.0.1:8188');
  assert.equal(resolveLocalComfyBaseUrl('http://127.0.0.1:8188', 'localhost'), 'http://127.0.0.1:8188');
  // Phone opening http://192.168.1.105:8000: the same seeded config reaches the PC's ComfyUI.
  assert.equal(resolveLocalComfyBaseUrl('http://127.0.0.1:8188', '192.168.1.105'), 'http://192.168.1.105:8188');
  assert.equal(resolveLocalComfyBaseUrl('http://localhost:8188/', '192.168.1.105'), 'http://192.168.1.105:8188');
  // Tailscale / MagicDNS hostname works the same way.
  assert.equal(resolveLocalComfyBaseUrl('http://127.0.0.1:8188', 'my-pc.tailnet.ts.net'), 'http://my-pc.tailnet.ts.net:8188');
  // An explicit remote endpoint is never rewritten.
  assert.equal(resolveLocalComfyBaseUrl('http://192.168.1.50:8188', '192.168.1.105'), 'http://192.168.1.50:8188');
  assert.equal(resolveLocalComfyBaseUrl('https://comfy.example.com', '192.168.1.105'), 'https://comfy.example.com');
  assert.equal(resolveLocalComfyBaseUrl('', '192.168.1.105'), '');
});

test('buildLocalComfyWorkflow targets Qwen-Image 2512 Lightning and chains Chinese-Female-Anatomy by default', () => {
  const request = {
    baseUrl: 'http://127.0.0.1:8188', positive: '1.1::1girl, fox ears::, smile', negative: 'lowres, -3::hat::',
    width: 1000, height: 777, steps: 28, cfg: 1, sampler: 'k_euler_ancestral', seed: -1, signal: new AbortController().signal,
  };
  const built = buildLocalComfyWorkflow(request, 'witch_test');
  const wf = built.workflow;
  assert.equal(wf['1'].class_type, 'UNETLoader');
  assert.equal(wf['1'].inputs.unet_name, LOCAL_COMFY_WORKFLOW.diffusionModel);
  assert.equal(wf['2'].class_type, 'LoraLoaderModelOnly');
  assert.equal(wf['2'].inputs.lora_name, LOCAL_COMFY_WORKFLOW.lightningLora);
  assert.equal(wf['12'].class_type, 'LoraLoaderModelOnly');
  assert.deepEqual(wf['12'].inputs.model, ['2', 0]);
  assert.equal(wf['12'].inputs.lora_name, 'Chinese-Female-Anatomy.safetensors');
  assert.equal(wf['12'].inputs.strength_model, 0.8);
  assert.deepEqual(wf['3'].inputs.model, ['12', 0]);
  assert.equal(wf['4'].class_type, 'CLIPLoaderGGUF');
  assert.equal(wf['6'].inputs.text, '1girl, fox ears, smile');
  assert.equal(wf['7'].inputs.text, 'lowres, hat');
  assert.equal(wf['8'].inputs.width, 1008);
  assert.equal(wf['8'].inputs.height, 784);
  assert.equal(wf['9'].inputs.seed, built.seed);
  assert.ok(built.seed >= 0 && built.seed <= 0x7fffffff);
  assert.equal(wf['9'].inputs.steps, LOCAL_COMFY_WORKFLOW.maxSteps);
  assert.equal(wf['9'].inputs.sampler_name, 'euler_ancestral');
  assert.equal(wf['9'].inputs.scheduler, 'simple');
  assert.equal(wf['11'].inputs.filename_prefix, 'witch_test');
  // Seed graph node ids stay wired the same way the installed workflow expects.
  assert.deepEqual(wf['9'].inputs.latent_image, ['8', 0]);
  assert.deepEqual(wf['10'].inputs.samples, ['9', 0]);
  assert.deepEqual(wf['11'].inputs.images, ['10', 0]);
});

test('Chinese-Female-Anatomy LoRA strength is configurable, clamped, and 0 disables its node', () => {
  const base = {
    baseUrl: 'http://127.0.0.1:8188', positive: '1girl, fox ears', negative: 'lowres',
    width: 1024, height: 1024, steps: 4, cfg: 1, sampler: 'k_euler', seed: 1, signal: new AbortController().signal,
  };
  const custom = buildLocalComfyWorkflow({ ...base, loraStrength: 0.55 }).workflow;
  assert.equal(custom['12'].inputs.strength_model, 0.55);
  assert.deepEqual(custom['3'].inputs.model, ['12', 0]);
  const maxed = buildLocalComfyWorkflow({ ...base, loraStrength: 9 }).workflow;
  assert.equal(maxed['12'].inputs.strength_model, 2);
  const negative = buildLocalComfyWorkflow({ ...base, loraStrength: -1 }).workflow;
  assert.equal(negative['12'], undefined);
  assert.deepEqual(negative['3'].inputs.model, ['2', 0]);
  const off = buildLocalComfyWorkflow({ ...base, loraStrength: 0 }).workflow;
  assert.equal(off['12'], undefined);
  assert.deepEqual(off['3'].inputs.model, ['2', 0]);
});

test('generateLocalComfyImage queues, polls history, downloads /view and reports progress', async t => {
  let posted = null;
  let historyCalls = 0;
  const { server, port } = await listen((req, res) => {
    const url = new URL(req.url, `http://127.0.0.1:${port}`);
    if (req.method === 'POST' && url.pathname === '/prompt') {
      let raw = '';
      req.on('data', chunk => { raw += chunk; });
      req.on('end', () => {
        posted = JSON.parse(raw);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ prompt_id: 'job-1', number: 1, node_errors: {} }));
      });
      return;
    }
    if (req.method === 'GET' && url.pathname === '/history/job-1') {
      historyCalls++;
      res.writeHead(200, { 'Content-Type': 'application/json' });
      if (historyCalls === 1) { res.end('{}'); return; }
      res.end(JSON.stringify({ 'job-1': { status: { status_str: 'success', completed: true }, outputs: { '11': { images: [{ filename: 'witch_local_00001_.png', subfolder: 'witch', type: 'output' }] } } } }));
      return;
    }
    if (req.method === 'GET' && url.pathname === '/view') {
      assert.equal(url.searchParams.get('filename'), 'witch_local_00001_.png');
      assert.equal(url.searchParams.get('subfolder'), 'witch');
      assert.equal(url.searchParams.get('type'), 'output');
      res.writeHead(200, { 'Content-Type': 'image/png' });
      res.end(TINY_PNG);
      return;
    }
    res.writeHead(404); res.end();
  });
  t.after(() => close(server));
  const progress = [];
  const controller = new AbortController();
  const result = await generateLocalComfyImage({
    baseUrl: `http://127.0.0.1:${port}/`, positive: '1girl, fox ears, smile', negative: 'lowres',
    width: 832, height: 1216, steps: 4, cfg: 1, sampler: 'k_euler', seed: 42, loraStrength: 0.7, signal: controller.signal,
    onProgress: item => progress.push(item),
  });
  assert.ok(posted, 'POST /prompt was sent');
  assert.equal(posted.prompt['6'].inputs.text, '1girl, fox ears, smile');
  assert.equal(posted.prompt['8'].inputs.width, 832);
  assert.equal(posted.prompt['8'].inputs.height, 1216);
  assert.equal(posted.prompt['9'].inputs.seed, 42);
  assert.equal(posted.prompt['12'].inputs.lora_name, 'Chinese-Female-Anatomy.safetensors');
  assert.equal(posted.prompt['12'].inputs.strength_model, 0.7);
  assert.deepEqual(posted.prompt['3'].inputs.model, ['12', 0]);
  assert.ok(typeof posted.client_id === 'string' && posted.client_id.startsWith('witch-local-'));
  assert.ok(historyCalls >= 2);
  assert.equal(result.blob.type, 'image/png');
  assert.equal(result.blob.size, TINY_PNG.length);
  assert.equal(result.width, 832);
  assert.equal(result.height, 1216);
  assert.equal(result.seed, 42);
  assert.ok(progress.some(item => item.state === 'generating'));
});

test('generateLocalComfyImage surfaces ComfyUI node validation errors in Chinese', async t => {
  const { server, port } = await listen((req, res) => {
    if (req.method === 'POST') {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: { type: 'prompt_outputs_failed_validation', message: 'Prompt outputs failed validation' }, node_errors: { '1': { class_type: 'UNETLoader', errors: [{ message: 'Value not in list', details: 'unet_name: missing model' }] } } }));
      return;
    }
    res.writeHead(404); res.end();
  });
  t.after(() => close(server));
  await assert.rejects(
    () => generateLocalComfyImage({
      baseUrl: `http://127.0.0.1:${port}`, positive: 'test', negative: '', width: 1024, height: 1024,
      steps: 4, cfg: 1, sampler: 'k_euler', seed: 1, signal: new AbortController().signal,
    }),
    error => error.message.includes('本地 ComfyUI 拒收了这个工作流') && error.message.includes('unet_name: missing model'),
  );
});

test('generateLocalComfyImage reports an unreachable local server as a network fault', async () => {
  const controller = new AbortController();
  // Port 9 on loopback is normally closed; nothing listens there in the sandbox.
  await assert.rejects(
    () => generateLocalComfyImage({
      baseUrl: 'http://127.0.0.1:9', positive: 'test', negative: '', width: 1024, height: 1024,
      steps: 4, cfg: 1, sampler: 'k_euler', seed: 1, signal: controller.signal,
    }),
    error => error.fault === 'network' && error.message.includes('连不上本地 ComfyUI'),
  );
});
