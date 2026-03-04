import { pgTable, text, serial, timestamp, boolean, decimal } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  telegramId: text("telegram_id").unique(),
  username: text("username"),
  firstName: text("first_name"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const verifiedUsers = pgTable("verified_users", {
  id: serial("id").primaryKey(),
  uid: text("uid").notNull().unique(),
  telegramId: text("telegram_id"),
  username: text("username"),
  balance: text("balance").default("0"), // decimal can be tricky with types, text is safer for balance strings
  isVerified: boolean("is_verified").default(false),
  verifiedAt: timestamp("verified_at").defaultNow(),
});

export const nonVerifiedUsers = pgTable("non_verified_users", {
  id: serial("id").primaryKey(),
  telegramId: text("telegram_id").notNull(),
  firstName: text("first_name"),
  traderId: text("trader_id").notNull(),
  status: text("status").default("pending"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertVerifiedUserSchema = createInsertSchema(verifiedUsers).omit({ id: true, verifiedAt: true });
export const insertUserSchema = createInsertSchema(users).omit({ id: true, createdAt: true });
export const insertNonVerifiedUserSchema = createInsertSchema(nonVerifiedUsers).omit({ id: true, createdAt: true });

export type User = typeof users.$inferSelect;
export type VerifiedUser = typeof verifiedUsers.$inferSelect;
export type NonVerifiedUser = typeof nonVerifiedUsers.$inferSelect;

export type InsertUser = z.infer<typeof insertUserSchema>;
export type InsertVerifiedUser = z.infer<typeof insertVerifiedUserSchema>;
export type InsertNonVerifiedUser = z.infer<typeof insertNonVerifiedUserSchema>;
