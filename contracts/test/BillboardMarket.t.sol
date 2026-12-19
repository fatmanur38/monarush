// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;
import {BillboardMarket as Market} from "../src/BillboardMarket.sol";

interface BillboardVm {
    function warp(uint256) external;
    function expectRevert(bytes4) external;
    function prank(address) external;
    function deal(address, uint256) external;
}

contract BillboardMarketTest {
    BillboardVm constant vm = BillboardVm(address(uint160(uint256(keccak256("hevm cheat code")))));
    Market market = new Market(payable(address(this)));
    address constant buyer = address(123);
    bool blocked;

    receive() external payable {
        try market.withdraw() {
            revert();
        }
            catch (bytes memory data) {
            blocked = bytes4(data) == Market.Reentrant.selector;
        }
    }

    function book() internal {
        market.rentBillboard{value: 0.005 ether}(1, 3);
    }

    function testRent() public {
        require(market.isAvailable(1));
        book();
        Market.Rental memory r = market.getBillboard(1);
        require(!market.isAvailable(1) && r.billboardId == 1 && r.advertiser == address(this) && r.creativeId == 3);
        require(
            r.startTime == block.timestamp && r.endTime == block.timestamp + 24 hours && r.paidAmount == 0.005 ether
        );
        require(market.getPrice(2) == 0.008 ether && market.getPrice(3) == 0.01 ether);
    }

    function testBadBoard() public {
        vm.expectRevert(Market.InvalidBillboard.selector);
        market.rentBillboard(0, 1);
        vm.expectRevert(Market.InvalidBillboard.selector);
        market.getBillboard(4);
    }

    function testCreative() public {
        vm.expectRevert(Market.InvalidCreative.selector);
        market.rentBillboard{value: 0.005 ether}(1, 6);
        vm.expectRevert(Market.InvalidCreative.selector);
        market.rentBillboard{value: 0.005 ether}(1, 0);
    }

    function testExactAmount() public {
        vm.expectRevert(Market.WrongPrice.selector);
        market.rentBillboard{value: 0.004 ether}(1, 1);
        vm.expectRevert(Market.WrongPrice.selector);
        market.rentBillboard{value: 0.006 ether}(1, 1);
    }

    function testActive() public {
        book();
        vm.warp(market.getBillboard(1).endTime - 1);
        vm.expectRevert(Market.Occupied.selector);
        book();
    }

    function testExpiryAndNewAdvertiser() public {
        book();
        vm.warp(market.getBillboard(1).endTime);
        require(market.isAvailable(1));
        vm.deal(buyer, 1 ether);
        vm.prank(buyer);
        market.rentBillboard{value: 0.005 ether}(1, 4);
        require(market.getBillboard(1).advertiser == buyer && market.getBillboard(1).creativeId == 4);
    }

    function testUnauthorized() public {
        book();
        vm.expectRevert(Market.Unauthorized.selector);
        vm.prank(buyer);
        market.withdraw();
        require(address(market).balance == 0.005 ether);
    }

    function testWithdrawAndReentry() public {
        uint256 initial = address(this).balance;
        book();
        market.withdraw();
        require(blocked && address(market).balance == 0 && address(this).balance == initial);
    }
}
