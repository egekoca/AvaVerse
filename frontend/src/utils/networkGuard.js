/**
 * Network guard for SomiVerse: all building transactions must run on Somnia Mainnet.
 * Use before any building interaction and on wallet connect/sign-in.
 */

export const SOMNIA_MAINNET_CHAIN_ID = 5031;
export const SOMNIA_MAINNET_RPC = 'https://api.infra.mainnet.somnia.network';
export const SOMNIA_MAINNET_EXPLORER = 'https://explorer.somnia.network';

/**
 * Ensure the user's wallet is on Somnia Mainnet. If not, try to switch; if chain missing, add it.
 * @returns {Promise<void>}
 * @throws {Error} If no wallet, or user rejects switch/add, or switch fails
 */
export async function ensureSomniaMainnet() {
  if (typeof window === 'undefined' || !window.ethereum) {
    throw new Error('No wallet detected. Please install MetaMask.');
  }

  const chainIdHex = await window.ethereum.request({ method: 'eth_chainId' });
  const currentChainId = parseInt(chainIdHex, 16);

  if (currentChainId === SOMNIA_MAINNET_CHAIN_ID) {
    return;
  }

  try {
    await window.ethereum.request({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: '0x' + SOMNIA_MAINNET_CHAIN_ID.toString(16) }]
    });
  } catch (switchError) {
    if (switchError?.code === 4902) {
      await window.ethereum.request({
        method: 'wallet_addEthereumChain',
        params: [{
          chainId: '0x' + SOMNIA_MAINNET_CHAIN_ID.toString(16),
          chainName: 'Somnia Mainnet',
          rpcUrls: [SOMNIA_MAINNET_RPC],
          nativeCurrency: {
            name: 'Somnia Token',
            symbol: 'SOMI',
            decimals: 18
          },
          blockExplorerUrls: [SOMNIA_MAINNET_EXPLORER]
        }]
      });
    } else {
      throw new Error('Please switch to Somnia Mainnet in your wallet to use this feature.');
    }
  }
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
 * Ensure wallet is connected and on Somnia Mainnet. Use before building transactions.
 * @returns {Promise<string>} Connected account address (lowercase)
 * @throws {Error} If no wallet or not on Somnia Mainnet (after attempt to switch/add)
 */
export async function ensureWalletAndSomniaMainnet() {
  if (typeof window === 'undefined' || !window.ethereum) {
    throw new Error('No wallet detected. Please connect your wallet first.');
  }
  const accounts = await window.ethereum.request({ method: 'eth_accounts' });
  if (!Array.isArray(accounts) || accounts.length === 0) {
    throw new Error('Please connect your wallet first.');
  }
  await ensureSomniaMainnet();
  return accounts[0].toLowerCase();
}
