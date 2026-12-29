/**
 * Base repository for immutable blocks with content hashing
 */

import { PrismaClient, Prisma } from '@prisma/client';
import { createHash } from 'crypto';
import { BaseRepository } from '../../repositories/base.repository';
import { BlockEntity, BlockType } from '@monolenz/types/entities/blocks';

export class BlocksRepository extends BaseRepository<BlockEntity> {
  protected tableName = 'blocks';

  constructor(protected readonly db: PrismaClient) {
    super(db);
  }

  protected buildSearchConditions(_query: string): Record<string, unknown>[] {
    // Blocks are not searched directly - they're accessed via versions
    return [];
  }

  /**
   * Interactive transaction with a realistic budget. Prisma's default 5s timeout
   * is too tight on Workers, where every statement is a round trip to the
   * database region; a saved version must never 500 just for being slow.
   */
  async withTransaction<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    return this.prisma.$transaction(fn, { maxWait: 10_000, timeout: 30_000 });
  }

  async findBlockByHash(contentHash: string, tx?: Prisma.TransactionClient): Promise<BlockEntity | null> {
    const prisma = (tx || this.prisma) as any;
    return prisma.blocks.findUnique({ where: { content_hash: contentHash } });
  }

  async findManyByIds(ids: number[], tx?: Prisma.TransactionClient): Promise<BlockEntity[]> {
    if (ids.length === 0) return [];
    const prisma = (tx || this.prisma) as any;
    return prisma.blocks.findMany({ where: { id: { in: ids } } });
  }

  /**
   * Insert the base block unless one with this content already exists. When another
   * transaction is adding the same content, the insert waits for it and then reuses
   * its block. `created` tells the caller whether it still has to add the typed data.
   */
  async createBaseBlockIfMissing(
    data: { block_type: BlockType; content_hash: string },
    tx?: Prisma.TransactionClient
  ): Promise<{ id: number; created: boolean }> {
    const prisma = tx || this.prisma;
    const { count } = await prisma.blocks.createMany({ data: [data], skipDuplicates: true });
    const { id } = await prisma.blocks.findUniqueOrThrow({ where: { content_hash: data.content_hash } });
    return { id, created: count > 0 };
  }

  computeContentHash(blockType: BlockType, data: unknown): string {
    const extra = data && typeof data === 'object' ? (data as Record<string, unknown>) : { value: data };
    const payload = { block_type: blockType, ...extra };
    const stableString = this.stableStringify(payload);
    return createHash('sha256').update(stableString).digest('hex');
  }

  private stableStringify(value: unknown): string {
    const seen = new WeakSet();

    const stringify = (val: any): string => {
      if (val === null || val === undefined) {
        return String(val);
      }

      const type = typeof val;

      if (type === 'number' || type === 'boolean') {
        return String(val);
      }

      if (type === 'string') {
        return JSON.stringify(val);
      }

      if (type === 'bigint') {
        return val.toString();
      }

      if (val instanceof Date) {
        return JSON.stringify(val.toISOString());
      }

      if (val instanceof Array) {
        if (seen.has(val)) {
          return 'null';
        }
        seen.add(val);
        const items = val.map(stringify).join(',');
        return `[${items}]`;
      }

      if (type === 'object') {
        if (seen.has(val)) {
          return 'null';
        }
        seen.add(val);

        const keys = Object.keys(val).sort();
        const pairs = keys.map((key) => `"${key}":${stringify(val[key])}`).join(',');
        return `{${pairs}}`;
      }

      return 'null';
    };

    return stringify(value);
  }
}
