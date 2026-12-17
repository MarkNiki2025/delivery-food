import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Job, Queue } from 'bullmq';
import { DISPATCH_QUEUE, DispatchService } from '../dispatch.service.js';

const SWEEP_EVERY_MS = 5000;

@Processor(DISPATCH_QUEUE, { autorun: false, concurrency: 1 })
export class DispatchProcessor extends WorkerHost implements OnApplicationBootstrap {
  constructor(
    @InjectQueue(DISPATCH_QUEUE) private readonly queue: Queue,
    private readonly dispatch: DispatchService,
    private readonly config: ConfigService,
  ) {
    super();
  }

  async onApplicationBootstrap(): Promise<void> {
    if (!this.config.get<boolean>('DISPATCH_JOBS_ENABLED')) return;
    await this.queue.upsertJobScheduler('sweep', { every: SWEEP_EVERY_MS }, { name: 'sweep' });
    void this.worker.run();
  }

  async process(job: Job): Promise<void> {
    if (job.name === 'sweep') return this.dispatch.sweep();
    throw new Error(`Unknown dispatch job: ${job.name}`);
  }
}
