// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console} from "forge-std/Script.sol";
import {GuardVaultFactory, AggregatorV3Interface} from "../src/GuardVault.sol";

/// PRICE_FEED=<Fuji AVAX/USD Chainlink> forge script script/Deploy.s.sol --rpc-url fuji --broadcast --verify
contract Deploy is Script {
    function run() external {
        address feed = vm.envAddress("PRICE_FEED");
        uint256 maxAge = vm.envOr("MAX_PRICE_AGE", uint256(1 days));
        vm.startBroadcast(vm.envUint("PRIVATE_KEY"));
        GuardVaultFactory factory = new GuardVaultFactory(AggregatorV3Interface(feed), maxAge);
        vm.stopBroadcast();
        console.log("GuardVaultFactory:", address(factory));
    }
}
