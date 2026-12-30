import { createServer, type IncomingMessage, type Server } from "node:http";

const PATH = "/aws/lambda-microvms/runtime/v1/";

interface Lifecycle {
  /** Called once per match, after the server has been copied from its saved image. */
  readonly onRun: (matchId: string, startMessage: string) => Promise<void>;
  readonly onTerminate: () => Promise<void>;
}

interface RunBody {
  readonly microvmId?: string;
  readonly runHookPayload?: string;
}

/**
 * Answers the signals AWS sends a MicroVM. The local lobby sends the same ones. Keep this on its own
 * port: anyone who can reach it can control the match, and players are only let through to the game.
 */
export function createLifecycleServer({ onRun, onTerminate }: Lifecycle): Server {
  let hasRun = false;

  async function handle(request: IncomingMessage): Promise<number> {
    if (request.method !== "POST" || !request.url?.startsWith(PATH)) return 404;
    switch (request.url.slice(PATH.length)) {
      case "run": {
        if (hasRun) return 409;
        hasRun = true;
        try {
          const body = JSON.parse(await readBody(request)) as RunBody;
          await onRun(body.microvmId ?? "", body.runHookPayload ?? "");
        } catch (error) {
          hasRun = false;
          throw error;
        }
        return 200;
      }
      case "terminate":
        await onTerminate();
        return 200;
      case "ready":
      case "validate":
      case "suspend":
      case "resume":
        return 200;
      default:
        return 404;
    }
  }

  return createServer((request, response) => {
    handle(request).then(
      (status) => response.writeHead(status).end(),
      (error: unknown) => {
        console.error("Lifecycle signal failed", error);
        response.writeHead(500).end();
      },
    );
  });
}

async function readBody(request: IncomingMessage): Promise<string> {
  let body = "";
  for await (const chunk of request) body += chunk;
  return body;
}
