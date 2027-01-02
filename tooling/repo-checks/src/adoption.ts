import { isRecord, isProblem, problem, type InputProblem } from "@robkit/input";

type Grade = "pass" | "fail" | "blocked";
type Checks = Record<string, readonly [expected: string, contrary: string]>;

function exact(
  value: unknown,
  keys: string[],
): value is Record<string, unknown> {
  return (
    isRecord(value) &&
    Object.keys(value).length === keys.length &&
    keys.every((key) => Object.hasOwn(value, key))
  );
}

function combine(grades: Grade[]): Grade {
  return grades.includes("fail")
    ? "fail"
    : grades.includes("blocked")
      ? "blocked"
      : "pass";
}

function grade(
  name: string,
  value: unknown,
  checks: Checks,
): Grade | InputProblem {
  const wrong = problem(`Check ${name} evidence.`);
  if (!exact(value, Object.keys(checks))) return wrong;
  const grades: Grade[] = [];
  for (const [key, [expected, contrary]] of Object.entries(checks)) {
    const observed = value[key];
    if (observed === expected) grades.push("pass");
    else if (observed === contrary) grades.push("fail");
    else if (
      observed === "environment" ||
      observed === "timeout" ||
      observed === "prerequisite"
    )
      grades.push("blocked");
    else return wrong;
  }
  return combine(grades);
}

interface Task {
  integration: Checks;
  usability: Checks;
  takeover?: Checks;
}
const friends = ["404", "accessible"] as const;
const tasks: Record<string, Task> = {
  library: {
    integration: { guest: friends, restart: ["one-book", "wrong-count"] },
    usability: { owner: ["book-visible", "book-missing"] },
  },
  shopping: {
    integration: {
      friends,
      restart: ["both-see-only-milk-checked", "different-list"],
    },
    usability: {
      phone: ["one-tick", "wrong-count"],
      add: ["both-added", "missing-item"],
    },
  },
  blog: {
    integration: {
      write: ["unchanged", "changed"],
      restart: ["edited", "edit-missing"],
    },
    usability: { public: ["readable", "unreadable"] },
  },
  api: {
    integration: { friends, storage: ["none", "app-storage"] },
    usability: { scale: ["300g", "wrong-result"] },
  },
  branding: {
    integration: {
      launcher: ["branded", "incomplete"],
      signin: ["branded", "incomplete"],
    },
    usability: { phone: ["fits", "clipped"] },
  },
  handoff: {
    integration: { friends, restart: ["both-unchecked", "still-checked"] },
    usability: { undo: ["unchecked", "unchanged"] },
    takeover: {
      session: ["fresh", "prior-context"],
      test: ["green", "no-proof"],
    },
  },
};

function version(value: unknown) {
  return typeof value === "string" && /^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(value);
}

function environment(value: unknown): value is Record<string, unknown> {
  return (
    exact(value, ["os", "node", "pnpm", "docker"]) &&
    (value.os === "linux" || value.os === "macos" || value.os === "windows") &&
    version(value.node) &&
    version(value.pnpm) &&
    (value.docker === null || version(value.docker))
  );
}

export function readAdoption(value: unknown) {
  if (
    !isRecord(value) ||
    value.version !== 1 ||
    typeof value.task !== "string" ||
    !Object.hasOwn(tasks, value.task)
  )
    return problem("Supply a version 1 result with a known task.");
  const task = tasks[value.task];
  if (!task) return problem("Unknown task.");
  const keys = [
    "version",
    "task",
    "revision",
    "environment",
    "elapsedSeconds",
    "interventions",
    "integration",
    "usability",
  ];
  if (task.takeover) keys.push("takeover");
  if (
    !exact(value, keys) ||
    typeof value.revision !== "string" ||
    !/^[a-f0-9]{40}$/.test(value.revision) ||
    !environment(value.environment) ||
    typeof value.elapsedSeconds !== "number" ||
    !Number.isSafeInteger(value.elapsedSeconds) ||
    value.elapsedSeconds < 0 ||
    !Array.isArray(value.interventions) ||
    !value.interventions.every(
      (i) =>
        i === "setup" || i === "clarification" || i === "hint" || i === "edit",
    )
  )
    return problem("Check result fields and run metadata.");
  const integration = grade("integration", value.integration, task.integration);
  if (isProblem(integration)) return integration;
  const usability = grade("usability", value.usability, task.usability);
  if (isProblem(usability)) return usability;
  const takeover = task.takeover
    ? grade("takeover", value.takeover, task.takeover)
    : "na";
  if (isProblem(takeover)) return takeover;
  if (
    value.environment.docker === null &&
    ![value.integration, value.usability, value.takeover].some(
      (section) =>
        isRecord(section) && Object.values(section).includes("environment"),
    )
  )
    return problem(
      "Mark a check blocked by the unavailable Docker engine as environment.",
    );
  // Every task's integration and usability checks need a running install.
  // Takeover doesn't: a maintainer's regression test can run without Postgres.
  if (
    value.environment.docker === null &&
    (integration === "pass" || usability === "pass")
  )
    return problem(
      "Without a Docker engine, integration and usability cannot pass. Mark each unobserved check as environment.",
    );
  const grades = [integration, usability];
  if (takeover !== "na") grades.push(takeover);
  return { outcome: combine(grades), integration, usability, takeover };
}
