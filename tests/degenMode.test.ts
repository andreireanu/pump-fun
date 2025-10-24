import { test, beforeEach, afterEach } from "vitest";
import { assertAccount, SWorld, SWallet, SContract, e } from "xsuite";
import {
  deployFairLaunch,
  deployPairMock,
  pairMockContract,
  WEGLD_ID,
  X0_CONSTANT,
  Y0_CONSTANT,
  calculatePercentage,
} from "./helpers";

let world: SWorld;
let deployer: SWallet;
let firstUser: SWallet;
let otherUser: SWallet;
let deployerAddress: string;
let degenModeAddress: string;

let contract: SContract;
let degenDummyContract: SContract;
let degenModeContract: SContract;

beforeEach(async () => {
  world = await SWorld.start();
  deployer = await world.createWallet();
  firstUser = await world.createWallet({
    balance: 1_010_250_000_000_000_000_000n,
  });
  otherUser = await world.createWallet({
    balance: 1_000_000_000_000_000_000_000n,
  });

  const deployerAccount = await deployer.getAccount();
  deployerAddress = deployerAccount.address;

  await deployPairMock(deployer);

  ({ contract } = await deployer.deployContract({
    code: "file:factory/output/factory.wasm",
    codeMetadata: [],
    gasLimit: 50_000_000,
    codeArgs: [
      pairMockContract,
      pairMockContract,
      pairMockContract,
      e.Str(WEGLD_ID),
      e.U(1_000),
    ],
  }));

  const dummyArgs = [
    e.U(X0_CONSTANT),
    e.U(Y0_CONSTANT),
    e.Str("TOKEN1"), // Token name
    e.Str("TKN1"), // Token ticker
    e.Str("LPTOKEN1"), // LP Token name
    e.Str("LPTKN1"), // LP Token ticker
    e.Addr(deployerAddress), // owner
    e.U(1000), //  1%
    e.U(800_000_000), //  800 mil tokens
    e.Str(WEGLD_ID),
    pairMockContract, // router address
    pairMockContract, // simple lock address
    pairMockContract, // wrap address
  ];

  ({ contract: degenDummyContract } = await deployer.deployContract({
    code: "file:degen-mode/output/degen-mode.wasm",
    codeMetadata: [],
    gasLimit: 50_000_000,
    codeArgs: dummyArgs,
  }));
});

afterEach(async () => {
  await world.terminate();
});

test("Issue token by non owner", async () => {
  const degenDummyContractAccount = await degenDummyContract.getAccount();

  await deployer.callContract({
    callee: contract,
    funcName: "setSourceContract",
    gasLimit: 5_000_000,
    funcArgs: [e.U(2), e.Addr(degenDummyContractAccount.address)],
  });

  await deployer.callContract({
    callee: contract,
    funcName: "setDeployFee",
    gasLimit: 5_000_000,
    funcArgs: [e.U(2), e.U(150_000_000_000_000_000n)],
  });

  await deployer.callContract({
    callee: contract,
    funcName: "setPercentageFee",
    gasLimit: 5_000_000,
    funcArgs: [e.U(2), e.U(0)],
  });

  await deployer.callContract({
    callee: contract,
    funcName: "setDegenCreationEnabled",
    gasLimit: 5_000_000,
    funcArgs: [e.Bool(true)],
  });

  const funcArgs = [
    e.Str("TOKEN1"), // Token name
    e.Str("TKN1"), // Token ticker
    e.Str("LPTOKEN1"), // LP Token name
    e.Str("LPTKN1"), // LP Token ticker
    e.Str("ID-abcdefgh"), // ID
  ];

  await firstUser.callContract({
    callee: contract,
    funcName: "deploy",
    gasLimit: 20_000_000,
    value: 250_000_000_000_000_000n,
    funcArgs,
  });

  const degenModeAddressResult = await deployer.query({
    callee: contract,
    funcName: "getPlatformIdToSale",
    funcArgs: [e.Str("ID-abcdefgh")],
  });

  degenModeAddress = degenModeAddressResult.returnData[0];

  degenModeContract = new SContract({
    address: degenModeAddress,
    proxy: deployer.proxy,
  });

  await otherUser
    .callContract({
      callee: degenModeAddress,
      funcName: "issueToken",
      gasLimit: 20_000_000,
      value: 250_000_000_000_000_000n,
      funcArgs: [e.U(3164497000000000000000000n)],
    })
    .assertFail({ code: 4, message: "Only owner can issue token" });
});

test("Issue token with invalid buy on issue", async () => {
  const degenDummyContractAccount = await degenDummyContract.getAccount();

  await deployer.callContract({
    callee: contract,
    funcName: "setSourceContract",
    gasLimit: 5_000_000,
    funcArgs: [e.U(2), e.Addr(degenDummyContractAccount.address)],
  });

  await deployer.callContract({
    callee: contract,
    funcName: "setDeployFee",
    gasLimit: 5_000_000,
    funcArgs: [e.U(2), e.U(150_000_000_000_000_000n)],
  });

  await deployer.callContract({
    callee: contract,
    funcName: "setPercentageFee",
    gasLimit: 5_000_000,
    funcArgs: [e.U(2), e.U(0)],
  });

  await deployer.callContract({
    callee: contract,
    funcName: "setDegenCreationEnabled",
    gasLimit: 5_000_000,
    funcArgs: [e.Bool(true)],
  });

  const funcArgs = [
    e.Str("TOKEN1"), // Token name
    e.Str("TKN1"), // Token ticker
    e.Str("LPTOKEN1"), // LP Token name
    e.Str("LPTKN1"), // LP Token ticker
    e.Str("ID-abcdefgh"), // ID
  ];

  await firstUser.callContract({
    callee: contract,
    funcName: "deploy",
    gasLimit: 20_000_000,
    value: 250_000_000_000_000_000n,
    funcArgs,
  });

  const degenModeAddressResult = await deployer.query({
    callee: contract,
    funcName: "getPlatformIdToSale",
    funcArgs: [e.Str("ID-abcdefgh")],
  });

  degenModeAddress = degenModeAddressResult.returnData[0];

  degenModeContract = new SContract({
    address: degenModeAddress,
    proxy: deployer.proxy,
  });

  await firstUser
    .callContract({
      callee: degenModeAddress,
      funcName: "issueToken",
      gasLimit: 20_000_000,
      value: 1_000_000_000_000_000_000n,
      funcArgs: [e.U(3164498000000000000000000n)],
    })
    .assertFail({ code: 4, message: "Invalid buy on issue" });
});

test("Curve test first buy exceed slippage", async () => {
  const baseKvs = [
    e.kvs.Mapper("x0_constant").Value(e.U(X0_CONSTANT * BigInt(10 ** 18))),
    e.kvs.Mapper("y0_constant").Value(e.U(Y0_CONSTANT * BigInt(10 ** 18))),
    e.kvs
      .Mapper("k_constant")
      .Value(
        e.U(X0_CONSTANT * Y0_CONSTANT * BigInt(10 ** 18) * BigInt(10 ** 18)),
      ),
    e.kvs.Mapper("token_name").Value(e.Str("TOKEN1")),
    e.kvs.Mapper("token_ticker").Value(e.Str("TKN1")),
    e.kvs.Mapper("lp_token_display_name").Value(e.Str("LPTOKEN1")),
    e.kvs.Mapper("lp_token_ticker").Value(e.Str("LPTKN1")),
    e.kvs.Mapper("owner").Value(firstUser),
    e.kvs.Mapper("first_buy_max_percentage").Value(e.U(3000)),
    e.kvs.Mapper("fees_percentage").Value(e.U(0)),
    e.kvs
      .Mapper("dex_threshold")
      .Value(e.U(BigInt(800_000_000) * BigInt(10 ** 18))),
    e.kvs.Mapper("dex_threshold_reached").Value(e.Bool(false)),
    e.kvs.Mapper("wegld_token_id").Value(e.Str(WEGLD_ID)),
    e.kvs.Mapper("wrap_contract_address").Value(pairMockContract),
    e.kvs.Mapper("xexchange_router_address").Value(pairMockContract),
    e.kvs.Mapper("xexchange_simple_lock_address").Value(pairMockContract),
  ];

  const degenDummyContractAccount = await degenDummyContract.getAccount();

  await deployer.callContract({
    callee: contract,
    funcName: "setSourceContract",
    gasLimit: 5_000_000,
    funcArgs: [e.U(2), e.Addr(degenDummyContractAccount.address)],
  });

  await deployer.callContract({
    callee: contract,
    funcName: "setDeployFee",
    gasLimit: 5_000_000,
    funcArgs: [e.U(2), e.U(150_000_000_000_000_000n)],
  });

  await deployer.callContract({
    callee: contract,
    funcName: "setPercentageFee",
    gasLimit: 5_000_000,
    funcArgs: [e.U(2), e.U(0)],
  });

  await deployer.callContract({
    callee: contract,
    funcName: "setDegenCreationEnabled",
    gasLimit: 5_000_000,
    funcArgs: [e.Bool(true)],
  });

  const funcArgs = [
    e.Str("TOKEN1"), // Token name
    e.Str("TKN1"), // Token ticker
    e.Str("LPTOKEN1"), // LP Token name
    e.Str("LPTKN1"), // LP Token ticker
    e.Str("ID-abcdefgh"), // ID
  ];

  await firstUser.callContract({
    callee: contract,
    funcName: "deploy",
    gasLimit: 20_000_000,
    value: 250_000_000_000_000_000n,
    funcArgs,
  });

  const degenModeAddressResult = await deployer.query({
    callee: contract,
    funcName: "getPlatformIdToSale",
    funcArgs: [e.Str("ID-abcdefgh")],
  });

  degenModeAddress = degenModeAddressResult.returnData[0];

  degenModeContract = new SContract({
    address: degenModeAddress,
    proxy: deployer.proxy,
  });

  assertAccount(await degenModeContract.getAccountWithKvs(), {
    kvs: [...baseKvs],
  });

  await degenModeContract.setAccount({
    ...(await degenModeContract.getAccountWithKvs()),
    kvs: [
      ...baseKvs,
      e.kvs.Esdts([
        { id: "TOKEN1-123456", amount: 1_000_000_000_000_000_000_000_000_000n },
      ]),
      e.kvs.Mapper("token_id").Value(e.Str("TOKEN1-123456")),
    ],
  });

  await firstUser
    .callContract({
      callee: degenModeAddress,
      funcName: "buyToken",
      gasLimit: 20_000_000,
      value: 1_000_000_000_000_000_000n,
      funcArgs: [e.U(3164498000000000000000000n)],
    })
    .assertFail({ code: 4, message: "Slippage exceeded" });
});

/// Check curveNoFee.png
test("Curve test with no fee", async () => {
  const baseKvs = [
    e.kvs.Mapper("x0_constant").Value(e.U(X0_CONSTANT * BigInt(10 ** 18))),
    e.kvs.Mapper("y0_constant").Value(e.U(Y0_CONSTANT * BigInt(10 ** 18))),
    e.kvs
      .Mapper("k_constant")
      .Value(
        e.U(X0_CONSTANT * Y0_CONSTANT * BigInt(10 ** 18) * BigInt(10 ** 18)),
      ),
    e.kvs.Mapper("token_name").Value(e.Str("TOKEN1")),
    e.kvs.Mapper("token_ticker").Value(e.Str("TKN1")),
    e.kvs.Mapper("lp_token_display_name").Value(e.Str("LPTOKEN1")),
    e.kvs.Mapper("lp_token_ticker").Value(e.Str("LPTKN1")),
    e.kvs.Mapper("owner").Value(firstUser),
    e.kvs.Mapper("first_buy_max_percentage").Value(e.U(3000)),
    e.kvs.Mapper("fees_percentage").Value(e.U(0)),
    e.kvs
      .Mapper("dex_threshold")
      .Value(e.U(BigInt(800_000_000) * BigInt(10 ** 18))),
    e.kvs.Mapper("dex_threshold_reached").Value(e.Bool(false)),
    e.kvs.Mapper("wegld_token_id").Value(e.Str(WEGLD_ID)),
    e.kvs.Mapper("wrap_contract_address").Value(pairMockContract),
    e.kvs.Mapper("xexchange_router_address").Value(pairMockContract),
    e.kvs.Mapper("xexchange_simple_lock_address").Value(pairMockContract),
  ];

  const degenDummyContractAccount = await degenDummyContract.getAccount();

  await deployer.callContract({
    callee: contract,
    funcName: "setSourceContract",
    gasLimit: 5_000_000,
    funcArgs: [e.U(2), e.Addr(degenDummyContractAccount.address)],
  });

  await deployer.callContract({
    callee: contract,
    funcName: "setDeployFee",
    gasLimit: 5_000_000,
    funcArgs: [e.U(2), e.U(150_000_000_000_000_000n)],
  });

  await deployer.callContract({
    callee: contract,
    funcName: "setPercentageFee",
    gasLimit: 5_000_000,
    funcArgs: [e.U(2), e.U(0)],
  });

  await deployer.callContract({
    callee: contract,
    funcName: "setDegenCreationEnabled",
    gasLimit: 5_000_000,
    funcArgs: [e.Bool(true)],
  });

  const funcArgs = [
    e.Str("TOKEN1"), // Token name
    e.Str("TKN1"), // Token ticker
    e.Str("LPTOKEN1"), // LP Token name
    e.Str("LPTKN1"), // LP Token ticker
    e.Str("ID-abcdefgh"), // ID
  ];

  await firstUser.callContract({
    callee: contract,
    funcName: "deploy",
    gasLimit: 20_000_000,
    value: 250_000_000_000_000_000n,
    funcArgs,
  });

  const degenModeAddressResult = await deployer.query({
    callee: contract,
    funcName: "getPlatformIdToSale",
    funcArgs: [e.Str("ID-abcdefgh")],
  });

  degenModeAddress = degenModeAddressResult.returnData[0];

  degenModeContract = new SContract({
    address: degenModeAddress,
    proxy: deployer.proxy,
  });

  assertAccount(await degenModeContract.getAccountWithKvs(), {
    kvs: [...baseKvs],
  });

  await degenModeContract.setAccount({
    ...(await degenModeContract.getAccountWithKvs()),
    kvs: [
      ...baseKvs,
      e.kvs.Esdts([
        { id: "TOKEN1-123456", amount: 1_000_000_000_000_000_000_000_000_000n },
      ]),
      e.kvs.Mapper("token_id").Value(e.Str("TOKEN1-123456")),
    ],
  });

  let sold_amount = 0n;
  let egld_amount = 0n;

  // First buy 1 EGLD -> 3,164,497 Tokens
  //
  await firstUser.callContract({
    callee: degenModeAddress,
    funcName: "buyToken",
    gasLimit: 20_000_000,
    value: 1_000_000_000_000_000_000n,
    funcArgs: [e.U(3164497041420118343195267n)],
  });

  sold_amount += 3164497041420118343195267n;
  egld_amount += 1_000_000_000_000_000_000n;

  assertAccount(await firstUser.getAccountWithKvs(), {
    balance: 1_009_000_000_000_000_000_000n,
    kvs: [e.kvs.Esdts([{ id: "TOKEN1-123456", amount: sold_amount }])],
  });

  assertAccount(await degenModeContract.getAccountWithKvs(), {
    kvs: [
      ...baseKvs,
      e.kvs.Esdts([
        {
          id: "TOKEN1-123456",
          amount: 1_000_000_000_000_000_000_000_000_000n - sold_amount,
        },
      ]),
      e.kvs.Mapper("token_id").Value(e.Str("TOKEN1-123456")),
      e.kvs.Mapper("sold_amount").Value(e.U(sold_amount)),
      e.kvs.Mapper("egld_amount").Value(e.U(egld_amount)),
    ],
  });

  // Second buy 249 EGLD -> Tokens 452,372,129 Tokens
  //
  await firstUser.callContract({
    callee: degenModeAddress,
    funcName: "buyToken",
    gasLimit: 20_000_000,
    value: 249_000_000_000_000_000_000n,
    funcArgs: [e.U(1n)],
  });

  sold_amount += 452372129875104583530739998n;
  egld_amount += 249_000_000_000_000_000_000n;

  assertAccount(await firstUser.getAccountWithKvs(), {
    balance: 760_000_000_000_000_000_000n,
    kvs: [e.kvs.Esdts([{ id: "TOKEN1-123456", amount: sold_amount }])],
  });

  assertAccount(await degenModeContract.getAccountWithKvs(), {
    kvs: [
      ...baseKvs,
      e.kvs.Esdts([
        {
          id: "TOKEN1-123456",
          amount: 1_000_000_000_000_000_000_000_000_000n - sold_amount,
        },
      ]),
      e.kvs.Mapper("token_id").Value(e.Str("TOKEN1-123456")),
      e.kvs.Mapper("sold_amount").Value(e.U(sold_amount)),
      e.kvs.Mapper("egld_amount").Value(e.U(egld_amount)),
    ],
  });

  // Third buy 250 EGLD -> 183,411,999 Tokens
  //
  await firstUser.callContract({
    callee: degenModeAddress,
    funcName: "buyToken",
    gasLimit: 20_000_000,
    value: 250_000_000_000_000_000_000n,
    funcArgs: [e.U(1n)],
  });

  sold_amount += 183411999128875537074690781n;
  egld_amount += 250_000_000_000_000_000_000n;

  assertAccount(await firstUser.getAccountWithKvs(), {
    balance: 510_000_000_000_000_000_000n,
    kvs: [e.kvs.Esdts([{ id: "TOKEN1-123456", amount: sold_amount }])],
  });

  assertAccount(await degenModeContract.getAccountWithKvs(), {
    kvs: [
      ...baseKvs,
      e.kvs.Esdts([
        {
          id: "TOKEN1-123456",
          amount: 1_000_000_000_000_000_000_000_000_000n - sold_amount,
        },
      ]),
      e.kvs.Mapper("token_id").Value(e.Str("TOKEN1-123456")),
      e.kvs.Mapper("sold_amount").Value(e.U(sold_amount)),
      e.kvs.Mapper("egld_amount").Value(e.U(egld_amount)),
    ],
  });

  // First sell 100,000,000 Tokens -> 157.73 EGLD
  //
  await firstUser.callContract({
    callee: degenModeAddress,
    funcName: "sellToken",
    gasLimit: 20_000_000,
    funcArgs: [e.U(1n)],
    esdts: [
      { id: "TOKEN1-123456", amount: 100_000_000_000_000_000_000_000_000n },
    ],
  });

  sold_amount -= 100_000_000_000_000_000_000_000_000n;
  egld_amount -= 157730676124021513201n;

  assertAccount(await firstUser.getAccountWithKvs(), {
    balance: 667730676124021513201n,
    kvs: [e.kvs.Esdts([{ id: "TOKEN1-123456", amount: sold_amount }])],
  });

  assertAccount(await degenModeContract.getAccountWithKvs(), {
    kvs: [
      ...baseKvs,
      e.kvs.Esdts([
        {
          id: "TOKEN1-123456",
          amount: 1_000_000_000_000_000_000_000_000_000n - sold_amount,
        },
      ]),
      e.kvs.Mapper("token_id").Value(e.Str("TOKEN1-123456")),
      e.kvs.Mapper("sold_amount").Value(e.U(sold_amount)),
      e.kvs.Mapper("egld_amount").Value(e.U(egld_amount)),
    ],
  });

  // Second sell 50,000,000 Tokens -> 58.49 EGLD
  //
  await firstUser.callContract({
    callee: degenModeAddress,
    funcName: "sellToken",
    gasLimit: 20_000_000,
    funcArgs: [e.U(1n)],
    esdts: [
      { id: "TOKEN1-123456", amount: 50_000_000_000_000_000_000_000_000n },
    ],
  });

  sold_amount -= 50_000_000_000_000_000_000_000_000n;
  egld_amount -= 58492010382213399512n;

  assertAccount(await firstUser.getAccountWithKvs(), {
    balance: 726222686506234912713n,
    kvs: [e.kvs.Esdts([{ id: "TOKEN1-123456", amount: sold_amount }])],
  });

  assertAccount(await degenModeContract.getAccountWithKvs(), {
    kvs: [
      ...baseKvs,
      e.kvs.Esdts([
        {
          id: "TOKEN1-123456",
          amount: 1_000_000_000_000_000_000_000_000_000n - sold_amount,
        },
      ]),
      e.kvs.Mapper("token_id").Value(e.Str("TOKEN1-123456")),
      e.kvs.Mapper("sold_amount").Value(e.U(sold_amount)),
      e.kvs.Mapper("egld_amount").Value(e.U(egld_amount)),
    ],
  });

  // Fourth buy 500 EGLD -> Tokens 259,039,582 Tokens
  //
  await firstUser.callContract({
    callee: degenModeAddress,
    funcName: "buyToken",
    gasLimit: 20_000_000,
    value: 500_000_000_000_000_000_000n,
    funcArgs: [e.U(1n)],
  });

  sold_amount += 259039582155956058892482894n;
  egld_amount += 500_000_000_000_000_000_000n;

  assertAccount(await firstUser.getAccountWithKvs(), {
    balance: 226222686506234912713n,
    kvs: [e.kvs.Esdts([{ id: "TOKEN1-123456", amount: sold_amount }])],
  });

  assertAccount(await degenModeContract.getAccountWithKvs(), {
    kvs: [
      ...baseKvs,
      e.kvs.Esdts([
        {
          id: "TOKEN1-123456",
          amount: 1_000_000_000_000_000_000_000_000_000n - sold_amount,
        },
      ]),
      e.kvs.Mapper("token_id").Value(e.Str("TOKEN1-123456")),
      e.kvs.Mapper("sold_amount").Value(e.U(sold_amount)),
      e.kvs.Mapper("egld_amount").Value(e.U(egld_amount)),
    ],
  });

  // Third sell 200,000,000 Tokens -> 429.73 EGLD
  //
  await firstUser.callContract({
    callee: degenModeAddress,
    funcName: "sellToken",
    gasLimit: 20_000_000,
    funcArgs: [e.U(1n)],
    esdts: [
      { id: "TOKEN1-123456", amount: 200_000_000_000_000_000_000_000_000n },
    ],
  });

  sold_amount -= 200_000_000_000_000_000_000_000_000n;
  egld_amount -= 429736187377610330551n;

  assertAccount(await firstUser.getAccountWithKvs(), {
    balance: 655958873883845243264n,
    kvs: [e.kvs.Esdts([{ id: "TOKEN1-123456", amount: sold_amount }])],
  });

  assertAccount(await degenModeContract.getAccountWithKvs(), {
    kvs: [
      ...baseKvs,
      e.kvs.Esdts([
        {
          id: "TOKEN1-123456",
          amount: 1_000_000_000_000_000_000_000_000_000n - sold_amount,
        },
      ]),
      e.kvs.Mapper("token_id").Value(e.Str("TOKEN1-123456")),
      e.kvs.Mapper("sold_amount").Value(e.U(sold_amount)),
      e.kvs.Mapper("egld_amount").Value(e.U(egld_amount)),
    ],
  });

  // Fifth buy 650 EGLD (only 645.959 used) -> Tokens 252,011,791 Tokens
  //
  await firstUser.callContract({
    callee: degenModeAddress,
    funcName: "buyToken",
    gasLimit: 20_000_000,
    value: 650_000_000_000_000_000_000n,
    funcArgs: [e.U(1n)],
  });

  assertAccount(await firstUser.getAccountWithKvs(), {
    balance: 10000000000000000000n,
    kvs: [
      e.kvs.Esdts([
        { id: "TOKEN1-123456", amount: 800_000_000_000_000_000_000_000_000n },
      ]),
    ],
  });

  assertAccount(await degenModeContract.getAccountWithKvs(), {
    kvs: [
      ...baseKvs,
      e.kvs.Esdts([
        {
          id: "TOKEN1-123456",
          amount: 200_000_000_000_000_000_000_000_000n,
        },
      ]),
      e.kvs.Mapper("token_id").Value(e.Str("TOKEN1-123456")),
      e.kvs
        .Mapper("sold_amount")
        .Value(e.U(800_000_000_000_000_000_000_000_000n)),
      e.kvs.Mapper("egld_amount").Value(e.U(1_000_000_000_000_000_000_000n)),
      e.kvs.Mapper("dex_threshold_reached").Value(e.Bool(true)),
    ],
  });
});

/// Check curve1%Fee.png
test("Curve test with 1% fee", async () => {
  const baseKvs = [
    e.kvs.Mapper("x0_constant").Value(e.U(X0_CONSTANT * BigInt(10 ** 18))),
    e.kvs.Mapper("y0_constant").Value(e.U(Y0_CONSTANT * BigInt(10 ** 18))),
    e.kvs
      .Mapper("k_constant")
      .Value(
        e.U(X0_CONSTANT * Y0_CONSTANT * BigInt(10 ** 18) * BigInt(10 ** 18)),
      ),
    e.kvs.Mapper("token_name").Value(e.Str("TOKEN1")),
    e.kvs.Mapper("token_ticker").Value(e.Str("TKN1")),
    e.kvs.Mapper("lp_token_display_name").Value(e.Str("LPTOKEN1")),
    e.kvs.Mapper("lp_token_ticker").Value(e.Str("LPTKN1")),
    e.kvs.Mapper("owner").Value(firstUser),
    e.kvs.Mapper("first_buy_max_percentage").Value(e.U(3000)),
    e.kvs.Mapper("fees_percentage").Value(e.U(100)),
    e.kvs
      .Mapper("dex_threshold")
      .Value(e.U(BigInt(800_000_000) * BigInt(10 ** 18))),
    e.kvs.Mapper("dex_threshold_reached").Value(e.Bool(false)),
    e.kvs.Mapper("wegld_token_id").Value(e.Str(WEGLD_ID)),
    e.kvs.Mapper("wrap_contract_address").Value(pairMockContract),
    e.kvs.Mapper("xexchange_router_address").Value(pairMockContract),
    e.kvs.Mapper("xexchange_simple_lock_address").Value(pairMockContract),
  ];

  const degenDummyContractAccount = await degenDummyContract.getAccount();

  await deployer.callContract({
    callee: contract,
    funcName: "setSourceContract",
    gasLimit: 5_000_000,
    funcArgs: [e.U(2), e.Addr(degenDummyContractAccount.address)],
  });

  await deployer.callContract({
    callee: contract,
    funcName: "setDeployFee",
    gasLimit: 5_000_000,
    funcArgs: [e.U(2), e.U(150_000_000_000_000_000n)],
  });

  await deployer.callContract({
    callee: contract,
    funcName: "setPercentageFee",
    gasLimit: 5_000_000,
    funcArgs: [e.U(2), e.U(100)],
  });

  await deployer.callContract({
    callee: contract,
    funcName: "setDegenCreationEnabled",
    gasLimit: 5_000_000,
    funcArgs: [e.Bool(true)],
  });

  const funcArgs = [
    e.Str("TOKEN1"), // Token name
    e.Str("TKN1"), // Token ticker
    e.Str("LPTOKEN1"), // LP Token name
    e.Str("LPTKN1"), // LP Token ticker
    e.Str("ID-abcdefgh"), // ID
  ];

  await firstUser.callContract({
    callee: contract,
    funcName: "deploy",
    gasLimit: 20_000_000,
    value: 250_000_000_000_000_000n,
    funcArgs,
  });

  const degenModeAddressResult = await deployer.query({
    callee: contract,
    funcName: "getPlatformIdToSale",
    funcArgs: [e.Str("ID-abcdefgh")],
  });

  degenModeAddress = degenModeAddressResult.returnData[0];

  degenModeContract = new SContract({
    address: degenModeAddress,
    proxy: deployer.proxy,
  });

  assertAccount(await degenModeContract.getAccountWithKvs(), {
    kvs: [...baseKvs],
  });

  await degenModeContract.setAccount({
    ...(await degenModeContract.getAccountWithKvs()),
    kvs: [
      ...baseKvs,
      e.kvs.Esdts([
        { id: "TOKEN1-123456", amount: 1_000_000_000_000_000_000_000_000_000n },
      ]),
      e.kvs.Mapper("token_id").Value(e.Str("TOKEN1-123456")),
    ],
  });

  let sold_amount = 0n;
  let egld_amount = 0n;
  let fees = 0n;
  let current_egld: bigint, current_fee: bigint;

  // First buy 1 EGLD -> 3,132,944 Tokens
  //
  await firstUser.callContract({
    callee: degenModeAddress,
    funcName: "buyToken",
    gasLimit: 20_000_000,
    value: 1_000_000_000_000_000_000n,
    funcArgs: [e.U(3132944761679339625432706n)],
  });

  sold_amount += 3132944761679339625432706n;
  ({ value: current_egld, fee: current_fee } =
    calculatePercentage(1_000_000_000_000_000_000n));
  egld_amount += current_egld;
  fees += current_fee;

  assertAccount(await firstUser.getAccountWithKvs(), {
    balance: 1_009_000_000_000_000_000_000n,
    kvs: [e.kvs.Esdts([{ id: "TOKEN1-123456", amount: sold_amount }])],
  });

  assertAccount(await degenModeContract.getAccountWithKvs(), {
    balance: 1_100_000_000_000_000_000n,
    kvs: [
      ...baseKvs,
      e.kvs.Esdts([
        {
          id: "TOKEN1-123456",
          amount: 1_000_000_000_000_000_000_000_000_000n - sold_amount,
        },
      ]),
      e.kvs.Mapper("token_id").Value(e.Str("TOKEN1-123456")),
      e.kvs.Mapper("fees").Value(e.U(fees)),
      e.kvs.Mapper("sold_amount").Value(e.U(sold_amount)),
      e.kvs.Mapper("egld_amount").Value(e.U(egld_amount)),
    ],
  });

  // Second buy 249 EGLD -> Tokens 449,777,234 Tokens
  //
  await firstUser.callContract({
    callee: degenModeAddress,
    funcName: "buyToken",
    gasLimit: 20_000_000,
    value: 249_000_000_000_000_000_000n,
    funcArgs: [e.U(1n)],
  });

  sold_amount += 449777234879039223248818792n;

  ({ value: current_egld, fee: current_fee } =
    calculatePercentage(249_000_000_000_000_000_000n));
  egld_amount += current_egld;
  fees += current_fee;

  assertAccount(await firstUser.getAccountWithKvs(), {
    balance: 760_000_000_000_000_000_000n,
    kvs: [e.kvs.Esdts([{ id: "TOKEN1-123456", amount: sold_amount }])],
  });

  assertAccount(await degenModeContract.getAccountWithKvs(), {
    balance: 250_100_000_000_000_000_000n,
    kvs: [
      ...baseKvs,
      e.kvs.Esdts([
        {
          id: "TOKEN1-123456",
          amount: 1_000_000_000_000_000_000_000_000_000n - sold_amount,
        },
      ]),
      e.kvs.Mapper("token_id").Value(e.Str("TOKEN1-123456")),
      e.kvs.Mapper("fees").Value(e.U(fees)),
      e.kvs.Mapper("sold_amount").Value(e.U(sold_amount)),
      e.kvs.Mapper("egld_amount").Value(e.U(egld_amount)),
    ],
  });

  // Third buy 250 EGLD -> Tokens 183,450,397 Tokens
  //
  await firstUser.callContract({
    callee: degenModeAddress,
    funcName: "buyToken",
    gasLimit: 20_000_000,
    value: 250_000_000_000_000_000_000n,
    funcArgs: [e.U(1n)],
  });

  sold_amount += 183450397282358360202671579n;
  ({ value: current_egld, fee: current_fee } =
    calculatePercentage(250_000_000_000_000_000_000n));
  egld_amount += current_egld;
  fees += current_fee;

  assertAccount(await firstUser.getAccountWithKvs(), {
    balance: 510_000_000_000_000_000_000n,
    kvs: [e.kvs.Esdts([{ id: "TOKEN1-123456", amount: sold_amount }])],
  });

  assertAccount(await degenModeContract.getAccountWithKvs(), {
    balance: 500_100_000_000_000_000_000n,
    kvs: [
      ...baseKvs,
      e.kvs.Esdts([
        {
          id: "TOKEN1-123456",
          amount: 1_000_000_000_000_000_000_000_000_000n - sold_amount,
        },
      ]),
      e.kvs.Mapper("token_id").Value(e.Str("TOKEN1-123456")),
      e.kvs.Mapper("fees").Value(e.U(fees)),
      e.kvs.Mapper("sold_amount").Value(e.U(sold_amount)),
      e.kvs.Mapper("egld_amount").Value(e.U(egld_amount)),
    ],
  });

  // First sell 100,000,000 Tokens -> 156.02 EGLD
  //
  await firstUser.callContract({
    callee: degenModeAddress,
    funcName: "sellToken",
    gasLimit: 20_000_000,
    funcArgs: [e.U(1n)],
    esdts: [
      { id: "TOKEN1-123456", amount: 100_000_000_000_000_000_000_000_000n },
    ],
  });

  sold_amount -= 100_000_000_000_000_000_000_000_000n;
  egld_amount -= 156027473587596854495n;

  ({ value: current_egld, fee: current_fee } =
    calculatePercentage(156027473587596854495n));
  fees += current_fee;

  assertAccount(await firstUser.getAccountWithKvs(), {
    balance: 664467198851720885951n,
    kvs: [e.kvs.Esdts([{ id: "TOKEN1-123456", amount: sold_amount }])],
  });

  assertAccount(await degenModeContract.getAccountWithKvs(), {
    kvs: [
      ...baseKvs,
      e.kvs.Esdts([
        {
          id: "TOKEN1-123456",
          amount: 1_000_000_000_000_000_000_000_000_000n - sold_amount,
        },
      ]),
      e.kvs.Mapper("token_id").Value(e.Str("TOKEN1-123456")),
      e.kvs.Mapper("fees").Value(e.U(fees)),
      e.kvs.Mapper("sold_amount").Value(e.U(sold_amount)),
      e.kvs.Mapper("egld_amount").Value(e.U(egld_amount)),
    ],
  });

  // // Second sell 50,000,000 Tokens -> 57.94 EGLD
  // //
  await firstUser.callContract({
    callee: degenModeAddress,
    funcName: "sellToken",
    gasLimit: 20_000_000,
    funcArgs: [e.U(1n)],
    esdts: [
      { id: "TOKEN1-123456", amount: 50_000_000_000_000_000_000_000_000n },
    ],
  });

  sold_amount -= 50_000_000_000_000_000_000_000_000n;
  egld_amount -= 57949831549988482046n;

  ({ value: current_egld, fee: current_fee } =
    calculatePercentage(57949831549988482046n));
  fees += current_fee;

  assertAccount(await firstUser.getAccountWithKvs(), {
    balance: 721837532086209483177n,
    kvs: [e.kvs.Esdts([{ id: "TOKEN1-123456", amount: sold_amount }])],
  });

  assertAccount(await degenModeContract.getAccountWithKvs(), {
    kvs: [
      ...baseKvs,
      e.kvs.Esdts([
        {
          id: "TOKEN1-123456",
          amount: 1_000_000_000_000_000_000_000_000_000n - sold_amount,
        },
      ]),
      e.kvs.Mapper("token_id").Value(e.Str("TOKEN1-123456")),
      e.kvs.Mapper("fees").Value(e.U(fees)),
      e.kvs.Mapper("sold_amount").Value(e.U(sold_amount)),
      e.kvs.Mapper("egld_amount").Value(e.U(egld_amount)),
    ],
  });

  // // Fourth buy 500 EGLD -> Tokens 259,386,907 Tokens
  // //
  await firstUser.callContract({
    callee: degenModeAddress,
    funcName: "buyToken",
    gasLimit: 20_000_000,
    value: 500_000_000_000_000_000_000n,
    funcArgs: [e.U(1n)],
  });

  sold_amount += 259386907163438170497510840n;
  ({ value: current_egld, fee: current_fee } =
    calculatePercentage(500_000_000_000_000_000_000n));
  egld_amount += current_egld;
  fees += current_fee;

  assertAccount(await firstUser.getAccountWithKvs(), {
    balance: 221837532086209483177n,
    kvs: [e.kvs.Esdts([{ id: "TOKEN1-123456", amount: sold_amount }])],
  });

  assertAccount(await degenModeContract.getAccountWithKvs(), {
    kvs: [
      ...baseKvs,
      e.kvs.Esdts([
        {
          id: "TOKEN1-123456",
          amount: 1_000_000_000_000_000_000_000_000_000n - sold_amount,
        },
      ]),
      e.kvs.Mapper("token_id").Value(e.Str("TOKEN1-123456")),
      e.kvs.Mapper("fees").Value(e.U(fees)),
      e.kvs.Mapper("sold_amount").Value(e.U(sold_amount)),
      e.kvs.Mapper("egld_amount").Value(e.U(egld_amount)),
    ],
  });

  // // Third sell 200,000,000 Tokens -> 424.93 EGLD
  // //
  await firstUser.callContract({
    callee: degenModeAddress,
    funcName: "sellToken",
    gasLimit: 20_000_000,
    funcArgs: [e.U(1n)],
    esdts: [
      { id: "TOKEN1-123456", amount: 200_000_000_000_000_000_000_000_000n },
    ],
  });

  sold_amount -= 200_000_000_000_000_000_000_000_000n;
  egld_amount -= 424937424580865110788n;

  ({ value: current_egld, fee: current_fee } =
    calculatePercentage(424937424580865110788n));
  fees += current_fee;

  assertAccount(await firstUser.getAccountWithKvs(), {
    balance: 642525582421265942858n,
    kvs: [e.kvs.Esdts([{ id: "TOKEN1-123456", amount: sold_amount }])],
  });

  assertAccount(await degenModeContract.getAccountWithKvs(), {
    kvs: [
      ...baseKvs,
      e.kvs.Esdts([
        {
          id: "TOKEN1-123456",
          amount: 1_000_000_000_000_000_000_000_000_000n - sold_amount,
        },
      ]),
      e.kvs.Mapper("token_id").Value(e.Str("TOKEN1-123456")),
      e.kvs.Mapper("fees").Value(e.U(fees)),
      e.kvs.Mapper("sold_amount").Value(e.U(sold_amount)),
      e.kvs.Mapper("egld_amount").Value(e.U(egld_amount)),
    ],
  });

  // Fifth buy 660 EGLD (only 655.469 used) with other user -> Tokens 254,252,515 Tokens
  //
  await otherUser.callContract({
    callee: degenModeAddress,
    funcName: "buyToken",
    gasLimit: 20_000_000,
    value: 660_000_000_000_000_000_000n,
    funcArgs: [e.U(1n)],
  });

  const otherUserAmount = 254252515913484906425566083n;
  const egldLeft = 655469423958030754877n;

  ({ value: current_egld, fee: current_fee } = calculatePercentage(egldLeft));
  egld_amount += current_egld;
  fees += current_fee;

  assertAccount(await firstUser.getAccountWithKvs(), {
    balance: 642525582421265942858n,
    kvs: [e.kvs.Esdts([{ id: "TOKEN1-123456", amount: sold_amount }])],
  });

  assertAccount(await otherUser.getAccountWithKvs(), {
    balance: 344530576041969245123n,
    kvs: [
      e.kvs.Esdts([
        {
          id: "TOKEN1-123456",
          amount: otherUserAmount,
        },
      ]),
    ],
  });

  assertAccount(await degenModeContract.getAccountWithKvs(), {
    // 1000 Egld from sale + 0.1 Egld for fees on deploy + fees from swaps
    balance: 1_000_100_000_000_000_000_000n + fees,
    kvs: [
      ...baseKvs,
      e.kvs.Esdts([
        {
          id: "TOKEN1-123456",
          amount: 200_000_000_000_000_000_000_000_000n,
        },
      ]),
      e.kvs.Mapper("token_id").Value(e.Str("TOKEN1-123456")),
      e.kvs
        .Mapper("sold_amount")
        .Value(e.U(800_000_000_000_000_000_000_000_000n)),
      e.kvs.Mapper("fees").Value(e.U(fees)),
      e.kvs.Mapper("egld_amount").Value(e.U(1_000_000_000_000_000_000_000n)),
      e.kvs.Mapper("dex_threshold_reached").Value(e.Bool(true)),
    ],
  });
});
