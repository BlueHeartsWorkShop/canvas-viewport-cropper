# Contributing to canvas-viewport-cropper

Thank you for your interest in contributing!

## Development Setup

Requirements: Node.js 20+ and `pnpm`.

```sh
pnpm install
pnpm dev          # Start interactive demo
pnpm typecheck    # Strict TypeScript check
pnpm test         # Run Vitest unit tests
pnpm build        # Build ESM + CJS + DTS bundles
pnpm build:demo   # Build static demo bundle
```

## Guidelines

- **Zero runtime dependencies**: Do not add entries to `dependencies` in `package.json`.
- **Strict TypeScript**: Keep `strict`, `noUncheckedIndexedAccess`, and `exactOptionalPropertyTypes` passing with zero errors.
- **Tests**: Add or update Vitest tests under `tests/` for every bug fix or behavior change.
- **Bilingual docs**: When public APIs change, update both English and Korean docs (`README.md`, `README.ko.md`, and relevant `docs/*.md` / `docs/*.ko.md`).
- **Pull requests**: Keep PRs focused, reference related issues, and make sure CI passes.

## License

By contributing, you agree that your contributions will be licensed under the [MIT License](./LICENSE).
