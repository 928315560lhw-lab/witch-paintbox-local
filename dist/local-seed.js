import { parseArchive } from './config-archive.js';
import { applyArchive, importSections } from './config-merge.js';
/** One-time hand-off from the user's exported 魔女画匣 archive to this browser's local store. */
export const LOCAL_SEED_MARKER = 'witch-paintbox-local:seeded:v2';
export async function seedLocalArchiveIfNeeded(context, url = new URL('../private/seed-archive.json', import.meta.url)) {
    try {
        if (window.localStorage.getItem(LOCAL_SEED_MARKER))
            return false;
    }
    catch {
        // Without localStorage there is no safe way to remember that the seed already ran.
        return false;
    }
    let response;
    try {
        response = await fetch(url, { cache: 'no-store' });
    }
    catch (error) {
        console.warn('[魔女画匣·本地绘卷] 没有读到随插件附带的初始配置，继续使用当前设置。', error);
        return false;
    }
    // A fork without a bundled archive simply starts with its defaults.
    if (response.status === 404)
        return false;
    if (!response.ok) {
        console.warn(`[魔女画匣·本地绘卷] 初始配置读取失败 HTTP ${response.status}，继续使用当前设置。`);
        return false;
    }
    try {
        const archive = parseArchive(await response.text());
        if (archive.kind !== 'all')
            return false;
        const modes = {};
        for (const section of importSections(archive))
            modes[section] = 'overwrite';
        await applyArchive(archive, context, modes);
        window.localStorage.setItem(LOCAL_SEED_MARKER, new Date().toISOString());
        return true;
    }
    catch (error) {
        console.error('[魔女画匣·本地绘卷] 初始配置没有通过校验或写入失败，已保留原来的设置。', error);
        return false;
    }
}
