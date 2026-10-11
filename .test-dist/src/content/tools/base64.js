export const base64 = {
    detailedDescription: "Base64 encoding is an essential mechanism in the digital world, used primarily for transforming binary data into a sequence of printable characters. The primary purpose of this transformation is to guarantee that the data remains completely intact and unaltered as it travels across different platforms, protocols, and text-only networks that might otherwise misinterpret or corrupt raw binary bytes. Originally designed for handling email attachments in MIME (Multipurpose Internet Mail Extensions), Base64 uses a simple 64-character alphabet comprising uppercase letters (A-Z), lowercase letters (a-z), digits (0-9), and two additional characters: the plus sign (+) and the forward slash (/). By grouping every three bytes of binary data into four 6-bit characters, it effectively increases the overall data size by approximately 33%, which is a small trade-off for data integrity.\n\nIn modern web development, Base64 is frequently utilized to embed images inline using data URIs directly within CSS or HTML, bypass multiple HTTP requests, and efficiently encode complex data structures like JSON Web Tokens (JWT) for authentication systems. However, standard Base64 encoding presents a challenge when used in URLs or HTTP headers, as the plus (+) and slash (/) characters have special meanings in web addresses. This is where the URL-safe Base64 variant becomes crucial. In the URL-safe version, the plus sign is replaced with a hyphen (-), and the forward slash is substituted with an underscore (_). Furthermore, padding characters like the equals sign (=) are often omitted to maintain a clean URL structure. Our in-browser Base64 tool allows you to seamlessly switch between standard and URL-safe encoding, ensuring your data is always formatted perfectly for your specific application environment, all while keeping your data securely within your local machine.",
    howTo: [
        "Select 'Encode' or 'Decode' mode using the toggle switch.",
        "Paste your input text or Base64 string into the left text panel.",
        "The transformed result will appear instantly in the right panel as you type.",
        "Toggle the 'URL-safe' switch if you need the output to use `-` and `_` instead of `+` and `/`.",
        "Click the 'Copy' button to quickly copy the result to your clipboard.",
    ],
    faq: [
        {
            question: "Does Base64 encrypt my data?",
            answer: "No. Base64 is strictly a data encoding scheme designed to safely transport data, not a form of encryption. It provides absolutely no cryptographic security or confidentiality. Anyone who gains access to a Base64 encoded string can trivially decode it back to its original form using widely available tools. Always use strong encryption algorithms like AES if you need to protect sensitive information."
        },
        {
            question: "Why does my decoded output look like garbled text?",
            answer: "This typically happens when the original data encoded was binary data (such as an image, PDF, or compiled executable) rather than plain text. Base64 can encode any sequence of bytes, but when you attempt to view decoded binary data as raw text, the browser interprets it using character encodings like UTF-8, resulting in unreadable or garbled characters."
        },
        {
            question: "What is the difference between standard and URL-safe Base64?",
            answer: "Standard Base64 uses the plus sign (+) and forward slash (/) in its alphabet, which can interfere with URL parsing because those characters have reserved meanings in web addresses. URL-safe Base64 replaces the `+` with a hyphen (`-`) and the `/` with an underscore (`_`), ensuring that the encoded data can be safely appended to query strings or paths without needing additional percent-encoding."
        },
        {
            question: "Is there a size limit for the text I can encode or decode?",
            answer: "Our browser-based tool is optimized to handle typical strings, payloads, and small files efficiently. While there is no strict hardcoded limit on file size, extremely large inputs (such as hundreds of megabytes) may cause performance issues or slow down your browser since all processing happens locally in your device's memory."
        },
        {
            question: "Why does my Base64 string have equal signs at the end?",
            answer: "The equals sign (`=`) acts as a padding character in Base64 encoding. Because Base64 converts every three bytes of data into four characters, data that isn't perfectly divisible by three needs padding to ensure the final output is a multiple of four characters. You may see one or two equals signs at the end, though some systems strip them to save space."
        }
    ],
    useCases: [
        "Encoding a JSON payload for a JSON Web Token (JWT).",
        "Embedding a small image as a Base64 data URI directly in CSS or HTML.",
        "Decoding a Base64-encoded API response to inspect its raw contents.",
        "Passing binary data safely through a text-only protocol like older email systems."
    ],
    examples: [
        {
            label: "Standard Encode",
            input: "Hello, World!",
            output: "SGVsbG8sIFdvcmxkIQ==",
            description: "A basic example of standard Base64 encoding."
        },
        {
            label: "Standard Decode",
            input: "SGVsbG8=",
            output: "Hello",
            description: "Decoding a simple Base64 string back to plain text."
        },
        {
            label: "URL-safe Encode",
            input: "subjects?_d=1",
            output: "c3ViamVjdHM_X2Q9MQ",
            description: "Encoding URL parameters using the URL-safe Base64 variant, replacing `/` and `+`."
        },
        {
            label: "JWT Header Decode",
            input: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9",
            output: '{"alg":"HS256","type":"JWT"}',
            description: "Decoding the header of a typical JSON Web Token (JWT)."
        }
    ],
    commonErrors: [
        {
            error: "'Invalid Base64' error when decoding",
            fix: "Ensure the string length is a multiple of 4. Missing `=` padding characters are a common cause. Add them manually if needed.",
        },
        {
            error: "Output has unexpected line breaks",
            fix: "Some Base64 encoders insert newlines every 76 characters (MIME style). Remove all whitespace from the input before decoding.",
        },
        {
            error: "URL-safe decode fails on standard Base64",
            fix: "Switch off the URL-safe toggle. Standard Base64 uses `+` and `/`, which differ from the URL-safe `-` and `_`.",
        },
    ],
    alternatives: ["CyberChef", "base64encode.org", "base64decode.org"],
};
