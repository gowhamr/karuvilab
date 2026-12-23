import { ToolContent } from '../../registry/types';

export const wifiQrCodeContent: ToolContent = {
  detailedDescription: `
<p>The <strong>WiFi QR Code Generator</strong> encodes your wireless network SSID, security type (<strong>WPA/WPA2/WPA3</strong>, <strong>WEP</strong>, or <strong>None</strong>), password, and optional Hidden Network flag into a high-resolution scannable PNG QR code locally inside your browser.</p>

<p>Because WiFi passwords contain sensitive home or office credentials, KaruviLab generates every QR matrix inside local browser memory via ZXing-compliant <code>WIFI:S:...;T:...;</code> formatting—including automatic backslash escaping for special characters like <code>;</code>, <code>:</code>, and <code>\\</code>—so your passphrase never touches external QR generators.</p>
`,
  howTo: [
    "Type your exact case-sensitive wireless network name under SSID (Network Name).",
    "Choose Security Type (WPA, WEP, or None) and enter your passphrase if secured.",
    "Toggle Hidden Network if your access point does not broadcast its SSID publicly.",
    "Verify the live generated QR image on the right, then click Download QR Code to save a crisp 600px PNG.",
  ],
  examples: [
    {
      label: "Guest Living Room WPA2/WPA3 QR Poster",
      input: "SSID: StudioGuest, Security: WPA, Password: coffee-table-99",
      output: "Standard ZXing WIFI QR image ready to scan on iOS and Android cameras",
      description: "Lets visitors connect with one camera scan without dictating passwords.",
    },
    {
      label: "Passphrase Containing Special Semicolon/Colon",
      input: "SSID: Dev;Lab, Password: pass:word\\123",
      output: "Spec-escaped WIFI:S:Dev\\;Lab;T:WPA;P:pass\\:word\\\\123;; payload",
      description: "Escapes delimiters so phones never clip passwords midway.",
    },
    {
      label: "Open Lobby Network (No Password)",
      input: "SSID: CafeFree, Security: None",
      output: "Clean WIFI:S:CafeFree;T:nopass;; QR code omitting unnecessary password tokens",
      description: "Creates clean open-network connection codes.",
    },
  ],
  faq: [
    {
      question: "Are my WiFi SSID and password sent over the internet?",
      answer: "No. QR image synthesis runs 100% locally in browser memory—no passwords are transmitted anywhere.",
    },
    {
      question: "Do modern iPhones and Android phones scan these WiFi QR codes natively?",
      answer: "Yes. Both iOS Camera (iOS 11+) and Android Camera / WiFi Settings recognize the standard WIFI: ZXing format directly.",
    },
    {
      question: "What happens if my WiFi password contains semicolons, quotes, or colons?",
      answer: "The generator automatically backslash-escapes \\, ;, \", ',', and : according to the ZXing WiFi QR spec so mobile scanners parse the full key reliably.",
    },
    {
      question: "Does WPA mode also work on WPA2 and WPA3 routers?",
      answer: "Yes. In the ZXing WiFi QR format, T:WPA covers WPA, WPA2, and WPA3-Personal networks.",
    },
    {
      question: "Does this generator work offline?",
      answer: "Yes. Once loaded, local QR rendering works completely offline.",
    },
  ],
  useCases: [
    "Printing framed guest WiFi QR signs for offices, studios, or rentals cleanly offline.",
    "Sharing long random router passwords with teammates without typos.",
    "Connecting tablets cleanly to hidden SSID test networks.",
  ],
  commonErrors: [
    {
      error: "Phone Fails to Auto-Join Hidden SSID",
      fix: "Confirm Hidden Network is checked (appending H:true;) and verify case-sensitive SSID spelling.",
    },
  ],
  alternatives: ["QR Code Generator", "Password Generator", "Barcode Scanner"],
};
