## Pump.fun Clone

A smart contract implementation for a decentralized token launch platform using bonding curve mechanics.

### Contract Overview

The **Degen Mode** contract manages token creation, bonding curve trading, and automated liquidity pool setup. Users can issue new tokens, buy/sell them using a bonding curve formula, and automatically migrate to a decentralized exchange (DEX) once a threshold is reached.

### Key Features

- **Token Issuance**: Create new fungible tokens with configurable parameters
- **Bonding Curve Trading**: Buy/sell tokens using a continuous bonding curve with predictable pricing
- **Fee Collection**: Configurable fee percentage on all swaps
- **DEX Migration**: Automatic liquidity pool creation and setup when token reaches sale threshold
- **Slippage Protection**: Minimum amount parameters for buy/sell operations

### Documentation

For technical details on the bonding curve logic:
- **[bonding-formula](docs/bonding-formula.ods)**: General mathematical foundation and formula logic for the bonding curve
- **[contract-calculations](docs/contract-calculations.ods)**: Actual implementation details of the price curve calculations within the contract
 