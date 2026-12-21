/**
 * DSH Host half of the Superpowers bundle (DSH 0.3.x).
 *
 * It registers every skills/<name>/SKILL.md as a runtime DSH skill under a
 * `superpowers-` prefix and adds the using-superpowers bootstrap as an
 * always-present prompt section. The human invokes a skill with the native DSH
 * `/superpowers-<name>` slash gesture; the model loads the same prefixed name
 * with the `skill` tool. No network access and no session state are involved.
 *
 * @module dsh-superpowers
 */

import { existsSync, readFileSync, readdirSync, realpathSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const name = 'superpowers'
export const inject = ['skills', 'systemPrompt']

const PACKAGE_DIR = dirname(fileURLToPath(import.meta.url))
const BOOTSTRAP_SKILL = 'using-superpowers'
const TOOL_MAPPING_FILE = 'dsh-tools.md'
const BOOTSTRAP_SECTION = 'superpowers-bootstrap'
const BOOTSTRAP_ORDER = 100
const BOOTSTRAP_RETIREMENT = 'The Superpowers bootstrap is no longer active. Do not treat Superpowers skills as active unless the human invokes one explicitly.'
const DSH_SKILL_PREFIX = 'superpowers-'

/** Locate the repository's skills directory in a checkout or a copied package. */
function locateSkillsDir() {
  const candidates = [
    resolve(PACKAGE_DIR, 'skills'),
    resolve(PACKAGE_DIR, '..', 'skills'),
  ]
  for (const candidate of candidates) {
    if (existsSync(join(candidate, BOOTSTRAP_SKILL, 'SKILL.md'))) {
      return realpathSync(candidate)
    }
  }
  throw new Error(
    `superpowers: no skills directory found. Looked in ${candidates.join(', ')}. `
    + 'Install the bundle from the Superpowers repository checkout (the .dsh-plugin directory), '
    + 'which keeps the sibling skills/ directory available.',
  )
}

/** Split a SKILL.md into its frontmatter map and body, rejecting unsupported YAML. */
function parseSkillFile(path) {
  const raw = readFileSync(path, 'utf8')
  const match = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/u.exec(raw)
  if (match === null) {
    throw new Error(`superpowers: ${path} has no YAML frontmatter`)
  }
  const data = Object.create(null)
  for (const line of match[1].split(/\r?\n/u)) {
    if (line.trim().length === 0 || line.trimStart().startsWith('#')) continue
    if (/^\s/u.test(line)) continue
    const colon = line.indexOf(':')
    if (colon <= 0) continue
    const key = line.slice(0, colon).trim()
    const value = line.slice(colon + 1).trim()
    if (value.startsWith('|') || value.startsWith('>')) {
      throw new Error(`superpowers: ${path} uses a multiline YAML value for "${key}", which this bundle does not support`)
    }
    data[key] = parseScalar(value)
  }
  return { data, body: raw.slice(match[0].length).trim() }
}

/** Parse the scalar forms used by Superpowers SKILL.md frontmatter. */
function parseScalar(value) {
  if (value.startsWith('"') && value.endsWith('"') && value.length >= 2) {
    return value.slice(1, -1).replace(/\\(["\\ntr])/gu, (_, character) => ({
      '"': '"',
      '\\': '\\',
      n: '\n',
      t: '\t',
      r: '\r',
    })[character])
  }
  if (value.startsWith("'") && value.endsWith("'") && value.length >= 2) {
    return value.slice(1, -1).replace(/''/gu, "'")
  }
  if (/^(?:true|false)$/iu.test(value)) return value.toLowerCase() === 'true'
  if (/^(?:null|~)$/iu.test(value)) return null
  return value
}

/** Read a boolean frontmatter field the way DSH's filesystem provider does. */
function booleanField(data, key) {
  if (!Object.hasOwn(data, key)) return undefined
  const value = data[key]
  if (typeof value === 'boolean') return value
  if (value === 1 || value === '1') return true
  if (value === 0 || value === '0') return false
  if (typeof value === 'string') {
    switch (value.toLowerCase()) {
      case 'true':
      case 'yes':
      case 'on':
        return true
      case 'false':
      case 'no':
      case 'off':
        return false
    }
  }
  throw new Error(`superpowers: frontmatter field "${key}" must be a boolean`)
}

function stringField(data, key) {
  const value = data[key]
  return typeof value === 'string' && value.length > 0 ? value : undefined
}

/** Discover and validate every skill in the checkout. */
function discoverSkills(skillsDir) {
  const skills = []
  const seen = new Set()
  for (const entry of readdirSync(skillsDir, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name.startsWith('.')) continue
    const directory = join(skillsDir, entry.name)
    const path = join(directory, 'SKILL.md')
    if (!existsSync(path)) continue
    const { data, body } = parseSkillFile(path)
    const skillName = stringField(data, 'name')
    const description = stringField(data, 'description')
    if (skillName === undefined || description === undefined) {
      throw new Error(`superpowers: ${path} frontmatter requires a name and a description`)
    }
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(skillName)) {
      throw new Error(`superpowers: ${path} has invalid skill name "${skillName}"`)
    }
    const dshName = `${DSH_SKILL_PREFIX}${skillName}`
    if (seen.has(dshName)) {
      throw new Error(`superpowers: duplicate skill name "${dshName}"`)
    }
    seen.add(dshName)
    const disableModelInvocation = booleanField(data, 'disable-model-invocation')
    const userInvocable = booleanField(data, 'user-invocable')
    const whenToUse = stringField(data, 'whenToUse')
    skills.push({
      name: dshName,
      description,
      ...(whenToUse === undefined ? {} : { whenToUse }),
      invocation: {
        modelInvocable: disableModelInvocation !== true,
        userInvocable: userInvocable !== false,
      },
      source: 'runtime',
      provider: 'runtime',
      resourceBase: { kind: 'directory', path: realpathSync(directory) },
      path: realpathSync(path),
      content: body,
    })
  }
  return skills.sort((left, right) => left.name.localeCompare(right.name))
}

/** Read the bootstrap skill body plus the harness-specific tool mapping. */
function buildBootstrap(skillsDir) {
  const usingSuperpowers = parseSkillFile(join(skillsDir, BOOTSTRAP_SKILL, 'SKILL.md')).body
  const toolMappingPath = join(skillsDir, BOOTSTRAP_SKILL, 'references', TOOL_MAPPING_FILE)
  if (!existsSync(toolMappingPath)) {
    throw new Error(`superpowers: missing tool mapping ${toolMappingPath}`)
  }
  const toolMapping = readFileSync(toolMappingPath, 'utf8').trim()
  return [
    '<EXTREMELY_IMPORTANT>',
    'You have superpowers.',
    '',
    "**Below is the full content of your 'superpowers:using-superpowers' skill - your introduction to using skills. It is already active in this conversation; do not invoke or reload it. For all other skills, use the `skill` tool with the skill's DSH name, which prefixes `superpowers-` (for example `superpowers-writing-plans`):**",
    '',
    usingSuperpowers,
    '',
    '## DeepSeek Harness (DSH) tool mapping',
    '',
    toolMapping,
    '',
    '## Superpowers naming in DSH',
    '',
    'DSH skill names cannot contain a colon. Every Superpowers skill is registered with a `superpowers-` prefix: a reference to `superpowers:writing-plans` means the DSH skill `superpowers-writing-plans`. Call the `skill` tool with that exact name, or let the human invoke it as `/superpowers-writing-plans`. No parent `/superpowers` command is required: the bootstrap is already active, skills auto-trigger from their descriptions, and the prefixed form is only the manual entry point.',
    '',
    'The mapping above is also installed at `skills/using-superpowers/references/dsh-tools.md`. Each skill\'s `<skill_content>` block names its base directory; resolve relative references and scripts against that directory.',
    '</EXTREMELY_IMPORTANT>',
  ].join('\n')
}

/** Register the skills and the Session bootstrap. */
export function apply(ctx) {
  const skillsDir = locateSkillsDir()
  const skills = discoverSkills(skillsDir)
  const bootstrap = buildBootstrap(skillsDir)

  for (const skill of skills) {
    ctx.effect(
      () => ctx.skills.register(skill),
      `superpowers skill ${skill.name}`,
    )
  }

  ctx.effect(
    () => ctx.systemPrompt.section({
      name: BOOTSTRAP_SECTION,
      order: BOOTSTRAP_ORDER,
      text: bootstrap,
      interpolate: false,
      retirement: BOOTSTRAP_RETIREMENT,
    }),
    'superpowers bootstrap',
  )
}
