import { ToolEntry } from '../types';

export const tlvParser: ToolEntry = {
  "id": "tlv-parser",
  "name": "EMV TLV Parser",
  "desc": "Decode EMV BER-TLV hexadecimal byte streams into hierarchical Tag-Length-Value JSON structures locally for payment debugging.",
  "href": "/security-tools/tlv-parser/",
  "category": "security",
  "subCategory": "Payment & Protocol Analysis",
  "icon": null,
  "color": null,
  "featured": false,
  "popular": false,
  "difficulty": "intermediate",
  "status": "stable",
  "keywords": [
    "tlv parser",
    "emv ber-tlv",
    "payment terminal",
    "security"
  ],
  "input": null,
  "output": null,
  "related": ["track-2-parser", "base64", "hash-generator"],
  "requiresNetwork": false
};
