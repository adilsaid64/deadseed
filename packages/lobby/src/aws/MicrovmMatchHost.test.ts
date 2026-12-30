import {
  GetMicrovmCommand,
  LambdaMicrovmsClient,
  type MicrovmState,
  ResourceNotFoundException,
  TerminateMicrovmCommand,
} from "@aws-sdk/client-lambda-microvms";
import { expect, test, vi } from "vitest";
import { MicrovmMatchHost } from "./MicrovmMatchHost.ts";

function hostThatAnswers(answer: (command: unknown) => object) {
  const client = new LambdaMicrovmsClient({ region: "eu-west-2" });
  const send = vi.spyOn(client, "send").mockImplementation(async (command) => answer(command));
  const host = new MicrovmMatchHost({
    client,
    image: "an-image",
    executionRole: "a-role",
    logGroup: "logs",
    connectors: { ingress: "way-in", egress: "way-out" },
    mostMinutes: 30,
  });
  return { host, send };
}

test("every match is started with a time limit, and never comes back once idle", async () => {
  const { host, send } = hostThatAnswers(() => ({ microvmId: "m-1" }));
  expect(await host.start("hello")).toBe("m-1");
  expect(send.mock.calls[0]?.[0].input).toMatchObject({
    imageIdentifier: "an-image",
    runHookPayload: "hello",
    maximumDurationInSeconds: 30 * 60,
    idlePolicy: { autoResumeEnabled: false },
    ingressNetworkConnectors: ["way-in"],
    egressNetworkConnectors: ["way-out"],
  });
});

test("players are only given a way to the game itself, never to the match's controls", async () => {
  const { host, send } = hostThatAnswers((command) =>
    command instanceof GetMicrovmCommand
      ? { endpoint: "m-1.example" }
      : { authToken: { "X-aws-proxy-auth": "a-pass" } },
  );
  expect(await host.reach("m-1")).toEqual({
    address: "https://m-1.example",
    headers: { "X-aws-proxy-auth": "a-pass" },
    protocols: [
      "lambda-microvms",
      "lambda-microvms.authentication.a-pass",
      "lambda-microvms.port.8080",
    ],
  });
  const inputs = send.mock.calls.map(([command]) => command.input);
  expect(inputs).toContainEqual({
    microvmIdentifier: "m-1",
    expirationInMinutes: 30,
    allowedPorts: [{ port: 8080 }],
  });
});

test.each<[MicrovmState, string]>([
  ["PENDING", "starting"],
  ["RUNNING", "ready"],
  ["SUSPENDED", "over"],
  ["TERMINATING", "over"],
  ["TERMINATED", "over"],
])("a MicroVM that is %s means a match that is %s", async (state, expected) => {
  expect(await hostThatAnswers(() => ({ state })).host.state("m-1")).toBe(expected);
});

test("stopping a match that has already gone isn't a problem, but failing to stop one is", async () => {
  const { host, send } = hostThatAnswers(() => ({}));
  await host.stop("m-1");
  expect(send.mock.calls[0]?.[0]).toBeInstanceOf(TerminateMicrovmCommand);
  expect(send.mock.calls[0]?.[0].input).toEqual({ microvmIdentifier: "m-1" });

  const stopWith = (error: Error) =>
    hostThatAnswers(() => {
      throw error;
    }).host.stop("m-1");
  await stopWith(new ResourceNotFoundException({ message: "Gone", $metadata: {} }));
  await expect(stopWith(new Error("Slow down"))).rejects.toThrow("Slow down");
});

test("a match AWS has forgotten is over, but any other problem isn't hidden", async () => {
  const failWith = (error: Error) =>
    hostThatAnswers(() => {
      throw error;
    }).host.state("m-1");
  const forgotten = new ResourceNotFoundException({ message: "Gone", $metadata: {} });
  expect(await failWith(forgotten)).toBe("over");
  await expect(failWith(new Error("Slow down"))).rejects.toThrow("Slow down");
});
