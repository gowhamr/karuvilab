import { ToolEntry } from '../types';

export const micCameraTester: ToolEntry = {
  "id": "mic-camera-tester",
  "name": "Mic & Camera Tester",
  "desc": "Test your webcam feed, microphone input levels, device selectors, and local PNG snapshots privately in your browser before calls.",
  "href": "/utilities/mic-camera-tester/",
  "category": "utilities",
  "keywords": [
    "mic test",
    "camera test",
    "webcam",
    "microphone",
    "audio level",
    "online meeting"
  ],
  "difficulty": "beginner",
  "searchIntent": "informational",
  "priority": 0.7,
  "status": "stable",
  "input": "none",
  "output": "image",
  "related": [
    "audio-converter",
    "video-metadata-viewer",
    "barcode-scanner"
  ],
  "schemaType": "WebApplication",
  "requiresNetwork": false
};
