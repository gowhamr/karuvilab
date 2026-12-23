import { ToolContent } from '../../registry/types';

export const unitConverter: ToolContent = {
  detailedDescription: `
# KaruviLab Elite Learning Hub: Unit Conversion & The Floating Point Problem

Welcome to the engineering guide to Unit Conversion. This handbook explains the hidden mathematical dangers of converting data, and the most expensive software bug in space exploration history.

---

## 1. Prerequisites: The $125 Million Disaster

Unit conversion seems like simple multiplication, but it is one of the most lethal blind spots in software engineering. 

**The Mars Climate Orbiter:**
In 1999, NASA lost a $125 million spacecraft because of a unit conversion bug. The software provided by Lockheed Martin generated thruster data in **Imperial units** (pound-seconds). The software built by NASA read that exact same data expecting **Metric units** (newton-seconds). 
Because the software lacked strict typing and dimensional analysis, the spacecraft fired its thrusters too hard, entered the Martian atmosphere too low, and burned up.

---

## 2. Engineering Challenge: The Floating Point Crisis

When building a unit converter in JavaScript or Python, developers quickly run into the IEEE 754 Floating Point standard.

**The Bug:**
If you try to convert 0.1 miles and 0.2 miles, and add them together in JavaScript:
\`console.log(0.1 + 0.2)\`
The result is not \`0.3\`. The result is \`0.30000000000000004\`.

**Why?** Computers store numbers in Base-2 (Binary). Just like you cannot perfectly divide \`10\` by \`3\` in Base-10 (it becomes 3.33333...), a computer cannot perfectly represent \`0.1\` in Base-2. It creates an infinitely repeating binary fraction, which is eventually rounded off.

**The Fix:** Professional unit converters (especially those handling currency or scientific weights) never use standard floating-point numbers. They use **BigInt** (storing the number as an integer of the smallest unit, like cents instead of dollars) or external libraries like \`decimal.js\` to guarantee mathematical precision.

---

## 3. Advanced Concepts: Dimensional Analysis

Modern enterprise languages (like Rust or F#) can solve the NASA problem at compile time using **Dimensional Analysis**. 

Instead of passing a primitive \`Float\` (e.g., \`5.0\`), developers define strict types:
\`\`\`rust
let speed: MetersPerSecond = 5.0;
let distance: Miles = 10.0;
// The compiler will throw a fatal error if you try to add speed + distance!
\`\`\`
The compiler mathematically tracks the Units as if they were algebraic variables, ensuring that you can never accidentally mix Pounds and Newtons.

---

## 4. Production Workflows

- **E-Commerce Logistics:** Global shipping giants like Amazon rely on highly complex, real-time unit conversion engines to seamlessly translate product weights from Chinese Grams to American Ounces to calculate international freight taxes.
- **Frontend CSS:** Browsers constantly run unit conversion algorithms in the background, converting \`rem\`, \`em\`, and \`vh\` units into strict physical \`px\` coordinates on your monitor 60 times a second.

`,
  howTo: [
    "Select a measurement Category tab: Length, Weight, Volume, Temperature, Area, or Speed.",
    "Choose the From unit and enter your numeric input value.",
    "Select the To unit (or click Swap to reverse From and To immediately).",
    "Read the exact converted output alongside the live all-units comparison table, and copy any row cleanly.",
  ],
  faq: [
    {
      question: "Why do temperature conversions use a different formula than length or weight?",
      answer: "Most physical units (meters to feet, kilograms to pounds) share a common zero baseline and scale proportionally by multiplication. Celsius and Fahrenheit offset their freezing point (32°F = 0°C), requiring an affine shift before or after scaling.",
    },
    {
      question: "What categories are included in this Unit Converter?",
      answer: "You can convert Length, Weight, Volume, Temperature, Area, and Speed cleanly offline across metric, SI, and US/imperial units.",
    },
    {
      question: "How does the all-units table on the right help?",
      answer: "Every unit in the selected category updates simultaneously from your input value so you can compare e.g. meters to km, cm, mm, inches, feet, yards, and miles in one view.",
    },
    {
      question: "Why are numbers formatted up to 10 significant digits?",
      answer: "Rounding cleanly with 10-digit precision avoids noisy binary floating-point artifacts such as 0.30000000000000004 while retaining high practical engineering accuracy.",
    },
    {
      question: "Does converting measurements run offline without uploads?",
      answer: "Yes. Every conversion formula is bundled locally and runs in browser JavaScript with zero server calls.",
    },
  ],
  useCases: [
    "Converting mechanical blueprint tolerances between millimetres, centimetres, inches, and feet.",
    "Translating US shipping weights (pounds, ounces) into metric kilograms and grams.",
    "Comparing cooking liquids across millilitres, litres, US gallons, and fluid ounces.",
    "Checking land parcels in square feet, square metres, acres, and hectares.",
  ],
  examples: [
    {
      label: "Length Metric to Imperial",
      input: "Category: Length | From: 100 m | To: ft",
      output: "328.0839895 ft (plus simultaneous km, cm, in, yd, mi table rows)",
      description: "Converts metres accurately to feet and displays every length unit together.",
    },
    {
      label: "Affine Temperature Conversion",
      input: "Category: Temperature | From: 100 °C | To: °F",
      output: "212 °F (and 373.15 K in comparison table)",
      description: "Demonstrates boiling point conversion across Celsius, Fahrenheit, and Kelvin.",
    },
    {
      label: "Land Area Acreage Check",
      input: "Category: Area | From: 1 ac | To: ft²",
      output: "43,560.068 ft² / 0.404686 ha",
      description: "Quick real-estate and civil engineering area equivalence.",
    },
  ],
  commonErrors: [
    {
      error: "Confusing US Gallons with UK Imperial Gallons",
      fix: "Volume conversions here use standard US liquid gallons (1 US gal ≈ 3.78541 L) rather than Imperial gallons (≈ 4.546 L).",
    },
    {
      error: "Entering Commas in Raw Number Inputs",
      fix: "Type plain numeric digits and decimals (for example 1250.5) inside the input field.",
    },
  ],
  alternatives: ["Smart Unit Converter", "Data Size Calculator", "Percentage Calculator"],
};
