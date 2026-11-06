import { problem } from "@robkit/input";
import { describe, expect, it } from "vitest";
import {
  readApplications,
  readCreatedUuid,
  readDeploymentStatus,
  readNamedResources,
  readQueuedDeployment,
} from "./coolify-answers.ts";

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

describe("readApplications", () => {
  it("reads each application's uuid, name and repository", () => {
    expect(
      readApplications([
        {
          uuid: "app1",
          name: "robkit-core",
          git_repository: "owner/robkit",
          build_pack: "dockerfile",
        },
      ]),
    ).toEqual([
      { uuid: "app1", name: "robkit-core", repository: "owner/robkit" },
    ]);
  });

  it("reads an application with no name or repository, such as one built from an image", () => {
    expect(
      readApplications([{ uuid: "img", name: null, git_repository: null }]),
    ).toEqual([{ uuid: "img" }]);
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

describe("readDeploymentStatus", () => {
  it("reads the deployment's status", () => {
    expect(readDeploymentStatus({ status: "in_progress", logs: "" })).toBe(
      "in_progress",
    );
  });

  it("refuses an answer without one", () => {
    expect(readDeploymentStatus({ message: "Not found." })).toEqual(
      problem(`Coolify's answer has no status for the deployment. ${checkLog}`),
    );
  });
});
