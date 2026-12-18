// Installs the git hooks for local development only. Build servers (Vercel,
// CI) skip it: they may install without devDependencies, and need no hooks.
if (
  process.env.CI ||
  process.env.VERCEL ||
  process.env.NODE_ENV === "production"
) {
  process.exit(0);
}
try {
  const husky = (await import("husky")).default;
  const message = husky();
  if (message) console.log(message);
} catch {
  // husky not installed (e.g. `npm install --omit=dev`): nothing to do.
}
