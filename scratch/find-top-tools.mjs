import fs from 'fs';
import path from 'path';

// Read all registry files
const regDir = path.resolve('./src/registry/tools');
const files = fs.readdirSync(regDir).filter(f => f.endsWith('.ts'));

let tools = [];
for (const file of files) {
  const content = fs.readFileSync(path.join(regDir, file), 'utf8');
  const priorityMatch = content.match(/"priority":\s*([0-9.]+)/);
  const priority = priorityMatch ? parseFloat(priorityMatch[1]) : 0;
  tools.push({ id: file.replace('.ts', ''), priority });
}

// Sort by priority descending
tools.sort((a, b) => b.priority - a.priority);

// Now check which of these have missing FAQs/Examples in content
const contentDir = path.resolve('./src/content/tools');
let topFailing = [];

for (const tool of tools) {
  if (topFailing.length >= 5) break;
  
  const contentPath = path.join(contentDir, `${tool.id}.ts`);
  if (!fs.existsSync(contentPath)) continue;
  
  const content = fs.readFileSync(contentPath, 'utf8');
  const faqMatch = content.match(/faq:\s*\[([\s\S]*?)\]/);
  const faqCount = faqMatch ? (faqMatch[1].match(/\{/g) || []).length : 0;
  
  const useCaseMatch = content.match(/useCases:\s*\[([\s\S]*?)\]/);
  const examplesMatch = content.match(/examples:\s*\[([\s\S]*?)\]/);
  let exampleCount = 0;
  if (useCaseMatch) exampleCount += (useCaseMatch[1].match(/[`'"]/g) || []).length / 2;
  if (examplesMatch) exampleCount += (examplesMatch[1].match(/\{/g) || []).length;
  
  if (faqCount < 5 || exampleCount < 4) {
    topFailing.push({ ...tool, faqCount, exampleCount });
  }
}

console.log("Top 5 High-Priority Tools Failing SEO Standards:");
console.log(JSON.stringify(topFailing, null, 2));
