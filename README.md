# SomiVerse

<div align="center">

![SomiVerse](https://img.shields.io/badge/SomiVerse-3D%20Metaverse-blue?style=for-the-badge)
![Three.js](https://img.shields.io/badge/Three.js-0.160.0-black?style=flat-square&logo=three.js)
![Ethers.js](https://img.shields.io/badge/Ethers.js-6.9.0-blue?style=flat-square)
![Express](https://img.shields.io/badge/Express-4.18.2-green?style=flat-square&logo=express)

**A 3D Interactive Cyberpunk Metaverse with Real Blockchain Functionality**

[Features](#features) • [Installation](#installation) • [Documentation](#documentation) • [API Reference](#api-endpoints)

</div>

---

## 🎮 Overview

SomiVerse is a cutting-edge browser-based 3D metaverse game that seamlessly combines immersive cyberpunk aesthetics with real blockchain functionality. Players navigate a futuristic cityscape, interact with various buildings to perform DeFi operations, mint NFTs, register domains, play casino games, and earn experience points through on-chain activities.

### Key Highlights

- 🎨 **Immersive 3D Graphics**: Built with Three.js for stunning cyberpunk visuals
- 🔗 **Multi-Chain Support**: Ethereum, Base, and Somnia Mainnet integration
- 💎 **DeFi Integration**: Swap, Lend, Bridge, and Domain services
- 🎰 **Gaming Features**: Casino-style games with XP rewards
- 🏆 **Quest System**: Daily quests integrated with SomniaQuest platform
- 🎫 **NFT Minting**: Create and collect unique NFTs
- 📊 **Profile System**: Track XP, levels, stats, and achievements

---

## 🏗️ Architecture

This is a **monorepo** project using npm workspaces, consisting of:

- **Frontend**: Vite + Three.js application with modular game systems
- **Backend**: Express.js REST API with Supabase integration for user profiles and data persistence

### Tech Stack

**Frontend:**
- Three.js (3D rendering)
- Vite (build tool)
- Ethers.js (blockchain interactions)
- Vanilla JavaScript (game logic)

**Backend:**
- Express.js (REST API)
- Supabase (PostgreSQL database)
- Node.js (runtime)

---

## 📁 Project Structure

```
SomiVerse2/
├── frontend/                    # Frontend application (Vite + Three.js)
│   ├── src/
│   │   ├── components/          # UI components
│   │   │   ├── modal/           # Modal handlers (Swap, Lending, NFT, Game, Domain, Bridge)
│   │   │   ├── Loader.js        # Loading screen
│   │   │   ├── Modal.js         # HUD modal system
│   │   │   ├── Header.js        # Top navigation bar
│   │   │   ├── ProfileModal.js  # User profile modal
│   │   │   └── ModalContent.js  # Modal content generators
│   │   ├── game/
│   │   │   ├── core/            # Core rendering systems
│   │   │   │   ├── SceneManager.js
│   │   │   │   ├── CameraManager.js
│   │   │   │   └── RendererManager.js
│   │   │   ├── entities/        # Game entities
│   │   │   │   ├── Player.js    # Titan Mech character
│   │   │   │   ├── Building.js  # Interactive buildings
│   │   │   │   └── Car.js       # Highway vehicles
│   │   │   ├── world/           # World modules
│   │   │   │   ├── CityBase.js
│   │   │   │   ├── StreetLights.js
│   │   │   │   ├── Highways.js
│   │   │   │   ├── BackgroundCity.js
│   │   │   │   ├── Billboards.js
│   │   │   │   ├── HugeBillboards.js
│   │   │   │   └── ZoneManager.js
│   │   │   ├── systems/         # Game systems
│   │   │   │   ├── InputSystem.js
│   │   │   │   ├── InteractionSystem.js
│   │   │   │   ├── CollisionSystem.js
│   │   │   │   ├── PlayerManager.js
│   │   │   │   └── WorldManager.js
│   │   │   ├── builders/        # Building constructors
│   │   │   │   └── BuildingBuilders.js
│   │   │   ├── config.js        # Game configuration
│   │   │   └── Game.js          # Main game class
│   │   ├── services/            # Blockchain services
│   │   │   ├── SwapService.js   # Token swap functionality
│   │   │   ├── BridgeService.js # Cross-chain bridging
│   │   │   ├── GearboxService.js # Lending protocol integration
│   │   │   ├── DomainService.js # .somi domain registration
│   │   │   ├── NFTService.js    # NFT minting and management
│   │   │   ├── ProfileService.js # User profile management
│   │   │   ├── QuestService.js  # Quest system integration
│   │   │   └── SomniaNameService.js # Domain resolution
│   │   ├── config/              # Configuration files
│   │   │   ├── swap.config.js
│   │   │   ├── domain.config.js
│   │   │   ├── gearbox.config.js
│   │   │   ├── network.config.js
│   │   │   └── nft.config.js
│   │   ├── styles/
│   │   │   └── main.css         # Global styles
│   │   └── main.js              # Application entry point
│   ├── public/                  # Static assets
│   ├── index.html
│   ├── vite.config.js
│   └── package.json
│
├── backend/                     # Backend API (Express.js)
│   ├── src/
│   │   ├── routes/
│   │   │   ├── game.js          # Game API endpoints
│   │   │   ├── defi.js          # DeFi API endpoints
│   │   │   ├── profile.js       # Profile API endpoints
│   │   │   └── quest.js         # Quest API endpoints
│   │   ├── controllers/
│   │   │   ├── GameController.js
│   │   │   ├── DefiController.js
│   │   │   ├── ProfileController.js
│   │   │   └── QuestController.js
│   │   ├── models/
│   │   │   ├── User.js          # User data model
│   │   │   └── QuestActivity.js # Quest activity model
│   │   ├── middleware/
│   │   │   ├── rateLimiter.js   # Rate limiting
│   │   │   └── validation.js    # Input validation
│   │   ├── config/
│   │   │   └── supabase.js      # Supabase client
│   │   ├── scripts/
│   │   │   └── reset-positions.js
│   │   └── app.js               # Express server
│   ├── migrations/              # Database migrations
│   ├── package.json
│   └── render.yaml              # Render deployment config
│
├── package.json                 # Root package.json (workspaces)
└── README.md
```

---

## ✨ Features

### 🎮 Gameplay

- **3D Cyberpunk City**: Explore a procedurally generated futuristic metropolis with dynamic lighting and atmospheric effects
- **Interactive Buildings**: Interact with 6 unique buildings, each offering different DeFi and gaming features
- **Character Progression**: Earn XP and level up through on-chain activities
- **Real-time Movement**: Smooth character controls with collision detection and physics
- **Sound Effects**: Audio feedback for successful operations and achievements

### 💰 DeFi Integration

- **Token Swapping**: Swap between SOMI, WSOMI, STT, and USDT tokens on Somnia Mainnet
- **Cross-chain Bridging**: Bridge assets between Ethereum, Base, and Somnia networks
- **Lending Protocol**: Deposit and withdraw liquidity using Gearbox Protocol
- **Domain Registration**: Register and manage `.somi` domains on Somnia Mainnet

### 🎰 Gaming Features

- **Game House**: Casino-style building with interactive games
  - **Coin Flip**: Heads or tails betting game
  - **Dice Roll**: Roll dice and win XP rewards
- **XP Rewards**: Earn experience points for playing games
- **Achievement System**: Track games played and wins

### 🎫 NFT & Blockchain

- **NFT Minting**: Create unique NFTs with on-chain metadata (ERC-721)
- **One Mint Per Address**: Each wallet can mint one NFT (minimum level 3 required)
- **NFT Collection**: View your minted NFTs in profile
- **Multi-chain Support**: Ethereum Mainnet, Base Mainnet, and Somnia Mainnet
- **Wallet Integration**: MetaMask and other Web3 wallet support
- **Transaction History**: Track all on-chain activities in user profile

### 🏆 Quest System

- **SomniaQuest Integration**: Daily quests integrated with SomniaQuest platform
- **Quest Types**:
  - Swap SOMI to WSOMI
  - Purchase a Somi Domain
  - Mint an NFT from Mint Lab
  - Play a game in Game House
- **Activity Tracking**: All quest activities are timestamped and tracked independently
- **API Endpoints**: RESTful API for quest status checking

### 📊 Profile & Stats

- **User Profiles**: Wallet-based user profiles with XP, levels, and statistics
- **Leaderboard**: Global leaderboard for top players
- **Statistics Tracking**:
  - Swaps completed
  - Lending actions
  - NFTs minted
  - Games played
- **Domain Integration**: Display Somnia domain names in profile

---

## 🏢 Interactive Buildings

The game features 6 unique interactive buildings, each with distinct functionality:

| Building | Type | Color | Description |
|----------|------|-------|-------------|
| **Swap City** | `SWAP` | Neon Blue (`#00ccff`) | Token swapping between SOMI, WSOMI, STT, and USDT |
| **Lending Tower** | `LEND` | Neon Pink (`#ff0055`) | Deposit and withdraw liquidity using Gearbox Protocol |
| **Mint Lab** | `MINT` | Neon Green (`#00ffaa`) | Mint NFTs (ERC-721, one per address, level 3+ required) |
| **Game House** | `GAME` | Neon Yellow (`#ffff00`) | Casino-style games (Coin Flip, Dice Roll) |
| **Domain Building** | `DOMAIN` | Purple (`#aa00ff`) | Register and manage `.somi` domains |
| **Bridge Building** | `BRIDGE` | Cyan (`#00ffff`) | Cross-chain asset bridging |

---

## 🚀 Getting Started

### Prerequisites

- **Node.js** 18 or higher
- **npm** or **yarn** package manager
- **Web3 wallet** (MetaMask recommended)
- **Supabase account** (for backend data persistence)

### Installation

1. **Clone the repository**

```bash
git clone <repository-url>
cd SomiVerse2
```

2. **Install dependencies**

```bash
# Install all dependencies (frontend and backend)
npm run install:all
```

Or install separately:

```bash
# Frontend dependencies
cd frontend
npm install

# Backend dependencies
cd ../backend
npm install
```

3. **Environment Setup**

#### Frontend

Create a `.env.local` file in the `frontend/` directory:

```env
# Backend API URL
# For production: Use your deployed backend URL
# For development: Leave empty to use localhost:4000
VITE_API_URL=http://localhost:4000
```

#### Backend

Create a `.env` file in the `backend/` directory:

```env
# Supabase Configuration
SUPABASE_URL=your_supabase_url
SUPABASE_ANON_KEY=your_supabase_anon_key

# Server Configuration
PORT=4000
NODE_ENV=development
```

4. **Database Setup**

Run the database migrations in Supabase SQL Editor:

```sql
-- See backend/migrations/ for migration files
-- Run migrations in order (001, 002, 003, etc.)
```

### Development

**Start development servers:**

```bash
# Start both frontend and backend concurrently
npm run dev

# Start only frontend (http://localhost:5173)
npm run dev:frontend

# Start only backend (http://localhost:4000)
npm run dev:backend
```

**Build for production:**

```bash
# Build frontend
npm run build

# The built files will be in frontend/dist/
```

---

## 🎮 Controls

| Key | Action |
|-----|--------|
| `W` / `↑` | Move forward |
| `S` / `↓` | Move backward |
| `A` / `←` | Move left |
| `D` / `→` | Move right |
| `Enter` / `Space` | Interact with building |
| `ESC` | Close modal |
| `Mouse` | Rotate camera (in profile modal) |

---

## 📡 API Endpoints

### Health Check

```http
GET /api/health
```

Returns server status and version information.

### Game Endpoints

```http
GET  /api/game/status         # Game server status
GET  /api/game/buildings      # List of interactive buildings
POST /api/game/player         # Create new player
```

### Profile Endpoints

```http
GET  /api/profile/:address               # Get user profile (public)
POST /api/profile/me                    # Create or update profile (auth; wallet from JWT)
POST /api/profile/me/claim-reward       # Claim XP + stats for verified on-chain tx (auth)
PUT  /api/profile/:address/visual-config # Update costume/appearance (auth)
POST /api/profile/:address/nfts         # Add NFT to profile (auth)
POST /api/profile/:address/position     # Update player position (auth)
GET  /api/profile/:address/transactions # Get transaction history
POST /api/profile/:address/transactions # Add transaction to history
GET  /api/profile/leaderboard           # Get leaderboard
POST /api/profile/domain/lookup         # Get Somnia domain for address (POST to avoid address in URL)
```
Note: `POST /api/profile/:address/xp` and `POST /api/profile/:address/stats` are deprecated (410); use `POST /api/profile/me/claim-reward` with a verified transaction hash instead.

### DeFi Endpoints

```http
GET  /api/defi/swap/quote           # Get swap quote
POST /api/defi/swap/execute         # Execute swap
GET  /api/defi/lending/pools         # Get lending pools
POST /api/defi/lending/deposit      # Deposit to lending pool
```

### Quest Endpoints (SomniaQuest Integration)

```http
POST /api/quest/activity                    # Log quest activity
GET  /api/quest/swap/:address                # Check swap quest status
GET  /api/quest/domain/:address              # Check domain quest status
GET  /api/quest/nft/:address                 # Check NFT mint quest status
GET  /api/quest/game-play/:address           # Check game play quest status
```

**Quest Activity Types:**
- `swap_somi_wsomi` - Swap SOMI to WSOMI
- `domain_purchase` - Purchase a Somi Domain
- `nft_mint` - Mint an NFT
- `game_play` - Play a game in Game House

---

## 🎨 Color Palette

| Color | Hex Code | Usage |
|-------|----------|-------|
| Neon Blue | `#00ccff` | Swap City building |
| Neon Pink | `#ff0055` | Lending Tower building |
| Neon Green | `#00ffaa` | Mint Lab building |
| Neon Yellow | `#ffff00` | Game House building |
| Purple | `#aa00ff` | Domain Building |
| Cyan | `#00ffff` | Bridge Building |
| Gold | `#ffaa00` | UI accents and highlights |

---

## 🧪 Testing

```bash
# Run all tests
npm test

# Run frontend tests
cd frontend
npm test

# Run backend tests
cd backend
npm test

# Watch mode
npm run test:watch
```

---

## 🚢 Deployment

### Frontend

The frontend can be deployed to any static hosting service (Vercel, Netlify, etc.):

1. Set environment variables in your hosting dashboard
2. Build the project: `npm run build`
3. Deploy the `frontend/dist/` directory

### Backend

The backend can be deployed to any Node.js hosting service:

1. Set environment variables according to your hosting provider
2. Ensure Supabase database is configured
3. Run database migrations
4. Start the server: `npm start`

**Environment Variables Required:**
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `PORT` (optional, defaults to 4000)
- `NODE_ENV` (optional, defaults to development)

---

## 📝 License

MIT License

Copyright (c) 2024 SomiVerse

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

---

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'feat(scope): add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

**Commit Message Format:**
```
type(scope): message

Types: feat, fix, docs, style, refactor, perf, chore
```

---

<div align="center">

**Built with ❤️ by the SomiVerse Team **

[Website](https://somiverse.fun) • [Documentation](#) • [Support](#)

</div>
