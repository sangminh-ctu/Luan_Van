const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
const { sequelize } = require('../src/config/database');

async function main() {
    const sqlPath = path.resolve(__dirname, '../../database/migrations/028_cleanup_unused_schema.sql');
    const sql = fs.readFileSync(sqlPath, 'utf8');
    await sequelize.query(sql);
    const [tables] = await sequelize.query(
        "SELECT count(*)::int AS cnt FROM pg_tables WHERE schemaname = 'public'"
    );
    console.log('Migration 028 applied successfully! Remaining public tables:', tables[0].cnt);
    await sequelize.close();
}

main().catch((err) => {
    console.error('Migration 028 failed:', err);
    process.exit(1);
});
