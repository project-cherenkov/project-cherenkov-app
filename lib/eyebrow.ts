// The terminal look of an eyebrow (console style only) is a prompt and a
// command written in front of the file name: `$ cat about.md`. It is decoration
// around text that does not change, so the command is picked from the file
// name's extension and nothing else is invented. Default `cat`; a bundle is
// listed, not read. Keep this map small: every entry needs a test.
const COMMANDS: ReadonlyArray<readonly [extension: string, command: string]> = [[".zip", "unzip -l"]];

export function eyebrowCommand(fileName: string): string {
  const lower = fileName.trim().toLowerCase();
  return COMMANDS.find(([extension]) => lower.endsWith(extension))?.[1] ?? "cat";
}
