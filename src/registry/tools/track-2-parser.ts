import { ToolEntry } from '../types';

export const track2Parser: ToolEntry = {
  "id": "track-2-parser",
  "name": "Track 2 Parser",
  "desc": "Decode magnetic stripe Track 2 payment card strings locally into PAN, expiration date, service code, discretionary data, and LRC check fields.",
  "href": "/developer-tools/track-2-parser/",
  "category": "developer",
  "subCategory": "Banking Tools",
  "featured": false,
  "popular": false,
  "status": "stable",
  "keywords": [
    "track 2 parser",
    "iso 7813",
    "banking"
  ],
  "input": "text",
  "output": "json",
  "related": [
    "iso8583-message-parser",
    "swift-mt-mx",
    "luhn-validator",
    "tlv-parser"
  ],
  "requiresNetwork": false
};
