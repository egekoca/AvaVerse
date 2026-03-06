/**
 * QuestBadgeService
 * Signature-gated mint for Somnia Quest Badge contract.
 */
import { ethers } from 'ethers';
import { getQuestBadgeConfig, QUEST_BADGE_ABI } from '../config/questbadge.config.js';

class QuestBadgeServiceClass {
  constructor() {
    this.contract = null; // write contract (signer)
    this.provider = null;
    this.signer = null;

    this.readProvider = null;
    this.readContract = null;
  }

  getBrowserProvider() {
    if (!window.ethereum) return null;
    return new ethers.BrowserProvider(window.ethereum);
  }

  getReadProvider() {
    const config = getQuestBadgeConfig();
    return new ethers.JsonRpcProvider(config.rpcUrl);
  }

  async switchToNetwork() {
    if (!window.ethereum) throw new Error('No wallet detected');
    const config = getQuestBadgeConfig();
    const browserProvider = this.getBrowserProvider();
    if (!browserProvider) throw new Error('Failed to get provider');

    const network = await browserProvider.getNetwork();
    if (network.chainId !== BigInt(config.chainId)) {
      try {
        await window.ethereum.request({
          method: 'wallet_switchEthereumChain',
          params: [{ chainId: `0x${config.chainId.toString(16)}` }],
        });
      } catch (switchError) {
        if (switchError.code === 4902) {
          await window.ethereum.request({
            method: 'wallet_addEthereumChain',
            params: [{
              chainId: `0x${config.chainId.toString(16)}`,
              chainName: config.network,
              rpcUrls: [config.rpcUrl],
              nativeCurrency: { name: 'SOMI', symbol: 'SOMI', decimals: 18 },
              blockExplorerUrls: [config.explorer],
            }]
          });
        } else {
          throw new Error(`Please switch to ${config.network} in your wallet`);
        }
      }
    }
  }

  async init() {
    const config = getQuestBadgeConfig();
    if (!config.contractAddress || config.contractAddress === '0x0000000000000000000000000000000000000000') {
      throw new Error('Quest Badge contract address is not configured');
    }
    await this.switchToNetwork();
    this.provider = this.getBrowserProvider();
    if (!this.provider) throw new Error('Failed to get provider');
    this.signer = await this.provider.getSigner();
    this.contract = new ethers.Contract(config.contractAddress, QUEST_BADGE_ABI, this.signer);
  }

  async ensureReadContract() {
    const config = getQuestBadgeConfig();
    if (!config.contractAddress || config.contractAddress === '0x0000000000000000000000000000000000000000') {
      throw new Error('Quest Badge contract address is not configured');
    }
    if (!this.readProvider) this.readProvider = this.getReadProvider();
    if (!this.readContract) this.readContract = new ethers.Contract(config.contractAddress, QUEST_BADGE_ABI, this.readProvider);
  }

  async ensureWriteContract() {
    if (!this.contract) await this.init();
  }

  async getTotalSupply() {
    await this.ensureReadContract();
    const v = await this.readContract.totalSupply();
    return Number(v.toString());
  }

  async hasMinted(address) {
    if (!address) return false;
    await this.ensureReadContract();
    return await this.readContract.hasMinted(address);
  }

  async getMintPriceWei() {
    await this.ensureReadContract();
    const v = await this.readContract.mintPrice();
    // ethers v6 returns bigint for uint256
    return BigInt(v.toString());
  }

  async getMintPriceSomi() {
    const wei = await this.getMintPriceWei();
    // Trim trailing zeros for nicer UI (e.g. "0.1" instead of "0.1000...")
    const raw = ethers.formatEther(wei);
    const trimmed = raw.replace(/\.0+$/, '').replace(/(\.\d*?)0+$/, '$1');
    return { wei, text: `${trimmed} SOMI` };
  }

  async getBalanceWei(address) {
    await this.ensureWriteContract();
    const addr = address || (await this.signer.getAddress());
    const v = await this.provider.getBalance(addr);
    return BigInt(v.toString());
  }

  async mintBadge(deadline, signature) {
    await this.ensureWriteContract();
    const mintPriceWei = await this.getMintPriceWei();

    const walletBalanceWei = await this.getBalanceWei();
    if (walletBalanceWei < mintPriceWei) {
      const need = ethers.formatEther(mintPriceWei);
      const have = ethers.formatEther(walletBalanceWei);
      throw new Error(`Insufficient SOMI balance. Required: ${need} SOMI (you have ${have} SOMI).`);
    }

    const tx = await this.contract.mint(deadline, signature, { value: mintPriceWei });
    const receipt = await tx.wait();
    if (!receipt || receipt.status !== 1) throw new Error('Transaction failed');

    // Extract tokenId from Transfer event
    let tokenId = null;
    for (const log of receipt.logs || []) {
      try {
        const parsed = this.contract.interface.parseLog(log);
        if (parsed?.name === 'Transfer') {
          tokenId = Number(parsed.args.tokenId);
          break;
        }
      } catch { /* ignore */ }
    }

    return { success: true, tokenId, txHash: receipt.hash };
  }
}

export const QuestBadgeService = new QuestBadgeServiceClass();

