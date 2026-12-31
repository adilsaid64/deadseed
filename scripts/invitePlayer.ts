import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

/** Lets someone play the version you last deployed. Cognito emails them a temporary password. */
// The game signs everyone in with small letters, because accounts treat capitals as different.
const email = process.argv[2]?.toLowerCase();
if (!email?.includes("@")) fail("Say who to invite: pnpm invite someone@example.com");

const poolId = findPlayerPool();
// The part before the _ is the region the accounts are in.
const [region = ""] = poolId.split("_");
try {
  execFileSync(
    "aws",
    [
      ...["cognito-idp", "admin-create-user"],
      ...["--region", region],
      ...["--user-pool-id", poolId],
      ...["--username", email],
      ...["--user-attributes", `Name=email,Value=${email}`, "Name=email_verified,Value=true"],
      ...["--desired-delivery-mediums", "EMAIL"],
    ],
    { stdio: ["ignore", "ignore", "inherit"] },
  );
} catch {
  fail(`Couldn't invite ${email}. The reason should be just above.`);
}
console.log(`Invited ${email}. Their temporary password lasts 7 days.`);

/** SST notes the addresses it printed after each deploy. The one for players has the pool's id. */
function findPlayerPool(): string {
  const file = new URL("../.sst/outputs.json", import.meta.url);
  let outputs = "";
  try {
    outputs = readFileSync(file, "utf8");
  } catch {
    fail("Nothing has been deployed from this computer yet.");
  }
  return /user-pools\/([\w-]+)/.exec(outputs)?.[1] ?? fail("The last deploy has no players.");
}

function fail(problem: string): never {
  console.error(problem);
  process.exit(1);
}
