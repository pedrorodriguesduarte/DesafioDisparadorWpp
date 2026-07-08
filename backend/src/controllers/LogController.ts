import { Request, Response } from 'express';
import { LogRepository } from '../repositories/LogRepository';

export class LogController {
  public static async list(req: Request, res: Response): Promise<void> {
    try {
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 100;
      const offset = (page - 1) * limit;

      const type = (req.query.type as string) || undefined;
      const search = (req.query.search as string) || undefined;

      const result = await LogRepository.findAll(limit, offset, type, search);
      res.json(result);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }
}
