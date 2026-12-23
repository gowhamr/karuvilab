"use client";

import { useState, useMemo, useDeferredValue } from 'react';
import Editor from '@monaco-editor/react';
import { configureMonacoLoader } from "@/src/core/monaco/MonacoLoader";
configureMonacoLoader();
import { CopyButton } from "@/components/ui/CopyButton";
import { Code, FileJson } from "lucide-react";
import { useToast } from "@/components/ui/Toast";

function toPascalIdentifier(str: string): string {
  const cleaned = str
    .replace(/[^a-zA-Z0-9_$]+(.)/g, (_, c: string) => c.toUpperCase())
    .replace(/^[^a-zA-Z_$]+/, '')
    .replace(/[^a-zA-Z0-9_$]/g, '');
  if (!cleaned) return 'Item';
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

function generateTsInterfaces(json: string, rootName: string = 'RootObject'): string {
  if (!json.trim()) return '';
  try {
    const obj = JSON.parse(json);
    const interfaces: Map<string, string> = new Map();

    function getType(value: unknown, keyName: string): string {
      if (value === null) return 'null';
      if (typeof value === 'string') return 'string';
      if (typeof value === 'number') return 'number';
      if (typeof value === 'boolean') return 'boolean';
      if (Array.isArray(value)) {
        if (value.length === 0) return 'unknown[]';
        const objectItems = value.filter(
          (item): item is Record<string, unknown> => typeof item === 'object' && item !== null && !Array.isArray(item)
        );
        const nonObjects = value.filter(
          (item) => !(typeof item === 'object' && item !== null && !Array.isArray(item))
        );
        const types = new Set<string>();
        if (objectItems.length > 0) {
          const allKeys = Array.from(new Set(objectItems.flatMap((o) => Object.keys(o))));
          const mergedShape: Record<string, { val: unknown; optional: boolean }> = {};
          for (const k of allKeys) {
            const present = objectItems.filter((o) => k in o && o[k] !== undefined);
            const firstDefined = present.find((o) => o[k] !== null) ?? present[0];
            mergedShape[k] = {
              val: firstDefined ? firstDefined[k] : null,
              optional: present.length < objectItems.length,
            };
          }
          const itemInterfaceName = toPascalIdentifier(keyName) + 'Item';
          generateMergedInterface(mergedShape, itemInterfaceName);
          types.add(itemInterfaceName);
        }
        for (const item of nonObjects) {
          types.add(getType(item, toPascalIdentifier(keyName) + 'Item'));
        }
        const typeList = Array.from(types);
        return typeList.length === 1 ? `${typeList[0]}[]` : `(${typeList.join(' | ')})[]`;
      }
      if (typeof value === 'object') {
        const interfaceName = toPascalIdentifier(keyName);
        const shape: Record<string, { val: unknown; optional: boolean }> = {};
        for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
          shape[k] = { val: v, optional: false };
        }
        generateMergedInterface(shape, interfaceName);
        return interfaceName;
      }
      return 'unknown';
    }

    function generateMergedInterface(
      shape: Record<string, { val: unknown; optional: boolean }>,
      name: string
    ) {
      let uniqueName = name;
      let counter = 1;
      while (interfaces.has(uniqueName)) {
        uniqueName = `${name}${counter}`;
        counter++;
      }

      let ts = `export interface ${uniqueName} {\n`;
      for (const [key, entry] of Object.entries(shape)) {
        const safeKey = /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(key) ? key : JSON.stringify(key);
        const valType = getType(entry.val, key);
        ts += `  ${safeKey}${entry.optional ? '?' : ''}: ${valType};\n`;
      }
      ts += `}\n`;
      interfaces.set(uniqueName, ts);
    }

    if (typeof obj === 'object' && obj !== null && !Array.isArray(obj)) {
      const shape: Record<string, { val: unknown; optional: boolean }> = {};
      for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
        shape[k] = { val: v, optional: false };
      }
      generateMergedInterface(shape, rootName);
    } else if (Array.isArray(obj)) {
      const arrType = getType(obj, rootName);
      if (interfaces.size === 0) {
        return `export type ${rootName} = ${arrType};\n`;
      }
      return `${Array.from(interfaces.values()).reverse().join('\n')}\nexport type ${rootName} = ${arrType};\n`;
    } else {
      return `export type ${rootName} = ${getType(obj, rootName)};\n`;
    }

    return Array.from(interfaces.values()).reverse().join('\n');
  } catch (e) {
    return `// Error parsing JSON\n// ${(e as Error).message}`;
  }
}

export default function JsonToTsClient() {
  const { toast } = useToast();
  const [input, setInput] = useState<string>('{\n  "name": "KaruviLab",\n  "version": 1,\n  "features": ["local", "private"]\n}');
  const deferredInput = useDeferredValue(input);

  const output = useMemo(() => {
    return generateTsInterfaces(deferredInput);
  }, [deferredInput]);

  return (
    <div className="w-full">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-black uppercase tracking-widest text-text flex items-center gap-3">
              <FileJson className="w-4 h-4 text-primary" aria-hidden="true" />
              JSON Input
            </h2>
          </div>
          <div className="bg-surface border border-border rounded-2xl overflow-hidden h-[600px] shadow-sm relative">
            <Editor
              height="100%"
              path="kv://json/input.json"
              language="json"
              theme="karuvi-dark"
              value={input}
              onChange={(val) => {
                if (val && val.length > 5 * 1024 * 1024) {
                  toast("Input text exceeds 5MB limit", "error");
                } else {
                  setInput(val || '');
                }
              }}
              options={{
                minimap: { enabled: false },
                fontSize: 14,
                wordWrap: 'on',
                padding: { top: 16 }
              }}
            />
          </div>
        </div>

        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-black uppercase tracking-widest text-primary flex items-center gap-3">
              <Code className="w-4 h-4" aria-hidden="true" />
              TypeScript Output
            </h2>
            <CopyButton text={output} disabled={!output || output.startsWith('// Error')} />
          </div>
          {output.startsWith('// Error') && (
            <div role="status" aria-live="polite" className="text-xs font-medium text-error px-1">
              Invalid JSON detected — fix syntax to generate TypeScript interfaces.
            </div>
          )}
          <div className="bg-surface border border-border rounded-2xl overflow-hidden h-[600px] shadow-sm relative">
            <Editor
              height="100%"
              path="kv://ts/output.ts"
              language="typescript"
              theme="karuvi-dark"
              value={output}
              options={{
                readOnly: true,
                minimap: { enabled: false },
                fontSize: 14,
                wordWrap: 'on',
                padding: { top: 16 }
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
