"use client";

import React, { useState } from 'react';
import { ToolWorkspace } from '@/components/ui/ToolWorkspace';
import { ToolInput } from '@/components/ui/ToolInput';
import { ToolResultArea } from '@/components/ui/ToolResultArea';

interface DiscretionaryDataParsed {
  Raw: string;
  PINVerificationKeyIndicator: string;
  PINVerificationValue: string;
  CardVerificationValue: string;
  IssuerSpecific: string;
}

interface Track2Result {
  PAN: string;
  Separator: string;
  ExpirationDate: string;
  ServiceCode: string;
  DiscretionaryData: string | DiscretionaryDataParsed;
  LRC?: {
    Provided: string;
    Calculated: string;
    IsValid: boolean | null;
  };
}

export default function ToolClient() {
  const [input, setInput] = useState('');
  const [output, setOutput] = useState('');
  
  const parseTrack2 = (data: string): string => {
    try {
      if (!data.trim()) return '';
      let pan = '', separator = '', yymm = '', serviceCode = '', discretionary = '';
      
      const endSentinelIdx = data.indexOf('?');
      let expectedLrc: string | null = null;
      let actualLrc: string | null = null;
      let lrcValid: boolean | null = null;
      
      if (endSentinelIdx !== -1 && endSentinelIdx + 1 < data.length) {
        actualLrc = data.charAt(endSentinelIdx + 1);
        const lrcData = data.substring(0, endSentinelIdx + 1);
        let isoXor = 0;
        for (let i = 0; i < lrcData.length; i++) {
          isoXor ^= (lrcData.charCodeAt(i) & 0x0F);
        }
        expectedLrc = String.fromCharCode((isoXor & 0x0F) | 0x30);
        lrcValid = expectedLrc === actualLrc;
      }

      const payloadWithoutEnd = endSentinelIdx !== -1 ? data.slice(0, endSentinelIdx) : data;
      const normalized = payloadWithoutEnd.replace(/^[;%B]/, '').replace(/\?/g, '');
      const stripped = normalized.replace(/F.+$/i, '').replace(/F$/i, '');
      
      const match = stripped.match(/^(\d{1,19})([=D])(\d{4})(\d{3})(.*)$/i);
      
      if (match) {
        pan = match[1] || '';
        separator = match[2] || '';
        yymm = match[3] || '';
        serviceCode = match[4] || '';
        discretionary = match[5] || '';
        
        let discParsed: string | DiscretionaryDataParsed = discretionary;
        if (discretionary.length >= 8) {
          discParsed = {
            Raw: discretionary,
            PINVerificationKeyIndicator: discretionary.substring(0, 1),
            PINVerificationValue: discretionary.substring(1, 5),
            CardVerificationValue: discretionary.substring(5, 8),
            IssuerSpecific: discretionary.substring(8)
          };
        }
        
        const result: Track2Result = {
          PAN: pan,
          Separator: separator,
          ExpirationDate: `20${yymm.substring(0, 2)}-${yymm.substring(2, 4)}`,
          ServiceCode: serviceCode,
          DiscretionaryData: discParsed,
        };

        if (actualLrc && expectedLrc !== null) {
          result.LRC = {
            Provided: actualLrc,
            Calculated: expectedLrc,
            IsValid: lrcValid
          };
        }
        
        return JSON.stringify(result, null, 2);
      }
      return 'Invalid Track 2 format';
    } catch {
      return 'Failed to parse Track 2 data';
    }
  };

  const handleInput = (val: string) => {
    setInput(val);
    setOutput(parseTrack2(val));
  };

  return (
    <ToolWorkspace
      input={
        <ToolInput
          value={input}
          onChange={handleInput}
          placeholder="e.g. ;4000000000000000=2512101000000000000?5"
          label="Track 2 Magnetic Stripe Data"
        />
      }
      output={
        <ToolResultArea
          value={output}
          label="Parsed Track 2 Fields"
          language="json"
        />
      }
    />
  );
}
