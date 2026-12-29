# Superpowers for DeepSeek Harness (DSH)

`.dsh-plugin/` is a DSH bundle. It makes the Superpowers skill library available
to DSH without copying skill files or editing the user's configuration, and
gives every skill a Claude Code-style `superpowers-` namespace.

## What it does

On activation the Host plugin:

1. Reads every `skills/*/SKILL.md` and registers it with DSH's skill registry
   under `/superpowers-<name>`. Each skill is user-invocable and
   model-invocable, so it appears in the `/` menu, the session skill catalog, and
   the `skill` tool.
2. Adds the `using-superpowers` bootstrap, plus
   `skills/using-superpowers/references/dsh-tools.md`, as a stable system prompt
   section. This makes a new session treat Superpowers as active before it acts.

It adds no parent `/superpowers` command: the prefixed skills are the only
user-facing slash entry points.

No network requests are made. The plugin reads only the skill files in this
checkout and keeps no session state.

## Does Claude Code require an explicit `/superpowers` command?

No. Claude Code does not need a parent `/superpowers` command to activate or use
the plugin:

- The plugin's SessionStart hook injects the `using-superpowers` bootstrap
  automatically at the start of every session.
- Plugin skills are model-invocable, so they auto-trigger when the task matches
  their descriptions.
- A human can also invoke a skill manually. Current Claude Code exposes skills
  with plain slash names such as `/brainstorming`; older releases had
  `/superpowers:brainstorm`-style commands, which were removed. See
  [Superpowers on the Claude Marketplace](https://claude.com/marketplace/plugins/superpowers).

DSH follows the same model: the bootstrap is always present, skills auto-trigger,
and `/superpowers-<name>` is only the manual path.

## Namespace choice

DSH skill names allow lowercase letters, digits, and `-`; they reject `:` and
`_`. The bundle therefore registers `superpowers-<name>` so one exact name works
for both the `/` gesture and the model's `skill` tool. An underscore alias would
require a separate command shim and a second menu entry per skill, so it is
intentionally not added.

## Install

The bundle is installed as a **local directory**, not as a package from the npm
registry. It must live beside the repository's `skills/` directory.

### Prerequisites

- **DSH 0.4.0-rc.2 or newer** (tested against DSH 0.4.0-rc.2). The bundle declares
  `engines.dsh: ^0.4.0-rc.2`, so DSH refuses to install or activate it on an
  incompatible runtime.
- DSH Desktop with the **Plugins** page, or the `dsh` CLI for another profile.
  The install applies to the current profile (`desktop` by default).
- Git and network access for the initial clone.
- No build step and no `npm install` are required for the bundle itself.

### 1. Clone the `dsh` branch

```bash
git clone --branch dsh https://github.com/Simolx/superpowers.git
cd superpowers
```

If you already have a checkout of the `dsh` branch, skip this step and use that
checkout's `.dsh-plugin` path. Substitute your fork's URL if you use a different
checkout.

### 2. Install the local `.dsh-plugin` directory

1. Open **Plugins** in DSH.
2. Choose **Add plugin**.
3. Paste the absolute path to the clone's `.dsh-plugin` directory, for example:

   ```text
   /Users/you/Projects/superpowers/.dsh-plugin
   ```

   On Windows, use the full path such as
   `C:\Users\you\Projects\superpowers\.dsh-plugin`.
4. Click **Install** and approve the Host plugin installation when DSH asks.
5. Confirm that the **Superpowers** row is enabled.

Install the `.dsh-plugin` directory itself, not the repository root. DSH links
the selected directory, and the plugin then reads the sibling `skills/`
directory from the clone.

For a non-Desktop profile, the CLI drives the same plugin manager. The local
path must be absolute:

```bash
dsh plugin --profile <profile> add /absolute/path/superpowers/.dsh-plugin
```

### 3. Verify

Open a new session and use either:

```text
/superpowers-brainstorming
```

or type `/` and pick any `superpowers-*` skill. A typical first check is to ask
the model to describe its superpowers, or to start a creative task and see
whether `superpowers-brainstorming` loads before code is written.

The Desktop app is the supported installer. `dsh plugin` forwards its arguments
to pnpm; for the managed `desktop` profile it does not select a bundle, so use
the **Plugins** page rather than `dsh plugin add` on Desktop.

### Do not install the GitHub URL directly

The Add plugin dialog also accepts Git addresses, and pnpm supports installing a
Git subdirectory with `path:` (see
[pnpm package sources](https://pnpm.io/package-sources)), for example:

```text
github:Simolx/superpowers#dsh&path:.dsh-plugin
```

That installs only the `.dsh-plugin` subdirectory into the profile store. The
sibling `skills/` directory is not part of that package, so the plugin fails at
activation with:

```text
superpowers: no skills directory found.
```

Use the clone plus local-directory install above until the bundle is made
self-contained or the repository root is declared as a DSH bundle.

### Update

```bash
cd superpowers
git pull
```

Then turn the **Superpowers** bundle off and on in **Plugins**, or restart DSH.
The linked files update on disk, but the running Host plugin is a loaded module;
toggling the bundle reloads it. Skills are read when the bundle activates, so a
plain `git pull` alone does not update a running session.

DSH refuses to install a bundle that is already installed (`already-installed`).
To switch to a different checkout or package source, **Remove** the bundle first
and then add it again.

### Remove

In **Plugins**, open the **Superpowers** bundle and choose **Remove**. This
uninstalls the linked package from the current profile; it does not delete the
Git clone.

Turning the bundle **Off** instead keeps the package installed while removing
the skills and bootstrap from the profile; turn it **On** again to restore them.

### Troubleshooting

- **No Superpowers row after Add plugin:** make sure the path ends in
  `.dsh-plugin` and contains `package.json` with `dsh.bundle.patch`, not the
  repository root or a copied subdirectory without `skills/`.
- **Activation fails with `superpowers: no skills directory found.`:** the
  installed copy lost the sibling `skills/` directory, usually because it was
  installed from a Git subdirectory or a packaged tarball. Reinstall from a full
  clone with **Add plugin** pointing at `.dsh-plugin`.
- **Skills missing in an existing session:** open a new session, or turn the
  bundle off and on in **Plugins**. The bootstrap and catalog are established per
  session; an already-running session may keep its earlier prompt.
- **`/superpowers` is not a command:** expected. There is no parent command; use
  `/superpowers-<name>`.
- **The `/` menu is empty of Superpowers skills:** the session's agent preset may
  not mount `dsh-tool-skill`; see the preset limitation below.
- **Install or activation refused as incompatible:** the running DSH version is
  outside the bundle's `engines.dsh` range (`^0.4.0-rc.2`). Upgrade DSH to 0.4.x
  or newer, or use a bundle revision that declares support for your runtime.

### Other profiles

The install is per profile. The Desktop **Plugins** page manages the `desktop`
profile; installing Superpowers for another profile requires that profile's own
plugin installation path. A bundle installed in `desktop` is not automatically
available in other profiles.

## Use

| Input | Result |
|---|---|
| `/` | Opens the skill menu; choose a `superpowers-*` skill |
| `/superpowers-<name>` | Invokes the skill, for example `/superpowers-brainstorming`; DSH injects its instructions for the next step |
| `skill` tool | The model loads `superpowers-<name>` when a task matches its description |

Skill bodies sometimes say `superpowers:<name>`; DSH names cannot contain a
colon, so use `superpowers-<name>` (for example,
`superpowers:writing-plans` → `superpowers-writing-plans`).

## Limitations

- **Prompt cost.** The bootstrap is a system prompt section, so it is sent with
  every model request. It is stable and cache-friendly, but it is not free.
- **New sessions.** Existing sessions keep the prompt they started with. Open a
  new session to receive the bootstrap and the current catalog.
- **Skills are read at activation.** Editing a `SKILL.md` does not update a
  running session; reinstall the bundle or restart DSH to publish the change.
- **Checkout layout.** The bundle expects the sibling `skills/` directory. It is
  an integration layer for this repository, not a standalone npm tarball.
- **Preset dependency.** The `standard`, `ptc`, and `cordis` presets mount
  `dsh-tool-skill`, so the catalog, `skill` tool, and `/superpowers-<name>`
  gesture work. The `minimal` and `chat` presets do not; they have no skill
  catalog, tool, or gesture, even though the bootstrap section is still injected.
- **Optional DSH tools.** The mapping covers the common actions (files, shell,
  search, subagents, task tracking, skills) and the current DSH 0.4 tool names.
  DSH-only tools such as Timeline, goals, schedules, worktrees, Team tasks,
  plugin management, and `cordis_inspect` are listed as optional extensions, not
  requirements.
