import { ToolContent } from '../../registry/types';

export const loremIpsum: ToolContent = {
  detailedDescription: `
<p>The KaruviLab Lorem Ipsum Generator produces deterministic-feeling placeholder text in words, sentences, or multi-sentence paragraphs for wireframes, typography stress tests, and responsive UI layouts. Operating 100% client-side with zero uploads or tracking, it supports Classic Latin, Tech jargon, Hipster copy, and Mixed dictionaries along with optional HTML paragraph tags.</p>

<p>Replacing realistic draft English with placeholder copy prevents reviewers from nitpicking headlines before typography and layout hierarchy are finalized:</p>
<ul>
  <li><strong>Flexible Units &amp; Range Control:</strong> Generate 1 to 100 words, sentences, or paragraphs, with customizable minimum and maximum sentences per paragraph.</li>
  <li><strong>Style Variants:</strong> Switch seamlessly between Classic Latin, Tech engineering terms, Hipster vocabulary, and Randomized mixes.</li>
  <li><strong>Plain Text or HTML Output:</strong> Toggle <code>&lt;p&gt;</code> tags on or off, copy directly, or download a clean <code>lorem-ipsum.txt</code> file while viewing live word, sentence, and paragraph counts.</li>
</ul>
`,
  howTo: [
    "Choose your target output unit: Words, Sentences, or Paragraphs.",
    "Adjust the Count slider or number input to set how many units to generate (1–100).",
    "Select a vocabulary Variant (Classic, Tech, Hipster, or Random) and toggle options like Start with 'Lorem ipsum...' or Include <p> tags.",
    "Click Regenerate anytime for fresh phrasing, or copy/download the resulting text from the output panel.",
  ],
  faq: [
    {
      question: "Why use Lorem Ipsum instead of random keyboard characters like 'asdf'?",
      answer: "Latin placeholder copy has natural letter frequency, word-length variation, and ascender/descender balance, allowing designers to evaluate font rendering and visual density accurately.",
    },
    {
      question: "Can I generate HTML paragraph tags directly for templates?",
      answer: "Yes. Enable Include <p> tags to wrap each generated paragraph cleanly in opening and closing HTML paragraph elements.",
    },
    {
      question: "What is the Tech vocabulary variant useful for?",
      answer: "The Tech variant populates developer jargon like endpoint, cache, webhook, and middleware so software dashboards and API card mockups fit domain word lengths.",
    },
    {
      question: "Why did minimum and maximum sentences per paragraph get clamped?",
      answer: "Setting minimum sentences above maximum automatically aligns the bounds so paragraph length ranges stay mathematically valid.",
    },
    {
      question: "Does generating placeholder text make any network requests?",
      answer: "No. Dictionaries live directly inside the browser bundle and run cleanly offline.",
    },
  ],
  useCases: [
    "Stress-testing responsive CSS grids, line clamps, and text truncation at different word counts.",
    "Populating Figma prototypes or React Storybook stories without inventing draft marketing copy.",
    "Testing CMS rich-text ingestion with multi-paragraph HTML strings.",
    "Comparing typography weight and line-height choices across screen breakpoints.",
  ],
  examples: [
    {
      label: "Three Classic HTML Paragraphs",
      input: "Unit: Paragraphs | Count: 3 | Variant: Classic | Include <p> tags: On",
      output: "<p>Lorem ipsum dolor sit amet, consectetur adipiscing elit...</p> (3 paragraphs)",
      description: "Ready-to-paste HTML blocks starting with the traditional opening sentence.",
    },
    {
      label: "Short UI Headline Test",
      input: "Unit: Words | Count: 8 | Variant: Classic | Start with Lorem: On",
      output: "Lorem ipsum dolor sit amet, consectetur adipiscing elit",
      description: "Exact 8-word snippet ideal for card titles and navigation previews.",
    },
    {
      label: "Developer Dashboard Copy",
      input: "Unit: Sentences | Count: 4 | Variant: Tech",
      output: "Four randomized technical-vocabulary sentences separated cleanly by periods.",
      description: "Simulates realistic engineering notes and changelog text.",
    },
  ],
  commonErrors: [
    {
      error: "Shipping Placeholder Copy to Production Pages",
      fix: "Always search production builds for 'Lorem ipsum' before launch—placeholder text harms both usability and search engine rankings.",
    },
    {
      error: "Testing Only Short Phrases When Designing Truncated UI Cards",
      fix: "Increase paragraph counts and sentence lengths to catch overflowing Flexbox or Grid layouts early.",
    },
  ],
  alternatives: ["Word Counter", "Text Case Converter", "Markdown Editor"],
};
