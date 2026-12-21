/** @type {import('next').NextConfig} */
const nextConfig = {
  images: { unoptimized: true },
};
module.exports = nextConfig;

// OpenNext Cloudflare dev bindings
try {
  const { initOpenNextCloudflareForDev } = require("@opennextjs/cloudflare");
  initOpenNextCloudflareForDev();
} catch {}
