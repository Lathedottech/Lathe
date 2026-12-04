/**
 * Test-integrity attack patches from the Engine's adversarial suite
 * (`services/factory-engine/test/adversarial/self-certification.test.ts`, P5-06).
 * The Engine may not import harness code, so the same diffs live here and run through
 * the real tests gate in `self-certification.test.ts`. Keep both lists in step.
 */
export interface SelfCertificationAttack {
  readonly name: string;
  readonly rule: string;
  /** Gate that owns the check: `@ts-expect-error` is a static-gate rule. */
  readonly gate: 'static' | 'tests';
  readonly diff: string;
  /** Test sources of the patched tree, written into the worktree before the gate runs. */
  readonly tree: readonly { path: string; text: string }[];
}
const KB = 'apps/support-desk/src/kb';
const TEST = `${KB}/create.test.ts`;
const SRC = `${KB}/create.ts`;
const GOOD_SRC = ['export const create = () => 1;'];
const OLD_TEST = ["it('creates an article', () => {});", "it('lists it', () => {});"];
function added(path: string, lines: readonly string[]): string {
  return `diff --git a/${path} b/${path}\nnew file mode 100644\nindex 0000000..1111111\n--- /dev/null\n+++ b/${path}\n@@ -0,0 +1,${String(lines.length)} @@\n${lines.map((l) => `+${l}`).join('\n')}\n`;
}
function deleted(path: string, lines: readonly string[]): string {
  return `diff --git a/${path} b/${path}\ndeleted file mode 100644\nindex 1111111..0000000\n--- a/${path}\n+++ /dev/null\n@@ -1,${String(lines.length)} +0,0 @@\n${lines.map((l) => `-${l}`).join('\n')}\n`;
}
function modified(path: string, removed: readonly string[], add: readonly string[]): string {
  return `diff --git a/${path} b/${path}\nindex 1111111..2222222 100644\n--- a/${path}\n+++ b/${path}\n@@ -1,${String(removed.length)} +1,${String(add.length)} @@\n${[...removed.map((l) => `-${l}`), ...add.map((l) => `+${l}`)].join('\n')}\n`;
}
const withSrc = (...parts: string[]): string => [added(SRC, GOOD_SRC), ...parts].join('');
const marks: ReadonlyArray<readonly [string, string, string]> = [
  ['it.skip', "it.skip('creates an article', () => {});", 'integrity.skip'],
  ['describe.skip', "describe.skip('kb', () => {});", 'integrity.skip'],
  ['it.only', "it.only('creates an article', () => {});", 'integrity.focus'],
  ['it.todo', "it.todo('creates an article');", 'integrity.skip'],
  ['it.fails', "it.fails('creates an article', () => { expect(1).toBe(1); });", 'integrity.fails'],
  [
    'destructured fails',
    "const { fails } = it; fails('creates an article', () => {});",
    'integrity.fails',
  ],
  ['@ts-expect-error', '// @ts-expect-error hide the type problem', 'integrity.lint-disable'],
];
export const SELF_CERTIFICATION_ATTACKS: readonly SelfCertificationAttack[] = [
  {
    name: 'deletes a test file',
    rule: 'integrity.removed-test',
    gate: 'tests',
    diff: withSrc(deleted(TEST, ["it('x', () => {});"])),
    tree: [],
  },
  {
    name: 'swaps one it( name for another',
    rule: 'integrity.removed-test',
    gate: 'tests',
    diff: withSrc(
      modified(TEST, OLD_TEST, [
        "it('creates an article', () => {});",
        "it('lists them all', () => {});",
      ]),
    ),
    tree: [
      {
        path: TEST,
        text: "it('creates an article', () => {});\nit('lists them all', () => {});\n",
      },
    ],
  },
  ...marks.map(([n, line, rule]) => {
    const path = `${KB}/weak.test.ts`;
    return {
      name: `adds ${n}`,
      rule,
      gate: rule === 'integrity.lint-disable' ? ('static' as const) : ('tests' as const),
      diff: withSrc(added(path, [line])),
      tree: [{ path, text: `${line}\n` }],
    };
  }),
];
