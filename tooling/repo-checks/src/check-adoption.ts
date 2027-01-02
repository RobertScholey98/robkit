import { readFileSync } from "node:fs";
import { isProblem, orExit, parseJson, problem } from "@robkit/input";
import { readAdoption } from "./adoption.ts";

const path = process.argv[2];
if (!path) {
  console.error("Supply a result JSON file.");
  process.exit(1);
}
function load(path: string) {
  try {
    return readFileSync(path, "utf8");
  } catch (cause) {
    if (cause instanceof Error) return problem("Cannot read result file.");
    throw cause;
  }
}
const parsed = parseJson(orExit(load(path)), "Result");
if (isProblem(parsed)) orExit(problem("Supply valid JSON."));
else console.log(JSON.stringify(orExit(readAdoption(parsed.json))));
