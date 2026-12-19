// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;
import {RaceRoom} from "../src/RaceRoom.sol";

interface Broadcast {
    function startBroadcast() external;
    function stopBroadcast() external;
}

contract Deploy {
    function run() external returns (RaceRoom room) {
        require(block.chainid == 10143 || block.chainid == 31337);
        Broadcast vm = Broadcast(address(uint160(uint256(keccak256("hevm cheat code")))));
        vm.startBroadcast();
        room = new RaceRoom();
        vm.stopBroadcast();
    }
}
