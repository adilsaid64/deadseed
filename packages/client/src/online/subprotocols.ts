/**
 * AWS lets a browser into a match by a token sent as a WebSocket "subprotocol". Colyseus has no
 * setting for that, so this adds them as each connection opens, including when it reconnects.
 * It must load before Colyseus, which keeps hold of whichever WebSocket it finds first.
 */
const protocolsByHost = new Map<string, readonly string[]>();

const NativeWebSocket = globalThis.WebSocket;

globalThis.WebSocket = class extends NativeWebSocket {
  constructor(url: string | URL, protocols?: string | string[]) {
    const extra = protocolsByHost.get(new URL(url).host);
    super(url, extra ? [...extra] : protocols);
  }
};

export function useSubprotocols(address: string, protocols: readonly string[]): void {
  if (protocols.length > 0) protocolsByHost.set(new URL(address).host, protocols);
}
