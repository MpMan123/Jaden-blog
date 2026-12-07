import { fileURLToPath } from 'node:url';

/** @type {import('next').NextConfig} */
const isVercel = process.env.VERCEL === '1';
const cmsRuntime = process.env.CMS_RUNTIME === '1';
const basePath = process.env.BLOG_BASE_PATH ?? (isVercel ? '' : '/jaden-blog');

const nextConfig = {
  agentRules: false,
  experimental: { agentUpgrade: false },
  /* config options here */
  turbopack: {
      rules: {
        '*.md': {
          loaders: ['raw-loader'],
          as: '*.js',
        },
      },
    },
  reactCompiler: process.env.NODE_ENV !== 'development',
  // JSX in src/pages belongs to React Router. Webpack needs multiple extensions.
  pageExtensions: cmsRuntime ? ['cms.js', 'js'] : ['js', 'mjs'],
  ...(cmsRuntime && !isVercel ? { distDir: '.next-cms' } : {}),
  ...(!cmsRuntime ? { output: 'export' } : {}),
  trailingSlash: true,
  basePath: basePath,
  env: {
    NEXT_PUBLIC_BASE_PATH: basePath,
    NEXT_PUBLIC_CMS_ENABLED: cmsRuntime ? '1' : '0',
  },
  ...(process.env.NODE_ENV === 'development' && basePath ? {
    async redirects() {
      return [
        {
          source: '/',
          destination: `${basePath}/`,
          basePath: false,
          permanent: false,
        },
      ];
    }
  } : {}),
  images: {
    unoptimized: true,
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'images.unsplash.com',
      },
    ],
  },
  devIndicators: false,
  webpack: (config, { dev, webpack }) => {
    if (dev) {
      config.plugins.push(
        new webpack.NormalModuleReplacementPlugin(
          /^\.\/blog-fonts$/,
          fileURLToPath(new URL('./src/app/blog-fonts.dev.js', import.meta.url))
        )
      );
    }
    config.module.rules.push({
      test: /\.md$/,
      type: 'asset/source',
    });
    return config;
  },
};

export default nextConfig;
