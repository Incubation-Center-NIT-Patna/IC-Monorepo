import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ['@repo/rbac'],
  async redirects() {
    return [
      { source: '/website', destination: '/main-website/notices', permanent: true },
      { source: '/website/:path*', destination: '/main-website/:path*', permanent: true },
      { source: '/induction', destination: '/induction/candidates', permanent: true },
      { source: '/evaluation', destination: '/induction/evaluation', permanent: true },
      { source: '/settings', destination: '/induction/settings', permanent: true },
    ];
  },
  turbopack: {
    root: path.resolve(__dirname, '../../'),
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'res.cloudinary.com',
      },
    ],
  },
};

export default nextConfig;
