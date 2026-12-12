// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title StokPilotPolicy — on-chain guardrails for the StokPilot agent.
/// @notice The plain-language caps a user sets in the StokPilot app are
/// compiled into this policy. The agent executor may only trade inside it.
/// Source only: NOT deployed (no mainnet/testnet deployment in this demo;
/// see README). Intended target: Base Sepolia (chain 8453 testnet 84532).
/// @dev No real funds flow through this contract in the demo. In production
/// the vault below holds only an allowance the user approves and can revoke.
contract StokPilotPolicy {
    address public owner;
    address public agent; // the off-chain agent executor (EOA or relayer)

    uint256 public maxBuyUsdc; // per-buy cap, 6 decimals (USDC)
    uint256 public maxTotalUsdc; // lifetime budget cap, 6 decimals
    uint256 public spentUsdc;
    uint256 public navStaleSeconds; // max age of a NAV reference value
    uint256 public maxNavDeviationBps; // max |price - NAV| / NAV, e.g. 500 = 5%
    uint256 public pauseDropBps; // pause a token down this much in a day, e.g. 1000 = 10%

    mapping(address => uint256) public priceCapUsdc; // token => max price, 6 decimals (0 = no cap)
    mapping(address => bool) public paused; // token => paused by guardrail

    event PolicyUpdated(string field);
    event TokenPaused(address indexed token, string reason);
    event SpendRecorded(address indexed token, uint256 usdcSpent, uint256 newTotal);

    modifier onlyOwner() {
        require(msg.sender == owner, "not owner");
        _;
    }
    modifier onlyAgent() {
        require(msg.sender == agent, "not agent");
        _;
    }

    constructor(
        address _agent,
        uint256 _maxBuyUsdc,
        uint256 _maxTotalUsdc,
        uint256 _navStaleSeconds,
        uint256 _maxNavDeviationBps,
        uint256 _pauseDropBps
    ) {
        owner = msg.sender;
        agent = _agent;
        maxBuyUsdc = _maxBuyUsdc;
        maxTotalUsdc = _maxTotalUsdc;
        navStaleSeconds = _navStaleSeconds;
        maxNavDeviationBps = _maxNavDeviationBps;
        pauseDropBps = _pauseDropBps;
    }

    function setPriceCap(address token, uint256 capUsdc) external onlyOwner {
        priceCapUsdc[token] = capUsdc;
        emit PolicyUpdated("priceCap");
    }

    function setAgent(address _agent) external onlyOwner {
        agent = _agent;
        emit PolicyUpdated("agent");
    }

    function setPaused(address token, bool p, string calldata reason) external onlyOwner {
        paused[token] = p;
        if (p) emit TokenPaused(token, reason);
    }

    /// @notice The agent must call this BEFORE any buy. Returns (ok, reason).
    /// @dev Mirrors agent-core.js evaluateCycle() guardrails 1-5.
    function checkBuy(
        address token,
        uint256 buyUsdc,
        uint256 priceUsdc,
        uint256 navUsdc,
        uint256 navUpdatedAt,
        int256 dayChangeBps
    ) external view returns (bool ok, string memory reason) {
        if (paused[token]) return (false, "token paused");
        if (navUsdc == 0 || navUpdatedAt == 0) return (false, "no NAV reference");
        if (block.timestamp - navUpdatedAt > navStaleSeconds) return (false, "stale NAV");
        uint256 gapBps = priceUsdc > navUsdc
            ? ((priceUsdc - navUsdc) * 10000) / navUsdc
            : ((navUsdc - priceUsdc) * 10000) / navUsdc;
        if (gapBps > maxNavDeviationBps) return (false, "NAV deviation too large");
        if (dayChangeBps <= -int256(pauseDropBps)) return (false, "daily drop pause");
        uint256 cap = priceCapUsdc[token];
        if (cap != 0 && priceUsdc > cap) return (false, "above price cap");
        if (buyUsdc > maxBuyUsdc) return (false, "above per-buy cap");
        if (spentUsdc + buyUsdc > maxTotalUsdc) return (false, "above lifetime cap");
        return (true, "ok");
    }

    /// @notice Called by the agent after a successful buy, so spend is tracked on-chain.
    function recordSpend(address token, uint256 usdcSpent) external onlyAgent {
        spentUsdc += usdcSpent;
        emit SpendRecorded(token, usdcSpent, spentUsdc);
    }
}
