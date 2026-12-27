# Superpowers for DeepSeek Harness (DSH)

This bundle targets **DSH 0.4.x** (`engines.dsh: ^0.4.0-rc.1`) and brings the
Superpowers skill library to DSH with Claude Code-style namespaced skills:

- **Every skill is registered as `/superpowers-<name>`.** Type `/` and pick
  `superpowers-brainstorming`, or type `/superpowers-brainstorming` directly.
  The model loads the same name with the `skill` tool when a task matches.
- **The `using-superpowers` bootstrap is always present.** It is added as a
  prompt section so a fresh session knows to check for and use skills before
  acting. This costs prompt tokens in every session.
- **No parent `/superpowers` command is required.** Claude Code does not need
  one either: the plugin bootstraps at session start, and skills auto-trigger
  from their descriptions. The `/superpowers-<name>` form is only the manual
  entry point.

## Why `-` and not `:` or `_`

DSH skill names allow lowercase letters, digits, and `-`. They reject `:` and
`_`, so `superpowers:brainstorming` cannot be a DSH skill name. The bundle uses
`superpowers-brainstorming` as the closest legal form and applies it to both the
`/` gesture and the model's `skill` tool. An underscore alias would need a
separate command shim and would add a second entry for every skill, so this
bundle keeps one exact name per skill.

## Install

DSH installs this bundle from a **local directory**. The directory must sit
beside the repository's `skills/` directory.

1. Clone the `dsh` branch (or use an existing checkout of it):

   ```bash
   git clone --branch dsh https://github.com/Simolx/superpowers.git
   ```

2. Open **Plugins** in DSH, choose **Add plugin**, and paste the absolute path to
   the clone's `.dsh-plugin` directory:

   ```text
   /absolute/path/superpowers/.dsh-plugin
   ```

3. Click **Install** and approve the Host plugin installation.
4. Confirm that the **Superpowers** row is enabled.
5. Open a new session and type `/superpowers-brainstorming`, or type `/` and pick
   a `superpowers-*` skill.

The Desktop app's **Plugins** page is the supported installer. `dsh plugin`
forwards its arguments to pnpm; for the managed `desktop` profile it does not
select a bundle, so use **Add plugin** instead of `dsh plugin add` on Desktop.

Do not install the GitHub URL directly. pnpm's `path:` install copies only the
`.dsh-plugin` subdirectory, so the sibling `skills/` directory is missing and
activation fails with `superpowers: no skills directory found.` Use the clone
plus local-directory install above.

### Update

```bash
cd superpowers
git pull
```

Then turn the **Superpowers** bundle off and on in **Plugins**, or restart DSH.
Skills are read at activation, so a plain `git pull` does not update a running
session. DSH refuses installing a bundle that is already installed; to switch to
another checkout or version, **Remove** the bundle first and then add it again.

### Remove

In **Plugins**, open the **Superpowers** bundle and choose **Remove**. The Git
clone is left in place. The install is per profile; repeat it for any other DSH
profile that should run Superpowers.

## Limitations

- The bootstrap is a system prompt section, so it is sent on every model request,
  not just once per session. It is stable and cache-friendly, but it is not free.
- DSH skill names cannot contain `:`. Skill bodies that say
  `superpowers:<name>` refer to the DSH skill named `superpowers-<name>`.
- Existing sessions keep the prompt they started with; use a new session to see
  the bootstrap and the updated catalog.
- Skills are read when the bundle activates. Editing a `SKILL.md` does not update
  a running session; reinstall the bundle or restart DSH to publish the change.
- The `standard`, `ptc`, and `cordis` presets mount `dsh-tool-skill`, so the
  catalog, `skill` tool, and `/superpowers-<name>` gesture work. The `minimal`
  and `chat` presets do not; they have no skill catalog, tool, or gesture.
- Disabling the bundle removes the skills and the prompt section together. It
  does not modify any user files.
