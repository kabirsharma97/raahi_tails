import "dotenv/config";
import os from "node:os";
import path from "node:path";
import { testDatabaseUrl } from "../../scripts/prepare-test-db";

// Must run before any module imports the Prisma client.
process.env.DATABASE_URL = testDatabaseUrl();
process.env.STORAGE_DRIVER = "local";
process.env.STORAGE_LOCAL_DIR = path.join(os.tmpdir(), "raahi-integration-storage");
(process.env as Record<string, string>).NODE_ENV = "test";
