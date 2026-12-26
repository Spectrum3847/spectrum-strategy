import { useSyncExternalStore } from "react";

type Message = { type: "hello" | "here" | "bye"; id: string };

const beatMs = 20_000;
const expireMs = 150_000;

export class TabWatch {
  private seen = new Map<string, number>();
  private listeners = new Set<() => void>();
  private timer: ReturnType<typeof setInterval> | undefined;

  constructor(
    private channel: Pick<
      BroadcastChannel,
      "postMessage" | "close" | "onmessage"
    >,
    private id: string,
    private now: () => number = Date.now,
  ) {
    channel.onmessage = (e: MessageEvent<Message>) => this.receive(e.data);
  }

  start() {
    this.send("hello");
    this.timer = setInterval(() => {
      this.send("here");
      this.prune();
    }, beatMs);
  }

  stop() {
    this.send("bye");
    clearInterval(this.timer);
  }

  count() {
    return this.seen.size;
  }

  subscribe(listener: () => void) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  receive(m: Message | undefined) {
    if (!m || typeof m.id !== "string" || m.id === this.id) return;
    const before = this.seen.size;
    if (m.type === "bye") this.seen.delete(m.id);
    else this.seen.set(m.id, this.now());
    if (m.type === "hello") this.send("here");
    if (this.seen.size !== before) this.emit();
  }

  prune() {
    const before = this.seen.size;
    for (const [id, at] of this.seen) {
      if (this.now() - at > expireMs) this.seen.delete(id);
    }
    if (this.seen.size !== before) this.emit();
  }

  private send(type: Message["type"]) {
    this.channel.postMessage({ type, id: this.id } satisfies Message);
  }

  private emit() {
    for (const listener of this.listeners) listener();
  }
}

let watch: TabWatch | null = null;

export function startTabWatch() {
  if (watch || typeof BroadcastChannel === "undefined") return;
  watch = new TabWatch(
    new BroadcastChannel("spectrum-tabs"),
    crypto.randomUUID?.() ?? Math.random().toString(36).slice(2),
  );
  watch.start();
  window.addEventListener("pagehide", () => watch?.stop());
  window.addEventListener("pageshow", (e) => {
    if (e.persisted) watch?.start();
  });
}

const subscribe = (listener: () => void) =>
  watch?.subscribe(listener) ?? (() => undefined);

export const useOtherTabs = (): number =>
  useSyncExternalStore(subscribe, () => watch?.count() ?? 0);
