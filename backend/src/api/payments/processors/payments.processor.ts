import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Job, Queue } from 'bullmq';
import { PaymentsService } from '../payments.service.js';

export const PAYMENTS_QUEUE = 'payments';

const SWEEP_EVERY_MS = 60_000;
const SWEEPS = ['reconcile', 'cancel-unpaid', 'accept-timeout'] as const;

@Processor(PAYMENTS_QUEUE, { autorun: false })
export class PaymentsProcessor extends WorkerHost implements OnApplicationBootstrap {
  constructor(
    @InjectQueue(PAYMENTS_QUEUE) private readonly queue: Queue,
    private readonly payments: PaymentsService,
    private readonly config: ConfigService,
  ) {
    super();
  }

  async onApplicationBootstrap(): Promise<void> {
    if (!this.config.get<boolean>('PAYMENT_JOBS_ENABLED')) return;
    await this.registerSchedulers();
    void this.worker.run();
  }

  async registerSchedulers(): Promise<void> {
    for (const name of SWEEPS) {
      await this.queue.upsertJobScheduler(name, { every: SWEEP_EVERY_MS }, { name });
    }
  }

  async process(job: Job): Promise<void> {
    if (job.name === 'reconcile') return this.payments.reconcilePending();
    if (job.name === 'cancel-unpaid') return this.payments.cancelUnpaid();
    if (job.name === 'accept-timeout') return this.payments.cancelNotAccepted();
    throw new Error(`Unknown payments job: ${job.name}`);
  }
}
