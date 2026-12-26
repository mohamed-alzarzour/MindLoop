import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/categories", "/arcade", "/play", "/join"],
        disallow: [
          "/admin",
          "/profile",
          "/my-games",
          "/verify-email",
          "/tv/",
          "/controller/",
          "/room/",
          "/game/",
        ],
      },
    ],
  };
}
