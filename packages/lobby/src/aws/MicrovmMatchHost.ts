import {
  CreateMicrovmAuthTokenCommand,
  GetMicrovmCommand,
  type LambdaMicrovmsClient,
  ResourceNotFoundException,
  RunMicrovmCommand,
} from "@aws-sdk/client-lambda-microvms";
import { ports } from "@deadseed/server/ports";
import type { MatchAddress, MatchHost } from "../MatchHost.ts";

interface Settings {
  readonly client: LambdaMicrovmsClient;
  readonly region: string;
  readonly image: string;
  /** What the match server itself may do on AWS. */
  readonly executionRole: string;
  readonly logGroup: string;
  /** AWS shuts a match down after this, whatever it is doing. */
  readonly mostMinutes: number;
}

const TOKEN_HEADER = "X-aws-proxy-auth";

/** Runs each match in its own AWS MicroVM. */
export class MicrovmMatchHost implements MatchHost {
  readonly #settings: Settings;

  constructor(settings: Settings) {
    this.#settings = settings;
  }

  async start(startMessage: string): Promise<string> {
    const { client, executionRole, image, logGroup, mostMinutes, region } = this.#settings;
    const connector = (name: string): string =>
      `arn:aws:lambda:${region}:aws:network-connector:aws-network-connector:${name}`;
    const { microvmId } = await client.send(
      new RunMicrovmCommand({
        imageIdentifier: image,
        executionRoleArn: executionRole,
        runHookPayload: startMessage,
        maximumDurationInSeconds: mostMinutes * 60,
        // A match shuts itself down once it is empty. This catches any that couldn't.
        idlePolicy: {
          maxIdleDurationSeconds: 300,
          suspendedDurationSeconds: 60,
          autoResumeEnabled: false,
        },
        ingressNetworkConnectors: [connector("HTTP_INGRESS")],
        egressNetworkConnectors: [connector("INTERNET_EGRESS")],
        logging: { cloudWatch: { logGroup } },
      }),
    );
    if (!microvmId) throw new Error("AWS started a match without saying which");
    return microvmId;
  }

  async state(matchId: string): ReturnType<MatchHost["state"]> {
    try {
      const { state } = await this.#look(matchId);
      if (state === "PENDING") return "starting";
      return state === "RUNNING" ? "ready" : "over";
    } catch (error) {
      if (error instanceof ResourceNotFoundException) return "over";
      throw error;
    }
  }

  async reach(matchId: string): Promise<MatchAddress> {
    const { client, mostMinutes } = this.#settings;
    const [{ endpoint }, { authToken }] = await Promise.all([
      this.#look(matchId),
      client.send(
        new CreateMicrovmAuthTokenCommand({
          microvmIdentifier: matchId,
          // Long enough to reconnect at any point in the match.
          expirationInMinutes: mostMinutes,
          // Only the game. Anyone who reached the lifecycle port could control the match.
          allowedPorts: [{ port: ports.game }],
        }),
      ),
    ]);
    const token = authToken?.[TOKEN_HEADER];
    if (!endpoint || !token) throw new Error("AWS didn't say how to reach the match");
    return {
      address: `https://${endpoint}`,
      headers: { [TOKEN_HEADER]: token },
      protocols: [
        "lambda-microvms",
        `lambda-microvms.authentication.${token}`,
        `lambda-microvms.port.${ports.game}`,
      ],
    };
  }

  #look(matchId: string) {
    return this.#settings.client.send(new GetMicrovmCommand({ microvmIdentifier: matchId }));
  }
}
