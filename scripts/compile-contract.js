const solc = require('solc');
const fs = require('fs');
const path = require('path');

const contractPath = path.resolve(__dirname, '../frontend/src/contracts/SingleEditionNFT.sol');
const source = fs.readFileSync(contractPath, 'utf8');

const input = {
  language: 'Solidity',
  sources: {
    'SingleEditionNFT.sol': { content: source }
  },
  settings: {
    optimizer: { enabled: true, runs: 200 },
    outputSelection: {
      '*': { '*': ['abi', 'evm.bytecode.object'] }
    }
  }
};

const output = JSON.parse(solc.compile(JSON.stringify(input)));

if (output.errors) {
  const errors = output.errors.filter(e => e.severity === 'error');
  if (errors.length > 0) {
    console.error('Compilation errors:');
    errors.forEach(e => console.error(e.formattedMessage));
    process.exit(1);
  }
}

const contract = output.contracts['SingleEditionNFT.sol']['SingleEditionNFT'];
const abi = contract.abi;
const bytecode = '0x' + contract.evm.bytecode.object;

// Output as JSON
const result = { abi, bytecode };
fs.writeFileSync(
  path.resolve(__dirname, '../frontend/src/contracts/SingleEditionNFT.json'),
  JSON.stringify(result, null, 2)
);

console.log('Compiled successfully!');
console.log('ABI functions:', abi.filter(a => a.type === 'function').map(a => a.name).join(', '));
console.log('Bytecode length:', bytecode.length, 'chars');
