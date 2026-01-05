import { z } from 'zod';
import { insertRoleplaySchema, roleplays } from './schema';

export const errorSchemas = {
  validation: z.object({
    message: z.string(),
  }),
  notFound: z.object({
    message: z.string(),
  }),
  internal: z.object({
    message: z.string(),
  }),
};

export const api = {
  roleplays: {
    create: {
      method: 'POST' as const,
      path: '/api/roleplays',
      input: z.object({
        title: z.string().optional(),
        persona: z.enum(['K-12 Superintendent', 'University Provost', 'Charter School Principal']).optional(),
      }),
      responses: {
        201: z.custom<typeof roleplays.$inferSelect>(),
      },
    },
    list: {
      method: 'GET' as const,
      path: '/api/roleplays',
      responses: {
        200: z.array(z.custom<typeof roleplays.$inferSelect>()),
      },
    },
    get: {
      method: 'GET' as const,
      path: '/api/roleplays/:id',
      responses: {
        200: z.custom<typeof roleplays.$inferSelect>(),
        404: errorSchemas.notFound,
      },
    },
    chat: {
      method: 'POST' as const,
      path: '/api/roleplays/:id/chat',
      input: z.object({
        message: z.string(),
      }),
      responses: {
        200: z.object({
          roleplay: z.custom<typeof roleplays.$inferSelect>(),
          message: z.object({ role: z.enum(["user", "assistant", "system"]), content: z.string() }),
        }),
        404: errorSchemas.notFound,
      },
    },
  },
};

export function buildUrl(path: string, params?: Record<string, string | number>): string {
  let url = path;
  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      if (url.includes(`:${key}`)) {
        url = url.replace(`:${key}`, String(value));
      }
    });
  }
  return url;
}
