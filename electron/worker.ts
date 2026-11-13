import { Service } from '../server/service';
const service = new Service(process.argv[2]);
process.parentPort.on(
  'message',
  async ({ data }: { data: { id: number; method: string; payload: unknown } }) => {
    try {
      const result = await service.call(data.method, data.payload);
      process.parentPort.postMessage({ id: data.id, result });
    } catch (error) {
      process.parentPort.postMessage({
        id: data.id,
        error: error instanceof Error ? error.message : 'Erreur locale.',
      });
    }
  },
);
process.on('exit', () => service.close());
