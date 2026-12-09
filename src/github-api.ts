const API_BASE_URL = "https://api.github.com";
const REQUEST_TIMEOUT_MS = 10_000;

type Fetcher = typeof globalThis.fetch;
type JsonRecord = Record<string, unknown>;

export type Pagination = {
  page: number;
  perPage: number;
};

export type RepositorySummary = {
  id: number;
  name: string;
  full_name: string;
  private: boolean;
  description: string | null;
  html_url: string;
  fork: boolean;
  stargazers_count: number;
  language: string | null;
  default_branch: string;
  updated_at: string | null;
};

export type RepositoryDetails = RepositorySummary & {
  created_at: string | null;
  pushed_at: string | null;
  open_issues_count: number;
  visibility: string | null;
};

export type IssueSummary = {
  number: number;
  title: string;
  state: string;
  html_url: string;
  user: string | null;
  labels: string[];
  created_at: string | null;
  updated_at: string | null;
  closed_at: string | null;
};

export type PullRequestSummary = IssueSummary & {
  draft: boolean;
  merged_at: string | null;
};

export class GitHubApiError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GitHubApiError";
  }
}

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requiredString(record: JsonRecord, key: string): string {
  const value = record[key];
  if (typeof value !== "string") {
    throw new GitHubApiError("GitHub API returned an unexpected response.");
  }
  return value;
}

function nullableString(record: JsonRecord, key: string): string | null {
  const value = record[key];
  if (value === null || value === undefined) return null;
  if (typeof value !== "string") {
    throw new GitHubApiError("GitHub API returned an unexpected response.");
  }
  return value;
}

function requiredNumber(record: JsonRecord, key: string): number {
  const value = record[key];
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new GitHubApiError("GitHub API returned an unexpected response.");
  }
  return value;
}

function requiredBoolean(record: JsonRecord, key: string): boolean {
  const value = record[key];
  if (typeof value !== "boolean") {
    throw new GitHubApiError("GitHub API returned an unexpected response.");
  }
  return value;
}

function asRecord(value: unknown): JsonRecord {
  if (!isRecord(value)) {
    throw new GitHubApiError("GitHub API returned an unexpected response.");
  }
  return value;
}

function parseRepository(value: unknown): RepositorySummary {
  const repo = asRecord(value);
  return {
    id: requiredNumber(repo, "id"),
    name: requiredString(repo, "name"),
    full_name: requiredString(repo, "full_name"),
    private: requiredBoolean(repo, "private"),
    description: nullableString(repo, "description"),
    html_url: requiredString(repo, "html_url"),
    fork: requiredBoolean(repo, "fork"),
    stargazers_count: requiredNumber(repo, "stargazers_count"),
    language: nullableString(repo, "language"),
    default_branch: requiredString(repo, "default_branch"),
    updated_at: nullableString(repo, "updated_at"),
  };
}

function parseIssue(value: unknown): IssueSummary {
  const issue = asRecord(value);
  const user = issue.user === null ? null : asRecord(issue.user);
  const labels = issue.labels;
  if (!Array.isArray(labels)) {
    throw new GitHubApiError("GitHub API returned an unexpected response.");
  }

  return {
    number: requiredNumber(issue, "number"),
    title: requiredString(issue, "title"),
    state: requiredString(issue, "state"),
    html_url: requiredString(issue, "html_url"),
    user: user ? requiredString(user, "login") : null,
    labels: labels.map((label) => requiredString(asRecord(label), "name")),
    created_at: nullableString(issue, "created_at"),
    updated_at: nullableString(issue, "updated_at"),
    closed_at: nullableString(issue, "closed_at"),
  };
}

function parsePullRequest(value: unknown): PullRequestSummary {
  const record = asRecord(value);
  return {
    ...parseIssue(record),
    draft: requiredBoolean(record, "draft"),
    merged_at: nullableString(record, "merged_at"),
  };
}

export class GitHubApi {
  private readonly fetcher: Fetcher;
  private readonly token: string | undefined;

  constructor(options: { token?: string; fetcher?: Fetcher } = {}) {
    this.token = options.token?.trim() || undefined;
    this.fetcher = options.fetcher ?? globalThis.fetch;
  }

  async listOwnerRepositories(
    owner: string,
    ownerType: "user" | "organization",
    pagination: Pagination,
  ): Promise<RepositorySummary[]> {
    const data = await this.request(
      `/${ownerType === "organization" ? "orgs" : "users"}/${encodeURIComponent(owner)}/repos`,
      pagination,
    );
    if (!Array.isArray(data)) {
      throw new GitHubApiError("GitHub API returned an unexpected response.");
    }
    return data.map(parseRepository);
  }

  async getRepository(
    owner: string,
    repo: string,
  ): Promise<RepositoryDetails> {
    const data = asRecord(
      await this.request(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`,
      ),
    );
    return {
      ...parseRepository(data),
      created_at: nullableString(data, "created_at"),
      pushed_at: nullableString(data, "pushed_at"),
      open_issues_count: requiredNumber(data, "open_issues_count"),
      visibility: nullableString(data, "visibility"),
    };
  }

  async listRepositoryIssues(
    owner: string,
    repo: string,
    state: "open" | "closed" | "all",
    pagination: Pagination,
  ): Promise<IssueSummary[]> {
    const data = await this.request(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/issues`,
      pagination,
      { state },
    );
    if (!Array.isArray(data)) {
      throw new GitHubApiError("GitHub API returned an unexpected response.");
    }

    return data
      .filter((item) => isRecord(item) && !("pull_request" in item))
      .map(parseIssue);
  }

  async listRepositoryPullRequests(
    owner: string,
    repo: string,
    state: "open" | "closed" | "all",
    pagination: Pagination,
  ): Promise<PullRequestSummary[]> {
    const data = await this.request(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls`,
      pagination,
      { state },
    );
    if (!Array.isArray(data)) {
      throw new GitHubApiError("GitHub API returned an unexpected response.");
    }
    return data.map(parsePullRequest);
  }

  private async request(
    path: string,
    pagination?: Pagination,
    extraParams: Record<string, string> = {},
  ): Promise<unknown> {
    const url = new URL(path, API_BASE_URL);
    if (pagination) {
      url.searchParams.set("page", String(pagination.page));
      url.searchParams.set("per_page", String(pagination.perPage));
    }
    for (const [key, value] of Object.entries(extraParams)) {
      url.searchParams.set(key, value);
    }

    const headers: Record<string, string> = {
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "github-mcp-server/1.0",
    };
    if (this.token) {
      headers.Authorization = `Bearer ${this.token}`;
    }

    let response: Response;
    try {
      response = await this.fetcher(url, {
        method: "GET",
        headers,
        redirect: "error",
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch {
      throw new GitHubApiError("GitHub API request failed or timed out.");
    }

    if (!response.ok) {
      throw new GitHubApiError(
        `GitHub API request failed with status ${response.status}.`,
      );
    }

    try {
      return await response.json();
    } catch {
      throw new GitHubApiError("GitHub API returned an unexpected response.");
    }
  }
}
