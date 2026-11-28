import { randomUUID } from "node:crypto";

export interface DevMailboxMessage {
  id: string;
  receivedAt: string;
  from: string;
  to: string;
  subject: string;
  text: string;
}

const MAX_MESSAGES = 30;
const MAX_AGE_MS = 60 * 60 * 1000;
const messages: DevMailboxMessage[] = [];

export function captureDevEmail(message: Omit<DevMailboxMessage, "id" | "receivedAt">): void {
  const now = Date.now();
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    if (now - Date.parse(messages[index].receivedAt) > MAX_AGE_MS) messages.splice(index, 1);
  }
  messages.unshift({ ...message, id: randomUUID(), receivedAt: new Date(now).toISOString() });
  if (messages.length > MAX_MESSAGES) messages.length = MAX_MESSAGES;
}

export function getDevMailboxMessages(): DevMailboxMessage[] {
  const cutoff = Date.now() - MAX_AGE_MS;
  return messages.filter(message => Date.parse(message.receivedAt) >= cutoff);
}
