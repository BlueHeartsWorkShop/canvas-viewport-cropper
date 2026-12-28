# 릴리스

[English](./releasing.md) | 한국어 · [README](../README.ko.md)

관리자용 문서입니다. 릴리스는 npm Trusted Publishing(OIDC)을 사용하며 저장소에 **npm 토큰을 보관하지 않습니다**.

## 최초 1회 설정

1. **첫 배포.** Trusted publisher는 npm에 이미 존재하는 패키지에만 연결할 수 있습니다. 첫 버전은 로컬에서 2FA로 배포합니다.

   ```sh
   pnpm install --frozen-lockfile
   pnpm typecheck && pnpm test && pnpm build
   npm login
   npm publish --access public
   git tag v0.1.0 && git push origin v0.1.0
   gh release create v0.1.0 --verify-tag --title v0.1.0 --notes "Initial release. See CHANGELOG.md."
   ```

2. **GitHub environment.** `npm` 이름의 environment를 만듭니다(Settings → Environments). 필요하면 `main`으로 제한하고 승인자를 지정합니다.

3. **Trusted publisher 등록.** 최신 npm CLI(`npm install -g npm@latest`)에서 실행합니다.

   ```sh
   npm trust github canvas-viewport-cropper --file release.yml --repo BlueHeartsWorkShop/canvas-viewport-cropper --env npm --allow-publish -y
   ```

   `package.json`의 `repository.url`은 `git+https://github.com/BlueHeartsWorkShop/canvas-viewport-cropper.git`로 유지해야 합니다.

4. **GitHub Pages.** Settings → Pages → Source를 **GitHub Actions**로 설정합니다.

## 릴리스 절차

1. `package.json`의 `version`을 올립니다.
2. `CHANGELOG.md`와 `CHANGELOG.ko.md`의 `Unreleased` 항목을 `## [x.y.z] - YYYY-MM-DD`로 옮기고 링크 참조를 갱신합니다.
3. `main`에 병합하고 CI 통과를 확인합니다.
4. **Dry run:** Actions → **Release** → `publish`를 끈 채 실행하거나:

   ```sh
   gh workflow run release.yml --ref main -f publish=false
   ```

   타입 검사, 테스트, 빌드, ESM/CJS 스모크 테스트, 변경 이력 섹션 확인 후 `npm publish --dry-run`을 실행합니다. 해당 버전이 아직 npm에 없어야 합니다.
5. **실제 배포:**

   ```sh
   gh workflow run release.yml --ref main -f publish=true
   ```

   provenance와 함께 배포하고 `vx.y.z` 태그를 push한 뒤 `CHANGELOG.md` 섹션으로 GitHub release를 만듭니다. `main`이 아니거나 태그가 이미 있으면 거부됩니다.

Provenance는 공개 저장소에서만 동작합니다.

## 릴리스가 실패하면

- **"Publish to npm" 이전:** 수정 후 다시 실행합니다.
- **배포 이후**(태그·release 단계): 재실행하지 마세요. npm 버전은 재사용할 수 없습니다. 배포한 커밋에서 빠진 태그와 release를 직접 만듭니다.
- **배포 시 인증 오류:** trusted publisher의 저장소, 워크플로 파일명, environment가 정확히 일치하는지 확인합니다.

## 데모 배포

`.github/workflows/pages.yml`이 데모를 빌드해 `demo/dist`를 <https://blueheartsworkshop.github.io/canvas-viewport-cropper/>에 배포합니다. `src/**`, `demo/**`, `package.json`, `pnpm-lock.yaml`, 워크플로 파일이 바뀐 `main` push에서 실행됩니다. 수동 실행:

```sh
gh workflow run pages.yml --ref main
```
