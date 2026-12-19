// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

library ChaosEngine {
    bytes32 internal constant TRACK = 0x3e2aa6ab4c40dc559cb9c59cda4fab74c6372abe5bc425080da5304edbc9448f;

    struct Choice {
        uint8 trapType;
        uint8 primarySlot;
        uint8 fallbackSlot;
    }

    struct Result {
        uint8 slot;
        uint8 energy;
    }

    function valid(Choice memory c) internal pure returns (bool) {
        return c.trapType > 0 && c.trapType <= 3 && c.primarySlot >= 3 && c.primarySlot < 15 && c.fallbackSlot >= 3
            && c.fallbackSlot < 15 && c.primarySlot != c.fallbackSlot;
    }

    function reachable(uint256 blocked) internal pure returns (bool) {
        uint256 mask = 2;
        for (uint256 i = 1; i < 6; i++) {
            blocked >>= 3;
            mask = (mask | mask << 1 | mask >> 1) & 7 & ~blocked;
        }
        return mask != 0;
    }

    function solve(uint256 id, Choice[] memory choices) internal pure returns (Result[] memory result) {
        uint256 n = choices.length;
        require(n >= 2 && n <= 4 && reachable(0));
        result = new Result[](n);
        uint256 best;
        uint256 winning;
        // Base-three digits in rotated priority order. Slot zero denotes no placement.
        for (uint256 code = 0; code < 3 ** n; code++) {
            uint256 digits = code;
            uint256 score = code;
            uint256 blocked;
            uint256 packed;
            bool ok = true;
            for (uint256 j = n; j > 0; j--) {
                uint256 i = (id % n + j - 1) % n;
                uint256 rank = digits % 3;
                digits /= 3;
                if (rank == 0) continue;
                Choice memory c = choices[i];
                uint256 slot = rank == 2 ? c.primarySlot : c.fallbackSlot;
                if (c.trapType == 0 || blocked & (1 << slot) != 0) {
                    ok = false;
                    break;
                }
                blocked |= 1 << slot;
                packed |= slot << (i * 8);
                score += 405 + (rank == 2 ? 81 : 0);
            }
            if (ok && score > best && reachable(blocked)) {
                best = score;
                winning = packed;
            }
        }
        for (uint256 i; i < n; i++) {
            uint8 slot = uint8((winning >> (8 * i)) & 255);
            result[i] = Result(slot, slot == 0 ? 100 : 95 - 5 * choices[i].trapType);
        }
    }
}
