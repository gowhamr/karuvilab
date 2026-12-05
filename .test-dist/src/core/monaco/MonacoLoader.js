import { loader } from "@monaco-editor/react";
import { defineMonacoThemes } from "./MonacoTheme";
import { configureJsonLanguageService } from "./schemas";
import { configureLanguageDefaults } from "./MonacoLanguages";
import { configureMermaidLanguage } from "./MonacoMermaid";
let servicesConfigured = false;
let initPatched = false;
function ensureMonacoServices(monaco) {
    if (servicesConfigured || !monaco)
        return;
    servicesConfigured = true;
    defineMonacoThemes(monaco);
    configureJsonLanguageService(monaco);
    configureLanguageDefaults(monaco);
    configureMermaidLanguage(monaco);
}
function patchMonacoInit() {
    if (initPatched)
        return;
    initPatched = true;
    const originalInit = loader.init.bind(loader);
    loader.init = (() => {
        const cancelable = originalInit();
        const wrapped = cancelable.then((monaco) => {
            ensureMonacoServices(monaco);
            return monaco;
        });
        if (typeof cancelable.cancel === "function") {
            wrapped.cancel = cancelable.cancel.bind(cancelable);
        }
        return wrapped;
    });
}
/**
 * Detects the active base path (e.g. '/karuvilab' on GitHub Pages, '' on custom domains / localhost).
 */
export function getMonacoBasePath() {
    if (typeof window !== "undefined") {
        if (window.location.hostname.includes("github.io") ||
            window.location.pathname.startsWith("/karuvilab")) {
            return "/karuvilab";
        }
        if (process.env.NEXT_PUBLIC_BASE_PATH) {
            return process.env.NEXT_PUBLIC_BASE_PATH;
        }
    }
    return process.env.NEXT_PUBLIC_BASE_PATH || "";
}
/**
 * Configure Monaco Editor to load its core from the local public directory
 * rather than fetching from jsDelivr. This enforces KaruviLab's offline-first rule.
 * Also registers themes and language services lazily when loader.init() runs.
 */
export function configureMonacoLoader(customBasePath) {
    if (typeof window === "undefined")
        return;
    const basePath = customBasePath !== undefined ? customBasePath : getMonacoBasePath();
    const localVsPath = `${basePath}/lib/monaco/vs`;
    loader.config({
        paths: {
            vs: localVsPath,
        },
    });
    patchMonacoInit();
}
// Auto-configure on client import
if (typeof window !== "undefined") {
    configureMonacoLoader();
}
/**
 * Explicitly trigger lazy Monaco loader initialization (for EngineLoader consumers).
 */
export function initMonacoEngine() {
    if (typeof window === "undefined")
        return Promise.resolve(null);
    configureMonacoLoader();
    return loader.init();
}
