/* db.js — connexion Postgres + initialisation des tables */
const { Pool } = require('pg');

const connectionString = process.env.DATABASE_URL;

// Sur Railway, DATABASE_URL est fourni par le plugin Postgres.
const pool = new Pool(
  connectionString
    ? {
        connectionString,
        // Railway/Heroku exigent souvent SSL en production
        ssl: process.env.PGSSL === 'disable' ? false : { rejectUnauthorized: false },
      }
    : {} // config locale via variables PG* si pas d'URL
);

async function init() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id          SERIAL PRIMARY KEY,
      email       TEXT UNIQUE NOT NULL,
      password    TEXT NOT NULL,
      created_at  TIMESTAMPTZ DEFAULT now()
    );
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS wardrobes (
      user_id     INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      items       JSONB NOT NULL DEFAULT '[]',
      updated_at  TIMESTAMPTZ DEFAULT now()
    );
  `);
  console.log('[db] tables prêtes');
}

module.exports = { pool, init };
