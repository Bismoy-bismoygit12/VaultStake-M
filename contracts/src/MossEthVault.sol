// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";

/// @title Mosswire savings vault for the network's own coin (ETH on Sepolia)
/// @notice Same rules as MossVault, but you supply and withdraw the native coin directly, no wrapping.
/// Interest comes from a reserve the owner funds by sending coin to this contract. When it runs out,
/// growth stops and everyone can still withdraw what they put in plus what they earned.
/// The view and withdraw functions keep ERC-4626 names and signatures so the site treats both vaults alike.
contract MossEthVault is ERC20, Ownable, ReentrancyGuard {
    uint256 public constant MAX_RATE_BPS = 5_000;
    uint256 private constant YEAR = 365 days;

    uint256 public rateBps;
    uint256 public accounted;
    uint256 public lastAccrual;
    bool public depositsOpen = true;

    event Deposit(address indexed sender, address indexed owner, uint256 assets, uint256 shares);
    event Withdraw(address indexed sender, address indexed receiver, address indexed owner, uint256 assets, uint256 shares);
    event RateChanged(uint256 rateBps);
    event DepositsOpen(bool open);

    error RateTooHigh();
    error MoreThanReserve();
    error Closed();
    error ZeroAmount();
    error MoreThanBalance();
    error SendFailed();

    constructor(string memory name_, string memory symbol_, uint256 rateBps_, address owner_) ERC20(name_, symbol_) Ownable(owner_) {
        if (rateBps_ > MAX_RATE_BPS) revert RateTooHigh();
        rateBps = rateBps_;
        lastAccrual = block.timestamp;
    }

    /// Owner tops up the interest reserve by sending coin here.
    receive() external payable {}

    function asset() external pure returns (address) { return address(0); }

    function totalAssets() public view returns (uint256) { return _owed(0); }

    function reserve() external view returns (uint256) { return address(this).balance - totalAssets(); }

    function convertToAssets(uint256 shares) public view returns (uint256) {
        return Math.mulDiv(shares, totalAssets() + 1, totalSupply() + 1);
    }

    function convertToShares(uint256 assets) public view returns (uint256) {
        return Math.mulDiv(assets, totalSupply() + 1, totalAssets() + 1);
    }

    function maxWithdraw(address owner_) external view returns (uint256) { return convertToAssets(balanceOf(owner_)); }

    function maxDeposit(address) external view returns (uint256) { return depositsOpen ? type(uint256).max : 0; }

    function deposit(address receiver) external payable nonReentrant returns (uint256 shares) {
        if (msg.value == 0) revert ZeroAmount();
        if (!depositsOpen) revert Closed();
        uint256 owed = _owed(msg.value); // value already sits in the balance: leave it out of the cap
        shares = Math.mulDiv(msg.value, totalSupply() + 1, owed + 1);
        _mint(receiver, shares);
        _checkpoint(owed + msg.value);
        emit Deposit(msg.sender, receiver, msg.value, shares);
    }

    function withdraw(uint256 assets, address receiver, address owner_) external nonReentrant returns (uint256 shares) {
        uint256 owed = _owed(0);
        shares = Math.mulDiv(assets, totalSupply() + 1, owed + 1, Math.Rounding.Ceil);
        _exit(assets, shares, owed, receiver, owner_);
    }

    function redeem(uint256 shares, address receiver, address owner_) external nonReentrant returns (uint256 assets) {
        uint256 owed = _owed(0);
        assets = Math.mulDiv(shares, owed + 1, totalSupply() + 1);
        _exit(assets, shares, owed, receiver, owner_);
    }

    function setRate(uint256 rateBps_) external onlyOwner {
        if (rateBps_ > MAX_RATE_BPS) revert RateTooHigh();
        _checkpoint(totalAssets());
        rateBps = rateBps_;
        emit RateChanged(rateBps_);
    }

    function setDepositsOpen(bool open) external onlyOwner {
        depositsOpen = open;
        emit DepositsOpen(open);
    }

    function withdrawReserve(address to, uint256 assets) external onlyOwner nonReentrant {
        uint256 owed = totalAssets();
        if (assets > address(this).balance - owed) revert MoreThanReserve();
        _checkpoint(owed);
        _send(to, assets);
    }

    function _exit(uint256 assets, uint256 shares, uint256 owed, address receiver, address owner_) private {
        if (assets == 0 || shares == 0) revert ZeroAmount();
        if (shares > balanceOf(owner_) || assets > owed) revert MoreThanBalance();
        if (msg.sender != owner_) _spendAllowance(owner_, msg.sender, shares);
        _burn(owner_, shares);
        _checkpoint(totalSupply() == 0 ? 0 : owed - assets);
        _send(receiver, assets);
        emit Withdraw(msg.sender, receiver, owner_, assets, shares);
    }

    function _owed(uint256 incoming) private view returns (uint256) {
        uint256 grown = accounted + Math.mulDiv(accounted, rateBps * (block.timestamp - lastAccrual), 10_000 * YEAR);
        return Math.min(grown, address(this).balance - incoming);
    }

    function _checkpoint(uint256 owed) private {
        accounted = owed;
        lastAccrual = block.timestamp;
    }

    function _send(address to, uint256 amount) private {
        (bool ok,) = to.call{value: amount}("");
        if (!ok) revert SendFailed();
    }
}
