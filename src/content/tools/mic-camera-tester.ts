import { ToolContent } from '../../registry/types';

export const micCameraTesterContent: ToolContent = {
  detailedDescription:
    "<p>The <strong>Mic &amp; Camera Tester</strong> lets you verify your webcam preview, microphone sensitivity, and hardware device selection directly inside your browser before joining calls or recording sessions. Unlike cloud meeting test rooms, audio and video streams flow straight from your device hardware into local browser elements with zero network upload and zero server storage.</p><p>Select specific camera and microphone inputs from the enumerated device lists, monitor real-time Web Audio frequency levels on the input meter, inspect framing on the live muted preview, and download local PNG test snapshots directly from canvas memory without transmitting any frames.</p><p>Switching devices while a preview stream is running restarts capture cleanly against your newly chosen hardware, and all tracks and audio contexts release automatically as soon as you stop the test or leave the page.</p>",
  howTo: [
    "Choose your preferred camera and microphone from the device dropdown menus if multiple devices are attached.",
    "Click Start Test and approve your browser's camera and microphone permission prompt.",
    "Watch the live muted video preview and speak normally to confirm the Input Level meter rises smoothly.",
    "Switch cameras or microphones anytime while testing to compare framing and audio pickup quality.",
    "Click Snapshot to download a local PNG frame, or click Stop Test to release hardware locks immediately."
  ],
  examples: [
    {
      label: "Pre-Meeting Hardware Check",
      description: "Verify correct headset microphone pickup and camera framing privately.",
      input: "Select USB Microphone + Integrated Camera -> Click Start Test",
      output: "Live local video preview and responsive real-time audio level meter."
    },
    {
      label: "Switching Between Microphones",
      description: "Compare built-in laptop mic vs. external USB interface without leaving active preview.",
      input: "Change Microphone dropdown selection while Live stream is active",
      output: "Cleanly stops old tracks and restarts MediaStream capture on the new microphone."
    },
    {
      label: "Capture Lighting Test Snapshot",
      description: "Save a test image to check background lighting locally.",
      input: "Click Snapshot while camera stream is live",
      output: "Downloads snapshot-<timestamp>.png generated from the local video frame."
    }
  ],
  faq: [
    {
      question: "Is my camera video or microphone audio uploaded anywhere?",
      answer: "No. Both getUserMedia hardware streams and Web Audio analysis run purely locally in your browser's RAM with zero network transmission."
    },
    {
      question: "Why do I see generic labels like Camera instead of my device model initially?",
      answer: "Browsers conceal exact hardware device labels until you grant permission via Start Test; once granted, exact device names populate automatically."
    },
    {
      question: "Why does a test page require HTTPS or localhost?",
      answer: "Modern browsers restrict navigator.mediaDevices.getUserMedia() to secure contexts (HTTPS or localhost) to protect privacy on untrusted networks."
    },
    {
      question: "Can I use this tool offline once loaded?",
      answer: "Yes. Hardware previewing, audio metering, and local PNG snapshot downloads work completely offline."
    },
    {
      question: "Will other apps still be able to use my camera after testing?",
      answer: "Yes. Clicking Stop Test or navigating away stops every MediaStream track and closes the AudioContext immediately."
    }
  ],
  useCases: [
    "Verifying lighting, framing, and audio input levels before Zoom, Meet, or Teams calls.",
    "Testing external USB microphones, webcams, or virtual camera routing.",
    "Confirming whether browser site permissions are properly configured for a microphone.",
    "Checking whether a hardware camera privacy shutter is open or closed."
  ],
  commonErrors: [
    {
      error: "Permission denied when starting test",
      fix: "Click the lock/camera icon in your browser address bar, allow Camera and Microphone access for this site, and click Retry."
    },
    {
      error: "Device busy or could not access hardware",
      fix: "Close other video conferencing apps or browser tabs holding an exclusive lock on the camera or microphone and try again."
    }
  ]
};
