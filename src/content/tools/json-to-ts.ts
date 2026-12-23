import { ToolContent } from '../../registry/types';

export const jsonToTs: ToolContent = {
  detailedDescription: `
<p>The JSON to TypeScript tool is designed for developers who need to quickly generate TypeScript interfaces from JSON objects. It seamlessly handles deeply nested objects, arrays, and primitive values, inferring types on the fly.</p>

<p>Generating TypeScript types by hand for large API payloads can be tedious and error-prone. This browser-based utility automates the process completely on your device without sending any data to a remote server, ensuring data privacy.</p>
`,
  howTo: [
    "<strong>Input JSON:</strong> Paste your raw JSON data in the left panel.",
    "<strong>View Interfaces:</strong> The generated TypeScript interfaces will appear immediately in the right panel.",
    "<strong>Copy:</strong> Click the 'Copy' button to copy the TypeScript code to your clipboard."
  ],
  faq: [
    {
      question: "Is my JSON data sent to a server?",
      answer: "No, all processing happens entirely within your browser locally. No data is sent or stored externally."
    },
    {
      question: "How does it handle nested objects?",
      answer: "It automatically generates a separate interface for each nested object to keep your code clean and manageable."
    },
    {
      question: "How are arrays of objects inferred?",
      answer: "Object arrays inspect element properties across items so shared keys and optional fields map into clean interface definitions."
    },
    {
      question: "What happens with special characters in JSON keys?",
      answer: "Keys containing hyphens, spaces, or non-identifier characters are automatically quoted in the generated TypeScript interface."
    },
    {
      question: "Can I choose the root interface name?",
      answer: "Yes. You can configure the top-level interface name in the generator controls before copying the TypeScript output."
    }
  ],
  useCases: [
    "Generating types from API payloads.",
    "Quickly typing configuration objects.",
    "Prototyping TypeScript data models."
  ],
  examples: [
    {
      input: '{"user": {"id": 1, "name": "John", "active": true}}',
      output: `interface RootObject {\n  user: User;\n}\n\ninterface User {\n  id: number;\n  name: string;\n  active: boolean;\n}`,
      description: "Generating types for a nested JSON object."
    }
  ],
  commonErrors: [
    {
      error: "Invalid JSON format",
      fix: "Ensure your JSON is well-formed with double quotes for keys and string values."
    }
  ],
  alternatives: ["MakeTypes", "quicktype"]
};
