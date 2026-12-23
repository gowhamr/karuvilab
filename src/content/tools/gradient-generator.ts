import { ToolContent } from '../../registry/types';

export const gradientGenerator: ToolContent = {
  detailedDescription: `
The Gradient Generator helps front-end engineers and designers craft linear, radial, and conic CSS gradients visually in the browser. Add up to eight color stops, drag stop positions and angles, reverse stop order, explore starter presets, and switch seamlessly between standard CSS background rules and Tailwind CSS bracket classes.

Every gradient preview and generated snippet runs completely offline on your device without server round-trips or third-party dependencies.
`,
  howTo: [
    "Choose Linear, Radial, or Conic gradient mode in the controls panel.",
    "Adjust the gradient angle (for linear or conic) or shape (circle or ellipse for radial).",
    "Add, remove, reorder, or tune color stops and percentages—or click a curated preset below.",
    "Switch the output tab between CSS and Tailwind to copy the production-ready code."
  ],
  faq: [
    {
      question: "Which CSS gradient types are supported?",
      answer: "You can build linear-gradient, radial-gradient (circle or ellipse), and conic-gradient expressions visually."
    },
    {
      question: "How many color stops can I add?",
      answer: "Between 2 and 8 color stops are supported simultaneously, each with its own hex color and percentage position."
    },
    {
      question: "Can I export both raw CSS and Tailwind CSS syntax?",
      answer: "Yes. Use the CSS and Tailwind output tabs to switch formats and copy directly to your stylesheet or JSX."
    },
    {
      question: "Does this gradient builder send data over the network?",
      answer: "No. Everything is computed instantaneously in your browser with zero uploads or tracking."
    },
    {
      question: "What does Reverse Gradient do?",
      answer: "It mirrors each stop's percentage across 100% and reverses the stop sequence cleanly."
    }
  ],
  useCases: [
    "Designing hero section backgrounds and button surface gradients",
    "Generating quick Tailwind arbitrary gradient classes during UI prototyping",
    "Fine-tuning multi-stop radial and conic color transitions visually"
  ],
  examples: [
    {
      label: "90° Two-Stop Linear CTA",
      input: "Linear | 90deg | #4F46E5 0%, #3B82F6 100%",
      output: "background: linear-gradient(90deg, #4F46E5 0%, #3B82F6 100%);"
    },
    {
      label: "Radial Spotlight Surface",
      input: "Radial | circle | 3 color stops",
      output: "background: radial-gradient(circle at center, ...);"
    },
    {
      label: "Tailwind Bracket Export",
      input: "Output Tab: Tailwind",
      output: "bg-[linear-gradient(90deg,#4F46E5_0%,#3B82F6_100%)]"
    }
  ]
};
