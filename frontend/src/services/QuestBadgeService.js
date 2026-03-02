/**
 * QuestBadgeService
 * Signature-gated mint for Somnia Quest Badge contract.
 */
import { ethers } from 'ethers';
import { getQuestBadgeConfig, QUEST_BADGE_ABI } from '../config/questbadge.config.js';

class QuestBadgeServiceClass {
  constructor() {
    this.contract = null;
    this.provider = null;
    this.signer = null;
  }

  getBrowserProvider() {
    if (!window.ethereum) return null;
    return new ethers.BrowserProvider(window.ethereum);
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

  async ensureContract() {
    if (!this.contract) await this.init();
  }

  async getTotalSupply() {
    await this.ensureContract();
    const v = await this.contract.totalSupply();
    return Number(v.toString());
  }

  async hasMinted(address) {
    if (!address) return false;
    await this.ensureContract();
    return await this.contract.hasMinted(address);
  }

  async mintBadge(deadline, signature) {
    await this.ensureContract();
    // For now, mint price is hard-coded to 5 SOMI on the frontend side.
    // Contract also enforces mintPrice, so if this value drifts, transaction will revert.
    const value = ethers.parseEther('5');
    const tx = await this.contract.mint(deadline, signature, { value });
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

