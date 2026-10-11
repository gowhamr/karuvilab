import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const contentDir = path.resolve(__dirname, '../src/content/tools');
const files = fs.readdirSync(contentDir).filter(f => f.endsWith('.ts') && !f.endsWith('.d.ts'));

console.log(`Found ${files.length} SEO content files. Analyzing via regex...`);

let totalFiles = 0;
let wordCountFails = 0;
let howToFails = 0;
let exampleFails = 0;
let faqFails = 0;
let privacyFails = 0;

const failures: any[] = [];

for (const file of files) {
  totalFiles++;
  const filePath = path.join(contentDir, file);
  const content = fs.readFileSync(filePath, 'utf8');
  
  // Extract sections
  const textContent = content.replace(/<[^>]*>/g, '').replace(/[^a-zA-Z0-9 ]/g, ' ');
  const words = textContent.split(/\s+/).filter(w => w.length > 2).length;
  
  // Count howTo items (look for strings in the howTo array)
  const howToMatch = content.match(/howTo:\s*\[([\s\S]*?)\]/);
  let howToCount = 0;
  if (howToMatch) {
    howToCount = (howToMatch[1].match(/[`'"]/g) || []).length / 2; // Rough estimate of strings
  }
  
  // Count FAQ items
  const faqMatch = content.match(/faq:\s*\[([\s\S]*?)\]/);
  let faqCount = 0;
  if (faqMatch) {
    faqCount = (faqMatch[1].match(/\{/g) || []).length; // Count objects
  }
  
  // Count Examples/UseCases
  const useCaseMatch = content.match(/useCases:\s*\[([\s\S]*?)\]/);
  const examplesMatch = content.match(/examples:\s*\[([\s\S]*?)\]/);
  let exampleCount = 0;
  if (useCaseMatch) exampleCount += (useCaseMatch[1].match(/[`'"]/g) || []).length / 2;
  if (examplesMatch) exampleCount += (examplesMatch[1].match(/\{/g) || []).length; // If objects
  
  const hasPrivacy = /privacy|no data|never leaves|no upload/i.test(content);
  
  let failed = false;
  const issues = [];
  
  if (words < 200) { wordCountFails++; issues.push(`Word count: ${words} (< 200 threshold for pure text)`); failed = true; }
  if (howToCount < 4) { howToFails++; issues.push(`How-To steps: ${howToCount} (<4)`); failed = true; }
  if (exampleCount < 3) { exampleFails++; issues.push(`Examples/Use Cases: ${exampleCount} (<3)`); failed = true; }
  if (faqCount < 5) { faqFails++; issues.push(`FAQs: ${faqCount} (<5)`); failed = true; }
  if (!hasPrivacy) { privacyFails++; issues.push(`Missing Privacy statements`); failed = true; }
  
  if (failed) {
    failures.push({ tool: file.replace('.ts', ''), issues, words, howToCount, faqCount, exampleCount });
  }
}

console.log(`\n=== SEO CONTENT AUDIT RESULTS ===`);
console.log(`Total Files Checked: ${totalFiles}`);
console.log(`Passed All Criteria: ${totalFiles - failures.length}`);
console.log(`Failed at least one criteria: ${failures.length}`);
console.log(`\nBreakdown of Failures:`);
console.log(`- < 200 Words (text-only approx): ${wordCountFails}`);
console.log(`- < 4 How-To Steps: ${howToFails}`);
console.log(`- < 3 Examples/Use Cases: ${exampleFails}`);
console.log(`- < 5 FAQs: ${faqFails}`);
console.log(`- Missing Privacy Mentions: ${privacyFails}`);

console.log(`\nTop 10 Worst Offenders:`);
failures.sort((a, b) => b.issues.length - a.issues.length).slice(0, 10).forEach(f => {
  console.log(`${f.tool}: ${f.issues.join(' | ')}`);
});
