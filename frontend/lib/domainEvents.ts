export type DomainEventTopic =
  "audit_logs" | "transactions" | "sms_logs" | "orders" | "session";

type DomainEventListener = () => void;

const listeners = new Map<DomainEventTopic, Set<DomainEventListener>>();

/**
 * Lightweight typed Observer (Subject/Pub-Sub) for cross-module UI refresh.
 * Domain writes stay atomic inside Rust/SQLite transactions; hooks emit after `Ok(...)`.
 */
export const domainEvents = {
  subscribe(
    topic: DomainEventTopic,
    listener: DomainEventListener,
  ): () => void {
    let bucket = listeners.get(topic);
    if (!bucket) {
      bucket = new Set();
      listeners.set(topic, bucket);
    }
    bucket.add(listener);
    return () => {
      bucket?.delete(listener);
      if (bucket && bucket.size === 0) {
        listeners.delete(topic);
      }
    };
  },

  emit(topic: DomainEventTopic): void {
    const bucket = listeners.get(topic);
    if (!bucket) return;
    for (const listener of bucket) {
      listener();
    }
  },

  emitMany(topics: DomainEventTopic[]): void {
    for (const topic of topics) {
      domainEvents.emit(topic);
    }
  },
};
