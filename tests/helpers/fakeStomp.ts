import type { StompClientHooks, StompClientLike } from "@/modules/support-chat/utils/supportSocket";

interface Subscription {
  callback: (message: { body: string }) => void;
  receipt: string | undefined;
  unsubscribed: boolean;
}

/** A STOMP client that does nothing by itself: the test plays the server (CONNECTED, RECEIPT, ERROR, a frame, a hang-up). */
export class FakeStompClient implements StompClientLike {
  connected = false;
  activated = false;
  deactivated = false;
  readonly subscriptions = new Map<string, Subscription>();
  /** Every destination subscribed to, in order, even after it was unsubscribed. */
  readonly subscribeCalls: string[] = [];
  readonly receiptHeaders = new Map<string, string | undefined>();
  private readonly watchers = new Map<string, () => void>();

  constructor(readonly hooks: StompClientHooks) {}

  activate() {
    this.activated = true;
  }

  deactivate() {
    this.deactivated = true;
    this.connected = false;
  }

  watchForReceipt(receiptId: string, callback: () => void) {
    this.watchers.set(receiptId, callback);
  }

  subscribe(destination: string, callback: (message: { body: string }) => void, headers?: { receipt?: string }) {
    this.subscribeCalls.push(destination);
    this.receiptHeaders.set(destination, headers?.receipt);
    const record: Subscription = { callback, receipt: headers?.receipt, unsubscribed: false };
    this.subscriptions.set(destination, record);
    return {
      unsubscribe: () => {
        record.unsubscribed = true;
        if (this.subscriptions.get(destination) === record) this.subscriptions.delete(destination);
      },
    };
  }

  /** The server answered CONNECT. It does so for ANY token: it proves nothing. */
  open() {
    this.connected = true;
    this.hooks.onConnected();
  }

  /** The server accepted the subscriptions: a RECEIPT for each (or for one destination). */
  confirm(destination?: string) {
    for (const [dest, record] of this.subscriptions) {
      if (destination !== undefined && dest !== destination) continue;
      if (record.receipt) this.watchers.get(record.receipt)?.();
    }
  }

  /** CONNECTED followed by the RECEIPTs: a connection that really works. */
  openAndConfirm() {
    this.open();
    this.confirm();
  }

  /** The server refuses the subscription: an ERROR frame (with the `receipt-id`), then it hangs up. */
  refuse() {
    this.hooks.onError("No tiene acceso al destino");
    this.connected = false;
    this.subscriptions.clear();
    this.hooks.onClosed();
  }

  /** The socket closed (the server went away, the network dropped). */
  drop() {
    this.connected = false;
    this.subscriptions.clear();
    this.hooks.onClosed();
  }

  emit(destination: string, event: object | string) {
    this.subscriptions.get(destination)?.callback({ body: typeof event === "string" ? event : JSON.stringify(event) });
  }
}

/** A factory that remembers the clients it made: the controller makes one per attempt. */
export const fakeStompFactory = () => {
  const clients: FakeStompClient[] = [];
  const createClient = (hooks: StompClientHooks) => {
    const client = new FakeStompClient(hooks);
    clients.push(client);
    return client;
  };
  return { createClient, clients, latest: () => clients[clients.length - 1] };
};
