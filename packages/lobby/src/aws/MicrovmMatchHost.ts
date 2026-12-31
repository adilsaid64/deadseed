import {
  CreateMicrovmAuthTokenCommand,
  GetMicrovmCommand,
  type LambdaMicrovmsClient,
  ResourceNotFoundException,
  RunMicrovmCommand,
  TerminateMicrovmCommand,
} from "@aws-sdk/client-lambda-microvms";
import { ports } from "@deadseed/server/ports";
import type { MatchAddress, MatchHost } from "../MatchHost.ts";

interface Settings {
  readonly client: LambdaMicrovmsClient;
  readonly image: string;
  /** What the match server itself may do on AWS. */
  readonly executionRole: string;
  readonly logGroup: string;
  /** The ways that requests get into a match, and out of it. */
  readonly connectors: { readonly ingress: string; readonly egress: string };
  /** AWS shuts a match down after this, whatever it is doing. */
  readonly mostMinutes: number;
}

const TOKEN_HEADER = "X-aws-proxy-auth";
/** A match shuts itself down once it is empty. This catches any that couldn't. */
const IDLE_POLICY = {
  /** Nobody waits long for a match to start, and it hears from players all the time after that. */
  maxIdleDurationSeconds: 5 * 60,
  /** AWS pauses it first. It never comes back, so this is only the wait until it is gone. */
  suspendedDurationSeconds: 60,
  autoResumeEnabled: false,
};

/** Runs each match in its own AWS MicroVM. */
export class MicrovmMatchHost implements MatchHost {
  readonly #settings: Settings;

  constructor(settings: Settings) {
    this.#settings = settings;
  }

  async start(startMessage: string): Promise<string> {
    const { client, connectors, executionRole, image, logGroup, mostMinutes } = this.#settings;
    const { microvmId } = await client.send(
      new RunMicrovmCommand({
        imageIdentifier: image,
        executionRoleArn: executionRole,
        runHookPayload: startMessage,
        maximumDurationInSeconds: mostMinutes * 60,
        idlePolicy: IDLE_POLICY,
        ingressNetworkConnectors: [connectors.ingress],
        egressNetworkConnectors: [connectors.egress],
        logging: { cloudWatch: { logGroup } },
      }),
    );
    if (!microvmId) throw new Error("AWS started a match without saying which");
    return microvmId;
  }

  async stop(matchId: string): Promise<void> {
    try {
      await this.#settings.client.send(new TerminateMicrovmCommand({ microvmIdentifier: matchId }));
    } catch (error) {
      if (!(error instanceof ResourceNotFoundException)) throw error;
    }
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
