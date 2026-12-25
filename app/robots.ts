import type { MetadataRoute } from "next";

/**
 * Chorder é um aplicativo interno da igreja e não deve ser rastreado por
 * mecanismos de busca ou crawlers (como meta-webindexer, Googlebot, etc.),
 * evitando tráfego automatizado que acorda o banco serverless 24/7.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        disallow: "/",
      },
    ],
  };
}
