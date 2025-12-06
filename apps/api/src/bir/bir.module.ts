import { Module } from "@nestjs/common";
import { HttpModule } from "@nestjs/axios";
import { BirApiService } from "./bir-api.service";

@Module({
  imports: [
    HttpModule.register({
      timeout: 30000,
      maxRedirects: 3,
    }),
  ],
  providers: [BirApiService],
  exports: [BirApiService],
})
export class BirModule {}

