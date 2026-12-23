import { ToolContent } from '../../registry/types';

export const boxShadowGenerator: ToolContent = {
  detailedDescription: `
The **Box Shadow Generator** lets you compose single or multi-layer CSS <code>box-shadow</code> effects visually and export ready-to-use CSS or Tailwind utility classes.

Adjust horizontal offset (X), vertical offset (Y), blur radius, spread radius, color, opacity, and inset mode for up to six independent shadow layers. You can also start from built-in presets such as Soft, Medium, Hard, Glow Blue, Inner, and Layered, and customize preview background, box color, and border radius in real time.

All rendering and code generation run locally in your browser using CSS properties, with no server requests or external assets.
`,
  howTo: [
    "Start with the default layered shadow or pick one of the six presets in the Box Properties panel.",
    "Adjust X, Y, Blur, Spread, Color, Opacity, and the Inset toggle for each shadow layer.",
    "Click 'Add Layer' to stack up to six shadows for softer ambient depth, or remove unwanted layers.",
    "Customize the preview background color, box color, and border radius to test contrast against your layout.",
    "Switch between the CSS and Tailwind tabs, then copy the generated snippet."
  ],
  faq: [
    {
      question: "How many shadow layers can I stack?",
      answer: "You can combine up to six independent box-shadow layers in a single declaration. Layering subtle shadows with increasing blur and vertical offset produces smoother depth than a single heavy shadow."
    },
    {
      question: "What does the Inset checkbox do?",
      answer: "Enabling Inset adds the CSS `inset` keyword, flipping the shadow inside the element's border box to create recessed inputs, pressed buttons, or inner border highlights."
    },
    {
      question: "Can I export Tailwind CSS classes directly?",
      answer: "Yes. Switch to the Tailwind tab above the editor to copy an arbitrary `shadow-[...]` utility class formatted for Tailwind CSS."
    },
    {
      question: "Does this tool upload my styles or work offline?",
      answer: "No data leaves your browser. Everything renders client-side with native CSS and works offline once the page is loaded."
    }
  ],
  useCases: [
    "Designing subtle multi-layered card elevations for modern web interfaces.",
    "Creating recessed inner shadows for inputs, wells, and toggle tracks.",
    "Generating Tailwind arbitrary shadow classes without manually escaping spaces.",
    "Testing shadow visibility against custom light or dark surface colors."
  ]
};
