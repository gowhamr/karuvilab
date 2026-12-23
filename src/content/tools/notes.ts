import { ToolContent } from '../../registry/types';

export const notesContent: ToolContent = {
  detailedDescription:
    "<p><strong>KV Notes</strong> is a private, local-first workspace for Markdown notes, interactive checklists, hand-drawn sketches, and client-side encrypted storage inside your browser&apos;s IndexedDB database. Every note stays strictly on your device without cloud accounts or remote transmission, while supporting folders, searchable tags, sorting, pinning, archiving, and a dedicated trash view.</p><p>When privacy requires stronger protection than browser isolation alone, individual notes can be locked using the Web Crypto API: key derivation runs <strong>PBKDF2</strong> with <strong>600,000 iterations of SHA-256</strong> and a random 16-byte salt, followed by <strong>AES-GCM 256-bit</strong> encryption with a random 12-byte initialization vector. Encrypted notes can be copied as portable ciphertext packages so another user with the same password can decrypt and import them without any server.</p><p>Beyond plain text editing, the editor includes live sanitized Markdown preview, image-to-text OCR extraction powered by local worker inference, browser speech-to-text dictation when supported, a canvas sketch pad, and offline export to Markdown, HTML, JSON, or ZIP archives.</p>",
  howTo: [
    "Click the floating plus button to create a new Markdown note or switch to checklist mode in the editor header.",
    "Organize notes into folders from the left sidebar, add lowercase tags in the editor footer, and pin priority notes to the top.",
    "Use the editor toolbar to dictate notes with speech recognition, extract text from images via OCR, or insert a hand-drawn canvas sketch.",
    "Open the options menu in the editor header to encrypt a note with a password, lock it, remove encryption, or copy its ciphertext package.",
    "Export individual notes (.md, .txt, .html, .json) or download a full ZIP or JSON backup via Search & Export, and import backups or ciphertext anytime."
  ],
  examples: [
    {
      label: "Markdown Technical Note",
      description: "Write structured documentation and toggle sanitized live HTML preview.",
      input: "# Release Notes\n- Verify local IndexedDB schema\n- Run offline ZIP backup",
      output: "Rendered Markdown preview with headings, formatted lists, and word/line metrics."
    },
    {
      label: "AES-GCM Encrypted Note",
      description: "Lock sensitive credentials or private journal entries client-side.",
      input: "Password -> PBKDF2 (600,000 SHA-256 iterations) + AES-GCM 256-bit",
      output: "Portable KVSECURE:... ciphertext package decryptable offline only with the password."
    },
    {
      label: "Checklists & Portable Archives",
      description: "Manage interactive to-do lists and back up active or archived notes.",
      input: "Click Export Notes -> Select scope (Active / Saved / All) -> Markdown ZIP",
      output: "Downloads an offline ZIP archive compiled in a browser Web Worker."
    }
  ],
  faq: [
    {
      question: "How does note encryption work technically?",
      answer: "Each encrypted note derives a 256-bit AES-GCM key from your password using Web Crypto PBKDF2 with 600,000 iterations of SHA-256 and a random 16-byte salt, encrypted with a fresh 12-byte IV."
    },
    {
      question: "Can KaruviLab recover a forgotten note password?",
      answer: "No. Passwords never leave browser memory and encrypted payloads cannot be decrypted without the original passphrase."
    },
    {
      question: "Where are my notes stored and do they leave my device?",
      answer: "All notes and folders are persisted in your browser's local IndexedDB database. Nothing is uploaded to KaruviLab servers."
    },
    {
      question: "What file formats can I import and export?",
      answer: "You can export individual notes as Markdown (.md), plain text (.txt), HTML (.html), or JSON (.json), export full backups as JSON or Markdown ZIP archives, and import JSON, .md, or .txt files as well as KVSECURE ciphertext."
    },
    {
      question: "Does voice dictation and OCR work in every browser?",
      answer: "Canvas sketching and IndexedDB notes work offline across modern browsers; OCR runs in a local worker pipeline, while voice dictation uses the browser's built-in SpeechRecognition API where supported."
    }
  ],
  useCases: [
    "Drafting private technical design notes and Markdown documentation offline.",
    "Encrypting sensitive recovery keys, journal entries, or personal reminders locally with AES-GCM.",
    "Capturing whiteboard snippets or printed text directly into notes via local OCR and canvas sketching.",
    "Maintaining portable daily checklists and backups without proprietary cloud lock-in."
  ],
  commonErrors: [
    {
      error: "Decryption failed with Incorrect Password",
      fix: "Verify keyboard layout/caps lock and confirm the full KVSECURE: ciphertext string was copied without trailing truncation."
    },
    {
      error: "Microphone dictation button is hidden",
      fix: "The Web Speech Recognition API is only exposed by supporting browsers (such as Chromium-based browsers) over secure contexts."
    }
  ]
};
