/** For tests. Import this before the Colyseus client, to keep every raw message it is sent. */
const NativeWebSocket = globalThis.WebSocket;

export const frames: { url: string; at: number; bytes: Buffer }[] = [];

globalThis.WebSocket = class extends NativeWebSocket {
  constructor(...options: ConstructorParameters<typeof NativeWebSocket>) {
    super(...options);
    this.addEventListener("message", ({ data }) => {
      if (data instanceof ArrayBuffer) {
        frames.push({ url: this.url, at: performance.now(), bytes: Buffer.from(data) });
      }
    });
  }
};
