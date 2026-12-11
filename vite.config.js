import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { handleMsg91Session } from './api/_lib/msg91-session.js';

const customerOtpServerKeys = [
  'MSG91_AUTHKEY', 'VITE_SUPABASE_URL', 'SUPABASE_URL',
  'SUPABASE_SERVICE_ROLE_KEY', 'VITE_SUPABASE_PUBLISHABLE_KEY',
  'SUPABASE_PUBLISHABLE_KEY', 'MEDPOINT_MSG91_SESSION_SECRET',
];

export default defineConfig(({ mode }) => ({
  plugins: [react()],
  server: {
    host: '0.0.0.0', port: 5173, strictPort: true,
    configureServer(server) {
      const localEnv = loadEnv(mode, process.cwd(), '');
      customerOtpServerKeys.forEach((key) => {
        if (!process.env[key] && localEnv[key]) process.env[key] = localEnv[key];
      });
      server.middlewares.use('/api/msg91/session', (req, res, next) => {
        if (req.method !== 'POST') return next();
        void handleMsg91Session(req, res);
      });
    },
  },
  preview: { host: '0.0.0.0', port: 5173, strictPort: true },
}));
