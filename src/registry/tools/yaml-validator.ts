import { ToolEntry } from '../types';

export const yamlValidator: ToolEntry = {
  "id": "yaml-validator",
  "name": "YAML Validator",
  "desc": "Validate YAML syntax and convert between YAML and JSON in a background Web Worker, with URL-shared input support and clear error reporting.",
  "href": "/developer-tools/yaml-validator/",
  "category": "developer",
  "subCategory": "Validators & Checkers",
  "featured": false,
  "popular": false,
  "status": "stable",
  "keywords": [
    "yaml validator",
    "yaml linter",
    "developer"
  ],
  "input": "code",
  "output": "text",
  "related": [
    "yaml-json-converter",
    "json-formatter",
    "xml-formatter"
  ],
  "requiresNetwork": false
};
