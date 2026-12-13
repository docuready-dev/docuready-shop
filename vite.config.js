import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
function workspaceHeadersPlugin() {
    var applyHeaders = function (req, res, next) {
        var _a;
        if ((_a = req.url) === null || _a === void 0 ? void 0 : _a.startsWith('/workspace')) {
            res.setHeader('X-Robots-Tag', 'noindex, nofollow');
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
        }
        next();
    };
    return {
        name: 'workspace-security-headers',
        configureServer: function (server) {
            server.middlewares.use(applyHeaders);
        },
        configurePreviewServer: function (server) {
            server.middlewares.use(applyHeaders);
        },
    };
}
// https://vitejs.dev/config/
export default defineConfig({
    plugins: [react(), workspaceHeadersPlugin()],
    base: '/',
    resolve: {
        alias: {
            '@': path.resolve(__dirname, './src'),
        },
    },
    server: {
        port: 3000,
        open: true,
    },
    build: {
        rollupOptions: {
            output: {
                manualChunks: {
                    'vendor-react': ['react', 'react-dom', 'react-router-dom'],
                    'vendor-motion': ['framer-motion'],
                    'vendor-icons': ['lucide-react'],
                    'vendor-firebase': ['firebase/app', 'firebase/auth', 'firebase/firestore'],
                },
            },
        },
        chunkSizeWarningLimit: 600,
    },
});
