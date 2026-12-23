'use client';

import React from 'react';
import { Lock, Key } from 'lucide-react';

interface NotePasswordGateProps {
  isEncrypted: boolean;
  isEncrypting: boolean;
  unlockPassword: string;
  setUnlockPassword: (val: string) => void;
  unlockError: string;
  onUnlockSubmit: (e: React.FormEvent) => void;
  onCancelUnlock: () => void;
  encryptionPassword: string;
  setEncryptionPassword: (val: string) => void;
  confirmPassword: string;
  setConfirmPassword: (val: string) => void;
  encryptionError: string;
  onEncryptSubmit: (e: React.FormEvent) => void;
  onCancelEncrypt: () => void;
}

export function NotePasswordGate({
  isEncrypted,
  isEncrypting,
  unlockPassword,
  setUnlockPassword,
  unlockError,
  onUnlockSubmit,
  onCancelUnlock,
  encryptionPassword,
  setEncryptionPassword,
  confirmPassword,
  setConfirmPassword,
  encryptionError,
  onEncryptSubmit,
  onCancelEncrypt
}: NotePasswordGateProps) {
  if (isEncrypted && !isEncrypting) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-6 max-w-md mx-auto">
        <div className="w-16 h-16 rounded-full bg-error/10 text-error flex items-center justify-center shadow-lg">
          <Lock size={32} aria-hidden="true" />
        </div>
        <div className="space-y-2">
          <h3 className="text-2xl font-black text-text">Secure Encrypted Note</h3>
          <p className="text-sm text-text-3">
            This note is locked with AES-256 encryption. Enter the password to decrypt it.
          </p>
        </div>
        <form onSubmit={onUnlockSubmit} className="w-full space-y-4">
          <label htmlFor="note-unlock-password" className="sr-only">Decryption password</label>
          <input
            id="note-unlock-password"
            type="password"
            value={unlockPassword}
            onChange={(e) => setUnlockPassword(e.target.value)}
            placeholder="Password"
            className="w-full min-h-11 bg-bg border border-border rounded-2xl py-3 px-4 text-center text-sm focus:outline-none focus:border-primary/50 focus:ring-4 focus:ring-primary/5 transition-all"
          />
          {unlockError && (
            <p role="alert" className="text-xs text-error font-semibold">{unlockError}</p>
          )}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onCancelUnlock}
              className="flex-1 min-h-11 py-3 px-4 bg-surface hover:bg-bg border border-border rounded-xl text-tiny font-bold uppercase tracking-widest-sm text-text-3 hover:text-text transition-all"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-1 min-h-11 py-3 px-4 bg-primary hover:bg-primary-hover text-light-text rounded-xl text-tiny font-bold uppercase tracking-widest-sm transition-all shadow-lg"
            >
              Unlock
            </button>
          </div>
        </form>
      </div>
    );
  }

  if (isEncrypting) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-6 max-w-md mx-auto">
        <div className="w-16 h-16 rounded-full bg-primary/10 text-primary flex items-center justify-center shadow-lg">
          <Key size={32} aria-hidden="true" />
        </div>
        <div className="space-y-2">
          <h3 className="text-2xl font-black text-text">Encrypt Note</h3>
          <p className="text-sm text-text-3">
            Set a password to encrypt this note. Make sure to remember it, as it cannot be recovered.
          </p>
        </div>
        <form onSubmit={onEncryptSubmit} className="w-full space-y-4">
          <label htmlFor="note-encrypt-password" className="sr-only">Encryption password</label>
          <input
            id="note-encrypt-password"
            type="password"
            value={encryptionPassword}
            onChange={(e) => setEncryptionPassword(e.target.value)}
            placeholder="Enter Password"
            className="w-full min-h-11 bg-bg border border-border rounded-2xl py-3 px-4 text-center text-sm focus:outline-none focus:border-primary/50 focus:ring-4 focus:ring-primary/5 transition-all"
          />
          <label htmlFor="note-encrypt-confirm" className="sr-only">Confirm encryption password</label>
          <input
            id="note-encrypt-confirm"
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Confirm Password"
            className="w-full min-h-11 bg-bg border border-border rounded-2xl py-3 px-4 text-center text-sm focus:outline-none focus:border-primary/50 focus:ring-4 focus:ring-primary/5 transition-all"
          />
          {encryptionError && (
            <p role="alert" className="text-xs text-error font-semibold">{encryptionError}</p>
          )}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onCancelEncrypt}
              className="flex-1 min-h-11 py-3 px-4 bg-surface hover:bg-bg border border-border rounded-xl text-tiny font-bold uppercase tracking-widest-sm text-text-3 hover:text-text transition-all"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-1 min-h-11 py-3 px-4 bg-primary hover:bg-primary-hover text-light-text rounded-xl text-tiny font-bold uppercase tracking-widest-sm transition-all shadow-lg"
            >
              Encrypt
            </button>
          </div>
        </form>
      </div>
    );
  }

  return null;
}
