import { ToolContent } from '../../registry/types';

export const textUtility: ToolContent = {
  detailedDescription:
    "<p>The <strong>Text Utility</strong> provides an all-in-one browser workspace for formatting strings, normalizing identifier casing, cleaning messy copy, and tracking live word, character, line, sentence, paragraph, and reading-time metrics. Every transformation runs instantaneously in your browser memory with zero network uploads.</p><p>Convert between UPPERCASE, lowercase, Title Case, camelCase, snake_case, kebab-case, and PascalCase—including smart boundary detection so existing camelCase or hyphenated identifiers tokenize accurately. In the Transform and Clean sections, reverse strings or line order, deduplicate repeated lines, sort alphabetically (A-to-Z or Z-to-A), shuffle lines via Fisher-Yates randomization, trim per-line whitespace, strip blank lines, collapse horizontal spaces, or strip numbers and special characters.</p><p>Because both input and output display live counters side by side, you can verify exact reductions in line counts, characters, and words after chaining operations locally—even offline.</p>",
  howTo: [
    "Paste or type text into the Input area to view live Words, Characters, Lines, and Reading Time metrics.",
    "Click any operation button across Case, Transform, or Clean to generate the formatted output.",
    "Review the output summary counters and inspect the transformed text.",
    "Use the output actions to copy the formatted text cleanly or feed transformed lines into another pass."
  ],
  examples: [
    {
      label: "Developer Case Normalization",
      description: "Convert identifiers between camelCase and snake_case cleanly.",
      input: "myApiResponsePayload -> Click snake_case",
      output: "my_api_response_payload"
    },
    {
      label: "Deduplicate & Sort Lists",
      description: "Clean pasted tags or domains alphabetically in one workflow.",
      input: "zeta\nalpha\nalpha -> Remove Duplicates -> Sort A->Z",
      output: "alpha\nzeta"
    },
    {
      label: "Strip Blank Lines & Trim",
      description: "Tidy copied terminal output before pasting into documentation.",
      input: "  line 1  \n\n  line 2   -> Trim Whitespace -> Remove Blank Lines",
      output: "line 1\nline 2"
    }
  ],
  faq: [
    {
      question: "What is the difference between Trim Whitespace and Remove Extra Spaces?",
      answer: "Trim Whitespace strips leading and trailing spaces from every line, while Remove Extra Spaces collapses runs of repeated spaces or tabs inside lines into single spaces."
    },
    {
      question: "Does snake_case or kebab-case handle existing camelCase words?",
      answer: "Yes. Identifier boundaries such as myVariableName are split accurately into my_variable_name or my-variable-name."
    },
    {
      question: "Is my pasted text sent to any backend server?",
      answer: "No. All string transforms and statistics computations run purely in client-side browser memory."
    },
    {
      question: "Can I sort lines or remove duplicate lines?",
      answer: "Yes. Use Sort A->Z, Sort Z->A, Reverse Lines, Shuffle Lines, or Remove Duplicates in the Transform controls."
    },
    {
      question: "Does Text Utility work offline?",
      answer: "Yes. Once loaded, all conversions, cleaning tools, and metric counters work completely offline."
    }
  ],
  useCases: [
    "Converting column headers or API fields between camelCase, snake_case, and kebab-case.",
    "Cleaning pasted PDF or email excerpts with erratic spacing and empty lines.",
    "Sorting and deduplicating newline-delimited lists quickly in the browser.",
    "Checking word, character, sentence, and paragraph statistics simultaneously."
  ],
  commonErrors: [
    {
      error: "Line count differs from word count",
      fix: "Empty lines increase line count when newlines exist; run Remove Blank Lines first if you want a strict count of non-empty entries."
    },
    {
      error: "Title Case capitalizes small words like 'the' or 'of'",
      fix: "Title Case capitalizes every word boundary uniformly; review headings manually if adhering to AP or Chicago style exceptions."
    }
  ],
  alternatives: ["Text Case Converter", "Line Sorter & Deduper", "Word Counter"]
};
