import { type InputProblem, isProblem, orThrow, problem } from "@robkit/input";
import cases from "../conformance.json" with { type: "json" };
import {
  readAccessRule,
  readRoleIds,
  type AccessRule,
  type Decision,
  type RoleId,
} from "./guard.ts";

const sessions = [
  "unknown",
  "signed-out",
  "expired",
  "owner",
  "guest",
] as const;
const otherTokens = ["another-app", "core", "no-audience"] as const;
const outcomes = ["allow", "login", "refresh", "not-found"] as const;

/**
 * One row of the shared conformance cases. `session` names who is asking,
 * as the app knows them: someone it holds nothing for yet, someone core
 * just said isn't signed in, a holder of an expired token for the app, the
 * owner or a guest.
 */
export interface ConformanceCase {
  name: string;
  rule: AccessRule;
  session: (typeof sessions)[number];
  /** The roles a guest holds, by id. None if absent. */
  guestRoles?: RoleId[];
  /**
   * With `unknown`, the owner's live token the visitor sends that isn't for
   * this app: another app's, core's own, or one with no audience. The app
   * treats it as no token at all.
   */
  otherToken?: (typeof otherTokens)[number];
  outcome: Decision["outcome"];
}

function oneOf<T extends string>(
  options: readonly T[],
  value: unknown,
): T | undefined {
  return options.find((option) => option === value);
}

function readCase(
  value: unknown,
  index: number,
): ConformanceCase | InputProblem {
  const at = `conformance.json[${String(index)}]`;
  if (typeof value !== "object" || value === null) {
    return problem(`${at} must be an object.`);
  }
  const field = (key: string): unknown =>
    key in value ? Reflect.get(value, key) : undefined;
  const name = field("name");
  if (typeof name !== "string") return problem(`${at} needs a name.`);
  const refuse = (what: string) => problem(`${at} (${name}): ${what}`);

  const rule = readAccessRule(field("rule"));
  if (isProblem(rule)) {
    return refuse('rule must be an access rule, such as {"kind": "open"}.');
  }
  const session = oneOf(sessions, field("session"));
  if (!session) {
    return refuse(`session must be one of ${sessions.join(", ")}.`);
  }
  const outcome = oneOf(outcomes, field("outcome"));
  if (!outcome) {
    return refuse(`outcome must be one of ${outcomes.join(", ")}.`);
  }
  const guestRolesField = field("guestRoles");
  const guestRoles =
    guestRolesField === undefined ? undefined : readRoleIds(guestRolesField);
  if (isProblem(guestRoles)) {
    return refuse("guestRoles must be a list of role ids, or left out.");
  }
  const otherToken = field("otherToken");
  const other = oneOf(otherTokens, otherToken);
  if (otherToken !== undefined && !other) {
    return refuse(
      `otherToken must be one of ${otherTokens.join(", ")}, or left out.`,
    );
  }
  return {
    name,
    rule,
    session,
    ...(guestRoles !== undefined && { guestRoles }),
    ...(other && { otherToken: other }),
    outcome,
  };
}

/** The cases in `value`, as conformance.json holds them, or the first bad one. */
export function readConformanceCases(
  value: unknown,
): ConformanceCase[] | InputProblem {
  if (!Array.isArray(value)) {
    const holds =
      value === null
        ? "null"
        : typeof value === "object"
          ? "an object"
          : `a ${typeof value}`;
    return problem(
      `conformance.json must be a list of cases, but it holds ${holds}.`,
    );
  }
  const read: ConformanceCase[] = [];
  for (const [index, row] of value.entries()) {
    const found = readCase(row, index);
    if (isProblem(found)) return found;
    read.push(found);
  }
  return read;
}

/**
 * The cases every adapter must pass, the same ones the guard passes.
 * conformance.json ships with the guard, so a bad case is a fault in robkit.
 */
export const conformanceCases = orThrow(readConformanceCases(cases));
