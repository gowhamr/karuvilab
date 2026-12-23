import { ToolEntry } from '../types';

export const internetSpeedTest: ToolEntry = {
  "id": "internet-speed-test",
  "name": "Speed Tester",
  "desc": "Measure download speed, upload throughput, HTTP latency, and jitter from your browser via live Cloudflare test endpoints.",
  "href": "/utilities/internet-speed-test/",
  "category": "utilities",
  "keywords": [
    "speed test",
    "internet speed",
    "bandwidth",
    "wifi speed",
    "ping",
    "latency",
    "jitter"
  ],
  "status": "stable",
  "input": "none",
  "output": "text",
  "related": [
    "subnet-calculator",
    "url-parser",
    "url-cleaner"
  ],
  "requiresNetwork": true
};
