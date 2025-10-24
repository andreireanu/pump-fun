import { e, SWallet } from "xsuite";

export const WEGLD_ID = "WEGLD-123456";
export const TOKEN_ID = "TOKENT-654321";
export const LP_TOKEN_ID = "TOKENLP-987654";

export const POOL_ID = "POOL-123456";
export const TEN_EGLD = BigInt(10 ** 19);
export const ONE_EGLD = BigInt(10 ** 18);
export const HALF_EGLD = BigInt(10 ** 17 / 2);

export const X0_CONSTANT = BigInt(337);
export const Y0_CONSTANT = BigInt(1069600000);
export const DEGEN_TOKEN = "DGN-123456";

export const BURN_ADDRESS =
  "erd1deaddeaddeaddeaddeaddeaddeaddeaddeaddeaddeaddeaddeaqtv0gag";

export const DEPLOYED_CONTRACT_ADDRESS =
  "0000000000000000050011111111000000000000000005000000000000000000";

export const MAX_TIMESTAMP_DIFF = 604800; // 7 days
export const MIN_TIMESTAMP_DIFF = 900; // 7 days

export const ENABLE_SWAPS_TS_DEADLINE = 86400; // 1 day

export let pairMockContract;

export const TICKET_DISPLAY_NAME = "AirdropTicket";
export const TICKET_TICKER = "TICKET";
export const TICKET_NONCE = 1;
export const TOTAL_AIRDROP_TICKETS = 20000;

export const AIDROP_REWARD_TOKEN = "BOBER";

export const deployPairMock = async (deployer: SWallet) => {
  ({ contract: pairMockContract } = await deployer.deployContract({
    code: "file:pair-mock/output/pair-mock.wasm",
    codeMetadata: [],
    gasLimit: 50_000_000,
    codeArgs: [],
  }));

  await pairMockContract.setAccount({
    ...(await pairMockContract.getAccountWithKvs()),
    kvs: [
      e.kvs.Esdts([
        { id: WEGLD_ID, amount: 0, roles: ["ESDTRoleLocalMint"] },
        { id: LP_TOKEN_ID, amount: 0, roles: ["ESDTRoleLocalMint"] },
        { id: TOKEN_ID, amount: 100_000 },
      ]),
    ],
  });
};

export const deployFairLaunch = async (deployer) => {
  return await deployer.deployContract({
    code: "file:fair-launch/output/fair-launch.wasm",
    codeMetadata: [],
    gasLimit: 50_000_000,
    codeArgs: [
      e.Str("TokenTest2"), // token display name
      e.Str("TOKENT2"),
      e.U(1_000_000),
      e.U32(18),
      e.Str("TokenLp2"), // lp token display name
      e.Str("TOKENLP2"),
      e.U(50), // ticket price
      e.U(10_000), // tokens per ticket
      e.U(50), // max tickets per user
      e.U64(1), // start ts
      e.U64(10), // end ts
      e.U64(6_000), // launchpad percentage
      e.U64(4_000), // liquidity percentage
      e.U64(50), // protocol fee percentage
      e.Str(WEGLD_ID),
      pairMockContract, // router address
      pairMockContract, // simple lock address
      pairMockContract, // wrap address
      deployer, // creator
    ],
  });
};

export const baseFairLaunchKvs = (deployer: SWallet) => {
  return [
    e.kvs.Mapper("token_display_name").Value(e.Str("TokenTest2")),
    e.kvs.Mapper("token_ticker").Value(e.Str("TOKENT2")),
    e.kvs.Mapper("token_supply").Value(e.U(1_000_000)),
    e.kvs.Mapper("token_decimals").Value(e.U32(18)),
    e.kvs.Mapper("lp_token_display_name").Value(e.Str("TokenLp2")),
    e.kvs.Mapper("lp_token_ticker").Value(e.Str("TOKENLP2")),

    e.kvs.Mapper("sale_start_ts").Value(e.U64(1)),
    e.kvs.Mapper("sale_deadline_ts").Value(e.U64(10)),

    e.kvs.Mapper("tickets_for_sale").Value(e.U(60)),
    e.kvs.Mapper("ticket_price").Value(e.U(50)),
    e.kvs.Mapper("tokens_per_ticket").Value(e.U(10_000)),
    e.kvs.Mapper("max_tickets_per_user").Value(e.U(50)),
    e.kvs.Mapper("launchpad_percentage").Value(e.U(6_000)),
    e.kvs.Mapper("liquidity_percentage").Value(e.U(4_000)),
    e.kvs.Mapper("protocol_fee_percentage").Value(e.U(50)), // 0.5%

    e.kvs.Mapper("wegld_token_id").Value(e.Str(WEGLD_ID)),
    e.kvs.Mapper("xexchange_router_address").Value(pairMockContract),
    e.kvs.Mapper("xexchange_simple_lock_address").Value(pairMockContract),
    e.kvs.Mapper("wrap_contract_address").Value(pairMockContract),
    e.kvs.Mapper("creator").Value(deployer),
  ];
};

export const deployAirdrop = async (deployer) => {
  return await deployer.deployContract({
    code: "file:airdrop/output/airdrop.wasm",
    codeMetadata: [],
    gasLimit: 50_000_000,
    codeArgs: [],
  });
};

export const baseAirdropKvs = (deployer: SWallet) => {
  return [e.kvs.Mapper("ticket_collection").Value(e.Str(TICKET_TICKER))];
};

export function calculatePercentage(value: bigint): {
  value: bigint;
  fee: bigint;
} {
  const total = BigInt(100); // Total percentage
  const valuePercentage = BigInt(99); // 99%
  const feePercentage = total - valuePercentage; // 1%

  const calculatedValue = (value * valuePercentage) / total;
  const calculatedFee = (value * feePercentage) / total;

  return { value: calculatedValue, fee: calculatedFee };
}
