// How to spawn a host's executable. Node 22+, no dependencies.
// Windows runs .cmd and .bat files only through the shell, which splits an unquoted path at spaces.
export function spawnSpec(path, args, platform = process.platform) {
  const shell = platform === "win32" && /\.(cmd|bat)$/i.test(path);
  return { file: shell ? `"${path}"` : path, args, shell };
}
