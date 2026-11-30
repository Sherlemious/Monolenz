import { Router } from 'express';
import authRoutes from './auth';
import profileRoutes from './profiles.ts';
import resumeRoutes from './resumes';
import applicationRoutes from './applications';

const router: Router = Router();

router.use('/auth', authRoutes);
router.use('/profiles', profileRoutes);
router.use('/resumes', resumeRoutes);
router.use('/applications', applicationRoutes);

router.get('/', (req, res) => {
  res.json({
    version: 'v1',
    features: ['profiles', 'authentication', 'resumes', 'applications'],
    status: 'stable',
    endpoints: {
      auth: '/api/v1/auth',
      profiles: '/api/v1/profiles',
      resumes: '/api/v1/resumes',
      applications: '/api/v1/applications',
    },
  });
});

export default router;
