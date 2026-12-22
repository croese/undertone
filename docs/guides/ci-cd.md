# CI/CD and the Git workflow

## 1. What it does
The same checks run on your machine (git hooks) and on GitHub (Actions), and tagged versions become GitHub
Releases with a runnable zip. Rules: PLAN §10a. Pipeline diagram: [ARCHITECTURE §7](../ARCHITECTURE.md#7-build--delivery-pipeline).

## 2. How it works
**One gate, `npm run check`** = `lint` → `format:check` → `typecheck` → `test` (with coverage thresholds) → `build`.

**Local hooks** ([`.husky/`](../../.husky/), installed by `npm install` through the `prepare` script):
- `pre-commit`: lint-staged (ESLint --fix + Prettier on staged files, config in `.lintstagedrc.json`), then
  `typecheck`, then `vitest related` for staged source files. A few seconds.
- `commit-msg`: commitlint enforces Conventional Commits (`feat(midi): …`, `fix: …`, `docs: …`).
- `pre-push`: the full `npm run check`, then `npm run test:e2e` (needs `npx playwright install chromium` once).

**CI** ([`.github/workflows/ci.yml`](../../.github/workflows/ci.yml)) on pushes to `main`, every PR into `main`
(new pushes to a PR branch re-run it), and manual runs (Actions → CI → Run workflow, for a branch without a PR).
PR branches aren't also triggered by `push`, so each commit runs CI once.
Four parallel jobs: **quality** (lint, format, typecheck), **unit** (tests + coverage artifact), **build**
(`dist/` artifact: download it from the run page to try any branch), and **e2e** (Playwright in Chromium; the
browser is cached by Playwright version, and the report is uploaded when a test fails). e2e is split across three
runners: each `e2e shard N` job runs a third of the tests (`playwright test --shard=N/3`) and uploads its own
`playwright-report-N`. A last job, `e2e`, passes only if every shard did; it's the required check. Node comes from
`.nvmrc`; `npm ci` with npm caching; older runs on the same branch are cancelled.

**Release** ([`.github/workflows/release.yml`](../../.github/workflows/release.yml)) on a `v*` tag: `npm run check` and the e2e tests
→ zip `dist/` + `HOW-TO-RUN.txt` + licenses → `gh release create` with notes from the matching CHANGELOG section.
Tags with a hyphen (`v0.0.1-test`) become pre-releases. Only this job gets `contents: write`.

To release a merged milestone:
```sh
git switch main && git pull
git tag v0.1.0 && git push origin v0.1.0
```

**Hosting (Vercel).** The app is a static site with all progress in the browser, so any static host works.
Vercel's GitHub integration (set up once in Vercel's dashboard; no tokens in the repo) builds every push:
- **Production** deploys from `main`, to <https://undertone.ethas.net/>: a subdomain of the user's domain, set in
  Vercel → Settings → Domains, with DNS pointing at Vercel. <https://undertone-rho.vercel.app/> still serves the
  same build.
- **Previews:** each PR gets its own URL, posted on the PR. By default only people signed in to the Vercel
  account can open them.
- [`vercel.json`](../../vercel.json): `npm ci`, `npm run build`, serve `dist/`; any path that isn't a file
  rewrites to `index.html` (browser routing, so reloading `/settings` works); hashed `/assets/*` are cached for
  a year. Node comes from `engines.node` in `package.json`.
- Vercel doesn't run the tests; CI does, and `main` only changes through PRs that passed it.
- **Progress belongs to an address.** IndexedDB is kept per origin, so localhost, each preview URL and the
  production URL each have their own progress. To move it, download a backup on one and restore it on the
  other (Settings). Do that before redirecting an old address to a new one.

## 3. Why it's built this way
Same scripts everywhere means "passes locally" equals "passes in CI". Releases rebuild from a clean checkout
with checks, so nothing ships that skipped tests.

## 4. Tools
- **husky** (git hooks in the repo), **lint-staged** (run tools on staged files only), **commitlint**.
- **GitHub Actions**: `concurrency` (cancel superseded runs), `permissions` (least privilege per job),
  `actions/upload-artifact`.
- Hooks run in a plain shell: if Node is managed by asdf/nvm and a GUI git client can't find `npx`, add the
  version-manager setup to `~/.config/husky/init.sh`.
- **Dependabot** (`.github/dependabot.yml`) opens weekly update PRs for npm packages and Actions, with minor and
  patch updates grouped into one PR. It skips TypeScript major versions until typescript-eslint supports them;
  to block another package, add an entry under `ignore` and log why in DECISIONS.md.

## 5. Changing it safely
- Add a check: add an npm script, call it from `check`, and add a CI step. Keep them in sync.
- Never commit with `--no-verify` (PLAN §10a).
- **Recommended:** protect `main` in GitHub → Settings → Branches: require a PR and the `quality`, `unit` and
  `build` checks, and now `e2e` too.
- To change the number of e2e shards, edit the `shard` list in `ci.yml`; the total follows it. Leave the `e2e` job's
  name alone, as the rule on `main` requires it.

## 6. Try it yourself
- Add a bundle-size report: a CI step after `build` that prints `du -sh dist/assets/*` to the job summary
  (`>> $GITHUB_STEP_SUMMARY`).
