import { Injectable, OnModuleInit } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import * as jose from "node-jose";

@Injectable()
export class CryptoService implements OnModuleInit {
  private keystore: jose.JWK.KeyStore;
  private signingKey: jose.JWK.Key;

  constructor(private configService: ConfigService) {}

  async onModuleInit() {
    await this.initializeKeystore();
  }

  private async initializeKeystore() {
    this.keystore = jose.JWK.createKeyStore();

    // Check if a private key is provided via environment variable
    const privateKeyPem = this.configService.get<string>("JWS_PRIVATE_KEY");

    if (privateKeyPem) {
      // Import existing PEM key
      this.signingKey = await this.keystore.add(privateKeyPem, "pem");
    } else {
      // Generate a new RS256 key for development
      this.signingKey = await this.keystore.generate("RSA", 2048, {
        alg: "RS256",
        use: "sig",
        kid: `taxbridge-${Date.now()}`,
      });

      console.warn(
        "⚠️  No JWS_PRIVATE_KEY provided. Generated ephemeral key for development.",
      );
      console.log("Generated Key ID (kid):", this.signingKey.kid);
    }
  }

  /**
   * Signs a JSON payload using RS256 (JWS Compact Serialization)
   * BIR EIS Compliance: Must use RS256, header must include kid
   */
  async signPayload(payload: object): Promise<string> {
    const payloadString = JSON.stringify(payload);

    const jws = await jose.JWS.createSign(
      {
        alg: "RS256",
        compact: true,
        fields: {
          kid: this.signingKey.kid,
          typ: "JWT",
        },
      },
      this.signingKey,
    )
      .update(payloadString, "utf8")
      .final();

    return jws as unknown as string;
  }

  /**
   * Verifies a JWS signature and returns the payload
   */
  async verifySignature(jws: string): Promise<object> {
    const result = await jose.JWS.createVerify(this.keystore).verify(jws);
    return JSON.parse(result.payload.toString("utf8"));
  }

  /**
   * Get the public key in JWK format (for sharing with BIR)
   */
  getPublicKeyJwk(): jose.JWK.Key {
    return this.signingKey.toJSON() as jose.JWK.Key;
  }

  /**
   * Get the Key ID for the current signing key
   */
  getKeyId(): string {
    return this.signingKey.kid;
  }
}

