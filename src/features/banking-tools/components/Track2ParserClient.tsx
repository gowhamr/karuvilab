"use client";

import React, { useState, useMemo, useDeferredValue } from 'react';
import { ToolInput } from '@/components/ui/ToolInput';
import { ToolResultArea } from '@/components/ui/ToolResultArea';

function parseTrack2(data: string): { output: string; error?: string } {
  try {
    const trimmed = data.trim();
    if (!trimmed) return { output: '' };
    if (trimmed.length > 10 * 1024) {
      return { output: '', error: 'Input is too large. Max size is 10KB.' };
    }

    // Strip optional leading sentinel ';' and trailing sentinel '?' (plus optional LRC char)
    const normalized = trimmed.replace(/^;/, '').replace(/\?.*$/, '');
    const match = normalized.match(/^(\d{1,19})([=D])(\d{4})(\d{3})(.*)$/i);

    if (match) {
      const pan = match[1] || '';
      const separator = match[2] || '';
      const yymm = match[3] || '';
      const serviceCode = match[4] || '';
      const discretionary = match[5] || '';

      return {
        output: JSON.stringify(
          {
            PAN: pan,
            Separator: separator,
            ExpirationDate: `20${yymm.substring(0, 2)}-${yymm.substring(2, 4)}`,
            ServiceCode: serviceCode,
            DiscretionaryData: discretionary,
          },
          null,
          2
        ),
      };
    }

    return { output: '', error: 'Invalid Track 2 format. Expected [PAN]=[YYMM][ServiceCode][DiscretionaryData].' };
  } catch {
    return { output: '', error: 'Failed to parse Track 2 data.' };
  }
}

export default function Track2ParserClient() {
  const [input, setInput] = useState('');
  const deferredInput = useDeferredValue(input);

  const { output, error } = useMemo(() => parseTrack2(deferredInput), [deferredInput]);

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <ToolInput
        value={input}
        onChange={setInput}
        placeholder="Paste Track 2 data here (e.g. ;1234567890123456=2412120...)"
        label="Track 2 Data"
        rows={10}
        mono
      />
      <ToolResultArea
        value={output}
        error={error}
        onClear={input ? () => setInput('') : undefined}
        label="Parsed Data"
        language="json"
      />
    </div>
  );
}
