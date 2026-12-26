<div align="center">
  <a href="https://github.com/mohamed-alzarzour/MindLoop">
    <img src="apps/web/src/app/icon.svg" alt="MindLoop Logo" width="82" height="82" />
  </a>

  <h1>MindLoop</h1>

  <p>
    <strong>Bilingual (Arabic RTL &amp; English LTR) multi-game party &amp; online trivia platform featuring 8 live real-time games, TV full-screen + smartphone QR controllers, 119 specialized categories, Resend email verification, UploadThing cloud media, and an Admin &amp; Gemini AI moderation portal.</strong>
  </p>

  <p>
    <img src="https://img.shields.io/badge/Party_Games-8_Live_Multiplayer_Games-F59E0B?style=for-the-badge&logo=gamepad&logoColor=0B0F1A" alt="8 Live Multiplayer Games" />
    <img src="https://img.shields.io/badge/Question_Bank-119_Categories_%C2%B7_5%2C640%2B_Questions-10B981?style=for-the-badge&logo=postgresql&logoColor=white" alt="119 Categories 5640+ Questions" />
    <img src="https://img.shields.io/badge/Localization-Arabic_RTL_%26_English_LTR-38BDF8?style=for-the-badge&logo=googletranslate&logoColor=0B0F1A" alt="Arabic RTL & English LTR" />
    <a href="https://www.moha5o.me">
      <img src="https://img.shields.io/badge/Portfolio-moha5o.me-18181B?style=for-the-badge&logo=aboutdotme&logoColor=white" alt="Portfolio" />
    </a>
  </p>

  <br />

  <img src="apps/web/public/images/modes/hero-trailer.jpg" alt="MindLoop Party Game Platform" width="100%" />
</div>

<br />

## About the Project

**MindLoop** transforms any living room television, laptop, or remote online voice call into a full-featured interactive game show studio — with **zero app downloads required**. A host opens a game on the big screen and friends scan a QR code (or enter a 6-character room code) from their phones to join instantly as authenticated players or zero-signup guests.

Engineered as a full-stack TypeScript monorepo (**Next.js 15 App Router**, **Fastify 5**, **Socket.IO**, **PostgreSQL + Prisma**, and an immutable shared **Game Engine**), MindLoop ships with **8 distinct real-time multiplayer party games**, **3 play modes** (Shared Screen, TV + Phone QR Controllers, and Remote Online Rooms), **5 adaptive Dark/Light visual themes** with a theme-reactive **Brain Infinity Loop** logo, **10 strategic trivia lifelines**, strict **anti-cheat payload sanitization**, **3-role RBAC (`PLAYER` / `ADMIN` / `SUPER_ADMIN`)** with full audit logging, and a **Gemini AI-assisted content & moderation portal**.

---

## Game Showcase Gallery

<table>
  <tr>
    <td width="25%" align="center">
      <img src="apps/web/public/images/games/trivia-board.jpg" alt="Trivia Board 100-800" />
      <br />
      <sub><strong>Trivia Board (100–800)</strong><br />2–6 Teams · 10 Lifelines · 119 Categories</sub>
    </td>
    <td width="25%" align="center">
      <img src="apps/web/public/images/games/letter-rush.jpg" alt="Letter Rush Live" />
      <br />
      <sub><strong>Letter Rush Live</strong><br />Letter Wheel · STOP Blitz · Crowd Court + AI</sub>
    </td>
    <td width="25%" align="center">
      <img src="apps/web/public/images/games/hex-letters.jpg" alt="Hex Letters 5x5" />
      <br />
      <sub><strong>Hex Letters (5×5)</strong><br />Honeycomb BFS Path · Buzzer + Steal</sub>
    </td>
    <td width="25%" align="center">
      <img src="apps/web/public/images/games/codenames.jpg" alt="Codenames Live" />
      <br />
      <sub><strong>Codenames Live</strong><br />Public 5×5 TV · Secret Spymaster Phone Map</sub>
    </td>
  </tr>
  <tr>
    <td width="25%" align="center">
      <img src="apps/web/public/images/games/bluff-loop.jpg" alt="Bluff Loop" />
      <br />
      <sub><strong>Bluff Loop</strong><br />Write Convincing Lies · Spot the Truth · 2× Finale</sub>
    </td>
    <td width="25%" align="center">
      <img src="apps/web/public/images/games/millionaire.jpg" alt="Millionaire Arena" />
      <br />
      <sub><strong>Millionaire Arena</strong><br />$1M Ladder · Private Lifelines · Safe Havens</sub>
    </td>
    <td width="25%" align="center">
      <img src="apps/web/public/images/games/spy-loop.jpg" alt="Spy / Imposter Loop" />
      <br />
      <sub><strong>Spy / Imposter Loop</strong><br />Secret Phone Cards · Live Vote · Final Word Guess</sub>
    </td>
    <td width="25%" align="center">
      <img src="apps/web/public/images/games/top-ten-auction.jpg" alt="Top 10 Auction" />
      <br />
      <sub><strong>Top 10 Auction</strong><br />Live Team Bidding · 30s Blitz · Rival Cheat-Sheet</sub>
    </td>
  </tr>
</table>

### Three Seamless Ways to Play

<table>
  <tr>
    <td width="33%" align="center">
      <img src="apps/web/public/images/modes/mode-tv-qr.jpg" alt="TV Display + Phone QR Controllers" />
      <br />
      <sub><strong>TV Full-Screen + Phone QR Controllers</strong><br />TV stays pure display while every player or team controls their actions privately via smartphone QR</sub>
    </td>
    <td width="33%" align="center">
      <img src="apps/web/public/images/modes/mode-shared-screen.jpg" alt="Shared-Screen Party Mode" />
      <br />
      <sub><strong>Shared-Screen Party Mode</strong><br />Gather around one screen with verbal answers, rich image/audio/video reveals, and instant scoring</sub>
    </td>
    <td width="33%" align="center">
      <img src="apps/web/public/images/modes/mode-online.jpg" alt="Real-Time Online Rooms" />
      <br />
      <sub><strong>Real-Time Online Rooms</strong><br />Unified 6-character code or invite link routes directly into any of the 8 games from anywhere</sub>
    </td>
  </tr>
</table>

---

## The 8 Playable Party Games

| Game | Room Prefix | Players / Teams | Core Gameplay & Real-Time Anti-Cheat |
| :--- | :---: | :---: | :--- |
| **Trivia Board (100–800)** | 6-char | 2–6 Teams | 119 categories (470+ non-repeating games), 10 lifelines (Pre-Question The Pit & 2× Double Points, Shield, Steal, Block, 4 Choices, Swap, Hint, Double Answer, Extra Time), smart Arabic/English auto-grader, full unopened-tile spoiler stripping, and verified source links on every reveal |
| **Letter Rush Live** | `LRxxxx` | 2–12 Players | Single QR for all players, spinning letter wheel, simultaneous phone typing, Arabic `ال` / hamza / taa-marbuta smart deduplication, STOP blitz countdown, Crowd Court voting, and optional Gemini AI referee |
| **Hex Letters (5×5)** | `HXxxxx` | 2 Teams | 25-cell honeycomb grid where Red connects Top↔Bottom and Green connects Left↔Right via odd-r BFS path detection, buzzer + opponent steal mechanics, and Levenshtein typo-tolerant matching |
| **Codenames Live** | `CNxxxx` | 4–12 Players | 25-word public TV grid with strictly isolated secret keycards sent **only** to active Spymasters after game start, live operative voting, emergency disconnected-Spymaster handoff, and cross-language/board-word clue validation |
| **Bluff Loop** | `BFxxxx` | 2–10 Players | Players invent convincing lies to bizarre true facts from their phones; server blocks matching the real truth, blocks self-voting, hides truth until reveal, and doubles scores in the final round |
| **Millionaire Arena** | `MLxxxx` | 1–12 Players | Simultaneous multiplayer climb up a 9/12/15-step ladder with private per-player lifelines (`50:50`, `Ask Audience` with live re-normalization, `Phone a Friend`), Safe Havens, Walk-Away cashouts, and Survival or Party Points modes |
| **Spy / Imposter Loop** | `SPxxxx` | 3–12 Players | Private phone role cards distribute the secret word to insiders while hiding it from 1–2 Spies; includes guided Q&A pairs, anonymous voting, optional category hiding, and the Spy's 8-choice final clutch guess |
| **Top 10 Auction** | `AUxxxx` | 2–4 Teams | Live bidding war on how many items a team can name in 30 seconds; delivers +100/item on success or awards the entire pot to rivals on bust, with a private cheat-sheet visible strictly to opposing referees |

---

## Key Capabilities

- **Massive Verified Question Bank (119 Specialized Categories · 5,645 Arabic Questions)** — Covers Foreign TV Series (`Game of Thrones`, `Breaking Bad`, `Vikings`, `Prison Break`, `La Casa de Papel`, `Friends`, `Stranger Things`, `Peaky Blinders`, `Sherlock`, `The Walking Dead`, `Squid Game`), Film Universes (`Marvel`, `Spider-Man`, `DC`, `Harry Potter`, `Lord of the Rings`, `Star Wars`, `Nolan`, `Disney`), Dedicated Anime & Spacetoon (`One Piece`, `Naruto`, `Naruto Shippuden`, `Dragon Ball`, `Attack on Titan`, `Death Note`, `Hunter × Hunter`, `Demon Slayer`, `Jujutsu Kaisen`, `Detective Conan`, `Spacetoon`), Arab Drama, Religions, Sports, History, Geography, 14 Dedicated World Countries, Space, Physics/Chemistry, Biology, Medicine, Philosophy, Dinosaurs, Psychology, Mythology, Food/Coffee, Technology (`Apple`, `Tech World`, `PC & Hardware`, `Smartphones`, `Programming`), World Currencies, Cars/Motorcycles/Aviation, Languages, Poetry, Proverbs, Riddles, Logic, and Gaming (`Minecraft`, `Fortnite`, `Roblox`, `GTA`, `Red Dead Redemption`, `FIFA/PES`). Every question ships with a live-verified clickable `sourceUrl` displayed on all reveal screens.
- **Hardened Real-Time Engine & Anti-Cheat** — Socket.IO handshake JWT authentication prevents anonymous TV hijacking; every game enforces per-viewer server-side state projection so answers, secret cards, Spymaster keycards, and referee sheets never leak over the wire; automatic controller handoff (`ensureLiveController`), player kick controls, and abandoned-room garbage collection prevent deadlocks.
- **3-Role RBAC, User Inspector & Audit Trail** — Clean 3-tier hierarchy (`PLAYER`, `ADMIN`, `SUPER_ADMIN`): Admins manage users (profile details, email/phone verification, credits, suspension with instant `tokenVersion` JWT revocation), question CRUD, rich media uploads (magic-byte verified), reports with credit refunds, and community moderation; **Super Admin exclusively** creates/manages Admin accounts and inspects the full searchable **Admin Audit Log**.
- **Strict Community Content Governance & Gemini AI Studio** — Players can author new 12-question categories or contribute questions to existing verified categories, with all submissions queued strictly for Admin review (regular users cannot upload cover images to prevent abuse); Admins assign verified covers, trigger Gemini AI fact-checking/generation using a DB-managed API key, and reward creators with free game credits.
- **5 Adaptive Brand Themes (Dark & Light) + Dynamic Logo** — Includes **Sapphire Studio** (default), **Ember Midnight**, **Royal Oasis**, **Arcade Pulse**, and **Crimson Arena** — each supporting Dark and Light modes persisted per user account, with the custom SVG **Brain Infinity Loop** logo dynamically adapting to the active theme palette.

---

## System Architecture

```mermaid
flowchart LR
    subgraph Clients["Clients (Next.js 15 App Router · 39 Routes)"]
        TV["TV Full-Screen Stage\n& Shared Screen Board"]
        Phone["Phone QR Controllers\n& Guest/Account Players"]
        Admin["Admin & Super Admin Portal\n(Users · Content · Audit · AI)"]
    end

    subgraph Shared["Shared TypeScript Packages"]
        SH["@mindloop/shared\nZod Schemas · RBAC · 8-Game Helpers"]
        GE["@mindloop/game-engine\nImmutable Board & 10-Lifeline State Machine"]
    end

    subgraph Backend["MindLoop API + Real-Time Server (Fastify 5 + Socket.IO)"]
        REST["REST API Routes\nAuth · Catalog · Games · Community · Admin · Media"]
        WS["8 Real-Time Game Managers\nJWT Handshake Auth · Anti-Cheat Projections · Timers"]
        AI["Gemini AI Fact-Check\n& Question Generator"]
    end

    subgraph Storage["Cloud Data, Media & Email"]
        PG[("Neon PostgreSQL 16\nPrisma ORM")]
        UT["UploadThing CDN\nMagic-Byte Verified Uploads"]
        RS["Resend Email API\nAccount Verification"]
    end

    TV <-->|"REST + Socket.IO"| WS
    Phone <-->|"REST + Socket.IO"| WS
    Admin <-->|"Cookie/JWT HTTPS"| REST
    Clients --> SH
    Clients --> GE
    REST --> SH
    REST --> GE
    WS --> SH
    WS --> GE
    REST --> PG
    WS --> PG
    REST --> AI
    REST --> UT
    REST --> RS
```

---

## Monorepo Structure & Local Quick Start

```text
MindLoop/
├── apps/
│   ├── api/                 # Fastify 5 REST API, Socket.IO real-time engine, Prisma schema & tests
│   └── web/                 # Next.js 15 App Router frontend (39 routes, RTL/LTR, 5 themes)
├── packages/
│   ├── shared/              # Shared TypeScript types, Zod schemas, RBAC permissions, game math
│   └── game-engine/         # Pure immutable Trivia Board & 10-lifeline state machine + unit tests
├── docker-compose.yml       # Local PostgreSQL 16 container
├── package.json             # npm workspaces root scripts
└── LICENSE                  # All Rights Reserved portfolio license
```

### Running Locally

1. **Start PostgreSQL & install dependencies:**
   ```bash
   docker compose up -d
   cp .env.example .env
   npm install
   ```
2. **Push Prisma schema & seed starter accounts/catalog:**
   ```bash
   npm run db:generate
   npm run db:push
   npm run db:seed
   ```
3. **Launch API (`:4100`) & Web (`:3000`) together:**
   ```bash
   npm run dev
   ```
4. **Build & run the full automated verification suite (`39/39` tests across Game Engine, Auth/RBAC, Email Verification, Moderation, Media, and all 8 Games):**
   ```bash
   npm run build && npm run test
   ```

### Cloud Production Deployment (`mindloop.moha5o.me`)

- **Web Frontend (`apps/web`)**: Deploy on **Vercel** (`Root Directory: apps/web`) with custom domain `https://mindloop.moha5o.me`, setting `NEXT_PUBLIC_API_URL` and `NEXT_PUBLIC_WS_URL` to `https://api.mindloop.moha5o.me`.
- **Real-Time API & Socket.IO (`apps/api`)**: Deploy from this repo on **Railway** (`railway.json`) or **Render** (`render.yaml`) on `https://api.mindloop.moha5o.me` with `WEB_ORIGIN=https://mindloop.moha5o.me` and `COOKIE_DOMAIN=.moha5o.me`.
- **Managed Cloud Services**: **Neon PostgreSQL** (`DATABASE_URL`), **UploadThing** (`UPLOADTHING_TOKEN`), and **Resend** (`RESEND_API_KEY`, `RESEND_FROM_EMAIL`).

---

## Languages, Frameworks & Technical Tools

### Frontend & Interactive UI
<p>
  <img src="https://img.shields.io/badge/Next.js_15-000000?style=for-the-badge&logo=nextdotjs&logoColor=white" alt="Next.js 15" />
  <img src="https://img.shields.io/badge/React_19-61DAFB?style=for-the-badge&logo=react&logoColor=0B0F1A" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Tailwind_CSS_4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white" alt="Tailwind CSS 4" />
  <img src="https://img.shields.io/badge/Lucide_Icons-F56565?style=for-the-badge&logo=lucide&logoColor=white" alt="Lucide Icons" />
</p>

### Backend, Real-Time & Validation
<p>
  <img src="https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white" alt="Node.js" />
  <img src="https://img.shields.io/badge/Fastify_5-000000?style=for-the-badge&logo=fastify&logoColor=white" alt="Fastify 5" />
  <img src="https://img.shields.io/badge/Socket.IO-010101?style=for-the-badge&logo=socketdotio&logoColor=white" alt="Socket.IO" />
  <img src="https://img.shields.io/badge/Zod-3E67B1?style=for-the-badge&logo=zod&logoColor=white" alt="Zod" />
  <img src="https://img.shields.io/badge/JWT_%26_bcryptjs-18181B?style=for-the-badge&logo=jsonwebtokens&logoColor=white" alt="JWT & bcryptjs" />
</p>

### Database, Cloud, AI & Testing
<p>
  <img src="https://img.shields.io/badge/Neon_PostgreSQL-00E599?style=for-the-badge&logo=postgresql&logoColor=0B0F1A" alt="Neon PostgreSQL" />
  <img src="https://img.shields.io/badge/Prisma_ORM-2D3748?style=for-the-badge&logo=prisma&logoColor=white" alt="Prisma ORM" />
  <img src="https://img.shields.io/badge/UploadThing-E11D48?style=for-the-badge&logo=cloud&logoColor=white" alt="UploadThing" />
  <img src="https://img.shields.io/badge/Resend-000000?style=for-the-badge&logo=resend&logoColor=white" alt="Resend" />
  <img src="https://img.shields.io/badge/Google_Gemini_API-4285F4?style=for-the-badge&logo=googlegemini&logoColor=white" alt="Gemini API" />
  <img src="https://img.shields.io/badge/Vercel-000000?style=for-the-badge&logo=vercel&logoColor=white" alt="Vercel" />
  <img src="https://img.shields.io/badge/Vitest-6E9F18?style=for-the-badge&logo=vitest&logoColor=white" alt="Vitest" />
</p>

---

## Creator

<div align="left">
  <strong>Eng. Mohamed Alzarzour</strong> — Computer Engineer, Full-Stack &amp; AI Systems Architect
  <br />
  <a href="https://www.moha5o.me">Website</a> ·
  <a href="https://github.com/mohamed-alzarzour">GitHub</a> ·
  <a href="https://www.linkedin.com/in/mohamed-alzarzour/">LinkedIn</a> ·
  <a href="https://www.instagram.com/moha5o/">Instagram</a>
</div>

---

## License & Usage

All Rights Reserved. This repository is published for portfolio and showcase purposes only. Copying, modifying, redistributing, or using the source code, project photos, logos, or brand assets—in whole or in part, commercially or non-commercially—is not permitted without prior written permission.
