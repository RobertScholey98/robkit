// Readers for what Coolify's API answers robkit deploy, each from the parsed
// JSON to the fields the deploy uses. See docs/conventions/input.md.
import { type InputProblem, isRecord, problem } from "@robkit/input";
import { whatToCheck } from "./coolify-api.ts";
import { type DeployRecord, readRecord } from "./coolify-record.ts";

/** A project, server or GitHub App, as Coolify lists them. */
export interface NamedResource {
  uuid: string;
  name: string;
}

/** An environment of a project. */
export interface CoolifyEnvironment {
  /** What each of its applications names as its `environment_id`. */
  id: string;
  name: string;
}

/** An application Coolify already has. */
export interface CoolifyApplication {
  uuid: string;
  /** Unset for one Coolify holds without a name. */
  name?: string;
  /** The repository it builds from, unset for one built from an image. */
  repository?: string;
  /** Its environment's id, unset when Coolify didn't say. */
  environment?: string;
  /** What its description records of robkit's last finished deploy. */
  record: DeployRecord;
}

/** A deployment, while Coolify runs it and after. */
export interface CoolifyDeployment {
  /** Such as `in_progress` or `finished`. */
  status: string;
  /** The commit it built, once Coolify knows. */
  commit?: string;
}

function textIn(
  value: Record<string, unknown>,
  key: string,
): string | undefined {
  const found = value[key];
  return typeof found === "string" ? found : undefined;
}

/** An id as text: Coolify's JSON may give one as a number or a string. */
function idIn(value: Record<string, unknown>, key: string): string | undefined {
  const found = value[key];
  return typeof found === "string" || typeof found === "number"
    ? String(found)
    : undefined;
}

/** Each record in a list Coolify answered with, or a problem naming `what`. */
function readList<T>(
  json: unknown,
  what: string,
  read: (item: Record<string, unknown>) => T | undefined,
  lacks: string,
): T[] | InputProblem {
  if (!Array.isArray(json)) {
    return problem(`Coolify's ${what} aren't a list. ${whatToCheck.page}`);
  }
  const items: T[] = [];
  for (const [index, item] of json.entries()) {
    const found = isRecord(item) ? read(item) : undefined;
    if (found === undefined) {
      return problem(
        `Entry ${String(index + 1)} of Coolify's ${what} has ${lacks}. ${whatToCheck.page}`,
      );
    }
    items.push(found);
  }
  return items;
}

/**
 * Coolify's projects, servers or GitHub Apps: `what` names which, as its
 * path does, for a problem to name.
 */
export function readNamedResources(
  json: unknown,
  what: string,
): NamedResource[] | InputProblem {
  return readList(
    json,
    what,
    (item) => {
      const uuid = textIn(item, "uuid");
      const name = textIn(item, "name");
      return uuid === undefined || name === undefined
        ? undefined
        : { uuid, name };
    },
    "no uuid or no name",
  );
}

/** A project's environments. */
export function readEnvironments(
  json: unknown,
): CoolifyEnvironment[] | InputProblem {
  return readList(
    json,
    "environments",
    (item) => {
      const id = idIn(item, "id");
      const name = textIn(item, "name");
      return id === undefined || name === undefined ? undefined : { id, name };
    },
    "no id or no name",
  );
}

/**
 * The names of an environment's shared variables. It reads no value: a
 * token that may read them gets them too, and none is kept.
 */
export function readVariableNames(json: unknown): string[] | InputProblem {
  return readList(
    json,
    "shared variables",
    (item) => textIn(item, "key"),
    "no key",
  );
}

/** Coolify's applications, any kind, so robkit can find its own among them. */
export function readApplications(
  json: unknown,
): CoolifyApplication[] | InputProblem {
  return readList(
    json,
    "applications",
    (item) => {
      const uuid = textIn(item, "uuid");
      const name = textIn(item, "name");
      const repository = textIn(item, "git_repository");
      const environment = idIn(item, "environment_id");
      return uuid === undefined
        ? undefined
        : {
            uuid,
            ...(name !== undefined && { name }),
            ...(repository !== undefined && { repository }),
            ...(environment !== undefined && { environment }),
            record: readRecord(item.description),
          };
    },
    "no uuid",
  );
}

/** The uuid of the application Coolify just made. */
export function readCreatedUuid(json: unknown): string | InputProblem {
  const uuid = isRecord(json) ? textIn(json, "uuid") : undefined;
  return uuid ?? problem(`Coolify returned no uuid. ${whatToCheck.coolify}`);
}

/**
 * The uuid of the deployment Coolify queued. Coolify answers 200 even when
 * it queued nothing, so the problem then says what it said instead.
 */
export function readQueuedDeployment(json: unknown): string | InputProblem {
  const deployments = isRecord(json) ? json.deployments : undefined;
  const first: unknown = Array.isArray(deployments)
    ? deployments[0]
    : undefined;
  const queued = isRecord(first) ? first : {};
  const uuid = textIn(queued, "deployment_uuid");
  if (uuid !== undefined) return uuid;
  const said = textIn(queued, "message") ?? JSON.stringify(json);
  return problem(`Coolify queued nothing: ${said}. ${whatToCheck.coolify}`);
}

/** A deployment's status, and the commit it built once Coolify knows. */
export function readDeployment(
  json: unknown,
): CoolifyDeployment | InputProblem {
  const status = isRecord(json) ? textIn(json, "status") : undefined;
  if (!isRecord(json) || status === undefined) {
    return problem(
      `Coolify's answer has no status for the deployment. ${whatToCheck.coolify}`,
    );
  }
  const commit = textIn(json, "commit");
  return { status, ...(commit !== undefined && { commit }) };
}
