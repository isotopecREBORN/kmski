import { pgTable, text, serial, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const verifiedUsers = pgTable("verified_users", {
  id: serial("id").primaryKey(),
  uid: text("uid").notNull().unique(),
  username: text("username"),
  verifiedAt: timestamp("verified_at").defaultNow(),
});

export const insertVerifiedUserSchema = createInsertSchema(verifiedUsers).omit({ id: true, verifiedAt: true });

export type VerifiedUser = typeof verifiedUsers.$inferSelect;
export type InsertVerifiedUser = z.infer<typeof insertVerifiedUserSchema>;
