"use client";

import SockJS from "sockjs-client";
import { Client, type StompSubscription } from "@stomp/stompjs";
import { realtimeUrl } from "./api";

/** The whole page shares one connection. Its parts only say what they want to hear. */
export type RealtimeListener = {
  topics: string[];
  onMessage: (topic: string, body: string) => void;
  /** Called at once and every time something may have been missed. */
  onSync: () => void;
};

/** The server sends something at least every 25 s. A longer silence is a dead connection. */
const SILENCE_MS = 40_000;
const CHECK_MS = 5_000;
/** Shorter cuts are not worth a warning. */
const NOTICE_MS = 2_000;
/** Between one page and the next nobody listens for a moment. */
const IDLE_MS = 3_000;
/** The server never says when a subscription starts to count. What changed just before that is read again. */
const SETTLE_MS = 2_000;

const listeners = new Set<RealtimeListener>();
const subscriptions = new Map<string, StompSubscription>();
const watchers = new Set<() => void>();
let client: Client | null = null;
let heardAt = 0;
let offline = false;
let offlineTimer: ReturnType<typeof setTimeout> | undefined;
let idleTimer: ReturnType<typeof setTimeout> | undefined;
let settleTimer: ReturnType<typeof setTimeout> | undefined;
let checkTimer: ReturnType<typeof setInterval> | undefined;

export function listen(listener: RealtimeListener) {
  listeners.add(listener);
  clearTimeout(idleTimer);
  if (client) matchTopics();
  else open();
  listener.onSync();
  return () => {
    listeners.delete(listener);
    matchTopics();
    if (!listeners.size) idleTimer = setTimeout(close, IDLE_MS);
  };
}

export function subscribeOffline(watcher: () => void) {
  watchers.add(watcher);
  return () => void watchers.delete(watcher);
}

export const isOffline = () => offline;

function open() {
  heardAt = Date.now();
  client = new Client({
    // STOMP calls the factory again after every cut: a SockJS socket cannot be opened twice.
    webSocketFactory: () => {
      const socket = new SockJS(realtimeUrl());
      socket.addEventListener("heartbeat", heard);
      return socket;
    },
    reconnectDelay: 2_000,
    onConnect: () => {
      heard();
      warn(false);
      matchTopics();
      syncAll();
    },
    onWebSocketClose: () => {
      subscriptions.clear();
      warn(true);
    },
  });
  client.activate();
  warn(true);
  checkTimer = setInterval(check, CHECK_MS);
  document.addEventListener("visibilitychange", returned);
  window.addEventListener("online", returned);
}

function close() {
  const closing = client;
  client = null;
  subscriptions.clear();
  warn(false);
  clearTimeout(settleTimer);
  clearInterval(checkTimer);
  document.removeEventListener("visibilitychange", returned);
  window.removeEventListener("online", returned);
  void closing?.deactivate();
}

function matchTopics() {
  if (!client?.connected) return;
  const wanted = new Set([...listeners].flatMap((listener) => listener.topics));
  for (const [topic, subscription] of subscriptions) {
    if (wanted.has(topic)) continue;
    subscription.unsubscribe();
    subscriptions.delete(topic);
  }
  for (const topic of wanted) {
    if (subscriptions.has(topic)) continue;
    subscriptions.set(topic, client.subscribe(topic, ({ body }) => {
      heard();
      listeners.forEach((listener) => {
        if (listener.topics.includes(topic)) listener.onMessage(topic, body);
      });
    }));
    clearTimeout(settleTimer);
    settleTimer = setTimeout(syncAll, SETTLE_MS);
  }
}

function heard() {
  heardAt = Date.now();
}

/** Also in a hidden tab: whoever waits there for a rival or for their turn hears it. */
function syncAll() {
  listeners.forEach((listener) => listener.onSync());
}

/** A phone that wakes up may not know yet that its connection is gone. */
function reviveIfDead() {
  if (client?.connected && Date.now() - heardAt > SILENCE_MS) client.forceDisconnect();
}

function returned() {
  if (document.visibilityState !== "visible") return;
  reviveIfDead();
  syncAll();
}

function check() {
  reviveIfDead();
  // Without a live connection the page still keeps up, only slower. A hidden one waits for the connection.
  if (!client?.connected && document.visibilityState === "visible") syncAll();
}

/** Counts from the first cut: failed attempts to come back do not start the wait again. */
function warn(cut: boolean) {
  if (cut) {
    offlineTimer ??= setTimeout(show, NOTICE_MS, true);
    return;
  }
  clearTimeout(offlineTimer);
  offlineTimer = undefined;
  show(false);
}

function show(cut: boolean) {
  if (offline === cut) return;
  offline = cut;
  watchers.forEach((watcher) => watcher());
}
