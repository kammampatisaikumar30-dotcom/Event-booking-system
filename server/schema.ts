import { readFile } from 'node:fs/promises';

export function databaseSchema() {
  return readFile('netlify/database/migrations/20261210000000_initial.sql', 'utf8');
}