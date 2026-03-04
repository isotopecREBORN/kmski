import type { Express } from "express";
import type { Server } from "http";
import { storage } from "./storage";
import { api } from "@shared/routes";
import { z } from "zod";

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  
  app.post(api.verify.check.path, async (req, res) => {
    try {
      const input = api.verify.check.input.parse(req.body);
      
      // Basic validation: 8-9 digits
      if (!/^\d{8,9}$/.test(input.uid)) {
        return res.status(400).json({
          message: "UID должен содержать 8-9 цифр без пробелов и букв",
          field: "uid"
        });
      }

      // Check if user exists in our verified database
      const user = await storage.getVerifiedUserByUid(input.uid);
      
      if (user) {
        // UID is valid and belongs to a partner
        res.status(200).json({
          success: true,
          message: "Успешная верификация"
        });
      } else {
        // UID not found
        res.status(200).json({
          success: false,
          message: "UID не найден или зарегистрирован не по нашей ссылке."
        });
      }
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({
          message: err.errors[0].message,
          field: err.errors[0].path.join('.'),
        });
      }
      res.status(500).json({ message: "Internal server error" });
    }
  });

  return httpServer;
}
