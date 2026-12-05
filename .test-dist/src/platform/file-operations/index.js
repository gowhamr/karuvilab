import { isTauri } from '../detection';
import { invokeCommand } from '../ipc';
import { blobManager } from '@/src/lib/blob-manager';
/**
 * Common file operations adapter that operates in both browser and native environments.
 */
export class PlatformFileOperations {
    async readText(fileOrPath) {
        if (typeof fileOrPath !== 'string') {
            return fileOrPath.text();
        }
        if (isTauri()) {
            const res = await invokeCommand('read_text_file', { path: fileOrPath });
            if (res !== null)
                return res;
        }
        throw new Error('Reading file paths directly is only supported on native desktop platforms.');
    }
    async readBinary(fileOrPath) {
        if (typeof fileOrPath !== 'string') {
            const buf = await fileOrPath.arrayBuffer();
            return new Uint8Array(buf);
        }
        if (isTauri()) {
            const res = await invokeCommand('read_binary_file', { path: fileOrPath });
            if (res !== null)
                return new Uint8Array(res);
        }
        throw new Error('Reading binary file paths directly is only supported on native desktop platforms.');
    }
    async writeText(pathOrFilename, content) {
        // If running in Tauri and the path is an absolute/relative file path
        if (isTauri() && (pathOrFilename.includes('/') || pathOrFilename.includes('\\'))) {
            const res = await invokeCommand('write_text_file', {
                path: pathOrFilename,
                content,
            });
            if (res !== null)
                return;
        }
        // Default / Web behavior: download file to user's device
        await this.saveFile(pathOrFilename, content, 'text/plain;charset=utf-8');
    }
    async writeBinary(pathOrFilename, data, mimeType = 'application/octet-stream') {
        if (isTauri() && (pathOrFilename.includes('/') || pathOrFilename.includes('\\'))) {
            const res = await invokeCommand('write_binary_file', {
                path: pathOrFilename,
                data: Array.from(data),
            });
            if (res !== null)
                return;
        }
        await this.saveFile(pathOrFilename, data, mimeType);
    }
    async pickFiles(options) {
        if (typeof document === 'undefined')
            return [];
        return new Promise((resolve) => {
            const input = document.createElement('input');
            input.type = 'file';
            input.style.display = 'none';
            if (options?.multiple) {
                input.multiple = true;
            }
            if (options?.accept) {
                input.accept = options.accept;
            }
            input.onchange = () => {
                const files = input.files ? Array.from(input.files) : [];
                document.body.removeChild(input);
                resolve(files);
            };
            input.oncancel = () => {
                document.body.removeChild(input);
                resolve([]);
            };
            document.body.appendChild(input);
            input.click();
        });
    }
    async saveFile(defaultName, data, mimeType = 'application/octet-stream') {
        if (typeof window === 'undefined')
            return;
        let blob;
        if (data instanceof Blob) {
            blob = data;
        }
        else if (typeof data === 'string') {
            blob = new Blob([data], { type: mimeType });
        }
        else {
            // Uint8Array - copy into new ArrayBuffer to avoid detached buffer issues
            blob = new Blob([data], { type: mimeType });
        }
        // P-01 compliant: use blobManager instead of raw URL.createObjectURL
        const url = blobManager.create(blob);
        try {
            const anchor = document.createElement('a');
            anchor.href = url;
            anchor.download = defaultName;
            if (anchor.style) {
                anchor.style.display = 'none';
            }
            if (document.body) {
                document.body.appendChild(anchor);
                if (typeof anchor.click === 'function') {
                    anchor.click();
                }
                document.body.removeChild(anchor);
            }
            else if (typeof anchor.click === 'function') {
                anchor.click();
            }
        }
        finally {
            // Small timeout before revoking so browser completes download initiation
            setTimeout(() => {
                blobManager.revoke(url);
            }, 10000);
        }
    }
}
export const fileOperations = new PlatformFileOperations();
export function getFileOperationsAdapter() {
    return fileOperations;
}
