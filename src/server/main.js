import { createApp } from './app.js';
import { loadConfig, startupWarnings } from './config.js';

const config = loadConfig(process.env);
const host = process.env.HOST || (config.nodeEnv === 'production' ? '0.0.0.0' : '127.0.0.1');

for (const warning of startupWarnings(config, process.env)) console.warn(warning);

createApp(config).listen(config.port, host, () => {
  console.log(`HEVY PET listening on ${host}:${config.port} (${config.appOrigin})`);
});
