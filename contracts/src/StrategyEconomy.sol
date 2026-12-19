// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {ChaosEngine as E} from "./ChaosEngine.sol";

struct StrategyV1 {
    uint8 engine;
    uint8 turbo;
    uint8 tires;
    uint8 armor;
    uint8 bombs;
    uint8 nitros;
    uint8 shields;
    uint8 trapType;
    uint8 primarySlot;
    uint8 fallbackSlot;
}

library StrategyEconomy {
    uint16 internal constant BUDGET = 200;
    error InvalidStrategy();
    error OverBudget();

    function choice(StrategyV1 memory s) internal pure returns (E.Choice memory) {
        return E.Choice(s.trapType, s.primarySlot, s.fallbackSlot);
    }

    function cost(StrategyV1 memory s) internal pure returns (uint16 total) {
        if (
            s.engine > 2 || s.turbo > 2 || s.tires > 1 || s.armor > 1 || s.bombs > 2 || s.nitros > 3 || s.shields > 2
                || !E.valid(choice(s))
        ) revert InvalidStrategy();
        total = uint16(s.engine) * 50 + uint16(s.turbo) * 40 + uint16(s.tires) * 30 + uint16(s.armor) * 40
            + uint16(s.bombs) * 35 + uint16(s.nitros) * 25 + uint16(s.shields) * 30
            + (s.trapType == 1 ? 25 : s.trapType == 2 ? 20 : 30);
        if (total > BUDGET) revert OverBudget();
    }
}
