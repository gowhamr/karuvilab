"use client";

import React, { useMemo, useState } from 'react';
import { ToolInput } from '@/components/ui/ToolInput';
import { ToolResultArea } from '@/components/ui/ToolResultArea';
import { ToolWorkspace } from '@/components/ui/ToolWorkspace';

import { parseBERTLV } from '@/src/lib/emv/tlv';

export default function ToolClient() {
  const [input, setInput] = useState('');

  const { output, error } = useMemo<{ output: string; error?: string }>(() => {
    const trimmed = input.trim();
    if (!trimmed) return { output: '' };
    try {
      const hex = trimmed.replace(/[\s\r\n]/g, '').toUpperCase();
      if (!/^[0-9A-F]+$/.test(hex)) {
        return { output: '', error: 'Invalid hex string. Enter hexadecimal characters (0-9, A-F) only.' };
      }
      const parsedNodes = parseBERTLV(hex);
      return { output: JSON.stringify(parsedNodes, null, 2) };
    } catch (err: unknown) {
      return {
        output: '',
        error: `Failed to parse TLV data: ${err instanceof Error ? err.message : 'Unknown error'}`,
      };
    }
  }, [input]);

  return (
    <ToolWorkspace
      input={
        <ToolInput
          value={input}
          onChange={setInput}
          placeholder="Paste hex-encoded EMV TLV data (e.g. 9F0206000000001000...)"
          label="TLV Hex Data"
          rows={10}
          mono
          error={error}
        />
      }
      output={
        <ToolResultArea
          value={output}
          error={error}
          label="Parsed Tree"
          language="json"
          onClear={input ? () => setInput('') : undefined}
        />
      }
    />
  );
}
