import { getDatabase } from './connection';

export async function runMigrations(): Promise<void> {
  const db = await getDatabase();

  // 1. Logs table
  await db.exec(`
    CREATE TABLE IF NOT EXISTS logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
      type TEXT NOT NULL,
      message TEXT NOT NULL,
      details TEXT
    );
  `);

  // 2. Contatos table
  await db.exec(`
    CREATE TABLE IF NOT EXISTS contatos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nome TEXT NOT NULL,
      whatsapp TEXT UNIQUE NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // 3. Campanhas table
  await db.exec(`
    CREATE TABLE IF NOT EXISTS campanhas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nome TEXT NOT NULL,
      mensagem TEXT NOT NULL,
      status TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // 4. Fluxos table
  await db.exec(`
    CREATE TABLE IF NOT EXISTS fluxos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nome TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // 5. Fluxo_etapas table
  await db.exec(`
    CREATE TABLE IF NOT EXISTS fluxo_etapas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      fluxo_id INTEGER NOT NULL REFERENCES fluxos(id) ON DELETE CASCADE,
      ordem INTEGER NOT NULL,
      mensagem TEXT NOT NULL,
      tempo_espera INTEGER NOT NULL,
      tempo_unidade TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // 6. Execucao_fluxo table
  await db.exec(`
    CREATE TABLE IF NOT EXISTS execucao_fluxo (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      contato_id INTEGER NOT NULL REFERENCES contatos(id) ON DELETE CASCADE,
      fluxo_id INTEGER NOT NULL REFERENCES fluxos(id) ON DELETE CASCADE,
      etapa_atual_id INTEGER REFERENCES fluxo_etapas(id) ON DELETE SET NULL,
      status TEXT NOT NULL,
      agendado_para DATETIME NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // 7. Fila_envio table
  await db.exec(`
    CREATE TABLE IF NOT EXISTS fila_envio (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      contato_id INTEGER NOT NULL REFERENCES contatos(id) ON DELETE CASCADE,
      mensagem TEXT NOT NULL,
      status TEXT NOT NULL,
      agendado_para DATETIME NOT NULL,
      enviado_em DATETIME,
      erro_mensagem TEXT,
      tentativas INTEGER NOT NULL DEFAULT 0,
      campanha_id INTEGER REFERENCES campanhas(id) ON DELETE CASCADE,
      execucao_fluxo_id INTEGER REFERENCES execucao_fluxo(id) ON DELETE CASCADE,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // Migration: add tentativas column if it doesn't exist (for existing databases)
  try {
    await db.exec(`ALTER TABLE fila_envio ADD COLUMN tentativas INTEGER NOT NULL DEFAULT 0;`);
  } catch {
    // Column already exists — ignore
  }
}
