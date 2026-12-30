import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import type { APIGatewayProxyEventV2WithJWTAuthorizer } from "aws-lambda";
import { beforeAll, expect, test, vi } from "vitest";
import { readSettings } from "./settings.ts";

const environment = {
  LOBBY_TABLE: "lobbies",
  PLAYERS_TABLE: "players",
  MATCH_IMAGE: "an-image",
  MATCH_ROLE: "a-role",
  MATCH_LOG_GROUP: "logs",
  MATCH_INGRESS: "way-in",
  MATCH_EGRESS: "way-out",
  MOST_MATCHES: "3",
  MOST_MINUTES: "30",
};

let handler: typeof import("./function.ts").handler;
beforeAll(async () => {
  for (const [name, value] of Object.entries(environment)) vi.stubEnv(name, value);
  ({ handler } = await import("./function.ts"));
});

/** A request as API Gateway passes it on. */
function requestBy(authorizer: object | undefined, rawPath = "/api/nowhere", changes: object = {}) {
  const requestContext = { authorizer, http: { method: "POST" } };
  return {
    rawPath,
    requestContext,
    ...changes,
  } as unknown as APIGatewayProxyEventV2WithJWTAuthorizer;
}

test("nobody gets in without signing in, even if that check is missing on AWS", async () => {
  for (const authorizer of [
    undefined,
    {},
    { jwt: { claims: {} } },
    { jwt: { claims: { sub: "" } } },
  ]) {
    expect(await handler(requestBy(authorizer, "/api/lobbies"))).toEqual({ statusCode: 401 });
  }
  const signedIn = await handler(requestBy({ jwt: { claims: { sub: "ann" } } }));
  expect(signedIn.statusCode).toBe(404);
});

test("what the browser sent is passed on, even when AWS has encoded it", async () => {
  const save = vi.spyOn(DynamoDBDocumentClient.prototype, "send").mockResolvedValue({} as never);
  const ann = { jwt: { claims: { sub: "ann" } } };
  const body = JSON.stringify({ name: "Zoë" });
  const requestContext = { authorizer: ann, http: { method: "PUT" } };
  for (const sent of [
    { body, isBase64Encoded: false },
    { body: Buffer.from(body).toString("base64"), isBase64Encoded: true },
  ]) {
    const reply = await handler(requestBy(ann, "/api/player", { ...sent, requestContext }));
    expect(JSON.parse(reply.body ?? "")).toEqual({ status: "saved", name: "Zoë" });
  }
  expect(save).toHaveBeenCalledTimes(2);
  save.mockRestore();
});

test("it won't start without every setting, so it can't run without a limit", () => {
  expect(readSettings(environment)).toMatchObject({ mostMatches: 3, mostMinutes: 30 });
  for (const name of Object.keys(environment)) {
    expect(() => readSettings({ ...environment, [name]: undefined })).toThrow(name);
  }
  expect(() => readSettings({ ...environment, MOST_MATCHES: "lots" })).toThrow("MOST_MATCHES");
});
