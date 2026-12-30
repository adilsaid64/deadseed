import { ports } from "../packages/server/src/hosting/ports";
import { functionDefaults } from "./functionDefaults";
import { uploadMatchCode } from "./matchCode";
import type { PlayersTable } from "./players";

export type MatchServer = ReturnType<typeof createMatchServer>;
type MatchCode = ReturnType<typeof uploadMatchCode>;

/**
 * What AWS runs our container on. About three months after AWS replaces a version, matches stop
 * starting on it, so check for a newer one now and then:
 * https://docs.aws.amazon.com/lambda/latest/dg/microvms-base-image-release-notes.html
 */
const BASE_IMAGE_VERSION = "4";
/** This gives half a processor, and up to four times as much of both in bursts. */
const MEMORY_MIB = 1024;

/** Everything needed to run matches. The lobby starts them. */
export function createMatchServer(players: PlayersTable) {
  const logs = new aws.cloudwatch.LogGroup("MatchLogs", {
    name: `/${$app.name}/${$app.stage}/matches`,
    retentionInDays: 1,
  });
  const region = aws.getRegionOutput().region;
  const connectors = {
    ingress: connector(region, "HTTP_INGRESS"),
    egress: connector(region, "INTERNET_EGRESS"),
  };
  const image = createImage({
    code: uploadMatchCode(),
    logs,
    region,
    egress: connectors.egress,
    players,
  });
  removeOldImagesDaily(image);

  /** All a running match may do on AWS: write its logs, add to players' stats, and shut down. */
  const executionRole = createRole("MatchRole", logs, [
    { actions: ["lambda:TerminateMicrovm"], resources: [image.imageArn] },
    {
      actions: ["dynamodb:UpdateItem"],
      resources: [players.arn],
      // Nothing else about a player, such as their name.
      conditions: [
        {
          test: "ForAllValues:StringEquals",
          variable: "dynamodb:Attributes",
          values: ["id", "matches", "kills", "deaths", "secondsAlive", "bestScore"],
        },
        // Otherwise an update could ask for the rest of the item back.
        { test: "StringEqualsIfExists", variable: "dynamodb:ReturnValues", values: ["NONE"] },
      ],
    },
  ]);
  return { image, executionRole, logs, connectors };
}

/** One of AWS's own ways in or out of a MicroVM. */
function connector(region: $util.Output<string>, name: string): $util.Output<string> {
  return $interpolate`arn:aws:lambda:${region}:aws:network-connector:aws-network-connector:${name}`;
}

interface ImageSettings {
  readonly code: MatchCode;
  readonly logs: aws.cloudwatch.LogGroup;
  readonly region: $util.Output<string>;
  readonly egress: $util.Output<string>;
  readonly players: PlayersTable;
}

/** The saved copy of the running match server that every match starts from. */
function createImage({ code, logs, region, egress, players }: ImageSettings) {
  const buildRole = createRole("MatchBuildRole", logs, [
    { actions: ["s3:GetObject"], resources: [$interpolate`${code.bucket.arn}/*`] },
  ]);
  return new awsnative.lambda.MicrovmImage("MatchImage", {
    name: `${$app.name}-${$app.stage}-match`,
    description: "Runs one Deadseed match",
    baseImageArn: $interpolate`arn:aws:lambda:${region}:aws:microvm-image:al2023-1`,
    baseImageVersion: BASE_IMAGE_VERSION,
    buildRoleArn: buildRole.arn,
    codeArtifact: { uri: code.uri },
    // Cheaper than Intel.
    cpuConfigurations: [{ architecture: "ARM_64" }],
    resources: [{ minimumMemoryInMiB: MEMORY_MIB }],
    additionalOsCapabilities: [],
    // Read by packages/server/src/aws/main.ts.
    environmentVariables: [{ key: "PLAYERS_TABLE", value: players.name }],
    egressNetworkConnectors: [egress],
    logging: { cloudWatch: { logGroup: logs.name } },
    hooks: {
      port: ports.lifecycle,
      microvmImageHooks: { ready: "ENABLED", readyTimeoutInSeconds: 60 },
      microvmHooks: {
        run: "ENABLED",
        runTimeoutInSeconds: 30,
        terminate: "ENABLED",
        terminateTimeoutInSeconds: 10,
      },
    },
  });
}

/** A role for a MicroVM. It can write to the match logs, and do whatever else it is allowed. */
function createRole(
  name: string,
  logs: aws.cloudwatch.LogGroup,
  permissions: aws.types.input.iam.GetPolicyDocumentStatementArgs[],
) {
  const trust = aws.iam.getPolicyDocumentOutput({
    statements: [
      {
        actions: ["sts:AssumeRole"],
        principals: [{ type: "Service", identifiers: ["lambda.amazonaws.com"] }],
      },
    ],
  });
  const allowed = aws.iam.getPolicyDocumentOutput({
    statements: [
      ...permissions,
      {
        actions: ["logs:CreateLogStream", "logs:PutLogEvents"],
        resources: [$interpolate`${logs.arn}:*`],
      },
    ],
  });
  return new aws.iam.Role(name, {
    assumeRolePolicy: trust.json,
    inlinePolicies: [{ name: "match", policy: allowed.json }],
  });
}

/** Every deploy that changes the server leaves the previous image behind. */
function removeOldImagesDaily({ imageArn }: awsnative.lambda.MicrovmImage): void {
  new sst.aws.CronV2("RemoveOldImages", {
    schedule: "rate(1 day)",
    function: {
      ...functionDefaults,
      handler: "packages/server/src/aws/removeOldImages.handler",
      timeout: "2 minutes",
      environment: { MATCH_IMAGE: imageArn },
      permissions: [
        {
          actions: [
            "lambda:GetMicrovmImage",
            "lambda:ListMicrovmImageVersions",
            "lambda:DeleteMicrovmImageVersion",
          ],
          resources: [imageArn, $interpolate`${imageArn}:*`],
        },
        { actions: ["lambda:ListMicrovms"], resources: ["*"] },
      ],
    },
  });
}
