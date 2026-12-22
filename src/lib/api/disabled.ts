import { withAuth } from "@/lib/api/auth";

export const unavailable = withAuth(async (_request: Request) =>
  Response.json({ error: "Collection endpoint disabled" }, { status: 410 })
);
