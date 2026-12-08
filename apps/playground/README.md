# Documentation playground

The playground serves the package's user documentation from the repository root `docs/` directory. It includes a complete install/build walkthrough, multi-command examples, source discovery, troubleshooting and API reference. Node CLI builds run locally, not in the browser.

## Local development

Requires Node.js 24.11.0 or newer for the MoyaForge documentation tooling. From the repository root, configure GitHub Packages authentication if needed and run:

```sh
npm ci
npm run dev:playground
```

The setup script initializes the MoyaForge playground on first use. To produce the static site:

```sh
npm run build:playground
```

Output is written to `apps/playground/dist`. The generated app and dependencies are not checked in. Edit the root `docs/` MDX pages to change the site; keep the published package's `docs/` pages in sync.
