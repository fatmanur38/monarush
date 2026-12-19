// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

contract BillboardMarket {
    struct Rental {
        uint256 billboardId;
        address advertiser;
        uint256 creativeId;
        uint256 startTime;
        uint256 endTime;
        uint256 paidAmount;
    }

    error InvalidBillboard();
    error InvalidCreative();
    error WrongPrice();
    error Occupied();
    error Unauthorized();
    error WithdrawalFailed();
    error Reentrant();

    event BillboardRented(
        uint256 indexed billboardId, address indexed advertiser, uint256 creativeId, uint256 endTime, uint256 paidAmount
    );
    event Withdrawn(address indexed recipient, uint256 amount);
    uint256 public constant DURATION = 1 days;
    // Constructor-only storage keeps runtime code identical for all recipients.
    address payable public recipient;
    mapping(uint256 => Rental) private rentals;
    bool private withdrawing;

    constructor(address payable recipient_) {
        if (recipient_ == address(0)) revert Unauthorized();
        recipient = recipient_;
    }

    function getPrice(uint256 billboardId) public pure returns (uint256) {
        if (billboardId == 1) return 0.005 ether;
        if (billboardId == 2) return 0.008 ether;
        if (billboardId == 3) return 0.01 ether;
        revert InvalidBillboard();
    }

    function getBillboard(uint256 billboardId) public view returns (Rental memory rental) {
        getPrice(billboardId);
        rental = rentals[billboardId];
        rental.billboardId = billboardId;
    }

    function isAvailable(uint256 billboardId) public view returns (bool) {
        return block.timestamp >= getBillboard(billboardId).endTime;
    }

    function rentBillboard(uint256 billboardId, uint256 creativeId) external payable {
        if (withdrawing) revert Reentrant();
        if (msg.value != getPrice(billboardId)) revert WrongPrice();
        if (creativeId == 0 || creativeId > 5) revert InvalidCreative();
        if (!isAvailable(billboardId)) revert Occupied();
        uint256 end = block.timestamp + DURATION;
        rentals[billboardId] = Rental(billboardId, msg.sender, creativeId, block.timestamp, end, msg.value);
        emit BillboardRented(billboardId, msg.sender, creativeId, end, msg.value);
    }

    function withdraw() external {
        if (msg.sender != recipient) revert Unauthorized();
        if (withdrawing) revert Reentrant();
        uint256 amount = address(this).balance;
        if (amount == 0) revert WithdrawalFailed();
        withdrawing = true;
        (bool sent,) = recipient.call{value: amount}("");
        if (!sent) revert WithdrawalFailed();
        withdrawing = false;
        emit Withdrawn(recipient, amount);
    }
}
