import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import test from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const repoRoot = resolve(here, '../..')
const pluginDir = resolve(repoRoot, '.dsh-plugin')
const pluginEntry = resolve(pluginDir, 'index.js')

const EXPECTED_SKILLS = [
  'brainstorming',
  'diagnosing-superpowers',
  'dispatching-parallel-agents',
  'executing-plans',
  'finishing-a-development-branch',
  'receiving-code-review',
  'requesting-code-review',
  'subagent-driven-development',
  'systematic-debugging',
  'test-driven-development',
  'using-git-worktrees',
  'using-superpowers',
  'verification-before-completion',
  'writing-plans',
  'writing-skills',
]

const EXPECTED_DSH_SKILLS = EXPECTED_SKILLS.map(name => `superpowers-${name}`).sort()

function createContext() {
  const skills = []
  const commands = []
  const sections = []
  const disposers = []
  return {
    skills,
    commands,
    sections,
    disposers,
    ctx: {
      skills: {
        register(skill) {
          skills.push(skill)
          return () => {}
        },
      },
      commands: {
        register(definition) {
          commands.push(definition)
          return () => {}
        },
      },
      systemPrompt: {
        section(section) {
          sections.push(section)
          return () => {}
        },
      },
      effect(callback) {
        const dispose = callback()
        disposers.push(dispose)
        return dispose
      },
      logger: {
        warn() {},
      },
    },
  }
}

async function loadPlugin() {
  const url = `${pathToFileURL(pluginEntry).href}?test=${Date.now()}-${Math.random()}`
  return import(url)
}

test('bundle manifest declares a DSH patch, compatibility, and display resources', () => {
  const pkg = JSON.parse(readFileSync(resolve(pluginDir, 'package.json'), 'utf8'))
  assert.equal(pkg.name, 'dsh-superpowers')
  assert.equal(pkg.type, 'module')
  assert.equal(pkg.dsh.manifestVersion, 1)
  assert.equal(pkg.dsh.bundle.patch, './cordis.patch.yml')
  assert.ok(existsSync(resolve(pluginDir, pkg.dsh.bundle.patch)))
  assert.equal(pkg.engines.dsh, '^0.4.0-rc.2')
  assert.equal(typeof pkg.engines.node, 'string')
  assert.equal(pkg.icon, './icon.svg')
  assert.equal(pkg.exports['./icon'], './icon.svg')
  assert.equal(pkg.exports['./locale/*.json'], './locale/*.json')

  const patch = readFileSync(resolve(pluginDir, 'cordis.patch.yml'), 'utf8')
  assert.match(patch, /id: dsh-superpowers/u)
  assert.match(patch, /name: 'dsh-superpowers'/u)

  for (const locale of ['en', 'zh']) {
    const data = JSON.parse(readFileSync(resolve(pluginDir, `locale/${locale}.json`), 'utf8'))
    assert.equal(data.meta.title, 'Superpowers')
    assert.match(data.meta.description, /\/superpowers-brainstorming/u)
  }
})

test('icon is a self-contained 36px SVG without embedded resources', () => {
  const icon = readFileSync(resolve(pluginDir, 'icon.svg'), 'utf8')
  assert.match(icon, /width="36"/u)
  assert.match(icon, /height="36"/u)
  assert.match(icon, /viewBox="0 0 36 36"/u)
  for (const forbidden of ['<script', '<style', '<text', '<image', '<foreignObject']) {
    assert.equal(icon.includes(forbidden), false, `icon must not contain ${forbidden}`)
  }
})

test('plugin registers every Superpowers skill as a prefixed user- and model-invocable runtime skill', async () => {
  const { apply } = await loadPlugin()
  const fake = createContext()
  apply(fake.ctx)

  assert.deepEqual(fake.skills.map(skill => skill.name).sort(), EXPECTED_DSH_SKILLS)
  assert.ok(fake.skills.every(skill => skill.name.startsWith('superpowers-')))
  for (const skill of fake.skills) {
    assert.ok(skill.description.length > 0, `${skill.name} needs a description`)
    assert.ok(skill.content.length > 0, `${skill.name} needs content`)
    assert.equal(skill.content.startsWith('---'), false, `${skill.name} kept its frontmatter`)
    assert.equal(skill.path.endsWith('SKILL.md'), true)
    assert.equal(skill.resourceBase.kind, 'directory')
    assert.ok(existsSync(skill.resourceBase.path), `${skill.name} resource directory is missing`)
    assert.equal(skill.source, 'runtime')
    assert.equal(skill.provider, 'runtime')
    assert.deepEqual(skill.invocation, { modelInvocable: true, userInvocable: true })
  }
  assert.equal(fake.disposers.length, EXPECTED_SKILLS.length + 1)
})

test('bootstrap prompt section carries using-superpowers and the DSH tool mapping', async () => {
  const { apply } = await loadPlugin()
  const fake = createContext()
  apply(fake.ctx)

  assert.equal(fake.sections.length, 1)
  const [section] = fake.sections
  assert.equal(section.name, 'superpowers-bootstrap')
  assert.equal(section.interpolate, false)
  assert.match(section.retirement, /Superpowers bootstrap is no longer active/u)
  assert.match(section.text, /You have superpowers/u)
  assert.match(section.text, /already active/u)
  assert.match(section.text, /Below is the full content of your 'superpowers:using-superpowers' skill/u)
  assert.match(section.text, /For all other skills, use the `skill` tool/u)
  assert.match(section.text, /DeepSeek Harness \(DSH\) tool mapping/u)
  assert.match(section.text, /`apply_patch`/u)
  assert.match(section.text, /`todo_write`/u)
  assert.match(section.text, /`subagent`/u)
  assert.match(section.text, /`skill` tool/u)
  assert.match(section.text, /`cordis_inspect`/u)
  assert.match(section.text, /superpowers:writing-plans/u)
  assert.match(section.text, /superpowers-writing-plans/u)
  assert.match(section.text, /No parent `\/superpowers` command is required/u)
  assert.match(section.text, /If you were dispatched as a subagent/u)
})

test('namespaces every skill as /superpowers-<name> without a parent hub command', async () => {
  const { apply, inject } = await loadPlugin()
  assert.deepEqual(inject, ['skills', 'systemPrompt'])

  const fake = createContext()
  apply(fake.ctx)

  assert.equal(fake.commands.length, 0, 'the native prefixed skill gesture is the only slash entry point')
  assert.ok(fake.skills.every(skill => skill.invocation.userInvocable))
  assert.ok(fake.skills.some(skill => skill.name === 'superpowers-brainstorming'))
  assert.ok(fake.skills.every(skill => skill.name.startsWith('superpowers-')))
  const [section] = fake.sections
  assert.doesNotMatch(section.text, /(?:^|\s)\/superpowers(?=\s|$)/u)
  assert.match(section.text, /\/superpowers-writing-plans/u)
})

test('the installed tool-mapping reference exists and names the real DSH tools', () => {
  const mapping = readFileSync(
    resolve(repoRoot, 'skills/using-superpowers/references/dsh-tools.md'),
    'utf8',
  )
  for (const tool of [
    'read', 'write', 'edit', 'apply_patch', 'bash', 'grep', 'glob', 'web_search',
    'web_fetch', 'subagent', 'subagent_fork', 'subagent_claude_code', 'subagent_oar', 'send_message',
    'wait_agent', 'list_agents', 'interrupt_agent', 'job_list', 'job_output', 'job_kill',
    'terminal_open', 'terminal_send', 'terminal_read', 'terminal_list', 'terminal_signal',
    'terminal_close', 'user_terminal_list', 'user_terminal_read', 'todo_write',
    'timeline_tree', 'timeline_tasks', 'timeline_pull', 'timeline_read', 'timeline_reply',
    'skill', 'ask_user_question', 'present',
    'enter_worktree', 'exit_worktree', 'create_goal', 'schedule_create',
    'team_task_create', 'plugin_manager', 'cordis_inspect',
    'list_session', 'list_workspace', 'session_send_message', 'session_search',
    'document_render', 'lsp', 'list_mcp_resources', 'load_workspace_dependencies',
    'str_replace_editor', 'im_send',
  ]) {
    assert.match(mapping, new RegExp('`' + tool + '`'), `mapping is missing ${tool}`)
  }
  for (const removed of ['workflow', 'propose_action', 'create_worktree', 'cordis_inspect_list', 'cordis_inspect_query', 'working_directory']) {
    assert.equal(mapping.includes('`' + removed + '`'), false, `mapping still names removed tool ${removed}`)
  }
  assert.match(mapping, /`run_code`/u)
  assert.match(mapping, /action-card/u)
  assert.match(mapping, /Timeline bundle/u)
  assert.match(mapping, /replaces `todo_write`/u)
  assert.match(mapping, /superpowers:<name>/u)
  assert.match(mapping, /superpowers-<name>/u)
  assert.match(mapping, /\/superpowers-<name>/u)
  assert.match(mapping, /No parent `\/superpowers` command is required/u)
})
