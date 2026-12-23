import { ToolContent } from '../../registry/types';

export const smartConverter: ToolContent = {
  detailedDescription: `
<p>The KaruviLab Smart Unit Converter translates plain-English measurement queries such as <code>5 kg to lbs</code>, <code>72 F in C</code>, or <code>100 USD to INR</code> directly into exact numeric conversions in your browser. Running 100% locally with zero network requests, no AI latency, and no tracking telemetry, it uses deterministic regular-expression parsing paired with alias resolution across length, weight, volume, temperature, speed, and static reference currency pairs.</p>

<p>Instead of clicking through nested category dropdowns, typing a single phrase lets you jump immediately between unit families:</p>
<ul>
  <li><strong>Flexible Phrase Parsing:</strong> Recognizes spaced or compact inputs (e.g. <code>5kg to lbs</code> or <code>3 feet into cm</code>), plurals, negative temperatures, and compound speed units like <code>mph</code> and <code>km/h</code>.</li>
  <li><strong>One-Click Swap & Copy:</strong> Reverse any valid conversion pair instantly with the Swap button and copy the formatted result directly to your clipboard.</li>
  <li><strong>Transparent Offline Currency Notice:</strong> Currency conversions run offline against static built-in reference rates and clearly label results as approximations rather than live FX quotes.</li>
</ul>
`,
  howTo: [
    "Type a conversion phrase in plain text (for example, '5 kg to lbs' or '72 F in C') or tap one of the quick example pills.",
    "Inspect the parsed source unit, target unit, and numeric conversion in the Result panel.",
    "Click Swap to reverse the direction (such as lbs back to kg) without retyping.",
    "Click Copy Result to copy the converted value and unit label cleanly.",
  ],
  faq: [
    {
      question: "What measurement categories does Smart Unit Converter support?",
      answer: "It supports Length (m, km, cm, mm, in, ft, yd, mi), Weight (kg, g, mg, lb/lbs, oz), Temperature (C, F, K), Volume (L, ml, gal), Speed (km/h, mph, m/s), and approximate offline reference currencies.",
    },
    {
      question: "Can I type compact inputs without a space after the number?",
      answer: "Yes. Both spaced phrases like '5 kg to lbs' and compact queries like '5kg to lbs' or '500ml in l' parse cleanly using the keywords 'to', 'in', or 'into'.",
    },
    {
      question: "Are currency exchange rates fetched live from an API?",
      answer: "No. To remain 100% offline and privacy-preserving, currency pairs use built-in static reference rates clearly marked as approximate—always check a live FX quote before banking transfers.",
    },
    {
      question: "Why does converting between incompatible types like kg to cm fail?",
      answer: "Physical dimensions are strictly grouped; converting mass to length is physically undefined, so the tool alerts you instead of guessing.",
    },
    {
      question: "Is my conversion text sent to any LLM or remote server?",
      answer: "No. Deterministic regex parsing executes inside local JavaScript memory with zero external API calls.",
    },
  ],
  useCases: [
    "Converting recipe weights and liquid volumes between metric (g, ml, L) and US customary (oz, lbs, gal).",
    "Translating travel distances, elevations, and speed limits between miles/mph and km/km/h.",
    "Converting weather or baking temperatures across Celsius, Fahrenheit, and Kelvin.",
    "Checking quick approximate foreign currency comparisons while offline.",
  ],
  examples: [
    {
      label: "Compact Mass Conversion",
      input: "5kg to lbs",
      output: "5 kg = 11.023122 lbs",
      description: "Works seamlessly with or without whitespace between number and unit.",
    },
    {
      label: "Negative Temperature Conversion",
      input: "-40 C in F",
      output: "-40 c = -40 f",
      description: "Handles signed negative temperatures using affine scale conversion.",
    },
    {
      label: "Compound Speed Unit",
      input: "60 mph into km/h",
      output: "60 mph = 96.56064 km/h",
      description: "Supports slash-delimited speed units and alternate joiners like 'into'.",
    },
  ],
  commonErrors: [
    {
      error: "Trying to Convert Across Different Physical Dimensions (e.g. '10 kg to km')",
      fix: "Ensure both source and target units belong to the same group (mass, length, temperature, volume, speed, or currency).",
    },
    {
      error: "Omitting the Join Word ('to', 'in', or 'into')",
      fix: "Include 'to', 'in', or 'into' between the source unit and target unit so the parser unambiguously separates both sides.",
    },
  ],
  alternatives: ["Unit Converter", "Percentage Calculator", "Numeral Converter"],
};
