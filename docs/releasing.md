# Releasing

English | [한국어](./releasing.ko.md) · [README](../README.md)

For maintainers. Releases use npm Trusted Publishing (OIDC): the repository stores **no npm token**.

## One-time setup

1. **First publish.** A trusted publisher can only be attached to a package that already exists on npm. Publish the first version from your machine with 2FA:

   ```sh
   pnpm install --frozen-lockfile
   pnpm typecheck && pnpm test && pnpm build
   npm login
   npm publish --access public
   git tag v0.1.0 && git push origin v0.1.0
   gh release create v0.1.0 --verify-tag --title v0.1.0 --notes "Initial release. See CHANGELOG.md."
   ```

2. **GitHub environment.** Create an environment named `npm` (Settings → Environments). Restrict it to `main` and add required reviewers if you want an approval gate.

3. **Trusted publisher.** With a recent npm CLI (`npm install -g npm@latest`):

   ```sh
   npm trust github canvas-viewport-cropper --file release.yml --repo BlueHeartsWorkShop/canvas-viewport-cropper --env npm --allow-publish -y
   ```

   `repository.url` in `package.json` must stay `git+https://github.com/BlueHeartsWorkShop/canvas-viewport-cropper.git`.

4. **GitHub Pages.** Settings → Pages → Source: **GitHub Actions**.

## Cutting a release

1. Update `version` in `package.json`.
2. Move the `Unreleased` entries to `## [x.y.z] - YYYY-MM-DD` in `CHANGELOG.md` and `CHANGELOG.ko.md`, and update the link references.
3. Merge to `main` and wait for CI.
4. **Dry run:** Actions → **Release** → Run workflow with `publish` unchecked, or:

   ```sh
   gh workflow run release.yml --ref main -f publish=false
   ```

   It runs type check, tests, builds, the ESM/CJS smoke test, checks the changelog section, and runs `npm publish --dry-run`. The version must not already be on npm.
5. **Live publish:**

   ```sh
   gh workflow run release.yml --ref main -f publish=true
   ```

   It publishes with provenance, pushes the `vx.y.z` tag, and creates the GitHub release from the `CHANGELOG.md` section. Live runs are rejected outside `main` or if the tag exists.

Provenance requires a public repository.

## If a release fails

- **Before "Publish to npm":** fix and rerun.
- **After publishing** (tag or release step): do not rerun; npm versions cannot be reused. Create the missing tag and release by hand from the published commit.
- **Authentication error at publish:** check that the trusted publisher's repository, workflow file name, and environment match exactly.

## Demo deployment

`.github/workflows/pages.yml` builds the demo and deploys `demo/dist` to <https://blueheartsworkshop.github.io/canvas-viewport-cropper/>. It runs on pushes to `main` that touch `src/**`, `demo/**`, `package.json`, `pnpm-lock.yaml`, or the workflow itself. Run it manually with:

```sh
gh workflow run pages.yml --ref main
```
