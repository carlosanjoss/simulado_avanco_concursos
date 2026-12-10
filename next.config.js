/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    remotePatterns: [],
  },
  serverExternalPackages: ['@huggingface/transformers', 'onnxruntime-node', 'pdfjs-dist', 'nodemailer'],
  // Transformers loads ONNX as an external package. Keep its native CPU
  // runtime in the function trace, including routes that import it indirectly.
  outputFileTracingIncludes: {
    '/api/{account/**,admin/users/**,cron/cleanup,gerador,materials,materials/**,pdf-processing/**,providers}': [
      './node_modules/onnxruntime-node/package.json',
      './node_modules/onnxruntime-node/dist/**',
      './node_modules/onnxruntime-node/bin/napi-v6/linux/x64/**',
      './node_modules/onnxruntime-common/package.json',
      './node_modules/onnxruntime-common/dist/**',
    ],
  },
  experimental: {
    // pdfjs-dist resolves its worker relative to its own package at runtime.
    // Keeping it external prevents Next/Webpack from moving the main module to
    // .next/server/vendor-chunks while leaving pdf.worker.mjs in node_modules.
    serverActions: {
      bodySizeLimit: '20mb',
    },
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-XSS-Protection', value: '1; mode=block' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        ],
      },
    ];
  },
};

module.exports = nextConfig;
