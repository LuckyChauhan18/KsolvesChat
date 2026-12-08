const http = require('http');
require('dotenv').config();
const app = require('./app');
const { initDb } = require('./config/initDb');
const { initSocket } = require('./socket/socketManager');

const PORT = Number(process.env.PORT) || 5000;

async function startServer() {
  await initDb();
  const server = http.createServer(app);
  const io = initSocket(server);
  app.set('io', io);

  server.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
