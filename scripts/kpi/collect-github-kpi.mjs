#!/usr/bin/env node
// Collects GitHub history (commits/PRs/reviews/issues/releases) and prints
// the KPI summary described in docs/TEAM_KPI_METRICS.md.
//
// Usage:
//   GITHUB_TOKEN=xxxx node scripts/kpi/collect-github-kpi.mjs \
//     --owner flexday2022 --repo front-pos-app-release-dev --since 2026-06-01
//
// Requires Node 18+ (built-in fetch).

const args = parseArgs(process.argv.slice(2));
const owner = args.owner ?? process.env.GITHUB_OWNER;
const repo = args.repo ?? process.env.GITHUB_REPO;
const since = args.since ? new Date(args.since) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
const token = process.env.GITHUB_TOKEN;

if (!owner || !repo) {
  console.error("Usage: node collect-github-kpi.mjs --owner <owner> --repo <repo> [--since YYYY-MM-DD]");
  process.exit(1);
}
if (!token) {
  console.error("GITHUB_TOKEN env var is required (repo read scope).");
  process.exit(1);
}

const API = "https://api.github.com";
const headers = {
  Authorization: `Bearer ${token}`,
  Accept: "application/vnd.github+json",
  "X-GitHub-Api-Version": "2022-11-28",
};

async function getAllPages(path) {
  const results = [];
  let url = `${API}${path}${path.includes("?") ? "&" : "?"}per_page=100`;
  while (url) {
    const res = await fetch(url, { headers });
    if (!res.ok) throw new Error(`${res.status} ${res.statusText} for ${url}`);
    results.push(...(await res.json()));
    const link = res.headers.get("link");
    const next = link?.split(",").find((s) => s.includes('rel="next"'));
    url = next ? next.split(";")[0].trim().slice(1, -1) : null;
  }
  return results;
}

function daysBetween(a, b) {
  return (new Date(b) - new Date(a)) / (1000 * 60 * 60 * 24);
}

function median(nums) {
  if (!nums.length) return 0;
  const sorted = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

async function main() {
  const [commits, pulls, issuesRaw, releases] = await Promise.all([
    getAllPages(`/repos/${owner}/${repo}/commits?since=${since.toISOString()}`),
    getAllPages(`/repos/${owner}/${repo}/pulls?state=all`),
    getAllPages(`/repos/${owner}/${repo}/issues?state=all&since=${since.toISOString()}`),
    getAllPages(`/repos/${owner}/${repo}/releases`),
  ]);

  const pullsInWindow = pulls.filter((p) => new Date(p.created_at) >= since);
  const mergedInWindow = pullsInWindow.filter((p) => p.merged_at);
  const issues = issuesRaw.filter((i) => !i.pull_request); // exclude PRs returned by issues endpoint

  // Per-author commit counts
  const commitsByAuthor = {};
  for (const c of commits) {
    const login = c.author?.login ?? c.commit.author?.name ?? "unknown";
    commitsByAuthor[login] = (commitsByAuthor[login] ?? 0) + 1;
  }

  // Lead time per merged PR (created -> merged), in days
  const leadTimes = mergedInWindow.map((p) => daysBetween(p.created_at, p.merged_at));

  // PR size + author throughput
  const prsByAuthor = {};
  for (const p of pullsInWindow) {
    const login = p.user?.login ?? "unknown";
    prsByAuthor[login] = (prsByAuthor[login] ?? 0) + 1;
  }

  // Change failure heuristic: merged PR whose title/branch signals a hotfix/revert
  const hotfixPattern = /hotfix|revert/i;
  const failurePRs = mergedInWindow.filter(
    (p) => hotfixPattern.test(p.title) || hotfixPattern.test(p.head?.ref ?? "")
  );
  const changeFailureRate = mergedInWindow.length ? failurePRs.length / mergedInWindow.length : 0;

  // Review participation: fetch reviews only for PRs updated within window (bounded cost)
  const reviewCounts = {};
  const reviewedPRs = new Set();
  for (const p of pullsInWindow.slice(0, 50)) {
    const reviews = await getAllPages(`/repos/${owner}/${repo}/pulls/${p.number}/reviews`);
    if (reviews.length) reviewedPRs.add(p.number);
    for (const r of reviews) {
      const login = r.user?.login ?? "unknown";
      reviewCounts[login] = (reviewCounts[login] ?? 0) + 1;
    }
  }
  const reviewParticipationRate = pullsInWindow.length ? reviewedPRs.size / pullsInWindow.length : 0;

  // Issues
  const closedIssues = issues.filter((i) => i.state === "closed");
  const issueResolutionRate = issues.length ? closedIssues.length / issues.length : 0;
  const incidentIssues = issues.filter((i) => i.labels.some((l) => /incident|bug/i.test(l.name ?? l)));
  const mttrDays = median(
    incidentIssues.filter((i) => i.closed_at).map((i) => daysBetween(i.created_at, i.closed_at))
  );

  // Deployment frequency (releases within window)
  const releasesInWindow = releases.filter((r) => new Date(r.created_at) >= since);
  const windowDays = daysBetween(since, new Date());
  const deployFrequencyPerWeek = windowDays > 0 ? (releasesInWindow.length / windowDays) * 7 : 0;

  console.log(`\n=== KPI summary: ${owner}/${repo} since ${since.toISOString().slice(0, 10)} ===\n`);

  console.log("[Delivery]");
  console.log(`  Merged PRs: ${mergedInWindow.length}`);
  console.log(`  Lead time for changes (median, days): ${median(leadTimes).toFixed(2)}`);
  console.log(`  Deployment frequency (releases/week): ${deployFrequencyPerWeek.toFixed(2)}`);
  console.log(`  Median PR size (additions+deletions): ${median(
    mergedInWindow.map((p) => (p.additions ?? 0) + (p.deletions ?? 0))
  ).toFixed(0)}`);

  console.log("\n[Stability]");
  console.log(`  Change failure rate: ${(changeFailureRate * 100).toFixed(1)}%`);
  console.log(`  MTTR for incident/bug issues (median, days): ${mttrDays.toFixed(2)}`);

  console.log("\n[Collaboration]");
  console.log(`  Review participation rate: ${(reviewParticipationRate * 100).toFixed(1)}%`);
  console.log("  Reviews given by author:");
  for (const [login, count] of Object.entries(reviewCounts).sort((a, b) => b[1] - a[1])) {
    console.log(`    ${login}: ${count}`);
  }

  console.log("\n[Issue management]");
  console.log(`  Issues created: ${issues.length}, closed: ${closedIssues.length}`);
  console.log(`  Issue resolution rate: ${(issueResolutionRate * 100).toFixed(1)}%`);

  console.log("\n[Per-author throughput]");
  console.log("  Commits:");
  for (const [login, count] of Object.entries(commitsByAuthor).sort((a, b) => b[1] - a[1])) {
    console.log(`    ${login}: ${count}`);
  }
  console.log("  PRs opened:");
  for (const [login, count] of Object.entries(prsByAuthor).sort((a, b) => b[1] - a[1])) {
    console.log(`    ${login}: ${count}`);
  }
}

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i].startsWith("--")) {
      out[argv[i].slice(2)] = argv[i + 1];
      i += 1;
    }
  }
  return out;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
