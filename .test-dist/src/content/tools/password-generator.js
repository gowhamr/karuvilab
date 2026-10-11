export const passwordGenerator = {
    detailedDescription: `
<p>The Password Generator is a critical, privacy-first security utility designed to help you create cryptographically strong, entirely unique passwords for every online account you manage. In an era where credential stuffing, dictionary attacks, and widespread data breaches have become terrifyingly common, relying on a random, high-entropy password is your absolute strongest first line of defense against cyberattacks and unauthorized access.</p>

<p>Our sophisticated generator provides you with total granular control over the complexity and length of your passwords. You can easily toggle uppercase letters, lowercase letters, numbers, and special symbols, while seamlessly adjusting the exact length to strictly meet any platform's specific password requirements. Because your personal security is paramount, KaruviLab ensures that the entire password generation process is executed completely locally on your device. We use the native Web Crypto API, which leverages your computer's own hardware-level randomness sources. This guarantees that your newly generated secrets never exist on any external server—even for a split millisecond—providing mathematically sound security.</p>

<p>Whether you require a relatively simple, memorable 8-character numeric pin or a massive, virtually uncrackable 128-character complex string, this comprehensive tool delivers instant, incredibly reliable results. Furthermore, it is designed as a fully functional Progressive Web App (PWA) with offline capabilities. This ensures you can generate secure keys even when you are completely disconnected from the internet, making it the perfect everyday companion for anyone using a password manager who needs to proactively rotate their credentials on a regular basis.</p>
`,
    howTo: [
        "<strong>Set Length:</strong> Use the slider or input field to carefully choose the exact length of your new password.",
        "<strong>Toggle Character Sets:</strong> Choose which specific character types (Uppercase, Lowercase, Numbers, Symbols) to include based on the site's requirements.",
        "<strong>Generate String:</strong> Click the 'Generate' button to instantly create a new, cryptographically secure random string.",
        "<strong>Securely Copy:</strong> Use the convenient one-click copy button to add the newly generated password directly to your clipboard.",
        "<strong>Store Safely:</strong> Immediately paste the password into your account settings and save it securely in your preferred password manager."
    ],
    faq: [
        { question: "Is this password generator truly random and secure?", answer: "Absolutely. We utilize the browser's native window.crypto.getRandomValues() method. This is the cryptographic industry standard for generating secure, cryptographically strong randomness, ensuring your passwords cannot be predicted or easily cracked by malicious software." },
        { question: "Does KaruviLab or any third party see my generated passwords?", answer: "No, never. The entire password generation process happens completely locally within your browser. No data, inputs, or generated passwords are ever transmitted to our servers or stored anywhere outside of your device, ensuring complete privacy." },
        { question: "Can I use this tool offline without an internet connection?", answer: "Yes! The Password Generator is built as a Progressive Web App (PWA). Once loaded, it works flawlessly without an active internet connection, so you can securely generate offline keys and passwords anywhere, anytime." },
        { question: "What is the recommended password length for optimal security?", answer: "For most standard accounts, we strongly recommend a minimum of 16 characters. For highly critical accounts, such as your primary email, banking portals, or password manager master key, aim for 20 to 24+ characters with a mix of all character types." },
        { question: "How often should I proactively rotate or change my passwords?", answer: "You should immediately change your password if you suspect an account breach or if a service announces a data leak. For high-value accounts, rotating passwords every 6 to 12 months is a solid proactive security practice." }
    ],
    useCases: [
        "Creating incredibly strong, unique master passwords for password managers like Bitwarden, 1Password, or Keepass.",
        "Generating highly secure, random PIN codes for physical devices, smart home setups, and app locks.",
        "Creating uncrackable, maximum-entropy encryption keys for local secure storage and sensitive databases."
    ],
    examples: [
        { label: "Standard Web Account", input: "Length: 16, All character sets ON", output: "L8@v!z9m*K5xR2$p", description: "A high-entropy password suitable for any modern website, forum, or social media platform." },
        { label: "Numeric PIN Code", input: "Length: 6, Numbers ON", output: "928374", description: "Generating a random numeric PIN for device or application locks." },
        { label: "Wi-Fi or Database Key", input: "Length: 24, Lower/Upper/Numbers ON", output: "kLpQvMzaXcYwBnRtVpHqWsZf", description: "A remarkably long, incredibly secure alphanumeric string for internal use or Wi-Fi networks." }
    ]
};
