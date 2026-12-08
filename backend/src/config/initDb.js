const fs = require('fs');
const path = require('path');
const { Client } = require('pg');
const { pool } = require('./db');
require('dotenv').config();

async function ensureDatabaseExists() {
  const dbName = process.env.DB_NAME || 'ksolves_chat';
  const adminClient = new Client({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 5432,
    database: 'postgres',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || 'postgres',
  });

  await adminClient.connect();
  try {
    const result = await adminClient.query(
      'SELECT 1 FROM pg_database WHERE datname = $1',
      [dbName]
    );

    if (result.rowCount === 0) {
      // Safe identifier quoting since dbName comes from env config
      const safeName = dbName.replace(/"/g, '""');
      await adminClient.query(`CREATE DATABASE "${safeName}"`);
      console.log(`Database "${dbName}" created.`);
    }
  } finally {
    await adminClient.end();
  }
}

async function initDb() {
  await ensureDatabaseExists();
  const schemaPath = path.join(__dirname, 'schema.sql');
  const schemaSql = fs.readFileSync(schemaPath, 'utf8');
  await pool.query(schemaSql);
  console.log('Database schema initialized successfully.');
}

if (require.main === module) {
  initDb()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Failed to initialize database:', err);
      process.exit(1);
    });
}

module.exports = { initDb };

