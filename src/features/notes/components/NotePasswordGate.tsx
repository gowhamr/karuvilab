'use client';

import React, { useState } from 'react';
import { Lock, Key, Eye, EyeOff } from 'lucide-react';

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
  const [showUnlock, setShowUnlock] = useState(false);
  const [showEncrypt, setShowEncrypt] = useState(false);

  if (isEncrypted && !isEncrypting) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-6 sm:p-8 text-center space-y-6 max-w-md mx-auto w-full">
        <div className="w-16 h-16 rounded-full bg-error/10 text-error flex items-center justify-center shadow-lg">
          <Lock size={32} aria-hidden="true" />
        </div>
        <div className="space-y-2">
          <h3 className="text-2xl font-black text-text">Secure Encrypted Note</h3>
          <p className="text-sm text-text-3">
            This note is locked with AES-256-GCM encryption. Enter the password to decrypt it.
          </p>
        </div>
        <form onSubmit={onUnlockSubmit} className="w-full space-y-4">
          <div className="relative">
            <label htmlFor="note-unlock-password" className="sr-only">Decryption password</label>
            <input
              id="note-unlock-password"
              name="password"
              autoComplete="current-password"
              type={showUnlock ? "text" : "password"}
              value={unlockPassword}
              onChange={(e) => setUnlockPassword(e.target.value)}
              aria-invalid={Boolean(unlockError)}
              aria-describedby={unlockError ? "note-unlock-error" : undefined}
              placeholder="Password"
              className="w-full min-h-11 bg-bg border border-border rounded-2xl py-3 pl-4 pr-12 text-center text-sm focus:outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/40 transition-all"
            />
            <button
              type="button"
              onClick={() => setShowUnlock(v => !v)}
              aria-label={showUnlock ? "Hide password" : "Show password"}
              aria-pressed={showUnlock}
              className="min-w-11 min-h-11 flex items-center justify-center absolute right-1 top-1/2 -translate-y-1/2 text-text-4 hover:text-text rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {showUnlock ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
            </button>
          </div>
          {unlockError && (
            <p id="note-unlock-error" role="alert" className="text-xs text-error font-semibold">{unlockError}</p>
          )}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onCancelUnlock}
              className="flex-1 min-h-11 py-3 px-4 bg-surface hover:bg-bg border border-border rounded-xl text-tiny font-bold uppercase tracking-widest-sm text-text-3 hover:text-text transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-1 min-h-11 py-3 px-4 bg-primary hover:bg-primary-hover text-light-text rounded-xl text-tiny font-bold uppercase tracking-widest-sm transition-all shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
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
      <div className="flex-1 flex flex-col items-center justify-center p-6 sm:p-8 text-center space-y-6 max-w-md mx-auto w-full">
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
          <div className="relative">
            <label htmlFor="note-encrypt-password" className="sr-only">Encryption password</label>
            <input
              id="note-encrypt-password"
              name="new-password"
              autoComplete="new-password"
              type={showEncrypt ? "text" : "password"}
              value={encryptionPassword}
              onChange={(e) => setEncryptionPassword(e.target.value)}
              aria-invalid={Boolean(encryptionError)}
              aria-describedby={encryptionError ? "note-encrypt-error" : undefined}
              placeholder="Enter Password"
              className="w-full min-h-11 bg-bg border border-border rounded-2xl py-3 pl-4 pr-12 text-center text-sm focus:outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/40 transition-all"
            />
            <button
              type="button"
              onClick={() => setShowEncrypt(v => !v)}
              aria-label={showEncrypt ? "Hide passwords" : "Show passwords"}
              aria-pressed={showEncrypt}
              className="min-w-11 min-h-11 flex items-center justify-center absolute right-1 top-1/2 -translate-y-1/2 text-text-4 hover:text-text rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {showEncrypt ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
            </button>
          </div>
          <div>
            <label htmlFor="note-encrypt-confirm" className="sr-only">Confirm encryption password</label>
            <input
              id="note-encrypt-confirm"
              name="confirm-password"
              autoComplete="new-password"
              type={showEncrypt ? "text" : "password"}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              aria-invalid={Boolean(encryptionError)}
              aria-describedby={encryptionError ? "note-encrypt-error" : undefined}
              placeholder="Confirm Password"
              className="w-full min-h-11 bg-bg border border-border rounded-2xl py-3 px-4 text-center text-sm focus:outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/40 transition-all"
            />
          </div>
          {encryptionError && (
            <p id="note-encrypt-error" role="alert" className="text-xs text-error font-semibold">{encryptionError}</p>
          )}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onCancelEncrypt}
              className="flex-1 min-h-11 py-3 px-4 bg-surface hover:bg-bg border border-border rounded-xl text-tiny font-bold uppercase tracking-widest-sm text-text-3 hover:text-text transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-1 min-h-11 py-3 px-4 bg-primary hover:bg-primary-hover text-light-text rounded-xl text-tiny font-bold uppercase tracking-widest-sm transition-all shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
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
