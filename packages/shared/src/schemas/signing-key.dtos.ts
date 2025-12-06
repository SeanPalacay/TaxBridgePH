export interface SigningKeyDto {
  id: string;
  tenantId?: string;
  kid: string;
  algorithm?: string;
  publicKey?: string;
  fingerprint: string;
  validFrom?: Date;
  validTo?: Date;
  validationStatus?: "PENDING" | "VALID" | "INVALID";
  isActive?: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface UploadSigningKeyRequestDto {
  fileKey: string;
  kid: string;
  storageUrl?: string;
}

export interface UploadSigningKeyResponseDto {
  success: boolean;
  message: string;
  validationResult: KeyValidationResultDto;
  keyId?: string;
}

export interface KeyValidationResultDto {
  isValid: boolean;
  kid?: string;
  algorithm?: string;
  publicKey?: string;
  fingerprint?: string;
  errors?: string[];
}

export interface ActivateSigningKeyRequestDto {
  keyId: string;
  validFrom?: string;
}

export interface ActivateSigningKeyResponseDto {
  success: boolean;
  message: string;
  activatedAt: Date;
}

export interface RevokeSigningKeyResponseDto {
  success: boolean;
  message: string;
  revokedAt: Date;
}

export interface PublicKeyJwksDto {
  keys: Array<{
    kty: string;
    kid: string;
    use: string;
    alg: string;
    n: string;
    e: string;
  }>;
}

