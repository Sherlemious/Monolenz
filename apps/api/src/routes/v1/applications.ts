import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { validate } from '../../middleware/validation';
import { applicationController } from '../../controllers/application/application.controller';
import {
  applicationCreateSchema,
  applicationIdParamsSchema,
  applicationUpdateSchema,
} from '@monolenz/types/validation/application-schemas';

const router: Router = Router();

router.use(authenticate);

router.get('/', applicationController.list);
router.post('/', validate({ body: applicationCreateSchema }), applicationController.create);
router.get('/:id', validate({ params: applicationIdParamsSchema }), applicationController.get);
router.put(
  '/:id',
  validate({ params: applicationIdParamsSchema, body: applicationUpdateSchema }),
  applicationController.update
);
router.delete('/:id', validate({ params: applicationIdParamsSchema }), applicationController.delete);

export default router;
