import { ContactRepository, Contact } from '../repositories/ContactRepository';
import { LogRepository } from '../repositories/LogRepository';

export class ContactService {
  public static async addContact(nome: string, whatsapp: string): Promise<Contact> {
    const cleanPhone = whatsapp.replace(/\D/g, '');
    if (!cleanPhone || cleanPhone.length < 8) {
      throw new Error('Número de WhatsApp inválido.');
    }

    const existing = await ContactRepository.findByWhatsapp(cleanPhone);
    if (existing) {
      throw new Error(`O contato com o WhatsApp ${cleanPhone} já existe.`);
    }

    const contact = await ContactRepository.create(nome, cleanPhone);
    await LogRepository.create('INFO', `Contato adicionado: ${nome} (${cleanPhone})`);
    return contact;
  }

  public static async editContact(id: number, nome: string, whatsapp: string): Promise<Contact> {
    const cleanPhone = whatsapp.replace(/\D/g, '');
    if (!cleanPhone || cleanPhone.length < 8) {
      throw new Error('Número de WhatsApp inválido.');
    }

    const existing = await ContactRepository.findByWhatsapp(cleanPhone);
    if (existing && existing.id !== id) {
      throw new Error(`Outro contato já utiliza o WhatsApp ${cleanPhone}.`);
    }

    const updated = await ContactRepository.update(id, nome, cleanPhone);
    if (!updated) {
      throw new Error('Contato não encontrado.');
    }

    await LogRepository.create('INFO', `Contato atualizado (ID ${id}): ${nome} (${cleanPhone})`);
    return updated;
  }

  public static async deleteContact(id: number): Promise<void> {
    const contact = await ContactRepository.findById(id);
    if (!contact) {
      throw new Error('Contato não encontrado.');
    }

    await ContactRepository.delete(id);
    await LogRepository.create('INFO', `Contato excluído: ${contact.nome} (${contact.whatsapp})`);
  }

  public static async deleteManyContacts(ids: number[]): Promise<number> {
    const deletedCount = await ContactRepository.deleteMany(ids);
    await LogRepository.create('INFO', `Exclusão em massa realizada: ${deletedCount} contatos excluídos.`);
    return deletedCount;
  }

  public static async listContacts(
    limit: number = 50,
    offset: number = 0,
    search?: string
  ): Promise<{ contacts: Contact[]; total: number }> {
    return ContactRepository.findAll(limit, offset, search);
  }

  /**
   * Imports contacts from a CSV string
   * CSV structure can be:
   * name,phone
   * nome;whatsapp
   * Supports headers and automatic index mapping
   */
  public static async importFromCsv(csvText: string): Promise<{ imported: number; skipped: number }> {
    const lines = csvText.split(/\r?\n/).map((line) => line.trim()).filter((line) => line.length > 0);
    if (lines.length === 0) {
      throw new Error('O arquivo CSV está vazio.');
    }

    // Determine delimiter (comma or semicolon)
    const firstLine = lines[0];
    const delimiter = firstLine.includes(';') ? ';' : ',';

    // Parse helper to handle quotes correctly
    const parseCSVLine = (line: string): string[] => {
      const result: string[] = [];
      let current = '';
      let inQuotes = false;

      for (let i = 0; i < line.length; i++) {
        const char = line[i];
        if (char === '"') {
          inQuotes = !inQuotes;
        } else if (char === delimiter && !inQuotes) {
          result.push(current.trim());
          current = '';
        } else {
          current += char;
        }
      }
      result.push(current.trim());
      return result.map(val => val.replace(/^["']|["']$/g, '').trim()); // Strip wrapping quotes
    };

    const firstRowCells = parseCSVLine(firstLine);
    let nameIdx = 0;
    let phoneIdx = 1;
    let hasHeader = false;

    // Detect header
    const isHeaderCell = (cell: string, keywords: string[]) =>
      keywords.some((kw) => cell.toLowerCase().includes(kw));

    const nameKeywords = ['nome', 'name', 'contato', 'contact', 'cliente', 'client'];
    const phoneKeywords = ['whatsapp', 'phone', 'telefone', 'celular', 'number', 'numero'];

    const matchesName = firstRowCells.some((cell) => isHeaderCell(cell, nameKeywords));
    const matchesPhone = firstRowCells.some((cell) => isHeaderCell(cell, phoneKeywords));

    if (matchesName || matchesPhone) {
      hasHeader = true;
      const nIdx = firstRowCells.findIndex((cell) => isHeaderCell(cell, nameKeywords));
      const pIdx = firstRowCells.findIndex((cell) => isHeaderCell(cell, phoneKeywords));
      if (nIdx !== -1) nameIdx = nIdx;
      if (pIdx !== -1) phoneIdx = pIdx;
    }

    const dataLines = hasHeader ? lines.slice(1) : lines;
    let imported = 0;
    let skipped = 0;

    for (const line of dataLines) {
      const cells = parseCSVLine(line);
      const name = cells[nameIdx];
      const phone = cells[phoneIdx];

      if (!name || !phone) {
        skipped++;
        continue;
      }

      const cleanPhone = phone.replace(/\D/g, '');
      if (cleanPhone.length < 8) {
        skipped++;
        continue;
      }

      try {
        const existing = await ContactRepository.findByWhatsapp(cleanPhone);
        if (existing) {
          // If contact already exists, update name and skip duplicate error
          await ContactRepository.update(existing.id, name, cleanPhone);
          imported++;
        } else {
          await ContactRepository.create(name, cleanPhone);
          imported++;
        }
      } catch (err) {
        skipped++;
      }
    }

    await LogRepository.create(
      'INFO',
      `Importação de contatos finalizada: ${imported} importados/atualizados, ${skipped} descartados.`
    );

    return { imported, skipped };
  }
}
