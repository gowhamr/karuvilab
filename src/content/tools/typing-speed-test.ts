import { ToolContent } from '../../registry/types';

export const typingSpeedTestContent: ToolContent = {
  detailedDescription: `
<p>The <strong>Typing Speed Test</strong> measures real-time typing speed in <strong>Words Per Minute (WPM)</strong> and character accuracy completely inside your browser. As you type curated engineering passages, it tracks character-level correctness, logs personal-best WPM and accuracy offline in local IndexedDB storage, and surfaces your specific trouble keys upon completion.</p>

<p>Pasting is disabled cleanly inside the typing field so scores reflect authentic keyboard speed, making it ideal for benchmarking mechanical keyboards or practicing clean accuracy.</p>
`,
  howTo: [
    "Click the prompt area and immediately begin typing the displayed passage character by character.",
    "Watch live green/red feedback along with WPM, Accuracy %, and Time counters in the right panel.",
    "Finish typing the entire paragraph cleanly to unlock your Performance Summary, Typing Level tier, and Trouble Keys report.",
    "Click Next Test (or Skip anytime) to rotate cleanly to another passage while updating your IndexedDB best records.",
  ],
  examples: [
    {
      label: "Benchmark New Keyboard Switch Speed",
      input: "Complete full sample paragraph cleanly -> inspect WPM + Trouble Keys",
      output: "Net WPM, exact percentage accuracy, skill tier, and missed character breakdown",
      description: "Pinpoints exact keys causing typos instead of guessing.",
    },
    {
      label: "Improve Muscle Memory Without Distractions",
      input: "Backspace and correct errors immediately while watching accuracy card",
      output: "Real-time personal best comparison badge stored locally in browser IndexedDB",
      description: "Tracks last 10 runs offline with zero sign-up or telemetry.",
    },
    {
      label: "Spot Trouble Characters",
      input: "Type rapid camelCase / technical punctuation sequences",
      output: "Top missed characters card highlighting keys like Space or punctuation marks",
      description: "Targets drills directly at weak fingers.",
    },
  ],
  faq: [
    {
      question: "How is WPM calculated during the typing test?",
      answer: "Net WPM follows standard typing conventions: (correctCharacters / 5) divided by elapsed minutes.",
    },
    {
      question: "Where are my personal best WPM and session history saved?",
      answer: "Scores are stored locally inside your browser's IndexedDB storage—no accounts or analytics servers ever see them.",
    },
    {
      question: "Why is paste blocked in the typing box?",
      answer: "Disabling clipboard paste ensures every completed test reflects genuine manual keystrokes and accurate timing.",
    },
    {
      question: "Can I practice completely offline?",
      answer: "Yes. Passages and IndexedDB scoring work offline once the page loads.",
    },
    {
      question: "How can I push past an intermediate plateau?",
      answer: "Slow down until accuracy holds above 95% first—eliminating backspace corrections reliably raises net WPM faster than forcing sloppy bursts.",
    },
  ],
  useCases: [
    "Benchmarking keystroke comfort across laptops or split ergonomic keyboards.",
    "Practicing accuracy and spotting recurring typo keys offline.",
    "Warming up finger dexterity between coding blocks.",
  ],
  commonErrors: [
    {
      error: "Test Fails to Complete at Last Character",
      fix: "Watch for red highlighted Space or trailing period mismatches—correct the mismatched character to finish the prompt cleanly.",
    },
  ],
  alternatives: ["Word Counter", "Reaction Time Tester", "Pomodoro Timer"],
};
