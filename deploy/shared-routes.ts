import { z } from 'zod';

export const errorSchemas = {
  validation: z.object({
    message: z.string(),
    field: z.string().optional(),
  }),
  notFound: z.object({
    message: z.string(),
  }),
  internal: z.object({
    message: z.string(),
  }),
};

export const api = {
  verify: {
    check: {
      method: 'POST' as const,
      path: '/api/verify' as const,
      input: z.object({
        uid: z.string().regex(/^\d{8,9}$/, "UID должен содержать 8-9 цифр"),
        telegramId: z.string().optional(),
        username: z.string().optional(),
        firstName: z.string().optional(),
      }),
      responses: {
        200: z.object({
          success: z.boolean(),
          message: z.string(),
          code: z.string().optional(),
          uid: z.string().optional(),
          telegramId: z.string().optional(),
        }),
        400: errorSchemas.validation,
      }
    }
  },
  leaderboard: {
    list: {
      method: "GET" as const,
      path: "/api/leaderboard" as const,
      responses: {
        200: z.object({
          dateKey: z.string(),
          timezone: z.string(),
          totalUsers: z.number(),
          users: z.array(
            z.object({
              rank: z.number(),
              uid: z.string(),
              username: z.string(),
              balance: z.number(),
              verificationStatus: z.enum(["verified", "unverified"]),
            }),
          ),
        }),
      },
    },
    detail: {
      method: "GET" as const,
      path: "/api/leaderboard/:uid" as const,
      responses: {
        200: z.object({
          uid: z.string(),
          username: z.string(),
          balance: z.number(),
          verificationStatus: z.enum(["verified", "unverified"]),
        }),
      },
    },
    recordTrade: {
      method: "POST" as const,
      path: "/api/trades/record" as const,
      input: z.object({
        uid: z.string(),
        username: z.string().optional(),
        status: z.enum(["open", "win", "loss"]),
        amountUsd: z.number().nonnegative(),
      }),
      responses: {
        200: z.object({
          success: z.boolean(),
          message: z.string(),
        }),
      },
    },
  },
  news: {
    list: {
      method: "GET" as const,
      path: "/api/news" as const,
      responses: {
        200: z.object({
          items: z.array(
            z.object({
              id: z.string(),
              title: z.string(),
              body: z.string(),
              publishedAt: z.string(),
            }),
          ),
        }),
      },
    },
  },
  education: {
    list: {
      method: "GET" as const,
      path: "/api/education" as const,
      responses: {
        200: z.object({
          items: z.array(
            z.object({
              id: z.string(),
              title: z.string(),
              publishedAt: z.string(),
              html: z.string(),
              sourceUrl: z.string(),
            }),
          ),
        }),
      },
    },
  },
  copytrading: {
    info: {
      method: "GET" as const,
      path: "/api/copytrading" as const,
      responses: {
        200: z.object({
          id: z.string(),
          startBalanceUsd: z.number(),
          riskMode: z.string(),
          baseTradeUsd: z.number(),
          multiplier: z.number(),
          currency: z.string(),
          windowStart: z.string(),
          windowEnd: z.string(),
          timezone: z.string(),
          status: z.enum(["connected", "paused", "offline"]),
          statsUrl: z.string().optional(),
        }),
      },
    },
  },
  tournaments: {
    list: {
      method: "GET" as const,
      path: "/api/tournaments" as const,
      responses: {
        200: z.object({
          items: z.array(
            z.object({
              id: z.string(),
              title: z.string(),
              status: z.enum(["active", "upcoming", "completed"]),
              description: z.string(),
              prizePool: z.string(),
              periodLabel: z.string(),
              sourceLink: z.string(),
              startsAt: z.string(),
              endsAt: z.string(),
              entryRequirement: z.string(),
              rules: z.string(),
              liveParticipantsCount: z.number().optional(),
              liveLeaderboard: z
                .array(
                  z.object({
                    uid: z.string(),
                    username: z.string(),
                    points: z.number(),
                    tournamentScore: z.number(),
                    successRate: z.number(),
                    netProfitUsd: z.number(),
                    balance: z.number(),
                    totalTrades: z.number(),
                  }),
                )
                .optional(),
              summaryText: z.string(),
              winners: z.array(
                z.object({
                  place: z.number(),
                  name: z.string(),
                  userId: z.string(),
                  prize: z.string(),
                }),
              ),
              payouts: z.array(
                z.object({
                  payoutId: z.string(),
                  userId: z.string(),
                  amount: z.string(),
                  status: z.string(),
                }),
              ),
              createdAt: z.string(),
              updatedAt: z.string(),
            }),
          ),
        }),
      },
    },
  },
  signals: {
    list: {
      method: "GET" as const,
      path: "/api/signals" as const,
      responses: {
        200: z.object({
          items: z.array(
            z.object({
              id: z.string(),
              asset: z.string(),
              direction: z.enum(["CALL", "PUT"]),
              market: z.enum(["OTC", "Forex", "Crypto", "Manual"]),
              timeframe: z.string(),
              confidence: z.number(),
              source: z.enum(["relay", "admin", "auto"]),
              sourceLabel: z.string(),
              note: z.string(),
              rawText: z.string(),
              publishedAt: z.string(),
              resultStatus: z.enum(["pending", "win", "loss"]),
              resolvedAt: z.string().optional(),
              entryPrice: z.number().optional(),
              exitPrice: z.number().optional(),
              userFixStatus: z.enum(["open", "win", "loss"]).optional(),
              userFixedAt: z.string().optional(),
            }),
          ),
        }),
      },
    },
    stream: {
      method: "GET" as const,
      path: "/api/signals/stream" as const,
    },
    pairs: {
      method: "GET" as const,
      path: "/api/signals/pairs" as const,
      responses: {
        200: z.object({
          pairs: z.array(z.string()),
          count: z.number(),
        }),
      },
    },
    request: {
      method: "GET" as const,
      path: "/api/signals/request" as const,
      responses: {
        200: z.object({
          external: z.any(),
          stored: z.any().optional(),
          skipped: z.string().optional(),
        }),
      },
    },
    fix: {
      method: "POST" as const,
      path: "/api/signals/:id/fix" as const,
      responses: {
        200: z.object({
          success: z.boolean(),
          signalId: z.string(),
          status: z.enum(["open", "win", "loss"]),
          fixedAt: z.string(),
          created: z.boolean(),
        }),
      },
    },
  },
  mineSignals: {
    list: {
      method: "GET" as const,
      path: "/api/mine-signals" as const,
      responses: {
        200: z.object({
          items: z.array(
            z.object({
              id: z.string(),
              text: z.string(),
              publishedAt: z.string(),
              author: z.string().optional(),
            }),
          ),
        }),
      },
    },
    stream: {
      method: "GET" as const,
      path: "/api/mine-signals/stream" as const,
    },
  },
  profile: {
    me: {
      method: "GET" as const,
      path: "/api/profile/me" as const,
      responses: {
        200: z.object({
          telegramId: z.string(),
          uid: z.string(),
          username: z.string(),
          firstName: z.string(),
          balance: z.string(),
          points: z.number(),
          rank: z.number().nullable(),
          accessStatus: z.string(),
          verificationStatus: z.enum(["verified", "unverified"]),
          stats: z.object({
            totalTrades: z.number(),
            openTrades: z.number(),
            successfulTrades: z.number(),
            failedTrades: z.number(),
            earnedUsd: z.number(),
            lostUsd: z.number(),
            netProfitUsd: z.number(),
            successRate: z.number(),
          }),
        }),
      },
    },
  },
  rewards: {
    summary: {
      method: "GET" as const,
      path: "/api/rewards/summary" as const,
      responses: {
        200: z.object({
          points: z.number(),
          bonusBalance: z.number(),
          pointsPerUsd: z.number(),
          inventory: z.array(
            z.object({
              itemId: z.string(),
              count: z.number(),
            }),
          ),
        }),
      },
    },
    exchange: {
      method: "POST" as const,
      path: "/api/rewards/exchange" as const,
      input: z.object({
        points: z.number().nonnegative(),
      }),
      responses: {
        200: z.object({
          success: z.boolean(),
          exchangedUsd: z.number(),
          pointsUsed: z.number(),
          points: z.number(),
          bonusBalance: z.number(),
        }),
      },
    },
  },
  withdrawals: {
    request: {
      method: "POST" as const,
      path: "/api/withdrawals/request" as const,
      input: z.object({
        amountUsd: z.number().positive(),
      }),
      responses: {
        200: z.object({
          success: z.boolean(),
          requestId: z.string(),
          amountUsd: z.number(),
          bonusBalance: z.number(),
          status: z.enum(["pending"]),
        }),
      },
    },
  },
  tasks: {
    list: {
      method: "GET" as const,
      path: "/api/tasks" as const,
      responses: {
        200: z.object({
          items: z.array(
            z.object({
              id: z.string(),
              title: z.string(),
              description: z.string(),
              rewardPoints: z.number(),
              period: z.enum(["daily", "weekly", "one_time"]),
              category: z.enum(["daily", "weekly", "milestone"]),
              status: z.enum(["available", "claimed", "locked"]),
              nextAvailableAt: z.string().optional(),
              lastClaimedAt: z.string().optional(),
              blockedReason: z.string().optional(),
            }),
          ),
        }),
      },
    },
    claim: {
      method: "POST" as const,
      path: "/api/tasks/:id/claim" as const,
      responses: {
        200: z.object({
          success: z.boolean(),
          taskId: z.string(),
          awardedPoints: z.number(),
          points: z.number(),
          bonusBalance: z.number(),
        }),
      },
    },
  },
  market: {
    items: {
      method: "GET" as const,
      path: "/api/market/items" as const,
      responses: {
        200: z.object({
          items: z.array(
            z.object({
              id: z.string(),
              title: z.string(),
              description: z.string(),
              pricePoints: z.number(),
              type: z.enum(["balance", "perk", "cosmetic"]),
              valueUsd: z.number().optional(),
              badge: z.string().optional(),
            }),
          ),
        }),
      },
    },
    purchase: {
      method: "POST" as const,
      path: "/api/market/purchase" as const,
      input: z.object({
        itemId: z.string(),
      }),
      responses: {
        200: z.object({
          success: z.boolean(),
          itemId: z.string(),
          points: z.number(),
          bonusBalance: z.number(),
          inventory: z.array(
            z.object({
              itemId: z.string(),
              count: z.number(),
            }),
          ),
        }),
      },
    },
  },
  game: {
    play: {
      method: "POST" as const,
      path: "/api/game/play" as const,
      input: z.object({
        stake: z.number().positive(),
        choice: z.enum(["high", "low"]),
      }),
      responses: {
        200: z.object({
          success: z.boolean(),
          roll: z.number(),
          win: z.boolean(),
          delta: z.number(),
          stake: z.number(),
          choice: z.enum(["high", "low"]),
          points: z.number(),
          bonusBalance: z.number(),
          cooldownMs: z.number(),
          nextAllowedAt: z.string().optional(),
        }),
      },
    },
  },
  admin: {
    me: {
      method: "GET" as const,
      path: "/api/admin/me" as const,
      responses: {
        200: z.object({
          isAdmin: z.boolean(),
          requesterId: z.string(),
        }),
      },
    },
    stats: {
      method: "GET" as const,
      path: "/api/admin/stats" as const,
      responses: {
        200: z.object({
          totalUsers: z.number(),
          verifiedUsers: z.number(),
          nonVerifiedUsers: z.number(),
          tradersWithStats: z.number(),
          totalTrades: z.number(),
          totalNetProfitUsd: z.number(),
          signalsCount: z.number(),
          activeTournaments: z.number(),
          upcomingTournaments: z.number(),
          completedTournaments: z.number(),
          broadcastsCount: z.number(),
          topUsers: z.array(
            z.object({
              uid: z.string(),
              username: z.string(),
              balance: z.number(),
            }),
          ),
        }),
      },
    },
    broadcasts: {
      list: {
        method: "GET" as const,
        path: "/api/admin/broadcasts" as const,
      },
      create: {
        method: "POST" as const,
        path: "/api/admin/broadcasts" as const,
      },
    },
    analytics: {
      detail: {
        method: "GET" as const,
        path: "/api/admin/analytics" as const,
      },
    },
    signals: {
      create: {
        method: "POST" as const,
        path: "/api/admin/signals" as const,
      },
      state: {
        method: "GET" as const,
        path: "/api/admin/signals/state" as const,
        responses: {
          200: z.object({
            enabled: z.boolean(),
            updatedAt: z.string(),
            updatedBy: z.string().optional(),
          }),
        },
      },
      setState: {
        method: "POST" as const,
        path: "/api/admin/signals/state" as const,
        input: z.object({
          enabled: z.boolean(),
        }),
        responses: {
          200: z.object({
            enabled: z.boolean(),
            updatedAt: z.string(),
            updatedBy: z.string().optional(),
          }),
        },
      },
      clear: {
        method: "POST" as const,
        path: "/api/admin/signals/clear" as const,
        responses: {
          200: z.object({
            deletedSignals: z.number(),
            deletedFixes: z.number(),
            remaining: z.number(),
          }),
        },
      },
    },
    mineSignals: {
      create: {
        method: "POST" as const,
        path: "/api/admin/mine-signals" as const,
        input: z.object({
          text: z.string(),
          author: z.string().optional(),
        }),
        responses: {
          200: z.object({
            id: z.string(),
            text: z.string(),
            publishedAt: z.string(),
            author: z.string().optional(),
          }),
        },
      },
    },
    tournaments: {
      list: {
        method: "GET" as const,
        path: "/api/admin/tournaments" as const,
      },
      create: {
        method: "POST" as const,
        path: "/api/admin/tournaments" as const,
      },
      update: {
        method: "PUT" as const,
        path: "/api/admin/tournaments/:id" as const,
      },
      finalize: {
        method: "POST" as const,
        path: "/api/admin/tournaments/:id/finalize" as const,
      },
    },
    withdrawals: {
      list: {
        method: "GET" as const,
        path: "/api/admin/withdrawals" as const,
        responses: {
          200: z.object({
            items: z.array(
              z.object({
                id: z.string(),
                telegramId: z.string(),
                uid: z.string(),
                amountUsd: z.number(),
                status: z.enum(["pending", "processed"]),
                createdAt: z.string(),
                processedAt: z.string().optional(),
                processedBy: z.string().optional(),
              }),
            ),
          }),
        },
      },
      process: {
        method: "POST" as const,
        path: "/api/admin/withdrawals/:id/process" as const,
        responses: {
          200: z.object({
            success: z.boolean(),
            id: z.string(),
            status: z.enum(["processed"]),
          }),
        },
      },
    },
  },
  session: {
    current: {
      method: "GET" as const,
      path: "/api/session/current" as const,
      responses: {
        200: z.object({
          authenticated: z.boolean(),
          telegramId: z.string().optional(),
          uid: z.string().optional(),
          balance: z.string().optional(),
          isVerified: z.boolean().optional(),
          code: z.string().optional(),
          message: z.string().optional(),
        }),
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
