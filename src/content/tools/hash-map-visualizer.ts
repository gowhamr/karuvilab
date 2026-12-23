import { ToolContent } from '../../registry/types';

export const hashMapVisualizerContent: ToolContent = {
  detailedDescription: `
<p>The Hash Map Visualizer demonstrates how a deterministic polynomial hash function maps arbitrary string keys onto fixed array buckets and resolves hash collisions using Separate Chaining.</p>
<p>Insert key-value pairs, inspect computed bucket indices, remove individual chain nodes, or search existing entries to see O(1) average lookup behavior and collision chains in action locally in your browser.</p>
`,
  howTo: [
    "Enter a Key and Value, then click Set to compute its hash bucket and insert or update the node.",
    "Watch collisions stack as linked entries inside the matching bucket from index 0 to 7.",
    "Use Find to highlight and retrieve a specific key's value or click Remove on any node.",
    "Click Clear Table to reset all eight buckets cleanly."
  ],
  faq: [
    {
      question: "Which collision resolution strategy does this visualizer use?",
      answer: "It demonstrates Separate Chaining across 8 array buckets, where colliding keys share a linked list inside the same bucket index."
    },
    {
      question: "What happens if I insert a key that already exists?",
      answer: "The visualizer locates the key in its bucket chain and updates its value in place without adding a duplicate entry."
    },
    {
      question: "How is the bucket index calculated?",
      answer: "A polynomial rolling hash combines each character code with prime multiplier 31 modulo 8 to assign the bucket index."
    },
    {
      question: "Are keys limited to ASCII words?",
      answer: "No. Any string key is hashed deterministically using UTF-16 code units in your browser."
    },
    {
      question: "Is any inserted data transmitted externally?",
      answer: "No. All state stays inside your browser session memory."
    }
  ],
  useCases: [
    "Studying hash collisions and separate chaining for computer science coursework",
    "Demonstrating bucket distribution with intentional collision inputs during technical interviews",
    "Tracing insert, update, search, and delete steps interactively"
  ],
  examples: [
    {
      label: "Basic Key-Value Insert",
      input: "Key: 'api_key' | Value: 'sk_test_...' -> Set",
      output: "Computes bucket index (0-7) and appends node to the bucket chain."
    },
    {
      label: "Collision Chain Inspection",
      input: "Insert multiple keys hashing to the same bucket",
      output: "Displays linked chain growth and updates Load Factor metric."
    },
    {
      label: "Key Lookup",
      input: "Key: 'user_id' -> Find",
      output: "Inspects only the matching bucket chain and announces the retrieved value."
    }
  ]
};
