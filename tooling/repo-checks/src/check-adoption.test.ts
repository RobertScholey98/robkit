import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { expect, it } from "vitest";

function check(...args: string[]) {
  return spawnSync(
    process.execPath,
    [join(import.meta.dirname, "check-adoption.ts"), ...args],
    { encoding: "utf8" },
  );
}

it.each(["pass", "fail", "blocked"])("accepts a valid %s record", (outcome) => {
  const result = check(
    join(import.meta.dirname, "../adoption", outcome + ".json"),
  );
  expect(result.status, result.stderr).toBe(0);
  expect(JSON.parse(result.stdout)).toMatchObject({ outcome });
});

it("rejects missing or malformed input without printing it", () => {
  expect(check().status).toBe(1);
  expect(check("missing.json").status).toBe(1);
  const malformed = check(import.meta.filename);
  expect(malformed.status).toBe(1);
  expect(malformed.stderr.trim()).toBe("Supply valid JSON.");
});
