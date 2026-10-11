export const htmlViewer = {
    detailedDescription: "A professional-grade, live HTML, CSS, and JavaScript editor with a real-time sandboxed preview. Designed for developers and designers to quickly prototype, test snippets, or learn web technologies. Featuring Monaco Editor (the engine behind VS Code), syntax highlighting, auto-completion, and a secure execution environment. This HTML Viewer serves as an immediate, zero-configuration scratchpad for front-end development, entirely within your browser. When building web interfaces, setting up a local development environment often requires configuring bundlers, local servers, and routing. Our tool eliminates this overhead by offering an instantaneous feedback loop. You can test complex CSS Grid or Flexbox layouts, validate responsive breakpoints, and observe CSS transitions in real time. For JavaScript, the integrated sandbox allows you to safely execute DOM manipulation and API requests while observing outputs in a dedicated console. We engineered this playground with privacy and performance as foundational pillars. Everything executes client-side within an isolated, strictly sandboxed iframe, ensuring that no code or data is ever transmitted to external servers. This architecture not only protects your intellectual property but also enables complete offline functionality once the application is loaded. Whether you are an experienced engineer debugging a tricky cross-browser rendering issue, a designer refining typographic scales, or a student experimenting with HTML5 semantic tags, this editor provides a robust, locally-hosted environment to iterate rapidly and securely.",
    howTo: [
        "Select a tab (HTML, CSS, or JS) to start writing code.",
        "The preview pane updates automatically as you type.",
        "Use the 'Libraries' menu to add external CSS or JS frameworks (e.g., Bootstrap, Tailwind).",
        "Open the 'Console' tab in the preview area to see logs and errors.",
        "Click 'Download' to save your work as a single, portable HTML file.",
        "Use 'Share' to generate a permanent link that contains your entire project in the URL.",
    ],
    faq: [
        {
            question: "Is my code secure?",
            answer: "Yes. The preview runs in a sandboxed iframe with strict security policies. Scripts are isolated and cannot access your main browser session or cookies.",
        },
        {
            question: "Can I use external libraries?",
            answer: "Absolutely. You can import any library available via CDN (like Google Fonts, Font Awesome, or React) through the project settings.",
        },
        {
            question: "Does it work offline?",
            answer: "The core editor and preview work offline once loaded. External libraries fetched via CDN will require an active internet connection.",
        },
        {
            question: "Where is my code saved?",
            answer: "Your code remains locally on your device. You can manually download it as a single HTML file or generate a shareable URL, but we never upload your files to our servers.",
        },
        {
            question: "Why doesn't my JavaScript run?",
            answer: "Check the console tab in the preview pane for syntax errors. Since the code runs in a sandboxed iframe, features requiring elevated permissions or cross-origin requests may be blocked by browser security policies.",
        },
    ],
    useCases: [
        "Quickly prototyping UI components and layout variations without configuring a local build system.",
        "Debugging specific JavaScript behaviors or CSS layout issues in complete isolation.",
        "Sharing live code snippets with colleagues or students for immediate testing.",
        "Experimenting with modern HTML5 semantic elements and accessibility APIs.",
    ],
    examples: [
        {
            input: '<div class="box">Hello World</div>\n<style>\n.box { background: blue; color: white; padding: 1rem; }\n</style>',
            output: "A blue box with white text saying 'Hello World'",
            description: "Testing a basic CSS styled component",
        },
        {
            input: '<button onclick="alert(\'Clicked!\')">Click me</button>',
            output: "An interactive button that triggers a browser alert when clicked",
            description: "Verifying interactive JavaScript logic inside the sandbox",
        },
    ],
    alternatives: ["CodePen", "JSFiddle", "StackBlitz", "PlayCode"],
};
