/**
 * Somnia Quest Badge contract config
 *
 * This is a separate contract from the general NFT mint contract.
 * Minting is signature-gated (backend-signed), so users cannot mint directly
 * unless they completed SomniaQuests and obtained a valid signature.
 */

export const QUEST_BADGE_CONFIG = {
  mainnet: {
    contractAddress:
      import.meta.env.VITE_QUEST_BADGE_CONTRACT_ADDRESS_MAINNET ||
      import.meta.env.VITE_QUEST_BADGE_CONTRACT_ADDRESS ||
      '0x0000000000000000000000000000000000000000',
    chainId: 5031,
    network: 'Somnia Mainnet',
    rpcUrl: 'https://api.infra.mainnet.somnia.network',
    explorer: 'https://explorer.somnia.network',
  },
  testnet: {
    contractAddress:
      import.meta.env.VITE_QUEST_BADGE_CONTRACT_ADDRESS_TESTNET ||
      import.meta.env.VITE_QUEST_BADGE_CONTRACT_ADDRESS ||
      '0x0000000000000000000000000000000000000000',
    chainId: 50312,
    network: 'Somnia Testnet',
    rpcUrl: 'https://dream-rpc.somnia.network',
    explorer: 'https://dream-explorer.somnia.network',
  },
};

export const getQuestBadgeConfig = () => {
  const networkHint = String(import.meta.env.VITE_SOMNIA_NETWORK || import.meta.env.VITE_NETWORK || '').toLowerCase();
  const chainHint = String(import.meta.env.VITE_CHAIN_ID || '');

  const useTestnet =
    networkHint.includes('test') ||
    chainHint === String(QUEST_BADGE_CONFIG.testnet.chainId);

  return useTestnet ? QUEST_BADGE_CONFIG.testnet : QUEST_BADGE_CONFIG.mainnet;
};

export const QUEST_BADGE_ABI = [
  { inputs: [], name: 'name', outputs: [{ internalType: 'string', name: '', type: 'string' }], stateMutability: 'view', type: 'function' },
  { inputs: [], name: 'symbol', outputs: [{ internalType: 'string', name: '', type: 'string' }], stateMutability: 'view', type: 'function' },
  { inputs: [], name: 'signer', outputs: [{ internalType: 'address', name: '', type: 'address' }], stateMutability: 'view', type: 'function' },
  { inputs: [], name: 'owner', outputs: [{ internalType: 'address', name: '', type: 'address' }], stateMutability: 'view', type: 'function' },
  { inputs: [], name: 'mintPrice', outputs: [{ internalType: 'uint256', name: '', type: 'uint256' }], stateMutability: 'view', type: 'function' },
  { inputs: [], name: 'totalSupply', outputs: [{ internalType: 'uint256', name: '', type: 'uint256' }], stateMutability: 'view', type: 'function' },
  { inputs: [{ internalType: 'address', name: '', type: 'address' }], name: 'hasMinted', outputs: [{ internalType: 'bool', name: '', type: 'bool' }], stateMutability: 'view', type: 'function' },
  { inputs: [{ internalType: 'uint256', name: 'deadline', type: 'uint256' }, { internalType: 'bytes', name: 'signature', type: 'bytes' }], name: 'mint', outputs: [{ internalType: 'uint256', name: '', type: 'uint256' }], stateMutability: 'payable', type: 'function' },
  { inputs: [{ internalType: 'address', name: 'to', type: 'address' }, { internalType: 'uint256', name: 'amount', type: 'uint256' }], name: 'withdraw', outputs: [], stateMutability: 'nonpayable', type: 'function' },
  { inputs: [{ internalType: 'address', name: 'to', type: 'address' }], name: 'withdrawAll', outputs: [], stateMutability: 'nonpayable', type: 'function' },
  { inputs: [{ internalType: 'uint256', name: 'newPrice', type: 'uint256' }], name: 'setMintPrice', outputs: [], stateMutability: 'nonpayable', type: 'function' },
  { anonymous: false, inputs: [
      { indexed: true, internalType: 'address', name: 'from', type: 'address' },
      { indexed: true, internalType: 'address', name: 'to', type: 'address' },
      { indexed: true, internalType: 'uint256', name: 'tokenId', type: 'uint256' },
    ], name: 'Transfer', type: 'event'
  },
];

