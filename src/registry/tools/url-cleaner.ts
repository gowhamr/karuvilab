import { ToolEntry } from '../types';

export const urlCleaner: ToolEntry = {
  "id": "url-cleaner",
  "name": "URL Cleaner",
  "desc": "Strip UTM tags, click IDs, and tracking parameters from links instantly in your browser to create clean, privacy-safe shareable URLs.",
  "href": "/utilities/url-cleaner/",
  "category": "utilities",
  "status": "stable",
  "input": "url",
  "output": "url",
  "related": [
    "url-parser",
    "url-encoder",
    "qrcode"
  ],
  "keywords": [
    "url cleaner",
    "strip utm",
    "remove tracking parameters",
    "fbclid",
    "gclid"
  ],
  "requiresNetwork": false
};
