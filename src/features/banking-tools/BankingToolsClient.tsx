"use client";

import { useState } from 'react';
import { m, AnimatePresence } from 'framer-motion';

import CoreBankingParserClient from './components/CoreBankingParserClient';
import EmvTlvTreeClient from './components/EmvTlvTreeClient';
import SwiftMtMxClient from './components/SwiftMtMxClient';
import Track2ParserClient from './components/Track2ParserClient';

const tabs = [
  { id: 'core-banking-parser', label: 'Core Banking Parser' },
  { id: 'emv-tlv-tree', label: 'EMV TLV Tree' },
  { id: 'swift-mt-mx', label: 'SWIFT MT/MX' },
  { id: 'track-2-parser', label: 'Track 2 Parser' },
] as const;

type BankingTabId = (typeof tabs)[number]['id'];

export default function BankingToolsClient() {
  const [activeTab, setActiveTab] = useState<BankingTabId>(tabs[0].id);

  return (
    <div className="space-y-8">
      {/* Tab Navigation */}
      <div
        role="tablist"
        aria-label="Banking parser tools"
        className="flex overflow-x-auto no-scrollbar gap-2 pb-2"
      >
        {tabs.map((tab) => {
          const isSelected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              id={`banking-tab-${tab.id}`}
              aria-selected={isSelected}
              aria-controls={`banking-panel-${tab.id}`}
              onClick={() => setActiveTab(tab.id)}
              className={`whitespace-nowrap min-h-11 px-4 py-2 rounded-xl text-sm font-bold transition-colors relative cursor-pointer focus-visible:ring-2 focus-visible:ring-border-focus outline-none ${
                isSelected
                  ? 'text-white'
                  : 'text-text-3 hover:bg-hover hover:text-text'
              }`}
            >
              {isSelected && (
                <m.div
                  layoutId="bankingTabsBg"
                  className="absolute inset-0 bg-blue rounded-xl z-base"
                  transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                />
              )}
              <span className="relative z-content">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Render Active Tool */}
      <AnimatePresence mode="wait">
        <m.div
          key={activeTab}
          role="tabpanel"
          id={`banking-panel-${activeTab}`}
          aria-labelledby={`banking-tab-${activeTab}`}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          transition={{ duration: 0.2 }}
        >
          {activeTab === 'core-banking-parser' && <CoreBankingParserClient />}
          {activeTab === 'emv-tlv-tree' && <EmvTlvTreeClient />}
          {activeTab === 'swift-mt-mx' && <SwiftMtMxClient />}
          {activeTab === 'track-2-parser' && <Track2ParserClient />}
        </m.div>
      </AnimatePresence>
    </div>
  );
}
