import { config } from "dotenv";
import { resolve } from "path";

// Next.js loads .env.local automatically; standalone scripts must do it explicitly.
config({ path: resolve(process.cwd(), ".env.local") });
config({ path: resolve(process.cwd(), ".env") });
