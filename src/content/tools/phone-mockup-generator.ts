import { ToolContent } from '../../registry/types';

export const phoneMockupGenerator: ToolContent = {
  detailedDescription: `
<p>The KaruviLab Phone Mockup Generator frames UI screenshots cleanly inside vector-drawn hardware silhouettes—iPhone 15 Pro (Dynamic Island), Google Pixel 8 (punch-hole bezel), and iPad Pro 12.9" —directly inside your browser. Operating 100% locally with zero file uploads or external rendering servers, it renders metallic device rims, side hardware buttons, soft drop shadows, and customizable solid backdrops onto an HTML5 Canvas and exports crisp PNG files ready for app stores and portfolios.</p>

<p>Dropping raw rectangular screenshots into landing pages or slide decks looks unfinished, while heavyweight PSD templates slow down quick iterations:</p>
<ul>
  <li><strong>Aspect-Safe Center Framing:</strong> Scales and center-crops uploaded screenshots proportionally to fill the rounded screen cutout without stretching UI typography or icons.</li>
  <li><strong>Three Hardware Profiles &amp; Two Finishes:</strong> Toggle between iPhone 15 Pro, Pixel 8, and iPad Pro 12.9" in Space Black or Silver metallic rims.</li>
  <li><strong>Custom Canvas Backdrop:</strong> Pick preset brand colors or any hex hue via the color picker while keeping uploaded screenshots strictly private in browser memory.</li>
</ul>
`,
  howTo: [
    "Upload or drag and drop an app screenshot or UI export into the Screenshot drop zone.",
    "Choose a hardware frame under Select Device (iPhone 15 Pro, Pixel 8, or iPad Pro 12.9\").",
    "Select Space Black or Silver finish and pick a preset or custom hex Background Color.",
    "Review the live canvas mockup preview and click Download to save the composite PNG locally.",
  ],
  faq: [
    {
      question: "Does the Phone Mockup Generator upload my confidential app designs?",
      answer: "No. Everything is composited directly on an HTML5 Canvas inside browser memory—your screenshots never leave your device.",
    },
    {
      question: "What happens if my screenshot aspect ratio differs slightly from the chosen phone screen?",
      answer: "The renderer scales your image cleanly to cover the screen frame proportionally and clips the rounded screen corners cleanly underneath the bezel without distorting UI circles or text.",
    },
    {
      question: "Which devices and frame finishes are built in?",
      answer: "You can switch among iPhone 15 Pro (with Dynamic Island), Pixel 8 (with punch-hole camera), and iPad Pro 12.9\" in either Space Black or Silver frames.",
    },
    {
      question: "Can I use exported mockup PNGs for App Store screenshots and commercial landing pages?",
      answer: "Yes. Exported PNG files are generated procedurally on your local canvas and are free for personal or commercial presentations.",
    },
    {
      question: "Does the tool work offline after page load?",
      answer: "Yes. Since device bezels are drawn procedurally on canvas rather than fetched from external asset CDNs, offline usage works out of the box.",
    },
  ],
  useCases: [
    "Framing iOS and Android beta screenshots cleanly for pitch decks and Release Notes.",
    "Generating App Store and Play Store feature graphics without opening desktop design suites.",
    "Creating consistent portfolio hero mockups across Space Black and Silver hardware finishes.",
    "Framing tablet dashboards inside the iPad Pro 12.9\" canvas profile.",
  ],
  examples: [
    {
      label: "iOS App Store Promo Card",
      input: "1179×2556 portrait UI screenshot | Device: iPhone 15 Pro | Color: Space Black | BG: #4F46E5",
      output: "Composite PNG with Dynamic Island bezel, drop shadow, and indigo canvas backdrop",
      description: "Frames raw simulator captures into presentation-grade promo assets.",
    },
    {
      label: "Android Feature Showcase",
      input: "1080×2400 screenshot | Device: Pixel 8 | Color: Silver | BG: #FFFFFF",
      output: "Clean Silver Pixel frame on crisp white background",
      description: "Ideal for product documentation and light-themed SaaS feature sections.",
    },
    {
      label: "Tablet Analytics Dashboard Frame",
      input: "2048×2732 iPad dashboard capture | Device: iPad Pro 12.9\" | Color: Space Black",
      output: "10px rounded inner-bezel tablet mockup exported as PNG",
      description: "Highlights wide mobile/tablet views without edge clipping.",
    },
  ],
  commonErrors: [
    {
      error: "Uploading a Wide Desktop Landscape Image Into a Tall Portrait Phone Frame",
      fix: "Center-cover cropping preserves proportions, so wide 16:9 captures trim their left and right edges in portrait frames—use portrait screenshots for phone frames or iPad Pro for taller dashboards.",
    },
    {
      error: "Important UI Buttons Hidden Near the Top-Center Dynamic Island",
      fix: "Leave safe-area top status-bar padding in mobile screenshots so Dynamic Island overlays sit above app navigation bars.",
    },
  ],
  alternatives: ["Image Resizer", "Image Cropper", "Image Padding", "Image Compressor"],
};
