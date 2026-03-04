import { db } from "./db";
import { verifiedUsers, type VerifiedUser, type InsertVerifiedUser } from "@shared/schema";
import { eq } from "drizzle-orm";

export interface IStorage {
  getVerifiedUserByUid(uid: string): Promise<VerifiedUser | undefined>;
  createVerifiedUser(user: InsertVerifiedUser): Promise<VerifiedUser>;
}

export class DatabaseStorage implements IStorage {
  async getVerifiedUserByUid(uid: string): Promise<VerifiedUser | undefined> {
    const [user] = await db.select().from(verifiedUsers).where(eq(verifiedUsers.uid, uid));
    return user;
  }

  async createVerifiedUser(insertUser: InsertVerifiedUser): Promise<VerifiedUser> {
    const [user] = await db.insert(verifiedUsers).values(insertUser).returning();
    return user;
  }
}

export const storage = new DatabaseStorage();
