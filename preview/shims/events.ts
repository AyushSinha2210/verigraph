interface PushedEvent {
  body: never;
}

let tail = Promise.resolve();

/** Runs jobs one after another in the background, like the real queue with its concurrency limit of one. */
export class Queue {
  async push(events: PushedEvent[]): Promise<void> {
    for (const event of events) {
      tail = tail.then(async () => {
        const { jobConsumer } = await import('../../src/handlers/queue');
        await jobConsumer(event, { installContext: 'preview' }).catch(console.error);
      });
    }
  }
}
