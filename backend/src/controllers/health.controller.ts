import { Request, Response } from 'express';
import { prisma } from '../prisma/client.js';

export const getHealth = async (_req: Request, res: Response): Promise<void> => {
  try {
    // Ping database to confirm database connection liveness
    await prisma.$queryRaw`SELECT 1`;
    res.status(200).json({ status: 'ok' });
  } catch {
    res.status(503).json({
      status: 'error',
      message: 'Database connection unavailable',
    });
  }
};
