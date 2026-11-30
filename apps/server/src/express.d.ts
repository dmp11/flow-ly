import type { Role } from '@flowly/shared';

declare global {
  namespace Express {
    interface Request {
      user?: { id: string; email: string; name: string };
      projectRole?: Role;
      membershipId?: string;
      projectId?: string;
    }
  }
}

export {};
