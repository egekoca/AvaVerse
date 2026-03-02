/**
 * AdminService
 * Admin-only helpers for viewing and withdrawing on-chain treasuries
 * for VoidRun (DeathFun) and Somnia Quest Badge contracts.
 */
import { ethers } from 'ethers';
import VOIDRUN_CONFIG, { DEATH_FUN_ABI } from '../config/voidrun.config.js';
import { getQuestBadgeConfig, QUEST_BADGE_ABI } from '../config/questbadge.config.js';

class AdminServiceClass {
  constructor() {
    this.provider = null;
    this.signer = null;
    this.deathFun = null;
    this.questBadge = null;
  }

  getBrowserProvider() {
    if (!window.ethereum) return null;
    return new ethers.BrowserProvider(window.ethereum);
  }

  async ensureProvider() {
    if (!this.provider) {
      const browserProvider = this.getBrowserProvider();
      if (!browserProvider) throw new Error('No wallet detected');
      this.provider = browserProvider;
      this.signer = await browserProvider.getSigner();
    }
  }

  async ensureContracts() {
    await this.ensureProvider();

    const questConfig = getQuestBadgeConfig();
    const voidrunAddress = VOIDRUN_CONFIG.CONTRACT_ADDRESS;

    if (!this.deathFun) {
      this.deathFun = new ethers.Contract(voidrunAddress, DEATH_FUN_ABI, this.signer);
    }
    if (!this.questBadge) {
      this.questBadge = new ethers.Contract(questConfig.contractAddress, QUEST_BADGE_ABI, this.signer);
    }
  }

  /**
   * Check if given account is owner of at least one admin contract.
   */
  async isAdmin(account) {
    if (!account) return false;
    await this.ensureContracts();

    const checks = [];
    try {
      checks.push(await this.deathFun.owner());
    } catch {
      checks.push(null);
    }
    try {
      checks.push(await this.questBadge.owner());
    } catch {
      checks.push(null);
    }

    const lower = account.toLowerCase();
    return checks.some((addr) => addr && addr.toLowerCase() === lower);
  }

  /**
   * Get current on-chain balances for admin treasuries.
   */
  async getBalances() {
    await this.ensureContracts();

    const questConfig = getQuestBadgeConfig();
    const voidrunAddress = VOIDRUN_CONFIG.CONTRACT_ADDRESS;

    const [voidrunBalance, questBadgeBalance, mintPrice] = await Promise.all([
      this.provider.getBalance(voidrunAddress),
      this.provider.getBalance(questConfig.contractAddress),
      this.questBadge.mintPrice().catch(() => 0n),
    ]);

    return {
      voidrunRaw: voidrunBalance,
      questBadgeRaw: questBadgeBalance,
      voidrun: Number(ethers.formatEther(voidrunBalance)),
      questBadge: Number(ethers.formatEther(questBadgeBalance)),
      mintPriceRaw: mintPrice,
      mintPrice: Number(ethers.formatEther(mintPrice)),
    };
  }

  /**
   * Withdraw from VoidRun contract to the connected admin wallet.
   */
  async withdrawVoidRun(amountSomi) {
    await this.ensureContracts();
    const account = await this.signer.getAddress();
    const amountWei = ethers.parseEther(amountSomi.toString());
    const tx = await this.deathFun.withdrawFunds(amountWei, account);
    return await tx.wait();
  }

  /**
   * Withdraw from Quest Badge contract to the connected admin wallet.
   */
  async withdrawQuestBadge(amountSomi) {
    await this.ensureContracts();
    const account = await this.signer.getAddress();
    const amountWei = ethers.parseEther(amountSomi.toString());
    const tx = await this.questBadge.withdraw(account, amountWei);
    return await tx.wait();
  }
}

export const AdminService = new AdminServiceClass();

