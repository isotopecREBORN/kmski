import type { Express } from "express";
import type { Server } from "http";
import { storage } from "./storage";
import { api } from "@shared/routes";
import { z } from "zod";
import { checkUidStatus } from "./telegram";
import { log } from "./index";

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  
  app.post(api.verify.check.path, async (req, res) => {
    try {
      const input = api.verify.check.input.parse(req.body);
      const uid = input.uid;
      
      if (!/^\d{8,9}$/.test(uid)) {
        return res.status(400).json({
          message: "UID должен содержать 8-9 цифр",
          field: "uid"
        });
      }

      let user = await storage.getVerifiedUserByUid(uid);
      if (user && user.isVerified) {
        return res.status(200).json({
          success: true,
          message: "Успешная верификация"
        });
      }

      const status = await checkUidStatus(uid);
      
      if (status.verified && status.balance >= 10) {
        await storage.createVerifiedUser({
          uid,
          balance: status.balance.toString(),
          isVerified: true,
        });
        
        return res.status(200).json({
          success: true,
          message: "Успешная верификация"
        });
      } else if (!status.verified) {
        return res.status(200).json({
          success: false,
          message: "Аккаунт не верифицирован или не по нашей ссылке."
        });
      } else {
        return res.status(200).json({
          success: false,
          message: `Баланс $${status.balance}. Минимум $10.`
        });
      }
    } catch (err: any) {
      log(`Ошибка: ${err.message}`, "api");
      res.status(500).json({ message: "Ошибка сервера" });
    }
  });

  return httpServer;
}
