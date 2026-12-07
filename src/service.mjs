import { compute } from '@prisma/composer-prisma-cloud';
import nodeBuild from '@prisma/composer/node';
import { dataContract, postgres } from '@prisma/composer-prisma-cloud/orm';
import contractJson from './prisma/contract.json' with { type: 'json' };

export const orm = dataContract(contractJson);

export default compute({
  name: 'web',
  deps: { db: postgres(orm) },
  build: nodeBuild({
    module: import.meta.url,
    dir: '.',
    entry: 'server.mjs',
    dependencies: 'external',
  }),
});
