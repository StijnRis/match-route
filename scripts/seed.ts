import "./load-env";
import bcrypt from "bcryptjs";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "../src/lib/db/schema";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL required");

  const db = drizzle(neon(url), { schema });
  const hash = await bcrypt.hash("password123", 10);

  const demoUsers = [
    { name: "Alice", email: "alice@demo.com", passwordHash: hash },
    { name: "Bob", email: "bob@demo.com", passwordHash: hash },
    { name: "Carol", email: "carol@demo.com", passwordHash: hash },
  ];

  for (const u of demoUsers) {
    await db.insert(schema.users).values(u).onConflictDoNothing();
  }

  console.log("Seeded demo users (password: password123):");
  demoUsers.forEach((u) => console.log(`  - ${u.email}`));
}

main().catch(console.error);
