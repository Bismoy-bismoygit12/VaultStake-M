// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC4626} from "@openzeppelin/contracts/token/ERC20/extensions/ERC4626.sol";
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";

/// @title Mosswire savings vault
/// @notice Standard ERC-4626 vault. Depositors earn a yearly rate set by the owner.
/// Interest is paid out of a reserve the owner funds by sending the asset to this contract,
/// so the vault can never promise more than it holds: when the reserve runs dry, growth stops
/// and every depositor can still withdraw their principal plus whatever was earned until then.
contract MossVault is ERC4626, Ownable {
    using SafeERC20 for IERC20;

    uint256 public constant MAX_RATE_BPS = 5_000; // 50% a year
    uint256 private constant YEAR = 365 days;

    /// Yearly rate in basis points (425 = 4.25%).
    uint256 public rateBps;
    /// Assets owed to depositors at `lastAccrual`.
    uint256 public accounted;
    uint256 public lastAccrual;
    /// Owner can stop new deposits. Withdrawals are always open.
    bool public depositsOpen = true;

    event RateChanged(uint256 rateBps);
    event DepositsOpen(bool open);
    event ReserveWithdrawn(address to, uint256 assets);

    error RateTooHigh();
    error MoreThanReserve();

    constructor(IERC20 asset_, string memory name_, string memory symbol_, uint256 rateBps_, address owner_)
        ERC4626(asset_) ERC20(name_, symbol_) Ownable(owner_)
    {
        if (rateBps_ > MAX_RATE_BPS) revert RateTooHigh();
        rateBps = rateBps_;
        lastAccrual = block.timestamp;
    }

    /// Depositors' assets including interest so far, capped at what the vault actually holds.
    function totalAssets() public view override returns (uint256) {
        uint256 grown = accounted + Math.mulDiv(accounted, rateBps * (block.timestamp - lastAccrual), 10_000 * YEAR);
        return Math.min(grown, IERC20(asset()).balanceOf(address(this)));
    }

    /// Assets sitting in the vault beyond what depositors are owed: the interest reserve.
    function reserve() public view returns (uint256) {
        return IERC20(asset()).balanceOf(address(this)) - totalAssets();
    }

    function maxDeposit(address a) public view override returns (uint256) {
        return depositsOpen ? super.maxDeposit(a) : 0;
    }

    function maxMint(address a) public view override returns (uint256) {
        return depositsOpen ? super.maxMint(a) : 0;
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

    /// Owner takes back unused reserve. Never touches depositors' assets.
    function withdrawReserve(address to, uint256 assets) external onlyOwner {
        uint256 owed = totalAssets();
        if (assets > IERC20(asset()).balanceOf(address(this)) - owed) revert MoreThanReserve();
        _checkpoint(owed);
        IERC20(asset()).safeTransfer(to, assets);
        emit ReserveWithdrawn(to, assets);
    }

    function _deposit(address caller, address receiver, uint256 assets, uint256 shares) internal override {
        uint256 owed = totalAssets();
        super._deposit(caller, receiver, assets, shares);
        _checkpoint(owed + assets);
    }

    function _withdraw(address caller, address receiver, address owner_, uint256 assets, uint256 shares) internal override {
        uint256 owed = totalAssets();
        super._withdraw(caller, receiver, owner_, assets, shares);
        // With no shares left nothing is owed; rounding dust moves to the reserve
        // instead of skewing the next depositor's share price.
        _checkpoint(totalSupply() == 0 ? 0 : owed - assets);
    }

    function _checkpoint(uint256 owed) private {
        accounted = owed;
        lastAccrual = block.timestamp;
    }
}
