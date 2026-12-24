import { fileURLToPath } from "node:url";
// Settings for this computer live in .env; hosts set theirs directly, and those
// win. Imported before anything that reads a setting. Tests set ENV_FILE to
// nothing, so that they never meet a real database.
const file =
  process.env.ENV_FILE ?? fileURLToPath(new URL("../.env", import.meta.url));
if (file)
  try {
    process.loadEnvFile(file);
  } catch (e) {
    if (e.code !== "ENOENT") console.error(`Cannot read ${file}: ${e.message}`);
  }
