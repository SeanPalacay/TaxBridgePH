import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { sql } from "drizzle-orm";

// Re-export schema tables
export * from "./schema";
// Explicit exports for TypeScript resolution
export {
  tenants,
  users,
  invoices,
  signingKeys,
  uploadJobs,
  auditLogs,
  archiveRequests,
  userSettings,
  tenantSettings,
  notifications,
  transmissionQueue,
  apiKeys,
} from "./schema";
export { sql };

// Lazy initialize database connection
let _db: ReturnType<typeof drizzle> | null = null;

export function getDatabase() {
  if (!_db) {
    const connectionString = process.env.DATABASE_URL;
    
    if (!connectionString) {
      throw new Error("DATABASE_URL environment variable is required");
    }

    const client = postgres(connectionString);
    _db = drizzle(client);
  }
  
  return _db;
}

// For backward compatibility
export const db = new Proxy({} as ReturnType<typeof drizzle>, {
  get(target, prop) {
    return getDatabase()[prop as keyof ReturnType<typeof drizzle>];
  }
});

export * as schema from "./schema";
