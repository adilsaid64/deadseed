import type { APIGatewayProxyEventV2WithJWTAuthorizer } from "aws-lambda";
import { beforeAll, expect, test, vi } from "vitest";
import { readSettings } from "./settings.ts";

const environment = {
  LOBBY_TABLE: "lobbies",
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
function requestBy(authorizer: object | undefined, rawPath = "/api/nowhere") {
  const requestContext = { authorizer, http: { method: "POST" } };
  return { rawPath, requestContext } as unknown as APIGatewayProxyEventV2WithJWTAuthorizer;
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

test("it won't start without every setting, so it can't run without a limit", () => {
  expect(readSettings(environment)).toMatchObject({ mostMatches: 3, mostMinutes: 30 });
  for (const name of Object.keys(environment)) {
    expect(() => readSettings({ ...environment, [name]: undefined })).toThrow(name);
  }
  expect(() => readSettings({ ...environment, MOST_MATCHES: "lots" })).toThrow("MOST_MATCHES");
});
