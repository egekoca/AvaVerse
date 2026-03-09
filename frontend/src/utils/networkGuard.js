/**
 * Network guard for AvaVerse: all building transactions must run on Avalanche C-Chain Mainnet.
 * Use before any building interaction and on wallet connect/sign-in.
 */

export const AVALANCHE_MAINNET_CHAIN_ID = 43114;
export const AVALANCHE_MAINNET_RPC = 'https://api.avax.network/ext/bc/C/rpc';
export const AVALANCHE_MAINNET_EXPLORER = 'https://snowtrace.io';

/** @deprecated Use AVALANCHE_MAINNET_* and ensureAvalancheMainnet */
export const SOMNIA_MAINNET_CHAIN_ID = AVALANCHE_MAINNET_CHAIN_ID;
/** @deprecated */
export const SOMNIA_MAINNET_RPC = AVALANCHE_MAINNET_RPC;
/** @deprecated */
export const SOMNIA_MAINNET_EXPLORER = AVALANCHE_MAINNET_EXPLORER;

/**
 * Ensure the user's wallet is on Avalanche C-Chain Mainnet. If not, try to switch; if chain missing, add it.
 * @returns {Promise<void>}
 * @throws {Error} If no wallet, or user rejects switch/add, or switch fails
 */
export async function ensureAvalancheMainnet() {
  if (typeof window === 'undefined' || !window.ethereum) {
    throw new Error('No wallet detected. Please install MetaMask.');
  }

  const chainIdHex = await window.ethereum.request({ method: 'eth_chainId' });
  const currentChainId = parseInt(chainIdHex, 16);

  if (currentChainId === AVALANCHE_MAINNET_CHAIN_ID) {
    return;
  }

  try {
    await window.ethereum.request({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: '0x' + AVALANCHE_MAINNET_CHAIN_ID.toString(16) }]
    });
  } catch (switchError) {
    if (switchError?.code === 4902) {
      await window.ethereum.request({
        method: 'wallet_addEthereumChain',
        params: [{
          chainId: '0x' + AVALANCHE_MAINNET_CHAIN_ID.toString(16),
          chainName: 'Avalanche C-Chain',
          rpcUrls: [AVALANCHE_MAINNET_RPC],
          nativeCurrency: {
            name: 'Avalanche',
            symbol: 'AVAX',
            decimals: 18
          },
          blockExplorerUrls: [AVALANCHE_MAINNET_EXPLORER]
        }]
      });
    } else {
      throw new Error('Please switch to Avalanche C-Chain in your wallet to use this feature.');
    }
  }
}

/** @deprecated Use ensureAvalancheMainnet */
export async function ensureSomniaMainnet() {
  return ensureAvalancheMainnet();
}

/**
 * Check if a wallet is connected (MetaMask has accounts).
 * @returns {Promise<boolean>}
 */
export async function hasWalletConnected() {
  if (typeof window === 'undefined' || !window.ethereum) return false;
  try {
    const accounts = await window.ethereum.request({ method: 'eth_accounts' });
    return Array.isArray(accounts) && accounts.length > 0;
  } catch {
    return false;
  }
}

/**
 * Ensure wallet is connected and on Avalanche C-Chain Mainnet. Use before building transactions.
 * @returns {Promise<string>} Connected account address (lowercase)
 * @throws {Error} If no wallet or not on Avalanche Mainnet (after attempt to switch/add)
 */
export async function ensureWalletAndSomniaMainnet() {
  if (typeof window === 'undefined' || !window.ethereum) {
    throw new Error('No wallet detected. Please connect your wallet first.');
  }
  const accounts = await window.ethereum.request({ method: 'eth_accounts' });
  if (!Array.isArray(accounts) || accounts.length === 0) {
    throw new Error('Please connect your wallet first.');
  }
  await ensureAvalancheMainnet();
  return accounts[0].toLowerCase();
}
