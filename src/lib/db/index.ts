import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

type Db = PostgresJsDatabase<typeof schema>;

const globalForDb = globalThis as unknown as {
  __aiChatDb?: Db;
  __aiChatSql?: ReturnType<typeof postgres>;
};

export function getDb(): Db {
  if (globalForDb.__aiChatDb) return globalForDb.__aiChatDb;

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is not set");
  }

  const client = postgres(connectionString, { prepare: false, max: 10 });
  const db = drizzle(client, { schema });

  globalForDb.__aiChatSql = client;
  globalForDb.__aiChatDb = db;
  return db;
}
