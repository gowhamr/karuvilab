import { workerManager } from '@/src/workers/manager';
import { isTauri, invokeCommand } from '@/src/platform';
/**
 * Computes line-by-line diff using either native Rust engine (when running in Tauri)
 * or off-thread Web Worker (when running in browser).
 */
export async function computeDiff(textA, textB, ignoreWs = false, onProgress, abortSignal) {
    if (isTauri()) {
        try {
            const nativeDiff = await invokeCommand('compute_diff', {
                textA,
                textB,
                ignoreWs,
            });
            if (nativeDiff) {
                return nativeDiff;
            }
        }
        catch {
            // Fallback to worker pipeline
        }
    }
    return workerManager.computeDiff(textA, textB, ignoreWs, onProgress, abortSignal);
}
export function generateDiffPatch(diff) {
    let patch = '';
    diff.forEach((line) => {
        if (line.type === 'added')
            patch += `+ ${line.text}\n`;
        else if (line.type === 'removed')
            patch += `- ${line.text}\n`;
        else
            patch += `  ${line.text}\n`;
    });
    return patch;
}
export function getDiffStats(diff) {
    return {
        added: diff.filter((l) => l.type === 'added').length,
        removed: diff.filter((l) => l.type === 'removed').length,
        equal: diff.filter((l) => l.type === 'equal').length,
    };
}
