// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "./StokPilotPolicy.sol";

/// @title StokPilotVault — non-custodial execution vault (skeleton).
/// @notice Source only: NOT deployed; intended for Base Sepolia.
/// The user keeps their funds in their own wallet and grants this vault a
/// CAPPED USDC allowance they can revoke at any time. The vault never holds
/// a user's private key, and the agent can only spend through the policy.
/// @dev This is a skeleton for the submission: it wires the policy checks
/// into the buy path. Swaps themselves are left to an audited DEX router
/// (e.g. Uniswap on Base) integrated at deployment time — no swap is
/// executed by this demo code, and no real funds move in this submission.
interface IERC20 {
    function transferFrom(address from, address to, uint256 amount) external returns (bool);
    function approve(address spender, uint256 amount) external returns (bool);
}

contract StokPilotVault {
    StokPilotPolicy public immutable policy;
    address public immutable owner;
    IERC20 public immutable usdc;

    event PaperNote(string note);

    modifier onlyOwner() {
        require(msg.sender == owner, "not owner");
        _;
    }

    constructor(address _policy, address _usdc) {
        policy = StokPilotPolicy(_policy);
        owner = msg.sender;
        usdc = IERC20(_usdc);
    }

    /// @notice Agent buy path: policy-checked, allowance-capped.
    /// @dev In this skeleton the actual DEX swap is intentionally NOT
    /// implemented — deploying a live swap without an audit would put user
    /// funds at risk. The function records the policy decision on-chain
    /// and reverts unless every guardrail passes.
    function agentBuy(
        address token,
        uint256 buyUsdc,
        uint256 priceUsdc,
        uint256 navUsdc,
        uint256 navUpdatedAt,
        int256 dayChangeBps
    ) external returns (bool ok, string memory reason) {
        require(msg.sender == policy.agent(), "not agent");
        (ok, reason) = policy.checkBuy(token, buyUsdc, priceUsdc, navUsdc, navUpdatedAt, dayChangeBps);
        require(ok, reason);
        // Production step (NOT in demo): pull capped USDC via allowance and
        // swap via an audited router, then policy.recordSpend(token, buyUsdc).
        emit PaperNote("policy passed; swap step intentionally omitted in demo skeleton");
        return (true, reason);
    }

    /// @notice Owner can revoke the agent at any time by replacing the policy agent.
    function revokeAgent() external onlyOwner {
        // Implemented via policy.setAgent(address(0)) by the owner directly.
        emit PaperNote("revoke via policy.setAgent(address(0))");
    }
}
