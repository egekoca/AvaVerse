/**
 * VoidRun treasury admin withdraw panel (UI + tx execution).
 */
import { ethers } from 'ethers';
import { VOIDRUN_CONFIG, VOID_RUN_ABI } from '../../../config/voidrun.config.js';
import { SwapService } from '../../../services/SwapService.js';

function escapeHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function formatAddr(addr) {
  if (!addr) return '—';
  const a = String(addr);
  return a.length > 12 ? `${a.slice(0, 6)}…${a.slice(-4)}` : a;
}

function formatSomi(wei) {
  try {
    const n = parseFloat(ethers.formatEther(wei ?? 0n));
    if (!Number.isFinite(n)) return '0';
    if (n >= 1000) return n.toFixed(0);
    if (n >= 1) return n.toFixed(4);
    return n.toFixed(6);
  } catch {
    return '0';
  }
}

function getExplorerTxUrl(hash) {
  return `https://explorer.somnia.network/tx/${hash}`;
}

export function getVoidRunAdminWithdrawHtml() {
  return `
    <style>
      .vradmin-wrap { padding: 14px 16px; max-height: calc(100vh - 140px); overflow: auto; }
      .vradmin-card { border: 1px solid rgba(255,255,255,0.10); border-radius: 14px; background: rgba(0,0,0,0.35); padding: 14px; }
      .vradmin-title { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 10px; }
      .vradmin-title h3 { margin: 0; font-size: 16px; letter-spacing: 0.02em; }
      .vradmin-meta { font-size: 12px; opacity: 0.85; line-height: 1.5; word-break: break-all; }
      .vradmin-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 12px; }
      .vradmin-field { display: flex; flex-direction: column; gap: 6px; }
      .vradmin-label { font-size: 11px; opacity: 0.8; letter-spacing: 0.06em; text-transform: uppercase; }
      .vradmin-input { width: 100%; padding: 10px 12px; border-radius: 10px; border: 1px solid rgba(255,255,255,0.14); background: rgba(0,0,0,0.35); color: #fff; font-size: 14px; }
      .vradmin-input:focus { outline: none; border-color: rgba(0,255,100,0.45); box-shadow: 0 0 0 2px rgba(0,255,100,0.10); }
      .vradmin-row { display: flex; gap: 10px; flex-wrap: wrap; margin-top: 12px; }
      .vradmin-btn { padding: 10px 12px; border-radius: 10px; border: 1px solid rgba(255,255,255,0.18); background: rgba(255,255,255,0.07); color: #fff; cursor: pointer; font-weight: 600; font-size: 13px; }
      .vradmin-btn:hover { background: rgba(255,255,255,0.11); }
      .vradmin-btn-primary { background: rgba(0,255,100,0.14); border-color: rgba(0,255,100,0.35); color: rgba(220,255,235,0.95); }
      .vradmin-btn-primary:hover { background: rgba(0,255,100,0.20); }
      .vradmin-btn:disabled { opacity: 0.55; cursor: not-allowed; }
      .vradmin-log { margin-top: 12px; padding: 10px 12px; border-radius: 10px; border: 1px solid rgba(255,255,255,0.10); background: rgba(0,0,0,0.35); max-height: 220px; overflow: auto; font-size: 12px; white-space: pre-wrap; }
      .vradmin-warn { margin-top: 10px; font-size: 12px; color: rgba(255,200,120,0.95); }
      @media (max-width: 640px) {
        .vradmin-grid { grid-template-columns: 1fr; }
      }
    </style>

    <div class="vradmin-wrap">
      <div class="vradmin-card">
        <div class="vradmin-title">
          <h3>VoidRun Treasury Withdraw</h3>
          <button type="button" class="vradmin-btn" data-vradmin-action="refresh">Refresh</button>
        </div>

        <div class="vradmin-meta">
          <div><strong>Contract</strong>: <span data-vradmin="contract">${escapeHtml(VOIDRUN_CONFIG.CONTRACT_ADDRESS)}</span></div>
          <div><strong>Wallet</strong>: <span data-vradmin="wallet">—</span></div>
          <div><strong>Wallet balance</strong>: <span data-vradmin="walletBalance">—</span> SOMI</div>
          <div><strong>Contract balance</strong>: <span data-vradmin="contractBalance">—</span> SOMI</div>
        </div>

        <div class="vradmin-grid">
          <label class="vradmin-field">
            <span class="vradmin-label">Recipient</span>
            <input class="vradmin-input" data-vradmin="recipient" placeholder="0x..." />
          </label>
          <label class="vradmin-field">
            <span class="vradmin-label">Amount (SOMI)</span>
            <input class="vradmin-input" data-vradmin="amount" inputmode="decimal" placeholder="0.1" />
          </label>
        </div>

        <div class="vradmin-row">
          <button type="button" class="vradmin-btn vradmin-btn-primary" data-vradmin-action="withdraw">Withdraw</button>
          <button type="button" class="vradmin-btn" data-vradmin-action="fill-me">Recipient = my address</button>
        </div>

        <div class="vradmin-warn">
          This action requires <strong>treasury admin</strong> rights on the contract. If you see
          <code>Only treasury admin</code>, connect the correct admin wallet.
        </div>

        <div class="vradmin-log" data-vradmin="log">Ready.</div>
      </div>
    </div>
  `;
}

export function initVoidRunAdminWithdraw(modal) {
  const root = modal?.bodyEl;
  if (!root) return () => {};

  const el = (sel) => root.querySelector(sel);
  const walletEl = el('[data-vradmin="wallet"]');
  const walletBalEl = el('[data-vradmin="walletBalance"]');
  const contractBalEl = el('[data-vradmin="contractBalance"]');
  const recipientEl = el('[data-vradmin="recipient"]');
  const amountEl = el('[data-vradmin="amount"]');
  const logEl = el('[data-vradmin="log"]');

  const log = (msg) => {
    if (!logEl) return;
    const line = `[${new Date().toLocaleTimeString()}] ${msg}`;
    logEl.textContent = `${line}\n${logEl.textContent}`.slice(0, 8000);
  };

  let isBusy = false;
  const setBusy = (busy) => {
    isBusy = busy;
    root.querySelectorAll('[data-vradmin-action]').forEach((b) => {
      b.disabled = busy;
    });
  };

  async function ensureWalletAndMainnet() {
    // Follow existing modal handlers pattern
    if (!modal.walletAddress) {
      window.dispatchEvent(new CustomEvent('requestWalletConnect'));
      throw new Error('Please connect your wallet first.');
    }

    // Use the same approach as other services: check chainId via wallet and prompt switch
    if (window.ethereum?.request) {
      const chainIdHex = await window.ethereum.request({ method: 'eth_chainId' });
      const currentChainId = parseInt(chainIdHex, 16);
      if (currentChainId !== 5031) {
        try {
          await window.ethereum.request({
            method: 'wallet_switchEthereumChain',
            params: [{ chainId: '0x' + (5031).toString(16) }],
          });
        } catch (switchError) {
          if (switchError?.code === 4902) {
            await window.ethereum.request({
              method: 'wallet_addEthereumChain',
              params: [{
                chainId: '0x' + (5031).toString(16),
                chainName: 'Somnia Mainnet',
                rpcUrls: ['https://api.infra.mainnet.somnia.network'],
                nativeCurrency: { name: 'Somnia Token', symbol: 'SOMI', decimals: 18 },
                blockExplorerUrls: ['https://explorer.somnia.network'],
              }],
            });
          } else {
            throw new Error('Please switch to Somnia Mainnet in your wallet');
          }
        }
      }
    }

    const provider = SwapService.getBrowserProvider();
    if (!provider) throw new Error('No wallet detected (MetaMask)');
    const signer = await provider.getSigner();
    return { provider, signer };
  }

  async function refresh() {
    try {
      const { provider, signer } = await ensureWalletAndMainnet();
      const addr = await signer.getAddress();
      if (walletEl) walletEl.textContent = `${formatAddr(addr)} (${addr})`;

      const [walletWei, contractWei] = await Promise.all([
        provider.getBalance(addr),
        provider.getBalance(VOIDRUN_CONFIG.CONTRACT_ADDRESS),
      ]);

      if (walletBalEl) walletBalEl.textContent = formatSomi(walletWei);
      if (contractBalEl) contractBalEl.textContent = formatSomi(contractWei);
      log('Balances refreshed.');
    } catch (e) {
      log(`Refresh failed: ${e?.message || String(e)}`);
    }
  }

  async function fillMe() {
    try {
      const { signer } = await ensureWalletAndMainnet();
      const addr = await signer.getAddress();
      if (recipientEl) recipientEl.value = addr;
      log('Recipient filled with your address.');
    } catch (e) {
      log(`Fill failed: ${e?.message || String(e)}`);
    }
  }

  async function withdraw() {
    if (!recipientEl || !amountEl) return;
    const recipient = recipientEl.value.trim();
    const amountStr = amountEl.value.trim();

    if (!ethers.isAddress(recipient)) {
      log('Invalid recipient address.');
      return;
    }
    if (!amountStr) {
      log('Amount is required.');
      return;
    }

    let amountWei;
    try {
      amountWei = ethers.parseEther(amountStr);
    } catch {
      log('Invalid amount format.');
      return;
    }

    setBusy(true);
    try {
      const { signer } = await ensureWalletAndMainnet();
      const contract = new ethers.Contract(VOIDRUN_CONFIG.CONTRACT_ADDRESS, VOID_RUN_ABI, signer);
      log(`Sending withdrawFunds(${amountStr} SOMI, ${recipient})...`);
      const tx = await contract.withdrawFunds(amountWei, recipient);
      log(`Tx sent: ${tx.hash}`);
      log(`Explorer: ${getExplorerTxUrl(tx.hash)}`);
      const receipt = await tx.wait();
      log(`Confirmed. status=${receipt.status}`);
      await refresh();
    } catch (e) {
      log(`Withdraw failed: ${e?.reason || e?.message || String(e)}`);
    } finally {
      setBusy(false);
    }
  }

  const onClick = (e) => {
    const btn = e.target.closest('[data-vradmin-action]');
    if (!btn || isBusy) return;
    const action = btn.getAttribute('data-vradmin-action');
    if (action === 'refresh') refresh();
    if (action === 'fill-me') fillMe();
    if (action === 'withdraw') withdraw();
  };

  root.addEventListener('click', onClick);
  // Initial refresh (best-effort)
  setTimeout(() => refresh(), 50);

  return () => root.removeEventListener('click', onClick);
}

