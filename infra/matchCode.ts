import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/** Packs the match server and uploads it, for AWS to build an image from. */
export function uploadMatchCode() {
  const folder = buildMatchServer();
  const bucket = new sst.aws.Bucket("MatchServerCode", {
    transform: { bucket: { forceDestroy: true } },
  });
  const zip = new aws.s3.BucketObjectv2("MatchServerZip", {
    bucket: bucket.name,
    // AWS only builds a new image when this name changes.
    key: `${hashFolder(folder)}.zip`,
    source: new $util.asset.FileArchive(folder),
  });
  return { bucket, uri: $interpolate`s3://${bucket.name}/${zip.key}` };
}

/** Returns the folder it was built into. */
function buildMatchServer(): string {
  const { root } = $cli.paths;
  execFileSync("pnpm", ["--filter", "@deadseed/server", "build"], {
    cwd: root,
    stdio: ["ignore", "ignore", "inherit"],
  });
  return join(root, "packages/server/dist");
}

function hashFolder(folder: string): string {
  const hash = createHash("sha256");
  for (const file of readdirSync(folder).sort()) {
    hash.update(file).update(readFileSync(join(folder, file)));
  }
  return hash.digest("hex").slice(0, 16);
}
