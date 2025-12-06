import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Request,
  UseGuards,
  HttpCode,
  HttpStatus,
} from "@nestjs/common";
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiBody,
} from "@nestjs/swagger";
import { SigningKeysService } from "./signing-keys.service";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import type {
  SigningKeyDto,
  UploadSigningKeyRequestDto,
  ActivateSigningKeyRequestDto,
} from "@repo/shared";

@ApiTags("signing-keys")
@Controller("signing-keys")
@UseGuards(JwtAuthGuard)
@ApiBearerAuth("bearer")
export class SigningKeysController {
  constructor(private signingKeysService: SigningKeysService) {}

  @Get()
  @ApiOperation({ summary: "Get all signing keys" })
  @ApiResponse({ status: 200, description: "List of signing keys" })
  async findAll(): Promise<SigningKeyDto[]> {
    return this.signingKeysService.findAll();
  }

  @Post()
  @ApiOperation({ summary: "Upload a new signing key from Supabase Storage" })
  @ApiBody({
    schema: {
      type: "object",
      properties: {
        storageUrl: {
          type: "string",
          format: "uri",
          description: "Supabase Storage signed URL for the PEM key file",
        },
        kid: {
          type: "string",
          description: "Optional Key ID. Will be extracted from key if not provided",
        },
      },
      required: ["storageUrl"],
    },
  })
  @ApiResponse({ status: 201, description: "Key uploaded and validated" })
  @ApiResponse({ status: 400, description: "Invalid key or kid conflict" })
  async uploadKey(
    @Body() body: UploadSigningKeyRequestDto,
    @Request() req: any,
  ): Promise<{ success: boolean; result: any }> {
    const tenantId = req.user?.tenantId || "unknown";
    const result = await this.signingKeysService.uploadKey(body, tenantId);
    return { success: result.isValid, result };
  }

  @Patch(":id/activate")
  @ApiOperation({ summary: "Activate a signing key (set validFrom to now)" })
  @ApiBody({
    schema: {
      type: "object",
      properties: {
        validFrom: {
          type: "string",
          format: "date-time",
          description: "Optional activation date. Defaults to now()",
        },
      },
    },
    required: false,
  })
  @ApiResponse({ status: 200, description: "Key activated" })
  @ApiResponse({ status: 404, description: "Key not found" })
  @ApiResponse({ status: 400, description: "Key cannot be activated" })
  async activateKey(
    @Param("id") id: string,
    @Body() body?: ActivateSigningKeyRequestDto,
  ): Promise<SigningKeyDto> {
    return this.signingKeysService.activateKey(id, body);
  }

  @Patch(":id/revoke")
  @ApiOperation({ summary: "Revoke a signing key (set validTo to now)" })
  @ApiResponse({ status: 200, description: "Key revoked" })
  @ApiResponse({ status: 404, description: "Key not found" })
  @HttpCode(HttpStatus.OK)
  async revokeKey(@Param("id") id: string): Promise<SigningKeyDto> {
    return this.signingKeysService.revokeKey(id);
  }
}



