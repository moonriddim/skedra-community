import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { twoFactors } from "@skedra/db";
import { drizzle } from "drizzle-orm/pglite";

test("upgrading preserves existing TOTP records and subsequent lockouts", async (t) => {
	const pg = new PGlite();
	t.after(() => pg.close());
	const sql = await readFile(
		new URL("../../../../deploy/db/selfhost-migrations.sql", import.meta.url),
		"utf8",
	);
	const start = sql.indexOf("-- Account security: Better Auth");
	const end = sql.indexOf("-- Query-path and foreign-key indexes", start);
	assert.ok(start >= 0 && end > start);
	const migration = sql.slice(start, end);
	await pg.exec(`
		CREATE TABLE users (id text PRIMARY KEY);
		INSERT INTO users VALUES ('user');
		CREATE TABLE two_factors (
			id text PRIMARY KEY, user_id text NOT NULL REFERENCES users(id),
			secret text NOT NULL, backup_codes text NOT NULL, verified boolean NOT NULL
		);
		INSERT INTO two_factors VALUES ('factor', 'user', 'existing', 'codes', true);
	`);
	await pg.exec(migration);
	const db = drizzle(pg);
	const [factor] = await db.select().from(twoFactors);
	assert.equal(factor.secret, "existing");
	assert.equal(factor.backupCodes, "codes");
	assert.equal(factor.failedVerificationCount, 0);
	assert.equal(factor.lockedUntil, null);

	const lockedUntil = new Date("2030-01-01T00:00:00Z");
	await db.update(twoFactors).set({ failedVerificationCount: 10, lockedUntil });
	await pg.exec(migration);
	assert.deepEqual(await db.select().from(twoFactors), [
		{ ...factor, failedVerificationCount: 10, lockedUntil },
	]);
});
