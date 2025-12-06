import {
  Controller,
  Post,
  Get,
  Patch,
  Query,
  Param,
  Body,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
  UseGuards,
  Request,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import {
  ApiTags,
  ApiOperation,
  ApiConsumes,
  ApiBody,
  ApiBearerAuth,
} from "@nestjs/swagger";
import { diskStorage } from "multer";
import { extname, join } from "path";
import { existsSync, mkdirSync } from "fs";
import { InvoicesService } from "./invoices.service";
import { CryptoService } from "./crypto.service";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";

// Ensure uploads directory exists
const uploadsDir = join(process.cwd(), "uploads");
if (!existsSync(uploadsDir)) {
  mkdirSync(uploadsDir, { recursive: true });
}

@ApiTags("invoices")
@Controller("invoices")
export class InvoicesController {
  constructor(
    private invoicesService: InvoicesService,
    private cryptoService: CryptoService,
  ) {}

  @Post("upload")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth("bearer")
  @ApiOperation({ summary: "Upload CSV file for batch invoice processing" })
  @ApiConsumes("multipart/form-data")
  @ApiBody({
    schema: {
      type: "object",
      properties: {
        file: {
          type: "string",
          format: "binary",
          description: "CSV file containing invoice data",
        },
      },
    },
  })
  @UseInterceptors(
    FileInterceptor("file", {
      storage: diskStorage({
        destination: uploadsDir,
        filename: (_req, file, cb) => {
          const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
          const ext = extname(file.originalname);
          cb(null, `invoice-${uniqueSuffix}${ext}`);
        },
      }),
      fileFilter: (_req, file, cb) => {
        if (file.mimetype !== "text/csv" && !file.originalname.endsWith(".csv")) {
          cb(new BadRequestException("Only CSV files are allowed"), false);
          return;
        }
        cb(null, true);
      },
      limits: {
        fileSize: 50 * 1024 * 1024, // 50MB limit
      },
    }),
  )
  async uploadCsv(@UploadedFile() file: Express.Multer.File) {
    if (!file) {
      throw new BadRequestException("No file uploaded");
    }

    const jobId = await this.invoicesService.queueCsvProcessing(
      file.path,
      file.originalname,
    );

    return {
      message: "File uploaded and queued for processing",
      jobId,
      filename: file.originalname,
      size: file.size,
    };
  }

  @Get("queue/stats")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth("bearer")
  @ApiOperation({ summary: "Get CSV processing queue statistics" })
  async getQueueStats() {
    const stats = await this.invoicesService.getQueueStats();
    return {
      queue: "csv-queue",
      ...stats,
    };
  }

  @Get("signing-key")
  @ApiOperation({ summary: "Get public key for JWS verification (JWKS format)" })
  getSigningKey() {
    return {
      keys: [this.cryptoService.getPublicKeyJwk()],
    };
  }

  @Get("kpis")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth("bearer")
  @ApiOperation({ summary: "Get compliance KPIs for dashboard" })
  async getKPIs(@Request() req: any) {
    const tenantId = req.user?.userId || "default";
    return this.invoicesService.getComplianceKPIs(tenantId);
  }

  @Get("deadline-watchdog")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth("bearer")
  @ApiOperation({ summary: "Get invoices that crossed 48hr threshold" })
  async getDeadlineWatchdog(
    @Request() req: any,
    @Query("lastCheck") lastCheck?: string,
  ) {
    const tenantId = req.user?.userId || "default";
    const lastCheckDate = lastCheck ? new Date(lastCheck) : undefined;
    return this.invoicesService.getDeadlineWatchdog(tenantId, lastCheckDate);
  }

  @Get()
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth("bearer")
  @ApiOperation({ summary: "Get invoices with filtering and search" })
  async getInvoices(
    @Request() req: any,
    @Query("status") status?: string,
    @Query("birStatus") birStatus?: string,
    @Query("dateFrom") dateFrom?: string,
    @Query("dateTo") dateTo?: string,
    @Query("search") search?: string,
    @Query("page") page?: string,
    @Query("limit") limit?: string,
  ) {
    const tenantId = req.user?.userId || "default";
    const filters = {
      status: status ? status.split(",") : undefined,
      birStatus: birStatus ? birStatus.split(",") : undefined,
      dateFrom: dateFrom ? new Date(dateFrom) : undefined,
      dateTo: dateTo ? new Date(dateTo) : undefined,
      search,
    };
    const pagination = {
      page: page ? parseInt(page, 10) : 1,
      limit: limit ? parseInt(limit, 10) : 50,
    };
    return this.invoicesService.getInvoices(tenantId, filters, pagination);
  }

  @Post("quick-transmit")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth("bearer")
  @ApiOperation({ summary: "Enqueue all 48hr+ invoices for transmission" })
  async quickTransmit(@Request() req: any) {
    const tenantId = req.user?.userId || "default";
    return this.invoicesService.quickTransmit(tenantId);
  }

  @Get("errors")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth("bearer")
  @ApiOperation({ summary: "Get error invoices for remediation inbox" })
  async getErrorInvoices(@Request() req: any) {
    const tenantId = req.user?.userId || "default";
    return this.invoicesService.getErrorInvoices(tenantId);
  }

  @Post(":id/resign")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth("bearer")
  @ApiOperation({ summary: "Re-sign invoice with current active key (SYN002)" })
  async resignInvoice(
    @Param("id") id: string,
    @Request() req: any,
  ) {
    const tenantId = req.user?.userId || "default";
    const userId = req.user?.userId || "unknown";
    const currentKeyId = this.cryptoService.getKeyId();
    return this.invoicesService.resignInvoice(
      id,
      tenantId,
      currentKeyId,
      this.cryptoService,
      userId,
    );
  }

  @Post(":id/mark-duplicate")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth("bearer")
  @ApiOperation({ summary: "Mark invoice as duplicate (SYN003)" })
  async markAsDuplicate(
    @Param("id") id: string,
    @Request() req: any,
  ) {
    const tenantId = req.user?.userId || "default";
    const userId = req.user?.userId || "unknown";
    return this.invoicesService.markAsDuplicate(id, tenantId, userId);
  }

  @Post(":id/force-retry")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth("bearer")
  @ApiOperation({ summary: "Force retry transmission (FRS001)" })
  async forceRetry(
    @Param("id") id: string,
    @Request() req: any,
  ) {
    const tenantId = req.user?.userId || "default";
    const userId = req.user?.userId || "unknown";
    return this.invoicesService.forceRetry(id, tenantId, userId);
  }

  @Post("bulk/resign")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth("bearer")
  @ApiOperation({ summary: "Bulk re-sign multiple invoices (SYN002 only)" })
  async bulkResign(
    @Body() body: { invoiceIds: string[] },
    @Request() req: any,
  ) {
    const tenantId = req.user?.userId || "default";
    const userId = req.user?.userId || "unknown";
    return this.invoicesService.bulkResign(
      body.invoiceIds,
      tenantId,
      this.cryptoService,
      userId,
    );
  }

  @Get(":id")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth("bearer")
  @ApiOperation({ summary: "Get a single invoice by ID" })
  async getInvoice(
    @Param("id") id: string,
    @Request() req: any,
  ) {
    const tenantId = req.user?.userId || "default";
    return this.invoicesService.getInvoice(id, tenantId);
  }

  @Post()
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth("bearer")
  @ApiOperation({ summary: "Create a new draft invoice" })
  async createInvoice(
    @Body() body: {
      invoiceNumber: string;
      issueDate: string;
      sellerTin: string;
      sellerName: string;
      buyerTin: string;
      buyerName: string;
      totalAmount: string;
      vatAmount: string;
      netAmount: string;
      taxCode: string;
      branchCode?: string;
      items: any[];
    },
    @Request() req: any,
  ) {
    const tenantId = req.user?.userId || "default";
    const userId = req.user?.userId || "unknown";
    return this.invoicesService.createInvoice(tenantId, userId, body);
  }

  @Patch(":id")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth("bearer")
  @ApiOperation({ summary: "Update a draft invoice" })
  async updateInvoice(
    @Param("id") id: string,
    @Body() body: Partial<{
      invoiceNumber: string;
      issueDate: string;
      sellerTin: string;
      sellerName: string;
      buyerTin: string;
      buyerName: string;
      totalAmount: string;
      vatAmount: string;
      netAmount: string;
      taxCode: string;
      branchCode: string;
      items: any[];
    }>,
    @Request() req: any,
  ) {
    const tenantId = req.user?.userId || "default";
    const userId = req.user?.userId || "unknown";
    return this.invoicesService.updateInvoice(id, tenantId, userId, body);
  }

  @Post(":id/sign")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth("bearer")
  @ApiOperation({ summary: "Sign a draft invoice with JWS RS256" })
  async signInvoice(
    @Param("id") id: string,
    @Request() req: any,
  ) {
    const tenantId = req.user?.userId || "default";
    const userId = req.user?.userId || "unknown";
    return this.invoicesService.signInvoice(
      id,
      tenantId,
      userId,
      this.cryptoService,
    );
  }
}

