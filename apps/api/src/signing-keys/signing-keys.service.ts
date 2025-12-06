import { Injectable, Inject, NotFoundException, BadRequestException, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { eq, and, isNull, gt, lte, or } from "drizzle-orm";
import { signingKeys } from "@repo/db";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import * as schema from "@repo/db";
import * as jose from "node-jose";
import type {
  SigningKeyDto,
  UploadSigningKeyRequestDto,
  ActivateSigningKeyRequestDto,
  KeyValidationResultDto,
} from "@repo/shared";

@Injectable()
export class SigningKeysService {
  private readonly logger = new Logger(SigningKeysService.name);

  constructor(
    @Inject("DB") private db: PostgresJsDatabase<typeof schema>,
    private configService: ConfigService,
  ) {}

  /**
   * Fetch all signing keys
   */
  async findAll(): Promise<SigningKeyDto[]> {
    const keys = await this.db.select().from(signingKeys).orderBy(signingKeys.createdAt);

    return keys.map((key) => ({
      id: key.id,
      kid: key.kid,
      fingerprint: key.fingerprint,
      validFrom: key.validFrom ?? undefined,
      validTo: key.validTo ?? undefined,
      validationStatus: key.validationStatus as "PENDING" | "VALID" | "INVALID",
      createdAt: key.createdAt,
      updatedAt: key.updatedAt,
    }));
  }

  /**
   * Get active signing key (validFrom <= now() and validTo is null or > now())
   */
  async findActiveKey(): Promise<SigningKeyDto | null> {
    const now = new Date();
    const key = await this.db
      .select()
      .from(signingKeys)
      .where(
        and(
          eq(signingKeys.validationStatus, "VALID"),
          lte(signingKeys.validFrom, now),
          or(isNull(signingKeys.validTo), gt(signingKeys.validTo, now)),
        ) as any,
      )
      .limit(1);

    if (key.length === 0) return null;

    const k = key[0];
    return {
      id: k.id,
      kid: k.kid,
      fingerprint: k.fingerprint,
      validFrom: k.validFrom ?? undefined,
      validTo: k.validTo ?? undefined,
      validationStatus: k.validationStatus as "PENDING" | "VALID" | "INVALID",
      createdAt: k.createdAt,
      updatedAt: k.updatedAt,
    };
  }

  /**
   * Validate and store a signing key from Supabase Storage
   */
  async uploadKey(
    request: UploadSigningKeyRequestDto,
    tenantId: string,
  ): Promise<KeyValidationResultDto> {
    // Download the key from Supabase Storage
    const storageUrl = request.storageUrl || request.fileKey;
    if (!storageUrl) {
      throw new BadRequestException("Storage URL or file key is required");
    }
    let privateKeyPem: string;

    try {
      const response = await fetch(storageUrl);
      if (!response.ok) {
        throw new Error(`Failed to fetch key from storage: ${response.statusText}`);
      }
      privateKeyPem = await response.text();
    } catch (error) {
      this.logger.error(`Failed to download key from storage: ${error}`);
      throw new BadRequestException("Failed to download key from storage URL");
    }

    // Validate the key using node-jose
    const keystore = jose.JWK.createKeyStore();
    let key: jose.JWK.Key;
    let extractedKid: string;

    try {
      key = await keystore.add(privateKeyPem, "pem");
      extractedKid = key.kid || request.kid || `key-${Date.now()}`;
    } catch (error) {
      this.logger.error(`Failed to parse PEM key: ${error}`);
      return {
        isValid: false,
        kid: request.kid || "unknown",
        fingerprint: "",
        publicKey: "",
        errors: [`Invalid PEM format: ${error instanceof Error ? error.message : "Unknown error"}`],
      };
    }

    // Check for kid conflict
    const existingKey = await this.db
      .select()
      .from(signingKeys)
      .where(eq(signingKeys.kid, extractedKid))
      .limit(1);

    if (existingKey.length > 0) {
      return {
        isValid: false,
        kid: extractedKid,
        fingerprint: "",
        publicKey: JSON.stringify(key.toJSON()),
        errors: [`Key ID (kid) '${extractedKid}' already exists`],
      };
    }

    // Generate fingerprint (SHA-256 hash of public key)
    const publicKeyJwk = key.toJSON() as any;
    const fingerprint = await this.generateFingerprint(publicKeyJwk);

    // Validate key pair consistency
    try {
      // Test sign/verify cycle
      const testPayload = { test: "validation" };
      const jwsResult = await jose.JWS.createSign(
        { alg: "RS256", compact: true, fields: { kid: extractedKid } },
        key,
      )
        .update(JSON.stringify(testPayload), "utf8")
        .final();

      const jws = jwsResult as unknown as string;
      await jose.JWS.createVerify(keystore).verify(jws);
    } catch (error) {
      this.logger.error(`Key pair validation failed: ${error}`);
      return {
        isValid: false,
        kid: extractedKid,
        fingerprint,
        publicKey: JSON.stringify(publicKeyJwk),
        errors: [`Key pair validation failed: ${error instanceof Error ? error.message : "Unknown error"}`],
      };
    }

    // Store the key
    // TODO: Encrypt privateKeyPem before storing (AES-256)
    // For now, storing as-is (should be encrypted in production)
    // Extract public key PEM from the key
    const publicKeyPem = key.toPEM(false); // Get public key in PEM format (false = public key only)
    
    await this.db.insert(signingKeys).values({
      tenantId,
      kid: extractedKid,
      encryptedPrivateKey: privateKeyPem, // TODO: Encrypt this
      publicKey: publicKeyPem,
      publicKeyJwk: publicKeyJwk,
      fingerprint,
      validFrom: new Date(),
      validationStatus: "VALID",
      storageUrl,
    });

    return {
      isValid: true,
      kid: extractedKid,
      fingerprint,
      publicKey: JSON.stringify(publicKeyJwk),
    };
  }

  /**
   * Activate a signing key (set validFrom to now)
   */
  async activateKey(id: string, request?: ActivateSigningKeyRequestDto): Promise<SigningKeyDto> {
    const key = await this.db.select().from(signingKeys).where(eq(signingKeys.id, id)).limit(1);

    if (key.length === 0) {
      throw new NotFoundException(`Signing key with ID ${id} not found`);
    }

    if (key[0].validationStatus !== "VALID") {
      throw new BadRequestException("Only keys with VALID status can be activated");
    }

    const validFrom = request?.validFrom ? new Date(request.validFrom) : new Date();

    await this.db
      .update(signingKeys)
      .set({
        validFrom,
        updatedAt: new Date(),
      })
      .where(eq(signingKeys.id, id));

    const updated = await this.db.select().from(signingKeys).where(eq(signingKeys.id, id)).limit(1);

    const k = updated[0];
    return {
      id: k.id,
      kid: k.kid,
      fingerprint: k.fingerprint,
      validFrom: k.validFrom ?? undefined,
      validTo: k.validTo ?? undefined,
      validationStatus: k.validationStatus as "PENDING" | "VALID" | "INVALID",
      createdAt: k.createdAt,
      updatedAt: k.updatedAt,
    };
  }

  /**
   * Revoke a signing key (set validTo to now)
   */
  async revokeKey(id: string): Promise<SigningKeyDto> {
    const key = await this.db.select().from(signingKeys).where(eq(signingKeys.id, id)).limit(1);

    if (key.length === 0) {
      throw new NotFoundException(`Signing key with ID ${id} not found`);
    }

    await this.db
      .update(signingKeys)
      .set({
        validTo: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(signingKeys.id, id));

    const updated = await this.db.select().from(signingKeys).where(eq(signingKeys.id, id)).limit(1);

    const k = updated[0];
    return {
      id: k.id,
      kid: k.kid,
      fingerprint: k.fingerprint,
      validFrom: k.validFrom ?? undefined,
      validTo: k.validTo ?? undefined,
      validationStatus: k.validationStatus as "PENDING" | "VALID" | "INVALID",
      createdAt: k.createdAt,
      updatedAt: k.updatedAt,
    };
  }

  /**
   * Generate fingerprint from public key JWK
   */
  private async generateFingerprint(publicKeyJwk: any): Promise<string> {
    const crypto = await import("crypto");
    const keyString = JSON.stringify(publicKeyJwk);
    const hash = crypto.createHash("sha256").update(keyString).digest("hex");
    return hash.substring(0, 16).toUpperCase(); // First 16 chars as fingerprint
  }
}

