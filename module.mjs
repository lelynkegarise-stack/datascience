import { appRoot } from '@prisma/composer';
import { postgres } from '@prisma/composer-prisma-cloud/orm';
import service, { orm } from './dist/service.mjs';

export default appRoot('project-pomadoro', ({ provision }) => {
  const db = provision(
    postgres({ name: 'db', contract: orm, config: './prisma.config.ts' }),
  );
  provision(service, { deps: { db } });
});
