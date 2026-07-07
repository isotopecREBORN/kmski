import "../server/node-compat";
import { build as esbuild } from "esbuild";
import { build as viteBuild } from "vite";
import { rm, readFile } from "fs/promises";

// server deps to bundle to reduce openat(2) syscalls
// which helps cold start times
const allowlist = [
  "@google/generative-ai",
  "axios",
  "connect-pg-simple",
  "cors",
  "date-fns",
  "drizzle-orm",
  "drizzle-zod",
  "express",
  "express-rate-limit",
  "express-session",
  "jsonwebtoken",
  "memorystore",
  "multer",
  "nanoid",
  "nodemailer",
  "openai",
  "passport",
  "passport-local",
  "pg",
  "stripe",
  "uuid",
  "ws",
  "xlsx",
  "zod",
  "zod-validation-error",
];

async function assertSharedRoutesIsClientSafe(): Promise<void> {
  const routesSource = await readFile("shared/routes.ts", "utf-8");
  if (/from\s+["']\.\/firebase["']/.test(routesSource)) {
    throw new Error(
      "shared/routes.ts must not import ./firebase (server-only). " +
        "Restore shared/routes.ts from the repo; do not copy server/routes.ts into shared/.",
    );
  }
  if (/from\s+["']\.\.\/server\//.test(routesSource) || /from\s+["']express["']/.test(routesSource)) {
    throw new Error(
      "shared/routes.ts contains server imports. Use the shared/routes.ts file from the repository only.",
    );
  }
}

async function buildAll() {
  await assertSharedRoutesIsClientSafe();
  await rm("dist", { recursive: true, force: true });

  console.log("building client...");
  await viteBuild();

  console.log("building server...");
  const pkg = JSON.parse(await readFile("package.json", "utf-8"));
  const allDeps = [
    ...Object.keys(pkg.dependencies || {}),
    ...Object.keys(pkg.devDependencies || {}),
  ];
  const externals = allDeps.filter((dep) => !allowlist.includes(dep));

  await esbuild({
    entryPoints: ["server/index.ts"],
    platform: "node",
    bundle: true,
    format: "cjs",
    outfile: "dist/index.cjs",
    define: {
      "process.env.NODE_ENV": '"production"',
    },
    minify: true,
    external: externals,
    logLevel: "info",
  });
}

buildAll().catch((err) => {
  console.error(err);
  process.exit(1);
});
