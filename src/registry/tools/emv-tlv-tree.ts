import { ToolEntry } from '../types';

export const emvTlvTree: ToolEntry = {
  "id": "emv-tlv-tree",
  "name": "Emv Tlv Tree",
  "desc": "Parse hex-encoded EMV BER-TLV payment data into a structured JSON tree with tag names, byte lengths, and nested values locally in your browser.",
  "href": "/developer-tools/emv-tlv-tree/",
  "category": "developer",
  "subCategory": "Banking Tools",
  "icon": null,
  "color": null,
  "featured": false,
  "popular": false,
  "status": "new",
  "lastAdded": new Date().toISOString().split('T')[0],
  "keywords": [
    "emv tlv tree",
    "banking"
  ],
  "input": null,
  "output": null,
  "related": [],
  "requiresNetwork": false
};
