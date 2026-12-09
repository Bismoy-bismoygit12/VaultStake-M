// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {MossVault} from "./MossVault.sol";
import {MossEthVault} from "./MossEthVault.sol";
import {TestUSD} from "./TestUSD.sol";

/// @title One-transaction testnet setup for Mosswire's Earn table
/// @notice Deploying this contract does all the work in its constructor, so the admin confirms one transaction
/// instead of three per coin. For each token it creates a valueless test token with a faucet, a savings vault at
/// the given rate, and mints the vault's interest reserve. The network's own coin gets an ETH vault, funded with the
/// coin sent along. The deployer owns every token and vault. Addresses come out in the Launched events.
contract MossLaunch {
    struct Coin {
        string name;        // vault name, e.g. "DAI Savings"
        string symbol;      // token symbol, e.g. "DAI"
        uint256 rateBps;    // yearly rate, 425 = 4.25%
        bool native;        // true for the network's own coin
    }

    uint256 public constant TOKEN_RESERVE = 10_000e18;

    event Launched(string symbol, address vault, address token, bool native);

    constructor(Coin[] memory coins) payable {
        address owner = msg.sender;
        uint256 natives;
        for (uint256 i; i < coins.length; i++) if (coins[i].native) natives++;
        for (uint256 i; i < coins.length; i++) {
            Coin memory c = coins[i];
            string memory share = string.concat("sm", c.symbol);
            if (c.native) {
                MossEthVault v = new MossEthVault(c.name, share, c.rateBps, owner);
                uint256 reserve = msg.value / natives;
                if (reserve > 0) {
                    (bool ok,) = address(v).call{value: reserve}("");
                    require(ok, "reserve");
                }
                emit Launched(c.symbol, address(v), address(0), true);
            } else {
                TestUSD t = new TestUSD(string.concat(c.symbol, " (test)"), c.symbol, address(this));
                MossVault v = new MossVault(t, c.name, share, c.rateBps, owner);
                t.mint(address(v), TOKEN_RESERVE);
                t.transferOwnership(owner);
                emit Launched(c.symbol, address(v), address(t), false);
            }
        }
    }
}
