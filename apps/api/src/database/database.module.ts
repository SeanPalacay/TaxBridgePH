import { Global, Module } from "@nestjs/common";
import { ConfigModule, ConfigService } from "@nestjs/config";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import * as schema from "@repo/db";

@Global()
@Module({
  imports: [ConfigModule],
  providers: [
    {
      provide: "DB",
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const connectionString = configService.get<string>("DATABASE_URL");
        
        if (!connectionString) {
          throw new Error("DATABASE_URL environment variable is required");
        }

        const client = postgres(connectionString);
        return drizzle(client, { schema });
      },
    },
  ],
  exports: ["DB"],
})
export class DatabaseModule {}

