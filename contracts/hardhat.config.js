require('@openzeppelin/hardhat-upgrades');
require('@nomicfoundation/hardhat-verify');
require('dotenv').config({ path: require('path').resolve(__dirname, '../backend/.env') });

const SOMNIA_RPC = process.env.VOIDRUN_RPC_URL || process.env.RPC_URL || 'https://api.infra.mainnet.somnia.network';
const DEPLOYER_KEY = process.env.VOIDRUN_ADMIN_PRIVATE_KEY || process.env.DEPLOYER_PRIVATE_KEY;

function ensure0x(key) {
  if (!key || typeof key !== 'string') return key;
  return key.startsWith('0x') ? key : `0x${key}`;
}

module.exports = {
  paths: { sources: './contracts' },
  solidity: {
    version: '0.8.24',
    settings: { optimizer: { enabled: true, runs: 200 } },
  },
  networks: {
    'somnia-mainnet': {
      url: SOMNIA_RPC,
      chainId: 5031,
      accounts: DEPLOYER_KEY ? [ensure0x(DEPLOYER_KEY)] : [],
    },
  },
  etherscan: {
    apiKey: {
      'somnia-mainnet': 'empty',
    },
    customChains: [
      {
        network: 'somnia-mainnet',
        chainId: 5031,
        urls: {
          apiURL: "https://mainnet.somnia.w3us.site/api",
          browserURL: "https://mainnet.somnia.w3us.site"
        },
      },
    ],
  },
};
