// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;
import {RaceRoomV2 as Room} from "../src/RaceRoomV2.sol";
import {StrategyV1 as S, StrategyEconomy as Economy} from "../src/StrategyEconomy.sol";
import {ChaosEngine as E} from "../src/ChaosEngine.sol";

interface Clock {
    function warp(uint256) external;
    function prank(address) external;
    function expectRevert() external;
}

contract RaceRoomV2Test {
    Clock constant vm = Clock(address(uint160(uint256(keccak256("hevm cheat code")))));
    Room room = new Room();
    bytes32 constant salt = bytes32(uint256(456));

    function player(uint256 i) internal pure returns (address) {
        return address(uint160(101 + i));
    }

    function plan() internal pure returns (S memory) {
        return S(1, 1, 0, 0, 1, 2, 0, 1, 5, 10);
    }

    function create(uint256 n) internal returns (uint256) {
        address[] memory players = new address[](n);
        for (uint256 i; i < n; i++) {
            players[i] = player(i);
        }
        vm.prank(players[0]);
        return room.createRound(players);
    }

    function lock(uint256 id, uint256 i, S memory s) internal {
        bytes32 d = keccak256(abi.encode(block.chainid, address(room), uint8(2), id, E.TRACK, player(i), s, salt));
        vm.prank(player(i));
        room.commit(id, d);
    }

    function check(uint256 id, uint256 i, uint256 amount) internal view {
        (uint16 initial, uint16 spent, uint16 left, S memory strategy) = room.getBudget(id, player(i));
        require(initial == 200 && spent == amount && left == 200 - amount);
        if (amount != 0) require(Economy.cost(strategy) == amount);
    }

    function run(uint256 n) internal {
        uint256 id = create(n);
        S memory s = plan();
        for (uint256 i; i < n; i++) {
            check(id, i, 0);
            lock(id, i, s);
        }
        vm.warp(room.getRound(id).commitDeadline);
        for (uint256 i; i < n; i++) {
            vm.prank(player(i));
            room.reveal(id, s, salt);
            check(id, i, 200);
            vm.expectRevert();
            vm.prank(player(i));
            room.reveal(id, s, salt);
        }
        room.resolve(id);
        Room.Round memory r = room.getRound(id);
        require(r.status == Room.Status.Resolved && r.rulesVersion == 2);
        require(keccak256(abi.encode(r.resolvedLayout)) == keccak256(abi.encode(E.solve(id, r.revealedChoices))));
        require(r.resolvedLayout[0].slot == 5 && r.resolvedLayout[1].slot == 10);
        vm.expectRevert();
        room.resolve(id);
        uint256 next = create(n);
        check(next, 0, 0);
        check(id, 0, 200);
    }

    function testTwo() public {
        run(2);
    }

    function testFour() public {
        run(4);
    }

    function testMissingRevealAndMutation() public {
        uint256 id = create(2);
        S memory s = plan();
        lock(id, 0, s);
        lock(id, 1, s);
        vm.warp(room.getRound(id).commitDeadline);
        s.engine = 0;
        vm.expectRevert();
        vm.prank(player(0));
        room.reveal(id, s, salt);
        vm.expectRevert();
        vm.prank(player(2));
        room.reveal(id, plan(), salt);
        vm.prank(player(1));
        room.reveal(id, plan(), salt);
        vm.expectRevert();
        room.resolve(id);
        vm.warp(room.getRound(id).revealDeadline);
        room.resolve(id);
        require(room.getRound(id).status == Room.Status.Cancelled);
        check(id, 0, 0);
    }

    function testRoundBindingAndDuplicateSeats() public {
        address[] memory duplicate = new address[](2);
        duplicate[0] = player(0);
        duplicate[1] = player(0);
        vm.expectRevert();
        vm.prank(player(0));
        room.createRound(duplicate);
        uint256 first = create(2);
        uint256 second = create(2);
        lock(first, 0, plan());
        bytes32 digest = room.getRound(first).commitments[0];
        vm.prank(player(0));
        room.commit(second, digest);
        vm.warp(room.getRound(second).commitDeadline);
        vm.expectRevert();
        vm.prank(player(0));
        room.reveal(second, plan(), salt);
        check(second, 0, 0);
    }

    function testMissingSeatRetainsOrderButGetsNoTrap() public {
        uint256 id = create(4);
        lock(id, 1, plan());
        lock(id, 3, plan());
        vm.warp(room.getRound(id).commitDeadline);
        vm.prank(player(3));
        room.reveal(id, plan(), salt);
        vm.prank(player(1));
        room.reveal(id, plan(), salt);
        vm.warp(room.getRound(id).revealDeadline);
        room.resolve(id);
        E.Result[] memory layout = room.getLayout(id);
        require(layout[0].slot == 0 && layout[1].slot == 5 && layout[2].slot == 0 && layout[3].slot == 10);
        check(id, 0, 0);
        check(id, 1, 200);
    }

    function testInvalidReveals() public {
        for (uint256 i; i < 13; i++) {
            // Test each cap independently, even when a forbidden quantity fits the budget.
            S memory s = i == 0 ? plan() : S(0, 0, 0, 0, 0, 0, 0, 1, 5, 10);
            if (i == 0) s.tires = 1;
            if (i == 1) s.engine = 3;
            if (i == 2) s.turbo = 3;
            if (i == 3) s.tires = 2;
            if (i == 4) s.armor = 2;
            if (i == 5) s.bombs = 3;
            if (i == 6) s.nitros = 4;
            if (i == 7) s.shields = 3;
            if (i == 8) s.primarySlot = 2;
            if (i == 9) s.fallbackSlot = 15;
            if (i == 10) s.primarySlot = s.fallbackSlot;
            if (i == 11) s.trapType = 0;
            if (i == 12) s.trapType = 4;
            uint256 id = create(2);
            lock(id, 0, s);
            vm.warp(room.getRound(id).commitDeadline);
            vm.expectRevert();
            vm.prank(player(0));
            room.reveal(id, s, salt);
            check(id, 0, 0);
        }
    }
}
