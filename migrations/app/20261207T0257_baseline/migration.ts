#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/33e4959b7f8c657397dde5dda4829736ee987057ee3d4f988104afda1ccd2946/contract';
import endContract from '../../snapshots/33e4959b7f8c657397dde5dda4829736ee987057ee3d4f988104afda1ccd2946/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  checkExpression,
  col,
  primaryKey,
  sql,
} from '@prisma/orm-postgres/migration';

export default class M extends Migration<never, End> {
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createSchema({ schema: 'public' }),
      this.createTable({
        schema: 'public',
        table: 'recipes',
        columns: [
          col('directions', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('ingredients', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('name', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('nodeIds', 'int4[]', {
            notNull: true,
            codecRef: { codecId: 'pg/int4@1', many: true },
          }),
          col('rating', 'float8', { codecRef: { codecId: 'pg/float8@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'recipes_nodeIds_elem_not_null_4c90add8',
            sql`array_position("nodeIds", NULL) IS NULL`,
          ),
        ],
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
