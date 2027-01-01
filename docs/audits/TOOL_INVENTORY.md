# Tool Inventory

> **Snapshot & Discrepancy Notice (Revalidated 2027-01-01):** This file is a stale 2026-07-23 snapshot whose header declares `193` tools while the table below contains `157` tool rows (159 Markdown table lines including header and separator). It is preserved as a historical artifact. Authoritative live metrics on disk (2027-01-01) are **`238`** tool definitions in `src/registry/tools/*.ts` / `src/registry/core-registry.ts`, **`249`** `app/(tools)/**/page.tsx` routes, **`99`** Vitest unit/integration test files (after adding `image-worker-helpers.test.ts`, `p2p-transfer.test.ts`, and `passphrase.test.ts`), **`3`** Playwright E2E specs, **`5`** worker pools (`compute`, `media`, `heavy`, `ai`, `crypto`), **`7`** worker files under `src/workers/` (after removing dead `image.worker.ts`), and **`20`** store files.

Historical Snapshot Header Count: 193 (157 rows listed below)

| Tool Name | Category | Route | Status | Privacy | Offline |
|---|---|---|---|---|---|
| Aes Encrypt Decrypt | security | security-tools/aes-encrypt-decrypt/ | new | Client-side | Yes |
| Age Calculator | calculators | calculators/age-calculator/ | stable | Client-side | Yes |
| Audio Converter | media | media-tools/audio-converter/ | new | Client-side | Yes |
| Barcode & QR Scanner | utilities | utilities/barcode-scanner/ | new | Client-side | Yes |
| Base64 Encode/Decode | developer | developer-tools/base64/ | stable | Client-side | Yes |
| Base64url Converter | security | security-tools/base64url-converter/ | new | Client-side | Yes |
| Background Remover | image | image-tools/bg-remover/ | stable | Client-side | Yes |
| Bmi Calculator | calculators | calculators/bmi-calculator/ | new | Client-side | Yes |
| Box Shadow Generator | developer | developer-tools/box-shadow-generator/ | new | Client-side | Yes |
| Bulk Image Resize | image | image-tools/bulk-resizer/ | stable | Client-side | Yes |
| CAGR Calculator | calculators | calculators/cagr-calculator/ | new | Client-side | Yes |
| Calendar | productivity | productivity/calendar/ | stable | Client-side | Yes |
| Card Masker | security | security-tools/card-masker/ | new | Client-side | Yes |
| Chart & Graph Generator | productivity | productivity/chart-generator/ | new | Client-side | Yes |
| Cipher Tools | security | security-tools/cipher-tools/ | new | Client-side | Yes |
| Code Minifier | developer | developer-tools/code-minifier/ | stable | Client-side | Yes |
| Color Converter | developer | developer-tools/color-converter/ | new | Client-side | Yes |
| Color Palette Extractor | image | image-tools/color-palette-extractor/ | new | Client-side | Yes |
| Command Cheat Sheet | developer | developer-tools/command-cheat-sheet/ | new | Client-side | Yes |
| Compound Interest Calculator | calculators | calculators/compound-interest/ | stable | Client-side | Yes |
| Compress PDF | pdf | pdf-tools/compress-pdf/ | stable | Client-side | Yes |
| Compress | image | image-tools/compress/ | new | Client-side | Yes |
| Contrast Checker | developer | developer-tools/contrast-checker/ | new | Client-side | Yes |
| Core Banking Parser | banking | banking-tools/core-banking-parser/ | new | Client-side | Yes |
| Countdown Timer | productivity | productivity/countdown-timer/ | new | Client-side | Yes |
| Crontab Editor | developer | developer-tools/crontab-editor/ | new | Client-side | Yes |
| Csp Builder | security | security-tools/csp-builder/ | new | Client-side | Yes |
| Csr Generator | security | security-tools/csr-generator/ | new | Client-side | Yes |
| Csv To Json | developer | developer-tools/csv-to-json/ | new | Client-side | Yes |
| Currency Converter | calculators | calculators/currency-converter/ | stable | Client-side | Yes |
| Data Calculator | calculators | calculators/data-calculator/ | new | Client-side | Yes |
| Date Calculator | calculators | calculators/date-calculator/ | stable | Client-side | Yes |
| Diff Checker | developer | developer-tools/diff-checker/ | stable | Client-side | Yes |
| Directory Manifest | security | security-tools/directory-manifest/ | new | Client-side | Yes |
| Discount Calculator | calculators | calculators/discount-calculator/ | stable | Client-side | Yes |
| Ecdh Key Exchange | security | security-tools/ecdh-key-exchange/ | new | Client-side | Yes |
| Ecdsa Sign | security | security-tools/ecdsa-sign/ | new | Client-side | Yes |
| EMI Calculator | calculators | calculators/emi-calculator/ | stable | Client-side | Yes |
| Emv Tlv Tree | banking | banking-tools/emv-tlv-tree/ | new | Client-side | Yes |
| Extract Images | pdf | pdf-tools/extract-images/ | stable | Client-side | Yes |
| Fake Data Generator | developer | developer-tools/fake-data-generator/ | new | Client-side | Yes |
| Fixed Deposit (FD) | calculators | calculators/fd-calculator/ | new | Client-side | Yes |
| File Viewer & Diff | developer | file-tools/file-viewer-diff/ | new | Client-side | Yes |
| Financial Freedom Calculator | calculators | calculators/financial-freedom-calculator/ | stable | Client-side | Yes |
| Code Formatter | developer | developer-tools/format/ | stable | Client-side | Yes |
| Gif Creator | media | media-tools/gif-creator/ | new | Client-side | Yes |
| Glassmorphism Generator | developer | developer-tools/glassmorphism-generator/ | new | Client-side | Yes |
| Gradient Generator | developer | developer-tools/gradient-generator/ | new | Client-side | Yes |
| Grammar Checker | utilities | utilities/grammar-checker/ | stable | Client-side | Yes |
| Gratuity Calculator | calculators | calculators/gratuity-calculator/ | new | Client-side | Yes |
| GST Calculator | calculators | calculators/gst-calculator/ | stable | Client-side | Yes |
| Hash Generator | security | security-tools/hash-generator/ | stable | Client-side | Yes |
| Hash Map Visualizer | developer | developer-tools/hash-map-visualizer/ | new | Client-side | Yes |
| Hkdf Generator | security | security-tools/hkdf-generator/ | new | Client-side | Yes |
| Hmac Generator | security | security-tools/hmac-generator/ | new | Client-side | Yes |
| Hra Calculator | calculators | calculators/hra-calculator/ | new | Client-side | Yes |
| HTML Entities | security | security-tools/html-entities/ | stable | Client-side | Yes |
| HTML Online Viewer | developer | developer-tools/html-viewer/ | new | Client-side | Yes |
| Iban Validator | security | security-tools/iban-validator/ | new | Client-side | Yes |
| Image to Base64 | image | image-tools/image-base64/ | stable | Client-side | Yes |
| Image Compressor | image | image-tools/image-compressor/ | stable | Client-side | Yes |
| Image Converter | image | image-tools/image-converter/ | stable | Client-side | Yes |
| Image Crop | image | image-tools/image-crop/ | stable | Client-side | Yes |
| Image Resizer | image | image-tools/image-resizer/ | stable | Client-side | Yes |
| Image Seo | seo | seo-tools/image-seo/ | new | Client-side | Yes |
| Image to PDF | pdf | pdf-tools/image-to-pdf/ | stable | Client-side | Yes |
| Income Tax | calculators | calculators/income-tax/ | new | Client-side | Yes |
| Inflation Calculator | calculators | calculators/inflation-calculator/ | new | Client-side | Yes |
| Speed Tester | utilities | utilities/internet-speed-test/ | new | Client-side | Yes |
| Invoice Generator | calculators | calculators/invoice-generator/ | new | Client-side | Yes |
| Iso8583 Bitmap Decoder | security | security-tools/iso8583-bitmap-decoder/ | new | Client-side | Yes |
| Iso8583 Message Parser | security | security-tools/iso8583-message-parser/ | new | Client-side | Yes |
| JSON ↔ CSV | developer | developer-tools/json-csv/ | stable | Client-side | Yes |
| JSON Formatter | developer | developer-tools/json-formatter/ | stable | Client-side | Yes |
| JWT Decoder | security | security-tools/jwt-decoder/ | stable | Client-side | Yes |
| Lock / Unlock PDF | pdf | pdf-tools/lock-unlock/ | stable | Client-side | Yes |
| Log Analyzer | developer | developer-tools/log-analyzer/ | new | Client-side | Yes |
| Lorem Ipsum | developer | developer-tools/lorem-ipsum/ | new | Client-side | Yes |
| Luhn Validator | developer | developer-tools/luhn-validator/ | new | Client-side | Yes |
| Lumpsum Calculator | calculators | calculators/lumpsum-calculator/ | new | Client-side | Yes |
| Markdown Editor | utilities | utilities/markdown/ | stable | Client-side | Yes |
| Merge PDF | pdf | pdf-tools/merge-pdf/ | stable | Client-side | Yes |
| Meta Tags | seo | seo-tools/meta-tags/ | new | Client-side | Yes |
| Mic & Camera Tester | utilities | utilities/mic-camera-tester/ | new | Client-side | Yes |
| Mutual Fund Returns | calculators | calculators/mutual-fund-returns/ | new | Client-side | Yes |
| Nanoid Generator | developer | developer-tools/nanoid-generator/ | new | Client-side | Yes |
| Notes | productivity | productivity/notes/ | new | Client-side | Yes |
| Nps Calculator | calculators | calculators/nps-calculator/ | new | Client-side | Yes |
| Numeral & Encoding Converter | calculators | calculators/numeral-converter/ | stable | Client-side | Yes |
| Oauth Token Decoder | security | security-tools/oauth-token-decoder/ | new | Client-side | Yes |
| Og Preview | seo | seo-tools/og-preview/ | new | Client-side | Yes |
| Page Numbering | pdf | pdf-tools/page-numbering/ | stable | Client-side | Yes |
| Password Generator | security | security-tools/password-generator/ | stable | Client-side | Yes |
| Pbkdf2 Generator | security | security-tools/pbkdf2-generator/ | new | Client-side | Yes |
| PDF to Word | pdf | pdf-tools/pdf-to-word/ | stable | Client-side | Yes |
| Pem Viewer | security | security-tools/pem-viewer/ | new | Client-side | Yes |
| Percentage Calculator | calculators | calculators/percentage-calculator/ | stable | Client-side | Yes |
| Phone Mockup Generator | image | image-tools/phone-mockup-generator/ | new | Client-side | Yes |
| Pomodoro Timer | productivity | productivity/pomodoro-timer/ | new | Client-side | Yes |
| PPF Calculator | calculators | calculators/ppf-calculator/ | new | Client-side | Yes |
| Private Key Checker | security | security-tools/private-key-checker/ | new | Client-side | Yes |
| Public Key Inspector | security | security-tools/public-key-inspector/ | new | Client-side | Yes |
| QR Code Generator | utilities | utilities/qrcode/ | stable | Client-side | Yes |
| Recurring Deposit (RD) | calculators | calculators/rd-calculator/ | new | Client-side | Yes |
| Regex Tester | developer | developer-tools/regex/ | stable | Client-side | Yes |
| Retirement Planner | calculators | calculators/retirement-calculator/ | new | Client-side | Yes |
| Robots Txt | seo | seo-tools/robots-txt/ | new | Client-side | Yes |
| Rotate PDF | pdf | pdf-tools/rotate-pdf/ | stable | Client-side | Yes |
| Rsa Encrypt Decrypt | security | security-tools/rsa-encrypt-decrypt/ | new | Client-side | Yes |
| Rsa Key Generator | security | security-tools/rsa-key-generator/ | new | Client-side | Yes |
| Rsa Sign Verify | security | security-tools/rsa-sign-verify/ | new | Client-side | Yes |
| Safe-to-Spend | calculators | calculators/safe-to-spend/ | stable | Client-side | Yes |
| Salary Calculator | calculators | calculators/salary-calculator/ | stable | Client-side | Yes |
| Saml Decoder | security | security-tools/saml-decoder/ | new | Client-side | Yes |
| Scientific Calculator | calculators | calculators/scientific-calculator/ | new | Client-side | Yes |
| Seo Title | seo | seo-tools/seo-title/ | new | Client-side | Yes |
| Seo Tools | developer | developer-tools/seo-tools/ | new | Client-side | Yes |
| SIP Calculator | calculators | calculators/sip-calculator/ | stable | Client-side | Yes |
| Sitemap Generator | seo | seo-tools/sitemap-generator/ | new | Client-side | Yes |
| Slug Generator | seo | seo-tools/slug-generator/ | new | Client-side | Yes |
| Smart Unit Converter | calculators | calculators/smart-converter/ | stable | Client-side | Yes |
| Split & Copy | utilities | utilities/split-copy/ | stable | Client-side | Yes |
| Split PDF | pdf | pdf-tools/split-pdf/ | stable | Client-side | Yes |
| Sql Formatter | developer | developer-tools/sql-formatter/ | new | Client-side | Yes |
| Standard Calculator | calculators | calculators/standard-calculator/ | stable | Client-side | Yes |
| Stock Average | calculators | calculators/stock-average-calculator/ | new | Client-side | Yes |
| Stopwatch | productivity | productivity/stopwatch/ | new | Client-side | Yes |
| Swift Mt Mx | banking | banking-tools/swift-mt-mx/ | new | Client-side | Yes |
| SWP Calculator | calculators | calculators/swp-calculator/ | new | Client-side | Yes |
| Task Reminder | utilities | utilities/task-reminder/ | stable | Client-side | Yes |
| Tds Calculator | calculators | calculators/tds-calculator/ | new | Client-side | Yes |
| Text Case Converter | productivity | productivity/text-case-converter/ | new | Client-side | Yes |
| Text Sorter & Deduplicator | productivity | productivity/text-sorter-deduper/ | new | Client-side | Yes |
| Text Utility | utilities | utilities/text-utility/ | stable | Client-side | Yes |
| Time Calculator | calculators | calculators/time-calculator/ | stable | Client-side | Yes |
| Time Zone Converter | productivity | productivity/timezone-converter/ | new | Client-side | Yes |
| Tlv Parser | security | security-tools/tlv-parser/ | new | Client-side | Yes |
| Track 2 Parser | banking | banking-tools/track-2-parser/ | new | Client-side | Yes |
| Typing Speed Test | productivity | productivity/typing-speed-test/ | new | Client-side | Yes |
| Unit Converter | calculators | calculators/unit-converter/ | stable | Client-side | Yes |
| Unix Timestamp | developer | developer-tools/unix-timestamp/ | new | Client-side | Yes |
| URL Cleaner | utilities | utilities/url-cleaner/ | stable | Client-side | Yes |
| URL Encoder | developer | developer-tools/url-encoder/ | stable | Client-side | Yes |
| UTC ↔ IST | calculators | calculators/utc-ist-converter/ | stable | Client-side | Yes |
| Uuid Generator | developer | developer-tools/uuid-generator/ | new | Client-side | Yes |
| File Validator | utilities | utilities/validate/ | stable | Client-side | Yes |
| Video Metadata Viewer | media | media-tools/video-metadata-viewer/ | new | Client-side | Yes |
| Video Trim | media | media-tools/video-trim/ | new | Client-side | Yes |
| Watermark PDF | pdf | pdf-tools/watermark-pdf/ | stable | Client-side | Yes |
| WiFi QR Code Generator | productivity | productivity/wifi-qr-code/ | new | Client-side | Yes |
| Word Counter | productivity | productivity/word-counter/ | new | Client-side | Yes |
| Word To Pdf | pdf | pdf-tools/word-to-pdf/ | new | Client-side | Yes |
| Work Hours | calculators | calculators/work-hours/ | stable | Client-side | Yes |
| World Clock | calculators | calculators/world-clock/ | stable | Client-side | Yes |
| X509 Viewer | security | security-tools/x509-viewer/ | new | Client-side | Yes |
| Xml Formatter | developer | developer-tools/xml-formatter/ | new | Client-side | Yes |
| Yaml Json Converter | developer | developer-tools/yaml-json-converter/ | new | Client-side | Yes |
| Yaml Validator | developer | developer-tools/yaml-validator/ | new | Client-side | Yes |