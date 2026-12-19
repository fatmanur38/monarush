// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {VehicleGarage} from "../src/VehicleGarage.sol";

interface GarageVm {
    function expectRevert(bytes4 selector) external;
    function expectEmit(bool, bool, bool, bool, address) external;
    function prank(address) external;
}

contract VehicleGarageTest {
    GarageVm constant vm = GarageVm(address(uint160(uint256(keccak256("hevm cheat code")))));
    VehicleGarage garage;
    uint256 constant PRICE = 0.01 ether;
    bool reject;

    function setUp() public {
        garage = new VehicleGarage(payable(address(this)));
    }

    function testFree() public {
        require(garage.vehiclePrice(0) == 0 && garage.ownsVehicle(address(7), 0));
        vm.expectRevert(VehicleGarage.AlreadyOwned.selector);
        garage.buyVehicle(0);
    }

    function testPurchase() public {
        require(garage.vehiclePrice(1) == PRICE && !garage.ownsVehicle(address(this), 1));
        vm.expectEmit(true, true, false, true, address(garage));
        emit VehicleGarage.VehiclePurchased(address(this), 1, PRICE);
        garage.buyVehicle{value: PRICE}(1);
        require(garage.ownsVehicle(address(this), 1));
        require(!garage.ownsVehicle(address(7), 1));
    }

    function testLow() public {
        vm.expectRevert(VehicleGarage.WrongPrice.selector);
        garage.buyVehicle{value: PRICE - 1}(1);
    }

    function testHigh() public {
        vm.expectRevert(VehicleGarage.WrongPrice.selector);
        garage.buyVehicle{value: PRICE + 1}(1);
    }

    function testDuplicate() public {
        garage.buyVehicle{value: PRICE}(1);
        vm.expectRevert(VehicleGarage.AlreadyOwned.selector);
        garage.buyVehicle{value: PRICE}(1);
    }

    function testInvalid(uint256 id) public {
        if (id < 2) return;
        vm.expectRevert(VehicleGarage.InvalidVehicle.selector);
        garage.buyVehicle{value: PRICE}(id);
        vm.expectRevert(VehicleGarage.InvalidVehicle.selector);
        garage.ownsVehicle(address(this), id);
    }

    function testUnauthorized() public {
        garage.buyVehicle{value: PRICE}(1);
        vm.expectRevert(VehicleGarage.Unauthorized.selector);
        vm.prank(address(7));
        garage.withdraw();
        require(address(garage).balance == PRICE);
    }

    function testWithdrawalRollbackAndReentry() public {
        uint256 beforeBalance = address(this).balance;
        garage.buyVehicle{value: PRICE}(1);
        reject = true;
        vm.expectRevert(VehicleGarage.WithdrawalFailed.selector);
        garage.withdraw();
        require(address(garage).balance == PRICE);
        reject = false;
        garage.withdraw();
        require(address(this).balance == beforeBalance && address(garage).balance == 0);
    }

    receive() external payable {
        require(!reject);
        (bool ok, bytes memory reason) = address(garage).call(abi.encodeCall(garage.withdraw, ()));
        require(!ok && bytes4(reason) == VehicleGarage.Reentry.selector);
    }
}
