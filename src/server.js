/**
 * BuildConnect Backend Server Entry Point
 * Starts HTTP server and initializes database connection.
 */

const app = require('./app');
const env = require('./config/env');
const { connectDB, disconnectDB } = require('./config/database');

const startServer = async () => {
  try {
    // Attempt database connection check on startup
    console.log('🔄 Initializing BuildConnect Backend...');
    await connectDB();

    // Start listening on configured PORT
    const server = app.listen(env.PORT, () => {
      console.log('==================================================');
      console.log(`🚀 BuildConnect Server running in [${env.NODE_ENV}] mode`);
      console.log(`📡 URL: http://localhost:${env.PORT}`);
      console.log(`🩺 Health check: http://localhost:${env.PORT}/api/health`);
      console.log(`🗄️  Database health check: http://localhost:${env.PORT}/api/health/db`);
      console.log('==================================================');
    });

    // Graceful Shutdown Handlers
    const handleShutdown = async (signal) => {
      console.log(`\n🛑 Received ${signal}. Starting graceful shutdown...`);
      server.close(async () => {
        console.log('🔒 HTTP server closed.');
        await disconnectDB();
        console.log('✅ Graceful shutdown completed.');
        process.exit(0);
      });

      // Force shutdown if cleanup takes too long
      setTimeout(() => {
        console.error('⚠️ Forcefully terminating after timeout');
        process.exit(1);
      }, 10000);
    };

    process.on('SIGTERM', () => handleShutdown('SIGTERM'));
    process.on('SIGINT', () => handleShutdown('SIGINT'));
  } catch (error) {
    console.error('💥 Fatal error during server startup:', error.message);
    process.exit(1);
  }
};

startServer();
