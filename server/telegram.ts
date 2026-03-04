import { Api, TelegramClient } from "telegram";
import { StringSession } from "telegram/sessions";
import { log } from "./index";

const apiId = 28214167;
const apiHash = "034598a392eaf62b5fe4f65d30f75d6a";
const session = new StringSession(""); 
const recipientUsername = "AffiliatePocketBot";

export async function checkUidStatus(uid: string): Promise<{
  verified: boolean;
  balance: number;
}> {
  const client = new TelegramClient(session, apiId, apiHash, {
    connectionRetries: 5,
  });

  try {
    await client.connect();
    log(`Отправка UID ${uid} боту ${recipientUsername}`, "telegram");
    await client.sendMessage(recipientUsername, { message: uid });
    
    await new Promise(resolve => setTimeout(resolve, 6000));
    
    const messages = await client.getMessages(recipientUsername, { limit: 1 });
    const responseText = messages[0]?.message || "";
    
    log(`Ответ от бота: ${responseText}`, "telegram");

    if (!responseText.includes("UID:")) {
      return { verified: false, balance: 0 };
    }

    const lines = responseText.split('\n');
    const data: Record<string, string> = {};
    lines.forEach(line => {
      if (line.includes(':')) {
        const [k, v] = line.split(':');
        data[k.trim()] = v.trim();
      }
    });

    const verified = data['Verified']?.toLowerCase() === 'yes';
    const balanceStr = data['Balance']?.replace('$', '').trim() || "0";
    const balance = parseFloat(balanceStr) || 0;

    return { verified, balance };
  } catch (error) {
    log(`Ошибка Telegram: ${error}`, "telegram");
    throw error;
  } finally {
    await client.disconnect();
  }
}
