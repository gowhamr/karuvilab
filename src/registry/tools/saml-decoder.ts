import { ToolEntry } from '../types';

export const samlDecoder: ToolEntry = {
  "id": "saml-decoder",
  "name": "SAML Decoder",
  "desc": "Decode and inspect Base64, URL-encoded, Deflate-compressed, or raw SAML 2.0 AuthnRequest and Assertion XML payloads locally.",
  "href": "/security-tools/saml-decoder/",
  "category": "security",
  "subCategory": "Authentication & Tokens",
  "icon": null,
  "color": null,
  "featured": false,
  "popular": false,
  "difficulty": "intermediate",
  "status": "stable",
  "keywords": [
    "saml decoder",
    "saml assertion",
    "sso debug",
    "security"
  ],
  "input": null,
  "output": null,
  "related": ["jwt-decoder", "oauth-token-decoder", "x509-viewer"],
  "requiresNetwork": false
};
