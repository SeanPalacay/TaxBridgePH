import { Injectable, Inject, Logger, NotFoundException, BadRequestException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { S3Client, RestoreObjectCommand, GetObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { eq, and } from "drizzle-orm";
import { archiveRequests } from "@repo/db";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import * as schema from "@repo/db";

@Injectable()
export class ArchiveService {
  private readonly logger = new Logger(ArchiveService.name);
  private s3Client: S3Client;
  private bucketName: string;

  constructor(
    @Inject("DB") private db: PostgresJsDatabase<typeof schema>,
    private configService: ConfigService,
  ) {
    const accessKeyId = this.configService.get<string>("AWS_ACCESS_KEY_ID");
    const secretAccessKey = this.configService.get<string>("AWS_SECRET_ACCESS_KEY");
    const region = this.configService.get<string>("AWS_REGION", "us-east-1");
    this.bucketName = this.configService.get<string>("AWS_S3_ARCHIVE_BUCKET", "taxbridge-archive");

    if (!accessKeyId || !secretAccessKey) {
      this.logger.warn("AWS credentials not configured. Archive features will be disabled.");
    } else {
      this.s3Client = new S3Client({
        region,
        credentials: {
          accessKeyId,
          secretAccessKey,
        },
      });
    }
  }

  /**
   * Request archive restoration from S3 Glacier
   * Takes 4-12 hours for Glacier, 12-48 hours for Deep Archive
   */
  async requestArchive(
    tenantId: string,
    year: string,
    userId: string,
    quarter?: string,
  ) {
    if (!this.s3Client) {
      throw new BadRequestException("S3 client not configured");
    }

    // Construct archive key based on year/quarter
    const archiveKey = quarter
      ? `${tenantId}/invoices/${year}/${quarter}/archive.zip`
      : `${tenantId}/invoices/${year}/archive.zip`;

    // Check if object exists and get storage class
    let storageClass = "GLACIER";
    try {
      const headCommand = new HeadObjectCommand({
        Bucket: this.bucketName,
        Key: archiveKey,
      });
      const headResult = await this.s3Client.send(headCommand);
      storageClass = headResult.StorageClass || "GLACIER";
    } catch (error) {
      if (error.name === "NotFound" || error.$metadata?.httpStatusCode === 404) {
        throw new NotFoundException(`Archive not found for ${year}${quarter ? ` Q${quarter}` : ""}`);
      }
      throw error;
    }

    // Check if restore is already in progress
    const existingRequest = await this.db.query.archiveRequests.findFirst({
      where: and(
        eq(archiveRequests.tenantId, tenantId),
        eq(archiveRequests.archiveKey, archiveKey),
        eq(archiveRequests.status, "IN_PROGRESS"),
      ),
    });

    if (existingRequest) {
      return {
        requestId: existingRequest.requestId,
        status: existingRequest.status,
        message: "Restore already in progress",
      };
    }

    // Initiate restore request
    const restoreCommand = new RestoreObjectCommand({
      Bucket: this.bucketName,
      Key: archiveKey,
      RestoreRequest: {
        Days: 7, // Restored file available for 7 days
        GlacierJobParameters: {
          Tier: storageClass === "DEEP_ARCHIVE" ? "Bulk" : "Standard", // Bulk for Deep Archive, Standard for Glacier
        },
      },
    });

    let restoreRequestId: string;
    try {
      const restoreResult = await this.s3Client.send(restoreCommand);
      // S3 doesn't return a request ID directly, we'll generate one
      restoreRequestId = `restore-${Date.now()}-${Math.random().toString(36).substring(7)}`;
    } catch (error) {
      this.logger.error(`Failed to initiate restore: ${error.message}`);
      throw new BadRequestException(`Failed to initiate restore: ${error.message}`);
    }

    // Create archive request record
    const [archiveRequest] = await this.db
      .insert(archiveRequests)
      .values({
        tenantId,
        requestId: restoreRequestId,
        archiveKey,
        year,
        quarter,
        status: "REQUESTED",
        storageClass,
        requestedBy: userId,
      })
      .returning();

    // Estimate completion time
    const estimatedHours = storageClass === "DEEP_ARCHIVE" ? 48 : 12;
    const estimatedCompletion = new Date(Date.now() + estimatedHours * 60 * 60 * 1000);

    return {
      requestId: archiveRequest.id,
      status: archiveRequest.status,
      estimatedCompletion: estimatedCompletion.toISOString(),
      estimatedHours,
      message: `Restore initiated. Estimated completion: ${estimatedHours} hours`,
    };
  }

  /**
   * Get archive request status
   */
  async getArchiveStatus(requestId: string, tenantId: string) {
    const archiveRequest = await this.db.query.archiveRequests.findFirst({
      where: and(
        eq(archiveRequests.id, requestId),
        eq(archiveRequests.tenantId, tenantId),
      ),
    });

    if (!archiveRequest) {
      throw new NotFoundException(`Archive request ${requestId} not found`);
    }

    // If status is REQUESTED or IN_PROGRESS, check S3 for actual status
    if (archiveRequest.status === "REQUESTED" || archiveRequest.status === "IN_PROGRESS") {
      try {
        const headCommand = new HeadObjectCommand({
          Bucket: this.bucketName,
          Key: archiveRequest.archiveKey,
        });
        const headResult = await this.s3Client.send(headCommand);

        // Check restore status
        if (headResult.Restore) {
          const restoreStatus = headResult.Restore;
          if (restoreStatus.includes("ongoing-request")) {
            // Still restoring
            await this.db
              .update(archiveRequests)
              .set({
                status: "IN_PROGRESS",
                updatedAt: new Date(),
              })
              .where(eq(archiveRequests.id, requestId));
            return {
              ...archiveRequest,
              status: "IN_PROGRESS",
            };
          } else if (restoreStatus.includes("expiry-date")) {
            // Restore complete, extract expiry
            const expiryMatch = restoreStatus.match(/expiry-date="([^"]+)"/);
            const expiryDate = expiryMatch ? new Date(expiryMatch[1]) : null;

            // Generate signed URL
            const getCommand = new GetObjectCommand({
              Bucket: this.bucketName,
              Key: archiveRequest.archiveKey,
            });
            const downloadUrl = await getSignedUrl(this.s3Client, getCommand, { expiresIn: 3600 }); // 1 hour

            await this.db
              .update(archiveRequests)
              .set({
                status: "AVAILABLE",
                restoreExpiry: expiryDate,
                downloadUrl,
                completedAt: new Date(),
                updatedAt: new Date(),
              })
              .where(eq(archiveRequests.id, requestId));

            return {
              ...archiveRequest,
              status: "AVAILABLE",
              restoreExpiry: expiryDate?.toISOString(),
              downloadUrl,
            };
          }
        }
      } catch (error) {
        this.logger.error(`Failed to check restore status: ${error.message}`);
      }
    }

    return {
      id: archiveRequest.id,
      requestId: archiveRequest.requestId,
      archiveKey: archiveRequest.archiveKey,
      year: archiveRequest.year,
      quarter: archiveRequest.quarter,
      status: archiveRequest.status,
      storageClass: archiveRequest.storageClass,
      restoreExpiry: archiveRequest.restoreExpiry?.toISOString(),
      downloadUrl: archiveRequest.downloadUrl,
      requestedAt: archiveRequest.requestedAt.toISOString(),
      completedAt: archiveRequest.completedAt?.toISOString(),
    };
  }

  /**
   * Get all archive requests for tenant
   */
  async getArchiveRequests(tenantId: string) {
    const requests = await this.db.query.archiveRequests.findMany({
      where: eq(archiveRequests.tenantId, tenantId),
      orderBy: (requests, { desc }) => [desc(requests.requestedAt)],
    });

    return requests.map((req) => ({
      id: req.id,
      requestId: req.requestId,
      archiveKey: req.archiveKey,
      year: req.year,
      quarter: req.quarter,
      status: req.status,
      storageClass: req.storageClass,
      restoreExpiry: req.restoreExpiry?.toISOString(),
      downloadUrl: req.downloadUrl,
      requestedAt: req.requestedAt.toISOString(),
      completedAt: req.completedAt?.toISOString(),
    }));
  }
}



