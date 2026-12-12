/* Owner instruction, December 11, 2026: "always and forever whatever is updated on trybiomod.com, needs to be
 * updated on biomodpro.com". This suite holds that rule in the files every contributor reads, and makes each dated
 * record in docs/ say what happened on Biomod Pro. Change it only when the owner asks. Reads files only, no network. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const words = 'always and forever whatever is updated on trybiomod.com, needs to be updated on biomodpro.com';
const ruleFile = 'docs/both-stores-rule-v1.md';

// 1. The rule is in the files contributors read first, in the owner's words.
const agents = read('AGENTS.md'), rule = read(ruleFile);
assert(agents.includes('Owner instruction, December 11, 2026') && agents.includes(words), 'AGENTS.md carries the owner\'s December 11, 2026 instruction in his words');
assert(rule.includes(words), 'the both-stores rule quotes the owner');
for (const file of ['AGENTS.md', 'CLAUDE.md', 'README.md', 'docs/website-change-rule-v1.md', '.github/pull_request_template.md'])
  assert(read(file).includes('both-stores-rule-v1.md'), file + ' points to the both-stores rule');

// 2. The retired line that left Biomod Pro out of scope does not come back.
for (const file of ['AGENTS.md', 'CLAUDE.md', 'README.md', 'docs/website-change-rule-v1.md', '.github/pull_request_template.md', 'docs/site-updates-lane-v1.md'])
  assert(!/BiomodPro remains deferred|BiomodPro is outside this scope|Scope is trybiomod\.com\./i.test(read(file)), file + ': the retired "BiomodPro is deferred" line stays out');

// 3. The rule keeps its working parts.
for (const part of ['## What done means now', 'scripts/trybiomod-behind.mjs', 'Carrying TryBiomod updates over', '`Carried over:`', '`Does not apply:`', '`Waiting:`', '## What each store keeps as its own', 'Do not ask the owner whether Biomod Pro should get it'])
  assert(rule.includes(part), 'the both-stores rule keeps: ' + part);

// 4. Dated records in docs/ from December 12, 2026 on say what happened on Biomod Pro.
const from = '2026-12-12';
const dated = /-(\d{4}-\d{2}-\d{2})-v\d+\.md$/;
const section = /^## Biomod Pro[ \t]*\r?\n+(?:Carried over|Does not apply|Waiting):[ \t]*\S/m;
/** null when the record is fine or older than the rule; otherwise what to fix. */
function problem(name, body) {
  const date = dated.exec(name)?.[1];
  if (!date || date < from || section.test(body)) return null;
  return 'docs/' + name + ': add a "## Biomod Pro" section whose first line starts with "Carried over:", "Does not apply:" or "Waiting:". '
    + 'Owner instruction, December 11, 2026: whatever is updated on trybiomod.com is updated on biomodpro.com. See ' + ruleFile + '.';
}
// The check itself, on made-up records.
assert.equal(problem('older-release-2026-12-11-v1.md', '# Before the rule\n'), null);
assert.equal(problem('notes-v1.md', '# Not a dated record\n'), null);
assert.match(problem('new-thing-release-2026-12-12-v1.md', '# New thing\n\n## Verification\nPassed.\n'), /add a "## Biomod Pro" section/);
assert.match(problem('new-thing-2027-01-03-v2.md', '# New thing\n\n## Biomod Pro\n\nNot needed.\n'), /add a "## Biomod Pro" section/, 'a bare "not needed" is not an answer');
assert.match(problem('new-thing-release-2026-12-12-v1.md', '# New thing\n\n## Biomod Pro\n\n## Verification\nCarried over: yes\n'), /add a "## Biomod Pro" section/, 'the answer sits in the section itself');
for (const first of ['Carried over: Biomod Pro store release v6.', 'Does not apply: TryBiomod vial pictures only.', 'Waiting: no access to the Biomod Pro repository; owner told December 12.'])
  assert.equal(problem('new-thing-release-2026-12-12-v1.md', '# New thing\n\n## Biomod Pro\n\n' + first + '\n'), null);
// The real records.
const records = fs.readdirSync(path.join(root, 'docs')).filter(name => dated.test(name));
const problems = records.map(name => problem(name, read('docs/' + name))).filter(Boolean);
assert.deepEqual(problems, [], problems.join('\n'));
// The release log that introduced the rule shows the section in use.
assert(section.test(read('docs/both-stores-rule-release-2026-12-11-v1.md')), 'the rule\'s own release log has a Biomod Pro section');
const checked = records.filter(name => dated.exec(name)[1] >= from).length;
console.log('PASS: the both-stores rule (owner, December 11, 2026) is in AGENTS.md, CLAUDE.md, README.md, the website change rule and the pull request template; the retired "BiomodPro is deferred" line is gone; '
  + checked + ' dated record' + (checked === 1 ? '' : 's') + ' from ' + from + ' on name what happened on Biomod Pro. Files only, no network.');
