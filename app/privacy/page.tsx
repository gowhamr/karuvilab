import { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "Learn how KaruviLab protects your data. Discover our local-first, zero-upload processing philosophy and how we comply with GDPR and CCPA privacy standards.",
  alternates: {
    canonical: "https://karuvilab.com/privacy/",
  },
};

export default function PrivacyPolicy() {
  return (
    <div className="max-w-4xl mx-auto px-6 py-16 space-y-8">
      <h1 className="text-4xl font-black tracking-tight text-text">Privacy Policy</h1>
      <p className="text-text-4 font-bold">Effective Date: May 30, 2026</p>

      <section className="space-y-4 text-text-2 leading-relaxed">
        <h2 className="text-2xl font-black text-text">1. Introduction & Our Privacy Philosophy</h2>
        <p>
          Welcome to KaruviLab ("KV", "we", "our", "us"). We are fundamentally committed to your privacy.
          KaruviLab is built on a <strong>Local-First</strong> architecture: core document, image, PDF, security,
          calculator, and developer tools process your files and inputs directly inside your web browser without uploading
          them to KaruviLab servers. Where specific utilities require network requests (such as live currency rates,
          network speed tests, optional password breach prefix checks, or submitting feedback), those flows are explicitly
          disclosed below.
        </p>
      </section>

      <section className="space-y-4 text-text-2 leading-relaxed">
        <h2 className="text-2xl font-black text-text">2. Information We Do Not Collect</h2>
        <p>Because core tool processing runs locally in your browser, we <strong>do not</strong> collect, store, or have server-side access to:</p>
        <ul className="list-disc pl-6 space-y-2">
          <li>The contents of any files (PDFs, Images, Audio, Video) you process locally.</li>
          <li>Financial data entered into our calculators.</li>
          <li>Source code or text pasted into our local developer tools.</li>
          <li>Account passwords (we do not require account creation).</li>
        </ul>
      </section>

      <section className="space-y-4 text-text-2 leading-relaxed">
        <h2 className="text-2xl font-black text-text">3. Information Transmitted or Collected</h2>
        <p>While local tool inputs remain on your device, limited data is transmitted in the following explicit cases:</p>
        <ul className="list-disc pl-6 space-y-2">
          <li><strong>Feedback & Support Submissions:</strong> If you submit the in-app Feedback modal or email us, we receive your email address, message, category, optional screenshot attachment, and browser/device diagnostic metadata (browser, OS, screen size, timezone, language, theme, app version) to investigate and respond to your report.</li>
          <li><strong>Bot Verification (Cloudflare Turnstile):</strong> Our feedback form loads Cloudflare Turnstile (<code>challenges.cloudflare.com</code>) to verify submissions and prevent automated spam.</li>
          <li><strong>Network-Enabled Utilities & Optional Lookups:</strong>
            <ul className="list-disc pl-6 mt-2 space-y-1">
              <li><em>Currency Converter:</em> Fetches public exchange rates from <code>cdn.jsdelivr.net</code>, <code>api.exchangerate-api.com</code>, or <code>api.frankfurter.dev</code> without sending your conversion amounts.</li>
              <li><em>Internet Speed Test:</em> Connects to <code>ipapi.co</code>, <code>speed.cloudflare.com</code>, <code>cdn.jsdelivr.net</code>, and <code>www.google.com</code> to measure latency and bandwidth.</li>
              <li><em>Password Generator (Optional Breach Check):</em> Uses the k-anonymity model by sending only the first 5 characters of a generated password&apos;s SHA-1 hash to <code>api.pwnedpasswords.com</code>; the full password and full hash never leave your browser.</li>
              <li><em>User-Directed External Requests:</em> Tools like API Tester and HTML Viewer (when you enable optional CDN presets) fetch only the external URLs you choose.</li>
            </ul>
          </li>
          <li><strong>Local Usage Counters:</strong> Tool usage and performance metrics displayed inside the app (e.g., Performance Inspector) are stored strictly in your browser&apos;s IndexedDB/LocalStorage and are not sent to external analytics servers.</li>
        </ul>
      </section>

      <section className="space-y-4 text-text-2 leading-relaxed">
        <h2 className="text-2xl font-black text-text">4. Browser Storage and Local Data Scope</h2>
        <p>KaruviLab currently serves no advertisements, does not load third-party advertising scripts, and does not track your browsing history across external websites.</p>
        <ul className="list-disc pl-6 space-y-2">
          <li><strong>Zero Advertising Trackers:</strong> We do not deploy third-party advertising scripts or behavioral ad tracking cookies.</li>
          <li><strong>No Data Selling or Sharing:</strong> Your file content, tool inputs, and usage behaviors are never monetized, rented, or shared with data brokers.</li>
          <li><strong>Local Storage Scope:</strong> We use your browser&apos;s native LocalStorage and IndexedDB strictly on your device to store your app settings (theme, font scaling), starred favorites, saved tool states (such as Notes drafts, calculator scenarios, custom templates, and color palettes), local performance metrics, and game high scores. All stored data physically remains on your device.</li>
        </ul>
      </section>

      <section className="space-y-4 text-text-2 leading-relaxed">
        <h2 className="text-2xl font-black text-text">5. Third-Party Infrastructure Services</h2>
        <p>When delivering static assets, optional CDN fallbacks, or feedback emails, the following third-party services may process standard network metadata (such as IP address) or submitted support payloads:</p>
        <ul className="list-disc pl-6 space-y-2">
          <li><strong>Hosting & Edge Delivery (Vercel / Cloudflare / GitHub Pages):</strong> Used for static asset delivery, server API routes (when hosted on SSR), and DDoS mitigation.</li>
          <li><strong>Cloudflare Turnstile:</strong> Used for anti-bot verification on feedback submissions.</li>
          <li><strong>Resend:</strong> Used strictly to deliver optional feedback messages sent via the in-app feedback modal to our support inbox.</li>
          <li><strong>Public CDNs (jsDelivr / unpkg):</strong> Used only as fallbacks for worker scripts (such as PDF.js) or user-selected library presets in HTML Viewer.</li>
        </ul>
      </section>

      <section className="space-y-4 text-text-2 leading-relaxed">
        <h2 className="text-2xl font-black text-text">6. Data Retention and Local Storage Controls</h2>
        <p>
          KaruviLab utilizes your browser's LocalStorage and IndexedDB to save your settings, tool drafts, calculator scenarios, and local history. 
          <strong>This data never leaves your device.</strong> You can manage or delete your local data at any time using the <strong>"Clear All Tool Data"</strong> control (to wipe tool drafts, history, and cached scenarios while retaining app settings) or the <strong>"Factory Reset App"</strong> control (to perform a complete wipe of all local storage, settings, favorites, and cached assets) in the KaruviLab Settings menu under Data Management, or by clearing your browser cache. Emails sent to support are retained only as long as necessary to resolve the inquiry.
        </p>
      </section>

      <section className="space-y-4 text-text-2 leading-relaxed">
        <h2 className="text-2xl font-black text-text">7. Your Privacy Rights (GDPR & CCPA Compliance)</h2>
        <p>Under global data protection laws (including GDPR and CCPA), KaruviLab enforces privacy by design. Because we do not collect personal profiles, harvest file data, or share data with ad brokers, your privacy rights are natively respected:</p>
        <ul className="list-disc pl-6 space-y-2">
          <li><strong>No Personal Data Sale or Sharing:</strong> KaruviLab does not "sell" or "share" personal information or browsing history under CCPA/CPRA definitions.</li>
          <li><strong>Right to Erasure & Data Control:</strong> You maintain 100% ownership of all local data. You can erase all saved tool settings, drafts, and local history at any time using "Clear All Tool Data" or "Factory Reset App" in Settings, or by clearing browser storage.</li>
          <li><strong>Right to Access:</strong> You may request information regarding any support communications or non-identifiable technical logs by contacting our privacy team.</li>
        </ul>
        <p>Because core tool data never leaves your device, you already maintain complete ownership and control over your files and inputs.</p>
      </section>

      <section className="space-y-4 text-text-2 leading-relaxed">
        <h2 className="text-2xl font-black text-text">8. Children's Privacy</h2>
        <p>
          KaruviLab's tools are designed for general audiences and professionals. We do not knowingly collect personally 
          identifiable information from children under the age of 13. If you believe a child has provided us with personal 
          data (e.g., via a support email), please contact us so we can delete it immediately.
        </p>
      </section>

      <section className="space-y-4 text-text-2 leading-relaxed">
        <h2 className="text-2xl font-black text-text">9. Contact Information</h2>
        <p>If you have any questions or concerns regarding this Privacy Policy, your data rights, or our browser-native architecture, please contact our Privacy Team.</p>
        <p><strong>Email:</strong> <a href="mailto:KaruviLab@proton.me" className="text-blue hover:underline">KaruviLab@proton.me</a></p>
      </section>
    </div>
  );
}