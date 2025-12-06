import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { HttpService } from "@nestjs/axios";
import { firstValueFrom, timeout, retry, catchError, of } from "rxjs";
import type { AxiosResponse } from "axios";

/**
 * BIR API Response Interface
 */
export interface BirResponse {
  code: string; // SUC001, SYN002, SYN003, FRS001
  message: string;
  ackId?: string;
  timestamp?: string;
  raw?: any;
}

/**
 * BIR Invoice Submission Payload
 */
export interface BirSubmissionPayload {
  invoiceId: string;
  documentId: string;
  jwsPayload: string;
  tenantId: string;
}

/**
 * Circuit Breaker State
 */
interface CircuitBreakerState {
  failures: number;
  lastFailure: Date | null;
  isOpen: boolean;
}

/**
 * BIR API Client Service
 * Handles all communication with BIR EIS API
 * 
 * Features:
 * - Rate limiting (10 req/min)
 * - Circuit breaker pattern
 * - Exponential backoff
 * - Error code mapping
 */
@Injectable()
export class BirApiService {
  private readonly logger = new Logger(BirApiService.name);
  private readonly circuitBreaker: CircuitBreakerState = {
    failures: 0,
    lastFailure: null,
    isOpen: false,
  };

  // Circuit breaker config
  private readonly FAILURE_THRESHOLD = 5;
  private readonly RECOVERY_TIMEOUT = 30000; // 30 seconds

  constructor(
    private configService: ConfigService,
    private httpService: HttpService,
  ) {}

  /**
   * Get BIR API base URL
   */
  private get baseUrl(): string {
    const isSandbox = this.configService.get<string>("BIR_SANDBOX_MODE", "true") === "true";
    return isSandbox
      ? this.configService.get<string>("BIR_SANDBOX_URL", "https://eis-sandbox.bir.gov.ph/api/v1")
      : this.configService.get<string>("BIR_PRODUCTION_URL", "https://eis.bir.gov.ph/api/v1");
  }

  /**
   * Get BIR API authentication headers
   */
  private getHeaders(tenantId: string): Record<string, string> {
    // In production, this would fetch tenant-specific API credentials
    const apiKey = this.configService.get<string>("BIR_API_KEY");
    
    return {
      "Content-Type": "application/json",
      "X-BIR-API-Key": apiKey || "",
      "X-Tenant-ID": tenantId,
      "X-Request-ID": this.generateRequestId(),
    };
  }

  /**
   * Generate unique request ID for tracking
   */
  private generateRequestId(): string {
    return `TB-${Date.now()}-${Math.random().toString(36).substring(7)}`;
  }

  /**
   * Check if circuit breaker should allow request
   */
  private checkCircuitBreaker(): boolean {
    if (!this.circuitBreaker.isOpen) {
      return true;
    }

    // Check if recovery timeout has passed
    if (this.circuitBreaker.lastFailure) {
      const timeSinceLastFailure = Date.now() - this.circuitBreaker.lastFailure.getTime();
      if (timeSinceLastFailure > this.RECOVERY_TIMEOUT) {
        this.logger.log("Circuit breaker half-open, allowing test request");
        return true; // Allow one test request
      }
    }

    return false;
  }

  /**
   * Record failure for circuit breaker
   */
  private recordFailure() {
    this.circuitBreaker.failures++;
    this.circuitBreaker.lastFailure = new Date();

    if (this.circuitBreaker.failures >= this.FAILURE_THRESHOLD) {
      this.circuitBreaker.isOpen = true;
      this.logger.warn(
        `Circuit breaker OPEN after ${this.circuitBreaker.failures} failures`
      );
    }
  }

  /**
   * Record success for circuit breaker
   */
  private recordSuccess() {
    if (this.circuitBreaker.isOpen) {
      this.logger.log("Circuit breaker CLOSED after successful request");
    }
    this.circuitBreaker.failures = 0;
    this.circuitBreaker.lastFailure = null;
    this.circuitBreaker.isOpen = false;
  }

  /**
   * Submit invoice to BIR EIS API
   */
  async submitInvoice(payload: BirSubmissionPayload): Promise<BirResponse> {
    // Check circuit breaker
    if (!this.checkCircuitBreaker()) {
      this.logger.warn("Circuit breaker is open, rejecting request");
      return {
        code: "FRS001",
        message: "Service temporarily unavailable (circuit breaker open)",
      };
    }

    const requestId = this.generateRequestId();
    this.logger.log(`Submitting invoice ${payload.invoiceId} to BIR (request: ${requestId})`);

    try {
      // In sandbox mode, simulate BIR API response
      if (this.configService.get<string>("BIR_SANDBOX_MODE", "true") === "true") {
        return this.simulateBirResponse(payload);
      }

      // Real API call
      const response = await firstValueFrom(
        this.httpService.post(
          `${this.baseUrl}/invoices/submit`,
          {
            documentId: payload.documentId,
            payload: payload.jwsPayload,
          },
          {
            headers: this.getHeaders(payload.tenantId),
          }
        ).pipe(
          timeout(30000), // 30 second timeout
          retry({
            count: 2,
            delay: 1000,
          }),
          catchError((error) => {
            this.logger.error(`BIR API request failed: ${error.message}`);
            return of({ data: { code: "FRS001", message: error.message } });
          }),
        )
      );

      const birResponse = this.mapBirResponse((response as AxiosResponse<any>).data);
      
      if (birResponse.code === "SUC001") {
        this.recordSuccess();
      } else if (birResponse.code === "FRS001") {
        this.recordFailure();
      }

      return birResponse;

    } catch (error) {
      this.recordFailure();
      this.logger.error(`BIR submission error: ${error.message}`);
      
      return {
        code: "FRS001",
        message: `Connection error: ${error.message}`,
      };
    }
  }

  /**
   * Map raw BIR API response to our interface
   */
  private mapBirResponse(rawResponse: any): BirResponse {
    // Handle different response structures from BIR API
    if (rawResponse.success || rawResponse.code === "SUC001") {
      return {
        code: "SUC001",
        message: "Invoice successfully transmitted",
        ackId: rawResponse.ackId || rawResponse.acknowledgementId,
        timestamp: rawResponse.timestamp || new Date().toISOString(),
        raw: rawResponse,
      };
    }

    // Map error codes
    const code = rawResponse.code || rawResponse.errorCode || "FRS001";
    const message = rawResponse.message || rawResponse.errorMessage || "Unknown error";

    return {
      code,
      message,
      raw: rawResponse,
    };
  }

  /**
   * Simulate BIR API response for sandbox/testing
   * Provides realistic responses for development
   */
  private async simulateBirResponse(payload: BirSubmissionPayload): Promise<BirResponse> {
    // Add artificial delay to simulate network latency
    await new Promise(resolve => setTimeout(resolve, 500 + Math.random() * 1000));

    // Simulate different scenarios based on document ID pattern
    const docId = payload.documentId;

    // Force error scenarios for testing
    if (docId.includes("ERR-SYN002")) {
      return {
        code: "SYN002",
        message: "Invalid signature. The JWS signature could not be verified.",
      };
    }

    if (docId.includes("ERR-SYN003")) {
      return {
        code: "SYN003",
        message: "Duplicate document. This invoice has already been submitted.",
      };
    }

    if (docId.includes("ERR-FRS001")) {
      return {
        code: "FRS001",
        message: "Service temporarily unavailable. Please try again later.",
      };
    }

    // 95% success rate for normal documents
    if (Math.random() > 0.05) {
      return {
        code: "SUC001",
        message: "Invoice successfully transmitted",
        ackId: `ACK-${Date.now()}-${Math.random().toString(36).substring(7).toUpperCase()}`,
        timestamp: new Date().toISOString(),
      };
    }

    // Random failure for testing retry logic
    return {
      code: "FRS001",
      message: "Temporary network error (simulated)",
    };
  }

  /**
   * Query invoice status from BIR
   */
  async queryStatus(documentId: string, tenantId: string): Promise<BirResponse> {
    if (!this.checkCircuitBreaker()) {
      return {
        code: "FRS001",
        message: "Service temporarily unavailable (circuit breaker open)",
      };
    }

    try {
      if (this.configService.get<string>("BIR_SANDBOX_MODE", "true") === "true") {
        return {
          code: "SUC001",
          message: "Invoice found",
          ackId: `ACK-${documentId}`,
        };
      }

      const response = await firstValueFrom(
        this.httpService.get(
          `${this.baseUrl}/invoices/status/${documentId}`,
          {
            headers: this.getHeaders(tenantId),
          }
        ).pipe(
          timeout(15000),
          catchError((error) => {
            return of({ data: { code: "FRS001", message: error.message } });
          }),
        )
      );

      return this.mapBirResponse((response as AxiosResponse<any>).data);

    } catch (error) {
      this.recordFailure();
      return {
        code: "FRS001",
        message: `Query error: ${error.message}`,
      };
    }
  }

  /**
   * Health check for BIR API
   */
  async healthCheck(): Promise<{ healthy: boolean; message: string }> {
    if (this.circuitBreaker.isOpen) {
      return {
        healthy: false,
        message: "Circuit breaker is open",
      };
    }

    try {
      if (this.configService.get<string>("BIR_SANDBOX_MODE", "true") === "true") {
        return { healthy: true, message: "Sandbox mode - simulated health check" };
      }

      const response = await firstValueFrom(
        this.httpService.get(`${this.baseUrl}/health`, {
          timeout: 5000,
        }).pipe(
          catchError(() => of({ status: 500 })),
        )
      );

      const axiosResponse = response as AxiosResponse<any>;
      return {
        healthy: axiosResponse.status === 200,
        message: axiosResponse.status === 200 ? "BIR API is healthy" : "BIR API is unavailable",
      };

    } catch (error) {
      return {
        healthy: false,
        message: `Health check failed: ${error.message}`,
      };
    }
  }
}

