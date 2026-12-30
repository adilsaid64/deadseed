import {
  DeleteMicrovmImageVersionCommand,
  GetMicrovmImageCommand,
  LambdaMicrovmsClient,
  ListMicrovmsCommand,
} from "@aws-sdk/client-lambda-microvms";
import { expect, test, vi } from "vitest";
import { removeOldImages } from "./removeOldImages.ts";

test("removes old copies of the server, but never the current one or any in use", async () => {
  const client = new LambdaMicrovmsClient({ region: "eu-west-2" });
  const removed: (string | undefined)[] = [];
  vi.spyOn(client, "send").mockImplementation(async (command: unknown) => {
    if (command instanceof GetMicrovmImageCommand) return { latestActiveImageVersion: "4" };
    if (command instanceof ListMicrovmsCommand) {
      return {
        items: [
          { state: "TERMINATED", imageVersion: "1" },
          { state: "RUNNING", imageVersion: "2" },
        ],
      };
    }
    if (command instanceof DeleteMicrovmImageVersionCommand) {
      removed.push(command.input.imageVersion);
      return {};
    }
    return {
      items: [
        { imageVersion: "1", state: "SUCCESSFUL" },
        { imageVersion: "2", state: "SUCCESSFUL" },
        { imageVersion: "3", state: "FAILED" },
        { imageVersion: "4", state: "SUCCESSFUL" },
        { imageVersion: "5", state: "IN_PROGRESS" },
      ],
    };
  });
  vi.spyOn(console, "log").mockImplementation(() => {});
  await removeOldImages(client, "an-image");
  expect(removed).toEqual(["1", "3"]);
});
