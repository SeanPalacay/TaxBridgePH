export interface UserSettingsDto {
  id: string;
  userId: string;
  language: string;
  timezone: string;
  dateFormat: string;
  emailNotifications: boolean;
  smsNotifications: boolean;
  inAppNotifications: boolean;
  deadlineWarningEnabled: boolean;
  transmissionFailureEnabled: boolean;
  keyExpiryEnabled: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface UpdateNotificationSettingsDto {
  emailNotifications?: boolean;
  smsNotifications?: boolean;
  inAppNotifications?: boolean;
  deadlineWarningEnabled?: boolean;
  transmissionFailureEnabled?: boolean;
  keyExpiryEnabled?: boolean;
}

export interface UpdateLanguageSettingsDto {
  language: string;
  timezone?: string;
  dateFormat?: string;
}

export interface TenantSettingsDto {
  id: string;
  tenantId: string;
  defaultBranchCode?: string;
  defaultTaxCode?: string;
  birApiEndpoint?: string;
  bulkProcessingConcurrency: number;
  autoTransmitEnabled: boolean;
  autoTransmitThresholdHours: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface UpdateTenantSettingsDto {
  defaultBranchCode?: string;
  defaultTaxCode?: string;
  birApiEndpoint?: string;
  bulkProcessingConcurrency?: number;
  autoTransmitEnabled?: boolean;
  autoTransmitThresholdHours?: number;
}

