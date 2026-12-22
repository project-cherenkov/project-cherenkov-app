// The limits on saved playground setups, and how to show a size. Client-safe
// (no Node imports), so the playground and the account page use the same numbers
// the server enforces (lib/viz-setups.ts).
//
// Why the numbers are what they are. The site runs on a free Neon database
// (0.5 GB for everything: accounts, plans, quiz history, chats). A setup is a
// few hundred bytes of JSON in practice, so the limits are about keeping one
// account from using a large share, not about real use:
//   - 8 KB per setup (MAX_CONFIG_BYTES, the same limit as pasted JSON),
//   - 20 setups per account,
//   - 64 KB of setup data per account in all.
// The last is the one that binds: even if every account used its full 64 KB,
// 1 000 accounts would hold 64 MB, about an eighth of the database.
// Setup names (60 characters at most) are not counted; they are tiny.

export const VIZ_SETUP_MAX_COUNT = 20;
export const VIZ_SETUP_MAX_TOTAL_BYTES = 64 * 1024;
export const VIZ_SETUP_NAME_MAX = 60;

export function kilobytes(bytes: number): string {
  return (bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0);
}
