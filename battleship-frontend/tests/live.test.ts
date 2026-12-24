import { test } from "node:test";
import { strict as assert } from "node:assert";
import { isChatMessage, mergeMessages, unreadCount } from "../app/lib/chat";
import { oneAtATime } from "../app/lib/oneAtATime";
import type { ChatMessage } from "../app/lib/types";

const message = (minute: number, content = "hola", sender = "alba"): ChatMessage =>
  ({ sender, content, type: "CHAT", receivedAt: new Date(Date.UTC(2026, 0, 1, 12, minute)).toISOString() });

test("a burst of calls runs once more at the end, never two at a time", async () => {
  const waiting: Array<() => void> = [];
  let runs = 0;
  const run = oneAtATime(() => {
    runs += 1;
    return new Promise<void>((resolve) => waiting.push(resolve));
  });
  const first = run();
  const rest = [run(), run(), run()];
  assert.equal(runs, 1);
  waiting[0]();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(runs, 2);
  waiting[1]();
  await Promise.all([first, ...rest]);
  assert.equal(runs, 2);
  void run();
  assert.equal(runs, 3);
});

test("a run that fails does not block the next one", async () => {
  let fail = true;
  const run = oneAtATime(async () => { if (fail) throw new Error("no connection"); });
  await assert.rejects(run());
  fail = false;
  await run();
});

test("a message that arrives twice is shown once and in its place", () => {
  const known = [message(1), message(3)];
  assert.equal(mergeMessages(known, [message(1)]), known);
  assert.deepEqual(mergeMessages(known, [message(2), message(3)]).map((item) => item.receivedAt), [1, 2, 3].map((minute) => message(minute).receivedAt));
  assert.equal(mergeMessages(known, [message(1, "hola", "bruno")]).length, 3);
  assert.equal(mergeMessages([], Array.from({ length: 60 }, (_, minute) => message(minute))).length, 50);
});

test("only what arrived after the last read message counts as unread", () => {
  const messages = [message(1), message(2), message(3)];
  assert.equal(unreadCount(messages, null), 3);
  assert.equal(unreadCount(messages, messages[1].receivedAt), 1);
  assert.equal(unreadCount(messages, messages[2].receivedAt), 0);
});

test("anything that is not a message is left out", () => {
  assert.equal(isChatMessage(message(1)), true);
  assert.equal(isChatMessage(null), false);
  assert.equal(isChatMessage({ sender: "alba" }), false);
});
