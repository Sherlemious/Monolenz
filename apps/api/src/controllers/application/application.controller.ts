import { Request, Response } from 'express';
import { asyncHandler } from '../../utils/async-handler';
import { ServiceContext } from '../../services/base.service';
import { ApplicationService } from '../../services/domain/application.service';
import { ApplicationRepository } from '../../repositories/profile/application.repository';
import { prisma } from '../../config/prisma';

function contextFrom(req: Request): ServiceContext {
  return {
    userId: req.userId,
    userRole: req.userRole,
    requestId: req.requestId,
    ipAddress: req.ip,
    userAgent: req.headers['user-agent'],
  };
}

class ApplicationController {
  private applicationService: ApplicationService;

  constructor() {
    this.applicationService = new ApplicationService(new ApplicationRepository(prisma));
  }

  list = asyncHandler(async (req: Request, res: Response) => {
    const applications = await this.applicationService.listMine(contextFrom(req));
    return res.success(applications, 'Applications retrieved successfully');
  });

  create = asyncHandler(async (req: Request, res: Response) => {
    const application = await this.applicationService.createMine(req.validatedBody, contextFrom(req));
    return res.success(application, 'Application created successfully');
  });

  get = asyncHandler(async (req: Request, res: Response) => {
    const application = await this.applicationService.getMine(req.validatedParams.id, contextFrom(req));
    return res.success(application, 'Application retrieved successfully');
  });

  update = asyncHandler(async (req: Request, res: Response) => {
    const application = await this.applicationService.updateMine(
      req.validatedParams.id,
      req.validatedBody,
      contextFrom(req)
    );
    return res.success(application, 'Application updated successfully');
  });

  delete = asyncHandler(async (req: Request, res: Response) => {
    await this.applicationService.deleteMine(req.validatedParams.id, contextFrom(req));
    return res.success(null, 'Application deleted successfully');
  });
}

export const applicationController = new ApplicationController();
