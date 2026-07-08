import { Request, Response } from 'express';
import { ContactService } from '../services/ContactService';

export class ContactController {
  public static async list(req: Request, res: Response): Promise<void> {
    try {
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 50;
      const search = (req.query.search as string) || undefined;
      const offset = (page - 1) * limit;

      const result = await ContactService.listContacts(limit, offset, search);
      res.json(result);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }

  public static async create(req: Request, res: Response): Promise<void> {
    try {
      const { nome, whatsapp } = req.body;
      if (!nome || !whatsapp) {
        res.status(400).json({ error: 'Nome e WhatsApp são obrigatórios.' });
        return;
      }

      const contact = await ContactService.addContact(nome, whatsapp);
      res.status(201).json(contact);
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  }

  public static async update(req: Request, res: Response): Promise<void> {
    try {
      const id = parseInt(req.params.id);
      const { nome, whatsapp } = req.body;

      if (isNaN(id) || !nome || !whatsapp) {
        res.status(400).json({ error: 'ID, Nome e WhatsApp são obrigatórios.' });
        return;
      }

      const contact = await ContactService.editContact(id, nome, whatsapp);
      res.json(contact);
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  }

  public static async delete(req: Request, res: Response): Promise<void> {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        res.status(400).json({ error: 'ID inválido.' });
        return;
      }

      await ContactService.deleteContact(id);
      res.status(204).end();
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  }

  public static async deleteMany(req: Request, res: Response): Promise<void> {
    try {
      const { ids } = req.body;
      if (!Array.isArray(ids) || ids.length === 0) {
        res.status(400).json({ error: 'Lista de IDs inválida.' });
        return;
      }

      const deletedCount = await ContactService.deleteManyContacts(ids);
      res.json({ message: `${deletedCount} contatos excluídos.`, count: deletedCount });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }

  public static async importCsv(req: Request, res: Response): Promise<void> {
    try {
      const { csvText } = req.body;
      if (!csvText) {
        res.status(400).json({ error: 'Conteúdo CSV é obrigatório.' });
        return;
      }

      const stats = await ContactService.importFromCsv(csvText);
      res.json(stats);
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  }
}
