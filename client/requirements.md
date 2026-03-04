## Packages
(none needed)

## Notes
- Tailwind Config: Needs font-display and font-sans configuration (Orbitron and Manrope).
- Verification API: The frontend assumes POST /api/verify expects { uid: string } and returns { success: boolean, message?: string }.
- Wouter: Used for routing, specifically `useLocation` for programmatic navigation on button clicks.
- The app is designed mobile-first to look like a native Telegram Web App.
