// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;
import {ChaosEngine as E} from "./ChaosEngine.sol";

contract RaceRoom {
    enum Status {
        Missing,
        Open,
        Resolved,
        Cancelled
    }

    struct Round {
        bytes32 trackHash;
        uint8 rulesVersion;
        uint256 commitDeadline;
        uint256 revealDeadline;
        Status status;
        address[] participants;
        bytes32[] commitments;
        E.Choice[] revealedChoices;
        E.Result[] resolvedLayout;
    }
    mapping(uint256 => Round) private rounds;
    mapping(uint256 => mapping(address => uint256)) private seats;
    uint256 public nextId;
    event Created(uint256 indexed roundId);
    event Resolved(uint256 indexed roundId, Status status, E.Result[] layout);

    function createRound(address[] calldata players) external returns (uint256 id) {
        require(players.length >= 2 && players.length <= 4 && players[0] == msg.sender);
        id = nextId++;
        Round storage r = rounds[id];
        r.trackHash = E.TRACK;
        r.rulesVersion = 1;
        r.status = Status.Open;
        r.commitDeadline = block.timestamp + 20;
        r.revealDeadline = r.commitDeadline + 10;
        for (uint256 i; i < players.length; i++) {
            address p = players[i];
            require(p != address(0) && seats[id][p] == 0);
            seats[id][p] = i + 1;
            r.participants.push(p);
            r.commitments.push();
            r.revealedChoices.push();
        }
        emit Created(id);
    }

    function seat(uint256 id, address player) private view returns (uint256) {
        uint256 index = seats[id][player];
        require(index != 0);
        return index - 1;
    }

    function commit(uint256 id, bytes32 digest) external {
        Round storage r = rounds[id];
        uint256 i = seat(id, msg.sender);
        require(block.timestamp < r.commitDeadline && digest != 0 && r.commitments[i] == 0);
        r.commitments[i] = digest;
    }

    function reveal(uint256 id, E.Choice calldata c, bytes32 salt) external {
        Round storage r = rounds[id];
        uint256 i = seat(id, msg.sender);
        require(block.timestamp >= r.commitDeadline && block.timestamp < r.revealDeadline);
        require(E.valid(c) && r.revealedChoices[i].trapType == 0);
        require(
            r.commitments[i]
                == keccak256(
                    abi.encode(
                        block.chainid,
                        address(this),
                        id,
                        r.trackHash,
                        msg.sender,
                        c.trapType,
                        c.primarySlot,
                        c.fallbackSlot,
                        salt
                    )
                )
        );
        r.revealedChoices[i] = c;
    }

    function resolve(uint256 id) external {
        Round storage r = rounds[id];
        require(r.status == Status.Open);
        E.Choice[] memory choices = r.revealedChoices;
        uint256 count;
        for (uint256 i; i < choices.length; i++) {
            if (choices[i].trapType != 0) count++;
        }
        require(count == choices.length || block.timestamp >= r.revealDeadline);
        if (count < 2) {
            r.status = Status.Cancelled;
        } else {
            r.status = Status.Resolved;
            r.resolvedLayout = E.solve(id, choices);
        }
        emit Resolved(id, r.status, r.resolvedLayout);
    }

    function getRound(uint256 id) external view returns (Round memory) {
        return rounds[id];
    }

    function getLayout(uint256 id) external view returns (E.Result[] memory) {
        return rounds[id].resolvedLayout;
    }

    function getPlayerEnergy(uint256 id, address player) external view returns (uint8) {
        uint256 i = seat(id, player);
        Round storage r = rounds[id];
        require(r.status == Status.Resolved && r.revealedChoices[i].trapType != 0);
        return r.resolvedLayout[i].energy;
    }
}
