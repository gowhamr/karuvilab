import { ToolContent } from '../../registry/types';

export const yamlValidatorContent: ToolContent = {
  detailedDescription: `
<p>The <strong>YAML Validator</strong> parses, validates, and cross-converts YAML and JSON payloads inside a background <strong>Web Worker</strong> directly in your browser. Confidential Kubernetes manifests, Docker Compose specs, GitHub Actions workflows, and application configs remain strictly on your local machine.</p>

<p>In addition to standalone validation (checking indentation alignment, duplicate keys, and structural syntax), you can switch cleanly to <strong>YAML to JSON</strong> or <strong>JSON to YAML</strong> modes and share prefilled payloads cleanly via URL parameters without resetting edits on keystroke.</p>
`,
  howTo: [
    "Pick Validate YAML, YAML to JSON, or JSON to YAML from the workspace tabs.",
    "Paste your YAML configuration or JSON payload into the Input editor.",
    "Click Process to run worker-isolated validation with abort support.",
    "Inspect the validation confirmation (or exact parse diagnostic message) and copy any converted JSON/YAML output.",
  ],
  examples: [
    {
      label: "Validate Kubernetes Deployment Spec",
      input: "apiVersion: apps/v1\\nkind: Deployment\\nmetadata:\\n  name: web",
      output: "Valid confirmation verifying clean mapping structure and zero indentation errors",
      description: "Catches spacing mistakes before running kubectl apply.",
    },
    {
      label: "Detect Tab Indentation Mistake",
      input: "services:\\n\\tweb: {image: nginx}",
      output: "Clear YAML syntax error diagnostic flagging forbidden tab indentation",
      description: "Prevents silent CI pipeline failure caused by stray tabs.",
    },
    {
      label: "Inspect YAML Types as JSON",
      input: "Mode: YAML to JSON with mixed scalars and arrays",
      output: "Strict JSON revealing inferred booleans, numbers, and strings",
      description: "Exposes implicit typing ambiguities like unquoted YES/NO values immediately.",
    },
  ],
  faq: [
    {
      question: "Are my Kubernetes or CI configs uploaded to a server?",
      answer: "No. Validation runs locally in an isolated browser Web Worker with zero external server uploads.",
    },
    {
      question: "Does YAML Validator work offline?",
      answer: "Yes. Once loaded, all validation and JSON/YAML conversion capabilities work completely offline.",
    },
    {
      question: "Can it convert between YAML and JSON as well as validate?",
      answer: "Yes. Switch between Validate YAML, YAML to JSON, and JSON to YAML tabs inside the same workspace.",
    },
    {
      question: "Why does YAML fail when I paste code indented with tabs?",
      answer: "The YAML specification requires space characters for block indentation; tabs are rejected at parse time.",
    },
    {
      question: "What causes unexpected boolean values in YAML?",
      answer: "Older YAML 1.1 parsers convert unquoted words like yes/no/on/off into booleans—quote ambiguous codes like \"NO\" explicitly.",
    },
  ],
  useCases: [
    "Linting GitHub Actions, GitLab CI, and Docker Compose files locally before committing.",
    "Auditing YAML type coercion by converting questionable mappings into strict JSON.",
    "Troubleshooting broken Helm values files offline during deployment windows.",
  ],
  commonErrors: [
    {
      error: "Duplicate Mapping Keys or Misaligned Colon",
      fix: "Ensure every key has a space after ':' (key: value) and align sibling keys to identical space offsets.",
    },
  ],
  alternatives: ["YAML ↔ JSON Converter", "JSON Validator", "XML Formatter"],
};
