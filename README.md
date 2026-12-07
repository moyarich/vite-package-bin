# Vite Plugin Package Bin

Build installable Node.js command-line tools with Vite. Declare your commands in `package.json`, point the plugin at their source files, and get executable bundles at the paths npm expects.

## Features

- Build one independent bundle per CLI command.
- Use explicit source mappings or discover TypeScript entry points automatically.
- Support object and string forms of `package.json#bin`.
- Write `.mjs`, `.cjs`, or ESM `.js` files to declared destinations.
- Copy shell scripts without bundling them.
- Add Node.js shebangs and executable permissions, and validate the resulting files.

## Installation

Requires Node.js 22.12.0 or newer and Vite 8.3.1 or newer. The documentation playground requires Node.js 24.11.0 or newer.

The package is configured for GitHub Packages. Add the following to your project's `.npmrc`:

```ini
@moyarich:registry=https://npm.pkg.github.com
//npm.pkg.github.com/:_authToken=${NODE_AUTH_TOKEN}
```

Set `NODE_AUTH_TOKEN` to a GitHub token with package read access in your environment. Do not commit the token itself.

Once the package is published, install it as a development dependency:

```sh
npm install -D @moyarich/vite-plugin-package-bin vite typescript
```

## Quick start

### 1. Declare your executable

In your application's `package.json`, include:

```json
{
  "name": "@example/hello-cli",
  "version": "1.0.0",
  "type": "module",
  "bin": {
    "hello": "./dist/bin/hello.mjs"
  },
  "files": ["dist"],
  "scripts": {
    "build": "vite build"
  }
}
```

### 2. Write the command

Create `src/cli/hello.ts`:

```ts
const name = process.argv[2] ?? "world";
console.log(`Hello, ${name}!`);
```

### 3. Configure Vite

Create `vite.config.ts`:

```ts
import { defineConfig } from "vite";
import { packageBinBuild } from "@moyarich/vite-plugin-package-bin";

export default defineConfig({
  plugins: [
    packageBinBuild({
      emptyOutDir: true,
      outDir: "dist/bin",
      sources: {
        hello: "src/cli/hello.ts",
      },
    }),
  ],
});
```

### 4. Build and try it

```sh
npm run build
node dist/bin/hello.mjs Ada
# Hello, Ada!
npm pack --dry-run
```

After installing or publishing your CLI package, npm exposes the declared `hello` command. The plugin itself is build tooling, not a CLI executable.

## Multiple commands

Add each command and its destination to `package.json#bin`:

```json
{
  "bin": {
    "hello": "./dist/bin/hello.mjs",
    "check-dist": "./dist/bin/check-dist.cjs",
    "setup": "./dist/bin/setup.sh"
  }
}
```

Then map the commands to their sources:

```ts
packageBinBuild({
  emptyOutDir: true,
  outDir: "dist/bin",
  sources: {
    hello: "src/cli/hello.ts",
    "check-dist": "src/cli/check-dist.ts",
    setup: "src/cli/setup.sh",
  },
});
```

Shell scripts must include their own shebang, such as `#!/usr/bin/env bash`. Each Node command is bundled separately.

## Automatic discovery

When command names match source basenames, omit `sources` and optionally narrow discovery:

```ts
packageBinBuild({
  emptyOutDir: true,
  outDir: "dist/bin",
  entries: [
    { pattern: "src/cli/**/*.ts" },
    { pattern: "src/cli/**/*.sh", bin: "./dist/bin/{name}.sh" },
  ],
});
```

The default Node discovery pattern expects `./<outDir>/{name}.mjs`. Use explicit mappings for custom output names, extensions or paths. Ambiguous matches fail the build rather than silently selecting a source.

## Configuration

| Option        | Default                        | Purpose                                                                                      |
| ------------- | ------------------------------ | -------------------------------------------------------------------------------------------- |
| `sources`     | —                              | Map command names to exact source paths.                                                     |
| `entries`     | TypeScript and shell discovery | Configure source globs and destination templates.                                            |
| `emptyOutDir` | Required                       | Choose whether to clean the output directory before building.                                |
| `outDir`      | `bin`                          | Set the default output directory and cleanup target.                                         |
| `target`      | `node24`                       | Set the Node.js build target.                                                                |
| `external`    | `[]`                           | Leave additional dependencies outside the bundle.                                            |
| `sourcemap`   | `false`                        | Generate source maps.                                                                        |
| `minify`      | `false`                        | Minify Node bundles.                                                                         |
| `validate`    | `true`                         | Check that declared executables exist, have executable permissions and start with a shebang. |

## Important behavior

- Output paths come from the manifest. Use `.mjs` for ESM or `.cjs` for CommonJS; `.js` output is ESM and should be used with `"type": "module"`.
- Each executable has its own bundle; shared chunks are not generated between commands.
- Imports beginning with `node:` are externalized automatically. List other runtime dependencies in `external` when they should remain installed separately.
- With `emptyOutDir: true`, the configured output directory is removed before building. Use a dedicated generated directory, never a source directory. All bin destinations must be inside that directory.
- Shell scripts need a compatible shell on the target machine.

## More examples and documentation

- [Single-command and multi-command examples](packages/vite-plugin-package-bin/tests/fixtures/README.md)
- [Getting started](docs/01-getting-started/page.mdx)
- [Building package bins](docs/02-guides/01-building-package-bins/page.mdx)
- [API reference](docs/03-reference/01-package-bin-build/page.mdx)

The default bundle target remains `node24`. Set `target: "node22"` for Node.js 22 consumers; source APIs and bundled dependencies must also support that runtime.

## Development

From the repository root:

```sh
npm ci
npm run build
npm run typecheck
npm test
```

The MoyaForge documentation playground is generated from `docs/`:

```sh
npm run setup:playground
npm run dev:playground
```

Run `npm run build:playground` to build the documentation site.

## License

[MIT](LICENSE)
