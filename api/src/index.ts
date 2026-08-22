import { httpServerHandler } from 'cloudflare:node';
import { createApp } from './app';

const app = createApp();
const server = app.listen(8080);

export default httpServerHandler(server as any);






