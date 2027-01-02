import { problem } from "@robkit/input";
import { describe, expect, it } from "vitest";
import {
  readApplications,
  readCreatedUuid,
  readDeployment,
  readEnvironments,
  readNamedResources,
  readQueuedDeployment,
  readVariableNames,
} from "./coolify-answers.ts";
import { recordOf } from "./coolify-record.ts";

const checkAddress = "Check that COOLIFY_URL is Coolify's own address.";
const checkLog = "Check Coolify's own log.";

describe("readNamedResources", () => {
  it("reads each resource's uuid and name", () => {
    expect(
      readNamedResources(
        [
          { uuid: "srv", name: "localhost", ip: "host.docker.internal" },
          { uuid: "srv2", name: "edge" },
        ],
        "servers",
      ),
    ).toEqual([
      { uuid: "srv", name: "localhost" },
      { uuid: "srv2", name: "edge" },
    ]);
  });

  it("refuses an answer that isn't a list", () => {
    expect(readNamedResources({ message: "Hello" }, "servers")).toEqual(
      problem(`Coolify's servers aren't a list. ${checkAddress}`),
    );
    expect(readNamedResources(null, "projects")).toEqual(
      problem(`Coolify's projects aren't a list. ${checkAddress}`),
    );
  });

  it("refuses an entry without a uuid or a name, naming which one", () => {
    expect(
      readNamedResources(
        [{ uuid: "a", name: "one" }, { name: "two" }],
        "projects",
      ),
    ).toEqual(
      problem(
        `Entry 2 of Coolify's projects has no uuid or no name. ${checkAddress}`,
      ),
    );
    expect(readNamedResources([{ uuid: "a" }], "github-apps")).toEqual(
      problem(
        `Entry 1 of Coolify's github-apps has no uuid or no name. ${checkAddress}`,
      ),
    );
    expect(readNamedResources(["a"], "servers")).toEqual(
      problem(
        `Entry 1 of Coolify's servers has no uuid or no name. ${checkAddress}`,
      ),
    );
  });
});

describe("readEnvironments", () => {
  it("reads each environment's id as text, whether a number or a string, and its name", () => {
    expect(
      readEnvironments([
        { id: 7, name: "production", project_id: 1 },
        { id: "8", name: "staging" },
      ]),
    ).toEqual([
      { id: "7", name: "production" },
      { id: "8", name: "staging" },
    ]);
  });

  it("refuses an answer that isn't a list, or an environment without an id or a name", () => {
    expect(readEnvironments({ message: "Not found." })).toEqual(
      problem(`Coolify's environments aren't a list. ${checkAddress}`),
    );
    expect(readEnvironments([{ id: null, name: "production" }])).toEqual(
      problem(
        `Entry 1 of Coolify's environments has no id or no name. ${checkAddress}`,
      ),
    );
  });
});

describe("readVariableNames", () => {
  it("reads each shared variable's name and no value", () => {
    expect(
      readVariableNames([
        { key: "ROBKIT_DB_SECRET", value: "secret-1" },
        { key: "CORE_DATABASE_URL" },
      ]),
    ).toEqual(["ROBKIT_DB_SECRET", "CORE_DATABASE_URL"]);
  });

  it("refuses an answer that isn't a list, or a variable without a key", () => {
    expect(readVariableNames(null)).toEqual(
      problem(`Coolify's shared variables aren't a list. ${checkAddress}`),
    );
    expect(readVariableNames([{ value: "secret-1" }])).toEqual(
      problem(
        `Entry 1 of Coolify's shared variables has no key. ${checkAddress}`,
      ),
    );
  });
});

describe("readApplications", () => {
  it("reads each application's uuid, name, repository, environment and record", () => {
    expect(
      readApplications([
        {
          uuid: "app1",
          name: "robkit-core",
          git_repository: "owner/robkit",
          environment_id: 7,
          description: recordOf("a".repeat(40), "b".repeat(64)),
          build_pack: "dockerfile",
        },
      ]),
    ).toEqual([
      {
        uuid: "app1",
        name: "robkit-core",
        repository: "owner/robkit",
        environment: "7",
        record: {
          outcome: "recorded",
          commit: "a".repeat(40),
          variables: "b".repeat(64),
        },
      },
    ]);
  });

  it("reads an application with no name, repository or environment, such as one built from an image", () => {
    expect(
      readApplications([
        { uuid: "img", name: null, git_repository: null, environment_id: null },
      ]),
    ).toEqual([{ uuid: "img", record: { outcome: "none" } }]);
  });

  it("says a description robkit didn't write can't be read as a record", () => {
    expect(
      readApplications([{ uuid: "app1", description: "The owner's notes" }]),
    ).toEqual([{ uuid: "app1", record: { outcome: "unreadable" } }]);
  });

  it("refuses an answer that isn't a list, or an application without a uuid", () => {
    expect(readApplications("<html>")).toEqual(
      problem(`Coolify's applications aren't a list. ${checkAddress}`),
    );
    expect(readApplications([{ name: "robkit-core" }])).toEqual(
      problem(`Entry 1 of Coolify's applications has no uuid. ${checkAddress}`),
    );
  });
});

describe("readCreatedUuid", () => {
  it("reads the new application's uuid", () => {
    expect(readCreatedUuid({ uuid: "app3", domains: "x" })).toBe("app3");
  });

  it("refuses an answer without one", () => {
    expect(readCreatedUuid({})).toEqual(
      problem(`Coolify returned no uuid. ${checkLog}`),
    );
    expect(readCreatedUuid([])).toEqual(
      problem(`Coolify returned no uuid. ${checkLog}`),
    );
  });
});

describe("readQueuedDeployment", () => {
  it("reads the queued deployment's uuid", () => {
    expect(
      readQueuedDeployment({
        deployments: [
          { message: "queued", resource_uuid: "app1", deployment_uuid: "dep1" },
        ],
      }),
    ).toBe("dep1");
  });

  it("says what Coolify said when it queued nothing", () => {
    expect(
      readQueuedDeployment({
        deployments: [{ message: "nothing to deploy" }],
      }),
    ).toEqual(
      problem(`Coolify queued nothing: nothing to deploy. ${checkLog}`),
    );
  });

  it("quotes the answer when Coolify said nothing either", () => {
    expect(readQueuedDeployment({ deployments: [] })).toEqual(
      problem(`Coolify queued nothing: {"deployments":[]}. ${checkLog}`),
    );
    expect(readQueuedDeployment(null)).toEqual(
      problem(`Coolify queued nothing: null. ${checkLog}`),
    );
  });
});

describe("readDeployment", () => {
  it("reads the deployment's status", () => {
    expect(readDeployment({ status: "in_progress", logs: "" })).toEqual({
      status: "in_progress",
    });
  });

  it("reads the commit it built, once Coolify knows", () => {
    expect(
      readDeployment({ status: "finished", commit: "a".repeat(40) }),
    ).toEqual({ status: "finished", commit: "a".repeat(40) });
  });

  it("refuses an answer without a status", () => {
    expect(readDeployment({ message: "Not found." })).toEqual(
      problem(`Coolify's answer has no status for the deployment. ${checkLog}`),
    );
    expect(readDeployment(null)).toEqual(
      problem(`Coolify's answer has no status for the deployment. ${checkLog}`),
    );
  });
});
