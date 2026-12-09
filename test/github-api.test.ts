import assert from "node:assert/strict";
import { test } from "node:test";
import { GitHubApi, GitHubApiError } from "../src/github-api.js";
import {
  getRepositoryInputSchema,
  listOwnerRepositoriesInputSchema,
  listRepositoryIssuesInputSchema,
} from "../src/schemas.js";

function repository(overrides: Record<string, unknown> = {}) {
  return {
    id: 1,
    name: "sample",
    full_name: "octocat/sample",
    private: false,
    description: null,
    html_url: "https://github.com/octocat/sample",
    fork: false,
    stargazers_count: 7,
    language: "TypeScript",
    default_branch: "main",
    updated_at: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

test("validates tool inputs and applies bounded pagination defaults", () => {
  assert.equal(
    listOwnerRepositoriesInputSchema.safeParse({ owner: "octocat" }).success,
    true,
  );
  assert.equal(
    listOwnerRepositoriesInputSchema.safeParse({ owner: "../other" }).success,
    false,
  );
  assert.deepEqual(
    listOwnerRepositoriesInputSchema.parse({ owner: "octocat" }),
    {
      owner: "octocat",
      ownerType: "user",
      page: 1,
      perPage: 30,
    },
  );
  assert.equal(
    getRepositoryInputSchema.safeParse({
      owner: "octocat",
      repo: "repo-name.js",
    }).success,
    true,
  );
  assert.equal(
    getRepositoryInputSchema.safeParse({
      owner: "octocat",
      repo: "..",
    }).success,
    false,
  );
  assert.equal(
    listRepositoryIssuesInputSchema.safeParse({
      owner: "octocat",
      repo: "sample",
      page: 1,
      perPage: 100,
    }).success,
    true,
  );
  assert.equal(
    listRepositoryIssuesInputSchema.safeParse({
      owner: "octocat",
      repo: "sample",
      page: 0,
      perPage: 101,
    }).success,
    false,
  );
});

test("lists repositories using bounded API parameters and selected fields", async () => {
  let requestUrl = "";
  let requestHeaders: HeadersInit | undefined;
  let requestMethod: string | undefined;
  const api = new GitHubApi({
    token: "test-token",
    fetcher: (async (input: string | URL | Request, init?: RequestInit) => {
      requestUrl = String(input);
      requestHeaders = init?.headers;
      requestMethod = init?.method;
      return Response.json([
        repository({ ignored_field: "must not be returned" }),
      ]);
    }) as typeof fetch,
  });

  const result = await api.listOwnerRepositories("octocat", "user", {
    page: 2,
    perPage: 50,
  });

  assert.match(requestUrl, /^https:\/\/api\.github\.com\/users\/octocat\/repos/);
  assert.match(requestUrl, /page=2/);
  assert.match(requestUrl, /per_page=50/);
  assert.equal(requestMethod, "GET");
  assert.equal(new Headers(requestHeaders).get("authorization"), "Bearer test-token");
  assert.equal("ignored_field" in result[0]!, false);
  assert.equal(JSON.stringify(result).includes("test-token"), false);
  assert.equal(result[0]?.full_name, "octocat/sample");
});

test("excludes pull requests from issue results and normalizes failures", async () => {
  const api = new GitHubApi({
    fetcher: (async () =>
      Response.json([
        {
          number: 1,
          title: "A bug",
          state: "open",
          html_url: "https://github.com/octocat/sample/issues/1",
          user: { login: "octocat" },
          labels: [{ name: "bug" }],
          created_at: null,
          updated_at: null,
          closed_at: null,
        },
        { pull_request: { url: "https://api.github.com/pulls/2" } },
      ])) as typeof fetch,
  });

  const issues = await api.listRepositoryIssues(
    "octocat",
    "sample",
    "open",
    { page: 1, perPage: 30 },
  );
  assert.equal(issues.length, 1);
  assert.deepEqual(issues[0]?.labels, ["bug"]);

  const failingApi = new GitHubApi({
    fetcher: (async () =>
      Response.json({ message: "do not expose response details" }, { status: 404 })) as typeof fetch,
  });
  await assert.rejects(
    failingApi.getRepository("octocat", "missing"),
    (error: unknown) =>
      error instanceof GitHubApiError &&
      error.message === "GitHub API request failed with status 404." &&
      !error.message.includes("do not expose"),
  );
});

test("routes organization repository requests through the organizations API", async () => {
  let requestUrl = "";
  const api = new GitHubApi({
    fetcher: (async (input: string | URL | Request) => {
      requestUrl = String(input);
      return Response.json([repository()]);
    }) as typeof fetch,
  });

  await api.listOwnerRepositories("octo-org", "organization", {
    page: 1,
    perPage: 30,
  });
  assert.match(requestUrl, /^https:\/\/api\.github\.com\/orgs\/octo-org\/repos/);
});

test("lists pull requests through the read-only pull-request endpoint", async () => {
  let requestUrl = "";
  const api = new GitHubApi({
    fetcher: (async (input: string | URL | Request) => {
      requestUrl = String(input);
      return Response.json([
        {
          number: 12,
          title: "Add a feature",
          state: "closed",
          html_url: "https://github.com/octocat/sample/pull/12",
          user: { login: "octocat" },
          labels: [],
          created_at: null,
          updated_at: null,
          closed_at: null,
          draft: false,
          merged_at: "2026-01-02T00:00:00Z",
        },
      ]);
    }) as typeof fetch,
  });

  const pullRequests = await api.listRepositoryPullRequests(
    "octocat",
    "sample",
    "closed",
    { page: 1, perPage: 20 },
  );
  assert.match(requestUrl, /^https:\/\/api\.github\.com\/repos\/octocat\/sample\/pulls/);
  assert.match(requestUrl, /state=closed/);
  assert.equal(pullRequests[0]?.number, 12);
  assert.equal(pullRequests[0]?.merged_at, "2026-01-02T00:00:00Z");
});
