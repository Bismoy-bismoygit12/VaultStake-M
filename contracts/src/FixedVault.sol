// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";

/// @title Mosswire fixed-yield vault
/// @notice The rate is locked the moment you supply and paid in full at the maturity date.
/// Every promise is backed: a deposit is only accepted when the owner's reserve already holds
/// the interest it will earn, and that interest is set aside for it. Leaving before maturity
/// returns the principal only; the unearned interest goes back to the reserve.
contract FixedVault is Ownable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    struct Position {
        uint128 principal;
        uint128 interest;   // paid on top of principal at maturity
        uint64 start;
        bool closed;
    }

    uint256 public constant MAX_RATE_BPS = 5_000;
    uint256 private constant YEAR = 365 days;

    IERC20 public immutable asset;
    uint256 public immutable maturity;
    string public name;
    /// Rate for new deposits, yearly, in basis points. Existing positions keep the rate they locked.
    uint256 public rateBps;
    bool public depositsOpen = true;
    /// Principal plus promised interest of every open position.
    uint256 public committed;
    mapping(address => Position[]) private _positions;

    event Supplied(address indexed user, uint256 indexed id, uint256 principal, uint256 interest);
    event Withdrawn(address indexed user, uint256 indexed id, uint256 paid, bool early);
    event RateChanged(uint256 rateBps);
    event DepositsOpen(bool open);

    error RateTooHigh();
    error Matured();
    error Closed();
    error ZeroAmount();
    error ReserveTooLow(uint256 needed, uint256 available);
    error NoPosition();
    error MoreThanReserve();

    constructor(IERC20 asset_, string memory name_, uint256 rateBps_, uint256 maturity_, address owner_) Ownable(owner_) {
        if (rateBps_ > MAX_RATE_BPS) revert RateTooHigh();
        if (maturity_ <= block.timestamp) revert Matured();
        asset = asset_;
        name = name_;
        rateBps = rateBps_;
        maturity = maturity_;
    }

    /// Interest a deposit of `amount` made now would earn by maturity.
    function quote(uint256 amount) public view returns (uint256) {
        if (block.timestamp >= maturity) return 0;
        return Math.mulDiv(amount, rateBps * (maturity - block.timestamp), 10_000 * YEAR);
    }

    /// Reserve not yet promised to anyone: what new deposits' interest can come from.
    function freeReserve() public view returns (uint256) {
        return asset.balanceOf(address(this)) - committed;
    }

    function deposit(uint256 amount) external nonReentrant returns (uint256 id) {
        if (amount == 0) revert ZeroAmount();
        if (block.timestamp >= maturity) revert Matured();
        if (!depositsOpen) revert Closed();
        uint256 interest = quote(amount);
        uint256 free = freeReserve();
        if (interest > free) revert ReserveTooLow(interest, free);
        asset.safeTransferFrom(msg.sender, address(this), amount);
        committed += amount + interest;
        id = _positions[msg.sender].length;
        _positions[msg.sender].push(Position(uint128(amount), uint128(interest), uint64(block.timestamp), false));
        emit Supplied(msg.sender, id, amount, interest);
    }

    /// At or after maturity pays principal plus the locked interest. Before it, pays principal only.
    function withdraw(uint256 id) external nonReentrant returns (uint256 paid) {
        if (id >= _positions[msg.sender].length) revert NoPosition();
        Position storage p = _positions[msg.sender][id];
        if (p.closed) revert NoPosition();
        p.closed = true;
        bool early = block.timestamp < maturity;
        committed -= uint256(p.principal) + p.interest;
        paid = early ? p.principal : uint256(p.principal) + p.interest;
        asset.safeTransfer(msg.sender, paid);
        emit Withdrawn(msg.sender, id, paid, early);
    }

    function positionsOf(address user) external view returns (Position[] memory) {
        return _positions[user];
    }

    function setRate(uint256 rateBps_) external onlyOwner {
        if (rateBps_ > MAX_RATE_BPS) revert RateTooHigh();
        rateBps = rateBps_;
        emit RateChanged(rateBps_);
    }

    function setDepositsOpen(bool open) external onlyOwner {
        depositsOpen = open;
        emit DepositsOpen(open);
    }

    /// Owner takes back reserve nobody has been promised.
    function withdrawReserve(address to, uint256 amount) external onlyOwner {
        if (amount > freeReserve()) revert MoreThanReserve();
        asset.safeTransfer(to, amount);
    }
}
