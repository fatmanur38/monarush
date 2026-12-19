// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;
import {RaceRoom} from "../src/RaceRoom.sol";
import {ChaosEngine as E} from "../src/ChaosEngine.sol";

interface Vm {
    function prank(address) external;
    function warp(uint256) external;
    function expectRevert() external;
}

contract RaceRoomTest {
    Vm constant vm = Vm(address(uint160(uint256(keccak256("hevm cheat code")))));
    RaceRoom room = new RaceRoom();
    address[] players;
    E.Choice[] choices;
    bytes32 constant salt = bytes32(uint256(12));

    function setUp() public {
        for (uint160 i = 1; i <= 4; i++) {
            players.push(address(100 + i));
        }
        choices.push(E.Choice(1, 3, 10));
        choices.push(E.Choice(2, 4, 14));
        choices.push(E.Choice(3, 5, 8));
        choices.push(E.Choice(1, 7, 12));
        vm.prank(players[0]);
        room.createRound(players);
    }

    function lock(uint256 i) internal {
        E.Choice memory c = choices[i];
        bytes32 digest = keccak256(
            abi.encode(
                block.chainid,
                address(room),
                uint256(0),
                E.TRACK,
                players[i],
                c.trapType,
                c.primarySlot,
                c.fallbackSlot,
                salt
            )
        );
        vm.prank(players[i]);
        room.commit(0, digest);
    }

    function show(uint256 i) internal {
        vm.prank(players[i]);
        room.reveal(0, choices[i], salt);
    }

    function testFixtureReverseOrder() public {
        for (uint256 i = 4; i > 0; i--) {
            lock(i - 1);
        }
        vm.warp(room.getRound(0).commitDeadline);
        for (uint256 i = 4; i > 0; i--) {
            show(i - 1);
        }
        room.resolve(0);
        E.Result[] memory r = room.getLayout(0);
        require(r[0].slot == 3 && r[1].slot == 14 && r[2].slot == 5 && r[3].slot == 7);
        require(
            r[0].energy == 90 && room.getPlayerEnergy(0, players[1]) == 85 && r[2].energy == 80 && r[3].energy == 90
        );
        vm.expectRevert();
        room.resolve(0);
    }

    function testGuards() public {
        vm.expectRevert();
        room.commit(0, salt);
        lock(0);
        lock(1);
        vm.expectRevert();
        lock(0);
        vm.expectRevert();
        show(0);
        vm.warp(room.getRound(0).commitDeadline);
        vm.expectRevert();
        lock(2);
        vm.expectRevert();
        vm.prank(players[0]);
        room.reveal(0, choices[0], 0);
        vm.expectRevert();
        vm.prank(players[1]);
        room.reveal(0, choices[0], salt);
        show(0);
        vm.expectRevert();
        show(0);
        vm.expectRevert();
        room.resolve(0);
        vm.warp(room.getRound(0).revealDeadline);
        vm.expectRevert();
        show(1);
        room.resolve(0);
        require(room.getRound(0).status == RaceRoom.Status.Cancelled);
    }

    function testTimeout() public {
        lock(0);
        lock(2);
        vm.warp(room.getRound(0).commitDeadline);
        show(0);
        show(2);
        vm.warp(room.getRound(0).revealDeadline);
        room.resolve(0);
        require(room.getLayout(0)[1].slot == 0);
        vm.expectRevert();
        room.getPlayerEnergy(0, players[1]);
    }

    // Model inclusion timestamps (approval + RPC + block delay), not measured wallet latencies.
    function timedRound(uint256 n, uint256 commitStep, uint256 revealStep, uint256 expected) internal {
        room = new RaceRoom();
        address[] memory seats = new address[](n);
        for (uint256 i; i < n; i++) {
            seats[i] = players[i];
        }
        vm.prank(seats[0]);
        room.createRound(seats);
        RaceRoom.Round memory r = room.getRound(0);
        uint256 created = r.commitDeadline - 20;
        require(r.revealDeadline == created + 30);
        // Three seconds for the room lock, then sequential approvals.
        for (uint256 i; i < n; i++) {
            uint256 at = created + 3 + (i + 1) * commitStep;
            vm.warp(at);
            if (at >= r.commitDeadline) vm.expectRevert();
            lock(i);
        }
        for (uint256 i; i < n; i++) {
            uint256 at = r.commitDeadline + (i + 1) * revealStep;
            vm.warp(at);
            if (at >= r.revealDeadline || created + 3 + (i + 1) * commitStep >= r.commitDeadline) {
                vm.expectRevert();
            }
            show(i);
        }
        if (n * revealStep < 10) vm.warp(r.revealDeadline);
        room.resolve(0);
        RaceRoom.Round memory result = room.getRound(0);
        uint256 revealed;
        for (uint256 i; i < n; i++) {
            if (result.revealedChoices[i].trapType != 0) revealed++;
        }
        require(revealed == expected);
        require(result.status == (expected < 2 ? RaceRoom.Status.Cancelled : RaceRoom.Status.Resolved));
        if (expected >= 2) {
            for (uint256 i = expected; i < n; i++) {
                require(result.resolvedLayout[i].slot == 0);
            }
        }
    }

    function testTwoAtLastValidSecond() public {
        timedRound(2, 8, 4, 2);
    }

    function testTwoSerialRevealAtDeadlineCancels() public {
        timedRound(2, 5, 5, 1);
    }

    function testFourFastApprovals() public {
        timedRound(4, 4, 2, 4);
    }

    function testFourSerialCommitMissesFourth() public {
        timedRound(4, 5, 2, 3);
    }

    function testFourSerialRevealsLoseTwoSeats() public {
        timedRound(4, 4, 4, 2);
    }

    function testCollisionRotation() public view {
        E.Choice[] memory c = new E.Choice[](3);
        for (uint256 i; i < 3; i++) {
            c[i] = choices[0];
        }
        E.Result[] memory r = E.solve(1, c);
        require(r[1].slot == 3 && r[2].slot == 10 && r[0].energy == 100);
        require(!E.valid(E.Choice(1, 15, 4)) && !E.reachable(56));
    }

    function testDigestCannotCrossRounds() public {
        vm.prank(players[0]);
        uint256 id = room.createRound(players);
        lock(0);
        bytes32 digest = room.getRound(0).commitments[0];
        vm.prank(players[0]);
        room.commit(id, digest);
        vm.warp(room.getRound(id).commitDeadline);
        vm.expectRevert();
        vm.prank(players[0]);
        room.reveal(id, choices[0], salt);
        show(0);
        require(room.getRound(id).revealedChoices[0].trapType == 0);
    }

    function testRejectInvalidSeatsAndSlots() public {
        address[] memory seats = new address[](2);
        seats[0] = players[0];
        seats[1] = players[0];
        vm.expectRevert();
        vm.prank(players[0]);
        room.createRound(seats);
        seats[1] = players[1];
        vm.expectRevert();
        vm.prank(players[1]);
        room.createRound(seats);
        choices[0] = E.Choice(1, 2, 3);
        choices[1] = E.Choice(1, 3, 3);
        choices[2] = E.Choice(4, 3, 5);
        for (uint256 i; i < 3; i++) {
            lock(i);
        }
        vm.warp(room.getRound(0).commitDeadline);
        for (uint256 i; i < 3; i++) {
            vm.expectRevert();
            show(i);
        }
    }

    function testTrackVersionAndTwoPlayerCollision() public {
        address[] memory seats = new address[](2);
        seats[0] = players[0];
        seats[1] = players[1];
        room = new RaceRoom();
        vm.prank(seats[0]);
        room.createRound(seats);
        RaceRoom.Round memory r = room.getRound(0);
        require(r.trackHash == E.TRACK && r.rulesVersion == 1);
        choices[1] = E.Choice(3, 3, 14);
        lock(1);
        lock(0);
        vm.warp(r.commitDeadline);
        show(0);
        show(1);
        room.resolve(0);
        E.Result[] memory out = room.getLayout(0);
        require(out[0].slot == 3 && out[1].slot == 14);
        require(room.getPlayerEnergy(0, seats[0]) == 90 && room.getPlayerEnergy(0, seats[1]) == 80);
    }
}
