import { ToolContent } from '../../registry/types';

export const sqlFormatter: ToolContent = {
  detailedDescription: `
<p>The <strong>SQL Formatter</strong> cleans up compact, single-line, or ORM-generated SQL queries into readable, structured clause blocks locally inside your browser. It formats standard queries with configurable <strong>2-space</strong> or <strong>4-space</strong> indentation and lets you standardize keywords cleanly to uppercase or lowercase.</p>

<h3>Safe Token Handling &amp; Security Best Practices</h3>
<p>Modern database engines strip whitespace and parse queries into an Abstract Syntax Tree before execution, meaning formatting preserves semantics while dramatically improving human code review clarity. KaruviLab's formatter protects string literals (<code>'...'</code>), quoted identifiers, and SQL comments from unintended keyword rewriting while breaking cleanly across major clauses including <code>SELECT</code>, <code>FROM</code>, <code>LEFT JOIN</code>, <code>INNER JOIN</code>, <code>WHERE</code>, <code>GROUP BY</code>, <code>ORDER BY</code>, and <code>UNION ALL</code>.</p>

<p>When embedding formatted SQL into backend codebases, remember to bind untrusted user input exclusively through <strong>parameterized queries</strong> (prepared statements) rather than string concatenation to eliminate SQL Injection (SQLi) vulnerabilities.</p>
`,
  howTo: [
    "Paste a raw SQL query (such as logs from Prisma, Hibernate, Django ORM, or minified SQL) into Raw SQL Query.",
    "Toggle Uppercase SQL Keywords on or off depending on your team's style guide.",
    "Select 2 Spaces or 4 Spaces in the Indent dropdown.",
    "Click Format SQL Query to generate clean indented clauses ready to copy into code reviews or migrations.",
  ],
  examples: [
    {
      label: "Format Multi-Join Analytics Query",
      input: "select u.id, count(o.id) from users u left join orders o on u.id = o.user_id where u.status = 'active' group by u.id",
      output: "Readable multi-line SQL keeping LEFT JOIN intact on one clause line and preserving 'active'",
      description: "Prevents multi-word JOIN clauses from breaking across separate lines.",
    },
    {
      label: "Lowercase Modern SQL Style",
      input: "SELECT id, email FROM accounts WHERE role = 'select from admin'",
      output: "Lowercase keywords while keeping the string literal 'select from admin' untouched",
      description: "Matches dbt / Snowflake lowercase conventions cleanly.",
    },
    {
      label: "Clean Up ORM Console Logs",
      input: "Compact single-line query with UNION ALL across two result sets",
      output: "UNION ALL aligned cleanly at top level with 4-space continuation indentation",
      description: "Speeds up debugging complex UNION queries during incidents.",
    },
  ],
  faq: [
    {
      question: "Are my database schemas, queries, or table names uploaded anywhere?",
      answer: "No. Tokenization and clause formatting execute 100% inside your browser without transmitting SQL strings externally.",
    },
    {
      question: "Does formatting a SQL query change how it executes on Postgres or MySQL?",
      answer: "No. Formatting adjusts whitespace and unquoted SQL keyword casing cleanly while keeping string literals and quoted identifiers intact.",
    },
    {
      question: "Why does parameterized SQL still matter even for clean queries?",
      answer: "Readable SQL does not prevent injection. Always pass user input as bound parameters rather than interpolating strings into SQL statements.",
    },
    {
      question: "Does it split LEFT JOIN or UNION ALL awkwardly onto two lines?",
      answer: "No. Compound SQL clauses like LEFT JOIN, INNER JOIN, RIGHT JOIN, GROUP BY, ORDER BY, and UNION ALL are matched before single keywords.",
    },
    {
      question: "What maximum query size is supported?",
      answer: "Inputs up to 5MB are supported safely in browser memory.",
    },
  ],
  useCases: [
    "Reading compact ORM queries copied out of debug logs during latency investigations.",
    "Standardizing pull-request SQL migrations cleanly into consistent team casing and indentation.",
    "Inspecting complex multi-join analytics queries offline.",
  ],
  commonErrors: [
    {
      error: "Unclosed String Quotes in Raw Snippet",
      fix: "Check copied ORM logs for truncated single quotes (') before formatting cleanly.",
    },
  ],
  alternatives: ["JSON Formatter", "XML Formatter", "YAML to JSON Converter"],
};
