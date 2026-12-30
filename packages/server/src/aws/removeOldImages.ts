import {
  ConflictException,
  DeleteMicrovmImageVersionCommand,
  GetMicrovmImageCommand,
  LambdaMicrovmsClient,
  paginateListMicrovmImageVersions,
  paginateListMicrovms,
} from "@aws-sdk/client-lambda-microvms";

/** Every deploy leaves the previous copy of the match server behind, and AWS charges to keep it. */
export async function removeOldImages(client: LambdaMicrovmsClient, image: string): Promise<void> {
  const imageIdentifier = image;
  const { latestActiveImageVersion } = await client.send(
    new GetMicrovmImageCommand({ imageIdentifier }),
  );
  if (!latestActiveImageVersion) return;

  const keep = new Set<string | undefined>([latestActiveImageVersion]);
  for await (const { items } of paginateListMicrovms({ client }, { imageIdentifier })) {
    for (const match of items ?? []) if (match.state !== "TERMINATED") keep.add(match.imageVersion);
  }

  for await (const { items } of paginateListMicrovmImageVersions({ client }, { imageIdentifier })) {
    for (const { imageVersion, state } of items ?? []) {
      // One still being built is newer than the latest that works.
      const isFinished = state === "SUCCESSFUL" || state === "FAILED";
      if (!isFinished || keep.has(imageVersion)) continue;
      try {
        await client.send(new DeleteMicrovmImageVersionCommand({ imageIdentifier, imageVersion }));
        console.log(`Removed old match server ${imageVersion}`);
      } catch (error) {
        // It has just been put to use. The next run will get it.
        if (!(error instanceof ConflictException)) throw error;
      }
    }
  }
}

export async function handler(): Promise<void> {
  const image = process.env.MATCH_IMAGE;
  if (!image) throw new Error("MATCH_IMAGE isn't set");
  await removeOldImages(new LambdaMicrovmsClient(), image);
}
