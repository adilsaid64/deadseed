import { LambdaMicrovmsClient, TerminateMicrovmCommand } from "@aws-sdk/client-lambda-microvms";
import { ports } from "../hosting/ports.ts";
import { startServer } from "../startServer.ts";

await startServer({
  gamePort: ports.game,
  lifecyclePort: ports.lifecycle,
  // AWS charges until a MicroVM is shut down, so the match does that as soon as it is over.
  async shutDownHost(matchId) {
    await new LambdaMicrovmsClient().send(
      new TerminateMicrovmCommand({ microvmIdentifier: matchId }),
    );
  },
});
