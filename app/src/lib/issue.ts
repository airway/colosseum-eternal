import { sha256 } from "@noble/hashes/sha256";

export const MAX_ISSUE_URL = 128;
export const MAX_TITLE = 96;
export const MAX_WORK_URL = 128;

export type ParsedIssue = {
  owner: string;
  repo: string;
  number: string;
  canonical: string;
};

function stripToPath(raw: string): string {
  const lower = raw.trim().toLowerCase();
  const withoutHash = lower.split("#")[0] ?? "";
  const withoutQuery = withoutHash.split("?")[0] ?? "";
  return withoutQuery.replace(/\/+$/, "");
}

function isGithubName(name: string): boolean {
  if (name.length === 0 || name.length > 100) return false;
  if (!/^[a-z0-9]/.test(name) || !/[a-z0-9]$/.test(name)) return false;
  return /^[a-z0-9._-]+$/.test(name);
}

function isIssueNumber(n: string): boolean {
  return n.length > 0 && n.length <= 10 && /^[0-9]+$/.test(n) && n !== "0";
}

export function normalizeIssueUrl(raw: string): string {
  const url = stripToPath(raw);
  const prefix = "https://github.com/";
  if (!url.startsWith(prefix)) {
    throw new Error("Use a public GitHub issue URL.");
  }
  const parts = url.slice(prefix.length).split("/");
  if (parts.length !== 4 || parts[2] !== "issues") {
    throw new Error("URL must look like https://github.com/{owner}/{repo}/issues/{n}");
  }
  const [owner, repo, , number] = parts;
  if (!isGithubName(owner) || !isGithubName(repo) || !isIssueNumber(number)) {
    throw new Error("Owner, repo, or issue number is invalid.");
  }
  const canonical = `https://github.com/${owner}/${repo}/issues/${number}`;
  if (canonical.length > MAX_ISSUE_URL) {
    throw new Error("Issue URL is too long.");
  }
  return canonical;
}

export function normalizeWorkUrl(raw: string): string {
  const url = stripToPath(raw);
  const prefix = "https://github.com/";
  if (!url.startsWith(prefix)) {
    throw new Error("Use a public GitHub pull request URL.");
  }
  const parts = url.slice(prefix.length).split("/");
  if (parts.length !== 4 || parts[2] !== "pull") {
    throw new Error("URL must look like https://github.com/{owner}/{repo}/pull/{n}");
  }
  const [owner, repo, , number] = parts;
  if (!isGithubName(owner) || !isGithubName(repo) || !isIssueNumber(number)) {
    throw new Error("Owner, repo, or pull number is invalid.");
  }
  const canonical = `https://github.com/${owner}/${repo}/pull/${number}`;
  if (canonical.length > MAX_WORK_URL) {
    throw new Error("Pull request URL is too long.");
  }
  return canonical;
}

export function hashIssue(canonicalUrl: string): Uint8Array {
  return sha256(new TextEncoder().encode(canonicalUrl));
}

export function parseIssue(raw: string): ParsedIssue {
  const canonical = normalizeIssueUrl(raw);
  const parts = canonical.slice("https://github.com/".length).split("/");
  return { owner: parts[0], repo: parts[1], number: parts[3], canonical };
}

export async function fetchIssueTitle(raw: string): Promise<string | null> {
  try {
    const parsed = parseIssue(raw);
    const res = await fetch(
      `https://api.github.com/repos/${parsed.owner}/${parsed.repo}/issues/${parsed.number}`,
      { headers: { Accept: "application/vnd.github+json" } },
    );
    if (!res.ok) return null;
    const json = (await res.json()) as { title?: string };
    return json.title?.slice(0, MAX_TITLE) ?? null;
  } catch {
    return null;
  }
}
