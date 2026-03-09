/**
 * NFT Configuration
 * SomiVerse NFT contract addresses and ABIs for Somnia Mainnet
 */

export const NFT_CONFIG = {
  // Avalanche C-Chain Mainnet
  mainnet: {
    contractAddress: '0xf501A383Aa92bA00bb37A561E568470BcD9af205',
    chainId: 43114,
    network: 'Avalanche C-Chain',
    rpcUrl: 'https://api.avax.network/ext/bc/C/rpc',
    explorer: 'https://snowtrace.io',
    baseURI: 'https://somiverse.fun/api/nft/',
    maxSupply: 0 // 0 = unlimited
  },
  
  // Somnia Testnet (if needed)
  testnet: {
    contractAddress: '0x0000000000000000000000000000000000000000', // Placeholder
    chainId: 50312,
    network: 'Somnia Testnet',
    rpcUrl: 'https://dream-rpc.somnia.network',
    explorer: 'https://dream-explorer.somnia.network',
    baseURI: 'https://somiverse.fun/api/nft/',
    maxSupply: 0
  }
};

// Get current network config (default to mainnet)
export const getNFTConfig = () => {
  // In production, use mainnet
  return NFT_CONFIG.mainnet;
};

// SomiVerseNFT Contract ABI
export const NFT_CONTRACT_ABI = [
  // Mint function
  {
    inputs: [{ internalType: 'address', name: 'to', type: 'address' }],
    name: 'mint',
    outputs: [{ internalType: 'uint256', name: '', type: 'uint256' }],
    stateMutability: 'nonpayable',
    type: 'function'
  },
  
  // View functions
  {
    inputs: [],
    name: 'totalSupply',
    outputs: [{ internalType: 'uint256', name: '', type: 'uint256' }],
    stateMutability: 'view',
    type: 'function'
  },
  {
    inputs: [{ internalType: 'address', name: '', type: 'address' }],
    name: 'hasMinted',
    outputs: [{ internalType: 'bool', name: '', type: 'bool' }],
    stateMutability: 'view',
    type: 'function'
  },
  {
    inputs: [],
    name: 'maxSupply',
    outputs: [{ internalType: 'uint256', name: '', type: 'uint256' }],
    stateMutability: 'view',
    type: 'function'
  },
  {
    inputs: [{ internalType: 'uint256', name: 'tokenId', type: 'uint256' }],
    name: 'tokenURI',
    outputs: [{ internalType: 'string', name: '', type: 'string' }],
    stateMutability: 'view',
    type: 'function'
  },
  {
    inputs: [{ internalType: 'uint256', name: 'tokenId', type: 'uint256' }],
    name: 'getMetadata',
    outputs: [
      { internalType: 'string', name: 'name', type: 'string' },
      { internalType: 'string', name: 'image', type: 'string' },
      { internalType: 'string', name: 'description', type: 'string' },
      { internalType: 'string[]', name: 'attributes', type: 'string[]' }
    ],
    stateMutability: 'view',
    type: 'function'
  },
  {
    inputs: [{ internalType: 'uint256', name: 'tokenId', type: 'uint256' }],
    name: 'ownerOf',
    outputs: [{ internalType: 'address', name: '', type: 'address' }],
    stateMutability: 'view',
    type: 'function'
  },
  {
    inputs: [{ internalType: 'address', name: 'owner', type: 'address' }],
    name: 'balanceOf',
    outputs: [{ internalType: 'uint256', name: '', type: 'uint256' }],
    stateMutability: 'view',
    type: 'function'
  },
  
  // ERC721Enumerable functions (if implemented)
  {
    inputs: [
      { internalType: 'address', name: 'owner', type: 'address' },
      { internalType: 'uint256', name: 'index', type: 'uint256' }
    ],
    name: 'tokenOfOwnerByIndex',
    outputs: [{ internalType: 'uint256', name: '', type: 'uint256' }],
    stateMutability: 'view',
    type: 'function'
  },
  
  // Events
  {
    anonymous: false,
    inputs: [
      { indexed: true, internalType: 'address', name: 'to', type: 'address' },
      { indexed: true, internalType: 'uint256', name: 'tokenId', type: 'uint256' },
      { indexed: false, internalType: 'string', name: 'nftType', type: 'string' }
    ],
    name: 'NFTMinted',
    type: 'event'
  }
];

// Predefined NFT types (matching contract)
export const NFT_TYPES = [
  'CYBER PUNK',
  'NEON RIDER',
  'TITAN MECH',
  'VOID RUNNER',
  'QUANTUM HUNTER'
];

// Rarity levels
export const RARITY_LEVELS = {
  LEGENDARY: 'Legendary',
  EPIC: 'Epic',
  RARE: 'Rare',
  COMMON: 'Common'
};

export default NFT_CONFIG;
