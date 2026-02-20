# VoidRun (DeathFun) Smart Contract

This directory contains the **DeathFun** Solidity contract used by the **VoidRun** game in SomiVerse Game House.

## Deployed on Somnia Mainnet

- **Address:** `0x366Acf19E631b409D830aa6793e3e9f596762f4E`
- **Network:** Somnia Mainnet (chainId 5031)
- **RPC:** `https://api.infra.mainnet.somnia.network`
- **Explorer:** https://explorer.somnia.network

## Overview

- **Contract:** `DeathFun.sol` (upgradeable proxy pattern)
- **Purpose:** On-chain game creation, cash-out payouts, and mark-as-lost for the VoidRun multiplier tile game. All critical actions require a server signature from an admin (backend `VOIDRUN_ADMIN_PRIVATE_KEY`).
- **Dependencies:** OpenZeppelin Contracts (upgradeable + ECDSA, MessageHashUtils)

## Main functions

| Function | Description |
|----------|-------------|
| `initialize(messagePrefix)` | One-time init (e.g. `"VoidRun"`). Call from proxy. |
| `createGame(preliminaryGameId, gameSeedHash, algoVersion, gameConfig, deadline, serverSignature)` | Create game (payable = bet). Requires admin signature. |
| `cashOut(onChainGameId, payoutAmount, gameState, gameSeed, deadline, serverSignature)` | Pay player and set game to Won. Player or admin. |
| `markGameAsLost(onChainGameId, gameState, gameSeed, deadline, serverSignature)` | Set game to Lost (no payout). Player or admin. |
| `getOnChainGameId(preliminaryGameId)` | View: get on-chain game ID from backend preliminary ID. |
| `getGameDetails(onChainGameId)` | View: full game struct. |
| `addAdmin` / `removeAdmin` | Owner only. Backend signer must be added as admin. |
| `withdrawFunds` | Owner only. Withdraw contract balance. |

## Compile & deploy

Use **Hardhat** or **Foundry** with OpenZeppelin:

- **Hardhat:** Install `@openzeppelin/contracts-upgradeable` and `@openzeppelin/contracts`, then use a proxy deploy script (e.g. `UUPSUpgradeable` or `TransparentUpgradeableProxy`). Call `initialize("VoidRun")` and `addAdmin(backendSignerAddress)`.
- **Foundry:** `forge install OpenZeppelin/openzeppelin-contracts-upgradeable` (or use remappings), compile with `forge build`, deploy via script and run `initialize` + `addAdmin`.

SomiVerse is configured to use the Somnia Mainnet deployment by default:

- **Backend:** Set `VOIDRUN_CONTRACT_ADDRESS=0x366Acf19E631b409D830aa6793e3e9f596762f4E`, `VOIDRUN_ADMIN_PRIVATE_KEY` (must be an admin on the contract), `VOIDRUN_RPC_URL=https://api.infra.mainnet.somnia.network` (optional; this is the default), `VOIDRUN_MESSAGE_PREFIX` (same as in `initialize`, e.g. `VoidRun`).
- **Frontend:** Uses the same contract address by default; override with `VITE_VOIDRUN_CONTRACT_ADDRESS` if needed. `VITE_VOIDRUN_CHAIN_ID` defaults to `0x13a7` (Somnia Mainnet).

## Provably fair

- Backend generates a secret seed and death-tile positions per row (see `backend/src/utils/voidrun/gameLogic.js`).
- Only `gameSeedHash` is committed on-chain at creation; the seed is revealed on cash-out or loss and stored in `game.gameSeed` for verification.

## VoidRun backend persistence (Supabase)

To persist VoidRun games across backend restarts, create the table in Supabase and set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in the backend `.env`. Run the SQL from `backend/supabase/voidrun_games.sql` in the Supabase SQL Editor.

## Troubleshooting: InvalidServerSignature (0xfce698f7)

If `createGame` reverts with **InvalidServerSignature**:

1. **Backend signer must be contract admin.** The address that signs (from `VOIDRUN_ADMIN_PRIVATE_KEY`) must be in `isAdmin`. At startup the backend logs: `[VoidRun] Signer address (must be contract admin): 0x...`
2. From the **contract owner** (deployer) account, call:  
   `contract.addAdmin(signerAddress)`  
   with the signer address from the backend log.
3. Ensure **VOIDRUN_MESSAGE_PREFIX** in backend matches the contract’s `messagePrefix` (the string passed to `initialize()`, e.g. `"VoidRun"`).
