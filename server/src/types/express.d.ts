import 'express';

declare global {
  namespace Express {
    interface AuthUser {
      id: string;
      email: string;
      firstName: string;
      lastName: string;
      status: string;
      role: {
        id: string;
        name: string;
        permissions: string[];
      };
    }

    interface Request {
      user?: AuthUser;
    }
  }
}

export {};
