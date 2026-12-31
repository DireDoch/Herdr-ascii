// A throwaway git repo for the tests: real git, none of the person's own settings.
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

const ENV = {
  PATH: process.env.PATH, HOME: "/nonexistent", LC_ALL: "C", GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1", GIT_EDITOR: "true",
  GIT_AUTHOR_NAME: "Ada", GIT_AUTHOR_EMAIL: "ada@example.com", GIT_COMMITTER_NAME: "Ada", GIT_COMMITTER_EMAIL: "ada@example.com",
};

export function repo(t) {
  const base = mkdtempSync(join(tmpdir(), "herdr-ascii-git-")), dir = join(base, "repo");
  mkdirSync(dir);
  t.after(() => rmSync(base, { recursive: true, force: true }));
  let clock = 1_700_000_000;
  // Runs a command the way the panel does: code and output, never a throw.
  const run = (args, { cwd = dir, cmd = "git", input } = {}) => {
    clock += 60;
    const env = { ...ENV, GIT_AUTHOR_DATE: `${clock} +0000`, GIT_COMMITTER_DATE: `${clock} +0000` };
    try { return { code: 0, stdout: execFileSync(cmd, args, { cwd, env, input, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"], maxBuffer: 1 << 26 }) }; }
    catch (e) { return { code: e.status ?? -1, stdout: e.stdout ?? "", stderr: e.stderr ?? "" }; }
  };
  const git = (...args) => {
    const r = run(args);
    if (r.code) throw new Error(`git ${args.join(" ")}: ${r.stderr}`);
    return r.stdout.trim();
  };
  git("init", "-q", "-b", "main");
  return {
    base, dir, run, git,
    write: (path, text) => { mkdirSync(dirname(join(dir, path)), { recursive: true }); writeFileSync(join(dir, path), text); },
    // An empty commit with exactly these parents; moves no branch.
    commit: (subject, ...parents) => git("commit-tree", "-m", subject, ...parents.flatMap((p) => ["-p", p]), git("write-tree")),
  };
}
