import { ToolContent } from '../../registry/types';

export const commandCheatSheetContent: ToolContent = {
  detailedDescription:
    "Command Cheat Sheet is an offline-capable CLI reference covering Git, Linux, Windows, macOS, SSH/SFTP, Permissions, OpenSSL, Editors, Network, Node/npm, Docker, Kubernetes, Python, and Hashing commands. Filter instantly by keyword, flag, or category, inspect syntax patterns and real-world examples, and compare cross-platform equivalents across Linux, macOS, and Windows.",
  howTo: [
    "Type a command name, flag, or keyword (such as ssh, chmod, openssl, or docker) into the search bar.",
    "Filter commands further by selecting a category pill such as Git, Network, Permissions, or Kubernetes.",
    "Click the copy button on any card to copy the command directly to your clipboard.",
    "Click any command card to open the detail view with syntax patterns, OS equivalents, safety warnings, and related commands."
  ],
  faq: [
    {
      question: "Which tools and operating systems are covered?",
      answer: "The reference includes commands for Git, Linux, Windows, macOS, SSH/SFTP, file permissions, OpenSSL, terminal editors (Nano/Vim), networking, Node/npm, Docker, Kubernetes, Python, and cryptographic hashing."
    },
    {
      question: "Can I see cross-platform alternatives for a command?",
      answer: "Yes. Opening a command's detail modal displays Linux, macOS, and Windows equivalents whenever platform differences exist."
    },
    {
      question: "Does the cheat sheet work offline?",
      answer: "Yes. All command definitions and search filtering run locally in your browser without network requests."
    },
    {
      question: "Are destructive commands flagged?",
      answer: "Commands that overwrite files, reset history, or modify permissions include a dedicated Safety Warning callout in the detail view."
    }
  ],
  useCases: [
    "Looking up OpenSSL certificate inspection and conversion flags without leaving your browser.",
    "Comparing Linux, macOS, and Windows shell equivalents when switching environments.",
    "Checking Nano keyboard shortcuts, chmod numeric permissions, or SSH tunneling syntax.",
    "Copying common Docker, Kubernetes, and Git cleanup commands during debugging."
  ],
  examples: [
    {
      label: "Search OpenSSL",
      input: "openssl",
      output: "openssl x509 -in cert.pem -text -noout",
      description: "Filter for OpenSSL commands to inspect X.509 certificate details."
    },
    {
      label: "Filter by Category",
      input: "Permissions",
      output: "chmod 755 <file>",
      description: "Select the Permissions category pill to review chmod and chown flags."
    }
  ]
};
