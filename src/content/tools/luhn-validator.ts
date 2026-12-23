import { ToolContent } from '../../registry/types';

export const luhnValidator: ToolContent = {
  detailedDescription: `
# KaruviLab Elite Learning Hub: The Luhn Algorithm

Welcome to the engineering guide to the Luhn Algorithm. This handbook explains the mathematical checksum that prevents billions of typing errors every single day.

---

## 1. Prerequisites: The Cost of Typos

Every day, millions of people type their 16-digit credit card numbers into checkout forms. Humans frequently swap digits (e.g., typing \`45\` instead of \`54\`).

**The Problem:** If the checkout form simply accepts the typo, it sends a complex ISO 8583 authorization request to the payment gateway, which routes it to Visa, which routes it to the bank. The bank spends CPU cycles checking the database, only to reply "Account Not Found". This wastes massive amounts of network bandwidth and money for a simple typo.

**The Solution:** Hans Peter Luhn, an IBM scientist, invented a mathematical formula in 1954 called the **Modulus 10** algorithm. By designing credit card numbers so that the final digit is a mathematical checksum of the previous 15 digits, the web browser can detect the typo *instantly* and stop the user before the network request is ever sent.

---

## 2. Mathematical Foundations: How Mod 10 Works

The algorithm is computationally simple, which allowed mechanical machines in the 1960s to execute it instantly.

**The Steps:**
1. Drop the final digit (this is the Check Digit you are trying to verify).
2. Starting from the rightmost digit, double the value of every second digit.
3. If doubling a number results in a two-digit number (e.g., 8 × 2 = 16), add those two digits together (1 + 6 = 7).
4. Sum all the resulting digits together.
5. Calculate \`Sum Modulo 10\`.
6. Subtract the result from 10. This is your Check Digit. 
*(If the result is 10, the check digit is 0).*

If the user's typed check digit matches the calculated check digit, the card number is structurally valid.

---

## 3. Threat Model & Security Limitations

🚨 **CRITICAL WARNING:** The Luhn Algorithm provides **Zero Cryptographic Security.**

| Threat | Defended By | Explanation |
|--------|-------------|-------------|
| **Single-Digit Typos** | ✅ Luhn | Successfully catches 100% of single-digit errors. |
| **Transposition Errors** | ⚠️ Luhn | Catches almost all adjacent swaps (e.g., \`45\` to \`54\`), except for the swap of \`09\` to \`90\`. |
| **Fraud / Hacking** | ❌ None | Hackers can easily generate millions of fake, mathematically valid credit card numbers using a simple \`for\` loop. Luhn is an *error-detection* tool, not a security tool. |

---

## 4. Production Workflows

Where is the Luhn Algorithm actively used today?
- **E-Commerce Frontends:** React/Vue checkout forms run the Luhn algorithm locally on every keystroke. If the algorithm fails, the input field turns red, preventing the user from clicking the "Pay" button.
- **IMEI Numbers:** Every mobile phone has a 15-digit IMEI number. The final digit is a Luhn checksum.
- **National Identifiers:** Social Insurance Numbers in Canada and National Provider Identifiers (NPI) for US healthcare providers use Luhn to prevent administrative data entry errors.

---

## 5. Performance & Implementation

Because JavaScript can execute the Luhn algorithm in a fraction of a millisecond, it is perfectly suited for \`onChange\` event listeners in HTML input fields. It prevents bad data from ever entering your backend database.

---

## 6. Standards & References
- **ISO/IEC 7812-1:** Identification cards — Identification of issuers (officially standardizes the use of the Luhn algorithm for PANs).
- **Patent 2,950,048:** Hans Peter Luhn's original 1960 patent for the "Computer for Verifying Numbers".

---

## 7. Interactive Quiz

**Beginner:**
1. Is a credit card number valid if it passes the Luhn check? *(Answer: Mathematically valid, yes. But that does not mean the card actually exists or has money. It just means there are no typos).*
2. Does the Luhn algorithm encrypt my credit card? *(Answer: No. It is just basic arithmetic used for error-checking).*

**Intermediate:**
3. Why does the algorithm double every *second* digit instead of just adding them all up? *(Answer: If you just added them up, swapping two adjacent numbers (like 45 to 54) would result in the exact same sum, meaning the typo would go undetected. Doubling alternating digits mathematically detects the swap).*

**Advanced:**
4. Why doesn't the Luhn algorithm detect the transposition of the digits \`09\` to \`90\`? *(Answer: If you double 0, you get 0 (0+9=9). If you double 9, you get 18 (1+8=9). Both result in the value 9, so the overall sum doesn't change, and the algorithm fails to spot the typo).*

---

`,
  howTo: [
    "Enter the Credit Card, IMEI, or Identification number into the input field.",
    "Review the instant Modulo 10 PASS or FAIL status and detected prefix issuer heuristic as you type.",
    "Inspect the Calculated Luhn Check Digit and Complete Number fields to generate a valid check digit for any numeric prefix.",
    "Copy the complete validated string cleanly from the result card.",
  ],
  faq: [
    {
      question: "Is it safe to test numbers in this Luhn Validator?",
      answer: "All arithmetic runs locally in your browser without network requests or logging. However, avoid pasting real active payment card PANs into any browser utility—use synthetic test BIN numbers instead."
    },
    {
      question: "Why does a syntactically valid test number pass Luhn check?",
      answer: "Luhn validates only mathematical structural integrity against single-digit and transposition typos; it does not check bank issuance, expiration, or card balances."
    },
    {
      question: "How is the Calculated Check Digit computed?",
      answer: "The tool doubles alternating digits from right to left assuming a placeholder check digit slot, sums all resulting single digits, and finds (10 - (sum mod 10)) mod 10."
    },
    {
      question: "Which identifiers besides payment cards use the Luhn algorithm?",
      answer: "Mobile device 15-digit IMEI numbers, Canadian Social Insurance Numbers, US NPI healthcare provider IDs, and various ICCID SIM numbers use Luhn check digits."
    },
    {
      question: "Does Luhn catch every possible digit transposition error?",
      answer: "Almost all adjacent swaps change the weighted sum, except transposing 09 to 90 (or vice versa) because doubling 0 gives 0 and doubling 9 yields 1+8=9."
    }
  ],
  useCases: [
    "Debugging checkout form card-prefix and Luhn validation logic during QA testing.",
    "Generating valid synthetic test card and IMEI check digits locally.",
    "Teaching Modulo 10 checksums and transposition error detection.",
    "Verifying account identifier sequences without external server calls.",
  ],
  examples: [
    {
      label: "Valid Test Visa PAN",
      input: "4532015112830366",
      output: "VALID Luhn Checksum | Detected Pattern: Visa (16 digits) | Mod 10 Check: PASS",
      description: "Passes standard Modulo 10 right-to-left check digit verification.",
    },
    {
      label: "Appending Check Digit to Payload Prefix",
      input: "7992739871",
      output: "Calculated Check Digit: 3 | Complete Number: 79927398713",
      description: "Derives the check digit '3' that makes the 11-digit ID pass Luhn validation.",
    },
    {
      label: "Single-Digit Typo Rejection",
      input: "4532015112830367",
      output: "INVALID Luhn Checksum | Mod 10 Check: FAIL",
      description: "Changing the final check digit by 1 is caught immediately.",
    },
  ],
  commonErrors: [
    {
      error: "Treating Luhn Checksum Pass as Proof of Real Card Authorization",
      fix: "Luhn only filters out accidental typing mistakes client-side; real authorization always happens with the payment processor.",
    },
    {
      error: "Keeping Hyphens or Spaces When Counting Index Positions",
      fix: "Always strip non-digit characters before running the Modulo 10 loop—this tool handles that automatically.",
    },
  ],
  alternatives: ["UUID Generator", "NanoID Generator", "Hash Generator"]
};
