import { queueImageGeneration } from './image-queue.js';
import { withFault } from './pet-events.js';
/**
 * Local ComfyUI brush for 魔女画匣.
 *
 * The workflow mirrors the Qwen-Image-2512 Lightning 4-step graph that is installed
 * next to SillyTavern on this machine. Keeping the graph here (instead of depending on
 * st-chatu8's bundled runtime) lets the merged plugin work as one extension.
 */
export const LOCAL_COMFY_WORKFLOW = {
    diffusionModel: 'qwen_image_2512_fp8_e4m3fn.safetensors',
    lightningLora: 'Qwen-Image-2512-Lightning-4steps-V1.0-bf16.safetensors',
    anatomyLora: 'Chinese-Female-Anatomy.safetensors',
    defaultLoraStrength: 0.8,
    textEncoder: 'Qwen2.5-VL-7B-Instruct-UD-Q4_K_XL.gguf',
    vae: 'qwen_image_vae.safetensors',
    defaultSteps: 4,
    defaultShift: 3.1,
    maxSteps: 12,
};
const GENERATION_TIMEOUT_MS = 10 * 60_000;
const POLL_INTERVAL_MS = 600;
const SAMPLER_MAP = {
    k_euler: 'euler',
    k_euler_ancestral: 'euler_ancestral',
    k_dpmpp_2m: 'dpmpp_2m',
    k_dpmpp_2m_sde: 'dpmpp_2m_sde',
    k_dpmpp_sde: 'dpmpp_sde',
    k_dpmpp_2s_ancestral: 'dpmpp_2s_ancestral',
    k_dpm_fast: 'dpm_fast',
};
function pageHostname() {
    try {
        return typeof location === 'undefined' ? '' : location.hostname;
    }
    catch {
        return '';
    }
}
/**
 * The bundled seed points at 127.0.0.1 so the PC works out of the box.
 * When the same SillyTavern page is opened from a phone via the PC's LAN/Tailscale
 * hostname, 127.0.0.1 would mean the phone itself. Follow the page's hostname for
 * loopback endpoints; custom non-loopback endpoints are always used verbatim.
 */
export function resolveLocalComfyBaseUrl(configured, hostname = pageHostname()) {
    const raw = configured.trim();
    if (!raw)
        return raw;
    try {
        const endpoint = new URL(raw);
        const loopback = ['127.0.0.1', 'localhost', '::1', '[::1]'];
        const host = hostname.trim().toLowerCase();
        if (loopback.includes(endpoint.hostname.toLowerCase()) && host && !loopback.includes(host)) {
            endpoint.hostname = host.replace(/^\[|\]$/g, '');
        }
        return `${endpoint.origin}${endpoint.pathname.replace(/\/+$/, '')}`;
    }
    catch {
        return raw;
    }
}
function normalizeBaseUrl(value) {
    const raw = resolveLocalComfyBaseUrl(value);
    if (!raw)
        throw withFault(new Error('本地 ComfyUI 地址还没填，先填 http://127.0.0.1:8188 再画吧。'), 'setup');
    let endpoint;
    try {
        endpoint = new URL(raw);
    }
    catch {
        throw withFault(new Error('本地 ComfyUI 地址得写完整，把 http:// 或 https:// 带上。'), 'setup');
    }
    if (!['http:', 'https:'].includes(endpoint.protocol) || endpoint.username || endpoint.password || endpoint.hash) {
        throw withFault(new Error('本地 ComfyUI 地址只能写 http(s) 地址，不要带账号密码或 #。'), 'setup');
    }
    return `${endpoint.origin}${endpoint.pathname.replace(/\/+$/, '')}`;
}
function randomSeed() {
    const values = new Uint32Array(1);
    crypto.getRandomValues(values);
    // Keep it inside the positive signed 32-bit range ComfyUI accepts comfortably.
    return (values[0] & 0x7fffffff) >>> 0;
}
function nextSeed(requested) {
    if (!Number.isFinite(requested) || requested < 0)
        return randomSeed();
    return Math.min(4_294_967_295, Math.max(0, Math.floor(requested)));
}
function clampDimension(value, fallback) {
    if (!Number.isFinite(value))
        return fallback;
    const rounded = Math.round(value / 16) * 16;
    return Math.min(2048, Math.max(256, rounded));
}
/** Qwen-Image uses a standard CLIP text encoder here, so NAI column/weight sugar is flattened to tags. */
export function flattenPromptForLocal(positive, negative) {
    const suppressed = [];
    const clean = (value) => value
        // NAI negative numeric emphasis inside a positive prompt: -3::hat:: suppresses the tag instead of drawing it.
        .replace(/(^|[\s,])-(?:\d+(?:\.\d+)?|\.\d+)::([\s\S]*?)::/g, (_match, lead, tag) => {
        if (tag.trim())
            suppressed.push(tag.trim());
        return lead;
    })
        // NAI positive numeric emphasis: 1.2::tag::
        .replace(/(^|[\s,])[+]?(?:\d+(?:\.\d+)?|\.\d+)::([\s\S]*?)::/g, '$1$2')
        .replace(/[ \t]*\n[ \t]*/g, ' ')
        // NAI artist / emphasis brackets: {tag}
        .replace(/\{+([^{}]+)\}+/g, '$1')
        .replace(/\s*,(\s*,)+/g, ',')
        .replace(/\s{2,}/g, ' ')
        .trim();
    const normalize = (value) => value
        .replace(/\s*,(\s*,)+/g, ',')
        .replace(/^\s*,\s*|\s*,\s*$/g, '')
        .replace(/\s{2,}/g, ' ')
        .trim();
    const positiveText = normalize(clean(positive));
    const negativeText = normalize([clean(negative), ...suppressed].filter(value => value.trim()).join(', '));
    return { positive: positiveText, negative: negativeText };
}
export function buildLocalComfyWorkflow(request, prefix = 'witch_local') {
    const flat = flattenPromptForLocal(request.positive, request.negative);
    const seed = nextSeed(request.seed);
    const width = clampDimension(request.width, 1024);
    const height = clampDimension(request.height, 1024);
    const steps = Math.min(LOCAL_COMFY_WORKFLOW.maxSteps, Math.max(1, Math.floor(Number.isFinite(request.steps) ? request.steps : LOCAL_COMFY_WORKFLOW.defaultSteps)));
    const cfg = Math.max(0, Math.min(20, Number.isFinite(request.cfg) ? request.cfg : 1));
    const sampler = SAMPLER_MAP[request.sampler] ?? 'euler';
    const w = LOCAL_COMFY_WORKFLOW;
    const loraStrength = Math.min(2, Math.max(0, Math.round((Number.isFinite(request.loraStrength) ? request.loraStrength : w.defaultLoraStrength) * 100) / 100));
    const workflow = {
        '1': { class_type: 'UNETLoader', inputs: { unet_name: w.diffusionModel, weight_dtype: 'default' } },
        '2': { class_type: 'LoraLoaderModelOnly', inputs: { model: ['1', 0], lora_name: w.lightningLora, strength_model: 1.0 } },
        '3': { class_type: 'ModelSamplingAuraFlow', inputs: { model: loraStrength > 0 ? ['12', 0] : ['2', 0], shift: w.defaultShift } },
        '4': { class_type: 'CLIPLoaderGGUF', inputs: { clip_name: w.textEncoder, type: 'qwen_image' } },
        '5': { class_type: 'VAELoader', inputs: { vae_name: w.vae } },
        '6': { class_type: 'CLIPTextEncode', inputs: { clip: ['4', 0], text: flat.positive || ' ' } },
        '7': { class_type: 'CLIPTextEncode', inputs: { clip: ['4', 0], text: flat.negative } },
        '8': { class_type: 'EmptySD3LatentImage', inputs: { width, height, batch_size: 1 } },
        '9': { class_type: 'KSampler', inputs: {
                model: ['3', 0], positive: ['6', 0], negative: ['7', 0], latent_image: ['8', 0],
                seed, steps, cfg, sampler_name: sampler, scheduler: 'simple', denoise: 1.0,
            } },
        '10': { class_type: 'VAEDecode', inputs: { samples: ['9', 0], vae: ['5', 0] } },
        '11': { class_type: 'SaveImage', inputs: { images: ['10', 0], filename_prefix: prefix } },
    };
    if (loraStrength > 0) {
        workflow['12'] = { class_type: 'LoraLoaderModelOnly', inputs: { model: ['2', 0], lora_name: w.anatomyLora, strength_model: loraStrength } };
    }
    return { workflow, seed, width, height };
}
function describeComfyError(payload) {
    if (!payload || typeof payload !== 'object')
        return '';
    const data = payload;
    const parts = [];
    const error = data.error;
    if (typeof error === 'string')
        parts.push(error);
    else if (error && typeof error === 'object') {
        const info = error;
        if (typeof info.message === 'string')
            parts.push(info.message);
        else if (typeof info.type === 'string')
            parts.push(info.type);
        if (typeof info.details === 'string' && info.details !== info.message)
            parts.push(info.details);
    }
    if (data.node_errors && typeof data.node_errors === 'object') {
        for (const [node, raw] of Object.entries(data.node_errors)) {
            const item = raw;
            const messages = Array.isArray(item?.errors)
                ? item.errors.map(e => [e?.message, e?.details].filter(v => typeof v === 'string' && v).join('：')).filter(Boolean)
                : [];
            if (messages.length)
                parts.push(`节点 ${node}${typeof item?.class_type === 'string' ? `（${item.class_type}）` : ''}：${messages.join('；')}`);
            else
                parts.push(`节点 ${node} 校验失败`);
        }
    }
    return parts.join(' · ').slice(0, 600);
}
function wait(ms, signal) {
    return new Promise((resolve, reject) => {
        if (signal.aborted) {
            reject(signal.reason ?? new DOMException('Aborted', 'AbortError'));
            return;
        }
        const timer = setTimeout(() => { signal.removeEventListener('abort', onAbort); resolve(); }, ms);
        const onAbort = () => { clearTimeout(timer); reject(signal.reason ?? new DOMException('Aborted', 'AbortError')); };
        signal.addEventListener('abort', onAbort, { once: true });
    });
}
async function readJsonResponse(response, label) {
    const text = await response.text();
    try {
        return text ? JSON.parse(text) : {};
    }
    catch {
        throw withFault(new Error(`本地 ComfyUI 的${label}返回的不是 JSON，可能地址填到别的服务上了。`), 'format');
    }
}
export async function generateLocalComfyImage(request) {
    return queueImageGeneration(() => runLocalComfy(request), request.signal, request.onProgress);
}
async function runLocalComfy(request) {
    const { signal } = request;
    signal.throwIfAborted();
    const baseUrl = normalizeBaseUrl(request.baseUrl);
    const built = buildLocalComfyWorkflow(request);
    const controller = new AbortController();
    let timedOut = false;
    const forwardAbort = () => controller.abort(signal.reason ?? new DOMException('Aborted', 'AbortError'));
    if (signal.aborted)
        forwardAbort();
    else
        signal.addEventListener('abort', forwardAbort, { once: true });
    const timer = setTimeout(() => { timedOut = true; controller.abort(new DOMException('本地 ComfyUI 等太久了', 'TimeoutError')); }, GENERATION_TIMEOUT_MS);
    const cleanup = () => {
        clearTimeout(timer);
        signal.removeEventListener('abort', forwardAbort);
    };
    const failNetwork = (error) => {
        if (signal.aborted)
            throw signal.reason ?? new DOMException('Aborted', 'AbortError');
        if (timedOut)
            throw withFault(new Error('本地 ComfyUI 超过 10 分钟还没画完，先看看它的窗口是不是卡住了。'), 'timeout');
        const detail = error instanceof Error ? error.message : String(error);
        throw withFault(new Error(`连不上本地 ComfyUI（${baseUrl}）。确认它已经启动并允许跨域访问：${detail}`), 'network');
    };
    try {
        request.onProgress?.({ state: 'generating', columns: 1 });
        let response;
        try {
            response = await fetch(`${baseUrl}/prompt`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
                body: JSON.stringify({ prompt: built.workflow, client_id: `witch-local-${crypto.randomUUID?.() ?? Date.now().toString(36)}` }),
                signal: controller.signal, mode: 'cors', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer',
            });
        }
        catch (error) {
            failNetwork(error);
        }
        const queued = await readJsonResponse(response, '排队接口');
        if (!response.ok) {
            const detail = describeComfyError(queued);
            throw withFault(new Error(detail ? `本地 ComfyUI 拒收了这个工作流：${detail}` : `本地 ComfyUI 返回错误 HTTP ${response.status}，看看模型文件是不是齐的。`), 'format');
        }
        if (typeof queued.prompt_id !== 'string' || !queued.prompt_id) {
            const detail = describeComfyError(queued);
            throw withFault(new Error(detail ? `本地 ComfyUI 没排上队：${detail}` : '本地 ComfyUI 没返回任务编号，可能工作流节点或模型没装齐。'), 'format');
        }
        const promptId = queued.prompt_id;
        let imageRef = null;
        for (;;) {
            controller.signal.throwIfAborted();
            let historyResponse;
            try {
                historyResponse = await fetch(`${baseUrl}/history/${encodeURIComponent(promptId)}`, {
                    headers: { Accept: 'application/json' }, signal: controller.signal, mode: 'cors', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer',
                });
            }
            catch (error) {
                failNetwork(error);
            }
            if (!historyResponse.ok)
                throw withFault(new Error(`查询本地 ComfyUI 任务进度失败（HTTP ${historyResponse.status}）。`), 'network');
            const history = await readJsonResponse(historyResponse, '进度接口');
            const job = history?.[promptId];
            if (job) {
                if (job.status?.status_str === 'error') {
                    const details = Array.isArray(job.status.messages)
                        ? job.status.messages.map(message => JSON.stringify(message)).join(' ').slice(0, 500) : '';
                    throw withFault(new Error(`本地 ComfyUI 画图时出错了${details ? `：${details}` : '，打开它的窗口看看日志。'}`), 'format');
                }
                for (const output of Object.values(job.outputs ?? {})) {
                    const found = output?.images?.find(image => typeof image?.filename === 'string' && image.filename);
                    if (found) {
                        imageRef = {
                            filename: String(found.filename),
                            subfolder: typeof found.subfolder === 'string' ? found.subfolder : '',
                            type: typeof found.type === 'string' ? found.type : 'output',
                        };
                        break;
                    }
                }
                if (imageRef)
                    break;
                if (job.status?.completed === true && job.status?.status_str === 'success') {
                    throw withFault(new Error('本地 ComfyUI 说任务完成了，但没找到保存的图片节点。'), 'format');
                }
            }
            await wait(POLL_INTERVAL_MS, controller.signal);
        }
        const query = new URLSearchParams({ filename: imageRef.filename, subfolder: imageRef.subfolder, type: imageRef.type });
        let imageResponse;
        try {
            imageResponse = await fetch(`${baseUrl}/view?${query.toString()}`, {
                headers: { Accept: 'image/*' }, signal: controller.signal, mode: 'cors', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer',
            });
        }
        catch (error) {
            failNetwork(error);
        }
        if (!imageResponse.ok)
            throw withFault(new Error(`本地 ComfyUI 的图取不回来（HTTP ${imageResponse.status}），可能输出文件被清理了。`), 'network');
        const raw = await imageResponse.blob();
        if (!raw.size)
            throw withFault(new Error('本地 ComfyUI 返回了一张空图片。'), 'format');
        const type = raw.type.startsWith('image/') ? raw.type : 'image/png';
        const blob = raw.type === type ? raw : new Blob([raw], { type });
        let width = built.width;
        let height = built.height;
        if (typeof createImageBitmap === 'function') {
            try {
                const bitmap = await createImageBitmap(blob);
                width = bitmap.width;
                height = bitmap.height;
                bitmap.close?.();
            }
            catch { /* Keep the requested canvas when the browser cannot decode the preview. */ }
        }
        return { blob, width, height, seed: built.seed };
    }
    finally {
        cleanup();
    }
}
