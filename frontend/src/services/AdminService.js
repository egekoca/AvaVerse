/**
 * AdminService
 * Admin-only helpers for viewing and withdrawing on-chain treasuries
 * for VoidRun and Somnia Quest Badge contracts.
 */
import { ethers } from 'ethers';
import VOIDRUN_CONFIG, { VOID_RUN_ABI } from '../config/voidrun.config.js';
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
      this.deathFun = new ethers.Contract(voidrunAddress, VOID_RUN_ABI, this.signer);
    }
    if (!this.questBadge) {
      this.questBadge = new ethers.Contract(questConfig.contractAddress, QUEST_BADGE_ABI, this.signer);
    }
  }

  /**
   * Get fine-grained admin permissions for the given account.
   * VoidRun: backend VOIDRUN_TREASURY_ADMIN_ADDRESS.
   * Quest Badge: view = contract owner OR backend SOMNIA_QUEST_BADGE_SIGNER; withdraw = owner only.
   */
  async getPermissions(account) {
    if (!account) {
      return {
        canViewVoidRun: false,
        canWithdrawVoidRun: false,
        canViewQuestBadge: false,
        canWithdrawQuestBadge: false,
      };
    }

    const apiBase = VOIDRUN_CONFIG.API_BASE;

    let isVoidRunTreasuryAdmin = false;
    try {
      const url = `${VOIDRUN_CONFIG.API_PREFIX}/treasury-admin-check?address=${encodeURIComponent(account)}`;
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        isVoidRunTreasuryAdmin = !!data.isVoidRunTreasuryAdmin;
      }
    } catch (err) {
      console.warn('VoidRun treasury admin check failed:', err);
    }

    let isQuestBadgeSigner = false;
    try {
      const signerCheckUrl = `${apiBase}/somniaquests/quest-badge-signer-check?address=${encodeURIComponent(account)}`;
      const signerRes = await fetch(signerCheckUrl);
      if (signerRes.ok) {
        const data = await signerRes.json();
        isQuestBadgeSigner = !!data.isQuestBadgeSigner;
      }
    } catch (err) {
      console.warn('Quest Badge signer check failed:', err);
    }

    await this.ensureContracts();

    const lower = account.toLowerCase();
    let isQuestBadgeOwner = false;
    try {
      const owner = await this.questBadge.owner();
      if (owner) {
        isQuestBadgeOwner = owner.toLowerCase() === lower;
      }
    } catch {
      isQuestBadgeOwner = false;
    }

    return {
      canViewVoidRun: isVoidRunTreasuryAdmin,
      canWithdrawVoidRun: isVoidRunTreasuryAdmin,
      canViewQuestBadge: isQuestBadgeOwner || isQuestBadgeSigner,
      canWithdrawQuestBadge: isQuestBadgeOwner,
    };
  }

  /**
   * Check if given account has any admin capability.
   */
  async isAdmin(account) {
    const perms = await this.getPermissions(account);
    return (
      perms.canViewVoidRun ||
      perms.canWithdrawVoidRun ||
      perms.canViewQuestBadge ||
      perms.canWithdrawQuestBadge
    );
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

  /**
   * Set Quest Badge mint price (owner only).
   * Pass human-readable SOMI amount (e.g. 5, 0.1); wei is computed via parseEther.
   */
  async setQuestBadgeMintPrice(amountSomi) {
    await this.ensureContracts();
    const amountWei = ethers.parseEther(amountSomi.toString());
    const tx = await this.questBadge.setMintPrice(amountWei);
    return await tx.wait();
  }
}

export const AdminService = new AdminServiceClass();

