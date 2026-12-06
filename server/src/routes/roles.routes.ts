import { Router } from 'express';
import { createCrudRouter } from '../lib/crud.js';

const router = Router();

router.use(
  createCrudRouter({
    model: 'role',
    readPermission: 'roles.view',
    writePermission: 'roles.manage',
    searchFields: ['name', 'description'],
    allowedFields: ['name', 'description', 'permissions'],
    orderBy: { name: 'asc' },
  }),
);

export default router;
