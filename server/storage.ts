import { db } from "./db";
import { 
  users, verifiedUsers, nonVerifiedUsers,
  type User, type VerifiedUser, type NonVerifiedUser,
  type InsertUser, type InsertVerifiedUser, type InsertNonVerifiedUser 
} from "@shared/schema";
import { eq } from "drizzle-orm";

export interface IStorage {
  getUserByTelegramId(telegramId: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;
  getVerifiedUserByUid(uid: string): Promise<VerifiedUser | undefined>;
  createVerifiedUser(user: InsertVerifiedUser): Promise<VerifiedUser>;
  saveNonVerifiedUser(user: InsertNonVerifiedUser): Promise<NonVerifiedUser>;
}

export class DatabaseStorage implements IStorage {
  async getUserByTelegramId(telegramId: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.telegramId, telegramId));
    return user;
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const [user] = await db.insert(users).values(insertUser).returning();
    return user;
  }

  async getVerifiedUserByUid(uid: string): Promise<VerifiedUser | undefined> {
    const [user] = await db.select().from(verifiedUsers).where(eq(verifiedUsers.uid, uid));
    return user;
  }

  async createVerifiedUser(insertUser: InsertVerifiedUser): Promise<VerifiedUser> {
    const [user] = await db.insert(verifiedUsers).values(insertUser).returning();
    return user;
  }

  async saveNonVerifiedUser(insertUser: InsertNonVerifiedUser): Promise<NonVerifiedUser> {
    const [user] = await db.insert(nonVerifiedUsers).values(insertUser).returning();
    return user;
  }
}

export const storage = new DatabaseStorage();
