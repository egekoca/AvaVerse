/**
 * VoidRun game configuration
 * Contract ABI and env-based settings for the multiplier tile game.
 * Deployed on Somnia Mainnet.
 */

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:4000/api';
// Somnia Mainnet: 0x374c61Ad0d0597443c3866ad19441499Fb25Bc4d
const CONTRACT_ADDRESS = import.meta.env.VITE_VOIDRUN_CONTRACT_ADDRESS || '0x374c61Ad0d0597443c3866ad19441499Fb25Bc4d';
const CHAIN_ID = import.meta.env.VITE_VOIDRUN_CHAIN_ID || '0xa86a'; // Avalanche C-Chain 43114
const TREASURY_ADMIN_ADDRESS = import.meta.env.VITE_VOIDRUN_TREASURY_ADMIN_ADDRESS || '';

export const VOIDRUN_CONFIG = {
  API_BASE,
  CONTRACT_ADDRESS,
  CHAIN_ID,
  API_PREFIX: `${API_BASE}/game/voidrun`,
};

export const VOIDRUN_TREASURY_ADMIN_ADDRESS = TREASURY_ADMIN_ADDRESS;

/**
 * VoidRun contract ABI (createGame, cashOut, markGameAsLost, getOnChainGameId, getGameDetails)
 */
export const VOID_RUN_ABI = [
  {
    inputs: [
      { internalType: 'string', name: 'preliminaryGameId', type: 'string' },
      { internalType: 'bytes32', name: 'gameSeedHash', type: 'bytes32' },
      { internalType: 'string', name: 'algoVersion', type: 'string' },
      { internalType: 'string', name: 'gameConfig', type: 'string' },
      { internalType: 'uint256', name: 'deadline', type: 'uint256' },
      { internalType: 'bytes', name: 'serverSignature', type: 'bytes' },
    ],
    name: 'createGame',
    outputs: [],
    stateMutability: 'payable',
    type: 'function',
  },
  {
    inputs: [
      { internalType: 'uint256', name: 'onChainGameId', type: 'uint256' },
      { internalType: 'uint256', name: 'payoutAmount', type: 'uint256' },
      { internalType: 'string', name: 'gameState', type: 'string' },
      { internalType: 'string', name: 'gameSeed', type: 'string' },
      { internalType: 'uint256', name: 'deadline', type: 'uint256' },
      { internalType: 'bytes', name: 'serverSignature', type: 'bytes' },
    ],
    name: 'cashOut',
    outputs: [],
    stateMutability: 'nonpayable',
    type: 'function',
  },
  {
    inputs: [
      { internalType: 'uint256', name: 'onChainGameId', type: 'uint256' },
      { internalType: 'string', name: 'gameState', type: 'string' },
      { internalType: 'string', name: 'gameSeed', type: 'string' },
      { internalType: 'uint256', name: 'deadline', type: 'uint256' },
      { internalType: 'bytes', name: 'serverSignature', type: 'bytes' },
    ],
    name: 'markGameAsLost',
    outputs: [],
    stateMutability: 'nonpayable',
    type: 'function',
  },
  {
    inputs: [{ internalType: 'uint256', name: 'onChainGameId', type: 'uint256' }],
    name: 'getGameDetails',
    outputs: [
      {
        components: [
          { internalType: 'uint256', name: 'createdAt', type: 'uint256' },
          { internalType: 'address', name: 'player', type: 'address' },
          { internalType: 'uint256', name: 'betAmount', type: 'uint256' },
          { internalType: 'uint8', name: 'status', type: 'uint8' },
          { internalType: 'uint256', name: 'payoutAmount', type: 'uint256' },
          { internalType: 'bytes32', name: 'gameSeedHash', type: 'bytes32' },
          { internalType: 'string', name: 'gameSeed', type: 'string' },
          { internalType: 'string', name: 'algoVersion', type: 'string' },
          { internalType: 'string', name: 'gameConfig', type: 'string' },
          { internalType: 'string', name: 'gameState', type: 'string' },
        ],
        internalType: 'struct VoidRun.Game',
        name: '',
        type: 'tuple',
      },
    ],
    stateMutability: 'view',
    type: 'function',
  },
  {
    inputs: [],
    name: 'owner',
    outputs: [{ internalType: 'address', name: '', type: 'address' }],
    stateMutability: 'view',
    type: 'function',
  },
  {
    inputs: [
      { internalType: 'uint256', name: 'amount', type: 'uint256' },
      { internalType: 'address payable', name: 'recipient', type: 'address' },
    ],
    name: 'withdrawFunds',
    outputs: [],
    stateMutability: 'nonpayable',
    type: 'function',
  },
  {
    inputs: [{ internalType: 'string', name: 'preliminaryGameId', type: 'string' }],
    name: 'getOnChainGameId',
    outputs: [{ internalType: 'uint256', name: 'onChainGameId', type: 'uint256' }],
    stateMutability: 'view',
    type: 'function',
  },
  {
    inputs: [
      { internalType: 'uint256', name: 'amount', type: 'uint256' },
      { internalType: 'address payable', name: 'recipient', type: 'address' },
    ],
    name: 'withdrawFunds',
    outputs: [],
    stateMutability: 'nonpayable',
    type: 'function',
  },
];

export default VOIDRUN_CONFIG;
