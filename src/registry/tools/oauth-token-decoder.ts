import { ToolEntry } from '../types';

export const oauthTokenDecoder: ToolEntry = {
  "id": "oauth-token-decoder",
  "name": "OAuth Token Decoder",
  "desc": "Inspect and decode OAuth 2.0 JWT bearer and ID tokens locally, viewing JOSE header parameters, claims payload, and expiration status.",
  "href": "/security-tools/oauth-token-decoder/",
  "category": "security",
  "icon": null,
  "color": null,
  "featured": false,
  "popular": false,
  "status": "stable",
  "keywords": [
    "oauth token decoder",
    "security"
  ],
  "input": null,
  "output": null,
  "related": ["jwt-decoder", "saml-decoder", "base64url-converter"],
  "subCategory": null,
  "requiresNetwork": false
};
