"use client";

import React, { useState, useMemo, useDeferredValue } from 'react';
import { ToolInput } from '@/components/ui/ToolInput';
import { ToolResultArea } from '@/components/ui/ToolResultArea';
import { parseIso8583 } from '@/src/lib/iso8583/parser';

function parseCoreBankingLog(data: string): { output: string; error?: string } {
  if (!data.trim()) return { output: '' };
  const trimmed = data.trim();
  if (trimmed.length > 100 * 1024) {
    return {
      output: '',
      error: 'Input is too large. Maximum allowed size is 100KB.',
    };
  }

  // XML Validation
  if (trimmed.startsWith('<')) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(trimmed, 'application/xml');
    const parseError = doc.getElementsByTagName('parsererror');
    if (parseError.length > 0) {
      return {
        output: '',
        error: `Invalid XML: ${parseError[0]?.textContent || 'Syntax error'}`,
      };
    }

    return {
      output: JSON.stringify(
        {
          status: 'Success',
          type: 'XML Document',
          rootElement: doc.documentElement.nodeName,
          message: 'Valid XML mapped successfully.',
        },
        null,
        2
      ),
    };
  }

  // ISO 8583 Parsing
  try {
    const isoParsed = parseIso8583(trimmed);
    return {
      output: JSON.stringify(
        {
          status: 'Success',
          type: 'ISO 8583',
          data: isoParsed,
        },
        null,
        2
      ),
    };
  } catch (isoErr: unknown) {
    const details = isoErr instanceof Error ? isoErr.message : String(isoErr);
    return {
      output: '',
      error: `Failed to parse as ISO 8583: ${details}`,
    };
  }
}

export default function CoreBankingParserClient() {
  const [input, setInput] = useState('');
  const deferredInput = useDeferredValue(input);

  const { output, error } = useMemo(
    () => parseCoreBankingLog(deferredInput),
    [deferredInput]
  );

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <ToolInput
        value={input}
        onChange={setInput}
        placeholder="Paste Core Banking XML or ISO 8583 hex string here"
        label="Core Banking Log / ISO 8583"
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
