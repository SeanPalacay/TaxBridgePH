import { z } from "zod";

// Signing key status enum
export const SigningKeyStatusSchema = z.enum(["PENDING", "VALID", "INVALID"]);

// Signing key DTO
export const SigningKeySchema = z.object({
  id: z.string().uuid(),
  kid: z.string().min(1),
  fingerprint: z.string().min(1),
  validFrom: z.string().datetime().nullable(),
  validTo: z.string().datetime().nullable(),
  validationStatus: SigningKeyStatusSchema,
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

// Upload signing key request (only storage URL, not the key itself)
export const UploadSigningKeyRequestSchema = z.object({
  storageUrl: z.string().url(),
  kid: z.string().min(1).optional(), // Optional, will be extracted from key if not provided
});

// Activate key request
export const ActivateSigningKeyRequestSchema = z.object({
  validFrom: z.string().datetime().optional(), // Defaults to now() if not provided
});

// Key validation result
export const KeyValidationResultSchema = z.object({
  isValid: z.boolean(),
  kid: z.string(),
  fingerprint: z.string(),
  publicKeyJwk: z.object({
    kty: z.string(),
    use: z.string(),
    kid: z.string(),
    alg: z.string(),
    n: z.string(),
    e: z.string(),
  }),
  errors: z.array(z.string()).optional(),
});

// Export inferred types
export type SigningKeyDto = z.infer<typeof SigningKeySchema>;
export type UploadSigningKeyRequestDto = z.infer<typeof UploadSigningKeyRequestSchema>;
export type ActivateSigningKeyRequestDto = z.infer<typeof ActivateSigningKeyRequestSchema>;
export type KeyValidationResultDto = z.infer<typeof KeyValidationResultSchema>;
export type SigningKeyStatus = z.infer<typeof SigningKeyStatusSchema>;



