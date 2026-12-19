// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

contract VehicleGarage {
    error InvalidVehicle();
    error AlreadyOwned();
    error WrongPrice();
    error Unauthorized();
    error WithdrawalFailed();
    error Reentry();

    address payable public immutable recipient;
    mapping(address => mapping(uint256 => bool)) private purchased;
    bool private withdrawing;

    event VehiclePurchased(address indexed buyer, uint256 indexed vehicleId, uint256 price);
    event Withdrawn(uint256 amount);

    constructor(address payable beneficiary) {
        if (beneficiary == address(0)) revert Unauthorized();
        recipient = beneficiary;
    }

    function vehiclePrice(uint256 vehicleId) public pure returns (uint256) {
        if (vehicleId == 0) return 0;
        if (vehicleId == 1) return 0.01 ether;
        revert InvalidVehicle();
    }

    function ownsVehicle(address owner, uint256 vehicleId) external view returns (bool) {
        return vehiclePrice(vehicleId) == 0 || purchased[owner][vehicleId];
    }

    function buyVehicle(uint256 vehicleId) external payable {
        if (withdrawing) revert Reentry();
        uint256 price = vehiclePrice(vehicleId);
        if (price == 0 || purchased[msg.sender][vehicleId]) revert AlreadyOwned();
        if (msg.value != price) revert WrongPrice();
        purchased[msg.sender][vehicleId] = true;
        emit VehiclePurchased(msg.sender, vehicleId, price);
    }

    function withdraw() external {
        if (msg.sender != recipient) revert Unauthorized();
        if (withdrawing) revert Reentry();
        withdrawing = true;
        uint256 amount = address(this).balance;
        (bool ok,) = recipient.call{value: amount}("");
        if (!ok) revert WithdrawalFailed();
        withdrawing = false;
        emit Withdrawn(amount);
    }
}
