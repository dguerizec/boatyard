"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");
const {
  aliasTwiccProjectProcessStatuses,
  archiveTwiccSession,
  archiveTwiccSessionFromRpc,
  buildTwiccProjectUrl,
  buildTwiccSessionUrl,
  createTwiccSession,
  createTwiccSessionFromRpc,
  createTwiccProject,
  createTwiccProjectCache,
  findTwiccProjectForPath,
  findTwiccProjectMatchForPath,
  getTwiccProjectProcessStatuses,
  getTwiccSessionFlow,
  loadGitSessionCreationOptions,
  loadTwiccProcessesFromRpc,
  loadTwiccProcesses,
  loadTwiccProjectProcessStatuses,
  loadTwiccProjectsFromRpc,
  loadTwiccProjects,
  loadTwiccSessionFromRpc,
  loadTwiccSession,
  loadTwiccSessionsFromRpc,
  loadTwiccSessions,
  loadTwiccSessionFlow,
  reorderTwiccSessionFlow,
  resolveTwiccSessionNavigationTarget,
  updateTwiccSessionFlowLaneFromRpc,
  updateTwiccSessionFlowLane,
  updateTwiccSessionFlowPositionFromRpc,
  updateTwiccSessionFlowPosition,
  updateTwiccSessionTitleFromRpc,
  updateTwiccSessionTitle
} = require(`${process.cwd()}/build/plugins/twicc/service`);

type ExecCall = {
  args: string[];
  command: string;
};

function createRpcFetch(assertCall: (url: string, init: Record<string, unknown>) => unknown) {
  return async (url: string, init: Record<string, unknown>) => ({
    ok: true,
    status: 200,
    async json() {
      return assertCall(url, init);
    }
  });
}

test("findTwiccProjectForPath matches exact directories first", () => {
  const projects = [
    {
      id: "parent",
      directory: "/workspace/project",
      git_root: "/workspace/project"
    },
    {
      id: "worktree",
      directory: "/workspace/project/worktrees/feature",
      git_root: "/workspace/project/worktrees/feature"
    }
  ];

  assert.equal(findTwiccProjectForPath(projects, "/workspace/project")?.id, "parent");
  assert.equal(findTwiccProjectForPath(projects, "/workspace/project/worktrees/feature")?.id, "worktree");
});

test("findTwiccProjectForPath falls back to the deepest parent path", () => {
  const projects = [
    {
      id: "parent",
      directory: "/workspace/project",
      git_root: "/workspace/project"
    },
    {
      id: "nested",
      directory: "/workspace/project/packages/app",
      git_root: "/workspace/project/packages/app"
    }
  ];

  assert.equal(findTwiccProjectForPath(projects, "/workspace/project/packages/app/src")?.id, "nested");
});

test("findTwiccProjectMatchForPath reports exact and parent matches", () => {
  const projects = [
    {
      id: "parent",
      directory: "/workspace/project",
      git_root: null
    },
    {
      id: "nested",
      directory: "/workspace/project/packages/app",
      git_root: "/workspace/project/packages/app"
    }
  ];

  assert.deepEqual(
    findTwiccProjectMatchForPath(projects, "/workspace/project/packages/app"),
    {
      project: projects[1],
      matchType: "exact"
    }
  );
  assert.deepEqual(
    findTwiccProjectMatchForPath(projects, "/workspace/project/packages/app/src"),
    {
      project: projects[1],
      matchType: "parent"
    }
  );
});

test("buildTwiccProjectUrl points to the project route", () => {
  assert.equal(
    buildTwiccProjectUrl("project-id", "http://localhost:3500/base"),
    "http://localhost:3500/project/project-id"
  );
});

test("loadTwiccProjects returns JSON projects from the CLI", async () => {
  const projects = await loadTwiccProjects({
    execFileAsync: async (command: string, args: string[]) => {
      assert.equal(command, "twicc");
      assert.deepEqual(args, ["projects", "--limit", "1000", "--include-archived"]);
      return {
        stdout: JSON.stringify([{ id: "project", directory: "/workspace/project" }])
      };
    }
  });

  assert.deepEqual(projects, [{ id: "project", directory: "/workspace/project" }]);
});

test("loadTwiccProjectsFromRpc returns JSON projects from configured Twicc URL", async () => {
  const projects = await loadTwiccProjectsFromRpc({
    globalConfig: {
      twiccBaseUrl: "https://twicc.example/base/",
      twiccApiToken: "secret-token"
    },
    fetch: createRpcFetch((url, init) => {
      assert.equal(url, "https://twicc.example/base/rpc/projects");
      assert.equal(init.method, "POST");
      assert.deepEqual(init.headers, {
        "Content-Type": "application/json",
        Authorization: "Bearer secret-token"
      });
      assert.deepEqual(JSON.parse(String(init.body)), {
        limit: 1000,
        include_archived: true
      });
      return {
        exit_code: 0,
        result: [{ id: "remote-project", directory: "/workspace/project" }],
        error: null
      };
    })
  });

  assert.deepEqual(projects, [{ id: "remote-project", directory: "/workspace/project" }]);
});

test("createTwiccProjectCache reuses projects until the TTL expires", async () => {
  let currentTime = 1000;
  const calls: number[] = [];
  const cache = createTwiccProjectCache({
    ttlMs: 600000,
    now: () => currentTime,
    loadProjects: async () => {
      calls.push(currentTime);
      return [{ id: `project-${calls.length}` }];
    }
  });

  assert.deepEqual(await cache.get(), [{ id: "project-1" }]);
  assert.deepEqual(await cache.get(), [{ id: "project-1" }]);
  currentTime += 599999;
  assert.deepEqual(await cache.get(), [{ id: "project-1" }]);
  currentTime += 1;
  assert.deepEqual(await cache.get(), [{ id: "project-2" }]);
  assert.deepEqual(calls, [1000, 601000]);
});

test("createTwiccProjectCache refreshes when processes reference unknown projects", async () => {
  let calls = 0;
  const cache = createTwiccProjectCache({
    loadProjects: async () => {
      calls += 1;
      return calls === 1
        ? [{ id: "known" }]
        : [{ id: "known" }, { id: "new-project" }];
    }
  });

  assert.deepEqual(await cache.get({}, { projectIds: ["known"] }), [{ id: "known" }]);
  assert.deepEqual(
    await cache.get({}, { projectIds: ["new-project"] }),
    [{ id: "known" }, { id: "new-project" }]
  );
  assert.equal(calls, 2);
});

test("createTwiccProjectCache supports explicit invalidation", async () => {
  let version = 0;
  const cache = createTwiccProjectCache({
    loadProjects: async () => [{ id: `project-${++version}` }]
  });

  assert.deepEqual(await cache.get(), [{ id: "project-1" }]);
  assert.deepEqual(await cache.get(), [{ id: "project-1" }]);
  cache.invalidate();
  assert.deepEqual(await cache.get(), [{ id: "project-2" }]);
});

test("loadTwiccProcesses returns JSON processes from the CLI", async () => {
  const processes = await loadTwiccProcesses({
    execFileAsync: async (command: string, args: string[]) => {
      assert.equal(command, "twicc");
      if (args[0] === "sessions") {
        throw Object.assign(new Error("No such option: --active"), { code: 2 });
      }
      assert.deepEqual(args, ["processes", "--limit", "1000", "--include-hidden"]);
      return {
        stdout: JSON.stringify([{ project_id: "project", state: "assistant_turn" }])
      };
    }
  });

  assert.deepEqual(processes, [{ project_id: "project", state: "assistant_turn" }]);
});

test("loadTwiccProcessesFromRpc returns JSON processes from configured Twicc URL", async () => {
  const processes = await loadTwiccProcessesFromRpc({
    globalConfig: {
      twiccBaseUrl: "https://twicc.example",
      twiccApiToken: "secret-token"
    },
    fetch: createRpcFetch((url, init) => {
      if (url.endsWith("/sessions")) {
        return { exit_code: 2, error: "No such option: --active" };
      }
      assert.equal(url, "https://twicc.example/rpc/processes");
      assert.deepEqual(JSON.parse(String(init.body)), {
        limit: 1000,
        include_hidden: true
      });
      return {
        exit_code: 0,
        result: [{ project_id: "project", state: "assistant_turn" }],
        error: null
      };
    })
  });

  assert.deepEqual(processes, [{ project_id: "project", state: "assistant_turn" }]);
});

test("loadTwiccSessions returns project sessions from the CLI", async () => {
  const sessions = await loadTwiccSessions("/workspace/project", {
    execFileAsync: async (command: string, args: string[]) => {
      assert.equal(command, "twicc");
      assert.deepEqual(args, [
        "sessions",
        "--project",
        "/workspace/project",
        "--limit",
        "1000",
        "--full"
      ]);
      return {
        stdout: JSON.stringify([{ id: "session-1", title: "Implement feature" }])
      };
    }
  });

  assert.deepEqual(sessions, [{ id: "session-1", title: "Implement feature" }]);
});

test("loadTwiccSessionsFromRpc returns project sessions from configured Twicc URL", async () => {
  const sessions = await loadTwiccSessionsFromRpc("/workspace/project", {
    globalConfig: {
      twiccBaseUrl: "https://twicc.example",
      twiccApiToken: "secret-token"
    },
    fetch: createRpcFetch((url, init) => {
      assert.equal(url, "https://twicc.example/rpc/sessions");
      assert.deepEqual(JSON.parse(String(init.body)), {
        project: "/workspace/project",
        limit: 1000,
        full: true
      });
      return {
        exit_code: 0,
        result: [{ id: "session-1", title: "Implement feature" }],
        error: null
      };
    })
  });

  assert.deepEqual(sessions, [{ id: "session-1", title: "Implement feature" }]);
});

test("loadTwiccSession returns one session from the CLI", async () => {
  const session = await loadTwiccSession("session-1", {
    execFileAsync: async (command: string, args: string[]) => {
      assert.equal(command, "twicc");
      assert.deepEqual(args, ["session", "session-1"]);
      return {
        stdout: JSON.stringify({
          id: "session-1",
          project_id: "twicc-project",
          title: "Implement feature"
        })
      };
    }
  });

  assert.deepEqual(session, {
    id: "session-1",
    project_id: "twicc-project",
    title: "Implement feature"
  });
});

test("loadTwiccSessionFromRpc resolves a session through configured Twicc", async () => {
  const session = await loadTwiccSessionFromRpc("session-1", {
    globalConfig: {
      twiccBaseUrl: "https://twicc.example",
      twiccApiToken: "secret-token"
    },
    fetch: createRpcFetch((url, init) => {
      assert.equal(url, "https://twicc.example/rpc/session");
      assert.deepEqual(JSON.parse(String(init.body)), {
        session_id: "session-1"
      });
      return {
        exit_code: 0,
        result: {
          id: "session-1",
          project_id: "twicc-project"
        },
        error: null
      };
    })
  });

  assert.deepEqual(session, {
    id: "session-1",
    project_id: "twicc-project"
  });
});

test("createTwiccSession creates a session in a new worktree through the CLI", async () => {
  const result = await createTwiccSession({
    project: "/workspace/project",
    prompt: "Implement the worktree feature",
    sessionFlowLane: "in_progress",
    title: "Worktree feature",
    worktreeBranch: "feature/worktree",
    worktreePath: "/workspace/project/worktrees/feature-worktree",
    worktreeStartFrom: "main"
  }, {
    execFileAsync: async (command: string, args: string[]) => {
      assert.equal(command, "twicc");
      assert.deepEqual(args, [
        "create-session",
        "--title",
        "Worktree feature",
        "--project",
        "/workspace/project",
        "--annotation",
        "boatyard.sessionFlowLane=in_progress",
        "--worktree-branch",
        "feature/worktree",
        "--worktree-path",
        "/workspace/project/worktrees/feature-worktree",
        "--worktree-start-from",
        "main",
        "--",
        "Implement the worktree feature"
      ]);
      return {
        stdout: JSON.stringify({
          status: "created",
          session_id: "session-1",
          project_id: "worktree-project",
          provider: "codex"
        })
      };
    }
  });

  assert.deepEqual(result, {
    projectId: "worktree-project",
    provider: "codex",
    sessionId: "session-1",
    status: "created",
    title: "Worktree feature"
  });
});

test("createTwiccSession materializes pasted images for the local CLI and removes them afterward", async () => {
  const imageBytes = [Buffer.from("first clipboard image"), Buffer.from("second clipboard image")];
  const dataUrls = [
    `data:image/png;base64,${imageBytes[0].toString("base64")}`,
    `data:image/jpeg;base64,${imageBytes[1].toString("base64")}`
  ];
  let attachmentPaths: string[] = [];

  await createTwiccSession({
    attachments: dataUrls,
    project: "/workspace/project",
    prompt: "Inspect this screenshot"
  }, {
    execFileAsync: async (command: string, args: string[]) => {
      assert.equal(command, "twicc");
      attachmentPaths = args.flatMap((argument, index) => argument === "--attach" ? [args[index + 1]] : []);
      assert.equal(attachmentPaths.length, 2);
      assert.match(attachmentPaths[0], /pasted-image-1\.png$/);
      assert.match(attachmentPaths[1], /pasted-image-2\.jpg$/);
      assert.deepEqual(fs.readFileSync(attachmentPaths[0]), imageBytes[0]);
      assert.deepEqual(fs.readFileSync(attachmentPaths[1]), imageBytes[1]);
      assert.deepEqual(args.slice(-2), ["--", "Inspect this screenshot"]);
      return {
        stdout: JSON.stringify({
          status: "created",
          session_id: "session-with-image",
          project_id: "project-1",
          provider: "codex"
        })
      };
    }
  });

  assert.equal(attachmentPaths.length, 2);
  assert.deepEqual(attachmentPaths.map((attachmentPath) => fs.existsSync(attachmentPath)), [false, false]);
});

test("createTwiccSessionFromRpc forwards pasted images when adopting another worktree", async () => {
  const dataUrl = `data:image/webp;base64,${Buffer.from("clipboard image").toString("base64")}`;

  await createTwiccSessionFromRpc({
    attachments: [dataUrl],
    project: "/workspace/project",
    prompt: "Inspect this screenshot",
    worktreePath: "/workspace/project/worktrees/existing"
  }, {
    globalConfig: {
      twiccBaseUrl: "https://twicc.example"
    },
    fetch: createRpcFetch((url, init) => {
      assert.equal(url, "https://twicc.example/rpc/create-session");
      assert.deepEqual(JSON.parse(String(init.body)), {
        project: "/workspace/project",
        prompt: "Inspect this screenshot",
        title: "Inspect this screenshot",
        attach: [dataUrl],
        worktree_path: "/workspace/project/worktrees/existing"
      });
      return {
        exit_code: 0,
        result: {
          status: "created",
          session_id: "session-with-image",
          project_id: "project-1",
          provider: "codex"
        },
        error: null
      };
    })
  });
});

test("createTwiccSession rejects non-image attachment payloads before invoking TwiCC", async () => {
  let invoked = false;
  await assert.rejects(
    createTwiccSession({
      attachments: ["data:text/plain;base64,SGVsbG8="],
      project: "/workspace/project",
      prompt: "Inspect this file"
    }, {
      execFileAsync: async () => {
        invoked = true;
        return { stdout: "" };
      }
    }),
    /must be a pasted PNG, JPEG, GIF, or WebP image/
  );
  assert.equal(invoked, false);
});

test("createTwiccSession derives an optional title from the first message", async () => {
  const result = await createTwiccSession({
    project: "/workspace/project",
    prompt: "Implement session creation without requiring a custom title from the user",
    title: ""
  }, {
    execFileAsync: async (command: string, args: string[]) => {
      assert.equal(command, "twicc");
      assert.deepEqual(args, [
        "create-session",
        "--title",
        "Implement session creation without requiring a custom",
        "--project",
        "/workspace/project",
        "--",
        "Implement session creation without requiring a custom title from the user"
      ]);
      return {
        stdout: JSON.stringify({
          status: "created",
          session_id: "session-1",
          project_id: "project-1",
          provider: "codex"
        })
      };
    }
  });

  assert.equal(result.title, "Implement session creation without requiring a custom");
});

test("createTwiccSessionFromRpc adopts an existing worktree", async () => {
  const result = await createTwiccSessionFromRpc({
    project: "/workspace/project",
    prompt: "Continue the existing worktree",
    sessionFlowLane: "in_progress",
    title: "Existing worktree",
    worktreePath: "/workspace/project/worktrees/existing"
  }, {
    globalConfig: {
      twiccBaseUrl: "https://twicc.example",
      twiccApiToken: "secret-token"
    },
    fetch: createRpcFetch((url, init) => {
      assert.equal(url, "https://twicc.example/rpc/create-session");
      assert.deepEqual(JSON.parse(String(init.body)), {
        project: "/workspace/project",
        prompt: "Continue the existing worktree",
        annotation: ["boatyard.sessionFlowLane=in_progress"],
        title: "Existing worktree",
        worktree_path: "/workspace/project/worktrees/existing"
      });
      return {
        exit_code: 0,
        result: {
          status: "created",
          session_id: "session-existing",
          project_id: "existing-project",
          provider: "claude_code"
        },
        error: null
      };
    })
  });

  assert.deepEqual(result, {
    projectId: "existing-project",
    provider: "claude_code",
    sessionId: "session-existing",
    status: "created",
    title: "Existing worktree"
  });
});

test("loadGitSessionCreationOptions lists branches and other worktrees from a nested project path", async () => {
  const result = await loadGitSessionCreationOptions("/workspace/project/packages/app", {
    execFileAsync: async (command: string, args: string[]) => {
      assert.equal(command, "git");
      if (args[0] === "rev-parse") {
        return { stdout: "/workspace/project\n" };
      }
      if (args[0] === "branch") {
        return { stdout: "feature/existing\nmain\nfeature/new\n" };
      }
      assert.deepEqual(args, ["worktree", "list", "--porcelain"]);
      return {
        stdout: [
          "worktree /workspace/project",
          "HEAD abc",
          "branch refs/heads/main",
          "",
          "worktree /workspace/project/worktrees/feature-existing",
          "HEAD def",
          "branch refs/heads/feature/existing",
          "",
          "worktree /workspace/project/worktrees/stale",
          "HEAD 123",
          "detached",
          "prunable gitdir file points to non-existent location",
          ""
        ].join("\n")
      };
    }
  });

  assert.deepEqual(result, {
    branches: [
      { checkedOut: true, name: "main" },
      { checkedOut: true, name: "feature/existing" },
      { checkedOut: false, name: "feature/new" }
    ],
    defaultWorktreeBase: "/workspace/project/worktrees",
    gitRoot: "/workspace/project",
    worktrees: [
      {
        branch: "feature/existing",
        detached: false,
        path: "/workspace/project/worktrees/feature-existing",
        usable: true
      },
      {
        branch: "",
        detached: true,
        path: "/workspace/project/worktrees/stale",
        usable: false
      }
    ]
  });
});

test("getTwiccSessionFlow classifies every visible unarchived project session", () => {
  const sessions = getTwiccSessionFlow([
    {
      id: "active",
      title: "Active task",
      last_new_content_at: "2026-07-20T12:00:00Z"
    },
    {
      id: "pinned",
      title: "Planned task",
      pinned: "project",
      last_new_content_at: "2026-07-21T12:00:00Z"
    },
    {
      id: "recent",
      title: "Recently finished task",
      provider: "codex",
      git_branch: "feature/session-flow",
      context_usage: 42000,
      total_cost: 1.25,
      user_message_count: 7,
      last_new_content_at: "2026-08-01T11:00:00Z"
    },
    {
      id: "annotated",
      title: "Observed task",
      annotations: {
        boatyard: {
          sessionFlowLane: "done"
        }
      },
      last_new_content_at: "2026-07-01T12:00:00Z"
    },
    {
      id: "old",
      title: "Older finished task",
      last_new_content_at: "2026-07-01T12:00:00Z"
    },
    {
      id: "archived",
      title: "Archived task",
      archived: true,
      last_new_content_at: "2026-08-01T11:30:00Z"
    }
  ], [
    {
      session_id: "active",
      last_state_change_at: "2026-07-20T12:00:01Z",
      state: "assistant_turn"
    }
  ]);

  assert.deepEqual(
    sessions.map((session: { id: string; lane: string }) => [session.id, session.lane]),
    [
      ["active", "in_progress"],
      ["pinned", "backlog"],
      ["annotated", "done"],
      ["old", "done"],
      ["recent", "done"]
    ]
  );
  assert.deepEqual(sessions.find((session: { id: string }) => session.id === "recent"), {
    branch: "feature/session-flow",
    contextUsage: 42000,
    id: "recent",
    lane: "done",
    lastActivityAt: "2026-08-01T11:00:00.000Z",
    order: null,
    processState: "",
    processStateChangedAt: "",
    provider: "codex",
    title: "Recently finished task",
    totalCost: 1.25,
    userMessageCount: 7
  });
  assert.equal(
    sessions.find((session: { id: string }) => session.id === "active")?.processStateChangedAt,
    "2026-07-20T12:00:01Z"
  );
});

test("getTwiccSessionFlow keeps stable creator and user ordering in Done", () => {
  function load(activityOverrides: Record<string, string> = {}) {
    return getTwiccSessionFlow([
      {
        id: "boatyard-older",
        annotations: { boatyard: { sessionFlowLane: "done" } },
        created_at: "2026-08-17T10:00:00Z",
        last_new_content_at: activityOverrides["boatyard-older"] || "2026-08-17T10:30:00Z"
      },
      {
        id: "direct-newer",
        annotations: { boatyard: { sessionFlowLane: "done", sessionFlowOrigin: "twicc" } },
        created_at: "2026-08-17T14:00:00Z",
        last_new_content_at: activityOverrides["direct-newer"] || "2026-08-17T14:30:00Z"
      },
      {
        id: "user-second",
        annotations: { boatyard: { sessionFlowLane: "done", sessionFlowOrder: 1 } },
        created_at: "2026-08-17T09:00:00Z",
        last_new_content_at: activityOverrides["user-second"] || "2026-08-17T15:00:00Z"
      },
      {
        id: "direct-older",
        created_at: "2026-08-17T08:00:00Z",
        last_new_content_at: activityOverrides["direct-older"] || "2026-08-17T16:00:00Z"
      },
      {
        id: "boatyard-newer",
        annotations: { boatyard: { sessionFlowLane: "done" } },
        created_at: "2026-08-17T12:00:00Z",
        last_new_content_at: activityOverrides["boatyard-newer"] || "2026-08-17T12:30:00Z"
      },
      {
        id: "user-first",
        annotations: { boatyard: { sessionFlowLane: "done", sessionFlowOrder: 0 } },
        created_at: "2026-08-17T11:00:00Z",
        last_new_content_at: activityOverrides["user-first"] || "2026-08-17T11:30:00Z"
      }
    ], []).map((session: { id: string }) => session.id);
  }

  const expectedOrder = [
    "boatyard-newer",
    "boatyard-older",
    "user-first",
    "user-second",
    "direct-older",
    "direct-newer"
  ];
  assert.deepEqual(load(), expectedOrder);
  assert.deepEqual(load({
    "boatyard-older": "2026-08-17T20:00:00Z",
    "boatyard-newer": "2026-08-17T08:00:00Z",
    "direct-older": "2026-08-17T07:00:00Z",
    "direct-newer": "2026-08-17T21:00:00Z",
    "user-first": "2026-08-17T22:00:00Z",
    "user-second": "2026-08-17T06:00:00Z"
  }), expectedOrder);
});

test("getTwiccSessionFlow places new child sessions directly below their visible parent", () => {
  const sessions = getTwiccSessionFlow([
    {
      id: "boatyard-top",
      annotations: { boatyard: { sessionFlowLane: "done" } },
      created_at: "2026-08-18T08:00:00Z"
    },
    {
      id: "parent",
      annotations: { boatyard: { sessionFlowLane: "done", sessionFlowOrder: 0 } },
      created_at: "2026-08-18T09:00:00Z"
    },
    {
      id: "next-positioned",
      annotations: { boatyard: { sessionFlowLane: "done", sessionFlowOrder: 1 } },
      created_at: "2026-08-18T10:00:00Z"
    },
    {
      id: "older-child",
      spawned_by: "parent",
      created_at: "2026-08-18T11:00:00Z"
    },
    {
      id: "newer-child",
      spawned_by: "parent",
      created_at: "2026-08-18T12:00:00Z"
    },
    {
      id: "grandchild",
      spawned_by: "newer-child",
      created_at: "2026-08-18T13:00:00Z"
    },
    {
      id: "positioned-child",
      annotations: { boatyard: { sessionFlowLane: "done", sessionFlowOrder: 2 } },
      spawned_by: "parent",
      created_at: "2026-08-18T14:00:00Z"
    },
    {
      id: "direct-session",
      created_at: "2026-08-18T07:00:00Z"
    },
    {
      id: "orphan-child",
      spawned_by: "hidden-or-other-project-parent",
      created_at: "2026-08-18T15:00:00Z"
    }
  ], []);

  assert.deepEqual(sessions.map((session: { id: string }) => session.id), [
    "boatyard-top",
    "parent",
    "newer-child",
    "grandchild",
    "older-child",
    "next-positioned",
    "positioned-child",
    "direct-session",
    "orphan-child"
  ]);
});

test("getTwiccSessionFlow lets persisted annotations override inferred lanes", () => {
  const sessions = getTwiccSessionFlow([{
    id: "active-backlog",
    title: "Paused active task",
    annotations: {
      boatyard: {
        sessionFlowLane: "backlog",
        sessionFlowOrder: "3"
      }
    }
  }], [{
    session_id: "active-backlog",
    state: "assistant_turn"
  }]);

  assert.equal(sessions[0].lane, "backlog");
  assert.equal(sessions[0].order, 3);
});

test("getTwiccSessionFlow keeps externally started sessions in progress before process discovery", () => {
  const sessions = getTwiccSessionFlow([
    {
      id: "new-external-session",
      last_started_at: "2026-08-15T12:00:00Z"
    },
    {
      id: "restarted-external-session",
      last_started_at: "2026-08-15T12:00:00Z",
      last_stopped_at: "2026-08-15T11:00:00Z"
    },
    {
      id: "stopped-external-session",
      last_started_at: "2026-08-15T10:00:00Z",
      last_stopped_at: "2026-08-15T11:00:00Z"
    },
    {
      id: "explicitly-done-session",
      annotations: {
        boatyard: {
          sessionFlowLane: "done"
        }
      },
      last_started_at: "2026-08-15T12:00:00Z"
    }
  ], []);

  assert.deepEqual(
    Object.fromEntries(sessions.map((session: { id: string; lane: string }) => [
      session.id,
      session.lane
    ])),
    {
      "new-external-session": "in_progress",
      "restarted-external-session": "in_progress",
      "stopped-external-session": "done",
      "explicitly-done-session": "done"
    }
  );
});

test("loadTwiccSessionFlow computes inferred lanes without writing annotations", async () => {
  const calls: Array<{ body: Record<string, unknown>; url: string }> = [];
  let processRequestCount = 0;
  const sessions = [
    {
      id: "active-direct",
      created_at: "2026-08-18T10:00:00Z",
      last_started_at: "2026-08-18T10:00:00Z"
    },
    {
      id: "done-direct",
      created_at: "2026-08-18T09:00:00Z",
      last_started_at: "2026-08-18T09:00:00Z",
      last_stopped_at: "2026-08-18T09:30:00Z"
    },
    {
      id: "stale-direct",
      stale: true,
      created_at: "2026-08-18T08:00:00Z",
      last_started_at: "2026-08-18T08:00:00Z",
      last_stopped_at: "2026-08-18T08:30:00Z"
    }
  ];
  const options = {
    globalConfig: {
      twiccBaseUrl: "https://twicc.example",
      twiccApiToken: "secret-token"
    },
    fetch: createRpcFetch((url, init) => {
      const body = JSON.parse(String(init.body));
      calls.push({ body, url });
      if (url.endsWith("/rpc/sessions")) {
        return { exit_code: 0, result: sessions, error: null };
      }
      if (url.endsWith("/rpc/processes")) {
        processRequestCount += 1;
        return {
          exit_code: 0,
          result: processRequestCount === 1
            ? [{ session_id: "active-direct", state: "assistant_turn" }]
            : [],
          error: null
        };
      }
      throw new Error(`Unexpected RPC: ${url}`);
    })
  };
  const flow = await loadTwiccSessionFlow("/workspace/project", options);

  assert.equal(flow.find((session: { id: string }) => session.id === "stale-direct")?.stale, true);

  assert.deepEqual(Object.fromEntries(flow.map((session: { id: string; lane: string }) => [
    session.id,
    session.lane
  ])), {
    "active-direct": "in_progress",
    "done-direct": "done",
    "stale-direct": "done"
  });
  assert.equal(calls.some((call) => call.url.includes("update-")), false);
  sessions[0].last_stopped_at = "2026-08-18T11:00:00Z";
  const refreshed = await loadTwiccSessionFlow("/workspace/project", options);
  assert.equal(refreshed.find((session: { id: string }) => session.id === "active-direct")?.lane, "done");
  assert.equal(calls.some((call) => call.url.includes("update-")), false);

  const frozen = getTwiccSessionFlow(sessions.map((session) => ({
    ...session,
    annotations: {
      boatyard: {
        sessionFlowLane: session.id === "active-direct" ? "in_progress" : "done",
        sessionFlowOrigin: "twicc"
      }
    }
  })), []);
  assert.equal(frozen.find((session: { id: string }) => session.id === "active-direct")?.lane, "in_progress");
});

test("updateTwiccSessionTitle persists a trimmed title through the CLI", async () => {
  const result = await updateTwiccSessionTitle("session-1", "  Clear session title  ", {
    execFileAsync: async (command: string, args: string[]) => {
      assert.equal(command, "twicc");
      assert.deepEqual(args, [
        "update-session",
        "session-1",
        "title",
        "Clear session title"
      ]);
      return {
        stdout: JSON.stringify({ status: "updated", session_id: "session-1" })
      };
    }
  });

  assert.deepEqual(result, { status: "updated", session_id: "session-1" });
});

test("updateTwiccSessionTitleFromRpc persists the title through Twicc RPC", async () => {
  const result = await updateTwiccSessionTitleFromRpc("session-1", "Clear session title", {
    globalConfig: {
      twiccBaseUrl: "https://twicc.example",
      twiccApiToken: "secret-token"
    },
    fetch: createRpcFetch((url, init) => {
      assert.equal(url, "https://twicc.example/rpc/update-session/title");
      assert.deepEqual(JSON.parse(String(init.body)), {
        session_id: "session-1",
        title: "Clear session title"
      });
      return {
        exit_code: 0,
        result: { status: "updated", session_id: "session-1" },
        error: null
      };
    })
  });

  assert.deepEqual(result, { status: "updated", session_id: "session-1" });
});

test("updateTwiccSessionTitle rejects empty and overlong titles", async () => {
  await assert.rejects(updateTwiccSessionTitle("session-1", "   ", {}), /title is required/);
  await assert.rejects(updateTwiccSessionTitle("session-1", "x".repeat(201), {}), /200 characters or fewer/);
});

test("updateTwiccSessionFlowLane persists the lane through the CLI", async () => {
  const result = await updateTwiccSessionFlowLane("session-1", "backlog", {
    execFileAsync: async (command: string, args: string[]) => {
      assert.equal(command, "twicc");
      assert.deepEqual(args, [
        "update-session",
        "session-1",
        "annotations",
        "set:boatyard.sessionFlowLane=backlog"
      ]);
      return {
        stdout: JSON.stringify({ status: "updated", session_id: "session-1" })
      };
    }
  });

  assert.deepEqual(result, { status: "updated", session_id: "session-1" });
});

test("updateTwiccSessionFlowLaneFromRpc persists the lane through Twicc RPC", async () => {
  const result = await updateTwiccSessionFlowLaneFromRpc("session-1", "done", {
    globalConfig: {
      twiccBaseUrl: "https://twicc.example",
      twiccApiToken: "secret-token"
    },
    fetch: createRpcFetch((url, init) => {
      assert.equal(url, "https://twicc.example/rpc/update-session/annotations");
      assert.deepEqual(JSON.parse(String(init.body)), {
        session_id: "session-1",
        operations: ["set:boatyard.sessionFlowLane=done"]
      });
      return {
        exit_code: 0,
        result: { status: "updated", session_id: "session-1" },
        error: null
      };
    })
  });

  assert.deepEqual(result, { status: "updated", session_id: "session-1" });
});

test("updateTwiccSessionFlowLane rejects unknown lanes", async () => {
  await assert.rejects(
    updateTwiccSessionFlowLane("session-1", "testing", {}),
    /Invalid TwiCC session flow lane/
  );
});

test("updateTwiccSessionFlowPosition persists a lane and order through the CLI", async () => {
  const result = await updateTwiccSessionFlowPosition("session-2", "in_progress", 2, {
    execFileAsync: async (command: string, args: string[]) => {
      assert.equal(command, "twicc");
      assert.deepEqual(args, [
        "update-session",
        "session-2",
        "annotations",
        "set:boatyard.sessionFlowLane=in_progress",
        "set:boatyard.sessionFlowOrder=2"
      ]);
      return {
        stdout: JSON.stringify({ status: "updated", session_id: "session-2" })
      };
    }
  });

  assert.deepEqual(result, { status: "updated", session_id: "session-2" });
});

test("reorderTwiccSessionFlow persists every ordered lane position", async () => {
  const calls: ExecCall[] = [];
  const result = await reorderTwiccSessionFlow(["session-2", "session-1"], "in_progress", {
    execFileAsync: async (command: string, args: string[]) => {
      calls.push({ command, args });
      if (args[0] === "sessions") {
        return { stdout: JSON.stringify({ items: [{ id: "session-2" }, { id: "session-1" }] }) };
      }
      return {
        stdout: JSON.stringify({ status: "updated" })
      };
    }
  });

  assert.deepEqual(calls.map((call) => call.args), [
    ["sessions", "get", "session-2", "session-1"],
    [
      "update-session",
      "session-2",
      "annotations",
      "set:boatyard.sessionFlowLane=in_progress",
      "set:boatyard.sessionFlowOrder=0"
    ],
    [
      "update-session",
      "session-1",
      "annotations",
      "set:boatyard.sessionFlowLane=in_progress",
      "set:boatyard.sessionFlowOrder=1"
    ]
  ]);
  assert.deepEqual(result, {
    lane: "in_progress",
    sessionIds: ["session-2", "session-1"]
  });
});

test("reorderTwiccSessionFlow leaves unchanged stale destination sessions untouched", async () => {
  const writes: string[][] = [];
  await reorderTwiccSessionFlow(["old", "moving"], "done", {
    execFileAsync: async (_command: string, args: string[]) => {
      if (args[0] === "sessions") {
        return { stdout: JSON.stringify({ items: [
          { id: "old", stale: true, annotations: { boatyard: { sessionFlowLane: "done", sessionFlowOrder: 0 } } },
          { id: "moving", annotations: { boatyard: { sessionFlowLane: "in_progress" } } }
        ] }) };
      }
      writes.push(args);
      return { stdout: JSON.stringify({ status: "updated" }) };
    }
  });
  assert.deepEqual(writes, [["update-session", "moving", "annotations",
    "set:boatyard.sessionFlowLane=done", "set:boatyard.sessionFlowOrder=1"]]);
});

for (const reason of ["missing", "archived", "hidden"]) {
  test(`reorderTwiccSessionFlow checks the whole plan before writing (${reason})`, async () => {
    const writes: string[] = [];
    await assert.rejects(reorderTwiccSessionFlow(["valid", "blocked"], "done", {
      globalConfig: { twiccBaseUrl: "https://twicc.example" },
      fetch: createRpcFetch((url, init) => {
        if (url.endsWith("/sessions/get")) {
          assert.deepEqual(JSON.parse(String(init.body)), { session_ids: ["valid", "blocked"] });
          return { exit_code: 0, result: { items: [
            { id: "valid" },
            ...(reason === "missing" ? [] : [{ id: "blocked", title: "Unavailable session", [reason]: true }])
          ] } };
        }
        writes.push(url);
        return { exit_code: 0, result: { status: "updated" } };
      })
    }), /No updates were sent/);
    assert.deepEqual(writes, []);
  });
}

for (const transport of ["cli", "rpc"]) {
  test(`reorderTwiccSessionFlow lets TwiCC update stale session metadata (${transport})`, async () => {
    const writes: unknown[] = [];
    const snapshot = { items: [{ id: "stale-session", stale: true, title: "Missing source" }] };
    const options = transport === "cli" ? {
      execFileAsync: async (_command: string, args: string[]) => {
        if (args[0] === "sessions") { return { stdout: JSON.stringify(snapshot) }; }
        writes.push(args);
        return { stdout: JSON.stringify({ status: "updated" }) };
      }
    } : {
      globalConfig: { twiccBaseUrl: "https://twicc.example" },
      fetch: createRpcFetch((url, init) => {
        if (url.endsWith("/sessions/get")) { return { exit_code: 0, result: snapshot }; }
        writes.push(JSON.parse(String(init.body)));
        return { exit_code: 0, result: { status: "updated" } };
      })
    };
    assert.deepEqual(await reorderTwiccSessionFlow(["stale-session"], "done", options), {
      lane: "done", sessionIds: ["stale-session"]
    });
    assert.deepEqual(writes, transport === "cli"
      ? [["update-session", "stale-session", "annotations", "set:boatyard.sessionFlowLane=done", "set:boatyard.sessionFlowOrder=0"]]
      : [{ session_id: "stale-session", operations: ["set:boatyard.sessionFlowLane=done", "set:boatyard.sessionFlowOrder=0"] }]);
  });
}

test("reorderTwiccSessionFlow stops after a rejected write and names the affected session", async () => {
  const writes: string[] = [];
  await assert.rejects(reorderTwiccSessionFlow(["first", "blocked", "last"], "done", {
    execFileAsync: async (_command: string, args: string[]) => {
      if (args[0] === "sessions") {
        return { stdout: JSON.stringify({ items: ["first", "blocked", "last"].map((id) => ({ id, title: id })) }) };
      }
      writes.push(args[1]);
      if (args[1] === "blocked") {
        throw Object.assign(new Error("Command failed"), { code: 3, stdout: JSON.stringify({
          status: "rejected", errors: [{ code: "session_stale", message: "Session file disappeared." }]
        }) });
      }
      return { stdout: JSON.stringify({ status: "updated" }) };
    }
  }), /Session "blocked" \(blocked\).*session_stale: Session file disappeared/);
  assert.deepEqual(writes, ["first", "blocked"]);
});

for (const transport of ["cli", "rpc"]) {
  test(`session position rejection keeps the structured reason (${transport})`, async () => {
    const receipt = { status: "rejected", errors: [{ code: "session_stale", message: "Session file is missing." }] };
    const options = transport === "cli" ? {
      execFileAsync: async () => { throw Object.assign(new Error("Command failed"), { code: 3, stdout: JSON.stringify(receipt) }); }
    } : {
      globalConfig: { twiccBaseUrl: "https://twicc.example" },
      fetch: createRpcFetch(() => ({ exit_code: 3, result: receipt, error: null }))
    };
    await assert.rejects(updateTwiccSessionFlowPosition("blocked", "done", 0, options), (error: Error & { mutationRejected: boolean }) => {
      assert.match(error.message, /session_stale: Session file is missing/);
      assert.equal(error.mutationRejected, true);
      return true;
    });
  });
}

test("updateTwiccSessionFlowPositionFromRpc persists one atomic lane position", async () => {
  const result = await updateTwiccSessionFlowPositionFromRpc("session-2", "done", 512, {
    globalConfig: {
      twiccBaseUrl: "https://twicc.example",
      twiccApiToken: "secret-token"
    },
    fetch: createRpcFetch((url, init) => {
      assert.equal(url, "https://twicc.example/rpc/update-session/annotations");
      assert.deepEqual(JSON.parse(String(init.body)), {
        session_id: "session-2",
        operations: [
          "set:boatyard.sessionFlowLane=done",
          "set:boatyard.sessionFlowOrder=512"
        ]
      });
      return {
        exit_code: 0,
        result: { status: "updated", session_id: "session-2" },
        error: null
      };
    })
  });

  assert.deepEqual(result, { status: "updated", session_id: "session-2" });
});

test("updateTwiccSessionFlowPosition rejects invalid positions", async () => {
  await assert.rejects(
    updateTwiccSessionFlowPosition("session-1", "done", Number.NaN, {}),
    /Invalid TwiCC session flow order/
  );
});

test("archiveTwiccSession archives the session through the CLI", async () => {
  const result = await archiveTwiccSession("session-1", {
    execFileAsync: async (command: string, args: string[]) => {
      assert.equal(command, "twicc");
      assert.deepEqual(args, ["update-session", "session-1", "archive"]);
      return {
        stdout: JSON.stringify({ status: "updated", session_id: "session-1" })
      };
    }
  });

  assert.deepEqual(result, { status: "updated", session_id: "session-1" });
});

test("archiveTwiccSessionFromRpc archives the session through Twicc RPC", async () => {
  const result = await archiveTwiccSessionFromRpc("session-1", {
    globalConfig: {
      twiccBaseUrl: "https://twicc.example",
      twiccApiToken: "secret-token"
    },
    fetch: createRpcFetch((url, init) => {
      assert.equal(url, "https://twicc.example/rpc/update-session/archive");
      assert.deepEqual(JSON.parse(String(init.body)), {
        session_id: "session-1"
      });
      return {
        exit_code: 0,
        result: { status: "updated", session_id: "session-1" },
        error: null
      };
    })
  });

  assert.deepEqual(result, { status: "updated", session_id: "session-1" });
});

test("archiveTwiccSession requires a session id", async () => {
  await assert.rejects(archiveTwiccSession("", {}), /TwiCC session id is required/);
});

test("getTwiccProjectProcessStatuses groups processes by project with state priority", () => {
  const statuses = getTwiccProjectProcessStatuses([
    {
      project_id: "project-a",
      session_id: "done-session",
      session_title: "Finished task",
      state: "user_turn",
      last_state_change_at: "2026-06-08T12:00:00+00:00"
    },
    {
      project_id: "project-a",
      session_id: "input-session",
      session_title: "Needs input",
      state: "awaiting_user_input",
      last_state_change_at: "2026-06-08T12:01:00+00:00"
    },
    {
      project_id: "project-b",
      session_id: "work-session",
      session_title: "Working",
      state: "assistant_turn"
    }
  ]);

  assert.equal(statuses["project-a"].state, "input");
  assert.equal(statuses["project-a"].count, 2);
  assert.equal(statuses["project-a"].sessions[0].state, "done");
  assert.equal(statuses["project-a"].sessions[1].state, "input");
  assert.equal(statuses["project-b"].state, "working");
  assert.equal(statuses["project-b"].sessions[0].projectId, "project-b");
});

test("resolveTwiccSessionNavigationTarget prefers the exact Boatyard worktree project", () => {
  const twiccProjects = [
    {
      id: "twicc-parent",
      directory: "/workspace/project",
      git_root: "/workspace/project"
    },
    {
      id: "twicc-worktree",
      directory: "/workspace/project/worktrees/feature",
      git_root: "/workspace/project/worktrees/feature",
      worktree_of: "twicc-parent"
    }
  ];
  const boatyardProjects = [
    { id: "boatyard-parent", sourcePath: "/workspace/project" },
    { id: "boatyard-worktree", sourcePath: "/workspace/project/worktrees/feature" }
  ];

  assert.deepEqual(resolveTwiccSessionNavigationTarget(
    {
      project_id: "twicc-worktree",
      session_id: "session-1"
    },
    twiccProjects,
    boatyardProjects,
    {
      "boatyard-parent": {
        "boatyard.twicc": {
          twiccProjectUrl: "https://twicc.example/project/twicc-parent"
        }
      },
      "boatyard-worktree": {
        "boatyard.twicc": {
          twiccProjectUrl: "https://twicc.example/project/twicc-worktree"
        }
      }
    },
    "https://twicc.example"
  ), {
    boatyardProjectId: "boatyard-worktree",
    sessionId: "session-1",
    twiccProjectId: "twicc-worktree",
    url: "https://twicc.example/project/twicc-worktree/session/session-1"
  });
});

test("resolveTwiccSessionNavigationTarget falls back from an unregistered worktree to its parent project", () => {
  const target = resolveTwiccSessionNavigationTarget(
    {
      id: "session-1",
      project_id: "twicc-worktree"
    },
    [
      {
        id: "twicc-parent",
        directory: "/workspace/project",
        git_root: "/workspace/project"
      },
      {
        id: "twicc-worktree",
        directory: "/workspace/project/worktrees/feature",
        git_root: "/workspace/project/worktrees/feature",
        worktree_of: "twicc-parent"
      }
    ],
    [{ id: "boatyard-parent", sourcePath: "/workspace/project" }],
    {
      "boatyard-parent": {
        "boatyard.twicc": {
          twiccProjectUrl: "https://twicc.example/project/twicc-parent"
        }
      }
    },
    "https://twicc.example",
    "twicc-parent"
  );

  assert.deepEqual(target, {
    boatyardProjectId: "boatyard-parent",
    sessionId: "session-1",
    sourceBoatyardProjectId: "boatyard-parent",
    twiccProjectId: "twicc-worktree",
    url: "https://twicc.example/project/twicc-worktree/session/session-1"
  });
});

test("buildTwiccSessionUrl encodes project and session identifiers", () => {
  assert.equal(
    buildTwiccSessionUrl("project/name", "session id", "https://twicc.example/base"),
    "https://twicc.example/project/project%2Fname/session/session%20id"
  );
});

test("aliasTwiccProjectProcessStatuses exposes statuses by Boatyard project id", () => {
  const status = {
    state: "working",
    count: 1,
    sessions: [{
      id: "session-id",
      title: "Working session",
      state: "working"
    }]
  };

  assert.deepEqual(
    aliasTwiccProjectProcessStatuses(
      {
        "twicc-project": status
      },
      [{
        id: "twicc-project",
        directory: "/workspace/project",
        git_root: "/workspace/project"
      }],
      [{
        id: "boatyard-project",
        sourcePath: "/workspace/project"
      }]
    ),
    {
      "twicc-project": status,
      "boatyard-project": status
    }
  );
});

test("aliasTwiccProjectProcessStatuses aggregates root and worktree statuses by project", () => {
  const rootStatus = {
    state: "done",
    count: 1,
    sessions: [{
      id: "root-session",
      title: "Finished root session",
      state: "done"
    }]
  };
  const worktreeStatus = {
    state: "working",
    count: 1,
    sessions: [{
      id: "worktree-session",
      title: "Working worktree session",
      state: "working"
    }]
  };
  const aggregatedStatus = {
    state: "working",
    count: 2,
    sessions: [
      ...rootStatus.sessions,
      ...worktreeStatus.sessions
    ]
  };

  assert.deepEqual(
    aliasTwiccProjectProcessStatuses(
      {
        "twicc-parent": rootStatus,
        "twicc-worktree": worktreeStatus
      },
      [
        {
          id: "twicc-parent",
          directory: "/workspace/project",
          git_root: "/workspace/project",
          worktrees: ["twicc-worktree"]
        },
        {
          id: "twicc-worktree",
          directory: "/workspace/project/worktrees/feature",
          git_root: "/workspace/project/worktrees/feature",
          worktree_of: "twicc-parent"
        }
      ],
      [{
        id: "boatyard-parent",
        sourcePath: "/workspace/project"
      }]
    ),
    {
      "twicc-parent": aggregatedStatus,
      "twicc-worktree": worktreeStatus,
      "boatyard-parent": aggregatedStatus
    }
  );
});

test("loadTwiccProjectProcessStatuses returns grouped process statuses", async () => {
  const statuses = await loadTwiccProjectProcessStatuses({
    execFileAsync: async () => ({
      stdout: JSON.stringify([
        {
          project_id: "project",
          id: "session",
          title: "Done",
          process: { state: "user_turn" }
        }
      ])
    })
  });

  assert.equal(statuses.project.state, "done");
  assert.equal(statuses.project.count, 1);
});

test("loadTwiccProjects can feed source path URL detection", async () => {
  const projects = await loadTwiccProjects({
    execFileAsync: async () => ({
      stdout: JSON.stringify([{
        id: "-workspace-projects-app",
        directory: "/workspace/projects/app",
        git_root: "/workspace/projects/app"
      }])
    })
  });
  const project = findTwiccProjectForPath(projects, "/workspace/projects/app");

  assert.equal(project?.id, "-workspace-projects-app");
  assert.equal(
    buildTwiccProjectUrl(project.id),
    "http://localhost:3500/project/-workspace-projects-app"
  );
});

test("createTwiccProject explicitly controls CLI trust propagation while preserving UI defaults", async () => {
  for (const propagateTrust of [undefined, true, false]) {
    const calls: ExecCall[] = [];
    const result = await createTwiccProject({
      name: "Example app",
      sourcePath: "/workspace/projects/app",
      propagateTrust
    }, {
      execFileAsync: async (command: string, args: string[]) => {
        calls.push({ command, args });
        if (args[0] === "create-project") {
          return { stdout: "" };
        }
        return {
          stdout: JSON.stringify([{
            id: "-workspace-projects-app",
            directory: "/workspace/projects/app",
            git_root: "/workspace/projects/app"
          }])
        };
      }
    });

    assert.deepEqual(calls, [
      {
        command: "twicc",
        args: ["create-project", "/workspace/projects/app", "--name", "Example app"]
      },
      {
        command: "twicc",
        args: ["update-project", "/workspace/projects/app", "--trust", propagateTrust === false ? "--no-propagate" : "--propagate"]
      },
      {
        command: "twicc",
        args: ["projects", "--limit", "1000", "--include-archived"]
      }
    ]);
    assert.equal(result.matchType, "exact");
    assert.equal(result.url, "http://localhost:3500/project/-workspace-projects-app");
  }
});

test("createTwiccProject explicitly controls RPC trust propagation while preserving UI defaults", async () => {
  for (const propagateTrust of [undefined, true, false]) {
    const calls: Array<{ body: Record<string, unknown>; url: string }> = [];
    const result = await createTwiccProject({
      name: "Example app",
      sourcePath: "/workspace/projects/app",
      propagateTrust
    }, {
      globalConfig: {
        twiccBaseUrl: "https://twicc.example/root",
        twiccApiToken: "secret-token"
      },
      fetch: createRpcFetch((url, init) => {
        const body = JSON.parse(String(init.body));
        calls.push({ url, body });
        if (url.endsWith("/rpc/create-project")) {
          return {
            exit_code: 0,
            result: null,
            error: null
          };
        }
        return {
          exit_code: 0,
          result: [{
            id: "-workspace-projects-app",
            directory: "/workspace/projects/app",
            git_root: "/workspace/projects/app"
          }],
          error: null
        };
      })
    });

    assert.deepEqual(calls, [
      {
        url: "https://twicc.example/root/rpc/create-project",
        body: {
          directory: "/workspace/projects/app",
          name: "Example app"
        }
      },
      {
        url: "https://twicc.example/root/rpc/update-project",
        body: {
          project_id: "/workspace/projects/app",
          propagate: propagateTrust !== false,
          trust: true
        }
      },
      {
        url: "https://twicc.example/root/rpc/projects",
        body: {
          limit: 1000,
          include_archived: true
        }
      }
    ]);
    assert.equal(result.matchType, "exact");
    assert.equal(result.url, "https://twicc.example/project/-workspace-projects-app");
  }
});

test("guarded trusted creation stops after an uncertain RPC trust update without fallback or replay", async () => {
  const calls: string[] = [];
  const cliCalls: ExecCall[] = [];
  await assert.rejects(createTwiccProject({
    name: "Example", sourcePath: "/workspace/example",
    trust: true, propagateTrust: false, allowCliFallback: false
  }, {
    globalConfig: { twiccBaseUrl: "https://twicc.example" },
    fetch: createRpcFetch((url) => {
      calls.push(url);
      if (url.endsWith("/rpc/update-project")) throw new Error("uncertain trust response after commit");
      return { exit_code: 0, result: null, error: null };
    }),
    execFileAsync: async (command: string, args: string[]) => { cliCalls.push({ command, args }); return { stdout: "" }; }
  }), /uncertain trust response/);
  assert.deepEqual(calls, ["https://twicc.example/rpc/create-project", "https://twicc.example/rpc/update-project"]);
  assert.deepEqual(cliCalls, []);
});

test("guarded trusted creation stops after a CLI trust failure without inspection or replay", async () => {
  const calls: ExecCall[] = [];
  await assert.rejects(createTwiccProject({
    name: "Example", sourcePath: "/workspace/example",
    trust: true, propagateTrust: false, allowCliFallback: false
  }, {
    execFileAsync: async (command: string, args: string[]) => {
      calls.push({ command, args });
      if (args[0] === "update-project") throw new Error("trust update failed");
      return { stdout: "" };
    }
  }), /trust update failed/);
  assert.deepEqual(calls.map((call) => call.args), [
    ["create-project", "/workspace/example", "--name", "Example"],
    ["update-project", "/workspace/example", "--trust", "--no-propagate"]
  ]);
});

test("createTwiccProject does not retry creation after Twicc RPC created the project", async () => {
  const cliCalls: ExecCall[] = [];

  await assert.rejects(createTwiccProject({
    name: "Example app",
    sourcePath: "/workspace/projects/app"
  }, {
    execFileAsync: async (command: string, args: string[]) => {
      cliCalls.push({ command, args });
      return { stdout: "" };
    },
    globalConfig: {
      twiccBaseUrl: "https://twicc.example"
    },
    fetch: createRpcFetch((url) => {
      if (url.endsWith("/rpc/create-project")) {
        return { exit_code: 0, result: null, error: null };
      }
      return { exit_code: 1, result: null, error: "Trust update failed." };
    })
  }), /Trust update failed/);

  assert.deepEqual(cliCalls, []);
});

test("createTwiccProject can create through RPC without changing trust or replaying uncertain writes", async () => {
  const calls: string[] = [];
  const cliCalls: ExecCall[] = [];
  const input = { name: "Example", sourcePath: "/workspace/example", trust: false, allowCliFallback: false };
  const result = await createTwiccProject(input, {
    globalConfig: { twiccBaseUrl: "https://twicc.example" },
    fetch: createRpcFetch((url) => {
      calls.push(url);
      return { exit_code: 0, error: null, result: url.endsWith("/rpc/projects")
        ? [{ id: "example", directory: "/workspace/example" }] : null };
    })
  });
  assert.equal(result.id, "example");
  assert.deepEqual(calls, ["https://twicc.example/rpc/create-project", "https://twicc.example/rpc/projects"]);
  await assert.rejects(createTwiccProject(input, {
    globalConfig: { twiccBaseUrl: "https://twicc.example" },
    fetch: createRpcFetch(() => { throw new Error("uncertain transport after commit"); }),
    execFileAsync: async (command: string, args: string[]) => { cliCalls.push({ command, args }); return { stdout: "" }; }
  }), /uncertain transport/);
  assert.deepEqual(cliCalls, [], "no creation replay through another transport");
});

test("createTwiccProject can create through CLI without granting or propagating trust", async () => {
  const calls: ExecCall[] = [];
  await createTwiccProject({ name: "Example", sourcePath: "/workspace/example", trust: false, allowCliFallback: false }, {
    execFileAsync: async (command: string, args: string[]) => {
      calls.push({ command, args });
      return { stdout: args[0] === "projects" ? JSON.stringify([{ id: "example", directory: "/workspace/example" }]) : "" };
    }
  });
  assert.deepEqual(calls.map((call) => call.args[0]), ["create-project", "projects"]);
  assert.equal(calls.some((call) => call.args.includes("--trust") || call.args.includes("--propagate")), false);
});

test("new In progress sessions respect global placement without changing manual order", () => {
  const rows = [
    { id: "manual-b", annotations: { boatyard: { sessionFlowLane: "in_progress", sessionFlowOrder: 1 } } },
    { id: "older", created_at: "2026-01-01T00:00:00Z" },
    { id: "newer", created_at: "2026-02-01T00:00:00Z" },
    { id: "manual-a", annotations: { boatyard: { sessionFlowLane: "in_progress", sessionFlowOrder: 0 } } }
  ];
  const processes = rows.map(row => ({ session_id: row.id, state: "assistant_turn" }));
  const ids = (position?: string) => getTwiccSessionFlow(rows, processes, position).map((row: { id: string }) => row.id);
  assert.deepEqual(ids(), ["newer", "older", "manual-a", "manual-b"]);
  assert.deepEqual(ids("bottom"), ["manual-a", "manual-b", "older", "newer"]);
});

export {};
