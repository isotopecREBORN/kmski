/** Premium custom emoji IDs for Telegram Bot API (HTML + keyboards). */
export const PE = {
  settings: "5870982283724328568",
  profile: "5870994129244131212",
  people: "5870772616305839506",
  personOk: "5891207662678317861",
  personNo: "5893192487324880883",
  file: "5870528606328852614",
  smile: "5870764288364252592",
  chartUp: "5870930636742595124",
  chartStats: "5870921681735781843",
  home: "5873147866364514353",
  lockClosed: "6037249452824072506",
  lockOpen: "6037496202990194718",
  megaphone: "6039422865189638057",
  check: "5870633910337015697",
  cross: "5870657884844462243",
  pencil: "5870676941614354370",
  trash: "5870875489362513438",
  link: "5769289093221454192",
  info: "6028435952299413210",
  bot: "6030400221232501136",
  bell: "6039486778597970865",
  gift: "6032644646587338669",
  clock: "5983150113483134607",
  party: "6041731551845159060",
  wallet: "5769126056262898415",
  money: "5904462880941545555",
  sendMoney: "5890848474563352982",
  receiveMoney: "5879814368572478751",
  back: "5774022692642492953",
  subscribe: "6039450962865688331",
  refresh: "5345906554510012647",
} as const;

export function pe(id: string, fallback: string): string {
  return `<tg-emoji emoji-id="${id}">${fallback}</tg-emoji>`;
}

export function inlineButton(input: {
  text: string;
  url?: string;
  callback_data?: string;
  web_app?: { url: string };
  icon: keyof typeof PE | string;
}) {
  const row: Record<string, unknown> = {
    text: input.text,
    icon_custom_emoji_id: input.icon in PE ? PE[input.icon as keyof typeof PE] : input.icon,
  };
  if (input.url) row.url = input.url;
  if (input.callback_data) row.callback_data = input.callback_data;
  if (input.web_app) row.web_app = input.web_app;
  return row;
}
