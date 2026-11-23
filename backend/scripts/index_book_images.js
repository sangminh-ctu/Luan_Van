const path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '../.env'), quiet: true });
const { sequelize } = require('../src/config/database');
const imageSearchService = require('../src/services/image-search.service');

async function run() {
    const force = process.argv.includes('--force');
    const modelArg = process.argv.find(arg => arg.startsWith('--model='));
    const targetModelVersion = modelArg ? modelArg.split('=')[1] : imageSearchService.DEFAULT_MODEL_VERSION;

    try {
        const summary = await imageSearchService.indexAllBookImages({
            targetModelVersion,
            force,
            syncRam: true,
        });
        console.log(JSON.stringify(summary, null, 2));
    } catch (error) {
        console.error('Lỗi đồng bộ kho embedding:', error.message);
        process.exitCode = 1;
    } finally {
        await sequelize.close();
    }
}

run();
