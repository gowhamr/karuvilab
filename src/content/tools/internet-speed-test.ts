import { ToolContent } from '../../registry/types';

export const internetSpeedTest: ToolContent = {
  detailedDescription:
    "<p>The <strong>Internet Speed Test</strong> measures your browser&apos;s real-time HTTP latency (ping), jitter, download throughput, and upload throughput without invasive tracking scripts, telemetry beacons, or third-party IP geolocation lookups. All calculations and chart rendering happen locally in your browser session while streaming test payloads directly against public Cloudflare speed test endpoints.</p><p>The test proceeds through three transparent stages: ten sequential lightweight latency probes to compute average ping and inter-sample jitter, a 5-second streamed download read calculating real-time Mbps via the Fetch Streams API, and a 2 MiB CORS upload POST measurement. Live thresholds summarize suitability for 4K streaming, online gaming latency targets, HD video calls, and multi-device households.</p><p>Because this utility measures end-to-end throughput using real HTTP endpoints over the network, active internet connectivity is required whenever you click Start Test. Results are kept strictly in local session memory and cleared on page reload.</p>",
  howTo: [
    "Confirm unnecessary background downloads or VPN bottlenecks are paused on your device if you want baseline ISP throughput.",
    "Click Start Test to run ten HTTP latency probes for unloaded ping and jitter.",
    "Wait through the 5-second streaming download phase followed by the upload throughput transfer.",
    "Review the live gauge, suitability cards (Streaming, Gaming, Video Calls, Multi-Device), and recent session history table.",
    "Click Stop Test anytime to abort active network requests immediately."
  ],
  examples: [
    {
      label: "4K Streaming Check",
      description: "Verify whether download bandwidth exceeds typical 25 Mbps streaming requirements.",
      input: "Start Test on home Wi-Fi",
      output: "Download >= 25 Mbps marks the Streaming readiness card as Optimal."
    },
    {
      label: "Low-Latency Gaming Check",
      description: "Check idle HTTP ping and jitter before joining real-time multiplayer matches.",
      input: "10 unloaded probe requests",
      output: "Average ping <= 50 ms marks Gaming stability Optimal alongside jitter in ms."
    },
    {
      label: "Video Conferencing Upload",
      description: "Confirm uplink bandwidth meets 5 Mbps HD meeting thresholds.",
      input: "2 MiB upload POST transfer",
      output: "Displays measured upload Mbps and flags Limited if below 5 Mbps."
    }
  ],
  faq: [
    {
      question: "Does this speed test send network traffic outside my browser?",
      answer: "Yes. Measuring live internet throughput requires exchanging test payloads over the network. When you start a test, requests are sent directly from your browser to public Cloudflare speed endpoints (speed.cloudflare.com) — no KaruviLab backend or telemetry script is involved."
    },
    {
      question: "Does this tool look up my IP address or geolocation automatically?",
      answer: "No. Unlike many speed testers, it does not query third-party IP geolocation APIs on page load."
    },
    {
      question: "What does Jitter represent?",
      answer: "Jitter is the average variation between consecutive ping samples. High jitter indicates unstable routing or Wi-Fi congestion, which can cause audio glitches in calls even when average latency looks low."
    },
    {
      question: "Why might browser results differ slightly from a native CLI test?",
      answer: "HTTP/TLS framing, browser TCP socket scheduling, extensions, and CPU load can introduce slight overhead compared with native socket utilities."
    },
    {
      question: "Can I cancel a test midway through?",
      answer: "Yes. Click Stop Test at any point to abort all in-flight Fetch requests cleanly via AbortSignal."
    }
  ],
  useCases: [
    "Verifying realized ISP download and upload speeds directly in the browser without installing software.",
    "Diagnosing Wi-Fi signal degradation or high jitter across different rooms.",
    "Comparing VPN tunnel throughput before and after connecting.",
    "Checking whether uplink bandwidth is sufficient prior to HD video calls or livestreams."
  ],
  commonErrors: [
    {
      error: "Latency probe or download/upload test fails",
      fix: "Confirm active internet access and ensure strict privacy extensions or corporate firewalls are not blocking requests to speed.cloudflare.com."
    },
    {
      error: "Measured speeds fluctuate wildly between runs",
      fix: "Pause background cloud backups, software updates, or streaming video on shared local networks before clicking Run Again."
    }
  ],
  alternatives: ["Cloudflare Speed Test", "Speedtest.net", "Fast.com"]
};
