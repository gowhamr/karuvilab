import type { Metadata } from "next";
import { CATEGORIES } from "@/src/tool-registry";
import { ToolShell } from "@/components/ui/ToolShell";
import { generateToolMetadata } from "@/src/lib/seo";
import { LearningHub, LearningSection } from "@/src/components/els/LearningHub";
import { QuizWidget } from "@/src/components/els/QuizWidget";
import JsonPathTesterClientWrapper from "./JsonPathTesterClientWrapper";

const toolId = "jsonpath-tester";
const cat = CATEGORIES.find((c) => c.id === "developer");

export const metadata: Metadata = generateToolMetadata(toolId);

const TOOL_CONTENT = {
  detailedDescription: `
### Why an Eval-Free JSONPath Evaluator Matters

Many legacy JavaScript JSONPath libraries compile filter predicates like \`[?(@.price < 10)]\` by concatenating user text into \`eval()\` or \`new Function()\`. When a query originates from a configuration file, shared URL, webhook rule, or teammate snippet, dynamic code evaluation turns a read-only data query into arbitrary JavaScript execution inside the browser or server runtime.

KaruviLab's **Eval-Free JSONPath Tester** replaces dynamic code generation with a strict character-by-character recursive-descent parser and typed abstract syntax tree (AST) evaluator in \`src/lib/jsonpath.ts\`. Every query is parsed into immutable selector and filter nodes (\`name\`, \`wildcard\`, \`index\`, \`slice\`, \`filter\`, logical \`&&\`/\`||\`, unary \`!\`, comparisons, and existence checks) and executed strictly against own properties of JSON objects and arrays.

### Supported Syntax & Honest Scope

This evaluator supports core JSONPath querying including root (\`$\`) and relative filter context (\`@\`), dot property access (\`.store\`, \`.*\`), recursive descent (\`..price\`, \`..*\`), bracket wildcards and quoted keys with JSON escape sequences, comma-separated selector unions, negative array indexing (\`[-1]\`), Python-style slices with positive or negative non-zero step (\`[1:4:2]\`), and boolean filter predicates (\`==\`, \`!=\`, \`<\`, \`<=\`, \`>\`, \`>=\`, \`&&\`, \`||\`, \`!\`, and existence checks such as \`[?(@.isbn)]\`).

To remain safe and predictable, this tool intentionally excludes arbitrary JavaScript script expressions (for example \`@.length - 1\`), regex match operators (\`=~\`), and RFC 9535 extension functions (\`match()\`, \`search()\`, \`count()\`). Comparisons with ordering operators (\`<\`, \`<=\`, \`>\`, \`>=\`) require matching types (number-to-number or string-to-string) and return \`false\` on missing or mismatched operands.

### Prototype-Key Blocking & Hard Execution Bounds

Before reading any object property, the evaluator checks an explicit deny-list (\`__proto__\`, \`constructor\`, \`prototype\`) and verifies own-property ownership via \`Object.prototype.hasOwnProperty.call\`. Try clicking the \`$.__proto__\` safety preset to confirm it returns zero matches without traversing the JavaScript prototype chain.

All execution runs locally in your browser with zero uploads and hard bounds defined in \`JSONPATH_LIMITS\`: queries are capped at **500 characters**, bracket and filter nesting at **32 levels**, traversal visits at **50,000 nodes**, and collected results at **5,000 matches**. When a visit or match cap is hit, the interface displays a **Truncated** warning badge so silent data loss cannot go unnoticed. Because evaluation executes synchronously on the main thread inside these strict limits, very large documents may briefly affect responsiveness while parsing or formatting JSON.

### Normalized Paths & Export Workflows

Switching to the **Normalized Paths Table** renders RFC 9535-style canonical bracket paths such as \`$['store']['book'][0]['author']\`, escaping control characters, backslashes, and single quotes. To keep mobile and desktop rendering smooth, the table caps DOM display at **200 rows** and displays an explicit count notice when more matches exist. Use **Copy JSON** or **Download JSON** (powered by \`blobManager.download\`) in the **Values JSON** view to export the complete matched value array.
`.trim(),
  howTo: [
    "Paste a JSON payload into the **JSON Document** editor, or keep the default Goessner bookstore sample loaded.",
    "Enter a JSONPath expression starting with `$` in the **JSONPath Expression** field, or click a quick preset chip such as `$.store.book[*].author` or `$..book[?(@.price < 10)]`.",
    "Check the live match badge and watch for the **Truncated** warning if your query exceeds 50,000 visited nodes or 5,000 matches.",
    "Toggle between **Values JSON** and **Normalized Paths Table** to inspect extracted values or canonical `$['...']` addresses (table preview capped at 200 rows).",
    "Click **Copy JSON**, **Copy Paths**, or **Download JSON** to export your results locally with zero server uploads.",
  ],
  useCases: [
    "Debug REST and GraphQL JSON payloads quickly without uploading private API responses to external query sites.",
    "Audit webhook filter expressions and API gateway extraction rules safely before deploying them to production.",
    "Generate RFC 9535-style normalized bracket paths for schema diffs, documentation, and automated test assertions.",
    "Verify prototype-key isolation (`$.__proto__`, `$.constructor`, `$.prototype`) when evaluating untrusted JSONPath queries.",
    "Slice arrays with negative indices and custom steps (`[1:4:2]`, `[-1]`) to inspect ordered event streams and logs.",
  ],
  examples: [
    {
      label: "All book authors",
      input: "$.store.book[*].author",
      output: '["Nigel Rees", "Evelyn Waugh", "Herman Melville", "J. R. R. Tolkien"]',
      description: "Extracts the author string from every element inside store.book.",
    },
    {
      label: "Filter by price",
      input: "$..book[?(@.price < 10)]",
      output: "2 matching book objects ($8.95 and $8.99)",
      description: "Evaluates a numeric comparison AST node strictly without eval().",
    },
    {
      label: "Prototype safety check",
      input: "$.__proto__",
      output: "[] (0 matches)",
      description: "Explicit UNSAFE_KEYS blocking prevents prototype-chain traversal.",
    },
  ],
  faq: [
    {
      question: "Does this JSONPath tester use eval() or new Function()?",
      answer:
        "No. It uses a zero-dependency recursive-descent parser and typed AST evaluator in `src/lib/jsonpath.ts`, avoiding dynamic code execution entirely.",
    },
    {
      question: "Why does `$.__proto__` return zero matches?",
      answer:
        "The evaluator blocks `__proto__`, `constructor`, and `prototype` keys explicitly and only inspects own properties of plain objects and arrays.",
    },
    {
      question: "Why is my result marked Truncated?",
      answer:
        "To prevent runaway CPU or memory usage in the browser tab, evaluation stops when it reaches 50,000 visited nodes or 5,000 matched nodes (`JSONPATH_LIMITS`). Narrow your selector or replace `..` with explicit paths.",
    },
    {
      question: "Are my JSON documents uploaded to a server?",
      answer:
        "No. Parsing, querying, formatting, and JSON export run entirely inside your browser with zero network requests.",
    },
  ],
};

export default function JsonPathTesterPage() {
  return (
    <ToolShell
      title="Eval-Free JSONPath Tester"
      description="Query JSON locally with a zero-eval recursive-descent AST evaluator, RFC 9535-style normalized paths, prototype-key blocking, and bounded traversal limits."
      category={cat}
      toolId={toolId}
      content={TOOL_CONTENT}
    >
      <JsonPathTesterClientWrapper />

      <LearningHub
        title="Safe JSONPath Parsing, Normalized Paths & Prototype Safety"
        description="Learn how an AST-based evaluator eliminates dynamic code execution risks while keeping query traversal bounded and predictable."
      >
        <LearningSection type="security" title="Why Eval-Free AST Evaluation Matters">
          <p>
            Traditional script-based JSONPath engines often rewrite{" "}
            <code>@.price &lt; 10</code> into JavaScript source passed to{" "}
            <code>eval()</code> or <code>new Function()</code>. That creates a
            code-injection surface whenever expressions come from user input,
            stored rules, or external APIs.
          </p>
          <p>
            Parsing directly into a closed AST lets the evaluator execute only
            whitelisted operations—property lookup, wildcards, slices, logical
            operators, existence checks, and type-safe comparisons—making arbitrary
            code execution structurally impossible.
          </p>
        </LearningSection>

        <LearningSection type="algorithm" title="Bounded Recursive-Descent Traversal">
          <p>
            Recursive descent (<code>..</code>) can multiply work rapidly on
            deeply nested or wide JSON trees. To keep browser tabs responsive,
            this evaluator uses an explicit iterative stack with a{" "}
            <code>WeakSet</code> cycle guard and hard caps enforced at every
            step: <strong>500</strong> query chars, <strong>32</strong> nesting
            levels, <strong>50,000</strong> visited nodes, and{" "}
            <strong>5,000</strong> matches.
          </p>
          <p>
            Whenever a limit trips, <code>truncated: true</code> is returned so
            you know the match list is partial rather than exhaustive.
          </p>
        </LearningSection>

        <LearningSection type="standards" title="RFC 9535-Style Normalized Paths">
          <p>
            Different queries can select the same value—for example,{" "}
            <code>$..book[-1].title</code> and{" "}
            <code>$.store.book[3].title</code>. Normalized paths canonicalize
            every match into unambiguous bracket notation such as{" "}
            <code>$[&apos;store&apos;][&apos;book&apos;][3][&apos;title&apos;]</code>,
            escaping backslashes, single quotes, and control characters so paths
            stay safe for logging, diffing, and test assertions.
          </p>
        </LearningSection>

        <LearningSection type="failures" title="Common Filter Gotchas">
          <ul className="list-disc pl-5 space-y-2">
            <li>
              <strong>Type-sensitive ordering:</strong>{" "}
              <code>@.price &lt; 10</code> matches numbers only; stringified
              numbers like <code>&quot;8.95&quot;</code> evaluate to{" "}
              <code>false</code> instead of coercing implicitly.
            </li>
            <li>
              <strong>Missing keys vs. falsey values:</strong> Existence filters
              like <code>[?(@.isbn)]</code> skip <code>undefined</code> keys
              while still matching owned keys whose value is <code>0</code>,{" "}
              <code>false</code>, <code>&quot;&quot;</code>, or <code>null</code>.
            </li>
            <li>
              <strong>Zero slice step:</strong> Slices require a non-zero step;
              expressions such as <code>[0:4:0]</code> fail immediately during
              parsing.
            </li>
          </ul>
        </LearningSection>

        <LearningSection type="general" title="Quick Syntax Reference" fullWidth>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 min-w-0 text-sm">
            <div className="min-w-0 bg-bg border border-border rounded-xl p-3.5 space-y-1">
              <p className="font-mono font-semibold text-accent-text">$.a.b / $[&apos;a-b&apos;]</p>
              <p className="text-text-2">Select own properties by dot or quoted bracket notation.</p>
            </div>
            <div className="min-w-0 bg-bg border border-border rounded-xl p-3.5 space-y-1">
              <p className="font-mono font-semibold text-accent-text">$..price / $..*</p>
              <p className="text-text-2">Depth-first recursive descent across nested arrays and objects.</p>
            </div>
            <div className="min-w-0 bg-bg border border-border rounded-xl p-3.5 space-y-1">
              <p className="font-mono font-semibold text-accent-text">[0] / [-1] / [1:4:2]</p>
              <p className="text-text-2">Zero-based index, negative tail index, and stepped array slice.</p>
            </div>
            <div className="min-w-0 bg-bg border border-border rounded-xl p-3.5 space-y-1">
              <p className="font-mono font-semibold text-accent-text">[?(@.isbn)]</p>
              <p className="text-text-2">Existence check retaining nodes that own the target property.</p>
            </div>
            <div className="min-w-0 bg-bg border border-border rounded-xl p-3.5 space-y-1">
              <p className="font-mono font-semibold text-accent-text">[?(@.price &lt; 10 &amp;&amp; @.isbn)]</p>
              <p className="text-text-2">Compound AST filter with strict type-matched comparisons.</p>
            </div>
            <div className="min-w-0 bg-bg border border-border rounded-xl p-3.5 space-y-1">
              <p className="font-mono font-semibold text-accent-text">$.__proto__</p>
              <p className="text-text-2">Blocked by explicit prototype-key deny-list (0 matches).</p>
            </div>
          </div>
        </LearningSection>

        <div className="md:col-span-2 lg:col-span-3 grid grid-cols-1 lg:grid-cols-2 gap-6 min-w-0">
          <QuizWidget
            question="Why does KaruviLab's JSONPath evaluator parse filter predicates into an AST instead of calling new Function()?"
            options={[
              {
                id: "a",
                text: "new Function() cannot compare floating-point numbers.",
                isCorrect: false,
                explanation:
                  "JavaScript's Function constructor can compare floats; the problem is security, not arithmetic capability.",
              },
              {
                id: "b",
                text: "Dynamic code generation lets untrusted queries execute arbitrary JavaScript, whereas an AST evaluator restricts execution to safe whitelisted operations.",
                isCorrect: true,
                explanation:
                  "AST evaluation eliminates eval()/new Function() injection risks while remaining strictly deterministic and bounded.",
              },
              {
                id: "c",
                text: "JSON.parse() forbids dynamic functions inside the same module.",
                isCorrect: false,
                explanation:
                  "JSON.parse() has no such restriction; avoiding dynamic evaluation is an explicit security guardrail (P-16).",
              },
              {
                id: "d",
                text: "AST evaluators automatically send queries to a backend API.",
                isCorrect: false,
                explanation:
                  "This evaluator runs 100% locally in your browser with zero network requests.",
              },
            ]}
          />
          <QuizWidget
            question="What happens when you run $.__proto__ against a valid JSON object in this tool?"
            options={[
              {
                id: "a",
                text: "It returns Object.prototype as the first matched value.",
                isCorrect: false,
                explanation:
                  "Prototype traversal is explicitly disabled to prevent prototype-chain exposure.",
              },
              {
                id: "b",
                text: "It throws a fatal browser SecurityError.",
                isCorrect: false,
                explanation:
                  "It does not throw; the property lookup safely reports no match.",
              },
              {
                id: "c",
                text: "It returns 0 matches because __proto__, constructor, and prototype are blocked by UNSAFE_KEYS and own-property checks.",
                isCorrect: true,
                explanation:
                  "getOwnSafeProperty() rejects unsafe keys before checking plain-object ownership, returning zero matches cleanly.",
              },
              {
                id: "d",
                text: "It falls back to returning all top-level keys of the document.",
                isCorrect: false,
                explanation:
                  "Blocked keys never widen into a wildcard match; they simply produce no match.",
              },
            ]}
          />
        </div>
      </LearningHub>
    </ToolShell>
  );
}
