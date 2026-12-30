import { afterEach, describe, expect, it } from "vitest";
import { getDatabaseTarget } from "./db-target";

const saved = {
  databaseUrl: process.env.DATABASE_URL,
  databaseUrlSource: process.env.DATABASE_URL_SOURCE,
  neonBranchName: process.env.NEON_BRANCH_NAME,
};

afterEach(() => {
  if (saved.databaseUrl === undefined) delete process.env.DATABASE_URL;
  else process.env.DATABASE_URL = saved.databaseUrl;
  if (saved.databaseUrlSource === undefined) delete process.env.DATABASE_URL_SOURCE;
  else process.env.DATABASE_URL_SOURCE = saved.databaseUrlSource;
  if (saved.neonBranchName === undefined) delete process.env.NEON_BRANCH_NAME;
  else process.env.NEON_BRANCH_NAME = saved.neonBranchName;
});

describe("getDatabaseTarget", () => {
  it("describes the local PGlite target when DATABASE_URL is unset", () => {
    expect(getDatabaseTarget(undefined)).toEqual({
      kind: "local",
      name: ".local-db",
      username: null,
      host: null,
      connectionString: null,
      endpointId: null,
      region: null,
      pooled: false,
      source: "DATABASE_URL is not set",
    });
  });

  it("extracts Neon connection details and redacts credentials", () => {
    process.env.DATABASE_URL_SOURCE = "env file: .env";

    expect(
      getDatabaseTarget(
        "postgresql://dbuser:secret@ep-cool-darkness-123456-pooler.us-east-2.aws.neon.tech/projectdb?sslmode=require&token=sensitive",
      ),
    ).toEqual({
      kind: "postgres",
      name: "projectdb",
      username: "dbuser",
      host: "ep-cool-darkness-123456-pooler.us-east-2.aws.neon.tech",
      connectionString:
        "postgresql://dbuser:%3Credacted%3E@ep-cool-darkness-123456-pooler.us-east-2.aws.neon.tech/projectdb?sslmode=require&token=%3Credacted%3E",
      endpointId: "ep-cool-darkness-123456",
      region: "us-east-2.aws.neon.tech",
      pooled: true,
      source: "env file: .env",
    });
  });
});
