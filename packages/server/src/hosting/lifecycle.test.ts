import type { AddressInfo } from "node:net";
import { expect, test, vi } from "vitest";
import { createLifecycleServer } from "./lifecycle.ts";

test("a match starts once, but a failed start can be tried again", async () => {
  const onRun = vi.fn(async () => {}).mockRejectedValueOnce(new Error("Not this time"));
  const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
  const server = createLifecycleServer({ onRun, onTerminate: async () => {} });
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const { port } = server.address() as AddressInfo;
  const run = async (): Promise<number> => {
    const url = `http://localhost:${port}/aws/lambda-microvms/runtime/v1/run`;
    const body = JSON.stringify({ microvmId: "a-match", runHookPayload: "hello" });
    return (await fetch(url, { method: "POST", body })).status;
  };

  expect([await run(), await run(), await run()]).toEqual([500, 200, 409]);
  expect(onRun).toHaveBeenCalledTimes(2);
  expect(onRun).toHaveBeenLastCalledWith("a-match", "hello");
  quiet.mockRestore();
  server.close();
});
