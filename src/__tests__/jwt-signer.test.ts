import { describe, expect, it } from "vitest";
import { base64UrlDecode, base64UrlToBytes, parseJwt, verifyJwtSignature } from "@/src/lib/security/tokens";
import {
  generateJwtTestKeyPair,
  signJwt,
  type JwtSignAlgorithm,
} from "@/src/lib/security/jwt-signer";

const SAMPLE_PAYLOAD = {
  sub: "user-12345",
  iss: "karuvilab-test",
  iat: 1700000000,
  exp: 1893456000,
};

describe("jwt-signer", () => {
  describe("HMAC family (HS256, HS384, HS512)", () => {
    const hmacAlgs = ["HS256", "HS384", "HS512"] as const;

    it.each(hmacAlgs)("signs and verifies %s and rejects a wrong secret", async (alg) => {
      const secret = "correct-horse-battery-staple-🔑";
      const result = await signJwt({ alg, payload: SAMPLE_PAYLOAD, secret });

      expect(result.alg).toBe(alg);
      expect(result.token.startsWith(`${result.signingInput}.`)).toBe(true);
      expect(result.token.split(".")).toHaveLength(3);
      expect(JSON.parse(result.headerJson)).toEqual({ alg, typ: "JWT" });
      expect(JSON.parse(result.payloadJson)).toEqual(SAMPLE_PAYLOAD);

      const ok = await verifyJwtSignature(result.token, secret);
      expect(ok).toEqual({ valid: true, algorithm: alg });

      const bad = await verifyJwtSignature(result.token, "wrong-secret");
      expect(bad.valid).toBe(false);
      expect(bad.algorithm).toBe(alg);
    });
  });

  describe("Asymmetric families (RSA PKCS#1 v1.5, RSA-PSS, ECDSA)", () => {
    const rsaAlgs = ["RS256", "PS384", "PS512"] as const;

    it.each(rsaAlgs)("generates key pair, signs, and verifies %s", async (alg) => {
      const pair = await generateJwtTestKeyPair(alg);
      expect(pair.alg).toBe(alg);
      expect(pair.privateKeyPem).toContain("-----BEGIN PRIVATE KEY-----");
      expect(pair.publicKeyPem).toContain("-----BEGIN PUBLIC KEY-----");

      const result = await signJwt({ alg, payload: SAMPLE_PAYLOAD, privateKeyPem: pair.privateKeyPem });
      expect(result.alg).toBe(alg);

      const ok = await verifyJwtSignature(result.token, pair.publicKeyPem);
      expect(ok).toEqual({ valid: true, algorithm: alg });

      const otherPair = await generateJwtTestKeyPair(alg);
      const wrongKey = await verifyJwtSignature(result.token, otherPair.publicKeyPem);
      expect(wrongKey.valid).toBe(false);
      expect(wrongKey.algorithm).toBe(alg);
    });

    const ecdsaCases: ReadonlyArray<{ alg: "ES256" | "ES384" | "ES512"; rawSigBytes: number }> = [
      { alg: "ES256", rawSigBytes: 64 },
      { alg: "ES384", rawSigBytes: 96 },
      { alg: "ES512", rawSigBytes: 132 },
    ];

    it.each(ecdsaCases)(
      "generates key pair, signs IEEE P1363 signature, and verifies $alg",
      async ({ alg, rawSigBytes }) => {
        const pair = await generateJwtTestKeyPair(alg);
        const result = await signJwt({ alg, payload: SAMPLE_PAYLOAD, privateKeyPem: pair.privateKeyPem });

        const sigPart = result.token.split(".")[2]!;
        expect(base64UrlToBytes(sigPart).byteLength).toBe(rawSigBytes);

        const ok = await verifyJwtSignature(result.token, pair.publicKeyPem);
        expect(ok).toEqual({ valid: true, algorithm: alg });
      }
    );
  });

  describe("Header extras and Unicode claims", () => {
    it("preserves custom kid header claim, strips alg/typ overrides, and preserves Unicode payload claims", async () => {
      const secret = "unicode-and-kid-secret";
      const unicodePayload = {
        sub: "user-unicode",
        name: "கருவி ലാബ് 日本語",
        note: "café 🔐 naïve",
      };

      const result = await signJwt({
        alg: "HS256",
        payload: unicodePayload,
        secret,
        headerExtra: {
          kid: "key-2026-01",
          cty: "JWT",
          alg: "none",
          typ: "OVERRIDE",
        },
      });

      const [headerB64, payloadB64] = result.token.split(".");
      const decodedHeader = JSON.parse(base64UrlDecode(headerB64!)) as Record<string, unknown>;
      const decodedPayload = JSON.parse(base64UrlDecode(payloadB64!)) as Record<string, unknown>;

      expect(decodedHeader).toEqual({
        alg: "HS256",
        typ: "JWT",
        kid: "key-2026-01",
        cty: "JWT",
      });
      expect(decodedPayload).toEqual(unicodePayload);

      const parsed = parseJwt(result.token);
      expect(parsed.header).toEqual(decodedHeader);
      expect(parsed.payload).toEqual(unicodePayload);

      const verified = await verifyJwtSignature(result.token, secret);
      expect(verified).toEqual({ valid: true, algorithm: "HS256" });
    });
  });

  describe("Input validation and security refusals", () => {
    it('refuses alg: "none" (case-insensitive)', async () => {
      await expect(
        signJwt({ alg: "none" as JwtSignAlgorithm, payload: SAMPLE_PAYLOAD, secret: "secret" })
      ).rejects.toThrow(/none/i);

      await expect(
        signJwt({ alg: "NONE" as JwtSignAlgorithm, payload: SAMPLE_PAYLOAD, secret: "secret" })
      ).rejects.toThrow(/none/i);
    });

    it("refuses invalid or unsupported algorithms", async () => {
      for (const badAlg of ["RS1", "ED25519", "", "__proto__"]) {
        await expect(
          signJwt({ alg: badAlg as JwtSignAlgorithm, payload: SAMPLE_PAYLOAD, secret: "secret" })
        ).rejects.toThrow();
      }
      await expect(
        generateJwtTestKeyPair("HS256" as Exclude<JwtSignAlgorithm, "HS256" | "HS384" | "HS512">)
      ).rejects.toThrow(/HMAC/i);
    });

    it("refuses empty or missing HMAC secret", async () => {
      await expect(signJwt({ alg: "HS256", payload: SAMPLE_PAYLOAD, secret: "" })).rejects.toThrow(/secret/i);
      await expect(signJwt({ alg: "HS256", payload: SAMPLE_PAYLOAD })).rejects.toThrow(/secret/i);
    });

    it("refuses invalid, public, PKCS#1, or missing PKCS#8 PEM private keys", async () => {
      const pair = await generateJwtTestKeyPair("ES256");

      await expect(signJwt({ alg: "ES256", payload: SAMPLE_PAYLOAD })).rejects.toThrow(/PEM/i);
      await expect(signJwt({ alg: "ES256", payload: SAMPLE_PAYLOAD, privateKeyPem: "not-a-pem" })).rejects.toThrow(
        /PEM/i
      );
      await expect(
        signJwt({
          alg: "ES256",
          payload: SAMPLE_PAYLOAD,
          privateKeyPem: "-----BEGIN PRIVATE KEY-----\nnot*valid*base64\n-----END PRIVATE KEY-----",
        })
      ).rejects.toThrow(/base64/i);
      await expect(
        signJwt({ alg: "ES256", payload: SAMPLE_PAYLOAD, privateKeyPem: pair.publicKeyPem })
      ).rejects.toThrow(/public key/i);
      await expect(
        signJwt({
          alg: "RS256",
          payload: SAMPLE_PAYLOAD,
          privateKeyPem: "-----BEGIN RSA PRIVATE KEY-----\nAAAA\n-----END RSA PRIVATE KEY-----",
        })
      ).rejects.toThrow(/PKCS#8/i);
    });

    it("honors pre-aborted AbortSignal", async () => {
      const controller = new AbortController();
      controller.abort();
      await expect(
        signJwt({ alg: "HS256", payload: SAMPLE_PAYLOAD, secret: "secret", signal: controller.signal })
      ).rejects.toThrow(/abort/i);
    });
  });
});
